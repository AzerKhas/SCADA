// Sites de la station (hors filtres, voir filtres-automate.js) : device « Automate » (Modbus TCP), tags aux adresses du
// fichier SCADA_Sidi_Jdidi_tags_adresses.xlsx, alarmes, cadres rouges clignotants sur l'équipement en défaut et
// liaison des objets du synoptique. Les objets sans tag dans Lookout (ex. niveau de la tour) gardent leur variable.
// Valeurs calculées sur plusieurs registres (totalisateurs, débits × potentiomètre) : tags internes FUXA mis à jour
// par le script serveur « calculs_lookout » (chaque seconde).
// Modifie seulement ces éléments du projet enregistré (le hub FUXA doit tourner sur :1881). Relançable.
// Copie de sauvegarde avant modification dans server/_appdata/backup-palette/<site>-avant-tags.json.
// Usage : node server/runtime/sites/sites-automate.js [site ...] [--dry]
'use strict';
const fs = require('fs');
const path = require('path');

const BACKUP = path.join(__dirname, '..', '..', '_appdata', 'backup-palette');
const RED = '#ff4136';
const DEVICE = { id: 'automate', name: 'Automate', type: 'ModbusTCP', enabled: true, polling: 1000, property: { slaveid: '1', delay: 10, address: '127.0.0.1:5020' } };

// tag : [nom, adresse Lookout, description, mise à l'échelle]
// adresse « 40020.3 » = bit 3 du registre ; « 40115 » = registre entier ; échelle { div, off } = reg ÷ div + off,
// { inv } = 100 - reg ÷ 100 (position des vannes V1, V3)
// calc : [nom, formule avec les noms de tags, description] -> tag interne FUXA
const SITES = {
    '1-REGULATIONS_DEBIT_EAUX_BRUTES': {
        view: '1 - REGULATIONS DEBIT EAUX BRUTES',
        group: 'Régulation eaux brutes',
        tags: [
            ['FIT1', '40111', 'Débit conduite Kasseb (l/s)'],
            ['DEBIT_CALC', '40110', 'Débit calculé eaux brutes (l/s)'],
            ['FITC2', '40115', 'Débit entrée tour de régulation (l/s) = reg ÷ 10', { div: 10 }],
            ['FITC3', '40116', 'Débit sortie tour de régulation (l/s) = reg ÷ 10 - 2', { div: 10, off: -2 }],
            ['NTU1', '40118', 'Turbidité eau brute AIT/NTU1 (NTU) = reg ÷ 100', { div: 100 }],
            ['POSITION_V1', '41000', 'Position vanne V1 (%) = 100 - reg ÷ 100', { inv: true }],
            ['POSITION_V2', '41001', 'Position vanne V2 (%) = reg ÷ 100', { div: 100 }],
            ['FIT1_TOT_L', '40200', 'Totalisateur FIT1, mot bas (m3)'],
            ['FIT1_TOT_H', '40220', 'Totalisateur FIT1, mot haut (x 10000 m3)'],
            ['FITC2_TOT_L', '40201', 'Totalisateur FITC2, mot bas (m3)'],
            ['FITC2_TOT_H', '40221', 'Totalisateur FITC2, mot haut (x 10000 m3)'],
            ['FITC3_TOT_L', '40202', 'Totalisateur FITC3, mot bas (m3)'],
            ['FITC3_TOT_H', '40222', 'Totalisateur FITC3, mot haut (x 10000 m3)'],
            ['V1_40020_1', '40020.1', 'Vanne V1 : animator Lookout (2ᵉ adresse)'],
            ['V1_40020_2', '40020.2', 'Vanne V1 : animator Lookout (1ʳᵉ adresse, not() dans Lookout)'],
            ['V2_40020_6', '40020.6', 'Vanne V2 : animator Lookout (1ʳᵉ adresse)'],
            ['V2_40020_7', '40020.7', 'Vanne V2 : animator Lookout (2ᵉ adresse, not() dans Lookout)'],
            ['P1', '40002.4', "Pompe d'échantillonnage P1 (turbidimètre eau brute) : en marche"],
            ['AlarmP1', '40004.4', 'DEFAUT POMPE P1'],
            ['AlarmV1THERMIQUE', '40020.3', 'DEFAUT THERMIQUE V1'],
            ['AlarmV1EFFORT', '40020.4', "LIMITEUR D'EFFORT V1"],
            ['AlarmV1ECH', '40020.5', 'ECHAUFFEMENT V1'],
            ['AlarmV1DISC', '45001.10', 'DEFAUT DISCORDANCE V1'],
            ['AlarmV2THERMIQUE', '40020.8', 'DEFAUT THERMIQUE V2'],
            ['AlarmV2EFFORT', '40020.9', "LIMITEUR D'EFFORT V2"],
            ['AlarmV2ECH', '40020.10', 'ECHAUFFEMENT V2'],
            ['AlarmV2DISC', '45001.11', 'DISCORDANCE V2'],
            ['AlarmFIT1', '40015.1', 'DEFAUT FIT1'],
            ['AlarmPOSITIONV1', '40015.2', 'DEFAUT POSITION V1'],
            ['AlarmFITC2', '40015.3', 'DEFAUT FITC2'],
            ['AlarmNTU1', '40015.4', 'DEFAUT NTU1'],
            ['AlarmPOSITIONV2', '40015.5', 'DEFAUT POSITION V2'],
            ['AlarmFITC3', '40015.6', 'DEFAUT FITC3'],
            ['PotV1', '44000', 'Consigne de débit V1 (l/s) – Exp1 de Lookout']
        ],
        calc: [
            ['FIT1_TOT', 'FIT1_TOT_H * 10000 + FIT1_TOT_L', 'FIT1 débit totalisé (m3)'],
            ['FITC2_TOT', 'FITC2_TOT_H * 10000 + FITC2_TOT_L - 8398', 'FITC2 débit totalisé (m3), correction -8398 de Lookout'],
            ['FITC3_TOT', 'FITC3_TOT_H * 10000 + FITC3_TOT_L', 'FITC3 débit totalisé (m3)']
        ],
        bind: {
            VAL_reb000i: 'FIT1', VAL_reb000n: 'FIT1_TOT', VAL_reb000w: 'DEBIT_CALC',
            VAL_reb001b: 'FITC2', VAL_reb001f: 'FITC2_TOT', VAL_reb001n: 'POSITION_V1',
            VAL_reb0020: 'NTU1', VAL_reb002z: 'FITC3', VAL_reb0033: 'FITC3_TOT', VAL_reb003b: 'POSITION_V2',
            HXI_reb000s: 'PotV1' // Exp1 de Lookout : consigne de débit V1 affichée et réglée sur le registre 44000
        },
        frames: [
            ['V1', [229, 319, 92, 59], ['AlarmV1THERMIQUE', 'AlarmV1EFFORT', 'AlarmV1ECH', 'AlarmV1DISC', 'AlarmPOSITIONV1']],
            ['V2', [565, 92, 61, 115], ['AlarmV2THERMIQUE', 'AlarmV2EFFORT', 'AlarmV2ECH', 'AlarmV2DISC', 'AlarmPOSITIONV2']],
            ['FIT1', [181, 634, 70, 88], ['AlarmFIT1']],
            ['FITC2', [236, 439, 88, 70], ['AlarmFITC2']],
            ['FITC3', [452, 126, 66, 92], ['AlarmFITC3']],
            ['NTU1', [624, 444, 52, 88], ['AlarmNTU1', 'AlarmP1']]
        ]
    },
    '5-REACTIFS': {
        view: '5 - REACTIFS',
        group: 'Réactifs',
        tags: [
            ['LIT4A', '40108', 'Volume cuve sulfate A (m3) = reg ÷ 1000', { div: 1000 }],
            ['LIT4B', '40109', 'Volume cuve sulfate B (m3) = reg ÷ 1000', { div: 1000 }],
            ['RS_DEBIT_BRUT', '47812', 'Débit pompes doseuses sulfate, brut (x PotRS ÷ 10000 = l/h)'],
            ['RP_DEBIT_BRUT', '47822', 'Débit pompes doseuses polymère, brut (x PotRP ÷ 10000 = l/h)'],
            ['P4', '40001.15', 'Pompe de transfert sulfate P4 : en marche'],
            ['PD1A', '40001.16', 'Pompe doseuse sulfate PD1A : en marche'],
            ['PD1B', '40002.1', 'Pompe doseuse sulfate PD1B : en marche'],
            ['PD2A', '40002.2', 'Pompe doseuse polymère PD2A : en marche'],
            ['PD2B', '40002.3', 'Pompe doseuse polymère PD2B : en marche'],
            ['A2A', '40001.13', 'Agitateur préparation polymère A2A : en marche'],
            ['A2B', '40001.14', 'Agitateur préparation polymère A2B : en marche'],
            ['EV2', '40061.5', 'Électrovanne eau de service ligne sulfate EV2'],
            ['EV3A', '40060.11', 'Électrovanne remplissage polymère A2A EV3A'],
            ['EV3B', '40060.13', 'Électrovanne remplissage polymère A2B EV3B'],
            ['EV4', '40061.3', 'Électrovanne eau de service alimentation réactifs EV4'],
            ['EV5A', '40060.15', 'Électrovanne sortie polymère A2A EV5A'],
            ['EV5B', '40061.1', 'Électrovanne sortie polymère A2B EV5B'],
            ['LSH2A', '40030.7', 'Voyant LSH2A bac A2A (bit sans nom dans Lookout)'],
            ['LSH2B', '40030.8', 'Voyant LSH2B bac A2B (bit sans nom dans Lookout)'],
            ['AlarmLAH3A', '40031.3', 'DEFAUT LAH3A'],
            ['AlarmLAH3B', '40031.4', 'DEFAUT LAH3B'],
            ['AlarmLAH4A', '40031.5', 'DEFAUT LAH4A'],
            ['AlarmLAH4B', '40031.6', 'DEFAUT LAH4B'],
            ['AlarmLAL2A', '40030.2', 'DEFAUT LAL2A'],
            ['AlarmLAL2B', '40030.3', 'DEFAUT LAL2B'],
            ['AlarmLAL3A', '40030.4', 'DEFAUT LAL3A'],
            ['AlarmLAL3B', '40030.5', 'DEFAUT LAL3B'],
            ['AlarmLALL2A', '40031.8', 'DEFAUT LALL2A'],
            ['AlarmLALL2B', '40031.9', 'DEFAUT LALL2B'],
            ['AlarmLALL3A', '40031.10', 'DEFAUT LALL3A'],
            ['AlarmLALL3B', '40031.11', 'DEFAUT LALL3B'],
            ['AlarmPAH1A', '40032.1', 'DEFAUT PAH1A'],
            ['AlarmPAH1B', '40032.2', 'DEFAUT PAH1B'],
            ['AlarmA2A', '40003.13', 'DEFAUT AGITATEUR A2A'],
            ['AlarmA2B', '40003.14', 'DEFAUT AGITATEUR A2B'],
            ['AlarmP4', '40003.15', 'DEFAUT POMPE P4'],
            ['AlarmPD1ATHERMIQUE', '40003.16', 'DEFAUT THERMIQUE POMPE PD1A'],
            ['AlarmPD1AVAR', '43003.16', 'DEFAUT VARIATEUR PD1A'],
            ['AlarmPD1BTHERMIQUE', '40004.1', 'DEFAUT THERMIQUE POMPE PD1B'],
            ['AlarmPD1BVAR', '43004.1', 'DEFAUT VARIATEUR PD1B'],
            ['AlarmPD2ATHERMIQUE', '40004.2', 'DEFAUT THERMIQUE POMPE PD2A'],
            ['AlarmPD2AVAR', '43004.2', 'DEFAUT VARIATEUR PD2A'],
            ['AlarmPD2BTHERMIQUE', '40004.3', 'DEFAUT THERMIQUE POMPE PD2B'],
            ['AlarmPD2BVAR', '43004.3', 'DEFAUT VARIATEUR PD2B'],
            ['AlarmLIT4A', '40015.16', 'DEFAUT LIT4A'],
            ['AlarmLIT4B', '40016.1', 'DEFAUT LIT4B']
        ],
        // PotRS / PotRP : potentiomètres internes de Lookout (1 à 100, pas d'adresse Modbus), valeur 100 à régler
        internal: [['PotRS', 100, 'Débit de réglage pompes doseuses sulfate (Lookout PotRS, 1 à 100)'], ['PotRP', 100, 'Débit de réglage pompes doseuses polymère (Lookout PotRP, 1 à 100)']],
        calc: [
            ['DEBIT_SULFATE', 'RS_DEBIT_BRUT * PotRS / 10000', 'Débit dosage sulfate (l/h) = reg 47812 x PotRS ÷ 10000'],
            ['DEBIT_POLYMERE', 'RP_DEBIT_BRUT * PotRP / 10000', 'Débit dosage polymère (l/h) = reg 47822 x PotRP ÷ 10000']
        ],
        bind: {
            GSE_rea0006: 'P4', GSE_rea002x: 'PD1A', GSE_rea0032: 'PD1B', GSE_rea0070: 'PD2A', GSE_rea0075: 'PD2B',
            GSE_rea004h: 'A2A', GSE_rea004o: 'A2B',
            GXP_rea000a: 'LIT4A', GXP_rea000g: 'LIT4B', VAL_rea001h: 'LIT4A', VAL_rea001o: 'LIT4B',
            // voyants de niveau : 0 éteint, 1 couleur du défaut (rouge seuil très haut / très bas, orange seuil)
            GSE_rea001u: ['AlarmLAH3A', RED], GSE_rea001z: ['AlarmLAL2A', '#ff851b'], GSE_rea0024: ['AlarmLALL2A', RED],
            GSE_rea0029: ['AlarmLAH3B', RED], GSE_rea002e: ['AlarmLAL2B', '#ff851b'], GSE_rea002j: ['AlarmLALL2B', RED],
            GSE_rea004t: ['AlarmLAH4A', RED], GSE_rea004y: ['LSH2A', '#ff851b'], GSE_rea0053: ['AlarmLAL3A', '#ff851b'], GSE_rea0058: ['AlarmLALL3A', RED],
            GSE_rea005d: ['AlarmLAH4B', RED], GSE_rea005i: ['LSH2B', '#ff851b'], GSE_rea005n: ['AlarmLAL3B', '#ff851b'], GSE_rea005s: ['AlarmLALL3B', RED],
            GSE_rea006i: ['AlarmPAH1A', RED], GSE_rea006m: ['AlarmPAH1B', RED],
            VAL_rea003a: 'DEBIT_SULFATE', VAL_rea007d: 'DEBIT_POLYMERE'
        },
        frames: [
            ['P4', [239, 48, 92, 48], ['AlarmP4']],
            ['PD1A', [229, 571, 68, 62], ['AlarmPD1ATHERMIQUE', 'AlarmPD1AVAR']],
            ['PD1B', [312, 622, 66, 58], ['AlarmPD1BTHERMIQUE', 'AlarmPD1BVAR']],
            ['PD2A', [689, 666, 62, 58], ['AlarmPD2ATHERMIQUE', 'AlarmPD2AVAR']],
            ['PD2B', [789, 586, 52, 58], ['AlarmPD2BTHERMIQUE', 'AlarmPD2BVAR']],
            ['A2A', [639, 214, 38, 50], ['AlarmA2A']],
            ['A2B', [839, 214, 38, 50], ['AlarmA2B']]
        ]
    }
};

// bandeau des défauts de la station (Lookout Timdef1..5, TimDEF6)
const BANDEAU = [
    ['Timdef1', '40080.1', 'DEFAUT EAUX BRUTES'], ['Timdef2', '40080.2', 'DEFAUT FILTRATION'],
    ['Timdef3', '40080.3', 'DEFAUT LAVAGE'], ['Timdef4', '40080.4', 'DEFAUT RESERVOIR'],
    ['Timdef5', '40080.5', 'DEFAUT REACTIFS'], ['TimDEF6', '40080.7', 'DEFAUT GROUPE TGBT / GE (POSTE TRANSFO)']
];

SITES['0-VUE_GENERALE'] = {
    view: '0 - VUE GENERALE',
    group: 'Vue générale',
    tags: [
        ['FIT1', '40111', 'Débit conduite Kasseb (l/s)'],
        ['DEBIT_CALC', '40110', 'Débit calculé eaux brutes (l/s)'],
        ['FITC2', '40115', 'Débit entrée tour de régulation (l/s) = reg ÷ 10', { div: 10 }],
        ['FITC3', '40116', 'Débit sortie tour de régulation (l/s) = reg ÷ 10 (sans le -2 de l\'écran 1)', { div: 10 }],
        ['NTU1', '40118', 'Turbidité eau brute AIT/NTU1 (NTU) = reg ÷ 100', { div: 100 }],
        ['NTU2', '40119', 'Turbidité eau traitée AIT/NTU2 (NTU) = reg ÷ 100', { div: 100 }],
        ['FIT4', '40112', 'Débit eaux traitées (l/s) = reg ÷ 10', { div: 10 }],
        ['FIT5', '40113', 'Débit pompes eau de lavage (l/s)'],
        ['FIT6', '40114', 'Débit surpresseurs d\'air (m3/h)'],
        ['FITC7', '40117', 'Débit eaux de restitution (l/s) = reg ÷ 100', { div: 100 }],
        ...BANDEAU
    ],
    bind: {
        VAL_vgs0027: 'FITC3', VAL_vgs002n: 'FITC2', VAL_vgs0037: 'NTU1', VAL_vgs003l: 'FIT1', VAL_vgs003p: 'DEBIT_CALC',
        VAL_vgs0099: 'FIT6', VAL_vgs00bg: 'FITC7', VAL_vgs00cn: 'FIT4', VAL_vgs00d1: 'NTU2'
    },
    frames: []
};

// états des filtres sur la vue générale (charte ISA-101), FILTRE 1..5 = filtres A..E :
// registres bruts lus une fois, état calculé par le script serveur (0 en service, 1 lavage, 2 défaut, 3 arrêt / hors service)
{
    const { FILTRES } = require('./filtres-automate');
    const S = SITES['0-VUE_GENERALE'];
    const regs = new Set();
    const anyBit = bits => {
        const m = {};
        for (const a of bits) { const [r, b] = a.split('.').map(Number); m[r] = (m[r] || 0) | (1 << (b - 1)); }
        return Object.entries(m).map(([r, v]) => { regs.add(r); return `(REG_${r} & ${v})`; }).join(' | ');
    };
    S.calc = Object.entries(FILTRES).map(([L, F], k) => {
        const defaut = anyBit([...Object.values(F.alarms).flat().map(a => a[1]), F.a1[1], F.pal1]); // équipements, défaut A1, PAL1
        const lavage = anyBit(F.phases.slice(0, 6));  // toutes les phases sauf FILTRATION
        const arret = anyBit([F.hs]);
        return [`ETAT_F${k + 1}`, `(${arret}) ? 3 : (${defaut}) ? 2 : (${lavage}) ? 1 : 0`,
            `État du filtre ${k + 1} (${L}) : 0 en service, 1 lavage, 2 défaut, 3 arrêt / hors service`];
    });
    S.tags.push(...[...regs].sort().map(r => [`REG_${r}`, r, 'Registre brut, lu pour les états des filtres']));
    // pression de colmatage PIT1x (bar), affichée sur la carte de chaque filtre
    Object.keys(FILTRES).forEach((L, k) => S.tags.push([`PIT1${L}`, String(40120 + k), `Pression de colmatage filtre ${L} (bar) = reg ÷ 1000`, { div: 1000 }]));
    S.etats = 5;
    // auto-contrôle sur le filtre 1 (A) : phase 1 -> lavage, VM1A thermique 40010.5 -> défaut, HS 43503.4 -> arrêt
    const zero = Object.fromEntries([...regs].map(r => [`REG_${r}`, 0]));
    const etat = R => Function(...Object.keys(R), `return ${S.calc[0][1]}`)(...Object.values(R));
    if (etat(zero) !== 0 || etat({ ...zero, REG_43501: 1 }) !== 1 || etat({ ...zero, REG_43501: 64 }) !== 0
        || etat({ ...zero, REG_40010: 16 }) !== 2 || etat({ ...zero, REG_43503: 8, REG_40010: 16 }) !== 3) { throw new Error('auto-contrôle ETAT_F1'); }
}
// couleurs par état [en service, lavage, défaut, arrêt] : en-tête / bordure, fond du niveau
const ETAT_BORD = ['#15803D', '#FB923C', '#F87171', '#64748B'];
const ETAT_NIVEAU = ['#BBF7D0', '#FFEDD5', '#FEE2E2', '#E2E8F0'];
const BADGES = [['EN SERVICE', '#0F172A', '#FFFFFF'], ['LAVAGE', '#FDBA74', '#431407'], ['DÉFAUT', '#FCA5A5', '#450A0A'], ['ARRÊT', '#0F172A', '#FFFFFF']];

SITES['4-RESERVOIRS_ET_GROUPE_HYDROPHORE'] = {
    view: '4 - RESERVOIRS ET GROUPE HYDROPHORE',
    group: 'Réservoirs',
    tags: [
        ['LIT2', '40105', "Volume réservoir d'eau de lavage (m3) = reg ÷ 10", { div: 10 }],
        ['LIT3A', '40106', "Volume réservoir d'eau sale A (m3) = reg ÷ 10", { div: 10 }],
        ['LIT3B', '40107', "Volume réservoir d'eau sale B (m3) = reg ÷ 10", { div: 10 }],
        ['FIT4', '40112', 'Débit eaux traitées (l/s) = reg ÷ 10', { div: 10 }],
        ['FITC7', '40117', 'Débit eaux de restitution (l/s) = reg ÷ 100', { div: 100 }],
        ['NTU2', '40119', 'Turbidité eau traitée AIT/NTU2 (NTU) = reg ÷ 100', { div: 100 }],
        ['POSITION_V7', '41002', 'Position vanne V7 (%) = reg ÷ 100', { div: 100 }],
        ['FIT4_TOT_L', '40203', 'Totalisateur FIT4, mot bas (m3)'],
        ['FIT4_TOT_H', '40223', 'Totalisateur FIT4, mot haut (x 10000 m3)'],
        ['FITC7_TOT_L', '40205', 'Totalisateur FITC7, mot bas (m3)'],
        ['FITC7_TOT_H', '40225', 'Totalisateur FITC7, mot haut (x 10000 m3)'],
        ['V7_40020_11', '40020.11', 'Vanne V7 : animator Lookout (1ʳᵉ adresse)'],
        ['V7_40020_12', '40020.12', 'Vanne V7 : animator Lookout (2ᵉ adresse, not() dans Lookout)'],
        ['P2', '40001.12', "Pompe d'échantillonnage P2 (turbidimètre eau traitée) : en marche"],
        ['LSH1', '40030.6', 'Voyant LSH1 réservoir de lavage (bit sans nom dans Lookout)'],
        ['AlarmP2', '40003.12', 'DEFAUT POMPE P2'],
        ['AlarmLAH2A', '40031.2', 'DEFAUT LAH2A'],
        ['AlarmLAH2B', '40031.12', 'DEFAUT LAH2B'],
        ['AlarmLAL1', '40030.1', 'DEFAUT LAL1'],
        ['AlarmLALL1', '40031.7', 'DEFAUT LALL1'],
        ['AlarmGRPHYDROPHOBE', '40080.6', 'DEFAUT GROUPE HYDROPHORE'],
        ['AlarmV7THERMIQUE', '40020.13', 'DEFAUT THERMIQUE V7'],
        ['AlarmV7EFFORT', '40020.14', "LIMITEUR D'EFFORT V7"],
        ['AlarmV7ECH', '40020.15', 'ECHAUFFEMENT V7'],
        ['AlarmV7DISC', '45001.12', 'DEFAUT DISCORDANCE V7'],
        ['AlarmPOSITIONV7', '40015.14', 'DEFAUT POSITION V7'],
        ['AlarmFIT4', '40015.11', 'DEFAUT FIT4'],
        ['AlarmFITC7', '40015.15', 'DEFAUT FITC7'],
        ['AlarmNTU2', '40015.7', 'DEFAUT NTU2'],
        ['AlarmLIT2', '40015.8', 'DEFAUT LIT2'],
        ['AlarmLIT3A', '40015.9', 'DEFAUT LIT3A'],
        ['AlarmLIT3B', '40015.10', 'DEFAUT LIT3B']
    ],
    calc: [
        ['FIT4_TOT', 'FIT4_TOT_H * 10000 + FIT4_TOT_L', 'FIT4 débit totalisé eaux traitées (m3)'],
        ['FITC7_TOT', 'FITC7_TOT_H * 10000 + FITC7_TOT_L - 159', 'FITC7 débit totalisé restitution (m3), correction -159 de Lookout']
    ],
    bind: {
        GXP_lav000r: 'LIT3A', VAL_lav001a: 'LIT3A', GXP_lav000x: 'LIT3B', VAL_lav001h: 'LIT3B', GXP_lav0034: 'LIT2', VAL_lav003c: 'LIT2',
        GSE_lav001o: 'AlarmLAH2A', GSE_lav001u: 'AlarmLAH2B', GSE_lav003s: 'LSH1', GSE_lav003y: 'AlarmLAL1', GSE_lav0044: 'AlarmLALL1',
        VAL_lav002e: 'FITC7', VAL_lav002j: 'FITC7_TOT', VAL_lav002q: 'POSITION_V7', VAL_lav005q: 'FIT4', VAL_lav005x: 'FIT4_TOT', VAL_lav006e: 'NTU2'
    },
    frames: [
        ['V7', [232, 364, 60, 58], ['AlarmV7THERMIQUE', 'AlarmV7EFFORT', 'AlarmV7ECH', 'AlarmV7DISC', 'AlarmPOSITIONV7']],
        ['FITC7', [236, 306, 58, 56], ['AlarmFITC7']],
        ['FIT4', [711, 262, 61, 54], ['AlarmFIT4']],
        ['P2', [785, 313, 36, 36], ['AlarmP2']],
        ['NTU2', [845, 326, 28, 42], ['AlarmNTU2']],
        ['HYDRO', [424, 299, 72, 104], ['AlarmGRPHYDROPHOBE']]
    ]
};

// réglages des filtres : 6 consignes par filtre, registres 44003 + 6 x (n° du filtre - 1)
{
    const tags = [];
    const bind = {};
    // objets de la page (valeur lue, case de saisie) dans l'ordre des consignes, filtres A à E
    const items = [
        ['000e', '000h', '000o', '000r', '000z', '0012', '0019', '001c', '001k', '001n', '001u', '001x'],
        ['0028', '002b', '002i', '002l', '002t', '002w', '0033', '0036', '003e', '003h', '003o', '003r'],
        ['0042', '0045', '004c', '004f', '004n', '004q', '004x', '0050', '0058', '005b', '005i', '005l'],
        ['005w', '005z', '0066', '0069', '006h', '006k', '006r', '006u', '0072', '0075', '007c', '007f'],
        ['007q', '007t', '0080', '0083', '008b', '008e', '008l', '008o', '008w', '008z', '0096', '0099']
    ];
    const PARAMS = [
        ['NIV', "Abaissement du niveau (cm) = reg ÷ 10", { div: 10 }], ['LAVAIR', "Temps de lavage à l'air (s)"],
        ['LAVAIREAU', "Temps de lavage à l'air + petit débit d'eau (s)"], ['DEGAZ', 'Temps de dégazage (s)'],
        ['LAVEAU', "Temps de lavage à grand débit d'eau (s)"], ['REMISENIV', 'Remise à niveau progressive (cm) = reg ÷ 10', { div: 10 }]
    ];
    for (let f = 0; f < 5; f++) {
        PARAMS.forEach(([key, label, scale], i) => {
            const name = `Pot${key}F${f + 1}`;
            tags.push([name, String(44003 + 6 * f + i), `Filtre ${'ABCDE'[f]} : ${label}`, scale]);
            bind['VAL_pf' + items[f][2 * i]] = name;
            bind['HXI_pf' + items[f][2 * i + 1]] = name;
        });
    }
    SITES.REGLAGES_FILTRES = { view: 'REGLAGES FILTRES', group: 'Réglages filtres', tags, bind, frames: [] };
}

// autres réglages : échelles des vannes V1, V2, V7, dosage selon la turbidité, pompes d'injection et d'échantillonnage
{
    const tags = [];
    const bind = {};
    const scale = (valve, reg, max, consigne, input, paliers) => {
        tags.push([`PotV${valve}`, String(consigne), `Réglage vanne V${valve} (l/s, 0 à ${max})`]);
        bind[input] = `PotV${valve}`;
        // paliers 100 % ... 0 % de l'échelle : PotV<v>100 ... PotV<v>0
        paliers.forEach((id, i) => {
            const pct = 100 - 10 * i;
            tags.push([`PotV${valve}${pct}`, String(reg + pct / 10), `Vanne V${valve} : valeur au palier ${max * pct / 100} l/s de l'échelle 0-${max} l/s`]);
            bind['HXI_rg' + id] = `PotV${valve}${pct}`;
        });
    };
    scale(1, 40300, 1500, 44000, 'HXI_rg000d', ['000k', '000q', '000w', '0012', '0018', '001e', '001k', '001q', '001w', '0022', '0028']);
    scale(2, 40320, 500, 44001, 'HXI_rg002h', ['002o', '002u', '0030', '0036', '003c', '003i', '003o', '003u', '0040', '0046', '004c']);
    scale(7, 40340, 30, 44002, 'HXI_rg004l', ['004s', '004y', '0054', '005a', '005g', '005m', '005s', '005y', '0064', '006a', '006g']);
    const tranches = ['< 5', '5 - 10', '10 - 15', '15 - 20', '20 - 25', '25 - 30', '30 - 50'];
    const ntu = [['007d', '007g'], ['007m', '007p'], ['007v', '007y'], ['0084', '0087'], ['008d', '008g'], ['008m', '008p'], ['008v', '008y']];
    tranches.forEach((t, i) => {
        const s = i === 3 ? 'Pots4' : `PotS${i + 1}`; // nom Lookout « Pots4 »
        tags.push([s, String(43980 + i), `Dosage sulfate d'alumine (l/h) - turbidité ${t} NTU (1 à 1000)`]);
        tags.push([`PotP${i + 1}`, String(43990 + i), `Dosage polymère (l/h) - turbidité ${t} NTU (1 à 1000)`]);
        bind['HXI_rg' + ntu[i][0]] = s;
        bind['HXI_rg' + ntu[i][1]] = `PotP${i + 1}`;
    });
    tags.push(['PotPD1', '40506', 'Temporisation pompes doseuses sulfate PD1A/B (mn)'], ['PotPD2', '40507', 'Temporisation pompes doseuses polymère PD2A/B (mn)']);
    tags.push(['PotP1MARCHE', '40500', 'Pompe P1 : durée de marche (s)'], ['PotP1ARRET', '40502', "Pompe P1 : durée d'arrêt (s)"]);
    tags.push(['PotP2MARCHE', '40501', 'Pompe P2 : durée de marche (s)'], ['PotP2ARRET', '40503', "Pompe P2 : durée d'arrêt (s)"]);
    tags.push(['RS_DEBIT_BRUT', '47812', 'Débit pompes doseuses sulfate, brut (x PotRS ÷ 10000 = l/h)']);
    tags.push(['RP_DEBIT_BRUT', '47822', 'Débit pompes doseuses polymère, brut (x PotRP ÷ 10000 = l/h)']);
    Object.assign(bind, {
        HXI_rg006t: 'PotPD1', HXI_rg0072: 'PotPD2', HXI_rg009j: 'PotP1MARCHE', HXI_rg009q: 'PotP1ARRET', HXI_rg009x: 'PotP2MARCHE', HXI_rg00a4: 'PotP2ARRET',
        VAL_rg0091: 'DEBIT_SULFATE', VAL_rg0095: 'DEBIT_POLYMERE'
    });
    SITES.AUTRES_REGLAGES = {
        view: 'AUTRES REGLAGES', group: 'Autres réglages', tags, bind, frames: [],
        internal: SITES['5-REACTIFS'].internal, calc: SITES['5-REACTIFS'].calc
    };
}

// bandeau des défauts (Pulse Timdef1-5 / TimDEF6) : aussi sur les pages 1, 4 et 5 d'après le fichier Excel
for (const site of ['1-REGULATIONS_DEBIT_EAUX_BRUTES', '4-RESERVOIRS_ET_GROUPE_HYDROPHORE', '5-REACTIFS']) { SITES[site].tags.push(...BANDEAU); }

const tagId = name => 't_' + name.toLowerCase();

/** tag Modbus FUXA d'une ligne [nom, adresse, description, échelle] */
function modbusTag([name, addr, description, s]) {
    const [reg, bit] = addr.split('.').map(Number);
    let scale = null;
    if (bit) {
        scale = { mode: 'expression', readExpression: `(this >> ${bit - 1}) & 1` };
    } else if (s && s.inv) {
        scale = { mode: 'linear', rawLow: 0, rawHigh: 10000, scaledLow: 100, scaledHigh: 0 };
    } else if (s) {
        const off = s.off || 0;
        scale = { mode: 'linear', rawLow: 0, rawHigh: s.div, scaledLow: off, scaledHigh: 1 + off };
    }
    return { name, reg, scale, description: `${description} [${addr}]` };
}

/** code du script serveur : chaque calcul avec $getTag / $setTag */
function calcCode(calc, ids) {
    return calc.map(([name, formula]) => {
        const expr = formula.replace(/[A-Za-z_][A-Za-z0-9_]*/g, n => ids[n] ? `Number($getTag('${ids[n]}'))` : n);
        return `$setTag('${tagId(name)}', ${expr});`;
    }).join('\n');
}

function alarmOf(name, id, text, group) {
    const level = enabled => ({ enabled, checkdelay: 1, min: 1, max: 1, timedelay: 1, text: enabled ? text : '', group, ackmode: 'ackactive', bkcolor: RED, color: '#ffffff' });
    return { name, property: { variableId: id, permission: null }, highhigh: level(false), high: level(true), low: level(false), info: level(false), actions: { enabled: false, values: [] } };
}

function patch(p, siteName) {
    const S = SITES[siteName];
    const v = p.hmi.views.find(x => x.name === S.view);
    if (!v) { throw new Error(`${siteName} : page « ${S.view} » absente`); }

    // 1. device et état de connexion
    const dev = p.devices.automate || (p.devices.automate = { ...JSON.parse(JSON.stringify(DEVICE)), tags: {} });
    const fuxa = Object.values(p.devices).find(d => d.type === 'FuxaServer');
    if (!Object.values(fuxa.tags).some(t => t.memaddress === 'automate')) {
        fuxa.tags.t_automate_status = { id: 't_automate_status', name: 'Automate Connection Status', label: 'Automate Connection Status', value: '', type: 'number', memaddress: 'automate', daq: { enabled: false, interval: 60, changed: false, restored: false }, init: '', sysType: 1 };
    }

    // 2. tags Modbus (par nom : un tag existant garde son id et son historique)
    const ids = {};
    const byName = {};
    for (const t of Object.values(dev.tags)) { byName[t.name] = t; }
    for (const row of S.tags) {
        const w = modbusTag(row);
        const old = byName[w.name];
        const id = old ? old.id : tagId(w.name);
        dev.tags[id] = {
            ...(old || { daq: { enabled: true, interval: 5, changed: true, restored: false }, init: '', format: null }),
            id, name: w.name, label: w.name, type: 'UInt16', memaddress: '400000', address: String(w.reg - 40000), divisor: 1,
            description: w.description, scale: w.scale, direction: 'R'
        };
        delete dev.tags[id].value;
        delete dev.tags[id].timestamp;
        ids[w.name] = id;
    }
    // tags internes (potentiomètres, valeurs calculées)
    for (const [name, init, description] of S.internal || []) {
        const id = tagId(name);
        fuxa.tags[id] = { ...(fuxa.tags[id] || { value: init }), id, name, type: 'number', init: String(init), description, daq: { enabled: true, interval: 5, changed: true, restored: false } };
        ids[name] = id;
    }
    for (const [name, , description] of S.calc || []) {
        const id = tagId(name);
        fuxa.tags[id] = { ...(fuxa.tags[id] || {}), id, name, type: 'number', init: '', description, daq: { enabled: true, interval: 5, changed: true, restored: false } };
        ids[name] = id;
    }
    p.scripts = (p.scripts || []).filter(s => s.name !== 'calculs_lookout');
    if (S.calc) {
        p.scripts.push({
            id: 's_calculs_lookout', name: 'calculs_lookout', code: calcCode(S.calc, ids), sync: false, parameters: [],
            scheduling: { mode: 'interval', interval: 1, schedules: [] }, permission: null, permissionRoles: { enabled: [] }, mode: 'SERVER'
        });
    }

    // 3. alarmes
    const alarms = S.tags.filter(r => /^(Alarm|Timdef|TimDEF)/.test(r[0]));
    p.alarms = (p.alarms || []).filter(a => !alarms.some(r => r[0] === a.name));
    for (const [name, , text] of alarms) { p.alarms.push(alarmOf(name, ids[name], text, S.group)); }

    // 4. objets liés (la variable OPC UA du simulateur est remplacée)
    for (const [itemId, b] of Object.entries(S.bind)) {
        const it = v.items[itemId];
        if (!it) { throw new Error(`${siteName} : objet ${itemId} absent`); }
        const [name, color] = Array.isArray(b) ? b : [b];
        if (!ids[name]) { throw new Error(`${siteName} : tag inconnu ${name}`); }
        it.property.variableId = ids[name];
        it.property.variableSrc = Object.values(fuxa.tags).some(t => t.id === ids[name]) ? fuxa.id : 'automate';
        if (color) { it.property.ranges = [{ min: 0, max: 0, color: '#2b2b2b', stroke: '' }, { min: 1, max: 1, color, stroke: '' }]; }
    }

    // 4b. cartes des filtres (charte ISA-101) : en-tête et bordure à la couleur de l'état ETAT_Fn, niveau, badge d'état,
    //     barre et valeur de la pression de colmatage PIT1x (bar). Les anciens groupes « Filtre n » sont refaits à chaque passage (le groupe
    //     d'origine garde son id). FUXA colore tout un groupe : chaque partie colorée est donc un objet à part.
    for (let f = 1; f <= (S.etats || 0); f++) {
        const cx = 452.4 + 130.5 * (f - 1);
        const x = cx - 48;
        const id = k => `SHE_etat_f${f}_${k}`;
        const old = (v.svgcontent.match(new RegExp(`data-name="Filtre ${f}" id="([^"]+)"`)) || [])[1] || `SHE_filtre_f${f}`;
        v.svgcontent = v.svgcontent.replace(new RegExp(`\\n\\s*<g data-name="Filtre ${f}( - [^"]*)?"[^>]*>[\\s\\S]*?</g>`, 'g'), '');
        for (const k of Object.keys(v.items)) { if (k.startsWith(`SHE_etat_f${f}_`) || k.includes(`_etat_f${f}_`)) { delete v.items[k]; } }
        // FUXA ne colore que les éléments dont l'id commence par svg_ ou SHE
        let n = 0;
        const ided = b => b.replace(/^<(rect|text|circle)(?![^>]*\sid=)/, m => `${m} id="svg_etat_f${f}_${++n}"`);
        const g = (gid, label, type, body) => `\n  <g data-name="Filtre ${f}${label}" id="${gid}" type="${type}">\n   ${body.map(ided).join('\n   ')}\n  </g>`;
        const t = (tx, ty, size, fill, s, anchor = 'middle') => `<text x="${tx}" y="${ty}" font-family="Arial" font-size="${size}" font-weight="bold" fill="${fill}" text-anchor="${anchor}" stroke-width="0" xml:space="preserve">${s}</text>`;
        const dots = [0, 1, 2, 3, 4, 5].map(i => `<circle cx="${(x + 11 + i * 9).toFixed(1)}" cy="${292.5}" r="1.2" fill="#8d6e3f"/>`);
        // clic sur la carte : page du filtre (comme le groupe d'origine)
        const lien = () => [{ type: 'click', action: 'onOpenTab', actparam: `/site/Filtre_${'ABCDE'[f - 1]}/home?viewName=Filtre%20${'ABCDE'[f - 1]}`, actoptions: { newTab: false } }];
        const prop = (ranges, extra = {}) => ({ events: lien(), actions: [], variableId: ids[`ETAT_F${f}`], variableSrc: fuxa.id, ranges, ...extra });
        const item = (iid, name, type, label, property) => { v.items[iid] = { id: iid, type, name: `Filtre ${f} - ${name}`, label, hide: false, lock: false, property }; };
        let svgF = '';
        svgF += g(id('cadre'), ' - état bordure', 'svg-ext-shapes-objet', [`<rect x="${x}" y="236" width="96" height="74.2" rx="3" fill="#F8FAFC" stroke="${ETAT_BORD[0]}" stroke-width="2"/>`]);
        item(id('cadre'), 'état bordure', 'svg-ext-shapes-objet', 'Shapes', prop(ETAT_BORD.map((c, k) => ({ min: k, max: k, color: '#F8FAFC', stroke: c }))));
        svgF += g(id('titre'), ' - état en-tête', 'svg-ext-shapes-objet', [`<rect x="${x}" y="236" width="96" height="14" rx="3" fill="${ETAT_BORD[0]}" stroke-width="0"/>`]);
        item(id('titre'), 'état en-tête', 'svg-ext-shapes-objet', 'Shapes', prop(ETAT_BORD.map((c, k) => ({ min: k, max: k, color: c, stroke: '' }))));
        svgF += g(id('niveau'), ' - état niveau', 'svg-ext-shapes-objet', [`<rect x="${x + 6}" y="262" width="60" height="25" fill="${ETAT_NIVEAU[0]}" stroke-width="0"/>`]);
        item(id('niveau'), 'état niveau', 'svg-ext-shapes-objet', 'Shapes', prop(ETAT_NIVEAU.map((c, k) => ({ min: k, max: k, color: c, stroke: '' }))));
        svgF += g(old, '', 'svg-ext-shapes-objet', [
            t(cx, 246.5, 10, '#FFFFFF', `FILTRE ${f}`), 
            `<rect x="${x + 6}" y="287" width="60" height="9" fill="#c8a96a" stroke-width="0"/>`, ...dots,
            `<rect x="${x + 6}" y="262" width="60" height="34" fill="none" stroke="#334155" stroke-width="1"/>`
        ]);
        item(old, '', 'svg-ext-shapes-objet', 'Shapes', { events: lien(), actions: [] });
        v.items[old].name = `Filtre ${f}`;
        // badge : un groupe par état, affiché seulement pour cet état
        BADGES.forEach(([text, bg, color], k) => {
            const bid = id(`badge${k}`);
            svgF += g(bid, ` - badge ${text}`, 'svg-ext-shapes-objet', [
                `<rect x="${x + 4}" y="298" width="58" height="10" rx="2" fill="${bg}" stroke-width="0"/>`, t(x + 33, 305.6, 7, color, text)
            ]).replace('type="svg-ext-shapes-objet">', `type="svg-ext-shapes-objet"${k ? ' style="display:none"' : ''}>`);
            const actions = [[0, k - 1, 'hide'], [k, k, 'show'], [k + 1, 3, 'hide']].filter(([a, b]) => a <= b)
                .map(([min, max, type]) => ({ variableId: ids[`ETAT_F${f}`], variableSrc: fuxa.id, bitmask: 0, range: { min, max }, type, options: {} }));
            item(bid, `badge ${text}`, 'svg-ext-shapes-objet', 'Shapes', { events: lien(), actions });
        });
        // colmatage : barre verticale 0 à 0,5 bar (échelle de la courbe Lookout « PRESSIONS DE COLMATAGE DES FILTRES ») et valeur en bar
        const pit = ids[`PIT1${'ABCDE'[f - 1]}`];
        delete fuxa.tags[`t_colm_f${f}`];
        const gxp = `GXP_etat_f${f}_colm`;
        svgF += g(gxp, ' - colmatage (%)', 'svg-ext-gauge_progress', [
            `<rect fill="#E2E8F0" stroke="#334155" stroke-width="0.8" height="36" width="10" y="256" x="${x + 76}" id="A-GXP_etat_f${f}_colm"/>`,
            `<rect fill="#16A34A" height="0" width="10" y="292" x="${x + 76}" id="B-GXP_etat_f${f}_colm"/>`,
            `<foreignObject font-size="8" id="H-GXP_etat_f${f}_colm" width="0" height="0" y="256" x="${x + 76}"/>`
        ]).replace('type="svg-ext-gauge_progress"', 'font-family="sans-serif" font-size="8" type="svg-ext-gauge_progress"');
        v.items[gxp] = {
            id: gxp, type: 'svg-ext-gauge_progress', name: `Filtre ${f} - colmatage (%)`, label: 'HtmlProgress', hide: false, lock: false,
            property: { events: lien(), actions: [], variableId: pit, variableSrc: 'automate',
                ranges: [{ type: 'minmax', min: 0, max: 0.5, style: [false, false], color: '#16A34A', stroke: '', text: ' ' }] }
        };
        const val = `VAL_etat_f${f}_colm`;
        svgF += g(val, ' - colmatage valeur', 'svg-ext-value', [`<text id="VAL_etat_f${f}_colm_t" x="${x + 80}" y="305.6" font-family="Arial" font-size="7.5" font-weight="bold" fill="#0F172A" text-anchor="middle" stroke-width="0" xml:space="preserve">---</text>`]);
        v.items[val] = {
            id: val, type: 'svg-ext-value', name: `Filtre ${f} - colmatage valeur`, label: 'Value', hide: false, lock: false,
            property: { events: lien(), actions: [], variableId: pit, variableSrc: 'automate', ranges: [{ type: 1, min: 0, max: 0, text: 'bar', fractionDigits: '2' }] }
        };
        // filtre en lavage (ETAT = 1) : cadre orange clignotant par-dessus la carte, jusqu'à la fin du lavage
        const lav = id('lavage');
        svgF += g(lav, ' - lavage clignotant', 'svg-ext-shapes-objet', [`<rect x="${x}" y="236" width="96" height="74.2" rx="3" fill="none" stroke="none" stroke-width="3"/>`])
            .replace('type="svg-ext-shapes-objet">', 'type="svg-ext-shapes-objet" fill="none" stroke="none">'); // fin du clignotement : FUXA remet le fill du groupe
        item(lav, 'lavage clignotant', 'svg-ext-shapes-objet', 'Shapes', { events: lien(), actions: [{ variableId: ids[`ETAT_F${f}`], variableSrc: fuxa.id, bitmask: 0, range: { min: 1, max: 1 }, type: 'blink',
            options: { strokeA: ETAT_BORD[1], strokeB: ETAT_BORD[1], fillA: 'rgba(251,146,60,0.35)', fillB: 'none', interval: 500 } }] });
        const end = v.svgcontent.lastIndexOf('</g>');
        v.svgcontent = v.svgcontent.slice(0, end) + svgF + '\n ' + v.svgcontent.slice(end);
    }

    // 5. cadres d'alarme, refaits à chaque passage
    let svg = v.svgcontent;
    for (const id of Object.keys(v.items)) { if (id.startsWith('SHE_alarm_')) { delete v.items[id]; } }
    svg = svg.replace(/\n\s*<g data-name="[^"]*" id="SHE_alarm_[^"]*" type="svg-ext-shapes-objet">[\s\S]*?<\/g>/g, '');
    let frames = '';
    let n = 0;
    for (const [label, [x, y, w, h], names] of S.frames) {
        const key = label.toLowerCase();
        for (const name of names) {
            const id = `SHE_alarm_${key}_${++n}`;
            frames += `\n  <g data-name="${label} - défaut ${name}" id="${id}" type="svg-ext-shapes-objet" fill="none" stroke="none">` +
                `\n   <rect id="svg_alarm_${key}_${n}" x="${x}" y="${y}" width="${w}" height="${h}" rx="6" ry="6" fill="none" stroke="none" stroke-width="3"/>` +
                '\n  </g>';
            v.items[id] = {
                id, type: 'svg-ext-shapes-objet', name: `${label} - défaut ${name}`, label: 'Shapes', hide: false, lock: false,
                property: {
                    events: [],
                    actions: [{
                        variableId: ids[name], variableSrc: 'automate', bitmask: 0, range: { min: 1, max: 1 }, type: 'blink',
                        options: { strokeA: RED, strokeB: RED, fillA: 'rgba(255,65,54,0.35)', fillB: 'none', interval: 500 }
                    }]
                }
            };
        }
    }
    const end = svg.lastIndexOf('</g>');
    v.svgcontent = svg.slice(0, end) + frames + '\n ' + svg.slice(end);
    p.hmi.layout.header = p.hmi.layout.header || {};
    p.hmi.layout.header.alarms = 'fix';

    // auto-contrôle : chaque variable des objets existe, pas deux tags sur le même bit
    const all = new Set(Object.values(p.devices).flatMap(d => Object.keys(d.tags || {})));
    for (const m of JSON.stringify(v.items).matchAll(/"variableId":"([^"]+)"/g)) { if (!all.has(m[1])) { throw new Error(`${siteName} : objet lié au tag inconnu ${m[1]}`); } }
    const seen = {};
    for (const t of Object.values(dev.tags)) {
        const key = t.address + ' ' + (t.scale && t.scale.readExpression);
        if (seen[key]) { throw new Error(`${siteName} : ${t.name} et ${seen[key]} lisent la même adresse`); }
        seen[key] = t.name;
    }
    return { tags: S.tags.length, calc: (S.calc || []).length, alarms: alarms.length, bound: Object.keys(S.bind).length, frames: n };
}

module.exports = { SITES, modbusTag, calcCode };

if (require.main === module) {
    const dry = process.argv.includes('--dry');
    const names = process.argv.slice(2).filter(a => SITES[a]);
    (async () => {
        for (const site of names.length ? names : Object.keys(SITES)) {
            const url = `http://localhost:1881/site/${site}/api/project`;
            const p = await (await fetch(url)).json();
            const before = JSON.stringify(p);
            const r = patch(p, site);
            if (dry) { console.log(site, '(essai)', JSON.stringify(r)); continue; }
            fs.mkdirSync(BACKUP, { recursive: true });
            const backup = path.join(BACKUP, `${site}-avant-tags.json`);
            if (!fs.existsSync(backup)) { fs.writeFileSync(backup, before); }
            const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(p) });
            console.log(site, JSON.stringify(r), 'POST', res.status);
        }
    })().catch(e => { console.error('ERREUR', e.message); process.exit(1); });
}
