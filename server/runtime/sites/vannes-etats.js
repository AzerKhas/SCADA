/**
 * Vannes à 3 états superposés (démo « Un seul objet, 3 états ») : 3 images au même endroit, une seule visible.
 *   verte = MARCHE, bleue = ARRÊT, grise = DÉFAUT ; chaque image est réglée dans l'onglet Visibility (Controlled by bit, ON).
 * Les 3 tags de chaque vanne (FUXA Server) sont calculés chaque seconde par le script serveur « etats_vannes » : un seul à 1.
 *   DÉFAUT = une alarme de la vanne à 1 ou valeurs non lues ; sinon ARRÊT = bit « fermée » ; sinon MARCHE.
 * Ne modifie que les vannes de la vue enregistrée ; une vue déjà faite est refusée.
 * Adresses : 1ʳᵉ = ouverte, 2ᵉ = fermée (ordre du PDF Lookout) ; électrovannes à un seul bit : 1 = marche, 0 = arrêt.
 * Usage : node server/runtime/sites/vannes-etats.js [--dry] A B C D E 1 4 5   (filtres A à E, sites 1, 4 et 5)
 */
'use strict';

const fs = require('fs');
const path = require('path');
const assert = require('assert');
const vm = require('vm');
const { frameAlarms } = require('./filtres-automate');

const BACKUP = path.join(__dirname, '../../_appdata/backup-palette');
// couleurs de la démo : dégradé clair / moyen / foncé, puis détail (afficheur de l'actionneur)
const ETATS = [
    ['MARCHE', 'Marche', ['#3aa66a', '#0d6b37', '#053b1d'], '#bdf5cf'], // vert foncé (demande du 24/12) : bien distinct du bleu de loin
    ['ARRET', 'Arrêt', ['#b8e5ff', '#2788d4', '#14518e'], '#e4f6ff'],
    ['DEFAUT', 'Défaut', ['#e1e5ea', '#929eaa', '#56616d'], '#414b56'] // au-dessus : seule visible avant la 1ʳᵉ valeur
];
// équipement -> groupe du synoptique (même page pour les 5 filtres)
const OBJETS = { VM1: 'SHE_fd000a', EV1: 'SHE_fd000n', V6: 'SHE_fd001r', V3: 'SHE_fd001w', V5: 'SHE_fd0029', V4: 'SHE_fd002i' };
const alarmesV = n => ['THERMIQUE', 'EFFORT', 'ECH', 'DISC'].map(k => `Alarm${n}${k}`).concat(`AlarmPOSITION${n}`);
const ev = (nom, groupe) => [nom, groupe, nom, null, []];
// site -> [page, [[vanne, groupe, tag ouverte, tag fermée, alarmes]]]
const SITES = {
    1: ['1-REGULATIONS_DEBIT_EAUX_BRUTES', '1 - REGULATIONS DEBIT EAUX BRUTES', [
        ['V1', 'SHE_reb001m', 'V1_40020_2', 'V1_40020_1', alarmesV('V1')],
        ['V2', 'SHE_reb003a', 'V2_40020_6', 'V2_40020_7', alarmesV('V2')]]],
    4: ['4-RESERVOIRS_ET_GROUPE_HYDROPHORE', '4 - RESERVOIRS ET GROUPE HYDROPHORE', [
        ['V7', 'SHE_lav002p', 'V7_40020_11', 'V7_40020_12', alarmesV('V7')]]],
    5: ['5-REACTIFS', '5 - REACTIFS', [
        ev('EV2', 'SHE_rea0048'), ev('EV3A', 'SHE_rea003v'), ev('EV3B', 'SHE_rea003y'),
        ev('EV4', 'SHE_rea004b'), ev('EV5A', 'SHE_rea0066'), ev('EV5B', 'SHE_rea0069')]]
};
for (const L of 'ABCDE') {
    const al = frameAlarms(L);
    SITES[L] = [`Filtre_${L}`, `Filtre ${L}`, Object.entries(OBJETS).map(([eq, g]) => eq === 'EV1' ? ev(`EV1${L}`, g) : [`${eq}${L}`, g, `${eq}${L}_1`, `${eq}${L}_2`, al[eq] || []])];
}

/** dessin de la vanne à la couleur de l'état ; dessins des filtres : les 2 bouts de tuyau (les 2 premiers rectangles) restent en métal,
 *  autres dessins : bichromie du dessin entier (gris -> foncé, blanc -> clair) */
function colorer(svg, [clair, moyen, fonce], detail) {
    const i = svg.indexOf('</defs>');
    if (!/url\(#h1?[a-z]+_[a-z]{2}\)/.test(svg)) {
        const hex = c => [1, 3, 5].map(k => (parseInt(c.slice(k, k + 2), 16) / 255).toFixed(3));
        const [f, m, c] = [fonce, moyen, clair].map(hex);
        const fn = ['R', 'G', 'B'].map((x, k) => `<feFunc${x} type="table" tableValues="${f[k]} ${m[k]} ${c[k]}"/>`).join('');
        const filtre = `<defs><filter id="et_f" color-interpolation-filters="sRGB"><feColorMatrix type="saturate" values="0"/><feComponentTransfer>${fn}</feComponentTransfer></filter></defs><g filter="url(#et_f)">`;
        const debut = svg.search(/<svg[\s>]/);
        const ouvre = svg.indexOf('>', debut) + 1;
        const fin = svg.lastIndexOf('</svg>');
        assert(debut >= 0 && fin > ouvre, 'dessin de vanne inattendu');
        return svg.slice(0, ouvre) + filtre + svg.slice(ouvre, fin) + '</g>' + svg.slice(fin);
    }
    const stops = `<stop offset="0" stop-color="${clair}"/><stop offset=".45" stop-color="${moyen}"/><stop offset="1" stop-color="${fonce}"/>`;
    const defs = `<linearGradient id="et_v" x1="0" y1="0" x2="1" y2="0">${stops}</linearGradient><linearGradient id="et_h" x1="0" y1="0" x2="0" y2="1">${stops}</linearGradient>` +
        `<radialGradient id="et_r" cx=".36" cy=".3" r=".85">${stops}</radialGradient>`;
    let n = 0;
    const corps = svg.slice(i).replace(/url\(#[^)]*([vhr])\)/g, (m, sens) => (++n <= 2 ? m : `url(#et_${sens})`)).replace(/#6fe39a/g, detail);
    assert(i > 0 && n > 2, 'dessin de vanne inattendu');
    return svg.slice(0, i) + defs + corps;
}

/** code du script serveur : vannes = [{ouverte, fermee, alarmes, marche, arret, defaut}] (ids des tags ; fermee absent = électrovanne à un seul bit) */
const code = vannes => `const vannes = ${JSON.stringify(vannes, null, 1)};
for (const v of vannes) {
    const lire = id => $getTag(id);
    const ouverte = lire(v.ouverte);
    const fermee = v.fermee ? lire(v.fermee) : ouverte == null ? null : 1 - Number(ouverte);
    const defaut = ouverte == null || fermee == null || v.alarmes.some(a => Number(lire(a)) === 1);
    const arret = !defaut && Number(fermee) === 1;
    $setTag(v.defaut, defaut ? 1 : 0);
    $setTag(v.arret, arret ? 1 : 0);
    $setTag(v.marche, !defaut && !arret ? 1 : 0);
}`;

function patch(p, L) {
    const [site, page, liste] = SITES[L];
    const v = p.hmi.views.find(x => x.name === page);
    assert(v, `${site} : page « ${page} » absente`);
    assert(!v.svgcontent.includes('id="SHE_vanne_'), `${site} : vannes déjà faites`);
    const fuxa = Object.values(p.devices).find(d => d.type === 'FuxaServer');
    const idOf = {};
    for (const t of Object.values(p.devices.automate.tags)) { idOf[t.name] = t.id; }
    const id = name => { assert(idOf[name], `${site} : tag ${name} absent`); return idOf[name]; };
    const vannes = [];

    for (const [nom, groupe, ouverte, fermee, alarmes] of liste) {
        const vanne = { ouverte: id(ouverte), ...(fermee ? { fermee: id(fermee) } : {}), alarmes: alarmes.map(id) };
        const debut = v.svgcontent.lastIndexOf('<g', v.svgcontent.indexOf(`id="${groupe}"`));
        const fin = v.svgcontent.indexOf('</g>', debut);
        const bloc = v.svgcontent.slice(debut, fin);
        const image = (bloc.match(/<image[^>]*\/>/g) || []);
        assert(debut > 0 && image.length === 1, `${nom} : une image attendue dans ${groupe}`);
        const b64 = image[0].match(/base64,([^"]+)/)[1];
        const dessin = Buffer.from(b64, 'base64').toString();

        let objets = '';
        for (const [cle, texte, couleurs, detail] of ETATS) {
            const tag = `t_${nom}_${cle}`.toLowerCase();
            vanne[cle.toLowerCase()] = tag;
            fuxa.tags[tag] = {
                id: tag, name: `${nom}_${cle}`, label: `${nom}_${cle}`, type: 'number', init: '', value: '',
                description: `Vanne ${nom} : ${texte.toLowerCase()} (calculé par le script etats_vannes)`,
                daq: { enabled: false, interval: 60, changed: false, restored: false }
            };
            const oid = `SHE_vanne_${nom}_${cle}`.toLowerCase().replace('she', 'SHE');
            const img = image[0].replace(b64, Buffer.from(colorer(dessin, couleurs, detail)).toString('base64')).replace(/ id="[^"]*"/, ` id="svg_vanne_${nom}_${cle}"`.toLowerCase());
            objets += `<g data-name="${nom} - ${texte}" type="svg-ext-shapes-objet" id="${oid}">\n   ${img}\n  </g>\n  `;
            v.items[oid] = {
                id: oid, type: 'svg-ext-shapes-objet', name: `${nom} - ${texte}`, label: 'Shapes', hide: false, lock: false,
                property: { events: [], actions: [], style: { visibility: { byBit: true, bitVariableId: tag, bitShowWhen: 'on', byWord: false, wordVariableId: '', wordCondition: 'eq', wordValue: 0, penetration: false } } }
            };
        }
        // le groupe d'origine garde son étiquette ; l'image grise fixe est remplacée par les 3 images
        v.svgcontent = v.svgcontent.slice(0, debut) + objets + bloc.replace(image[0], '').replace(/\n\s*\n/, '\n') + v.svgcontent.slice(fin);
        vannes.push(vanne);
    }

    p.scripts = (p.scripts || []).filter(s => s.name !== 'etats_vannes');
    p.scripts.push({
        id: 's_etats_vannes', name: 'etats_vannes', code: code(vannes), sync: false, parameters: [],
        scheduling: { mode: 'interval', interval: 1, schedules: [] }, permission: null, permissionRoles: { enabled: [] }, mode: 'SERVER'
    });
    verifier(vannes);
    return { vannes: vannes.length, images: vannes.length * 3 };
}

/** auto-contrôle : dans tous les cas un seul état à 1, et l'état attendu */
function verifier(vannes) {
    const etat = (vanne, valeurs) => {
        const out = {};
        vm.runInNewContext(code([vanne]), { $getTag: t => valeurs[t], $setTag: (t, x) => { out[t] = x; } });
        const actifs = ['marche', 'arret', 'defaut'].filter(k => out[vanne[k]] === 1);
        assert.strictEqual(actifs.length, 1);
        return actifs[0];
    };
    for (const w of vannes) {
        const val = (o, f, a) => ({ [w.ouverte]: o, ...(w.fermee ? { [w.fermee]: f } : {}), ...(a ? { [w.alarmes[0]]: 1 } : {}) });
        assert.strictEqual(etat(w, val(1, 0)), 'marche');
        assert.strictEqual(etat(w, val(0, 1)), 'arret');
        assert.strictEqual(etat(w, {}), 'defaut');
        assert.strictEqual(etat(w, val(null, null)), 'defaut');
        if (w.fermee) { assert.strictEqual(etat(w, val(0, 0)), 'marche'); }
        for (const a of w.alarmes) { assert.strictEqual(etat(w, { ...val(1, 0), [a]: 1 }), 'defaut'); }
    }
}

(async () => {
    const dry = process.argv.includes('--dry');
    const lettres = process.argv.slice(2).filter(a => SITES[a]);
    assert(lettres.length, 'indiquer au moins un site : A B C D E 1 4 5');
    for (const L of lettres) {
        const site = SITES[L][0];
        const url = `http://localhost:1881/site/${site}/api/project`;
        const avant = await (await fetch(url)).text();
        const p = JSON.parse(avant);
        const r = patch(p, L);
        if (dry) { console.log(`${site} (essai)`, r); continue; }
        fs.mkdirSync(BACKUP, { recursive: true });
        fs.writeFileSync(path.join(BACKUP, `${site}-avant-vannes.json`), avant);
        const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(p) });
        console.log(site, r, 'POST', res.status);
    }
})().catch(e => { console.error('ERREUR', e.message); process.exit(1); });
