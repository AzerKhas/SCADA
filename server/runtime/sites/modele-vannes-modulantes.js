/**
 * Site VANNES_MODULANTES : page « 10 - VALEURS ANALOGIQUES VANNES MODULANTES » (Lookout, PDF p.32-33), même style que les pages de réglages
 * (titre et RETOUR en haut, fond clair de la vue générale, carte sombre).
 * Une ligne par vanne : nom, barre d'ouverture 0 à 100 % avec son échelle, valeur en % (couleur des positions : lavande).
 * Barres : bleu foncé pour V1, V2 et V7, cyan clair pour V3A à V3E (groupes de Lookout, écart de clarté pour les distinguer de loin).
 * Tags (Excel, feuille « Mesures analogiques ») : POSITION_V1 = 100 - 41000/100, POSITION_V2 = 41001/100, POSITION_V7 = 41002/100,
 * POSITION_V3A..E = 100 - 41003..41007/100. Ils sont repris tels quels des sites 1, 4 et des filtres (même lecture, même historique).
 * Crée le site s'il n'existe pas. Refuse une page déjà dessinée (ne jamais redessiner une page retouchée), sauf --force sur une page jamais retouchée.
 * Usage : node server/runtime/sites/modele-vannes-modulantes.js [--dry] [--force]
 */
'use strict';

const fs = require('fs');
const path = require('path');
const assert = require('assert');

const HUB = 'http://localhost:1881';
const SITE = 'VANNES_MODULANTES';
const TITRE = '10 - VALEURS ANALOGIQUES VANNES MODULANTES';
const DRY = process.argv.includes('--dry');
const FORCE = process.argv.includes('--force');
const BACKUP = path.join(__dirname, '../../_appdata/backup-palette');
const RETOUR = '/site/0-VUE_GENERALE/home?viewName=0%20-%20VUE%20GENERALE';

const BLEU = { barre: '#1d4ed8', texte: '#ffffff' };
const CYAN = { barre: '#67e8f9', texte: '#0F172A' };
// [vanne, site d'où vient le tag, couleur]
const VANNES = [
    ['V1', '1-REGULATIONS_DEBIT_EAUX_BRUTES', BLEU], ['V2', '1-REGULATIONS_DEBIT_EAUX_BRUTES', BLEU], ['V7', '4-RESERVOIRS_ET_GROUPE_HYDROPHORE', BLEU],
    ...[...'ABCDE'].map(L => [`V3${L}`, `Filtre_${L}`, CYAN])
];
const POSITION = '#C4B5FD'; // couleur des positions (lisibilite-sites.js)

// géométrie : 8 lignes de 70 px dans la carte
const Y0 = 112, PAS = 70;
const BX = 190, BW = 800, BH = 28; // barre
const VX = 1015, VW = 130, VH = 42; // valeur

const api = async (url, opt) => { const r = await fetch(HUB + url, opt); assert(r.ok, `${url} : HTTP ${r.status}`); return r; };
const getProject = async site => JSON.parse(await (await api(`/site/${site}/api/project`)).text());

function dessin() {
    const items = {};
    let svg = `<svg width="1280" height="720" xmlns="http://www.w3.org/2000/svg" xmlns:svg="http://www.w3.org/2000/svg" xmlns:html="http://www.w3.org/1999/xhtml">
 <defs>
  <filter id="vm_glow" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur in="SourceGraphic" stdDeviation="4" result="flou"/><feMerge><feMergeNode in="flou"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
 </defs>
 <g>
  <title>Layer 1</title>
  <g data-name="Titre" id="SHE_vm0001" type="svg-ext-shapes-objet">
   <rect x="20" y="18" width="1060" height="56" fill="#e6e9ed" stroke="#7d828a"/>
   <text x="550" y="54" font-family="Arial" font-size="22" font-weight="bold" fill="#222" text-anchor="middle">${TITRE}</text>
  </g>
  <g data-name="Bouton RETOUR" id="SHE_vm0002" type="svg-ext-shapes-objet">
   <rect x="1095" y="18" width="165" height="56" fill="#e6e9ed" stroke="#7d828a"/>
   <text x="1177.5" y="54" font-family="Arial" font-size="22" font-weight="bold" fill="#222" text-anchor="middle">RETOUR</text>
  </g>
  <g data-name="Carte" id="SHE_vm0003" type="svg-ext-shapes-objet">
   <rect x="20" y="92" width="1240" height="596" rx="12" fill="#0c1524" stroke="#3b82f6" stroke-width="3" filter="url(#vm_glow)"/>
  </g>`;
    items.SHE_vm0001 = shape('SHE_vm0001', 'Titre');
    items.SHE_vm0002 = shape('SHE_vm0002', 'Bouton RETOUR', [{ type: 'click', action: 'onOpenTab', actparam: RETOUR, actoptions: { newTab: false } }]);
    items.SHE_vm0003 = shape('SHE_vm0003', 'Carte');
    VANNES.forEach(([v, , c], i) => {
        const y = Y0 + i * PAS, k = v.toLowerCase();
        // nom de la vanne
        svg += `\n  <g data-name="${v} - nom" id="SHE_vm_${k}_nom" type="svg-ext-shapes-objet">
   <rect x="40" y="${y}" width="120" height="46" rx="8" fill="${c.barre}" stroke="#ffffff" stroke-opacity="0.35"/>
   <text x="100" y="${y + 32}" font-family="Arial" font-size="26" font-weight="bold" fill="${c.texte}" text-anchor="middle">${v}</text>
  </g>`;
        items[`SHE_vm_${k}_nom`] = shape(`SHE_vm_${k}_nom`, `${v} - nom`);
        // échelle 0 à 100 % sous la barre
        let ech = '';
        for (let p = 0; p <= 100; p += 5) {
            const x = BX + BW * p / 100;
            ech += `<line x1="${x}" y1="${y + BH + 2}" x2="${x}" y2="${y + BH + (p % 10 ? 6 : 10)}" stroke="#94A3B8" stroke-width="1.5"/>`;
            if (p % 10 === 0) { ech += `<text x="${x}" y="${y + BH + 26}" font-family="Arial" font-size="15" font-weight="bold" fill="#CBD5E1" text-anchor="middle">${p}</text>`; }
        }
        svg += `\n  <g data-name="${v} - échelle" id="SHE_vm_${k}_echelle" type="svg-ext-shapes-objet">${ech}</g>`;
        items[`SHE_vm_${k}_echelle`] = shape(`SHE_vm_${k}_echelle`, `${v} - échelle`);
        // barre : jauge verticale de FUXA tournée d'un quart de tour (elle se remplit de gauche à droite)
        const cx = BX + BW / 2, cy = y + BH / 2, gid = `GXP_vm_${k}`;
        svg += `\n  <g data-name="${v} - ouverture (barre)" id="${gid}" type="svg-ext-gauge_progress" font-family="sans-serif" font-size="8" transform="rotate(90 ${cx} ${cy})">
   <rect fill="#1E293B" stroke="#64748B" stroke-width="1" height="${BW}" width="${BH}" y="${cy - BW / 2}" x="${cx - BH / 2}" id="A-${gid}"/>
   <rect fill="${c.barre}" height="0" width="${BH}" y="${cy + BW / 2}" x="${cx - BH / 2}" id="B-${gid}"/>
   <foreignObject font-size="8" id="H-${gid}" width="0" height="0" y="${cy - BW / 2}" x="${cx - BH / 2}"/>
  </g>`;
        items[gid] = { id: gid, type: 'svg-ext-gauge_progress', name: `${v} - ouverture (barre)`, label: 'HtmlProgress', hide: false, lock: false,
            property: { events: [], actions: [], variableId: `t_position_${k}`, variableSrc: 'automate',
                ranges: [{ type: 'minmax', min: 0, max: 100, style: [false, false], color: c.barre, stroke: '', text: ' ' }] } };
        // valeur en %
        const vid = `VAL_vm_${k}`;
        svg += `\n  <rect x="${VX}" y="${y - 7}" width="${VW}" height="${VH}" rx="5" fill="#0F172A" stroke="${POSITION}" stroke-width="1.5"/>`;
        svg += `\n  <g data-name="${v} - ouverture (%)" id="${vid}" type="svg-ext-value" text-anchor="middle" font-family="Arial" font-size="26" font-weight="bold" fill="${POSITION}" stroke-width="0">
   <text id="${vid}_t" x="${VX + VW / 2}" y="${y + 23}" font-family="Arial" font-size="26" font-weight="bold" fill="${POSITION}" text-anchor="middle" stroke-width="0" xml:space="preserve">---</text>
  </g>`;
        svg += `\n  <text x="${VX + VW + 10}" y="${y + 23}" font-family="Arial" font-size="24" font-weight="bold" fill="#E2E8F0">%</text>`;
        items[vid] = { id: vid, type: 'svg-ext-value', name: `${v} - ouverture (%)`, label: 'Value', hide: false, lock: false,
            property: { events: [], actions: [], variableId: `t_position_${k}`, variableSrc: 'automate', ranges: [{ type: 1, min: 0, max: 0, text: '', fractionDigits: '1' }] } };
    });
    svg += '\n </g>\n</svg>';
    return { svg, items };
}

function shape(id, name, events = []) {
    return { id, type: 'svg-ext-shapes-objet', name, property: { events, actions: [] }, label: 'Shapes', hide: false, lock: false };
}

(async () => {
    const sites = (await (await api('/api/v1/sites')).json()).data.map(s => s.site_id);
    if (!sites.includes(SITE)) {
        assert(!DRY, `${SITE} absent : lancer sans --dry pour le créer`);
        await api('/api/v1/sites', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ site_id: SITE, modele: 'vide' }) });
        console.log('site créé', SITE);
        await new Promise(r => setTimeout(r, 4000));
    }
    const txt = await (await api(`/site/${SITE}/api/project`)).text();
    const p = JSON.parse(txt);
    const v = p.hmi.views.find(x => x.id === 'v_site_accueil');
    assert(v, 'page d\'accueil absente');
    assert(FORCE || !v.svgcontent.includes('id="GXP_vm_'), 'page déjà dessinée : ne pas la redessiner (retouches possibles)');

    // automate : même liaison que les autres sites, tags de position repris des sites d'origine
    const ref = (await getProject('AUTRES_REGLAGES')).devices.automate;
    const tags = {};
    for (const [vanne, site] of VANNES) {
        const t = Object.values((await getProject(site)).devices.automate.tags).find(x => x.name === `POSITION_${vanne}`);
        assert(t, `${site} : tag POSITION_${vanne} absent`);
        tags[t.id] = t;
    }
    p.devices.automate = { ...JSON.parse(JSON.stringify(ref)), tags };

    const { svg, items } = dessin();
    v.name = TITRE;
    v.profile = { ...v.profile, bkcolor: '#DCE1E7' };
    v.svgcontent = svg;
    v.items = items;
    const nav = p.hmi.layout.navigation.items.find(n => n.view === 'v_site_accueil');
    if (nav) { nav.text = 'VANNES MODULANTES'; }

    for (const id of Object.keys(items)) { assert(svg.includes(`id="${id}"`), `objet ${id} sans dessin`); }
    for (const it of Object.values(items)) { assert(!it.property.variableId || tags[it.property.variableId], `${it.id} : tag inconnu`); }
    assert(!/="(NaN|undefined)"/.test(svg), 'valeur NaN/undefined dans le dessin');
    if (DRY) { console.log('essai :', Object.keys(items).length, 'objets,', Object.keys(tags).length, 'tags'); return; }
    fs.mkdirSync(BACKUP, { recursive: true });
    fs.writeFileSync(path.join(BACKUP, `${SITE}-avant-modele.json`), txt);
    const r = await api(`/site/${SITE}/api/project`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(p) });
    console.log(SITE, Object.keys(items).length, 'objets,', Object.keys(tags).length, 'tags, POST', r.status);
})().catch(e => { console.error('ERREUR', e.message); process.exit(1); });
