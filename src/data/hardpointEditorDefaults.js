import { ATLAS_EDITOR_DEFAULTS } from './atlasHardpointDefaults.js';
import { PIRATE_SUPERCAPITAL_EDITOR_DEFAULTS } from './pirateSupercapitalDefaults.js';
import { withShipNavLights } from './shipNavLights.js';
import { workHullRows } from './workHulls.js';

export const PLAYER_EDITOR_DEFAULTS = ATLAS_EDITOR_DEFAULTS;

// Dysza SIDE kadłuba cywilnego (wpisy `sideOnly` niżej): deg 0 — wydech na prawą burtę (+y obrazka), 180 — na lewą.
const civilSide = (id, x, y, mount) => ({
  id, x, y, deg: y < 0 ? 180 : 0, offsetX: 0, offsetY: 0, mount, gimbalMinDeg: -90, gimbalMaxDeg: 90
});
// Dysza MAIN kadłuba ruchu (oś z TRAFFIC_HULLS[].main): deg 90 — wydech ku rufie, jak dysze MAIN floty.
const trafficMain = (id, x, y) => ({ id, x, y, deg: 90, offsetX: 0, offsetY: 0 });
// Kadłub cywilny ruchu v2: dysze MAIN tylko do obrazu i SIDE (runtime NPC — applySideOnlyLayout), bez gniazd.
const trafficCivilHull = (label, main, side) => ({ label, frontAxis: '+X', sideOnly: true, engines: { main, side } });
// Frachtowiec dalekiego zasięgu.
const LONG_HAUL_MAIN = [trafficMain('main_1', -786, -148), trafficMain('main_2', -805, -18), trafficMain('main_3', -786, 114)];
const LONG_HAUL_SIDE = [
  civilSide('side_front_left', 300, -196, 'upper_left'),
  civilSide('side_front_right', 300, 165, 'upper_right'),
  civilSide('side_rear_left', -662, -206, 'lower_left'),
  civilSide('side_rear_right', -662, 173, 'lower_right')
];
// Promy z ludźmi (workforce W7): do PNG z generatora sprite frachtowca bazowego (D14), więc dysze MAIN i SIDE jak u
// bazowego. Świeże obiekty (runtime nie dzieli wpisów). AGENT: po PNG z generatora ustawić dysze na nowym sprite'cie.
const crewCopyOf = (label, main, side) => trafficCivilHull(label, main.map((m) => ({ ...m })), side.map((d) => ({ ...d })));
const SHUTTLE_MAIN = [trafficMain('main_1', -448, -114), trafficMain('main_2', -448, 104)];
const SHUTTLE_SIDE = [
  civilSide('side_front_left', 160, -131, 'upper_left'),
  civilSide('side_front_right', 160, 120, 'upper_right'),
  civilSide('side_rear_left', -295, -188, 'lower_left'),
  civilSide('side_rear_right', -295, 176, 'lower_right')
];
const CONTAINER_MAIN = [trafficMain('main_1', -785, -156), trafficMain('main_2', -814, -12), trafficMain('main_3', -785, 132)];
const CONTAINER_SIDE = [
  civilSide('side_front_left', 375, -221, 'upper_left'),
  civilSide('side_front_right', 375, 194, 'upper_right'),
  civilSide('side_rear_left', -612, -231, 'lower_left'),
  civilSide('side_rear_right', -612, 205, 'lower_right')
];

export const SHIP_EDITOR_DEFAULTS = {
  version: 1,
  source: 'hardpoint-editor-defaults',
  ships: {
    atlas: PLAYER_EDITOR_DEFAULTS,
    pirate_supercapital: PIRATE_SUPERCAPITAL_EDITOR_DEFAULTS,
    // The freight locomotive intentionally has no weapon mounts or reactor
    // markers yet. Keeping an explicit empty profile is important: without it
    // the player layout resolver falls back to Atlas (including any markers
    // saved by the user) and the integrity probes interpret those foreign
    // coordinates as destroyed parts immediately after entering the hull.
    megafreighter: {
      label: 'Megafreighter',
      frontAxis: '+X',
      hardpoints: [],
      cores: [],
      engines: { main: [], side: [] },
      lights: { position: [], road: [] }
    },
    // Frachtowce cywilne i lokomotywa megafrachtowca NPC (2026-10-07): dysze SIDE — modele 3D dysz w szarej
    // palecie cywilnej (sideThrusterPaletteFor) i strugi SIDE. `sideOnly`: runtime NPC (npcHardpointRuntime.js)
    // bierze z wpisu tylko dysze — SIDE i (od E13, 2026-10-22) MAIN jako sam obraz (`visual.mainVisualOnly`:
    // npcHasPhysicalThrusters nie przełącza frachtowcom ścieżki lotu) — i światła nawigacyjne, bez gniazd i rdzeni. Po 4 w narożnikach kadłuba: oś dyszy na płaskim odcinku krawędzi alfy
    // sprite'a, ~0,5 promienia wylotu (SIDE_NOZZLE_RADIUS × skala klasy kadłuba) w głąb, sponson poza lukami
    // ładowni (cargoBays.js) i strefą mostka lokomotywy; px PNG od środka płótna, y w dół = prawa burta.
    // Lokomotywa ma własny klucz: wpis `megafreighter` czyta układ gracza (applyPlayerEditorEngineLayoutFromStorage
    // podmieniłby graczowi dysze MAIN i SIDE składu). Pilnuje tests/freighterSideThrusters.test.mjs.
    inter_station_shuttle: {
      label: 'Wahadłowiec międzystacyjny',
      frontAxis: '+X',
      sideOnly: true,
      engines: { main: SHUTTLE_MAIN, side: SHUTTLE_SIDE }
    },
    container_ship: {
      label: 'Kontenerowiec',
      frontAxis: '+X',
      sideOnly: true,
      engines: { main: CONTAINER_MAIN, side: CONTAINER_SIDE }
    },
    long_haul_freighter: {
      label: 'Frachtowiec dalekiego zasięgu',
      frontAxis: '+X',
      sideOnly: true,
      engines: { main: LONG_HAUL_MAIN, side: LONG_HAUL_SIDE }
    },
    // Ciężki frachtowiec — własny sprite Z11 (E13): 4 dysze MAIN, SIDE poza lukami ładowni 3 × 8.
    heavy_freighter: {
      label: 'Ciężki frachtowiec',
      frontAxis: '+X',
      sideOnly: true,
      engines: {
        main: [trafficMain('main_1', -815, -181), trafficMain('main_2', -815, -71), trafficMain('main_3', -815, 40), trafficMain('main_4', -815, 148)],
        side: [
          civilSide('side_front_left', 300, -232, 'upper_left'),
          civilSide('side_front_right', 300, 195, 'upper_right'),
          civilSide('side_rear_left', -670, -256, 'lower_left'),
          civilSide('side_rear_right', -672, 216, 'lower_right')
        ]
      }
    },
    // Holownik serwisowy (src/game/serviceTug.js; sprite zastępczy = przebarwiony heavy_freighter_empty.png, px płótna
    // 1774 × 887 od środka): 4 bębny dysz MAIN na rufie (ciąg i plazma skoku z ładunkiem), 4 dysze SIDE poza pokładem
    // (trzymanie pozycji, wsuwanie się pod statek), pomarańczowe koguty i światła obrysu — jednostka serwisowa.
    // Bez broni i mostka (cywilny).
    service_tug: {
      label: 'Holownik serwisowy',
      frontAxis: '+X',
      hardpoints: [],
      cores: [],
      engines: {
        main: [
          { id: 'tug_main_1', x: -822, y: -181, deg: 90, offsetX: 0, offsetY: 0 },
          { id: 'tug_main_2', x: -822, y: -71, deg: 90, offsetX: 0, offsetY: 0 },
          { id: 'tug_main_3', x: -822, y: 40, deg: 90, offsetX: 0, offsetY: 0 },
          { id: 'tug_main_4', x: -822, y: 148, deg: 90, offsetX: 0, offsetY: 0 }
        ],
        side: [
          civilSide('side_front_left', 360, -232, 'upper_left'),
          civilSide('side_front_right', 360, 194, 'upper_right'),
          civilSide('side_rear_left', -560, -282, 'lower_left'),
          civilSide('side_rear_right', -560, 250, 'lower_right')
        ]
      },
      lights: {
        position: [],
        road: [],
        flood: []
      }
    },
    megafreighter_front: {
      label: 'Megafrachtowiec — lokomotywa',
      frontAxis: '+X',
      sideOnly: true,
      engines: {
        main: [],
        side: [
          civilSide('side_front_left', 412, -209, 'upper_left'),
          civilSide('side_front_right', 412, 200, 'upper_right'),
          civilSide('side_rear_left', -600, -334, 'lower_left'),
          civilSide('side_rear_right', -600, 319, 'lower_right')
        ]
      }
    },
    // Kadłuby ruchu v2 (E13, 2026-10-22): dane pełnego kadłuba gry dla statków bańki awansowanych do NPC
    // (src/game/trafficPromotion.js). Cywile — wpis `sideOnly` jak frachtowce wyżej: dysze SIDE (modele i strugi) i dysze
    // MAIN tylko do obrazu (`trafficCivilHull`, runtime: visual.mainVisualOnly — lot bez zmian); mostek, rdzeń i zbiornik
    // są w tabelach BRIDGE_LAYOUT_PROPOSALS, REACTOR_CORE_MARKERS i FUEL_TANK_MARKERS. Okręty (przemytnik, rajder,
    // łowca nagród, kuter policji) — pełny wpis: gniazda (broń dostają po awansie — equipNpcWeapons), dysze MAIN i SIDE.
    // Dysze MAIN = TRAFFIC_HULLS[].main (te same osie co proxy bańki), SIDE dobrane regułami
    // tests/freighterSideThrusters.test.mjs (oś ~0,5 R od krawędzi alfy, wydech w pustkę, sponson na kadłubie).
    // Zrzuty znaczników: .tmp/e13/znaczniki_<kadłub>.png (narzędzie w opisie commita E13).
    heavy_harvester: trafficCivilHull('Ciężki kombajn górniczy', [trafficMain('main_1', -797, -193), trafficMain('main_2', -838, -96), trafficMain('main_3', -827, -24), trafficMain('main_4', -837, 50), trafficMain('main_5', -797, 145)], [
      civilSide('side_front_left', 200, -250, 'upper_left'),
      civilSide('side_front_right', 200, 202, 'upper_right'),
      civilSide('side_rear_left', -560, -296, 'lower_left'),
      civilSide('side_rear_right', -560, 248, 'lower_right')
    ]),
    belter: trafficCivilHull('Belter', [trafficMain('main_1', -594, -161), trafficMain('main_2', -591, -22), trafficMain('main_3', -594, 116)], [
      civilSide('side_front_left', 78, -195, 'upper_left'),
      civilSide('side_front_right', 78, 151, 'upper_right'),
      civilSide('side_rear_left', -560, -193, 'lower_left'),
      civilSide('side_rear_right', -560, 148, 'lower_right')
    ]),
    surveyor: trafficCivilHull('Zwiadowca złóż', [trafficMain('main_1', -740, -43), trafficMain('main_2', -740, 29)], [
      civilSide('side_front_left', 24, -176, 'upper_left'),
      civilSide('side_front_right', 22, 158, 'upper_right'),
      civilSide('side_rear_left', -450, -253, 'lower_left'),
      civilSide('side_rear_right', -450, 236, 'lower_right')
    ]),
    refinery_tender: trafficCivilHull('Mobilna rafineria', [trafficMain('main_1', -757, -186), trafficMain('main_2', -758, -18), trafficMain('main_3', -757, 150)], [
      civilSide('side_front_left', 50, -267, 'upper_left'),
      civilSide('side_front_right', 48, 232, 'upper_right'),
      civilSide('side_rear_left', -600, -305, 'lower_left'),
      civilSide('side_rear_right', -600, 269, 'lower_right')
    ]),
    tanker: trafficCivilHull('Tankowiec', [trafficMain('main_1', -784, -153), trafficMain('main_2', -806, -17), trafficMain('main_3', -784, 121)], [
      civilSide('side_front_left', 310, -212, 'upper_left'),
      civilSide('side_front_right', 308, 179, 'upper_right'),
      civilSide('side_rear_left', -560, -240, 'lower_left'),
      civilSide('side_rear_right', -560, 205, 'lower_right')
    ]),
    salvage_hauler: trafficCivilHull('Złomiarz', [trafficMain('main_1', -789, -149), trafficMain('main_2', -808, -16), trafficMain('main_3', -789, 118)], [
      civilSide('side_front_left', 350, -179, 'upper_left'),
      civilSide('side_front_right', 350, 151, 'upper_right'),
      civilSide('side_rear_left', -628, -217, 'lower_left'),
      civilSide('side_rear_right', -628, 186, 'lower_right')
    ]),
    // Statki robocze złomowania z kreatora (src/data/workHulls.js): dysze MAIN i SIDE z mocowań projektu.
    ...workHullRows((v) => trafficCivilHull(v.label, v.main.map(([x, y], i) => trafficMain(`main_${i + 1}`, x, y)),
      v.side.map(([x, y], i) => civilSide(`side_${x >= 0 ? 'front' : 'rear'}_${y < 0 ? 'left' : 'right'}${i >= 4 ? `_${i}` : ''}`, x, y, `${x >= 0 ? 'upper' : 'lower'}_${y < 0 ? 'left' : 'right'}`)))),
    construction_tug: trafficCivilHull('Holownik budowlany', [trafficMain('main_1', -727, -132), trafficMain('main_2', -728, -18), trafficMain('main_3', -727, 97)], [
      civilSide('side_front_left', 308, -160, 'upper_left'),
      civilSide('side_front_right', 308, 125, 'upper_right'),
      civilSide('side_rear_left', -638, -173, 'lower_left'),
      civilSide('side_rear_right', -638, 138, 'lower_right')
    ]),
    smuggler: {
      label: 'Przemytnik',
      frontAxis: '+X',
      hardpoints: [
        { id: 'smu_main_1', type: 'main', x: 500, y: -15 },
        { id: 'smu_main_2', type: 'main', x: 90, y: -15 },
        { id: 'smu_aux_3', type: 'aux', x: -250, y: -160 },
        { id: 'smu_aux_4', type: 'aux', x: -250, y: 135 }
      ],
      cores: [],
      engines: {
        main: [trafficMain('main_1', -732, -111), trafficMain('main_2', -730, -11), trafficMain('main_3', -732, 89)],
        side: [civilSide('side_front_left', 238, -167, 'upper_left'), civilSide('side_front_right', 238, 143, 'upper_right'), civilSide('side_rear_left', -500, -212, 'lower_left'), civilSide('side_rear_right', -500, 189, 'lower_right')]
      }
    },
    pirate_raider: {
      label: 'Rajder piratów',
      frontAxis: '+X',
      hardpoints: [
        { id: 'pir_main_1', type: 'main', x: 160, y: -185 },
        { id: 'pir_main_2', type: 'main', x: 160, y: 178 },
        { id: 'pir_main_3', type: 'main', x: -140, y: -205 },
        { id: 'pir_main_4', type: 'main', x: -140, y: 192 },
        { id: 'pir_aux_5', type: 'aux', x: 30, y: -118 },
        { id: 'pir_aux_6', type: 'aux', x: 30, y: 98 },
        { id: 'pir_missile_7', type: 'missile', x: -110, y: -20 },
        { id: 'pir_missile_8', type: 'missile', x: -250, y: -20 }
      ],
      cores: [],
      engines: {
        main: [trafficMain('main_1', -784, -122), trafficMain('main_2', -778, -2), trafficMain('main_3', -784, 118)],
        side: [civilSide('side_front_left', 70, -166, 'upper_left'), civilSide('side_front_right', 70, 163, 'upper_right'), civilSide('side_rear_left', -550, -229, 'lower_left'), civilSide('side_rear_right', -550, 225, 'lower_right')]
      }
    },
    distress_beacon_ship: trafficCivilHull('Statek z boją alarmową', [trafficMain('main_1', -560, -72), trafficMain('main_2', -560, 98)], [
      civilSide('side_front_left', 126, -163, 'upper_left'),
      civilSide('side_front_right', 150, 186, 'upper_right'),
      civilSide('side_rear_left', -390, -166, 'lower_left'),
      civilSide('side_rear_right', -388, 193, 'lower_right')
    ]),
    repair_drone: trafficCivilHull('Dron naprawczy', [trafficMain('main_1', -320, -116), trafficMain('main_2', -320, 34)], [
      civilSide('side_rear_left', -70, -215, 'lower_left'),
      civilSide('side_rear_right', -70, 143, 'lower_right')
    ]),
    bounty_hunter: {
      label: 'Łowca nagród',
      frontAxis: '+X',
      hardpoints: [
        { id: 'bou_main_1', type: 'main', x: 290, y: -5 },
        { id: 'bou_main_2', type: 'main', x: -410, y: -155 },
        { id: 'bou_main_3', type: 'main', x: -410, y: 115 }
      ],
      cores: [],
      engines: {
        main: [trafficMain('main_1', -812, -124), trafficMain('main_2', -812, 115)],
        side: [civilSide('side_front_left', 118, -150, 'upper_left'), civilSide('side_front_right', 118, 142, 'upper_right'), civilSide('side_rear_left', -560, -213, 'lower_left'), civilSide('side_rear_right', -560, 202, 'lower_right')]
      }
    },
    police_cutter: {
      label: 'Kuter policji',
      frontAxis: '+X',
      hardpoints: [
        { id: 'pol_main_1', type: 'main', x: 390, y: -5 },
        { id: 'pol_main_2', type: 'main', x: -390, y: -5 }
      ],
      cores: [],
      engines: {
        main: [trafficMain('main_1', -754, -172), trafficMain('main_2', -754, 173)],
        side: [civilSide('side_front_left', 372, -173, 'upper_left'), civilSide('side_front_right', 374, 172, 'upper_right'), civilSide('side_rear_left', -500, -303, 'lower_left'), civilSide('side_rear_right', -500, 302, 'lower_right')]
      }
    },
    rescue_ship: trafficCivilHull('Statek ratunkowy', [trafficMain('main_1', -770, -172), trafficMain('main_2', -770, 168)], [
      civilSide('side_front_left', 240, -262, 'upper_left'),
      civilSide('side_front_right', 240, 258, 'upper_right'),
      civilSide('side_rear_left', -560, -277, 'lower_left'),
      civilSide('side_rear_right', -560, 273, 'lower_right')
    ]),
    // Promy z ludźmi (workforce W7) — dysze kadłuba bazowego (ten sam sprite do PNG z generatora).
    crew_shuttle: crewCopyOf('Prom rotacyjny', SHUTTLE_MAIN, SHUTTLE_SIDE),
    crew_liner: crewCopyOf('Liniowiec kontraktowy', CONTAINER_MAIN, CONTAINER_SIDE),
    colony_liner: crewCopyOf('Liniowiec dalekiego zasięgu', LONG_HAUL_MAIN, LONG_HAUL_SIDE),
    "capital_carrier": {
    "label": "Legacy Capital Carrier",
    "frontAxis": "+X",
    "hardpoints": [
        {
            "id": "m_x1w5hv4",
            "type": "main",
            "x": 566.31,
            "y": -99.41
        },
        {
            "id": "m_4ekq98x",
            "type": "main",
            "x": 567.82,
            "y": 105.43
        },
        {
            "id": "m_nhdb4m1",
            "type": "main",
            "x": 271.11,
            "y": 367.5
        },
        {
            "id": "m_cj2pkc0",
            "type": "main",
            "x": 173.21,
            "y": 364.49
        },
        {
            "id": "m_4a2xrek",
            "type": "main",
            "x": 268.1,
            "y": -381.06
        },
        {
            "id": "m_nwfgalt",
            "type": "main",
            "x": 192.79,
            "y": -381.06
        },
        {
            "id": "m_uth8wcm",
            "type": "main",
            "x": 605.47,
            "y": -1.51
        },
        {
            "id": "m_eexf7qk",
            "type": "main",
            "x": -323.82,
            "y": -268.1
        },
        {
            "id": "m_zfoin64",
            "type": "main",
            "x": -200.32,
            "y": -265.08
        },
        {
            "id": "m_s44qaek",
            "type": "main",
            "x": -331.35,
            "y": 266.59
        },
        {
            "id": "m_j5vcdqp",
            "type": "main",
            "x": -192.79,
            "y": 265.08
        },
        {
            "id": "m_5hyfuoo",
            "type": "missile",
            "x": 9.04,
            "y": -146.1
        },
        {
            "id": "m_5by6204",
            "type": "missile",
            "x": 9.04,
            "y": 141.58
        },
        {
            "id": "m_bztvim7",
            "type": "aux",
            "x": -378.04,
            "y": -225.92
        },
        {
            "id": "m_zipvtab",
            "type": "aux",
            "x": -385.58,
            "y": 195.8
        },
        {
            "id": "m_7l06cq8",
            "type": "aux",
            "x": -260.56,
            "y": 268.1
        },
        {
            "id": "m_k8fkvy1",
            "type": "aux",
            "x": -257.55,
            "y": -274.12
        },
        {
            "id": "m_hppm7uc",
            "type": "aux",
            "x": -137.06,
            "y": -231.95
        },
        {
            "id": "m_xxxu5i8",
            "type": "aux",
            "x": -149.11,
            "y": 234.96
        },
        {
            "id": "m_5nrltje",
            "type": "aux",
            "x": 219.9,
            "y": 364.49
        },
        {
            "id": "m_kg0zehh",
            "type": "aux",
            "x": 322.32,
            "y": 325.33
        },
        {
            "id": "m_bjq4x7q",
            "type": "aux",
            "x": 93.38,
            "y": 308.76
        },
        {
            "id": "m_8pzyo0w",
            "type": "aux",
            "x": 597.94,
            "y": 51.21
        },
        {
            "id": "m_nbo2rni",
            "type": "aux",
            "x": 599.45,
            "y": -51.21
        },
        {
            "id": "m_teyv12z",
            "type": "aux",
            "x": 474.44,
            "y": -115.97
        },
        {
            "id": "m_ow7v5rh",
            "type": "aux",
            "x": 489.5,
            "y": 128.02
        },
        {
            "id": "m_y2gc3cc",
            "type": "aux",
            "x": 312.97,
            "y": -352.39
        },
        {
            "id": "m_a89xras",
            "type": "aux",
            "x": 228.16,
            "y": -361.94
        },
        {
            "id": "m_19kyqfu",
            "type": "aux",
            "x": 133.79,
            "y": -360.75
        },
        {
            "id": "m_mcc2lsw",
            "type": "aux",
            "x": 133.79,
            "y": -361.94
        },
        {
            "id": "m_xw6kds6",
            "type": "hangar",
            "x": -245.06,
            "y": 166.79
        },
        {
            "id": "m_pdsyelk",
            "type": "hangar",
            "x": 205.28,
            "y": 238.64
        },
        {
            "id": "m_fcyh54v",
            "type": "hangar",
            "x": 206.57,
            "y": -233.51
        },
        {
            "id": "m_oq42o1d",
            "type": "hangar",
            "x": -243.77,
            "y": -166.79
        }
    ],
    "cores": [],
    "engines": {
        "main": [],
        "side": []
    }
},
        "terran_carrier": {
            "label": "Citadella",
            "frontAxis": "+X",
            "hardpoints": [
                {
                    "id": "m_0tgieb3",
                    "type": "aux",
                    "x": 696,
                    "y": -96
                },
                {
                    "id": "m_1oz93al",
                    "type": "aux",
                    "x": 624,
                    "y": -144
                },
                {
                    "id": "m_1he6u3x",
                    "type": "aux",
                    "x": 624,
                    "y": -72
                },
                {
                    "id": "m_bgegva3",
                    "type": "aux",
                    "x": 696,
                    "y": 48
                },
                {
                    "id": "m_j2rhi3d",
                    "type": "aux",
                    "x": 648,
                    "y": 120
                },
                {
                    "id": "m_1bm4ez5",
                    "type": "aux",
                    "x": 624,
                    "y": 48
                },
                {
                    "id": "m_qdl8qq0",
                    "type": "aux",
                    "x": 456,
                    "y": 168
                },
                {
                    "id": "m_d971p6e",
                    "type": "aux",
                    "x": 456,
                    "y": -192
                },
                {
                    "id": "m_rf6o3z2",
                    "type": "aux",
                    "x": 368.56,
                    "y": -12.32
                },
                {
                    "id": "m_8hciqz9",
                    "type": "aux",
                    "x": -576.96,
                    "y": -238.18
                },
                {
                    "id": "m_6udwo78",
                    "type": "aux",
                    "x": -573.88,
                    "y": 199.16
                },
                {
                    "id": "m_u8s12jj",
                    "type": "aux",
                    "x": -632.4,
                    "y": -53.38
                },
                {
                    "id": "m_363wy6y",
                    "type": "aux",
                    "x": -635.48,
                    "y": 21.56
                },
                {
                    "id": "m_io4pewz",
                    "type": "aux",
                    "x": -634.45,
                    "y": 21.56
                },
                {
                    "id": "m_5wurzhz",
                    "type": "aux",
                    "x": -317.23,
                    "y": -280.27
                },
                {
                    "id": "m_sd85zbw",
                    "type": "aux",
                    "x": -316.2,
                    "y": -280.27
                },
                {
                    "id": "m_tbxmcd1",
                    "type": "aux",
                    "x": -309.01,
                    "y": 249.47
                },
                {
                    "id": "m_7lpt07z",
                    "type": "special",
                    "x": -207.38,
                    "y": -13.35
                },
                {
                    "id": "m_q6iv3qy",
                    "type": "special",
                    "x": 195.06,
                    "y": -13.35
                },
                {
                    "id": "m_gsoz5jl",
                    "type": "main",
                    "x": 562.59,
                    "y": 117.04
                },
                {
                    "id": "m_5z8xpsf",
                    "type": "main",
                    "x": 353.16,
                    "y": 221.75
                },
                {
                    "id": "m_mx5zkgn",
                    "type": "main",
                    "x": 0,
                    "y": -267.95
                },
                {
                    "id": "m_iupuljz",
                    "type": "main",
                    "x": 1.03,
                    "y": -267.95
                },
                {
                    "id": "m_5e37tzh",
                    "type": "main",
                    "x": -9.24,
                    "y": 251.52
                },
                {
                    "id": "m_v9px5nk",
                    "type": "main",
                    "x": 571.83,
                    "y": -135.51
                },
                {
                    "id": "m_vdxmiki",
                    "type": "main",
                    "x": 365.48,
                    "y": -243.31
                },
                {
                    "id": "m_xfeq7m9",
                    "type": "main",
                    "x": -476.35,
                    "y": -120.11
                },
                {
                    "id": "m_185axo3",
                    "type": "main",
                    "x": -481.49,
                    "y": 74.94
                },
                {
                    "id": "m_j2mzo8k",
                    "type": "main",
                    "x": -480.46,
                    "y": 74.94
                },
                {
                    "id": "m_4qb7znj",
                    "type": "hangar",
                    "x": -177.61,
                    "y": -149.89
                },
                {
                    "id": "m_3cnc6r5",
                    "type": "hangar",
                    "x": -58.52,
                    "y": -149.89
                },
                {
                    "id": "m_le7vtir",
                    "type": "hangar",
                    "x": 56.46,
                    "y": -150.91
                },
                {
                    "id": "m_iovk5z7",
                    "type": "hangar",
                    "x": 177.61,
                    "y": -150.91
                },
                {
                    "id": "m_o0so0q1",
                    "type": "hangar",
                    "x": 294.64,
                    "y": -150.91
                },
                {
                    "id": "m_7wc7c1x",
                    "type": "hangar",
                    "x": 293.61,
                    "y": 124.22
                },
                {
                    "id": "m_5gzktay",
                    "type": "hangar",
                    "x": 294.64,
                    "y": 124.22
                },
                {
                    "id": "m_0rtzuhr",
                    "type": "hangar",
                    "x": 177.61,
                    "y": 127.3
                },
                {
                    "id": "m_edn7mm9",
                    "type": "hangar",
                    "x": 56.46,
                    "y": 124.22
                },
                {
                    "id": "m_x9og2ar",
                    "type": "hangar",
                    "x": -62.62,
                    "y": 126.27
                },
                {
                    "id": "m_fuqtgoa",
                    "type": "hangar",
                    "x": -185.82,
                    "y": 127.3
                }
            ],
            "cores": [],
            "engines": {
                "main": [
                    {
                        "id": "m_dqyb8h8",
                        "x": -805.9,
                        "y": -14.37,
                        "deg": 90,
                        "offsetX": 0,
                        "offsetY": 0,
                        "mount": "rear_left",
                        "gimbalMinDeg": -45,
                        "gimbalMaxDeg": 45,
                        "vfxLengthMin": 10,
                        "vfxLengthMax": 179
                    },
                    {
                        "id": "m_an2y3he",
                        "x": -783.31,
                        "y": -137.57,
                        "deg": 90,
                        "offsetX": 0,
                        "offsetY": 0,
                        "mount": "rear_left",
                        "gimbalMinDeg": -45,
                        "gimbalMaxDeg": 45,
                        "vfxLengthMin": 10,
                        "vfxLengthMax": 179
                    },
                    {
                        "id": "m_zkiwere",
                        "x": -763.81,
                        "y": -221.75,
                        "deg": 90,
                        "offsetX": 0,
                        "offsetY": 0,
                        "mount": "rear_left",
                        "gimbalMinDeg": -45,
                        "gimbalMaxDeg": 45,
                        "vfxLengthMin": 10,
                        "vfxLengthMax": 179
                    },
                    {
                        "id": "m_kblay2p",
                        "x": -764.83,
                        "y": -221.75,
                        "deg": 90,
                        "offsetX": 0,
                        "offsetY": 0,
                        "mount": "rear_left",
                        "gimbalMinDeg": -45,
                        "gimbalMaxDeg": 45,
                        "vfxLengthMin": 10,
                        "vfxLengthMax": 179
                    },
                    {
                        "id": "m_ou2nnd8",
                        "x": -783.31,
                        "y": 111.9,
                        "deg": 90,
                        "offsetX": 0,
                        "offsetY": 0,
                        "mount": "rear_right",
                        "gimbalMinDeg": -45,
                        "gimbalMaxDeg": 45,
                        "vfxLengthMin": 10,
                        "vfxLengthMax": 179
                    },
                    {
                        "id": "m_2yqjefg",
                        "x": -761.75,
                        "y": 197.11,
                        "deg": 90,
                        "offsetX": 0,
                        "offsetY": 0,
                        "mount": "rear_right",
                        "gimbalMinDeg": -45,
                        "gimbalMaxDeg": 45,
                        "vfxLengthMin": 10,
                        "vfxLengthMax": 179
                    }
                ],
                "side": [
                    {
                        "id": "m_k4mvnfi",
                        "x": -254.6,
                        "y": 272.06,
                        "deg": 0,
                        "offsetX": 0,
                        "offsetY": 0,
                        "mount": "lower_right",
                        "gimbalMinDeg": -90,
                        "gimbalMaxDeg": 90,
                        "vfxWidthMin": 25,
                        "vfxWidthMax": 227,
                        "vfxLengthMin": 49,
                        "vfxLengthMax": 354
                    },
                    {
                        "id": "m_23ae6r0",
                        "x": 302.85,
                        "y": 267.95,
                        "deg": 0,
                        "offsetX": 0,
                        "offsetY": 0,
                        "mount": "upper_right",
                        "gimbalMinDeg": -90,
                        "gimbalMaxDeg": 90,
                        "vfxWidthMin": 25,
                        "vfxWidthMax": 227,
                        "vfxLengthMin": 49,
                        "vfxLengthMax": 354
                    },
                    {
                        "id": "m_62yn4kw",
                        "x": -260.76,
                        "y": -292.59,
                        "deg": 180,
                        "offsetX": 0,
                        "offsetY": 0,
                        "mount": "lower_left",
                        "gimbalMinDeg": -90,
                        "gimbalMaxDeg": 90,
                        "vfxWidthMin": 25,
                        "vfxWidthMax": 227,
                        "vfxLengthMin": 49,
                        "vfxLengthMax": 354
                    },
                    {
                        "id": "m_dmlbakg",
                        "x": 310.04,
                        "y": -280.27,
                        "deg": 180,
                        "offsetX": 0,
                        "offsetY": 0,
                        "mount": "upper_left",
                        "gimbalMinDeg": -90,
                        "gimbalMaxDeg": 90,
                        "vfxWidthMin": 25,
                        "vfxWidthMax": 227,
                        "vfxLengthMin": 49,
                        "vfxLengthMax": 354
                    }
                ]
            },
            "lights": {
                "position": [],
                "road": []
            }
        },
    // Flagowiec TN (2026-12-02, model z Blendera flagowiec-tn): gniazda z raportu eksportu (.tmp/blender/flagowiec-tn/eksport/raport.json)
    // przeliczone na px sprite'a z rzutu (2 px/j., y w dół): 16 main, 10 aux, 8 missile, 2 special — wielkie działa w osi (Yamato),
    // 2 hangar — wlot myśliwców; 7 dysz MAIN z raportu, 6 dysz SIDE na burtach.
    "terran_flagship": {"label":"Flagowiec","frontAxis":"+X","hardpoints":[{"id":"fl_main_01","type":"main","x":256,"y":-380},{"id":"fl_main_02","type":"main","x":256,"y":380},{"id":"fl_main_03","type":"main","x":116,"y":-380},{"id":"fl_main_04","type":"main","x":116,"y":380},{"id":"fl_main_05","type":"main","x":-24,"y":-380},{"id":"fl_main_06","type":"main","x":-24,"y":380},{"id":"fl_main_07","type":"main","x":-164,"y":-380},{"id":"fl_main_08","type":"main","x":-164,"y":380},{"id":"fl_main_09","type":"main","x":-304,"y":-380},{"id":"fl_main_10","type":"main","x":-304,"y":380},{"id":"fl_main_11","type":"main","x":-444,"y":-380},{"id":"fl_main_12","type":"main","x":-444,"y":380},{"id":"fl_main_13","type":"main","x":-584,"y":-380},{"id":"fl_main_14","type":"main","x":-584,"y":380},{"id":"fl_main_15","type":"main","x":396,"y":-192},{"id":"fl_main_16","type":"main","x":396,"y":192},{"id":"fl_aux_01","type":"aux","x":-1296,"y":-184},{"id":"fl_aux_02","type":"aux","x":-1296,"y":184},{"id":"fl_aux_03","type":"aux","x":1280,"y":-200},{"id":"fl_aux_04","type":"aux","x":1280,"y":200},{"id":"fl_aux_05","type":"aux","x":860,"y":-200},{"id":"fl_aux_06","type":"aux","x":860,"y":200},{"id":"fl_aux_07","type":"aux","x":-1120,"y":-398},{"id":"fl_aux_08","type":"aux","x":-1120,"y":398},{"id":"fl_aux_09","type":"aux","x":-980,"y":-172},{"id":"fl_aux_10","type":"aux","x":-980,"y":172},{"id":"fl_missile_01","type":"missile","x":600,"y":-200},{"id":"fl_missile_02","type":"missile","x":600,"y":200},{"id":"fl_missile_03","type":"missile","x":1040,"y":-200},{"id":"fl_missile_04","type":"missile","x":1040,"y":200},{"id":"fl_missile_05","type":"missile","x":-600,"y":-184},{"id":"fl_missile_06","type":"missile","x":-600,"y":184},{"id":"fl_missile_07","type":"missile","x":-1160,"y":-212},{"id":"fl_missile_08","type":"missile","x":-1160,"y":212},{"id":"fl_special_01","type":"special","x":-48,"y":0},{"id":"fl_special_02","type":"special","x":-384,"y":0},{"id":"fl_hangar_01","type":"hangar","x":276,"y":-40},{"id":"fl_hangar_02","type":"hangar","x":276,"y":40}],"cores":[],"engines":{"main":[{"id":"fl_main_6","x":-1560,"y":-252,"deg":90,"offsetX":0,"offsetY":0,"mount":"rear_left","gimbalMinDeg":-45,"gimbalMaxDeg":45,"vfxLengthMin":10,"vfxLengthMax":179},{"id":"fl_main_2","x":-1560,"y":-168,"deg":90,"offsetX":0,"offsetY":0,"mount":"rear_left","gimbalMinDeg":-45,"gimbalMaxDeg":45,"vfxLengthMin":10,"vfxLengthMax":179},{"id":"fl_main_4","x":-1560,"y":-84,"deg":90,"offsetX":0,"offsetY":0,"mount":"rear_left","gimbalMinDeg":-45,"gimbalMaxDeg":45,"vfxLengthMin":10,"vfxLengthMax":179},{"id":"fl_main_1","x":-1560,"y":0,"deg":90,"offsetX":0,"offsetY":0,"mount":"rear_center","gimbalMinDeg":-45,"gimbalMaxDeg":45,"vfxLengthMin":10,"vfxLengthMax":179},{"id":"fl_main_5","x":-1560,"y":84,"deg":90,"offsetX":0,"offsetY":0,"mount":"rear_right","gimbalMinDeg":-45,"gimbalMaxDeg":45,"vfxLengthMin":10,"vfxLengthMax":179},{"id":"fl_main_3","x":-1560,"y":168,"deg":90,"offsetX":0,"offsetY":0,"mount":"rear_right","gimbalMinDeg":-45,"gimbalMaxDeg":45,"vfxLengthMin":10,"vfxLengthMax":179},{"id":"fl_main_7","x":-1560,"y":252,"deg":90,"offsetX":0,"offsetY":0,"mount":"rear_right","gimbalMinDeg":-45,"gimbalMaxDeg":45,"vfxLengthMin":10,"vfxLengthMax":179}],"side":[{"id":"fl_side_upper_l","x":1400,"y":-368,"deg":180,"offsetX":0,"offsetY":0,"mount":"upper_left","gimbalMinDeg":-90,"gimbalMaxDeg":90,"vfxWidthMin":25,"vfxWidthMax":227,"vfxLengthMin":49,"vfxLengthMax":354},{"id":"fl_side_upper_r","x":1400,"y":368,"deg":0,"offsetX":0,"offsetY":0,"mount":"upper_right","gimbalMinDeg":-90,"gimbalMaxDeg":90,"vfxWidthMin":25,"vfxWidthMax":227,"vfxLengthMin":49,"vfxLengthMax":354},{"id":"fl_side_center_l","x":200,"y":-478,"deg":180,"offsetX":0,"offsetY":0,"mount":"center_left","gimbalMinDeg":-90,"gimbalMaxDeg":90,"vfxWidthMin":25,"vfxWidthMax":227,"vfxLengthMin":49,"vfxLengthMax":354},{"id":"fl_side_center_r","x":200,"y":478,"deg":0,"offsetX":0,"offsetY":0,"mount":"center_right","gimbalMinDeg":-90,"gimbalMaxDeg":90,"vfxWidthMin":25,"vfxWidthMax":227,"vfxLengthMin":49,"vfxLengthMax":354},{"id":"fl_side_lower_l","x":-1200,"y":-478,"deg":180,"offsetX":0,"offsetY":0,"mount":"lower_left","gimbalMinDeg":-90,"gimbalMaxDeg":90,"vfxWidthMin":25,"vfxWidthMax":227,"vfxLengthMin":49,"vfxLengthMax":354},{"id":"fl_side_lower_r","x":-1200,"y":478,"deg":0,"offsetX":0,"offsetY":0,"mount":"lower_right","gimbalMinDeg":-90,"gimbalMaxDeg":90,"vfxWidthMin":25,"vfxWidthMax":227,"vfxLengthMin":49,"vfxLengthMax":354}]},"lights":{"position":[],"road":[]}},
    "terran_supercapital": {"label":"Colossus","frontAxis":"+X","hardpoints":[{"id":"m_ln2vv2j","type":"special","x":-205.25,"y":267.27},{"id":"m_g1n95fu","type":"special","x":-205.25,"y":-268.4},{"id":"m_ftgw4oc","type":"special","x":3.38,"y":-287.57},{"id":"m_82p7wto","type":"special","x":-4.51,"y":-186.08},{"id":"m_ag27wp1","type":"special","x":-6.77,"y":183.82},{"id":"m_gvnaacy","type":"special","x":3.38,"y":284.19},{"id":"m_p9wgqsv","type":"special","x":250.36,"y":-2.26},{"id":"m_n5ps323","type":"special","x":121.79,"y":115.03},{"id":"m_mrh0ojy","type":"special","x":120.67,"y":-118.41},{"id":"m_yompyi1","type":"builtin","x":813.09,"y":0,"rot":90},{"id":"m_ojoupnr","type":"aux","x":694.68,"y":-83.45},{"id":"m_fqhvfks","type":"aux","x":694.68,"y":83.45},{"id":"m_wyfek1e","type":"aux","x":638.3,"y":-113.9},{"id":"m_ck5ywei","type":"aux","x":638.3,"y":113.9},{"id":"m_mu6vgfy","type":"aux","x":507.48,"y":-170.29},{"id":"m_lk6kg92","type":"aux","x":507.48,"y":170.29},{"id":"m_7uls0wm","type":"aux","x":347.34,"y":-183.82},{"id":"m_3qiadym","type":"aux","x":347.34,"y":183.82},{"id":"m_tjzfmaq","type":"aux","x":196.23,"y":-248.1},{"id":"m_y1mdxt5","type":"aux","x":196.23,"y":248.1},{"id":"m_zx54cve","type":"aux","x":49.62,"y":-262.76},{"id":"m_c49qlqn","type":"aux","x":49.62,"y":262.76},{"id":"m_89ztui5","type":"aux","x":-55.26,"y":-318.02},{"id":"m_x7msr2b","type":"aux","x":-55.26,"y":318.02},{"id":"m_kpky966","type":"aux","x":-276.29,"y":-312.38},{"id":"m_6stophf","type":"aux","x":-276.29,"y":312.38},{"id":"m_30u3yz6","type":"aux","x":-424.03,"y":-294.34},{"id":"m_ukfkm7l","type":"aux","x":-424.03,"y":294.34},{"id":"m_n4y488c","type":"aux","x":-549.2,"y":-299.98},{"id":"m_roqdjbk","type":"aux","x":-549.2,"y":299.98},{"id":"m_c8ixo7f","type":"aux","x":797.31,"y":-45.11},{"id":"m_m9vl84p","type":"aux","x":797.31,"y":45.11},{"id":"m_wws9ck4","type":"aux","x":740.92,"y":-72.17},{"id":"m_ml6kufv","type":"aux","x":740.92,"y":72.17},{"id":"m_qdnvrs3","type":"missile","x":-233.44,"y":-89.09},{"id":"m_sfe59bj","type":"missile","x":-233.44,"y":89.09},{"id":"m_lx6pcmd","type":"missile","x":249.23,"y":-76.69},{"id":"m_1zmzyfh","type":"missile","x":249.23,"y":76.69},{"id":"m_jf926ej","type":"missile","x":-500.71,"y":-111.65},{"id":"m_yeyvplk","type":"missile","x":-500.71,"y":111.65},{"id":"m_nficvwx","type":"missile","x":-400.34,"y":-193.97},{"id":"m_qgpsh10","type":"missile","x":-400.34,"y":193.97},{"id":"m_lk2j9zd","type":"main","x":403.73,"y":-178.18},{"id":"m_8o4stnh","type":"main","x":403.73,"y":178.18},{"id":"m_vew3itd","type":"main","x":583.04,"y":-113.9},{"id":"m_in2uw65","type":"main","x":583.04,"y":113.9},{"id":"m_y8z9e0l","type":"main","x":661.98,"y":-76.69},{"id":"m_8z8d45q","type":"main","x":661.98,"y":76.69},{"id":"m_9rm9kfn","type":"main","x":133.07,"y":-252.61},{"id":"m_mp1abmk","type":"main","x":133.07,"y":252.61},{"id":"m_7byxu2w","type":"main","x":422.9,"y":-95.86},{"id":"m_spnbgt0","type":"main","x":422.9,"y":95.86},{"id":"m_84v5032","type":"main","x":498.46,"y":-64.28},{"id":"m_vjmtu7x","type":"main","x":498.46,"y":64.28},{"id":"m_duzet6p","type":"main","x":603.34,"y":-45.11},{"id":"m_7637w33","type":"main","x":603.34,"y":45.11}],"cores":[],"engines":{"main":[{"id":"m_ar69g9f","x":-721.75,"y":-266.14,"deg":90,"offsetX":0,"offsetY":0,"mount":"rear_left","gimbalMinDeg":-45,"gimbalMaxDeg":45,"vfxLengthMin":10,"vfxLengthMax":179},{"id":"m_hi3xkbg","x":-793.92,"y":-196.23,"deg":90,"offsetX":0,"offsetY":0,"mount":"rear_left","gimbalMinDeg":-45,"gimbalMaxDeg":45,"vfxLengthMin":10,"vfxLengthMax":179},{"id":"m_q9mygsd","x":-804.07,"y":-103.75,"deg":90,"offsetX":0,"offsetY":0,"mount":"rear_left","gimbalMinDeg":-45,"gimbalMaxDeg":45,"vfxLengthMin":10,"vfxLengthMax":179},{"id":"m_3b76u4j","x":-809.71,"y":-1.13,"deg":90,"offsetX":0,"offsetY":0,"mount":"rear_center","gimbalMinDeg":-45,"gimbalMaxDeg":45,"vfxLengthMin":10,"vfxLengthMax":179},{"id":"m_d1jlpo2","x":-800.69,"y":102.62,"deg":90,"offsetX":0,"offsetY":0,"mount":"rear_right","gimbalMinDeg":-45,"gimbalMaxDeg":45,"vfxLengthMin":10,"vfxLengthMax":179},{"id":"m_u9h93ku","x":-792.79,"y":193.97,"deg":90,"offsetX":0,"offsetY":0,"mount":"rear_right","gimbalMinDeg":-45,"gimbalMaxDeg":45,"vfxLengthMin":10,"vfxLengthMax":179},{"id":"m_m1shkq2","x":-720.62,"y":266.14,"deg":90,"offsetX":0,"offsetY":0,"mount":"rear_right","gimbalMinDeg":-45,"gimbalMaxDeg":45,"vfxLengthMin":10,"vfxLengthMax":179}],"side":[{"id":"m_yg4wgep","x":796.18,"y":43.98,"deg":0,"offsetX":0,"offsetY":0,"mount":"upper_right","gimbalMinDeg":-90,"gimbalMaxDeg":90,"vfxWidthMin":25,"vfxWidthMax":227,"vfxLengthMin":49,"vfxLengthMax":354},{"id":"m_plvl0lp","x":483.8,"y":165.78,"deg":0,"offsetX":0,"offsetY":0,"mount":"upper_right","gimbalMinDeg":-90,"gimbalMaxDeg":90,"vfxWidthMin":25,"vfxWidthMax":227,"vfxLengthMin":49,"vfxLengthMax":354},{"id":"m_bvywyx3","x":301.1,"y":224.42,"deg":0,"offsetX":0,"offsetY":0,"mount":"upper_right","gimbalMinDeg":-90,"gimbalMaxDeg":90,"vfxWidthMin":25,"vfxWidthMax":227,"vfxLengthMin":49,"vfxLengthMax":354},{"id":"m_rcwmxaf","x":301.1,"y":223.29,"deg":0,"offsetX":0,"offsetY":0,"mount":"upper_right","gimbalMinDeg":-90,"gimbalMaxDeg":90,"vfxWidthMin":25,"vfxWidthMax":227,"vfxLengthMin":49,"vfxLengthMax":354},{"id":"m_uwqab39","x":5.64,"y":298.85,"deg":0,"offsetX":0,"offsetY":0,"mount":"center_right","gimbalMinDeg":-90,"gimbalMaxDeg":90,"vfxWidthMin":25,"vfxWidthMax":227,"vfxLengthMin":49,"vfxLengthMax":354},{"id":"m_0evsfok","x":-321.4,"y":306.74,"deg":0,"offsetX":0,"offsetY":0,"mount":"lower_right","gimbalMinDeg":-90,"gimbalMaxDeg":90,"vfxWidthMin":25,"vfxWidthMax":227,"vfxLengthMin":49,"vfxLengthMax":354},{"id":"m_nro9olj","x":-628.15,"y":293.21,"deg":0,"offsetX":0,"offsetY":0,"mount":"lower_right","gimbalMinDeg":-90,"gimbalMaxDeg":90,"vfxWidthMin":25,"vfxWidthMax":227,"vfxLengthMin":49,"vfxLengthMax":354},{"id":"m_stlz35y","x":-628.15,"y":-311.25,"deg":180,"offsetX":0,"offsetY":0,"mount":"lower_left","gimbalMinDeg":-90,"gimbalMaxDeg":90,"vfxWidthMin":25,"vfxWidthMax":227,"vfxLengthMin":49,"vfxLengthMax":354},{"id":"m_b5igafq","x":-321.4,"y":-321.4,"deg":180,"offsetX":0,"offsetY":0,"mount":"lower_left","gimbalMinDeg":-90,"gimbalMaxDeg":90,"vfxWidthMin":25,"vfxWidthMax":227,"vfxLengthMin":49,"vfxLengthMax":354},{"id":"m_pbllkxv","x":2.26,"y":-313.51,"deg":180,"offsetX":0,"offsetY":0,"mount":"center_left","gimbalMinDeg":-90,"gimbalMaxDeg":90,"vfxWidthMin":25,"vfxWidthMax":227,"vfxLengthMin":49,"vfxLengthMax":354},{"id":"m_qufqe5a","x":298.85,"y":-235.7,"deg":180,"offsetX":0,"offsetY":0,"mount":"upper_left","gimbalMinDeg":-90,"gimbalMaxDeg":90,"vfxWidthMin":25,"vfxWidthMax":227,"vfxLengthMin":49,"vfxLengthMax":354},{"id":"m_sona2zm","x":475.9,"y":-177.05,"deg":180,"offsetX":0,"offsetY":0,"mount":"upper_left","gimbalMinDeg":-90,"gimbalMaxDeg":90,"vfxWidthMin":25,"vfxWidthMax":227,"vfxLengthMin":49,"vfxLengthMax":354},{"id":"m_wwilm2n","x":796.18,"y":-59.77,"deg":180,"offsetX":0,"offsetY":0,"mount":"upper_left","gimbalMinDeg":-90,"gimbalMaxDeg":90,"vfxWidthMin":25,"vfxWidthMax":227,"vfxLengthMin":49,"vfxLengthMax":354}]},"lights":{"position":[],"road":[]}},
    "battleship": {
    "label": "Bellator",
    "frontAxis": "+X",
    "hardpoints": [
        {
            "id": "m_yamato_l",
            "type": "special",
            "x": -112,
            "y": 0
        },
        {
            "id": "m_ixwsx8j",
            "type": "main",
            "x": 477.83,
            "y": -109.73
        },
        {
            "id": "m_dac9a2f",
            "type": "main",
            "x": 477.83,
            "y": 109.73
        },
        {
            "id": "m_gebettx",
            "type": "main",
            "x": 435.8,
            "y": -127.63
        },
        {
            "id": "m_gwyst23",
            "type": "main",
            "x": 435.8,
            "y": 127.63
        },
        {
            "id": "m_c183hoi",
            "type": "main",
            "x": 385.22,
            "y": -149.42
        },
        {
            "id": "m_px79n6v",
            "type": "main",
            "x": 385.22,
            "y": 149.42
        },
        {
            "id": "m_bnokthy",
            "type": "main",
            "x": -125.65,
            "y": -255.66
        },
        {
            "id": "m_64jskz9",
            "type": "main",
            "x": -62.82,
            "y": -254.78
        },
        {
            "id": "m_2uhxwki",
            "type": "main",
            "x": -1.75,
            "y": -255.66
        },
        {
            "id": "m_j3s8ezn",
            "type": "main",
            "x": -129.08,
            "y": 218.44
        },
        {
            "id": "m_kvjx2vi",
            "type": "main",
            "x": 47.66,
            "y": 216.45
        },
        {
            "id": "m_5dmqa9n",
            "type": "aux",
            "x": 542.12,
            "y": -68.51
        },
        {
            "id": "m_xrirpdw",
            "type": "aux",
            "x": 529.21,
            "y": 85.39
        },
        {
            "id": "m_hblgmxb",
            "type": "aux",
            "x": 241.27,
            "y": 254.18
        },
        {
            "id": "m_f6gfwz9",
            "type": "aux",
            "x": 238.3,
            "y": -248.22
        },
        {
            "id": "m_fi41jdw",
            "type": "aux",
            "x": -318.87,
            "y": -232.49
        },
        {
            "id": "m_ecci7xh",
            "type": "aux",
            "x": -322.07,
            "y": 189.83
        },
        {
            "id": "m_m7zt760",
            "type": "missile",
            "x": 62.23,
            "y": -104.96
        },
        {
            "id": "m_zltiidw",
            "type": "missile",
            "x": 60.37,
            "y": 99.39
        },
        {
            "id": "m_g76ytan",
            "type": "aux",
            "x": -504,
            "y": 0
        },
        {
            "id": "m_3zv0hsn",
            "type": "main",
            "x": 360,
            "y": -72
        },
        {
            "id": "m_xv9qi3x",
            "type": "main",
            "x": 360,
            "y": 72
        },
        {
            "id": "m_zjhxwc8",
            "type": "aux",
            "x": 404.63,
            "y": -63.65
        },
        {
            "id": "m_9aewery",
            "type": "aux",
            "x": 404.63,
            "y": 63.65
        },
        {
            "id": "m_4x9o5se",
            "type": "aux",
            "x": 225.42,
            "y": 83.09
        },
        {
            "id": "m_dg1aaif",
            "type": "missile",
            "x": -190.29,
            "y": -110.17
        },
        {
            "id": "m_4tql3dt",
            "type": "missile",
            "x": -190.29,
            "y": 105.16
        },
        {
            "id": "m_u2f102y",
            "type": "aux",
            "x": -234.11,
            "y": 312.98
        },
        {
            "id": "m_p1tz6ln",
            "type": "aux",
            "x": 13.77,
            "y": 310.47
        },
        {
            "id": "m_ug2c1sw",
            "type": "aux",
            "x": -166.5,
            "y": -306.72
        },
        {
            "id": "m_kg4bg3d",
            "type": "aux",
            "x": 38.81,
            "y": -325.5
        }
    ],
    "cores": [],
    "engines": {
        "main": [
            {
                "id": "m_yfl4vhh",
                "x": -552.05,
                "y": -108.23,
                "deg": 90,
                "offsetX": 0,
                "offsetY": 0
            },
            {
                "id": "m_cz7vvoq",
                "x": -552.05,
                "y": 108.23,
                "deg": 90,
                "offsetX": 0,
                "offsetY": 0
            },
            {
                "id": "m_3friosd",
                "x": -493.47,
                "y": -213.47,
                "deg": 90,
                "offsetX": 0,
                "offsetY": 0
            },
            {
                "id": "m_twupqo5",
                "x": -493.47,
                "y": 213.47,
                "deg": 90,
                "offsetX": 0,
                "offsetY": 0
            }
        ],
        "side": []
    }
},
    "destroyer": {
    "label": "Hasta",
    "frontAxis": "+X",
    "hardpoints": [
        {
            "id": "m_qngdp3t",
            "type": "main",
            "x": 205.49,
            "y": -44.3
        },
        {
            "id": "m_56dx85d",
            "type": "main",
            "x": 205.49,
            "y": 44.3
        },
        {
            "id": "m_y53yonc",
            "type": "main",
            "x": -120.05,
            "y": -65.79
        },
        {
            "id": "m_wzi594e",
            "type": "main",
            "x": -120.05,
            "y": 65.79
        },
        {
            "id": "m_jm8y8qy",
            "type": "aux",
            "x": 287.79,
            "y": -31.19
        },
        {
            "id": "m_d9dim3v",
            "type": "aux",
            "x": 287.79,
            "y": 31.19
        },
        {
            "id": "m_c3fdef2",
            "type": "aux",
            "x": -191.34,
            "y": -135.51
        },
        {
            "id": "m_befuqf3",
            "type": "aux",
            "x": -191.34,
            "y": 135.51
        }
    ],
    "cores": [],
    "engines": {
        "main": [
            {
                "id": "m_ulmfpuu",
                "x": -299.85,
                "y": -131.84,
                "deg": 90,
                "offsetX": 0,
                "offsetY": 0,
                "mount": "rear_left",
                "gimbalMinDeg": -45,
                "gimbalMaxDeg": 45,
                "vfxLengthMin": 10,
                "vfxLengthMax": 179
            },
            {
                "id": "m_fw1lnzj",
                "x": -299.85,
                "y": 131.84,
                "deg": 90,
                "offsetX": 0,
                "offsetY": 0,
                "mount": "rear_right",
                "gimbalMinDeg": -45,
                "gimbalMaxDeg": 45,
                "vfxLengthMin": 10,
                "vfxLengthMax": 179
            },
            {
                "id": "m_19hn1vz",
                "x": -304.05,
                "y": -67.89,
                "deg": 90,
                "offsetX": 0,
                "offsetY": 0,
                "mount": "rear_left",
                "gimbalMinDeg": -45,
                "gimbalMaxDeg": 45,
                "vfxLengthMin": 10,
                "vfxLengthMax": 179
            },
            {
                "id": "m_phncvnn",
                "x": -304.05,
                "y": 67.89,
                "deg": 90,
                "offsetX": 0,
                "offsetY": 0,
                "mount": "rear_right",
                "gimbalMinDeg": -45,
                "gimbalMaxDeg": 45,
                "vfxLengthMin": 10,
                "vfxLengthMax": 179
            }
        ],
        "side": [
            {
                "id": "m_kpn4bdn",
                "x": -218.84,
                "y": 165.22,
                "deg": 0,
                "offsetX": 0,
                "offsetY": 0,
                "mount": "lower_right",
                "gimbalMinDeg": -90,
                "gimbalMaxDeg": 90,
                "vfxWidthMin": 1,
                "vfxWidthMax": 100,
                "vfxLengthMin": 49,
                "vfxLengthMax": 354
            },
            {
                "id": "m_q4uvx1h",
                "x": -218.84,
                "y": -165.22,
                "deg": 180,
                "offsetX": 0,
                "offsetY": 0,
                "mount": "lower_left",
                "gimbalMinDeg": -90,
                "gimbalMaxDeg": 90,
                "vfxWidthMin": 1,
                "vfxWidthMax": 100,
                "vfxLengthMin": 49,
                "vfxLengthMax": 354
            },
            {
                "id": "m_q56wq4p",
                "x": 134.34,
                "y": 80.71,
                "deg": 0,
                "offsetX": 0,
                "offsetY": 0,
                "mount": "upper_right",
                "gimbalMinDeg": -90,
                "gimbalMaxDeg": 90,
                "vfxWidthMin": 1,
                "vfxWidthMax": 100,
                "vfxLengthMin": 49,
                "vfxLengthMax": 354
            },
            {
                "id": "m_e2fagcu",
                "x": 134.34,
                "y": -80.71,
                "deg": 180,
                "offsetX": 0,
                "offsetY": 0,
                "mount": "upper_left",
                "gimbalMinDeg": -90,
                "gimbalMaxDeg": 90,
                "vfxWidthMin": 1,
                "vfxWidthMax": 100,
                "vfxLengthMin": 49,
                "vfxLengthMax": 354
            }
        ]
    },
    "lights": {
        "position": [],
        "road": [
            {
                "id": "m_707tuzy",
                "x": 255.68,
                "y": -0.54,
                "color": "#ffffff",
                "power": 3,
                "radius": 14,
                "deg": 90,
                "range": 800,
                "coneDeg": 40
            }
        ]
    }
},
    "frigate": {
    "label": "Custos",
    "frontAxis": "+X",
    "hardpoints": [
        {
            "id": "m_0jo4azc",
            "type": "main",
            "x": -380,
            "y": 210
        },
        {
            "id": "m_6pivdza",
            "type": "main",
            "x": -373.18,
            "y": -209.82
        },
        {
            "id": "m_xymuo8v",
            "type": "main",
            "x": -374.63,
            "y": -209.82
        },
        {
            "id": "m_jqe0atg",
            "type": "aux",
            "x": 588.09,
            "y": -180.78
        },
        {
            "id": "m_1fby8k4",
            "type": "aux",
            "x": 593.9,
            "y": 156.1
        }
    ],
    "cores": [],
    "engines": {
        "main": [
            {
                "id": "m_gqbeyko",
                "x": -870,
                "y": -90,
                "deg": 90,
                "offsetX": 90,
                "offsetY": 0
            },
            {
                "id": "m_hlzexid",
                "x": -870,
                "y": 90,
                "deg": 90,
                "offsetX": 90,
                "offsetY": 0
            }
        ],
        "side": [
            {
                "id": "m_j6fxamu",
                "x": 408.03,
                "y": 286.78,
                "deg": 0,
                "offsetX": 0,
                "offsetY": 0,
                "mount": "upper_right",
                "gimbalMinDeg": -90,
                "gimbalMaxDeg": 90,
                "vfxWidthMin": 1,
                "vfxWidthMax": 100,
                "vfxLengthMin": 49,
                "vfxLengthMax": 354
            },
            {
                "id": "m_p4q78q9",
                "x": 408.03,
                "y": -286.78,
                "deg": 180,
                "offsetX": 0,
                "offsetY": 0,
                "mount": "upper_left",
                "gimbalMinDeg": -90,
                "gimbalMaxDeg": 90,
                "vfxWidthMin": 1,
                "vfxWidthMax": 100,
                "vfxLengthMin": 49,
                "vfxLengthMax": 354
            }
        ]
    },
    "lights": {
        "position": [],
        "road": []
    }
},
    "pirate_battleship": {
    "label": "Piraci: Battleship",
    "frontAxis": "+X",
    "hardpoints": [
        {
            "id": "m_p5pgvkj",
            "type": "special",
            "x": -235.5,
            "y": -189.5
        },
        {
            "id": "m_92mp3nj",
            "type": "special",
            "x": -235.5,
            "y": 194.5
        },
        {
            "id": "m_wsxghs2",
            "type": "special",
            "x": 570.5,
            "y": 5.5
        },
        {
            "id": "m_vpidpf9",
            "type": "special",
            "x": 309.5,
            "y": 187.5
        },
        {
            "id": "m_42v3ntq",
            "type": "special",
            "x": 309.5,
            "y": -180.5
        },
        {
            "id": "m_m5m6eqq",
            "type": "main",
            "x": 474.5,
            "y": -118.5
        },
        {
            "id": "m_rik6o0v",
            "type": "main",
            "x": 474.5,
            "y": 117.5
        },
        {
            "id": "m_e5sllp3",
            "type": "main",
            "x": 440.5,
            "y": -189.5
        },
        {
            "id": "m_c3vevjg",
            "type": "main",
            "x": 440.5,
            "y": 190.5
        },
        {
            "id": "m_y9aspbk",
            "type": "main",
            "x": -72.5,
            "y": -152.5
        },
        {
            "id": "m_bar4xf8",
            "type": "main",
            "x": -72.5,
            "y": 157.5
        },
        {
            "id": "m_c35kkmu",
            "type": "main",
            "x": -357.5,
            "y": -340.5
        },
        {
            "id": "m_oekr20o",
            "type": "main",
            "x": -357.5,
            "y": 342.5
        },
        {
            "id": "m_su8eq18",
            "type": "aux",
            "x": -188.5,
            "y": -245.5
        },
        {
            "id": "m_svc3mqq",
            "type": "aux",
            "x": -188.5,
            "y": 242.5
        },
        {
            "id": "m_v034d1y",
            "type": "aux",
            "x": 95.5,
            "y": -152.5
        },
        {
            "id": "m_ilidmdw",
            "type": "aux",
            "x": 95.5,
            "y": 157.5
        },
        {
            "id": "m_ggf5qyn",
            "type": "aux",
            "x": 687.5,
            "y": 1.5
        },
        {
            "id": "m_ny1a0ou",
            "type": "aux",
            "x": -513.5,
            "y": 0.5
        }
    ],
    "cores": [],
    "engines": {
        "main": [
            {
                "id": "m_llge2x6",
                "x": -763.5,
                "y": -95.5,
                "deg": 90,
                "offsetX": 0,
                "offsetY": 0
            },
            {
                "id": "m_lftjcis",
                "x": -763.5,
                "y": -235.5,
                "deg": 90,
                "offsetX": 0,
                "offsetY": 0
            },
            {
                "id": "m_lrnj6rk",
                "x": -763.5,
                "y": 104.5,
                "deg": 90,
                "offsetX": 0,
                "offsetY": 0
            },
            {
                "id": "m_25d19is",
                "x": -763.5,
                "y": 244.5,
                "deg": 90,
                "offsetX": 0,
                "offsetY": 0
            }
        ],
        "side": []
    },
    "spriteRevision": 2
},
    "pirate_destroyer": {
    "label": "Piraci: Destroyer",
    "frontAxis": "+X",
    "hardpoints": [
        {
            "id": "m_bcebjuk",
            "type": "main",
            "x": -363.8,
            "y": 84.6
        },
        {
            "id": "m_39mwmxa",
            "type": "main",
            "x": -327.8,
            "y": -88.8
        },
        {
            "id": "m_1bc3qth",
            "type": "main",
            "x": 537.2,
            "y": 0
        },
        {
            "id": "m_z113tre",
            "type": "main",
            "x": 365.9,
            "y": 110
        },
        {
            "id": "m_ko6m00t",
            "type": "main",
            "x": 439.9,
            "y": 0
        },
        {
            "id": "m_hmqbxtf",
            "type": "main",
            "x": -532.9,
            "y": 84.6
        },
        {
            "id": "m_94e2ygy",
            "type": "main",
            "x": 304.5,
            "y": 0
        },
        {
            "id": "m_evoydld",
            "type": "main",
            "x": 162.8,
            "y": 110
        },
        {
            "id": "m_wnjmjff",
            "type": "main",
            "x": -505.4,
            "y": -88.8
        },
        {
            "id": "m_cjalknc",
            "type": "aux",
            "x": -416.6,
            "y": -88.8
        },
        {
            "id": "m_9uaokjc",
            "type": "aux",
            "x": -33.8,
            "y": -63.4
        },
        {
            "id": "m_0noahgf",
            "type": "aux",
            "x": 296.1,
            "y": -90.9
        },
        {
            "id": "m_282pr8w",
            "type": "aux",
            "x": 499.1,
            "y": -63.4
        },
        {
            "id": "m_ax1tlot",
            "type": "aux",
            "x": 499.1,
            "y": 63.4
        },
        {
            "id": "m_j3wwkcu",
            "type": "aux",
            "x": 296.1,
            "y": 90.9
        },
        {
            "id": "m_l2rsz9i",
            "type": "aux",
            "x": -33.8,
            "y": 76.1
        },
        {
            "id": "m_4nouhl5",
            "type": "aux",
            "x": -448.3,
            "y": 84.6
        },
        {
            "id": "m_w5p35hz",
            "type": "aux",
            "x": -425.1,
            "y": 0
        },
        {
            "id": "m_5wadff7",
            "type": "aux",
            "x": -234.7,
            "y": 0
        }
    ],
    "cores": [],
    "engines": {
        "main": [
            {
                "id": "pirate_destroyer_engine_0",
                "deg": 90,
                "offsetX": 0,
                "offsetY": 0,
                "x": -670.4,
                "y": -99.4
            },
            {
                "id": "pirate_destroyer_engine_1",
                "deg": 90,
                "offsetX": 0,
                "offsetY": 0,
                "x": -685.2,
                "y": 0
            },
            {
                "id": "pirate_destroyer_engine_2",
                "deg": 90,
                "offsetX": 0,
                "offsetY": 0,
                "x": -670.4,
                "y": 99.4
            }
        ],
        "side": []
    },
    "spriteRevision": 3
},
    "pirate_frigate": {
    "label": "Piraci: Fregata",
    "frontAxis": "+X",
    "hardpoints": [
        {
            "id": "m_4v77ihm",
            "type": "main",
            "x": -347,
            "y": -164.5
        },
        {
            "id": "m_ci5m2rh",
            "type": "main",
            "x": -347,
            "y": 209.5
        },
        {
            "id": "m_gcbrgg7",
            "type": "main",
            "x": 553,
            "y": 20.5
        },
        {
            "id": "m_g7uxhw9",
            "type": "aux",
            "x": 374,
            "y": -97.5
        },
        {
            "id": "m_aj8zp4w",
            "type": "aux",
            "x": 259,
            "y": -97.5
        },
        {
            "id": "m_uwsfum4",
            "type": "aux",
            "x": 129,
            "y": -84.5
        },
        {
            "id": "m_hbojo1e",
            "type": "aux",
            "x": -1,
            "y": -94.5
        },
        {
            "id": "m_eootp8f",
            "type": "aux",
            "x": 374,
            "y": 137.5
        },
        {
            "id": "m_q1wnmuq",
            "type": "aux",
            "x": 259,
            "y": 137.5
        },
        {
            "id": "m_zs01sam",
            "type": "aux",
            "x": 129,
            "y": 129.5
        },
        {
            "id": "m_f8ye86b",
            "type": "aux",
            "x": -269,
            "y": 172.5
        },
        {
            "id": "m_ic925ij",
            "type": "aux",
            "x": -405,
            "y": 281.5
        },
        {
            "id": "m_6i79izv",
            "type": "aux",
            "x": -520,
            "y": 249.5
        },
        {
            "id": "m_v6v9gwh",
            "type": "aux",
            "x": -627,
            "y": 72.5
        },
        {
            "id": "m_lr3rzrr",
            "type": "aux",
            "x": -644,
            "y": 16.5
        },
        {
            "id": "m_j9cdixd",
            "type": "aux",
            "x": -616,
            "y": -43.5
        },
        {
            "id": "m_a1518wf",
            "type": "aux",
            "x": -215,
            "y": 17.5
        },
        {
            "id": "m_i19wlt4",
            "type": "aux",
            "x": -262,
            "y": -80.5
        },
        {
            "id": "m_uars2jw",
            "type": "aux",
            "x": -464,
            "y": -211.5
        }
    ],
    "cores": [],
    "engines": {
        "main": [
            {
                "id": "m_y4mc84p",
                "x": -856,
                "y": -133.5,
                "deg": 90,
                "offsetX": 0,
                "offsetY": 0
            },
            {
                "id": "m_jred6j8",
                "x": -856,
                "y": 176.5,
                "deg": 90,
                "offsetX": 0,
                "offsetY": 0
            }
        ],
        "side": [
            {
                "id": "m_9x86ohy",
                "x": 339,
                "y": -119.5,
                "deg": 180,
                "offsetX": 0,
                "offsetY": 0
            },
            {
                "id": "m_u59faf5",
                "x": 339,
                "y": 158.5,
                "deg": 0,
                "offsetX": 0,
                "offsetY": 0
            }
        ]
    },
    "spriteRevision": 2
},
  }
};

// Światła nawigacyjne każdego kadłuba (src/data/shipNavLights.js): sześć lamp z tabeli i reflektory otoczenia; wpis niesie
// je dalej — NPC (applyLayoutToNpc, applySideOnlyLayout), gracz i proxy statków ruchu (shipProxyBatch3D.js) świecą tak samo.
for (const [id, cfg] of Object.entries(SHIP_EDITOR_DEFAULTS.ships)) {
  cfg.lights = withShipNavLights(id, cfg.lights);
}

