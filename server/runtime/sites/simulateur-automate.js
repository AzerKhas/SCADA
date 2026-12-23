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

// ---------------------------------------------------------------- filtres A à E (écrans ZOOM1 à ZOOM5)
// adresses : celles des tags FUXA (filtres-automate.js) ; la filtration est la phase normale
const { FILTRES } = require('./filtres-automate');
const CYCLE = [
    { name: 'FILTRATION', duree: 440 }, // 4 x durée du lavage (110 s) : les 5 filtres lavent l'un après l'autre
    { name: "ABAISSEMENT DU NIVEAU DE L'EAU", duree: 20 },
    { name: "LAVAGE A L'AIR", duree: 20 },
    { name: "LAVAGE A L'AIR + PETIT DEBIT D'EAU", duree: 20 },
    { name: 'DEGAZAGE', duree: 10 },
    { name: "LAVAGE GRAND DEBIT D'EAU", duree: 20 },
    { name: 'REMISE A NIVEAU PROGRESSIVE', duree: 20 }
];
// ordre des bits dans FILTRES[x].phases
const ORDRE = ["ABAISSEMENT DU NIVEAU DE L'EAU", "LAVAGE A L'AIR", "LAVAGE A L'AIR + PETIT DEBIT D'EAU", 'DEGAZAGE', "LAVAGE GRAND DEBIT D'EAU", 'REMISE A NIVEAU PROGRESSIVE', 'FILTRATION'];
const addr = a => a.split('.').map(Number);
/** vanne Lookout : 1ʳᵉ adresse = ouverte, 2ᵉ = fermée */
const valve = ([a, b], open) => { setBit(...addr(a), open); setBit(...addr(b), !open); };

// un seul filtre en lavage à la fois, à tour de rôle A, B, C, D, E : départs décalés d'une durée de lavage
const LAVAGE = CYCLE.slice(1).reduce((t, c) => t + c.duree, 0);
const filtres = Object.fromEntries([...'ABCDE'].map((L, k) => [L, { phase: 0, t: CYCLE[0].duree - k * LAVAGE, pression: 0.05 + k * 0.05, niveau: 96, position: 40 }]));

function stepFiltre(L, dt) {
    const f = filtres[L];
    const k = 'ABCDE'.indexOf(L);
    const io = FILTRES[L];
    f.t += dt;
    // fin de filtration : attend que plus aucun autre filtre ne lave
    const autreLavage = Object.values(filtres).some(o => o !== f && o.phase !== 0);
    if (f.t >= CYCLE[f.phase].duree && !(f.phase === 0 && autreLavage)) { f.t = 0; f.phase = (f.phase + 1) % CYCLE.length; }
    const p = CYCLE[f.phase].name;
    const filtration = p === 'FILTRATION';
    const air = p.includes("A L'AIR");
    const eau = p.includes('EAU') && p !== "ABAISSEMENT DU NIVEAU DE L'EAU";

    // colmatage : monte pendant la filtration, retombe au lavage
    f.pression = filtration ? Math.min(0.5, f.pression + 0.0015 * dt) : Math.max(0.05, f.pression - 0.01 * dt);
    const cible = filtration ? 96 : p.startsWith('ABAISSEMENT') ? 70 : p.startsWith('REMISE') ? 96 : 75;
    f.niveau += (cible - f.niveau) * Math.min(1, 0.1 * dt) + (Math.random() - 0.5) * 0.3;
    f.position += ((filtration ? 35 + f.pression * 60 : 0) - f.position) * Math.min(1, 0.2 * dt);

    io.phases.forEach((a, i) => setBit(...addr(a), ORDRE[i] === p));
    setReg(40100 + k, f.niveau * 10);                     // LIT1x (cm x10)
    setReg(40120 + k, f.pression * 1000);                 // PIT1x (bar x1000)
    setReg(41003 + k, (100 - f.position) * 100);          // position V3x : affichée = 100 - reg/100
    setBit(...addr(io.a1[0]), filtration);                // A1x agitateur en marche
    setBit(...addr(io.ev1), filtration);                  // EV1x injection réactifs
    valve(io.vm1, filtration);                            // VM1x entrée eau brute
    valve(io.v3, filtration);                             // V3x sortie eau filtrée
    valve(io.v4, air);                                    // V4x air de lavage
    valve(io.v5, eau);                                    // V5x eau de lavage
    valve(io.v6, !filtration);                            // V6x évacuation
}
const stepFiltres = dt => Object.keys(filtres).forEach(L => stepFiltre(L, dt));



// ---------------------------------------------------------------- station (sites 1 et 5, voir sites-automate.js)
const station = { t: 0, fit1: 1100, tot: { 40200: [40220, 65290710], 40201: [40221, 20780638], 40202: [40222, 20911099], 40203: [40223, 4521330], 40205: [40225, 81240] }, lit4a: 1.74, lit4b: 0.62, lit2: 260 };
const bruit = a => (Math.random() - 0.5) * a;
/** totalisateur Lookout : mot bas (0 à 9999) + mot haut x 10000 */
function totalise(lo, m3) {
    const [hi] = station.tot[lo];
    station.tot[lo][1] += m3;
    const v = Math.floor(station.tot[lo][1]);
    setReg(hi, Math.floor(v / 10000));
    setReg(lo, v % 10000);
}
/** consignes : valeurs de départ, ensuite celles écrites depuis FUXA */
function initConsignes() {
    for (let f = 0; f < 5; f++) { [700, 120, 300, 60, 240, 950].forEach((v, i) => setReg(44003 + 6 * f + i, v)); } // réglages filtres
    [[40300, 1500, 44000, 800], [40320, 500, 44001, 400], [40340, 30, 44002, 10]].forEach(([reg, max, consigne, v]) => {
        for (let i = 0; i <= 10; i++) { setReg(reg + i, i * 10); } // palier i x 10 % -> ouverture i x 10 %
        setReg(consigne, v);
    });
    for (let i = 0; i < 7; i++) { setReg(43980 + i, 100 + 50 * i); setReg(43990 + i, 10 + 5 * i); } // dosage selon NTU
    [[40506, 5], [40507, 5], [40500, 60], [40501, 60], [40502, 240], [40503, 240]].forEach(([r, v]) => setReg(r, v));
}
function stepStation(dt) {
    const st = station;
    st.t += dt;
    // régulation eaux brutes : FIT1 conduite Kasseb, FITC2 entrée tour, FITC3 sortie tour
    st.fit1 = 1100 + 15 * Math.sin(st.t / 60) + bruit(4);
    const fitc2 = 322 + 6 * Math.sin(st.t / 45) + bruit(2);
    const fitc3 = 386 + 5 * Math.sin(st.t / 50) + bruit(2);
    setReg(40111, st.fit1);
    setReg(40110, 715 + bruit(3));
    setReg(40115, fitc2 * 10);
    setReg(40116, (fitc3 + 2) * 10);                      // affiché : reg ÷ 10 - 2
    setReg(40118, (6.1 + bruit(0.2)) * 100);              // NTU1
    setReg(41000, (100 - (53 + bruit(1))) * 100);         // V1 : affichée = 100 - reg/100
    setReg(41001, (78 + bruit(1)) * 100);                 // V2
    totalise(40200, st.fit1 * dt / 1000);
    totalise(40201, fitc2 * dt / 1000);
    totalise(40202, fitc3 * dt / 1000);
    setBit(40002, 4, true);                               // P1 échantillonnage
    // réactifs : cuves de sulfate (m3 x 1000), pompes, débits bruts (l/h x 10000 / Pot, Pot = 100)
    st.lit4a = Math.max(0.2, st.lit4a - 0.0002 * dt);
    st.lit4b = 0.62 + 0.02 * Math.sin(st.t / 90);
    setReg(40108, st.lit4a * 1000);
    setReg(40109, st.lit4b * 1000);
    setReg(47812, (13.9 + bruit(0.3)) * 100);
    setReg(47822, (0.06 + bruit(0.01)) * 100);
    [[40001, 15], [40001, 16], [40002, 2], [40001, 13], [40001, 14]].forEach(([r, b]) => setBit(r, b, true)); // P4 PD1A PD2A A2A A2B
    [[40002, 1], [40002, 3]].forEach(([r, b]) => setBit(r, b, false)); // PD1B PD2B en secours
    // réservoirs, eaux traitées, lavage (écrans 0 et 4)
    const fit4 = 392 + 4 * Math.sin(st.t / 70) + bruit(2);
    const fitc7 = 0.06 + bruit(0.01);
    st.lit2 = 260 + 40 * Math.sin(st.t / 300);
    setReg(40105, st.lit2 * 10);                          // LIT2 (m3 x10)
    setReg(40106, (18 + 2 * Math.sin(st.t / 200)) * 10);  // LIT3A
    setReg(40107, (14 + 2 * Math.cos(st.t / 200)) * 10);  // LIT3B
    setReg(40112, fit4 * 10);
    setReg(40113, 0);                                     // FIT5 : pas de lavage pompes simulé
    setReg(40114, 0);                                     // FIT6 air de lavage
    setReg(40117, fitc7 * 100);
    setReg(40119, (1 + bruit(0.05)) * 100);               // NTU2
    setReg(41002, (12 + bruit(1)) * 100);                 // V7
    totalise(40203, fit4 * dt / 1000);
    totalise(40205, Math.max(0, fitc7) * dt / 1000);
    setBit(40001, 12, true);                              // P2 échantillonnage
    setBit(40030, 6, st.lit2 > 290);                      // LSH1
    setBit(40030, 1, st.lit2 < 100); setBit(40031, 7, st.lit2 < 50); // LAL1 LALL1
    for (const [lit, lal, lall, lah] of [[st.lit4a, [40030, 2], [40031, 8], [40031, 3]], [st.lit4b, [40030, 3], [40031, 9], [40031, 4]]]) {
        setBit(...lal, lit < 1); setBit(...lall, lit < 0.5); setBit(...lah, lit > 5.5);
    }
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
    stepFiltres(0);
    initConsignes();
    stepStation(0);
    setInterval(() => { const now = Date.now(); stepFiltres((now - last) / 1000); stepStation((now - last) / 1000); last = now; }, 1000);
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

module.exports = { start, startRtu, rtuAnswer, crc16, getReg, getBit, setReg, setBit, stepFiltres, filtres, CYCLE, stepStation, station };

if (require.main === module) {
    start(parseInt(process.argv[2], 10) || 5020);
    startRtu(parseInt(process.argv[3], 10) || 5021);
}
