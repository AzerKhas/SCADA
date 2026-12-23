/**
 * Page AUTRES REGLAGES redessinée sur le modèle « cartes » de REGLAGES FILTRES (titre, RETOUR et fond de page comme avant) :
 * une carte par bloc de la page Lookout (PDF p.10) avec sa couleur : V1 jaune, V2 vert, V7 gris, pompes d'injection orange,
 * pompes d'échantillonnage bleu. Cases des chiffres et des unités en bleu marine, chiffres blancs en gras.
 * Les objets gardent leurs identifiants (cases de saisie liées aux tags, valeurs, RETOUR) : seul le dessin change.
 * Usage : node server/runtime/sites/modele-autres-reglages.js [--dry] [--force]
 */
'use strict';

const fs = require('fs');
const path = require('path');

const URL = 'http://localhost:1881/site/AUTRES_REGLAGES/api/project';
const VIEW = 'AUTRES REGLAGES';
const DRY = process.argv.includes('--dry');
const FORCE = process.argv.includes('--force');

// couleurs des blocs dans Lookout (PDF p.10) ; texte foncé sur le jaune pour rester lisible
const CARTES = {
    V1: { main: '#f2d600', text: '#1b1b1b' },
    V2: { main: '#16c60c', text: '#ffffff' },
    V7: { main: '#8a8f96', text: '#ffffff' },
    INJ: { main: '#ff8000', text: '#ffffff' },
    ECH: { main: '#0a7cff', text: '#ffffff' }
};
const BG = '#4f5d70ff';
const CASE = '#000652';
const LIGNE = '#121d30';
const TOP = 92, H = 590;

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const txt = (x, y, size, s, { fill = '#ffffff', anchor = 'middle' } = {}) =>
    `<text x="${x}" y="${y}" font-family="Arial" font-size="${size}" font-weight="bold" fill="${fill}" text-anchor="${anchor}">${esc(s)}</text>`;

function build(view) {
    const svg = view.svgcontent;
    const byName = {};
    for (const it of Object.values(view.items)) { byName[(it.name || '').replace(/&#x27;/g, "'")] = it.id; }
    const id = name => { if (!byName[name]) { throw new Error(`objet « ${name} » introuvable`); } return byName[name]; };
    const used = new Set();
    const group = (gid, name, body) => { used.add(gid); return `  <g data-name="${esc(name)}" id="${gid}" type="svg-ext-shapes-objet">\n   ${body.join('\n   ')}\n  </g>\n`; };

    /** case de saisie : identifiants du foreignObject et du champ repris du dessin actuel */
    const input = (name, x, y, w, h) => {
        const gid = id(name);
        const g = svg.match(new RegExp(`<g[^>]* id="${gid}"[\\s\\S]*?</g>`));
        const fo = g && g[0].match(/<foreignObject[^>]* id="([^"]+)"/);
        const inp = g && g[0].match(/<INPUT[^>]* id="([^"]+)"/i);
        if (!fo || !inp) { throw new Error(`case de saisie ${gid} : identifiants introuvables`); }
        used.add(gid);
        const fs = Math.round(Math.min(22, h * 0.7, w * 0.36));
        return `  <g data-name="${esc(name)}" id="${gid}" type="svg-ext-html_input" fill="${CASE}" stroke="${CASE}">
   <rect stroke-width="0.5" x="${x}" y="${y}" width="${w}" height="${h}" rx="5"/>
   <foreignObject x="${x}" y="${y}" height="${h}" width="${w}" id="${fo[1]}">
    <INPUT style="width: calc(100% - 2px); height: calc(100% - 2px); box-sizing: border-box; padding: 0; text-align: center; border: none; border-radius: 5px; font-size: ${fs}px; font-weight: bold; font-family: Arial; background-color: ${CASE}; color: #ffffff;" type="text" id="${inp[1]}"/>
   </foreignObject>
  </g>\n`;
    };
    /** valeur en lecture (débit injecté) : case bleu marine, chiffres blancs, l'identifiant du texte est gardé */
    const value = (name, x, y, w, h) => {
        const gid = id(name);
        const t = svg.match(new RegExp(`<g[^>]* id="${gid}"[\\s\\S]*?<text[^>]* id="([^"]+)"`));
        if (!t) { throw new Error(`valeur ${gid} : texte introuvable`); }
        used.add(gid);
        return `  <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="5" fill="${CASE}" stroke="#2a3a8a"/>
  <g data-name="${esc(name)}" id="${gid}" type="svg-ext-value" fill="#ffffff" stroke="#ffffff" font-size="20" font-family="Arial" text-anchor="middle" stroke-width="0">
   <text id="${t[1]}" x="${x + w / 2}" y="${y + h / 2 + 7}" font-family="Arial" font-size="20" font-weight="bold" fill="#ffffff" stroke="#ffffff" stroke-width="0" text-anchor="middle" xml:space="preserve">---</text>
  </g>\n`;
    };
    const unit = (x, y, w, h, s) => `  <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="5" fill="${CASE}" stroke="#2a3a8a"/>\n  ${txt(x + w / 2, y + h / 2 + 6, 16, s)}\n`;
    const label = (x, y, w, h, lines, size = 14) => [`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="6" fill="${LIGNE}" stroke="#26354d"/>`,
        ...lines.map((l, k) => txt(x + w / 2, y + h / 2 + 5 + (k - (lines.length - 1) / 2) * 15, size, l))];
    const panel = (key, x, w, h, titles) => {
        const c = CARTES[key];
        const head = titles.length > 1 ? 62 : 48;
        return [`<rect x="${x}" y="${TOP}" width="${w}" height="${h}" rx="12" fill="#0c1524" stroke="${c.main}" stroke-width="3" filter="url(#ar_glow)"/>`,
            `<rect x="${x + 2}" y="${TOP + 2}" width="${w - 4}" height="${head}" rx="10" fill="url(#ar_grad_${key})"/>`,
            ...titles.map((t, k) => txt(x + w / 2, TOP + 33 + k * 26 - (titles.length - 1) * 4, titles.length > 1 ? 17 : 26, t, { fill: c.text }))];
    };

    let out = '';
    // vannes V1, V2, V7 : réglage du débit puis valeur associée à chaque palier
    const VANNES = { V1: [1500, 150], V2: [500, 50], V7: [30, 3] };
    Object.entries(VANNES).forEach(([V, [max, step]], n) => {
        const x = 20 + n * 212, w = 200;
        out += group(id(`Panneau ${V}`), `Panneau ${V}`, [...panel(V, x, w, H, [V]), ...label(x + 8, TOP + 60, w - 16, 26, [`RÉGLAGE ${V}`], 13)]);
        out += input(`Réglage ${V} (L/s)`, x + 30, TOP + 92, 92, 36) + unit(x + 128, TOP + 92, 46, 36, 'L/s');
        for (let i = 0; i <= 10; i++) {
            const p = max - i * step, y = TOP + 140 + i * 40.5;
            out += group(id(`${V} - graduation ${p}`), `${V} - graduation ${p}`, label(x + 8, y, 96, 35, [`${p} L/s`], 14));
            out += input(`${V} - débit au palier ${p}`, x + 110, y, 82, 35);
        }
    });

    // pompes d'injection : temporisations, débits par tranche de turbidité, débits injectés
    {
        const x = 656, w = 374, cs = x + 10, cp = x + 136, cn = x + 262; // colonnes sulfate, polymère, NTU
        out += group(id("Tableau des pompes d'injection"), "Tableau des pompes d'injection", panel('INJ', x, w, H, ["POMPES D'INJECTION"]));
        out += group(id("POMPES D'INJECTION"), "POMPES D'INJECTION", []);
        out += group(id('Sulfate - tempo PD1A/B'), 'Sulfate - tempo PD1A/B', [...label(cs, TOP + 58, 120, 26, ['SULFATE']), ...label(cs, TOP + 88, 120, 26, ['TEMPO PD1A/B'], 13)]);
        out += group(id('Polymère - tempo PD2A/B'), 'Polymère - tempo PD2A/B', [...label(cp, TOP + 58, 120, 26, ['POLYMÈRE']), ...label(cp, TOP + 88, 120, 26, ['TEMPO PD2A/B'], 13)]);
        out += input('Tempo PD1A/B (mn)', cs, TOP + 120, 72, 34) + unit(cs + 76, TOP + 120, 44, 34, 'mn');
        out += input('Tempo PD2A/B (mn)', cp, TOP + 120, 72, 34) + unit(cp + 76, TOP + 120, 44, 34, 'mn');
        out += group(id('Titre NTU'), 'Titre NTU', [...label(cs, TOP + 168, 120, 26, ['DÉBIT (L/H)'], 13), ...label(cp, TOP + 168, 120, 26, ['DÉBIT (L/H)'], 13), ...label(cn, TOP + 168, 102, 26, ['NTU'], 15)]);
        ['< 5', '< 5 - 10 >', '< 10 - 15 >', '< 15 - 20 >', '< 20 - 25 >', '< 25 - 30 >', '< 30 - 50 >'].forEach((t, i) => {
            const y = TOP + 200 + i * 42;
            out += group(id(`Tranche NTU ${t}`), `Tranche NTU ${t}`, label(cn, y, 102, 36, [t], 15));
            out += input(`Sulfate - débit pour NTU ${t}`, cs, y, 120, 36) + input(`Polymère - débit pour NTU ${t}`, cp, y, 120, 36);
        });
        const y = TOP + 200 + 7 * 42 + 14;
        out += `  ${label(cn, y, 102, 36, ['DÉBIT', 'INJECTÉ'], 12).join('\n  ')}\n`;
        out += value('Débit sulfate injecté (L/H)', cs, y, 72, 36) + unit(cs + 76, y, 44, 36, 'L/H');
        out += value('Débit polymère injecté (L/H)', cp, y, 72, 36) + unit(cp + 76, y, 44, 36, 'L/H');
    }

    // pompes d'échantillonnage : durées de marche et d'arrêt de P1 et P2
    {
        const x = 1042, w = 218;
        out += group(id("Panneau pompes d'échantillonnage"), "Panneau pompes d'échantillonnage", panel('ECH', x, w, 300, ['POMPES', "D'ÉCHANTILLONNAGE"]));
        out += group(id('POMPES ECHANTILLONNAGE'), 'POMPES ECHANTILLONNAGE', []);
        ['MARCHE P1', 'ARRET P1', 'MARCHE P2', 'ARRET P2'].forEach((t, i) => {
            const y = TOP + 82 + i * 50 + (i > 1 ? 14 : 0);
            out += group(id(`Étiquette ${t}`), `Étiquette ${t}`, label(x + 8, y, 100, 38, [t.replace('ARRET', 'ARRÊT')], 14));
            out += input(`${t} - durée (s)`, x + 114, y, 60, 38) + unit(x + 178, y, 32, 38, 's');
        });
    }

    const title = id('Titre REGLAGES DES PARAMETRES'), retour = id('Bouton RETOUR');
    used.add(title).add(retour);
    const grads = Object.entries(CARTES).map(([k, c]) => `  <linearGradient id="ar_grad_${k}" x1="0" y1="0" x2="1" y2="0">
   <stop offset="0" stop-color="${c.main}" stop-opacity="0.95"/>
   <stop offset="1" stop-color="${c.main}" stop-opacity="0.45"/>
  </linearGradient>`).join('\n');
    const result = `<svg width="1280" height="720" xmlns="http://www.w3.org/2000/svg" xmlns:svg="http://www.w3.org/2000/svg" xmlns:html="http://www.w3.org/1999/xhtml">
 <defs>
  <filter id="ar_glow" x="-10%" y="-10%" width="120%" height="120%">
   <feGaussianBlur in="SourceGraphic" stdDeviation="4" result="flou"/>
   <feMerge><feMergeNode in="flou"/><feMergeNode in="SourceGraphic"/></feMerge>
  </filter>
${grads}
 </defs>
 <g>
  <title>Layer 1</title>
  <g data-name="Titre REGLAGES DES PARAMETRES" id="${title}" type="svg-ext-shapes-objet">
   <rect x="20" y="18" width="1060" height="56" fill="#e6e9ed" stroke="#7d828a"/>
   <text x="550" y="54" font-family="Arial" font-size="22" font-weight="bold" fill="#222" text-anchor="middle">REGLAGES DES PARAMETRES</text>
  </g>
  <g data-name="Bouton RETOUR" id="${retour}" type="svg-ext-shapes-objet">
   <rect x="1095" y="18" width="165" height="56" fill="#e6e9ed" stroke="#7d828a"/>
   <text x="1177.5" y="54" font-family="Arial" font-size="22" font-weight="bold" fill="#222" text-anchor="middle">RETOUR</text>
  </g>
${out} </g>
</svg>`;
    return { svg: result, used };
}

async function run() {
    const project = await (await fetch(URL)).json();
    const view = project.hmi.views.find(v => v.name === VIEW);
    if (!view) { throw new Error(`vue « ${VIEW} » introuvable`); }
    if (view.svgcontent.includes('ar_glow') && !FORCE) { console.log('déjà au nouveau modèle, rien à faire (--force pour refaire)'); return; }

    const { svg, used } = build(view);
    // contrôles : chaque objet dessiné avant l'est encore (un objet sans dessin ajouté par l'éditeur reste tel quel),
    // toutes les cases de saisie gardent leur tag, le dessin tient dans 1280 x 720
    for (const id of Object.keys(view.items)) { if (view.svgcontent.includes(`id="${id}"`) && !svg.includes(`id="${id}"`)) { throw new Error(`objet ${id} absent du dessin`); } }
    const inputs = Object.values(view.items).filter(it => it.type === 'svg-ext-html_input');
    if (inputs.some(it => !used.has(it.id) || !it.property.variableId)) { throw new Error('case de saisie non placée ou sans tag'); }
    for (const m of svg.replace(/<filter[^>]*>/, "").matchAll(/ (x|y|width|height)="([^"]+)"/g)) { if (Number.isNaN(Number(m[2]))) { throw new Error(`coordonnée invalide ${m[0]}`); } }
    for (const m of svg.matchAll(/<rect x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)"/g)) {
        if (+m[1] + +m[3] > 1280 || +m[2] + +m[4] > 720) { throw new Error(`hors page : ${m[0]}`); }
    }

    const backup = path.join(__dirname, '../../_appdata/backup-palette/AUTRES_REGLAGES-avant-modele.json');
    if (!fs.existsSync(backup)) { fs.writeFileSync(backup, JSON.stringify(project)); }
    view.svgcontent = svg;
    view.profile.bkcolor = BG;
    console.log(DRY ? '(essai)' : '', { cases: inputs.length, objets: used.size });
    if (!DRY) { console.log('POST', (await fetch(URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(project) })).status); }
}

run().catch(err => { console.error(err.message); process.exit(1); });
