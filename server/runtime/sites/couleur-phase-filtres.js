/**
 * Pages des filtres A à E : la case de la phase en clair (bas de la carte « État du filtre ») prend la couleur de la phase,
 * comme la ligne allumée de la liste : orange pendant le lavage (phases 1 à 6), vert en filtration (7), gris clair à l'arrêt (0).
 * Le texte passe en foncé pour rester lisible sur ces fonds clairs. Les 7 lignes de la liste ne changent pas.
 * La couleur suit le tag PHASE_FILTRE_x (numéro 1 à 7, même registre que ETAT_FILTRE_x).
 * Ne modifie que la vue enregistrée (pas de régénération). Une page déjà faite est refusée. Copie de sauvegarde avant.
 * Usage : node server/runtime/sites/couleur-phase-filtres.js [--dry] [A B C D E]
 */
'use strict';

const fs = require('fs');
const path = require('path');
const assert = require('assert');
const { filterTags } = require('./filtres-automate');

const BACKUP = path.join(__dirname, '../../_appdata/backup-palette');
const CASE = 'svg_fd003a';
const TEXTE = 'VAL_fd0039';
const ARRET = '#CBD5E1';
const LAVAGE = '#FDBA74';
const FILTRATION = '#86EFAC';
const ENCRE = '#0F172A';
const RANGES = [[0, 0, ARRET], [1, 6, LAVAGE], [7, 7, FILTRATION]].map(([min, max, color]) => ({ min, max, color, stroke: '' }));

function patch(p, L) {
    const l = L.toLowerCase();
    const v = p.hmi.views.find(x => x.name === `Filtre ${L}`);
    assert(v, `Filtre ${L} : page absente`);
    const gid = `SHE_phase_case_${l}`;
    assert(!v.items[gid], `Filtre ${L} : déjà fait`);
    const dev = p.devices.automate;
    const w = filterTags(L).find(t => t.name === `PHASE_FILTRE_${L}`);
    const etat = Object.values(dev.tags).find(t => t.name === `ETAT_FILTRE_${L}`);
    assert(w && etat, `Filtre ${L} : tags de phase absents`);
    const tagId = `t_phase_filtre_${l}`;
    dev.tags[tagId] = { ...JSON.parse(JSON.stringify(etat)), id: tagId, name: w.name, label: w.name, type: w.type, address: String(w.reg - 40000), scale: w.scale, description: w.description };

    let svg = v.svgcontent;
    // la case entre dans un groupe coloré par le numéro de phase (la couleur s'applique aux enfants svg_*)
    const m = new RegExp(`<rect\\b[^>]*\\sid="${CASE}"[^>]*/>`).exec(svg);
    assert(m, `Filtre ${L} : case ${CASE} absente`);
    const rect = m[0].replace(/\sfill="[^"]*"/, ` fill="${ARRET}"`).replace(/\sstroke="[^"]*"/, ` stroke="${ENCRE}"`);
    svg = svg.replace(m[0], `<g data-name="Couleur de la phase" id="${gid}" type="svg-ext-shapes-objet">${rect}</g>`);
    v.items[gid] = { id: gid, type: 'svg-ext-shapes-objet', name: `Filtre ${L} - couleur de la phase`, label: 'Shapes', hide: false, lock: false,
        property: { events: [], actions: [], variableId: tagId, variableSrc: 'automate', ranges: RANGES } };

    // texte de la phase en foncé
    const debut = svg.lastIndexOf('<g', svg.indexOf(`id="${TEXTE}"`));
    const fin = svg.indexOf('</g>', debut);
    assert(debut > 0, `Filtre ${L} : ${TEXTE} absent`);
    svg = svg.slice(0, debut) + svg.slice(debut, fin).replace(/\s(fill|stroke)="[^"]*"/g, ` $1="${ENCRE}"`) + svg.slice(fin);

    for (const id of Object.keys(v.items)) { assert(svg.includes(`id="${id}"`) || !v.svgcontent.includes(`id="${id}"`), `Filtre ${L} : objet ${id} perdu`); }
    v.svgcontent = svg;
    return { tag: w.name };
}

// une seule couleur pour chaque numéro de phase
for (let n = 0; n <= 7; n++) { assert.strictEqual(RANGES.filter(r => n >= r.min && n <= r.max).length, 1, `phase ${n}`); }

(async () => {
    const dry = process.argv.includes('--dry');
    const lettres = process.argv.slice(2).filter(a => /^[A-E]$/.test(a));
    for (const L of lettres.length ? lettres : [...'ABCDE']) {
        const url = `http://localhost:1881/site/Filtre_${L}/api/project`;
        const txt = await (await fetch(url)).text();
        const p = JSON.parse(txt);
        const r = patch(p, L);
        if (dry) { console.log(`Filtre_${L} (essai)`, r); continue; }
        fs.mkdirSync(BACKUP, { recursive: true });
        fs.writeFileSync(path.join(BACKUP, `Filtre_${L}-avant-couleur-phase.json`), txt);
        const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(p) });
        console.log(`Filtre_${L}`, r, 'POST', res.status);
    }
})().catch(e => { console.error('ERREUR', e.message); process.exit(1); });
