/**
 * Simulateur de l'automate de la station (Modbus TCP) : il répond aux mêmes adresses que l'automate réel
 * (registres 4xxxx du projet Lookout), pour tester les pages sans l'automate.
 * Le jour où l'automate réel est branché, seule l'adresse du device « Automate » change dans FUXA (IP:port).
 *
 * Lancement : node runtime/sites/simulateur-automate.js [port] [portRTU]   (5020 et 5021 par défaut)
 * Sur portRTU il parle Modbus RTU (mêmes trames que sur le câble série : n° d'esclave, CRC) transporté sur TCP :
 * dans FUXA, device ModbusTCP avec l'option de connexion « TelnetPort » (RTU brut sur TCP, comme un convertisseur série-Ethernet), pour tester sans automate ni port COM.
 * Il demande le plugin modbus-serial de FUXA (Paramètres > Plugins > Modbus).
 *
 * Convention : registre Lookout 40001 = holding register 0 ; bit .1 = bit de poids faible (à vérifier sur l'automate réel).
 */
'use strict';

const path = require('path');

function loadModbus() {
    const dirs = [undefined, path.resolve(__dirname, '../../_pkg/runtime/node_modules')];
    for (const dir of dirs) {
        try { return require(dir ? path.join(dir, 'modbus-serial') : 'modbus-serial'); } catch (e) { /* next */ }
    }
    throw new Error('modbus-serial absent : installer le plugin Modbus dans FUXA (Paramètres > Plugins)');
}

// ---------------------------------------------------------------- mémoire (registres Lookout 40001...)
const regs = new Uint16Array(65536);
const at = reg => reg - 40001;
const getReg = reg => regs[at(reg)];
const setReg = (reg, value) => { regs[at(reg)] = Math.max(0, Math.min(65535, Math.round(value))); };
/** bit n (1..16) du registre */
const setBit = (reg, n, on) => { const m = 1 << (n - 1); regs[at(reg)] = on ? (regs[at(reg)] | m) : (regs[at(reg)] & ~m); };
const getBit = (reg, n) => (regs[at(reg)] >> (n - 1)) & 1;

// ---------------------------------------------------------------- filtre D (écran ZOOM4)
// phases du cycle : bit du registre 43502 et durée (s) ; la filtration est la phase normale
const PHASES = [
    { bit: 12, name: 'FILTRATION', duree: 240 },
    { bit: 6, name: "ABAISSEMENT DU NIVEAU DE L'EAU", duree: 20 },
    { bit: 7, name: "LAVAGE A L'AIR", duree: 20 },
    { bit: 8, name: "LAVAGE A L'AIR + PETIT DEBIT D'EAU", duree: 20 },
    { bit: 9, name: 'DEGAZAGE', duree: 10 },
    { bit: 10, name: "LAVAGE GRAND DEBIT D'EAU", duree: 20 },
    { bit: 11, name: 'REMISE A NIVEAU PROGRESSIVE', duree: 20 }
];
/** vanne Lookout : 1ʳᵉ adresse = ouverte, 2ᵉ = fermée */
const valve = (a, b, open) => { setBit(a[0], a[1], open); setBit(b[0], b[1], !open); };

const filtreD = { phase: 0, t: 0, pression: 0.05, niveau: 96, position: 40 };

function stepFiltreD(dt) {
    const f = filtreD;
    f.t += dt;
    if (f.t >= PHASES[f.phase].duree) { f.t = 0; f.phase = (f.phase + 1) % PHASES.length; }
    const p = PHASES[f.phase].name;
    const filtration = p === 'FILTRATION';
    const air = p.includes("A L'AIR");
    const eau = p.includes('EAU') && p !== "ABAISSEMENT DU NIVEAU DE L'EAU";

    // colmatage : monte pendant la filtration, retombe au lavage
    f.pression = filtration ? Math.min(0.5, f.pression + 0.0015 * dt) : Math.max(0.05, f.pression - 0.01 * dt);
    const cible = filtration ? 96 : p.startsWith('ABAISSEMENT') ? 70 : p.startsWith('REMISE') ? 96 : 75;
    f.niveau += (cible - f.niveau) * Math.min(1, 0.1 * dt) + (Math.random() - 0.5) * 0.3;
    f.position += ((filtration ? 35 + f.pression * 60 : 0) - f.position) * Math.min(1, 0.2 * dt);

    PHASES.forEach((ph, i) => setBit(43502, ph.bit, i === f.phase));
    setReg(40103, f.niveau * 10);                         // LIT1D (cm x10)
    setReg(40123, f.pression * 1000);                     // PIT1D (bar x1000)
    setReg(41006, (100 - f.position) * 100);              // position V3D : affichée = 100 - reg/100
    setBit(40001, 4, filtration);                         // A1D agitateur en marche
    setBit(40060, 7, filtration);                         // EV1D injection réactifs
    valve([40007, 15], [40007, 16], filtration);          // VM1D entrée eau brute
    valve([40021, 15], [40021, 16], filtration);          // V3D sortie eau filtrée
    valve([40006, 1], [40006, 2], air);                   // V4D air de lavage
    valve([40006, 11], [40006, 12], eau);                 // V5D eau de lavage
    valve([40007, 5], [41007, 6], !filtration);           // V6D évacuation (2ᵉ adresse 41007.6 à vérifier)
}

// ---------------------------------------------------------------- serveur Modbus TCP
function start(port) {
    const ModbusRTU = loadModbus();
    const vector = {
        getHoldingRegister: addr => regs[addr],
        getInputRegister: addr => regs[addr],
        setRegister: (addr, value) => { regs[addr] = value; },
        getCoil: () => false,
        getDiscreteInput: () => false,
        setCoil: () => { }
    };
    const server = new ModbusRTU.ServerTCP(vector, { host: '0.0.0.0', port, unitID: 1 });
    server.on('socketError', err => console.error('socket', err.message));
    let last = Date.now();
    stepFiltreD(0);
    setInterval(() => { const now = Date.now(); stepFiltreD((now - last) / 1000); last = now; }, 1000);
    console.log(`simulateur automate : Modbus TCP sur le port ${port} (unit 1)`);
    return server;
}

// ---------------------------------------------------------------- serveur Modbus RTU (trames RTU sur TCP)
function crc16(buf) {
    let crc = 0xFFFF;
    for (const b of buf) {
        crc ^= b;
        for (let i = 0; i < 8; i++) {
            crc = (crc & 1) ? (crc >> 1) ^ 0xA001 : crc >> 1;
        }
    }
    return crc;
}

function withCrc(bytes) {
    const buf = Buffer.from(bytes);
    const crc = crc16(buf);
    return Buffer.concat([buf, Buffer.from([crc & 0xFF, crc >> 8])]);
}

/** answer of the slave to one RTU frame (with its CRC), null: no answer (other slave, bad CRC) like on a real line */
function rtuAnswer(frame, slave = 1) {
    if (frame.length < 4 || crc16(frame.subarray(0, frame.length - 2)) !== frame.readUInt16LE(frame.length - 2)) {
        return null;
    }
    const id = frame[0], fn = frame[1];
    if (id !== slave) {
        return null;
    }
    const error = code => withCrc([id, fn | 0x80, code]);
    const addr = frame.readUInt16BE(2);
    if (fn === 3 || fn === 4) {
        const count = frame.readUInt16BE(4);
        if (count < 1 || count > 125 || addr + count > regs.length) {
            return error(count < 1 || count > 125 ? 3 : 2);
        }
        const out = [id, fn, count * 2];
        for (let i = 0; i < count; i++) {
            out.push(regs[addr + i] >> 8, regs[addr + i] & 0xFF);
        }
        return withCrc(out);
    }
    if (fn === 1 || fn === 2) {
        // the simulated PLC has no coil / discrete input: all at 0
        const count = frame.readUInt16BE(4);
        if (count < 1 || count > 2000) {
            return error(3);
        }
        return withCrc([id, fn, Math.ceil(count / 8), ...new Array(Math.ceil(count / 8)).fill(0)]);
    }
    if (fn === 6) {
        regs[addr] = frame.readUInt16BE(4);
        return withCrc([...frame.subarray(0, 6)]);
    }
    if (fn === 16) {
        const count = frame.readUInt16BE(4);
        for (let i = 0; i < count; i++) {
            regs[addr + i] = frame.readUInt16BE(7 + i * 2);
        }
        return withCrc([...frame.subarray(0, 6)]);
    }
    return error(1);
}

/** length of the RTU request starting the buffer, 0: not complete yet */
function rtuRequestLength(buf) {
    if (buf.length < 2) {
        return 0;
    }
    const fn = buf[1];
    const length = fn === 15 || fn === 16 ? (buf.length >= 7 ? 9 + buf[6] : 0) : 8;
    return length && buf.length >= length ? length : 0;
}

function startRtu(port) {
    const server = require('net').createServer(socket => {
        let buf = Buffer.alloc(0);
        socket.on('data', data => {
            buf = Buffer.concat([buf, data]);
            let length;
            while ((length = rtuRequestLength(buf))) {
                const answer = rtuAnswer(buf.subarray(0, length));
                buf = buf.subarray(length);
                if (answer) {
                    socket.write(answer);
                }
            }
        });
        socket.on('error', err => console.error('socket RTU', err.message));
    });
    server.listen(port, () => console.log(`simulateur automate : Modbus RTU sur TCP, port ${port} (esclave 1)`));
    return server;
}

module.exports = { start, startRtu, rtuAnswer, crc16, getReg, getBit, setReg, setBit, stepFiltreD, filtreD, PHASES };

if (require.main === module) {
    start(parseInt(process.argv[2], 10) || 5020);
    startRtu(parseInt(process.argv[3], 10) || 5021);
}
