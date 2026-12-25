/**
 * Page REGLAGES FILTRES redessinée sur le modèle « cartes » (titre, RETOUR et fond de page comme avant) : une carte par filtre avec la couleur
 * du filtre dans Lookout (A rouge, B bleu, C magenta, D noir, E rose), une ligne par consigne : libellé, case bleu marine
 * (chiffres blancs, en gras), unité.
 * Les objets gardent leurs identifiants (cases de saisie liées aux tags, RETOUR, VISUALISATION) : seul le dessin change.
 * La case de saisie affiche la valeur de l'automate et sert à la modifier : les anciennes valeurs en lecture
 * (en double avec la case) sont retirées.
 * Usage : node server/runtime/sites/modele-reglages-filtres.js [--dry] [--force]
 */
'use strict';

const fs = require('fs');
const path = require('path');

const URL = 'http://localhost:1881/site/REGLAGES_FILTRES/api/project';
const VIEW = 'REGLAGES FILTRES';
const DRY = process.argv.includes('--dry');
const FORCE = process.argv.includes('--force');

// couleur de chaque filtre (Lookout, PDF p.9) ; D : carte noire, bordure grise pour rester visible sur le fond
const FILTRES = {
    A: { main: '#ff2b2b', border: '#ff2b2b' },
    B: { main: '#2f5bff', border: '#2f6bff' },
    C: { main: '#e03cf0', border: '#e03cf0' },
    D: { main: '#1b1b1b', border: '#9aa3ad' },
    E: { main: '#ff1f8f', border: '#ff1f8f' }
};
const POS = { A: [20, 92], B: [437, 92], C: [855, 92], D: [20, 405], E: [855, 405] };
const W = 405, H = 300;
const LIBELLES = [
    ['ABAISSEMENT NIVEAU'],
    ["TEMPS LAVAGE À L'AIR"],
    ["TEMPS LAVAGE À L'AIR", "+ PETIT DÉBIT D'EAU"],
    ['TEMPS DÉGAZAGE'],
    ['TEMPS LAVAGE', "+ GRAND DÉBIT D'EAU"],
    ['REMISE À NIVEAU']
];
const BG = '#4f5d70ff';   // fond de la page comme avant
const CASE = '#000652';   // bleu marine : cases des chiffres et des unités

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const b36 = id => parseInt(id.replace(/^[A-Z]+_pf/, ''), 36);

/** objets existants, rangés par filtre puis par ligne (ordre des identifiants = ordre des lignes) */
function readItems(view) {
    const out = { panel: {}, rows: {}, values: [] };
    for (const it of Object.values(view.items)) {
        const name = it.name || '';
        let m = name.match(/^Filtre ([A-E]) - panneau$/);
        if (m) { out.panel[m[1]] = it.id; continue; }
        m = name.match(/^Filtre ([A-E]) - (.+) - (étiquette|valeur|consigne)/);
        if (!m) { continue; }
        const key = m[1] + '|' + m[2];
        const row = out.rows[key] = out.rows[key] || { L: m[1], label: null, input: null, unit: (name.match(/\((\w+)\)$/) || [])[1] };
        if (m[3] === 'étiquette') { row.label = it.id; } else if (m[3] === 'consigne') { row.input = it.id; row.unit = (name.match(/\((\w+)\)$/) || [])[1]; } else { out.values.push(it.id); }
    }
    const byFilter = {};
    for (const r of Object.values(out.rows)) { (byFilter[r.L] = byFilter[r.L] || []).push(r); }
    for (const L of Object.keys(byFilter)) { byFilter[L].sort((a, b) => b36(a.label) - b36(b.label)); }
    return { panel: out.panel, rows: byFilter, values: out.values };
}

/** identifiants du foreignObject et du champ d'une case de saisie, repris du dessin actuel */
function inputIds(svg, id) {
    const g = svg.match(new RegExp(`<g[^>]* id="${id}"[\\s\\S]*?</g>`));
    const fo = g && g[0].match(/<foreignObject[^>]* id="([^"]+)"/);
    const inp = g && g[0].match(/<INPUT[^>]* id="([^"]+)"/i);
    if (!fo || !inp) { throw new Error(`case de saisie ${id} : identifiants introuvables`); }
    return { fo: fo[1], input: inp[1] };
}

function card(L, rows, panelId, svg) {
    const [x, y] = POS[L];
    const c = FILTRES[L];
    let s = `  <g data-name="Filtre ${L} - panneau" id="${panelId}" type="svg-ext-shapes-objet">
   <rect x="${x}" y="${y}" width="${W}" height="${H}" rx="12" fill="#0c1524" stroke="${c.border}" stroke-width="3" filter="url(#rf_glow)"/>
   <rect x="${x + 2}" y="${y + 2}" width="${W - 4}" height="52" rx="10" fill="url(#rf_grad_${L})"/>
   <text x="${x + W / 2}" y="${y + 40}" font-family="Arial" font-size="30" font-weight="bold" fill="#ffffff" text-anchor="middle">FILTRE ${L}</text>
  </g>\n`;
    rows.forEach((r, i) => {
        const ry = y + 64 + i * 38.5;
        const lines = LIBELLES[i];
        const ids = inputIds(svg, r.input);
        const texts = lines.length === 1
            ? `   <text x="${x + 26}" y="${ry + 23}" font-family="Arial" font-size="15" font-weight="bold" fill="#ffffff" text-anchor="start">${esc(lines[0])}</text>\n`
            : lines.map((t, k) => `   <text x="${x + 26}" y="${ry + 15 + k * 15}" font-family="Arial" font-size="14" font-weight="bold" fill="#ffffff" text-anchor="start">${esc(t)}</text>\n`).join('');
        s += `  <g data-name="Filtre ${L} - ligne ${i + 1} - étiquette" id="${r.label}" type="svg-ext-shapes-objet">
   <rect x="${x + 12}" y="${ry}" width="${W - 24}" height="34" rx="6" fill="#121d30" stroke="#26354d"/>
${texts}  </g>
  <g data-name="consigne" id="${r.input}" type="svg-ext-html_input" fill="${CASE}" stroke="${CASE}">
   <rect stroke-width="0.5" x="${x + 232}" y="${ry + 2}" width="100" height="30" rx="5"/>
   <foreignObject x="${x + 232}" y="${ry + 2}" height="30" width="100" id="${ids.fo}">
    <INPUT style="width: calc(100% - 2px); height: calc(100% - 2px); box-sizing: border-box; padding: 0; text-align: center; border: none; border-radius: 5px; font-size: 24px; font-weight: bold; font-family: Arial; background-color: ${CASE}; color: #ffffff;" type="text" id="${ids.input}"/>
   </foreignObject>
  </g>
  <rect x="${x + 340}" y="${ry + 2}" width="45" height="30" rx="5" fill="${CASE}" stroke="#2a3a8a"/>
  <text x="${x + 362.5}" y="${ry + 23}" font-family="Arial" font-size="17" font-weight="bold" fill="#ffffff" text-anchor="middle">${esc(r.unit || '')}</text>\n`;
    });
    return s;
}

function build(view, items) {
    const svg = view.svgcontent;
    const find = re => Object.values(view.items).find(it => re.test(it.name || ''));
    const title = find(/^Titre REGLAGES/), retour = find(/^Bouton RETOUR/), visu = find(/^Commutateur PARAMETRAGE/);
    const grads = Object.entries(FILTRES).map(([L, c]) => `  <linearGradient id="rf_grad_${L}" x1="0" y1="0" x2="1" y2="0">
   <stop offset="0" stop-color="${c.main}" stop-opacity="0.95"/>
   <stop offset="1" stop-color="${c.main}" stop-opacity="${L === 'D' ? '0.6' : '0.3'}"/>
  </linearGradient>`).join('\n');
    let out = `<svg width="1280" height="720" xmlns="http://www.w3.org/2000/svg" xmlns:svg="http://www.w3.org/2000/svg" xmlns:html="http://www.w3.org/1999/xhtml">
 <defs>
  <filter id="rf_glow" x="-10%" y="-10%" width="120%" height="120%">
   <feGaussianBlur in="SourceGraphic" stdDeviation="4" result="flou"/>
   <feMerge><feMergeNode in="flou"/><feMergeNode in="SourceGraphic"/></feMerge>
  </filter>
${grads}
 </defs>
 <g>
  <title>Layer 1</title>
  <g data-name="Titre REGLAGES DES PARAMETRES" id="${title.id}" type="svg-ext-shapes-objet">
   <rect x="20" y="18" width="1060" height="56" fill="#e6e9ed" stroke="#7d828a"/>
   <text x="550" y="54" font-family="Arial" font-size="22" font-weight="bold" fill="#222" text-anchor="middle">REGLAGES DES PARAMETRES</text>
  </g>
  <g data-name="Bouton RETOUR" id="${retour.id}" type="svg-ext-shapes-objet">
   <rect x="1095" y="18" width="165" height="56" fill="#e6e9ed" stroke="#7d828a"/>
   <text x="1177.5" y="54" font-family="Arial" font-size="22" font-weight="bold" fill="#222" text-anchor="middle">RETOUR</text>
  </g>
`;
    for (const L of Object.keys(FILTRES)) { out += card(L, items.rows[L], items.panel[L], svg); }
    out += `  <text x="640" y="540" font-family="Arial" font-size="28" font-weight="bold" fill="#ffffff" text-anchor="middle">PARAMÉTRAGE</text>
  <text x="640" y="572" font-family="Arial" font-size="28" font-weight="bold" fill="#ffffff" text-anchor="middle">FILTRES</text>
  <g data-name="Commutateur PARAMETRAGE FILTRES / VISUALISATION" id="${visu.id}" type="svg-ext-shapes-objet">
   <rect x="520" y="592" width="240" height="48" rx="10" fill="#1452c4" stroke="#4da3ff" stroke-width="2" filter="url(#rf_glow)"/>
   <text x="640" y="624" font-family="Arial" font-size="22" font-weight="bold" fill="#ffffff" text-anchor="middle">VISUALISATION</text>
  </g>
 </g>
</svg>`;
    return out;
}

async function run() {
    const project = await (await fetch(URL)).json();
    const view = project.hmi.views.find(v => v.name === VIEW);
    if (!view) { throw new Error(`vue « ${VIEW} » introuvable`); }
    if (view.svgcontent.includes('rf_glow') && !FORCE) { console.log('déjà au nouveau modèle, rien à faire (--force pour refaire)'); return; }

    const items = readItems(view);
    for (const L of Object.keys(FILTRES)) {
        const rows = items.rows[L] || [];
        if (rows.length !== 6 || rows.some(r => !r.label || !r.input) || !items.panel[L]) { throw new Error(`filtre ${L} : lignes incomplètes`); }
    }
    const svg = build(view, items);
    const items2 = Object.assign({}, view.items);
    items.values.forEach(id => { delete items2[id]; });
    // contrôles : chaque objet dessiné reste dans le dessin, 30 cases de saisie, chaque case garde son tag
    // (l'éditeur de FUXA peut ajouter un objet sans dessin, ex. OXC_site_configuration : on le laisse tel quel)
    for (const id of Object.keys(items2)) { if (view.svgcontent.includes(`id="${id}"`) && !svg.includes(`id="${id}"`)) { throw new Error(`objet ${id} absent du dessin`); } }
    const inputs = Object.values(items2).filter(it => it.type === 'svg-ext-html_input');
    if (inputs.length !== 30 || inputs.some(it => !it.property.variableId)) { throw new Error('cases de saisie : 30 attendues, toutes liées à un tag'); }

    const backup = path.join(__dirname, '../../_appdata/backup-palette/REGLAGES_FILTRES-avant-modele.json');
    if (!fs.existsSync(backup)) { fs.writeFileSync(backup, JSON.stringify(project)); }
    view.svgcontent = svg;
    view.items = items2;
    view.profile.bkcolor = BG;
    console.log(DRY ? '(essai)' : '', { cases: inputs.length, valeursRetirees: items.values.length });
    if (!DRY) { console.log('POST', (await fetch(URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(project) })).status); }
}

run().catch(err => { console.error(err.message); process.exit(1); });
