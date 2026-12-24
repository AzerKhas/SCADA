/**
 * Synoptiques lisibles : fond clair de la vue générale sur toutes les pages des sites, textes posés sur le fond en foncé,
 * valeurs plus grandes dans un afficheur sombre, une couleur par type de mesure (texte et bordure de l'afficheur) :
 *   débit cyan, totalisateur gris clair, niveau / volume vert, pression rose, turbidité jaune, ouverture de vanne lavande.
 * Ne modifie que les vues enregistrées (pas de régénération). Une page déjà faite est refusée. Copie de sauvegarde avant.
 * Usage : node server/runtime/sites/lisibilite-sites.js [--dry] [site ...]   (sans site : tous)
 */
'use strict';

const fs = require('fs');
const path = require('path');
const assert = require('assert');

const HUB = 'http://localhost:1881';
const BACKUP = path.join(__dirname, '../../_appdata/backup-palette');
const VG = '0-VUE_GENERALE';
const SITES = [VG, '1-REGULATIONS_DEBIT_EAUX_BRUTES', '4-RESERVOIRS_ET_GROUPE_HYDROPHORE', '5-REACTIFS',
    'Filtre_A', 'Filtre_B', 'Filtre_C', 'Filtre_D', 'Filtre_E', 'REGLAGES_FILTRES', 'AUTRES_REGLAGES'];
const SKIP = /^(Configuration|Historiques|Alarmes|Courbes|Aide)$/;
const FOND = '#DCE1E7';
const TEXTE = '#0F172A';
const TRAIT = '#334155';
const AFFICHEUR = '#0F172A';

/** couleur d'une mesure d'après le nom de son tag */
function couleur(tag) {
    if (/_TOT/.test(tag)) { return '#E2E8F0'; }
    if (/^(FIT|FITC|DEBIT)/.test(tag)) { return '#38BDF8'; }
    if (/^NTU/.test(tag)) { return '#FACC15'; }
    if (/^LIT|niveau/i.test(tag)) { return '#4ADE80'; }
    if (/^PIT/.test(tag)) { return '#F472B6'; }
    if (/^POSITION/.test(tag)) { return '#C4B5FD'; }
    return '#FFFFFF';
}

const hex = c => {
    const m = /^#([0-9a-f]{6}|[0-9a-f]{3})/i.exec(c || '');
    if (!m) { return c === 'white' ? [255, 255, 255] : null; }
    const h = m[1].length === 3 ? m[1].replace(/./g, x => x + x) : m[1];
    return [0, 2, 4].map(k => parseInt(h.slice(k, k + 2), 16));
};
const clarte = c => { const r = hex(c); return r ? (0.299 * r[0] + 0.587 * r[1] + 0.114 * r[2]) / 255 : null; };
const attr = (tag, a) => (new RegExp(`\\s${a}="([^"]*)"`).exec(tag) || [])[1];
const setAttr = (tag, a, v) => new RegExp(`\\s${a}="[^"]*"`).test(tag) ? tag.replace(new RegExp(`(\\s${a}=")[^"]*"`), `$1${v}"`) : tag.replace(/^<(\w+)/, `<$1 ${a}="${v}"`);
const num = (tag, a) => parseFloat(attr(tag, a));

/** rectangles sombres (afficheurs, panneaux) : un texte posé dessus reste clair */
function rectsSombres(svg) {
    return [...svg.matchAll(/<rect\b[^>]*>/g)].map(m => m[0])
        .filter(t => !/\stransform=/.test(t) && clarte(attr(t, 'fill')) !== null && clarte(attr(t, 'fill')) < 0.5)
        .map(t => [num(t, 'x'), num(t, 'y'), num(t, 'width'), num(t, 'height')]);
}
const dedans = (rects, x, y) => rects.some(([rx, ry, w, h]) => x >= rx - 1 && x <= rx + w + 1 && y >= ry - 1 && y <= ry + h + 1);

/** fond clair : textes clairs posés sur le fond -> foncés, traits clairs (flèches, lignes) -> gris foncé */
function fondClair(svg) {
    const sombres = rectsSombres(svg);
    let textes = 0;
    let traits = 0;
    svg = svg.replace(/<text\b[^>]*>/g, t => {
        if (/\stype="svg-ext/.test(t) || /^<text[^>]*\sid="VAL_/.test(t)) { return t; }
        const l = clarte(attr(t, 'fill'));
        if (l === null || l < 0.8 || dedans(sombres, num(t, 'x'), num(t, 'y'))) { return t; }
        textes++;
        return setAttr(t, 'fill', TEXTE);
    });
    svg = svg.replace(/<(line|polyline|polygon|path)\b[^>]*>/g, t => {
        const p = (attr(t, 'points') || attr(t, 'd') || '').match(/-?[\d.]+/g);
        const x = p ? +p[0] : num(t, 'x1');
        const y = p ? +p[1] : num(t, 'y1');
        if (dedans(sombres, x, y)) { return t; }
        let out = t;
        for (const a of ['stroke', 'fill']) {
            const l = clarte(attr(out, a));
            if (l !== null && l >= 0.85) { out = setAttr(out, a, TRAIT); }
        }
        if (out !== t) { traits++; }
        return out;
    });
    return { svg, textes, traits };
}

/** afficheurs de valeur : plus grands, fond sombre, texte et bordure à la couleur du type de mesure */
function afficheurs(v, nomTag, facteur) {
    let n = 0;
    for (const it of Object.values(v.items).filter(i => i.type === 'svg-ext-value')) {
        if (it.id.startsWith('VAL_etat_')) { continue; } // valeurs dans les cartes des filtres (vue générale)
        const svg = v.svgcontent;
        const debut = svg.lastIndexOf('<g', svg.indexOf(`id="${it.id}"`));
        const fin = svg.indexOf('</g>', debut);
        assert(debut > 0 && fin > debut, `${it.id} : groupe absent`);
        let g = svg.slice(debut, fin);
        assert(!/data-lisible=/.test(g), `${it.id} : déjà fait`);
        const texte = (g.match(/<text\b[^>]*>/) || [])[0];
        assert(texte, `${it.id} : texte absent`);
        const tx = num(texte, 'x');
        const ty = num(texte, 'y');
        const fs0 = num(texte, 'font-size');
        // fond : dernier rectangle avant le groupe qui contient le texte
        const avant = svg.slice(Math.max(0, debut - 600), debut);
        const rect = [...avant.matchAll(/<rect\b[^>]*>/g)].map(m => m[0]).reverse()
            .find(t => dedans([[num(t, 'x'), num(t, 'y'), num(t, 'width'), num(t, 'height')]], tx, ty - fs0 / 3));
        const tag = nomTag(it.property.variableId) || '';
        const c = couleur(tag);
        // phase du filtre en clair : jusqu'à 34 caractères (« LAVAGE A L'AIR + PETIT DEBIT D'EAU »), 11 pour tenir dans la case
        const fs = /^ETAT/.test(tag) ? 11 : fs0 >= 18 ? fs0 : Math.min(24, Math.round(fs0 * facteur)); // déjà grandes (réglages) : couleur seulement
        const car = /_TOT/.test(tag) ? 9 : /^ETAT/.test(tag) ? 22 : 6;
        let cy = ty - fs0 * 0.35;
        let neuf = '';
        let droite = null;
        if (rect) {
            const [x, y, w, h] = ['x', 'y', 'width', 'height'].map(a => num(rect, a));
            cy = y + h / 2;
            const w2 = Math.max(w, fs * 0.6 * car + 8);
            const h2 = Math.max(h, fs * 1.45);
            neuf = [['x', (x + w / 2 - w2 / 2).toFixed(1)], ['y', (cy - h2 / 2).toFixed(1)], ['width', w2.toFixed(1)], ['height', h2.toFixed(1)], ['rx', 3], ['fill', AFFICHEUR], ['stroke', c], ['stroke-width', 1.5]]
                .reduce((t, [a, val]) => setAttr(t, a, val), rect);
            droite = x + w / 2 + w2 / 2;
            v.svgcontent = svg.slice(0, debut - avant.length) + avant.replace(rect, neuf) + svg.slice(debut);
        }
        // groupe et texte
        const s2 = v.svgcontent;
        const d2 = s2.lastIndexOf('<g', s2.indexOf(`id="${it.id}"`));
        const f2 = s2.indexOf('</g>', d2);
        g = s2.slice(d2, f2);
        const t2 = [['font-size', fs], ['fill', c], ['stroke', c], ['font-weight', 'bold'], ['y', (cy + fs * 0.35).toFixed(1)]].reduce((t, [a, val]) => setAttr(t, a, val), texte);
        const g2 = g.replace(/^<g\b[^>]*>/, t => [['font-size', fs], ['fill', c], ['stroke', c], ['data-lisible', '1']].reduce((x, [a, val]) => setAttr(x, a, val), t)).replace(texte, t2);
        let reste = s2.slice(f2);
        // unité juste après : collée à droite de l'afficheur, plus grande
        const u = /^<\/g>\s*(<text\b[^>]*text-anchor="start"[^>]*>)([^<]{1,6})<\/text>/.exec(reste);
        if (u && droite !== null && Math.abs(num(u[1], 'y') - ty) < 12 && num(u[1], 'x') - droite < 40) {
            const fu = Math.max(num(u[1], 'font-size'), Math.round(fs * 0.75));
            const u2 = [['x', (droite + 5).toFixed(1)], ['y', (cy + fu * 0.35).toFixed(1)], ['font-size', fu], ['font-weight', 'bold']].reduce((t, [a, val]) => setAttr(t, a, val), u[1]);
            reste = reste.replace(u[1], u2);
        }
        v.svgcontent = s2.slice(0, d2) + g2 + reste;
        n++;
    }
    return n;
}

function patch(p, site) {
    const nomTag = id => { for (const d of Object.values(p.devices)) { if (d.tags && d.tags[id]) { return d.tags[id].name; } } return null; };
    const r = {};
    for (const v of p.hmi.views.filter(x => !SKIP.test(x.name))) {
        const avant = v.svgcontent;
        const res = {};
        if (site !== VG) {
            v.profile.bkcolor = FOND;
            const f = fondClair(v.svgcontent);
            v.svgcontent = f.svg;
            res.textes = f.textes;
            res.traits = f.traits;
        }
        res.valeurs = afficheurs(v, nomTag, site === VG ? 1.25 : 1.4);
        // auto-contrôle : aucun objet perdu, aucune coordonnée invalide
        for (const id of Object.keys(v.items)) { assert(v.svgcontent.includes(`id="${id}"`) || !avant.includes(`id="${id}"`), `${site} : objet ${id} perdu`); }
        const nan = v.svgcontent.match(/<[^>]*="(NaN|undefined)"[^>]*>/); assert(!nan, `${site} : coordonnée invalide ${nan && nan[0].slice(0, 160)}`);
        r[v.name] = res;
    }
    return r;
}

// contrôle des règles de couleur
assert.strictEqual(couleur('FIT1_TOT'), '#E2E8F0');
assert.strictEqual(couleur('FITC3'), '#38BDF8');
assert.strictEqual(couleur('LIT1A'), '#4ADE80');
assert.strictEqual(couleur('PIT1A'), '#F472B6');
assert.strictEqual(couleur('sim_tour_niveau'), '#4ADE80');

(async () => {
    const dry = process.argv.includes('--dry');
    const choix = process.argv.slice(2).filter(a => SITES.includes(a));
    for (const site of choix.length ? choix : SITES) {
        const url = `${HUB}/site/${site}/api/project`;
        const txt = await (await fetch(url)).text();
        const p = JSON.parse(txt);
        const r = patch(p, site);
        if (dry) { console.log(site, '(essai)', JSON.stringify(r)); continue; }
        fs.mkdirSync(BACKUP, { recursive: true });
        fs.writeFileSync(path.join(BACKUP, `${site}-avant-lisibilite.json`), txt);
        const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(p) });
        console.log(site, JSON.stringify(r), 'POST', res.status);
    }
})().catch(e => { console.error('ERREUR', e.message); process.exit(1); });
