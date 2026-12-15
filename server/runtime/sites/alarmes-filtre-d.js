// Filtre D : alarmes visibles (cadre rouge clignotant sur l'équipement en défaut, indicateur d'alarmes dans l'en-tête)
// et palette calme (fonds neutres, voyants « marche / ouvert » en blanc au lieu du vert).
// Modifie seulement les éléments nécessaires du projet enregistré (le hub FUXA doit tourner sur :1881),
// copie de sauvegarde dans server/_appdata/backup-palette/. Usage : node server/runtime/sites/alarmes-filtre-d.js
const fs = require('fs');
const path = require('path');
// copies de sauvegarde des projets avant modification (dossier ignoré par git)
const BACKUP = path.join(__dirname, '..', '..', '_appdata', 'backup-palette');
const URL = 'http://localhost:1881/site/Filtre_D/api/project';
const VIEW = 'Filtre D';
const PANEL = '#3b4656';
const RED = '#ff4136';

// équipement -> zone du cadre et alarmes de l'équipement
const EQUIPMENTS = [
    { key: 'vm1d', label: 'VM1D', box: [130, 81, 64, 60], alarms: ['AlarmVM1DTHERMIQUE', 'AlarmVM1DEFFORT', 'AlarmVM1DECH', 'AlarmVM1DDISC'] },
    { key: 'a1d', label: 'A1D', box: [167, 161, 40, 52], alarms: ['AlarmA1D'] },
    { key: 'pal1d', label: 'PAL1D', box: [50, 243, 72, 26], alarms: ['AlarmPAL1D'] },
    { key: 'v6d', label: 'V6D', box: [253, 369, 64, 60], alarms: ['AlarmV6DTHERMIQUE', 'AlarmV6DECH', 'AlarmV6DDISC'] },
    { key: 'v3d', label: 'V3D', box: [68, 493, 64, 64], alarms: ['AlarmV3DEFFORT', 'AlarmV3DECH', 'AlarmV3D_40022_4'] },
    { key: 'v5d', label: 'V5D', box: [154, 463, 64, 60], alarms: ['AlarmV5DTHERMIQUE', 'AlarmV5DEFFORT', 'AlarmV5DECH', 'AlarmV5DDISC'] },
    { key: 'v4d', label: 'V4D', box: [106, 529, 64, 60], alarms: ['AlarmV4DTHERMIQUE', 'AlarmV4DEFFORT', 'AlarmV4DECH', 'AlarmV4DDISC'] }
];

(async () => {
    const p = await (await fetch(URL)).json();
    const v = p.hmi.views.find(x => x.name === VIEW);
    const tags = {};
    for (const t of Object.values(p.devices.automate.tags)) { tags[t.name] = t.id; }
    let svg = v.svgcontent;
    if (svg.includes('SHE_alarm_')) { throw new Error('cadres déjà présents'); }
    fs.mkdirSync(BACKUP, { recursive: true });
    fs.writeFileSync(path.join(BACKUP, 'Filtre_D.json'), JSON.stringify(p));

    // 1. palette calme : bandeau du canal et case « DEPUIS REACTIFS » en neutre
    svg = svg.replace(/(<rect id="svg_fd0001"[^>]*fill=")#1e4fd6"/, `$1${PANEL}"`)
        .replace(/(<rect id="svg_fd000b"[^>]*fill=")#ef6c00"/, `$1${PANEL}"`);
    // voyants d'état : 1 (marche / ouvert) en blanc au lieu du vert ; PAL1D reste rouge (c'est un défaut)
    for (const it of Object.values(v.items)) {
        if (it.type === 'svg-ext-gauge_semaphore' && it.id !== 'GSE_fd000t') {
            for (const r of it.property.ranges || []) { if (r.color === '#2ecc40') { r.color = '#f2f4f7'; } }
        }
    }

    // 2. un cadre par alarme, au-dessus de l'équipement (FUXA ne garde qu'une variable par clignotement)
    let frames = '';
    let n = 0;
    for (const eq of EQUIPMENTS) {
        const [x, y, w, h] = eq.box;
        for (const name of eq.alarms) {
            const tagId = tags[name];
            if (!tagId) { throw new Error('tag inconnu ' + name); }
            const id = `SHE_alarm_${eq.key}_${++n}`;
            frames += `\n  <g data-name="${eq.label} - défaut ${name}" id="${id}" type="svg-ext-shapes-objet">` +
                `\n   <rect id="svg_alarm_${eq.key}_${n}" x="${x}" y="${y}" width="${w}" height="${h}" rx="6" ry="6" fill="none" stroke="none" stroke-width="3"/>` +
                `\n  </g>`;
            v.items[id] = {
                id, type: 'svg-ext-shapes-objet', name: `${eq.label} - défaut ${name}`, label: 'Shapes', hide: false, lock: false,
                property: {
                    events: [],
                    actions: [{
                        variableId: tagId, variableSrc: 'automate', bitmask: 0, range: { min: 1, max: 1 }, type: 'blink',
                        options: { strokeA: RED, strokeB: RED, fillA: 'rgba(255,65,54,0.35)', fillB: 'none', interval: 500 }
                    }]
                }
            };
        }
    }
    // the frames on top of everything: at the end of the layer
    const end = svg.lastIndexOf('</g>');
    svg = svg.slice(0, end) + frames + '\n ' + svg.slice(end);
    v.svgcontent = svg;

    // 3. indicateur d'alarmes dans l'en-tête (cloche + nombre d'alarmes actives, liste au clic)
    p.hmi.layout.header.alarms = 'fix';

    const r = await fetch(URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(p) });
    console.log('cadres', n, 'POST', r.status);
})().catch(e => { console.error('ERREUR', e.message); process.exit(1); });
