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

/** a Modbus exception: the slave answers but refuses the request (illegal address 2, too many values 3, internal error 4) */
const isException = err => !!(err && err.modbusCode);

/**
 * one block of at most the protocol limit; a small slave (Arduino…) that refuses a long request
 * (exception 3 or 4) is read in halves
 */
async function readSplit(client, a, start, count) {
    try {
        return await readBlock(client, a, start, count);
    } catch (err) {
        if (count < 2 || !isException(err) || err.modbusCode === 2) {
            throw err;
        }
        const half = Math.ceil(count / 2);
        return (await readSplit(client, a, start, half)).concat(await readSplit(client, a, start + half, count - half));
    }
}

async function read(client, node) {
    const a = area(node);
    const { start, count } = range(node, a, a.bits ? 64 : 32);
    const n = Math.min(count, a.max);
    return { cmd: 'read', area: node.area, memaddress: a.memaddress, start, values: await readSplit(client, a, start, n) };
}

// requests to cut one refused block (a block of 100 fully outside the zones needs about 200)
const BLOCK_REQUESTS = 100;

/**
 * try the blocks of the range one by one. A block refused with an exception (part of it outside the slave's
 * zones, or too long for the slave) is cut in halves, down to one address, to find the parts that answer;
 * neighbouring refused parts are shown as one block.
 * shortcut: one request per block, the scan of a large range is slow on a 1200 bauds line: keep the range small.
 */
async function scan(client, node) {
    const a = area(node);
    const { start, count } = range(node, a, 1000);
    const block = Math.max(1, Math.min(parseInt(node.block, 10) || (a.bits ? 256 : 100), a.max));
    const end = Math.min(start + Math.min(count, 10000), LIMIT + 1);
    const blocks = [];
    let requests = 0, stop = false;  // requests: of the current block
    const push = (b) => {
        const last = blocks[blocks.length - 1];
        if (!b.ok && last && !last.ok && last.start + last.count === b.start) {
            last.count += b.count;  // keep the first error message
        } else {
            blocks.push(b);
        }
    };
    const tryBlock = async (s, n) => {
        if (stop) {
            return;
        }
        requests++;
        try {
            const values = await readBlock(client, a, s, n);
            push({ start: s, count: n, ok: true, nonZero: values.filter(v => v).length });
        } catch (err) {
            if (isException(err) && n > 1 && requests < BLOCK_REQUESTS) {
                const half = Math.ceil(n / 2);
                await tryBlock(s, half);
                await tryBlock(s + half, n - half);
                return;
            }
            push({ start: s, count: n, ok: false, error: (err && (err.message || err.modbusCode)) || String(err) });
            if (!isException(err)) {
                stop = true;  // no answer at all (timeout, port closed): the next blocks would wait the same timeout
            }
        }
    };
    for (let s = start; s < end && !stop; s += block) {
        requests = 0;
        await tryBlock(s, Math.min(block, end - s));
    }
    return { cmd: 'scan', area: node.area, memaddress: a.memaddress, start, block, blocks };
}

module.exports = {
    AREAS,
    browse: (client, node) => (node.cmd === 'scan' ? scan(client, node) : read(client, node))
};
