/**
 * custom-SCADA: explore a Modbus slave (RTU or TCP) once connected: read a block of registers / bits,
 * or scan a range to find the blocks that answer. Modbus has no list of variables: the answering
 * addresses and their values are what the PLC shows.
 *
 * node = { modbusExplore: true, cmd: 'read' | 'scan', area, start, count, block }
 *   area : 'coil' (0x), 'discrete' (1x), 'input' (3x), 'holding' (4x)
 *   start: first address, from 1 (as in the FUXA tags: holding 1 = 400001)
 */
'use strict';

const AREAS = {
    coil: { fn: 'readCoils', bits: true, max: 2000, memaddress: '000000' },
    discrete: { fn: 'readDiscreteInputs', bits: true, max: 2000, memaddress: '100000' },
    input: { fn: 'readInputRegisters', bits: false, max: 125, memaddress: '300000' },
    holding: { fn: 'readHoldingRegisters', bits: false, max: 125, memaddress: '400000' }
};
const LIMIT = 65536;

function area(node) {
    const a = AREAS[node && node.area];
    if (!a) {
        throw new Error(`zone Modbus inconnue : ${node && node.area}`);
    }
    return a;
}

function range(node, a, defCount) {
    const start = parseInt(node.start, 10);
    const count = parseInt(node.count, 10) || defCount;
    if (!(start >= 1 && start <= LIMIT)) {
        throw new Error('adresse de départ : de 1 à 65536');
    }
    return { start, count: Math.max(1, Math.min(count, LIMIT - start + 1)) };
}

/** values of a block: numbers (registers) or 0/1 (bits), cut to the asked count */
async function readBlock(client, a, start, count) {
    let res;
    try {
        res = await client[a.fn](start - 1, count);
    } catch (err) {
        if (err && /timed out/i.test(err.message || '')) {
            err.message = 'pas de réponse de l\'esclave (vérifier n° d\'esclave, vitesse, parité, câble)';
        }
        throw err;
    }
    const data = Array.from(res.data || []).slice(0, count);
    return a.bits ? data.map(v => (v ? 1 : 0)) : data;
}

/** one block of at most the protocol limit */
async function read(client, node) {
    const a = area(node);
    const { start, count } = range(node, a, a.bits ? 64 : 32);
    const n = Math.min(count, a.max);
    return { cmd: 'read', area: node.area, memaddress: a.memaddress, start, values: await readBlock(client, a, start, n) };
}

/**
 * try the blocks of the range one by one; a block that answers with an exception (illegal address) is skipped.
 * shortcut: one request per block, the scan of a large range is slow on a 1200 bauds line: keep the range small.
 */
async function scan(client, node) {
    const a = area(node);
    const { start, count } = range(node, a, 1000);
    const block = Math.max(1, Math.min(parseInt(node.block, 10) || (a.bits ? 256 : 100), a.max));
    const end = Math.min(start + Math.min(count, 10000), LIMIT + 1);
    const blocks = [];
    for (let s = start; s < end; s += block) {
        const n = Math.min(block, end - s);
        try {
            const values = await readBlock(client, a, s, n);
            blocks.push({ start: s, count: n, ok: true, nonZero: values.filter(v => v).length });
        } catch (err) {
            blocks.push({ start: s, count: n, ok: false, error: (err && (err.message || err.modbusCode)) || String(err) });
            if (err && /pas de réponse|not open|Port Not Open/i.test(err.message || '')) {
                break;  // no answer at all: the next blocks would wait the same timeout
            }
        }
    }
    return { cmd: 'scan', area: node.area, memaddress: a.memaddress, start, block, blocks };
}

module.exports = {
    AREAS,
    browse: (client, node) => (node.cmd === 'scan' ? scan(client, node) : read(client, node))
};
