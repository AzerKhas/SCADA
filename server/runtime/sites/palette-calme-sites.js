// Palette calme sur les synoptiques de tous les sites : conduites en couleurs atténuées
// (le rouge et l'orange sont réservés aux défauts et avertissements), bandeaux bleus/orange en gris neutre,
// voyants « marche / ouvert » en blanc au lieu du vert. Modifie seulement ces couleurs ; copie de sauvegarde avant.
// Usage (hub FUXA sur :1881) : node server/runtime/sites/palette-calme-sites.js [--dry]
const fs = require('fs');
const path = require('path');
// copies de sauvegarde des projets avant modification (dossier ignoré par git)
const BACKUP = path.join(__dirname, '..', '..', '_appdata', 'backup-palette');
const HUB = 'http://localhost:1881';
const SKIP = /^(Configuration|Historiques|Alarmes|Courbes|Aide)$/;
const PANEL = '#3b4656';
const MAP = {
    '#64a0ff': '#7f9cc4', // eau brute
    '#4dd0e1': '#7fb0b6', // eaux traitées
    '#7cd67f': '#8fae92', // air de lavage
    '#ef5350': '#a58bb8', // sulfate d'alumine : plus de rouge
    '#ffa726': '#b9a776', // polyélectrolyte : plus d'orange
    '#26a69a': '#6f9a95'
};
const PANEL_FILLS = ['#1e4fd6', '#2f7de1', '#ef6c00'];

function recolor(svg) {
    let n = 0;
    svg = svg.replace(/\b(fill|stroke)="(#[0-9a-fA-F]{6})"/g, (m, a, c) => {
        const k = c.toLowerCase();
        if (MAP[k]) { n++; return `${a}="${MAP[k]}"`; }
        return m;
    });
    // bandeaux colorés : seulement le fond des rectangles, pas les textes
    svg = svg.replace(/<rect\b[^>]*>/g, tag => tag.replace(/\bfill="(#[0-9a-fA-F]{6})"/, (m, c) => {
        if (!PANEL_FILLS.includes(c.toLowerCase())) { return m; }
        n++; return `fill="${PANEL}"`;
    }));
    return { svg, n };
}
module.exports = { recolor, MAP };

if (require.main === module) (async () => {
    // self-check
    const t = recolor('<rect fill="#1E4FD6" stroke="#64a0ff"/><text fill="#ef6c00"/><polyline stroke="#ef6c00"/>');
    if (t.svg !== `<rect fill="${PANEL}" stroke="#7f9cc4"/><text fill="#ef6c00"/><polyline stroke="#ef6c00"/>` || t.n !== 2) { throw new Error('self-check ' + t.svg); }
    const dry = process.argv.includes('--dry');
    fs.mkdirSync(BACKUP, { recursive: true });
    const sites = (await (await fetch(HUB + '/api/v1/sites')).json()).data;
    for (const s of sites) {
        const url = `${HUB}/site/${s.site_id}/api/project`;
        const p = await (await fetch(url)).json();
        let total = 0, leds = 0;
        for (const v of p.hmi.views) {
            if (SKIP.test(v.name)) { continue; }
            const r = recolor(v.svgcontent);
            v.svgcontent = r.svg; total += r.n;
            for (const it of Object.values(v.items)) {
                if (it.type !== 'svg-ext-gauge_semaphore') { continue; }
                for (const rg of it.property?.ranges || []) {
                    if ((rg.color || '').toLowerCase() === '#2ecc40') { rg.color = '#f2f4f7'; leds++; }
                }
            }
        }
        if (!total && !leds) { console.log(s.site_id, 'rien'); continue; }
        if (dry) { console.log(s.site_id, 'couleurs', total, 'voyants', leds, '(dry)'); continue; }
        const bk = path.join(BACKUP, s.site_id + '-avant-sites.json');
        if (!fs.existsSync(bk)) { fs.writeFileSync(bk, JSON.stringify(await (await fetch(url)).json())); }
        const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(p) });
        console.log(s.site_id, 'couleurs', total, 'voyants', leds, 'POST', res.status);
    }
})().catch(e => { console.error('ERREUR', e.message); process.exit(1); });
