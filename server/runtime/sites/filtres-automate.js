// Filtres A à E (écrans ZOOM1 à ZOOM5 de Lookout) : device « Automate » (Modbus TCP), tags aux adresses du fichier
// SCADA_Sidi_Jdidi_tags_adresses.xlsx, alarmes, voyants d'état, cadres rouges clignotants sur l'équipement en défaut
// et liaison des objets du synoptique (niveau, pression, ouverture V3, phase du filtre).
// Modifie seulement ces éléments du projet enregistré (le hub FUXA doit tourner sur :1881) ; les autres objets de la page
// ne changent pas. Relançable : les tags existants gardent leur id et leur historique (daq).
// Copie de sauvegarde avant modification dans server/_appdata/backup-palette/<site>-avant-tags.json.
// Usage : node server/runtime/sites/filtres-automate.js [A B C D E] [--dry]
'use strict';
const fs = require('fs');
const path = require('path');

const BACKUP = path.join(__dirname, '..', '..', '_appdata', 'backup-palette');
const RED = '#ff4136';
const DEVICE = { id: 'automate', name: 'Automate', type: 'ModbusTCP', enabled: true, polling: 1000, property: { slaveid: '1', delay: 10, address: '127.0.0.1:5020' } };
const PHASES = ["ABAISSEMENT DU NIVEAU DE L'EAU", "LAVAGE A L'AIR", "LAVAGE A L'AIR + PETIT DEBIT D'EAU", 'DEGAZAGE', "LAVAGE GRAND DEBIT D'EAU", 'REMISE A NIVEAU PROGRESSIVE', 'FILTRATION'];

// adresses Lookout par filtre (feuille « Tags » et « Bits non nommés » du fichier Excel, écrans ZOOM du PDF)
const FILTRES = {
    A: {
        vm1: ['40007.9', '40007.10'], v3: ['40020.16', '40021.1'], v4: ['40005.11', '40005.12'], v5: ['40006.5', '40006.6'], v6: ['40006.15', '40006.16'],
        a1: ['40001.1', '40003.1'], ev1: '40060.1', pal1: '40032.3',
        alarms: {
            VM1: [['THERMIQUE', '40010.5'], ['EFFORT', '40011.14'], ['ECH', '40013.7'], ['DISC', '45001.5']],
            V6: [['THERMIQUE', '40009.16'], ['ECH', '40013.2'], ['DISC', '45000.16']],
            V3: [['THERMIQUE', '40021.2'], ['EFFORT', '40021.3'], ['ECH', '40021.4'], ['DISC', '45000.1']],
            V5: [['THERMIQUE', '40009.11'], ['EFFORT', '40011.4'], ['ECH', '40012.13'], ['DISC', '45000.11']],
            V4: [['THERMIQUE', '40009.6'], ['EFFORT', '40010.15'], ['ECH', '40012.8'], ['DISC', '45000.6']]
        },
        phases: ['43501.1', '43501.2', '43501.3', '43501.4', '43501.5', '43501.6', '43501.7'], hs: '43503.4',
        voyants: ['40005.1', '40005.2']
    },
    B: {
        vm1: ['40007.11', '40007.12'], v3: ['40021.5', '40021.6'], v4: ['40005.13', '40005.14'], v5: ['40006.7', '40006.8'],
        v6: ['40007.1', '40007.2'], // Lookout : 40007.1 deux fois, l'écran ZOOM2 a un voyant sur 40007.2
        a1: ['40001.2', '40003.2'], ev1: '40060.3', pal1: '40032.4',
        alarms: {
            VM1: [['THERMIQUE', '40010.6'], ['EFFORT', '40011.15'], ['ECH', '40013.8'], ['DISC', '45001.6']],
            V6: [['THERMIQUE', '40010.1'], ['ECH', '40013.3'], ['DISC', '45001.1']],
            V3: [['THERMIQUE', '40021.7'], ['EFFORT', '40021.8'], ['ECH', '40021.9'], ['DISC', '45000.2']],
            V5: [['THERMIQUE', '40009.12'], ['EFFORT', '40011.5'], ['ECH', '40012.14'], ['DISC', '45000.12']],
            V4: [['THERMIQUE', '40009.7'], ['EFFORT', '40010.16'], ['ECH', '40012.9'], ['DISC', '45000.7']]
        },
        phases: ['43501.8', '43501.9', '43501.10', '43501.11', '43501.12', '43501.13', '43501.14'], hs: '43503.5',
        voyants: ['40005.3', '40005.4']
    },
    C: {
        vm1: ['40007.13', '40007.14'], v3: ['40021.10', '40021.11'], v4: ['40005.15', '40005.16'], v5: ['40006.9', '40006.10'], v6: ['40007.3', '40007.4'],
        a1: ['40001.3', '40003.3'], ev1: '40060.5', pal1: '40032.5',
        alarms: {
            VM1: [['THERMIQUE', '40010.7'], ['EFFORT', '40011.16'], ['ECH', '40013.9'], ['DISC', '45001.7']],
            V6: [['THERMIQUE', '40010.2'], ['ECH', '40013.4'], ['DISC', '45001.2']],
            V3: [['THERMIQUE', '40021.12'], ['EFFORT', '40021.13'], ['ECH', '40021.14'], ['DISC', '45000.3']],
            V5: [['THERMIQUE', '40009.13'], ['EFFORT', '40011.6'], ['ECH', '40012.15'], ['DISC', '45000.13']],
            V4: [['THERMIQUE', '40009.8'], ['EFFORT', '40011.1'], ['ECH', '40012.10'], ['DISC', '45000.8']]
        },
        phases: ['43501.15', '43501.16', '43502.1', '43502.2', '43502.3', '43502.4', '43502.5'], hs: '43503.6',
        voyants: ['40005.5', '40005.6']
    },
    D: {
        vm1: ['40007.15', '40007.16'], v3: ['40021.15', '40021.16'], v4: ['40006.1', '40006.2'], v5: ['40006.11', '40006.12'],
        v6: ['40007.5', '40007.6'], // Lookout : 41007.6 (registre de position V3E), l'écran ZOOM4 a un voyant sur 40007.6
        a1: ['40001.4', '40003.4'], ev1: '40060.7', pal1: '40032.6',
        alarms: {
            VM1: [['THERMIQUE', '40010.8'], ['EFFORT', '40012.1'], ['ECH', '40013.10'], ['DISC', '45001.8']],
            V6: [['THERMIQUE', '40010.3'], ['ECH', '40013.5'], ['DISC', '45001.3']],
            V3: [['THERMIQUE', '40022.1'], ['EFFORT', '40022.2'], ['ECH', '40022.3'], ['DISC', '45000.4']],
            V5: [['THERMIQUE', '40009.14'], ['EFFORT', '40011.7'], ['ECH', '40012.16'], ['DISC', '45000.14']],
            V4: [['THERMIQUE', '40009.9'], ['EFFORT', '40011.2'], ['ECH', '40012.11'], ['DISC', '45000.9']]
        },
        phases: ['43502.6', '43502.7', '43502.8', '43502.9', '43502.10', '43502.11', '43502.12'],
        hs: '43503.7', // pas dans le fichier : déduit de la suite A=.4 B=.5 C=.6 E=.8
        voyants: []
    },
    E: {
        vm1: ['40008.1', '40008.2'], v3: ['40022.4', '40022.5'], v4: ['40006.3', '40006.4'], v5: ['40006.13', '40006.14'], v6: ['40007.7', '40007.8'],
        a1: ['40001.5', '40003.5'], ev1: '40060.9', pal1: '40032.7',
        alarms: {
            VM1: [['THERMIQUE', '40010.9'], ['EFFORT', '40012.2'], ['ECH', '40013.11'], ['DISC', '45001.9']],
            V6: [['THERMIQUE', '40010.4'], ['ECH', '40013.6'], ['DISC', '45001.4']],
            V3: [['THERMIQUE', '40022.6'], ['EFFORT', '40022.7'], ['ECH', '40022.8'], ['DISC', '45000.5']],
            V5: [['THERMIQUE', '40009.15'], ['EFFORT', '40011.8'], ['ECH', '40013.1'], ['DISC', '45000.15']],
            V4: [['THERMIQUE', '40009.10'], ['EFFORT', '40011.3'], ['ECH', '40012.12'], ['DISC', '45000.10']]
        },
        phases: ['43502.13', '43502.14', '43502.15', '43502.16', '43503.1', '43503.2', '43503.3'], hs: '43503.8',
        voyants: []
    }
};
const ALARM_TEXT = { THERMIQUE: 'DEFAUT THERMIQUE', EFFORT: "LIMITEUR D'EFFORT", ECH: 'ECHAUFFEMENT', DISC: 'DEFAUT DISCORDANCE' };
// nom Lookout de l'alarme (VM1E : « AlarmVM1EFFORT » et non « AlarmVM1EEFFORT »)
const alarmName = (eq, L, kind) => (eq === 'VM1' && L === 'E' && kind === 'EFFORT') ? 'AlarmVM1EFFORT' : `Alarm${eq}${L}${kind}`;

// même page pour les 5 filtres : cadre d'alarme [x, y, w, h] et voyant d'état [cx, cy] par équipement
const BOXES = { VM1: [130, 81, 64, 60], A1: [167, 161, 40, 52], PAL1: [50, 243, 72, 26], V6: [253, 369, 64, 60], V3: [68, 493, 64, 64], V5: [154, 463, 64, 60], V4: [106, 529, 64, 60] };
const LEDS = { VM1: [247, 111], EV1: [20, 147], A1: [235, 193], V6: [320, 365], V3: [20, 526], V5: [258, 493], V4: [208, 557] };

const split = a => { const [reg, bit] = a.split('.').map(Number); return { reg, bit }; };
const bitScale = n => ({ mode: 'expression', readExpression: `(this >> ${n}) & 1` });
const linear = (rawHigh, scaledLow, scaledHigh) => ({ mode: 'linear', rawLow: 0, rawHigh, scaledLow, scaledHigh });

/** tags du filtre L : [{name, reg, type, scale, description}] (reg = registre Lookout 4xxxx) */
function filterTags(L) {
    const f = FILTRES[L];
    const k = 'ABCDE'.indexOf(L);
    const out = [];
    const bit = (name, a, description) => { const { reg, bit: b } = split(a); out.push({ name, reg, scale: bitScale(b - 1), description: `${description} [${a}]` }); };
    const valve = (eq, label, [open, closed]) => {
        bit(`${eq}${L}_1`, open, `${label} : ouverte (1ʳᵉ adresse animator)`);
        bit(`${eq}${L}_2`, closed, `${label} : fermée (2ᵉ adresse animator)`);
    };
    valve('VM1', `Vanne motorisée VM1${L} entrée eau brute`, f.vm1);
    valve('V3', `Vanne modulante V3${L} sortie eau filtrée`, f.v3);
    valve('V4', `Vanne V4${L} arrivée air de lavage`, f.v4);
    valve('V5', `Vanne V5${L} arrivée eau de lavage`, f.v5);
    valve('V6', `Vanne V6${L} évacuation eau de lavage`, f.v6);
    bit(`A1${L}`, f.a1[0], `Agitateur mélange rapide filtre ${L} : en marche`);
    bit(`AlarmA1${L}`, f.a1[1], `DEFAUT AGITATEUR A1${L}`);
    bit(`EV1${L}`, f.ev1, `Électrovanne injection réactifs filtre ${L}`);
    bit(`AlarmPAL1${L}`, f.pal1, `DEFAUT PAL1${L} (pression basse)`);
    for (const [eq, list] of Object.entries(f.alarms)) {
        for (const [kind, a] of list) { bit(alarmName(eq, L, kind), a, `${ALARM_TEXT[kind]} ${eq}${L}`); }
    }
    bit(`HS_FILTRE_${L}`, f.hs, `Filtre ${L} hors service`);
    for (const a of f.voyants) { bit(`VOYANT_${a.replace('.', '_')}`, a, `Voyant sans nom de l'écran ZOOM du filtre ${L}`); }
    out.push({ name: `LIT1${L}`, reg: 40100 + k, scale: linear(10, 0, 1), description: `Niveau filtre ${L} (cm) = reg ÷ 10 [${40100 + k}]` });
    out.push({ name: `PIT1${L}`, reg: 40120 + k, scale: linear(1000, 0, 1), description: `Pression de colmatage filtre ${L} (bar) = reg ÷ 1000 [${40120 + k}]` });
    out.push({ name: `POSITION_V3${L}`, reg: 41003 + k, scale: linear(10000, 100, 0), description: `Position vanne V3${L} (%) = 100 - reg ÷ 100 [${41003 + k}]` });
    // phase du cycle de lavage : bits d'un registre, ou de deux registres consécutifs (UInt32, 1ᵉʳ registre = mot haut)
    const bits = f.phases.map(split);
    const first = Math.min(...bits.map(b => b.reg));
    const two = bits.some(b => b.reg !== first);
    const list = bits.map((b, i) => `[${(b.reg - first ? 0 : two ? 16 : 0) + b.bit - 1},${JSON.stringify(PHASES[i])}]`).join(',');
    out.push({
        name: `ETAT_FILTRE_${L}`, reg: first, type: two ? 'UInt32' : 'UInt16',
        scale: { mode: 'expression', readExpression: `(function (v) { var p = [${list}]; for (var i = p.length - 1; i >= 0; i--) { if ((v >>> p[i][0]) & 1) { return p[i][1]; } } return 'ARRET'; })(this)` },
        description: `Phase du filtre ${L} (bits ${f.phases[0]} à ${f.phases[6]})`
    });
    // même phase en numéro (1 à 7 dans l'ordre de PHASES, 0 = arrêt) : couleur de la phase en clair
    out.push({
        name: `PHASE_FILTRE_${L}`, reg: first, type: two ? 'UInt32' : 'UInt16',
        scale: { mode: 'expression', readExpression: `(function (v) { var p = [${bits.map(b => (b.reg - first ? 0 : two ? 16 : 0) + b.bit - 1).join(',')}]; for (var i = p.length - 1; i >= 0; i--) { if ((v >>> p[i]) & 1) { return i + 1; } } return 0; })(this)` },
        description: `Numéro de la phase du filtre ${L} : 1 abaissement à 7 filtration, 0 arrêt (bits ${f.phases[0]} à ${f.phases[6]})`
    });
    return out;
}

/** équipement -> noms des alarmes, pour les cadres */
function frameAlarms(L) {
    const f = FILTRES[L];
    const r = { VM1: [], A1: [`AlarmA1${L}`], PAL1: [`AlarmPAL1${L}`], V6: [], V3: [], V5: [], V4: [] };
    for (const [eq, list] of Object.entries(f.alarms)) { r[eq] = list.map(([kind]) => alarmName(eq, L, kind)); }
    return r;
}

function alarmOf(name, tagId, text, group) {
    const level = enabled => ({ enabled, checkdelay: 1, min: 1, max: 1, timedelay: 1, text: enabled ? text : '', group, ackmode: 'ackactive', bkcolor: RED, color: '#ffffff' });
    return { name, property: { variableId: tagId, permission: null }, highhigh: level(false), high: level(true), low: level(false), info: level(false), actions: { enabled: false, values: [] } };
}

function patch(p, L) {
    const site = `Filtre_${L}`;
    const v = p.hmi.views.find(x => x.name === `Filtre ${L}`);
    if (!v) { throw new Error(`${site} : page « Filtre ${L} » absente`); }

    // 1. device et état de connexion (comme un device ajouté depuis l'éditeur)
    const dev = p.devices.automate || (p.devices.automate = { ...JSON.parse(JSON.stringify(DEVICE)), tags: {} });
    const fuxa = Object.values(p.devices).find(d => d.type === 'FuxaServer');
    if (fuxa && !Object.values(fuxa.tags).some(t => t.memaddress === 'automate')) {
        const id = 't_automate_status';
        fuxa.tags[id] = { id, name: 'Automate Connection Status', label: 'Automate Connection Status', value: '', type: 'number', memaddress: 'automate', daq: { enabled: false, interval: 60, changed: false, restored: false }, init: '', sysType: 1 };
    }

    // 2. tags : par nom, un tag existant garde son id et son historique
    const wanted = filterTags(L);
    const byName = {};
    for (const t of Object.values(dev.tags)) { byName[t.name] = t; }
    const obsolete = Object.values(dev.tags).filter(t => !wanted.some(w => w.name === t.name));
    for (const t of obsolete) { delete dev.tags[t.id]; }
    const ids = {};
    for (const w of wanted) {
        const old = byName[w.name];
        const id = old ? old.id : 't_' + w.name.toLowerCase();
        dev.tags[id] = {
            ...(old || { daq: { enabled: true, interval: 5, changed: true, restored: false }, init: '', format: null }),
            id, name: w.name, label: w.name, type: w.type || 'UInt16', memaddress: '400000', address: String(w.reg - 40000), divisor: 1,
            description: w.description, scale: w.scale, direction: 'R'
        };
        delete dev.tags[id].value;
        delete dev.tags[id].timestamp;
        ids[w.name] = id;
    }

    // 3. alarmes du filtre (les autres alarmes du site ne changent pas)
    const group = `Filtre ${L}`;
    const alarmTags = wanted.filter(w => w.name.startsWith('Alarm'));
    p.alarms = (p.alarms || []).filter(a => !obsolete.some(t => t.id === a.property.variableId) && !alarmTags.some(w => w.name === a.name));
    for (const w of alarmTags) { p.alarms.push(alarmOf(w.name, ids[w.name], w.description.replace(/ \[.*\]$/, ''), group)); }

    // 4. objets du synoptique
    const bind = (itemId, tagName, name) => {
        const it = v.items[itemId];
        if (!it) { throw new Error(`${site} : objet ${itemId} absent`); }
        it.property.variableId = ids[tagName];
        it.property.variableSrc = 'automate';
        if (name) { it.name = name; }
    };
    bind('VAL_fd0018', `LIT1${L}`, `LIT1${L} - Niveau filtre (cm)`);
    bind('VAL_fd001x', `POSITION_V3${L}`, `V3${L} - Ouverture (%)`);
    bind('VAL_fd002x', `PIT1${L}`);
    bind('VAL_fd0039', `ETAT_FILTRE_${L}`);
    bind('GSE_fd000t', `AlarmPAL1${L}`);

    let svg = v.svgcontent;
    // voyants d'état (blanc = en marche / ouverte, gris = arrêt / fermée)
    let leds = '';
    for (const [eq, [cx, cy]] of Object.entries(LEDS)) {
        const tagName = eq === 'A1' || eq === 'EV1' ? `${eq}${L}` : `${eq}${L}_1`;
        const id = `GSE_auto_${eq.toLowerCase()}${L.toLowerCase()}`;
        const name = `${eq}${L} - Voyant état (${tagName})`;
        if (!v.items[id]) {
            leds += `\n  <g data-name="${name}" type="svg-ext-gauge_semaphore" id="${id}">\n   <ellipse stroke="#000000" fill="#5f6b7a" ry="5" rx="5" cy="${cy}" cx="${cx}" id="${id}_e"/>\n  </g>`;
        }
        v.items[id] = {
            id, type: 'svg-ext-gauge_semaphore', name, label: 'Semaphore', hide: false, lock: false,
            property: { events: [], actions: [], variableId: ids[tagName], variableSrc: 'automate', ranges: [{ min: 0, max: 0, color: '#5f6b7a', stroke: '' }, { min: 1, max: 1, color: '#f2f4f7', stroke: '' }] }
        };
    }

    // cadres d'alarme : refaits à chaque passage (un cadre par alarme, FUXA ne garde qu'une variable par clignotement)
    for (const id of Object.keys(v.items)) { if (id.startsWith('SHE_alarm_')) { delete v.items[id]; } }
    svg = svg.replace(/\n\s*<g data-name="[^"]*" id="SHE_alarm_[^"]*" type="svg-ext-shapes-objet">[\s\S]*?<\/g>/g, '');
    let frames = '';
    let n = 0;
    for (const [eq, names] of Object.entries(frameAlarms(L))) {
        const [x, y, w, h] = BOXES[eq];
        const key = `${eq.toLowerCase()}${L.toLowerCase()}`;
        for (const name of names) {
            const id = `SHE_alarm_${key}_${++n}`;
            frames += `\n  <g data-name="${eq}${L} - défaut ${name}" id="${id}" type="svg-ext-shapes-objet" fill="none" stroke="none">` +
                `\n   <rect id="svg_alarm_${key}_${n}" x="${x}" y="${y}" width="${w}" height="${h}" rx="6" ry="6" fill="none" stroke="none" stroke-width="3"/>` +
                '\n  </g>';
            v.items[id] = {
                id, type: 'svg-ext-shapes-objet', name: `${eq}${L} - défaut ${name}`, label: 'Shapes', hide: false, lock: false,
                property: {
                    events: [],
                    actions: [{
                        variableId: ids[name], variableSrc: 'automate', bitmask: 0, range: { min: 1, max: 1 }, type: 'blink',
                        options: { strokeA: RED, strokeB: RED, fillA: 'rgba(255,65,54,0.35)', fillB: 'none', interval: 500 }
                    }]
                }
            };
        }
    }
    // voyants puis cadres au-dessus de tout : à la fin du calque
    const end = svg.lastIndexOf('</g>');
    v.svgcontent = svg.slice(0, end) + leds + frames + '\n ' + svg.slice(end);

    // 5. courbe de la page (pression de colmatage + niveau), en-tête avec l'indicateur d'alarmes
    const chartId = `chart_filtre_${L.toLowerCase()}`;
    p.charts = p.charts || [];
    let chart = p.charts.find(c => c.id === chartId);
    if (!chart) { chart = { id: chartId, name: `Filtre ${L}`, lines: [] }; p.charts.push(chart); }
    chart.lines = [
        { device: 'Automate', id: ids[`PIT1${L}`], name: `PIT1${L}`, label: `PIT1${L}`, color: RED, yaxis: 1, lineInterpolation: 0, spanGaps: true },
        { device: 'Automate', id: ids[`LIT1${L}`], name: `LIT1${L}`, label: `LIT1${L}`, color: '#64a0ff', yaxis: 2, lineInterpolation: 0, spanGaps: true }
    ];
    p.hmi.layout.header = p.hmi.layout.header || {};
    p.hmi.layout.header.alarms = 'fix';

    // auto-contrôle : chaque objet lié pointe sur un tag du device, pas deux tags sur le même bit
    const tagIds = new Set(Object.keys(dev.tags));
    const used = JSON.stringify(v.items).match(/"variableId":"[^"]+"/g).map(s => s.slice(14, -1));
    for (const id of used) { if (!tagIds.has(id) && !Object.values(p.devices).some(d => d.tags && d.tags[id])) { throw new Error(`${site} : objet lié au tag inconnu ${id}`); } }
    const seen = {};
    for (const t of Object.values(dev.tags)) {
        const key = t.address + ' ' + t.scale.readExpression;
        if (seen[key]) { throw new Error(`${site} : ${t.name} et ${seen[key]} lisent le même bit`); }
        seen[key] = t.name;
    }
    return { tags: wanted.length, removed: obsolete.map(t => t.name), alarms: alarmTags.length, leds: leds ? 7 : 0, frames: n };
}

module.exports = { FILTRES, filterTags, frameAlarms };

if (require.main === module) {
    const dry = process.argv.includes('--dry');
    const letters = process.argv.slice(2).filter(a => /^[A-E]$/.test(a));
    (async () => {
        for (const L of letters.length ? letters : [...'ABCDE']) {
            const url = `http://localhost:1881/site/Filtre_${L}/api/project`;
            const p = await (await fetch(url)).json();
            const before = JSON.stringify(p);
            const r = patch(p, L);
            if (dry) { console.log(`Filtre_${L} (essai)`, JSON.stringify(r)); continue; }
            fs.mkdirSync(BACKUP, { recursive: true });
            fs.writeFileSync(path.join(BACKUP, `Filtre_${L}-avant-tags.json`), before);
            const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(p) });
            console.log(`Filtre_${L}`, JSON.stringify(r), 'POST', res.status);
        }
    })().catch(e => { console.error('ERREUR', e.message); process.exit(1); });
}
