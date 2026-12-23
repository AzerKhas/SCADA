/**
 * Vue générale : charte couleurs ISA-101 « synoptique clair » (fond gris-bleu neutre à faible éblouissement).
 * Ne modifie que les couleurs de la vue enregistrée (pas de régénération, pas de déplacement d'objet).
 * Relancer ne change rien : seules les anciennes couleurs sont remplacées.
 * Les images des équipements (tour, pompes, cuves, réservoirs) gardent leurs couleurs.
 * Usage : node server/runtime/sites/charte-vue-generale.js [--dry]
 */
'use strict';

const fs = require('fs');
const path = require('path');

const URL = 'http://localhost:1881/site/0-VUE_GENERALE/api/project';
const VIEW = '0 - VUE GENERALE';
const DRY = process.argv.includes('--dry');

const C = {
    fond: '#DCE1E7', texte: '#0F172A', bordure: '#334155', blanc: '#FFFFFF',
    afficheur: '#0F172A', debit: '#38BDF8', analyseur: '#FACC15', analyseurTexte: '#F8FAFC',
    corps: '#F8FAFC', corps2: '#F1F5F9', canalNiveau: '#CBD5E1', bandeau: '#F1F5F9',
    // filtre EN SERVICE (état fixe : la vue générale n'a pas encore les tags d'état des filtres)
    filtreBord: '#15803D', filtreNiveau: '#BBF7D0',
    eauSale: '#7C584C', eauxTraitees: '#1E7E8C'
};
// tuyauteries : ancienne couleur (palette calme) -> couleur du fluide
const FLUIDES = {
    '#7f9cc4': '#476B8A', // eau brute
    '#7fb0b6': '#1E7E8C', // eaux traitées (et eau de lavage)
    '#8fae92': '#5C7C47', // air de lavage
    '#a58bb8': '#7E5A82', // sulfate d'alumine
    '#b9a776': '#A67C2E', // polyélectrolyte
    '#a1887f': '#7C584C', // eau sale (lavage)
    '#b0bec5': '#5A6B7C'  // eau de service
};

const setAttr = (tag, a, v) => new RegExp(` ${a}="[^"]*"`).test(tag) ? tag.replace(new RegExp(` ${a}="[^"]*"`), ` ${a}="${v}"`) : tag.replace(/\s*\/?>$/, m => ` ${a}="${v}"${m}`);
/** applique fn à chaque balise <tag> (rect, text...) du groupe dont l'id ou le nom correspond */
function eachIn(svg, groupRe, tagRe, fn) {
    let n = 0;
    svg = svg.replace(/<g [^>]*>[\s\S]*?<\/g>/g, g => {
        const open = g.match(/^<g [^>]*>/)[0];
        const name = (open.match(/data-name="([^"]*)"/) || [])[1] || '';
        const id = (open.match(/ id="([^"]*)"/) || [])[1] || '';
        if (!groupRe.test(name) && !groupRe.test(id)) { return g; }
        let k = 0;
        return open + g.slice(open.length).replace(tagRe, t => { n++; return fn(t, k++); });
    });
    return { svg, n };
}

function apply(svg) {
    const report = {};
    const step = (label, r) => { report[label] = r.n; return r.svg; };

    // 1. tuyauteries (et lignes de la légende)
    svg = svg.replace(/<polyline\b[^>]*>/g, t => {
        const m = t.match(/stroke="(#[0-9a-fA-F]{6})"/);
        const to = m && FLUIDES[m[1].toLowerCase()];
        if (to) { report.tuyaux = (report.tuyaux || 0) + 1; return setAttr(t, 'stroke', to); }
        return t;
    });
    // 2. flèches blanches -> ardoise (sinon invisibles sur le fond clair)
    svg = step('fleches', eachIn(svg, /flèche/, /<(line|path)\b[^>]*>/g, t => setAttr(setAttr(t, 'stroke', C.bordure), 'fill', C.bordure)));
    // 3. afficheurs de mesures : fond sombre, chiffres bleu ciel (analyseurs NTU en jaune)
    svg = svg.replace(/<rect\b[^>]*fill="#1f2b45"[^>]*>/g, t => { report.fondsAfficheurs = (report.fondsAfficheurs || 0) + 1; return setAttr(setAttr(t, 'fill', C.afficheur), 'stroke', C.bordure); });
    svg = svg.replace(/(<g [^>]*id="(VAL_[^"]+)"[^>]*>)([\s\S]*?<\/g>)/g, (m, open, id, rest) => {
        const col = /AIT\/NTU/.test(open) ? C.analyseur : C.debit;
        const fix = s => s.replace(/ fill="#ffffff"/gi, ` fill="${col}"`).replace(/ stroke="#ffffff"/gi, ` stroke="${col}"`);
        return fix(open) + fix(rest);
    });
    // 4. étiquettes des analyseurs AIT/NTU
    svg = step('analyseurs', eachIn(svg, /^AIT\/NTU\d - Turbidimètre/, /<(rect|text)\b[^>]*>/g, t => t.startsWith('<rect')
        ? setAttr(setAttr(t, 'fill', C.afficheur), 'stroke', C.bordure) : setAttr(t, 'fill', C.analyseurTexte)));
    // 5. filtres : bordure verte (en service), zone d'eau vert clair, sable et gravier inchangés
    svg = step('filtres', eachIn(svg, /^Filtre \d$/, /<(rect|text)\b[^>]*>/g, t => {
        if (t.startsWith('<text')) { return setAttr(t, 'fill', C.texte); }
        if (/fill="#5f6b7a"/.test(t)) { return setAttr(setAttr(setAttr(t, 'fill', C.corps2), 'stroke', C.filtreBord), 'stroke-width', '2.5'); }
        if (/fill="#3b4656"/.test(t)) { return setAttr(t, 'fill', C.filtreNiveau); }
        return t;
    }));
    // 6. canaux : corps clair, bordure ardoise
    svg = step('canaux', eachIn(svg, /^Canal (de distribution|d&#x27;eau après lavage)/, /<rect\b[^>]*>/g, t =>
        /fill="#3b4656"/.test(t) ? setAttr(t, 'fill', C.canalNiveau) : setAttr(setAttr(t, 'fill', C.corps), 'stroke', C.bordure)));
    // 7. réservoirs : 1er bandeau ardoise, 2e bandeau couleur du fluide, texte blanc
    svg = svg.replace(/(<g [^>]*data-name="Réservoir eau (sale|de lavage)"[^>]*>)([\s\S]*?<\/g>)/g, (m, open, kind, rest) => {
        let k = 0;
        return open + rest.replace(/<rect\b[^>]*>/g, t => setAttr(t, 'fill', k++ === 0 ? C.bordure : (kind === 'sale' ? C.eauSale : C.eauxTraitees))).replace(/<text\b[^>]*>/g, t => setAttr(t, 'fill', C.blanc));
    });
    // 8. étiquettes et bandeaux : fond clair, texte ardoise foncé
    svg = step('etiquettes', eachIn(svg, /^(Étiquette |Légende des fluides|Point de mélange)/, /<rect\b[^>]*>/g, t =>
        setAttr(setAttr(t, 'fill', /Point|fill="#3e4a5b"/.test(t) ? C.corps : C.bandeau), 'stroke', /stroke="#b9a776"/.test(t) ? FLUIDES['#b9a776'] : C.bordure)));
    svg = step('raccordements', eachIn(svg, /^Raccordement \d$/, /<rect\b[^>]*>/g, t => setAttr(setAttr(t, 'fill', C.bordure), 'stroke', C.bordure)));
    svg = step('supports', eachIn(svg, /^Support des cuves/, /<polyline\b[^>]*>/g, t => setAttr(t, 'stroke', C.bordure)));
    // 9. tous les autres textes clairs -> texte foncé (libellés, unités, légende) ; les bandeaux des réservoirs gardent le blanc
    svg = svg.replace(/(<g [^>]*data-name="Réservoir eau (?:sale|de lavage)"[^>]*>[\s\S]*?<\/g>)|<text\b[^>]*fill="(#f2f4f7|#ffffff)"[^>]*>/gi, (m, reservoir) => {
        if (reservoir) { return m; }
        report.textes = (report.textes || 0) + 1;
        return setAttr(m, 'fill', C.texte);
    });
    return { svg, report };
}

async function run() {
    const project = await (await fetch(URL)).json();
    const view = project.hmi.views.find(v => v.name === VIEW);
    if (!view) { throw new Error(`vue « ${VIEW} » introuvable`); }
    const { svg, report } = apply(view.svgcontent);

    // contrôles : aucun objet perdu, plus aucune ancienne couleur claire/sombre de l'ancien thème (hors images)
    for (const id of Object.keys(view.items)) { if (view.svgcontent.includes(`id="${id}"`) && !svg.includes(`id="${id}"`)) { throw new Error(`objet ${id} perdu`); } }
    const noImages = svg.replace(/<image\b[^>]*>/g, '');
    const left = ['#f2f4f7', '#1f2b45', '#3e4a5b', '#5f6b7a', ...Object.keys(FLUIDES)].filter(c => noImages.toLowerCase().includes(`"${c}"`));
    if (left.length) { throw new Error(`anciennes couleurs restantes : ${left.join(', ')}`); }
    if (/(fill|stroke)=""/.test(svg)) { throw new Error('couleur vide'); }

    const backup = path.join(__dirname, '../../_appdata/backup-palette/0-VUE_GENERALE-avant-charte.json');
    if (!fs.existsSync(backup)) { fs.writeFileSync(backup, JSON.stringify(project)); }
    view.svgcontent = svg;
    view.profile.bkcolor = C.fond;
    console.log(DRY ? '(essai)' : '', report);
    if (!DRY) { console.log('POST', (await fetch(URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(project) })).status); }
}

module.exports = { apply };
if (require.main === module) { run().catch(err => { console.error(err.message); process.exit(1); }); }
