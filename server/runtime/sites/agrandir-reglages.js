/**
 * Pages REGLAGES FILTRES et AUTRES REGLAGES : tableaux agrandis à la taille de l'écran de supervision (1280 x 720)
 * et chiffres lisibles (cases blanches, chiffres bleu foncé en gras). Les panneaux restent gris, les libellés gardent leur couleur.
 * Ne modifie que la vue enregistrée (pas de régénération). Une 2e exécution ne fait rien (svg marqué data-agrandi).
 * Usage : node server/runtime/sites/agrandir-reglages.js [--dry]
 */
'use strict';

const fs = require('fs');
const path = require('path');

const HUB = 'http://localhost:1881';
const DRY = process.argv.includes('--dry');
const NUM = '#0d3c8c';      // couleur des chiffres
const BOX = '#ffffff';      // fond des cases de chiffres

// x' = ax*x + bx ; y : zone [y0, y1] -> [Y0, Y1] (au-dessus de y0 : inchangé, le titre reste en haut)
const PAGES = {
    REGLAGES_FILTRES: { view: 'REGLAGES FILTRES', ax: 1.45, bx: -6, y0: 0, y1: 545, Y0: 0, Y1: 720, fs: 1.32 },
    AUTRES_REGLAGES: { view: 'AUTRES REGLAGES', ax: 1, bx: 0, y0: 185, y1: 530, Y0: 75, Y1: 710, fs: 1.2 }
};
// libellés de REGLAGES FILTRES : texte écrit dans la couleur d'origine de chaque filtre (case et panneau restent gris)
// B et D éclaircis (bleu #1e40c8 et noir #1b1b1b d'origine illisibles sur le gris)
const COULEUR_FILTRE = { A: '#c62828', B: '#7aa2ff', C: '#ad2bb3', D: '#c9ced6', E: '#d81b60' };
function colorLabels(svg) {
    if (svg.includes('rf_glow')) { return { svg, n: 0 }; } // page refaite par modele-reglages-filtres.js
    let n = 0;
    svg = svg.replace(/<g data-name="Filtre ([A-E]) - [^"]*étiquette"[\s\S]*?<\/g>/g, (block, L) => {
        n++;
        return block.replace(/(<rect [^>]*)fill="#[0-9a-fA-F]{6}"/, '$1fill="#3b4656"')
            .replace(/(<text [^>]*)fill="#[0-9a-fA-F]{6}"/g, `$1fill="${COULEUR_FILTRE[L]}"`);
    });
    return { svg, n };
}
// secondes : pas de décimale (120 s et non 120.0)
const SANS_DECIMALE = /Temps|durée/;

function transform(svg, P) {
    const fx = x => +(P.ax * x + P.bx).toFixed(1);
    const sy = (P.Y1 - P.Y0) / (P.y1 - P.y0);
    const fy = y => +(y <= P.y0 ? y : P.Y0 + (y - P.y0) * sy).toFixed(1);
    const num = (tag, a) => { const m = tag.match(new RegExp(` ${a}="([-\\d.]+)"`)); return m ? +m[1] : null; };
    const set = (tag, a, v) => tag.replace(new RegExp(` ${a}="[-\\d.]+"`), ` ${a}="${v}"`);

    // boîtes : x, y, width, height
    svg = svg.replace(/<(rect|foreignObject)\b[^>]*>/g, tag => {
        const x = num(tag, 'x'), y = num(tag, 'y'), w = num(tag, 'width'), h = num(tag, 'height');
        if (x === null || y === null) { return tag; }
        tag = set(set(tag, 'x', fx(x)), 'y', fy(y));
        if (w !== null) { tag = set(tag, 'width', +(fx(x + w) - fx(x)).toFixed(1)); }
        if (h !== null) { tag = set(tag, 'height', +(fy(y + h) - fy(y)).toFixed(1)); }
        return tag;
    });
    // textes : le milieu des lettres garde sa place relative dans sa case
    svg = svg.replace(/<text\b[^>]*>/g, tag => {
        const x = num(tag, 'x'), y = num(tag, 'y'), f = num(tag, 'font-size');
        if (x === null || y === null || f === null) { return tag; }
        const f2 = +(f * P.fs).toFixed(1);
        return set(set(set(tag, 'x', fx(x)), 'y', +(fy(y - 0.35 * f) + 0.35 * f2).toFixed(1)), 'font-size', f2);
    });
    svg = svg.replace(/(<g [^>]*type="svg-ext-value"[^>]*font-size=")([\d.]+)/g, (m, a, f) => a + +(f * P.fs).toFixed(1));
    // graduations
    svg = svg.replace(/ points="([^"]+)"/g, (m, pts) => ` points="${pts.split(' ').map(p => { const [x, y] = p.split(',').map(Number); return `${fx(x)},${fy(y)}`; }).join(' ')}"`);

    // cases de saisie : remplissent leur case (FUXA ajoute margin: 1px), chiffres selon la hauteur et la largeur (place des flèches du champ nombre)
    svg = svg.replace(/<foreignObject\b[^>]*>\s*<INPUT style="[^"]*"/g, block => {
        const h = num(block, 'height');
        const w = num(block, 'width');
        const font = Math.min(20, Math.round(h * 0.68), Math.round(w * 0.34));
        return block.replace(/<INPUT style="[^"]*"/, `<INPUT style="width: calc(100% - 2px); height: calc(100% - 2px); box-sizing: border-box; padding: 0; text-align: center; border: 1px solid #8c97a6; font-size: ${font}px; font-weight: bold; font-family: Arial; background-color: ${BOX}; color: ${NUM};"`);
    });
    // couleurs : fonds des cases de chiffres en blanc, chiffres affichés en bleu foncé (libellés et unités inchangés)
    svg = svg.replace(/(type="svg-ext-html_input") fill="#1f2b45" stroke="#1f2b45"/g, `$1 fill="${BOX}" stroke="#8c97a6"`);
    svg = svg.replace(/(<rect [^>]*)fill="#1f2b45" stroke="#c9d3df"/g, `$1fill="${BOX}" stroke="#8c97a6"`);
    svg = svg.replace(/(<g [^>]*type="svg-ext-value") fill="#ffffff" stroke="#ffffff"/g, `$1 fill="${NUM}" stroke="${NUM}"`);
    svg = svg.replace(/(<text stroke-width="0" id="VAL_[^"]*") fill="#ffffff" stroke="#ffffff"/g, `$1 fill="${NUM}" stroke="${NUM}"`);
    return svg;
}

async function run() {
    for (const [site, P] of Object.entries(PAGES)) {
        const url = `${HUB}/site/${site}/api/project`;
        const project = await (await fetch(url)).json();
        const view = project.hmi.views.find(v => v.name === P.view);
        if (!view) { throw new Error(`${site} : vue « ${P.view} » introuvable`); }
        if (view.svgcontent.includes('data-agrandi') || (view.profile.width === 1280 && view.profile.height === 720)) { // l'éditeur de FUXA enlève data-agrandi en enregistrant
            const c = colorLabels(view.svgcontent);
            if (!c.n || c.svg === view.svgcontent) { console.log(site, 'déjà agrandi, rien à faire'); continue; }
            view.svgcontent = c.svg;
            console.log(site, DRY ? '(essai)' : '', { libellesColores: c.n });
            if (!DRY) { console.log('  POST', (await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(project) })).status); }
            continue;
        }

        const backup = path.join(__dirname, '../../_appdata/backup-palette', `${site}-avant-agrandissement.json`);
        if (!fs.existsSync(backup)) { fs.writeFileSync(backup, JSON.stringify(project)); }

        let svg = colorLabels(transform(view.svgcontent, P)).svg;
        svg = svg.replace(/<svg width="\d+" height="\d+"/, '<svg width="1280" height="720" data-agrandi="1"');
        view.svgcontent = svg;
        view.profile.width = 1280;
        view.profile.height = 720;
        let sansDec = 0;
        for (const it of Object.values(view.items)) {
            if (it.type === 'svg-ext-value' && SANS_DECIMALE.test(it.name || '')) {
                (it.property.ranges || []).forEach(r => { r.fractionDigits = '0'; });
                sansDec++;
            }
        }
        // contrôles : chaque objet existe toujours, aucune coordonnée cassée, tout tient dans 1280 x 720
        for (const id of Object.keys(view.items)) { if (!svg.includes(`id="${id}"`)) { throw new Error(`${site} : objet ${id} perdu`); } }
        if (/="NaN"|NaN,/.test(svg)) { throw new Error(`${site} : coordonnée NaN`); }
        let maxX = 0, maxY = 0;
        for (const m of svg.matchAll(/<rect\b[^>]* x="([-\d.]+)" y="([-\d.]+)" width="([\d.]+)" height="([\d.]+)"/g)) {
            maxX = Math.max(maxX, +m[1] + +m[3]); maxY = Math.max(maxY, +m[2] + +m[4]);
        }
        if (maxX > 1280 || maxY > 720) { throw new Error(`${site} : dépasse l'écran (${maxX} x ${maxY})`); }

        console.log(site, DRY ? '(essai)' : '', { boite: [maxX, maxY], valeursSansDecimale: sansDec });
        if (!DRY) {
            const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(project) });
            console.log('  POST', res.status);
        }
    }
}

run().catch(err => { console.error(err.message); process.exit(1); });
