// src/vfx/turret2D.js
//
// Wieżyczki okrętów: ŹRÓDŁO REKORDÓW (pozycja, kurs lufy, odrzut, skala, sylwetka z punktami wylotu)
// zbieranych co klatkę w `sync`. Od 2026-10-15 (B3D, docs/PLAN-render-worker.md § 7.1) wieże rysuje WYŁĄCZNIE
// partia wież 3D (src/3d/ships3d/turretBatch3D.js przez shipModels3DGame.js) — kanwa 2D gry ich nie rysuje.
// Rysunek sylwetek i atlasów sprite'ów na kanwie przeniesiony do src/vfx/turretCanvasPreview.js (tylko podgląd
// dema/bronie/yamato-preview.html i testy atlasów).
//
// Sylwetki (SPECS) są wyprowadzone z geometrii builderów 3D (te same offsety luf, te same punkty wylotowe):
// błyski wylotowe, pociski i wiązki biorą z nich pozycję wylotu przez `triggerShot` / `findTurretSlot`.

import { getEntityWeaponTier, WEAPON_TIER_SCALE } from '../data/ships.js';
import { collectDrawBoxEntities, getEntityPosX, getEntityPosY, getEntityScale } from '../render/drawBox.js';
import { mountedWeaponRenderAngle, getMountedWeaponAim } from '../game/weaponAim.js';
import { weaponRecoil, weaponShake } from '../game/weaponFeel.js';
// Lampki gotowości wież (2026-11-11): kod z pól broni i stanu zasilania okrętu — rekord niesie go do obrazu (pole `ready`).
import { shipPowerOn } from '../game/shipPower.js';
import { TURRET_LAMP, turretLampCode } from '../data/turretReadyLamp.js';
// Zasilanie z siatki belek (src/game/hullPower.js): wieża w części kadłuba odciętej od komory reaktora — lampka zgaszona.
import { hullPointPowered } from '../game/hullMounts.js';

// Gniazdo z prądem z komory reaktora (byt bez kadłuba belkowego / rdzenia — true).
function mountPowered(entity, hp) {
  if (!hp || !entity?.beamHull) return true;
  const sx = entity.__hardpointScaleX || entity.__hardpointScale || 1;
  const sy = entity.__hardpointScaleY || entity.__hardpointScale || 1;
  return hullPointPowered(entity, hp, (Number(hp.x) || 0) * sx, (Number(hp.y) || 0) * sy);
}

// Barwy odpowiadają materiałom Lambert z dawnego weapon3DSystem, rozjaśnione o ~1.6×,
// bo na kanwie nie ma oświetlenia sceny, które je podbijało.
const C = {
  base: '#5c6e8f',
  barrel: '#8b9cb8',
  armor: '#93a6c4',
  detailBlue: '#46647f',
  detailCyan: '#457077',
  detailRed: '#7a4954',
  detailAmber: '#7c6a4a'
};

// Skale przeniesione z dawnego weapon3DSystem — te same liczby, żeby wieżyczki nie
// zmieniły rozmiaru względem kadłubów.
const SCALE_BY_SIZE = Object.freeze({ Capital: 1.75, L: 1.02, M: 0.76, S: 0.52 });
const CATEGORY_TRIM = Object.freeze({
  beam: 0.94, ciws: 0.88, flak: 0.92, rocket: 0.82, torpedo: 0.90, default: 1.0
});

// Przypisanie strzału do wieżyczki, gdy wołający NIE poda strzelca: punkt
// strzału musi leżeć przy lufie (dwa promienie sylwetki + zapas na ruch statku
// między tickiem fizyki a interpolowaną pozą renderu). Bez limitu najbliższa
// wieżyczka tego typu mogła stać na drugim końcu mapy.
const OWNERLESS_SNAP_PAD = 60;

function ownerlessSnapSq(rec) {
  const reach = rec.spec.r * rec.scale * 2 + OWNERLESS_SNAP_PAD;
  return reach * reach;
}

// ── Sylwetki ────────────────────────────────────────────────────────────────
// Format części:
//   ['r',  x, y, w, h, r]    prostokąt (zaokrąglony) wyśrodkowany w (x,y)
//   ['c',  x, y, r]          koło
//   ['p',  [[x,y], ...]]     wielokąt
//   ['ring', x, y, rOut, rIn] pierścień (torus widziany z góry)
// Grupa: { c: barwa, b: 1 gdy część cofa się z lufą, p: [części] }
// X = przód wieżyczki, Y = bok. Jednostki lokalne, przed `sizeMult`.

function yamatoGun(s, gy, groups) {
  groups.barrel.p.push(['r', 6 + 5 * s, gy, 12 * s, 6 * s, 1]);
  groups.barrel.p.push(['r', 6 + 25 * s, gy, 40 * s, 8.5 * s, 2]);
  groups.detailCyan.p.push(['r', 6 + 26 * s, gy, 38 * s, 1.6 * s, 0.7]);
}

// twin — wariant L (special_yamato_l, 2 lufy na salwę): ta sama wieża, ale tylko SKRAJNE lufy
// rodzica (środkowa kołyska pusta). Indeks lufy salwy 0 / 1 = lewa / prawa lufa skrajna — pociski
// wychodzą symetrycznie względem osi wieży, a każda narysowana lufa ma swój punkt wylotowy.
function buildYamatoSpec(twin = false) {
  const groups = {
    armor: { c: C.armor, b: 0, p: [['c', 2, 0, 17], ['p', [[-14, -15], [8, -15], [20, 0], [8, 15], [-14, 15], [-20, 0]]]] },
    barrel: { c: C.barrel, b: 1, p: [] },
    detailCyan: { c: C.detailCyan, b: 1, p: [] }
  };
  yamatoGun(0.9, 6.75, groups);
  if (!twin) yamatoGun(1.0, 0, groups);
  yamatoGun(0.9, -6.75, groups);
  return {
    r: 58,
    g: [groups.armor, groups.barrel, groups.detailCyan],
    m: twin ? [[56, 6.75], [56, -6.75]] : [[56, 6.75], [58, 0], [56, -6.75]]
  };
}

// Rzut wież Iron Skulla do podglądu. Koniec każdej lufy jest zarazem punktem wystrzału.
function pirackaWieza(r, czop, wylot, szer, osie) {
  const dl = wylot - czop;
  return {
    r: Math.ceil(Math.sqrt(wylot * wylot + osie[0] * osie[0])),
    g: [
      { c: '#5e4336', b: 0, p: [['c', 0, 0, r], ['r', czop * 0.46, 0, czop * 1.2, r * 1.5, r * 0.2]] },
      { c: '#d3bb9d', b: 0, p: [['r', -r * 0.16, 0, r, r * 1.64, r * 0.25]] },
      { c: '#902f20', b: 0, p: [['r', -r * 0.24, 0, r * 0.28, r * 1.64, 0]] },
      { c: C.barrel, b: 1, p: osie.map(y => ['r', czop + dl / 2, y, dl, szer, 1]) },
      { c: '#907260', b: 1, p: osie.map(y => ['r', wylot - szer, y, szer, szer * 1.2, 1]) }
    ],
    m: osie.map(y => [wylot, y])
  };
}

// Rzut uzbrojenia Marsa do podglądu 2D. Skala generatora jest niezależna od klasy okrętu.
function marsWieza(r, czop, wylot, szer, osie) {
  const dl = wylot - czop;
  return {
    fixedScale: 1550 / 2449.6,
    r: Math.ceil(Math.sqrt(wylot * wylot + osie[0] * osie[0])),
    g: [
      { c: C.armor, b: 0, p: [['c', 0, 0, r], ['r', -r * 0.1, 0, r * 1.7, r * 1.8, r * 0.25]] },
      { c: C.barrel, b: 1, p: osie.map(y => ['r', czop + dl / 2, y, dl, szer, 1]) },
      { c: '#abadb0', b: 1, p: osie.map(y => ['r', wylot - szer / 4, y, szer / 2, szer, 1]) }
    ],
    m: osie.map(y => [wylot, y])
  };
}

// Kula laserowa Terra Novy o promieniu r: rzut kuli z ciemnym pasem i krótkim emiterem, wylot jak w modelu 3D.
function kulaLaserowa(r) {
  return {
    r: Math.ceil(1.34 * r),
    g: [
      { c: C.armor, b: 0, p: [['c', 0, 0, r]] },
      { c: C.barrel, b: 1, p: [['r', 0.08 * r, 0, 1.85 * r, 0.74 * r, 0.15 * r], ['r', 1.12 * r, 0, 0.44 * r, 0.63 * r, 0.07 * r]] }
    ],
    m: [[1.34 * r, 0]]
  };
}

const SPECS = {
  mars_phobos: marsWieza(32, 20, 66, 9, [-11, 11]),
  mars_valkyrie: marsWieza(40, 27, 98, 8, [-20, 20]),
  mars_valkyrie4: marsWieza(92, 58, 328, 18, [-48, -17, 17, 48]),
  mars_hydra: marsWieza(20, 2, 26, 15, [-9, 9]),
  mars_flak: marsWieza(15, 3, 50, 4, [-5, 5]),
  mars_pd: marsWieza(13, 5, 25, 10, [0]),
  tn_orbis: kulaLaserowa(27),
  tn_orbis_g: kulaLaserowa(27),
  tn_orbis_m: kulaLaserowa(12),
  pirateFang: pirackaWieza(16, 19.2, 51.68, 5, [-5.28, 5.28]),
  pirateRipper: pirackaWieza(58, 72, 162.2, 16, [-25, 0, 25]),
  vulcan: {
    r: 45,
    g: [
      { c: C.armor, b: 0, p: [['r', 5, 0, 26, 16, 3]] },
      { c: C.barrel, b: 1, p: [['r', 30, 0, 24, 8.4, 2]] },
      { c: C.detailAmber, b: 0, p: [['ring', 26, 0, 4.75, 3.25]] }
    ],
    m: [[45, 0]]
  },

  helios: {
    r: 47,
    g: [
      { c: C.armor, b: 0, p: [['r', 2, 0, 20, 22, 3]] },
      { c: C.barrel, b: 1, p: [['r', 29.5, 6, 35, 3.6, 1.6], ['r', 29.5, -6, 35, 3.6, 1.6]] },
      { c: C.detailRed, b: 1, p: [['r', 43, 0, 4, 15, 1]] }
    ],
    m: [[47, 6], [47, -6]]
  },

  armata: {
    r: 55,
    g: [
      { c: C.armor, b: 0, p: [['r', 3, 0, 26, 24, 4]] },
      { c: C.barrel, b: 1, p: [['r', 31.5, 6, 35, 2.6, 1.2], ['r', 31.5, -6, 35, 2.6, 1.2]] },
      { c: C.detailAmber, b: 1, p: [['c', 19, 0, 3], ['ring', 49, 0, 6, 4]] }
    ],
    m: [[55, 0]]
  },

  // beam_continuous → emiter z talerzem
  beamEmitter: {
    r: 48,
    g: [
      { c: C.armor, b: 0, p: [['r', 0, 0, 18, 20, 3], ['r', 20, 0, 24, 7, 3], ['c', 32, 0, 10]] },
      { c: C.detailCyan, b: 1, p: [['c', 36, 0, 3.2]] }
    ],
    m: [[48, 0]]
  },

  beamPulse: {
    r: 40,
    g: [
      { c: C.armor, b: 0, p: [['r', 5, 0, 20, 20, 3]] },
      { c: C.barrel, b: 1, p: [['r', 25, 6, 20, 3.4, 1.5], ['r', 25, -6, 20, 3.4, 1.5]] },
      { c: C.detailRed, b: 1, p: [['r', 33, 6, 5, 3.9, 1.8], ['r', 33, -6, 5, 3.9, 1.8]] }
    ],
    m: [[38, 6], [38, -6]]
  },

  tempest1: {
    r: 40,
    g: [
      { c: C.armor, b: 0, p: [['r', 2, 0, 18, 16, 3]] },
      { c: C.barrel, b: 1, p: [['r', 21, 0, 20, 9, 3]] },
      { c: C.detailCyan, b: 1, p: [['ring', 27, 0, 6, 4], ['r', 34, 0, 10, 2.4, 1]] }
    ],
    m: [[34, 0]]
  },

  tempest2: {
    r: 40,
    g: [
      { c: C.armor, b: 0, p: [['r', 2, 0, 18, 16, 3]] },
      { c: C.barrel, b: 1, p: [['r', 21, -5, 20, 9, 3], ['r', 21, 5, 20, 9, 3]] },
      { c: C.detailCyan, b: 1, p: [['ring', 27, -5, 6, 4], ['ring', 27, 5, 6, 4]] }
    ],
    m: [[34, -5], [34, 5]]
  },

  // Lanca (lance_rail_m / lance_rail_l, klasa snajperska): korpus Tempesta, długa smukła lufa. Wylot (48, 0)
  // — w tym samym punkcie kończą lufę sprite (TempestSprite2D, wariant LANCE) i model 3D (rodzina `lance`).
  lance: {
    r: 50,
    g: [
      { c: C.armor, b: 0, p: [['r', 2, 0, 18, 16, 3]] },
      { c: C.barrel, b: 1, p: [['r', 26.5, 0, 43, 7, 2.5]] },
      { c: C.detailCyan, b: 1, p: [['ring', 24, 0, 5.5, 3.5], ['r', 41, 0, 12, 2.2, 1]] }
    ],
    m: [[48, 0]]
  },

  goliath: {
    r: 58,
    g: [
      { c: C.armor, b: 0, p: [['r', 4, 0, 30, 28, 4]] },
      { c: C.barrel, b: 1, p: [['r', 38, 7, 36, 9, 3], ['r', 38, -7, 36, 9, 3]] }
    ],
    m: [[58, 7], [58, -7]]
  },

  plasmaGatling: {
    r: 42,
    g: [
      { c: C.armor, b: 0, p: [['c', 2, 0, 15]] },
      { c: C.barrel, b: 1, p: [['r', 25, 6, 18, 7, 3], ['r', 25, -6, 18, 7, 3]] }
    ],
    m: [[42, 0]]
  },

  heavyAutocannon: {
    r: 42,
    g: [
      { c: C.armor, b: 0, p: [['c', 2, 0, 8], ['r', 6, 0, 16, 14, 3]] },
      { c: C.barrel, b: 1, p: [['r', 28, 0, 28, 7, 3]] }
    ],
    m: [[42, 0]]
  },

  ciws: {
    r: 24,
    g: [
      { c: C.armor, b: 0, p: [['r', 0, 0, 10, 10, 2], ['c', 0, 0, 6]] },
      { c: C.barrel, b: 1, p: [['r', 15, 0, 18, 5, 2.5]] }
    ],
    m: [[22, 0]]
  },

  flak: {
    r: 30,
    g: [
      { c: C.armor, b: 0, p: [['c', 0, 0, 10], ['r', 4, 0, 13, 16, 3], ['c', -1, -8, 4.5], ['c', -1, 8, 4.5]] },
      { c: C.barrel, b: 1, p: [['r', 17, -3.5, 16, 5, 2], ['r', 17, 3.5, 16, 5, 2], ['r', 26, -3.5, 4, 6.4, 1.5], ['r', 26, 3.5, 4, 6.4, 1.5]] },
      { c: C.detailAmber, b: 0, p: [['r', -1, 0, 3, 12, 1]] }
    ],
    m: [[29, -3.5], [29, 3.5]]
  },

  laserPD: {
    r: 19,
    g: [
      { c: C.base, b: 0, p: [['r', 0, 0, 10, 10, 2]] },
      { c: C.detailBlue, b: 1, p: [['r', 13, 0, 10, 5, 2.2]] }
    ],
    m: [[18, 0]]
  },

  missileRack: {
    r: 23,
    g: [
      { c: C.armor, b: 0, p: [['r', 4, 0, 20, 18, 3]] },
      { c: C.detailAmber, b: 0, p: [['r', 14, 0, 16, 14, 2]] }
    ],
    m: [[16, -5], [16, 0], [16, 5]]
  },

  siegeTorpedo: {
    r: 32,
    g: [
      { c: C.armor, b: 0, p: [['r', 0, 0, 24, 26, 3]] },
      { c: C.barrel, b: 1, p: [['r', 12, 7, 28, 11, 5], ['r', 12, -7, 28, 11, 5]] }
    ],
    m: [[30, 7], [30, -7]]
  },

  siegeRail: {
    r: 80,
    g: [
      { c: C.armor, b: 0, p: [['r', 0, 0, 28, 26, 4]] },
      { c: C.barrel, b: 1, p: [['r', 44, 5, 60, 4, 1.5], ['r', 44, -5, 60, 4, 1.5]] },
      { c: C.detailCyan, b: 1, p: [['r', 44, 0, 58, 3, 1.2]] }
    ],
    m: [[80, 0]]
  },

  // Promień śmierci (death_ray, 2026-10-19): szeroka obudowa z kondensatorami, żebrowany akcelerator, głowica
  // ogniskująca z dwoma kolcami. Wylot (62, 0) — w tym samym punkcie kończy się model 3D (rodzina `deathRay`).
  deathRay: {
    r: 64,
    g: [
      { c: C.armor, b: 0, p: [['c', 0, 0, 20], ['r', 1, 0, 38, 40, 5]] },
      { c: C.barrel, b: 1, p: [['r', 33, 0, 34, 7, 2.5], ['r', 55, 0, 10, 15, 3], ['r', 53, 7.6, 18, 1.6, 0.8], ['r', 53, -7.6, 18, 1.6, 0.8]] },
      { c: C.detailCyan, b: 1, p: [['r', 30, 0, 22, 1.4, 0.7], ['ring', 58, 0, 6.6, 3.6]] }
    ],
    m: [[62, 0]]
  },

  // ── Awaryjne sylwetki po kategorii (odpowiednik createFallbackWeaponMesh) ──
  fbRail: {
    r: 36,
    g: [
      { c: C.base, b: 0, p: [['r', 0, 0, 18, 22, 3]] },
      { c: C.barrel, b: 1, p: [['r', 15, -5, 38, 3, 1.2], ['r', 15, 5, 38, 3, 1.2]] },
      { c: C.detailBlue, b: 1, p: [['r', 15, -5, 28, 1.2, 0.6], ['r', 15, 5, 28, 1.2, 0.6]] }
    ],
    m: [[36, 0]]
  },
  fbArmata: {
    r: 30,
    g: [
      { c: C.base, b: 0, p: [['r', 0, 0, 20, 24, 3]] },
      { c: C.barrel, b: 1, p: [['r', 14, 0, 28, 7, 3]] },
      { c: C.detailRed, b: 1, p: [['r', 16, 0, 20, 2, 1]] }
    ],
    m: [[30, 0]]
  },
  fbPlasma: {
    r: 30,
    g: [
      { c: C.base, b: 0, p: [['r', 0, 0, 20, 24, 3]] },
      { c: C.barrel, b: 1, p: [['r', 14, 0, 28, 7, 3]] },
      { c: C.detailBlue, b: 1, p: [['r', 16, 0, 20, 2, 1]] }
    ],
    m: [[30, 0]]
  },
  fbAutocannon: {
    r: 24,
    g: [
      { c: C.base, b: 0, p: [['c', 0, 0, 8]] },
      { c: C.barrel, b: 1, p: [['r', 11, 0, 22, 4, 2]] }
    ],
    m: [[24, 0]]
  },
  fbCiws: {
    r: 16,
    g: [
      { c: C.base, b: 0, p: [['r', 0, 0, 10, 10, 2]] },
      { c: C.barrel, b: 1, p: [['r', 7, 0, 14, 3, 1.5]] }
    ],
    m: [[16, 0]]
  },
  fbBeam: {
    r: 16,
    g: [
      { c: C.base, b: 0, p: [['r', 0, 0, 10, 10, 2]] },
      { c: C.detailBlue, b: 1, p: [['r', 7, 0, 14, 3, 1.5]] }
    ],
    m: [[16, 0]]
  },
  fbDefault: {
    r: 12,
    g: [{ c: C.base, b: 0, p: [['r', 0, 0, 14, 18, 3]] }],
    m: [[10, 0]]
  }
};

SPECS.yamato = buildYamatoSpec();
SPECS.yamatoTwin = buildYamatoSpec(true);

// Ta sama kolejność rozstrzygania co `createWeapon3DMesh`, żeby żadna broń nie
// zmieniła sylwetki przy przejściu na 2D.
function resolveSpec(weaponId, category) {
  const key = String(weaponId || '').toLowerCase();
  if (key === 'mars_hydra_sub') return SPECS.mars_hydra;
  if (key.startsWith('mars_') && SPECS[key]) return SPECS[key];
  if (key === 'pirate_fang') return SPECS.pirateFang;
  if (key === 'pirate_ripper') return SPECS.pirateRipper;

  if (key === 'vulcan_minigun') return SPECS.vulcan;
  if (key === 'helios_laser') return SPECS.helios;
  if (key === 'armata_mk1') return SPECS.armata;
  if (key === 'beam_continuous') return SPECS.beamEmitter;
  if (key === 'beam_pulse') return SPECS.beamPulse;
  if (key === 'special_goliath_autocannon') return SPECS.goliath;
  if (key === 'special_plasma_gatling') return SPECS.plasmaGatling;
  // Warianty S / M Valkyrie (Kolec, Oszczep) — sylwetka i sprite rodzica (skalę daje rozmiar broni).
  if (key === 'special_valkyrie_railgun' || key === 'special_valkyrie_s' || key === 'special_valkyrie_m') return SPECS.tempest2;
  if (key === 'special_yamato_cannon') return SPECS.yamato;
  if (key === 'special_yamato_l') return SPECS.yamatoTwin;
  if (key === 'lance_rail_m' || key === 'lance_rail_l') return SPECS.lance;
  if (key === 'railgun_mk1' || key === 'tempest_ion_mk1') return SPECS.tempest1;
  if (key === 'railgun_mk2' || key === 'tempest_ion_mk2') return SPECS.tempest2;
  if (key === 'heavy_autocannon') return SPECS.heavyAutocannon;
  if (key === 'ciws_mk1') return SPECS.ciws;
  if (key === 'laser_pd_mk1') return SPECS.laserPD;
  if (key.startsWith('flak')) return SPECS.flak;
  if (key === 'missile_rack' || key === 'fast_missile_rack') return SPECS.missileRack;
  if (key === 'supernova_missile') return SPECS.siegeTorpedo;
  if (key === 'siege_torpedo' || key === 'siege_torpedo_mk2') return SPECS.siegeTorpedo;
  if (key === 'torpedo_salvo') return SPECS.missileRack;
  if (key === 'siege_railgun') return SPECS.siegeRail;
  if (key === 'death_ray') return SPECS.deathRay;
  if (key === 'tn_orbis_l') return SPECS.tn_orbis;
  if (key === 'tn_orbis' || key === 'tn_orbis_m' || key === 'tn_orbis_g') return SPECS[key];
  // Warianty rodzinne S/M/L (tempest_ion_s, helios_lance_l, gatling_s …).
  if (key.includes('tempest') || key.includes('railgun')) return key.includes('mk2') ? SPECS.tempest2 : SPECS.tempest1;
  if (key.includes('helios')) return SPECS.helios;
  if (key.includes('vulcan') || key.includes('gatling')) return SPECS.vulcan;
  if (key.includes('autocannon')) return SPECS.heavyAutocannon;
  if (key.includes('armata')) return SPECS.armata;
  if (key.includes('ciws')) return SPECS.ciws;

  const cat = String(category || '').toLowerCase();
  if (cat === 'rail') return SPECS.fbRail;
  if (cat === 'armata') return SPECS.fbArmata;
  if (cat === 'plasma') return SPECS.fbPlasma;
  if (cat === 'autocannon') return SPECS.fbAutocannon;
  if (cat === 'ciws') return SPECS.fbCiws;
  if (cat === 'beam') return SPECS.fbBeam;
  return SPECS.fbDefault;
}

// Klucz efektu wieżyczki (dopasowanie strzału do rekordu, barwa błysku). Odrzut i wstrząs
// strzału NIE są już tutaj: jedno źródło to dane broni (`recoil` / `shake` w MASTER_WEAPONS,
// src/game/weaponFeel.js — zadanie 18-D); dawne liczby tej tabeli (FX_PROFILE, jak w
// weapon3DSystem) 18-A przepisało do danych 1:1, warianty S/L, CIWS Mk II i Hexlance — z dema.
const FX_PROFILE = {
  tn_orbis: { key: 'beam' }, tn_orbis_l: { key: 'beam' }, tn_orbis_g: { key: 'beam' }, tn_orbis_m: { key: 'beam' },
  mars_phobos: { key: 'beam' }, mars_valkyrie: { key: 'tempest' }, mars_valkyrie4: { key: 'tempest' }, mars_flak: { key: 'flak' },
  mars_pd: { key: 'laserPD' }, mars_hydra: { key: 'rocket' }, mars_hydra_sub: { key: 'rocket' },
  mars_deimos: { key: 'siegeRail' }, mars_grot: { key: 'siegeRail' }, mars_superlaser: { key: 'siegeRail' }, mars_kerber: { key: 'rocket' },
  pirate_fang: { key: 'autocannon' },
  pirate_ripper: { key: 'armata' },
  vulcan_minigun: { key: 'vulcan' },
  helios_laser: { key: 'helios' },
  railgun_mk1: { key: 'tempest' },
  railgun_mk2: { key: 'tempest' },
  armata_mk1: { key: 'armata' },
  beam_continuous: { key: 'beam' },
  beam_pulse: { key: 'beam' },
  special_goliath_autocannon: { key: 'goliath' },
  special_plasma_gatling: { key: 'plasmaGatling' },
  special_valkyrie_railgun: { key: 'tempest' },
  special_valkyrie_s: { key: 'tempest' },
  special_valkyrie_m: { key: 'tempest' },
  special_yamato_cannon: { key: 'yamato' },
  special_yamato_l: { key: 'yamato' },
  tempest_ion_mk1: { key: 'tempest' },
  tempest_ion_mk2: { key: 'tempest' },
  lance_rail_m: { key: 'lance' },
  lance_rail_l: { key: 'lance' },
  heavy_autocannon: { key: 'autocannon' },
  ciws_mk1: { key: 'ciws' },
  laser_pd_mk1: { key: 'laserPD' },
  flak_s: { key: 'flak' },
  flak_m: { key: 'flak' },
  flak_l: { key: 'flak' },
  flak_capital: { key: 'flak' },
  missile_rack: { key: 'rocket' },
  fast_missile_rack: { key: 'rocket' },
  supernova_missile: { key: 'torpedo' },
  siege_torpedo: { key: 'torpedo' },
  siege_torpedo_mk2: { key: 'torpedo' },
  torpedo_salvo: { key: 'torpedo' },
  siege_railgun: { key: 'siegeRail' },
  death_ray: { key: 'deathRay' }
};

// Barwy błysku wylotowego — przeniesione z `muzzleColor` builderów 3D.
const MUZZLE_COLOR = {
  vulcan: '#ffaa00', helios: '#ff003c', tempest: '#00ccff', armata: '#ff5500',
  beam: '#00ffcc', goliath: '#ff6600', plasmaGatling: '#00ffff', yamato: '#00ffff',
  autocannon: '#ffcc8a', ciws: '#8cffd0', flak: '#ffc258', laserPD: '#6ec8ff',
  rocket: '#ffbb77', torpedo: '#ff4444', hexlance: '#d0eaff', siegeRail: '#aaffff', lance: '#ff00ff', deathRay: '#46ff8c'
};

export function normalizeWeaponFxKey(weaponId) {
  const id = String(weaponId || '').toLowerCase();
  if (id.startsWith('mars_') && FX_PROFILE[id]) return FX_PROFILE[id].key;
  if (id === 'pirate_fang' || id === 'pirate_ripper') return FX_PROFILE[id].key;
  if (!id) return '';
  if (id.includes('vulcan')) return 'vulcan';
  if (id.includes('helios')) return 'helios';
  // Po helios: 'helios_lance_l' (Helios Lance) to nie Lanca klasy snajperskiej.
  if (id.includes('lance_rail')) return 'lance';
  if (id.includes('tempest') || id === 'railgun_mk1' || id === 'railgun_mk2') return 'tempest';
  if (id.includes('armata') || id.includes('heavy_cannon')) return 'armata';
  if (id.includes('beam_continuous') || id.includes('beam_pulse')) return 'beam';
  if (id.includes('special_goliath')) return 'goliath';
  if (id.includes('special_plasma')) return 'plasmaGatling';
  if (id.includes('heavy_auto')) return 'autocannon';
  if (id.includes('ciws')) return 'ciws';
  if (id.includes('flak')) return 'flak';
  if (id.includes('laser_pd')) return 'laserPD';
  if (id.includes('fast_missile_rack')) return 'rocket';
  if (id.includes('supernova_missile')) return 'torpedo';
  if (id.includes('missile_rack')) return 'rocket';
  if (id.includes('siege_torpedo')) return 'torpedo';
  if (id.includes('torpedo_salvo')) return 'torpedo';
  if (id.includes('hexlance')) return 'hexlance';
  if (id.includes('siege_railgun')) return 'siegeRail';
  if (id.includes('death_ray')) return 'deathRay';
  if (id.includes('special_valkyrie')) return 'tempest';
  if (id.includes('special_yamato')) return 'yamato';
  return id;
}

function fxKeyFor(weaponId) {
  const id = String(weaponId || '').toLowerCase();
  const direct = FX_PROFILE[id];
  return direct ? direct.key : normalizeWeaponFxKey(id);
}

// ── Stan ────────────────────────────────────────────────────────────────────

// Rekordy widocznych wieżyczek zbierane w `sync`, konsumowane przez partię wież 3D i efekty broni.
// Pula obiektów: w bitwie idzie ich kilkaset na klatkę, nie chcemy alokacji.
const frameRecords = [];
let frameCount = 0;

// Stan odrzutu przeżywa klatki, więc trzyma się per encja per hardpoint.
const recoilByEntity = new WeakMap();

// Stabilny numer encji — pozwala złożyć tekstowy klucz wieżyczki, po którym
// wiązka ciągła odnajduje swoją lufę w kolejnych klatkach.
const entitySerials = new WeakMap();
let nextEntitySerial = 1;

function entitySerial(entity) {
  let n = entitySerials.get(entity);
  if (n === undefined) {
    n = nextEntitySerial++;
    entitySerials.set(entity, n);
  }
  return n;
}

// Indeks klucz → rekord, przebudowywany co klatkę razem z buforem rekordów.
const recordsByKey = new Map();

// Indeks encja → jej rekordy tej klatki. triggerShot/findTurretKey z podanym
// strzelcem przechodzą tylko jego wieżyczki zamiast wszystkich na ekranie
// (strzał w bitwie był O(wieżyczki w kadrze)). Tablice rekordów są z puli
// i żyją między klatkami — beginFrame zeruje tylko ich długość.
const recordsByEntity = new Map();
const entityRecordLists = [];
let entityRecordListCount = 0;

// Ostatnia encja i jej lista: sync() zbiera wieżyczki encja po encji, więc kolejne rekordy tej samej encji
// nie pytają mapy (w bitwie ~1500 wieżyczek na klatkę).
let lastIndexedEntity = null;
let lastIndexedList = null;

function resetEntityRecordIndex() {
  for (let i = 0; i < entityRecordListCount; i++) entityRecordLists[i].length = 0;
  entityRecordListCount = 0;
  recordsByEntity.clear();
  lastIndexedEntity = null;
  lastIndexedList = null;
}

function indexRecordForEntity(entity, rec) {
  if (entity === lastIndexedEntity && lastIndexedList !== null) {
    lastIndexedList.push(rec);
    return;
  }
  let list = recordsByEntity.get(entity);
  if (!list) {
    list = entityRecordLists[entityRecordListCount];
    if (!list) list = entityRecordLists[entityRecordListCount] = [];
    entityRecordListCount++;
    recordsByEntity.set(entity, list);
  }
  lastIndexedEntity = entity;
  lastIndexedList = list;
  list.push(rec);
}

// Wynik triggerShot — jeden obiekt, ważny do następnego wywołania (wołający
// czyta go od razu: błysk, odrzut, wstrząs). `entity` = kadłub z wieżyczką,
// z którego błysk bierze prędkość (nośnik); wołający nie zatrzymuje referencji.
// recoil / shake — odrzut zadany wieżyczce i wstrząs strzału z danych broni (18-D).
const _shotResult = { x: 0, y: 0, angle: 0, scale: 1, color: '#b8d7ff', shake: 0, recoil: 0, entity: null };

function getRecoilState(entity, uid) {
  let perEntity = recoilByEntity.get(entity);
  if (!perEntity) {
    perEntity = new Map();
    recoilByEntity.set(entity, perEntity);
  }
  let st = perEntity.get(uid);
  if (!st) {
    st = { housing: 0, barrel: 0, nextBarrel: 0, flash: 0 };
    perEntity.set(uid, st);
  }
  return st;
}

function pushRecord(entity, keys, info, wx, wy, ang, scale, ready) {
  let rec = frameRecords[frameCount];
  if (!rec) {
    rec = { entity: null, uid: '', key: '', spec: null, fxKey: '', weaponId: '', recoil: 0, shake: 0, wx: 0, wy: 0, ang: 0, scale: 1, state: null, ready: 0 };
    frameRecords[frameCount] = rec;
  }
  // Kod lampki gotowości (TURRET_LAMP, src/data/turretReadyLamp.js) — rekord TURRET migawki, pole READY.
  rec.ready = ready | 0;
  frameCount++;
  rec.entity = entity;
  rec.uid = keys.uid;
  rec.key = keys.key;
  recordsByKey.set(rec.key, rec);
  indexRecordForEntity(entity, rec);
  rec.spec = info.spec;
  rec.fxKey = info.fxKey;
  rec.weaponId = info.weaponId;
  rec.recoil = info.recoil;
  rec.shake = info.shake;
  rec.wx = wx;
  rec.wy = wy;
  rec.ang = ang;
  rec.scale = scale;
  rec.state = keys.state || (keys.state = getRecoilState(entity, keys.uid));
  return rec;
}

function weaponScale(size, category) {
  const base = SCALE_BY_SIZE[String(size || '').trim()] || SCALE_BY_SIZE.M;
  const trim = CATEGORY_TRIM[String(category || '').toLowerCase()] || CATEGORY_TRIM.default;
  return base * trim;
}

// Hangary i broń BUILT-IN nie dostają wieżyczki — i to jest decyzja, nie brak.
// Built-in (Hexlance) jest WTOPIONA W KADŁUB: lufa to centralny kil na spricie
// Atlasa, więc dorysowanie sylwetki nałożyłoby działo na działo. `sync()` z tego
// samego powodu nie wylicza grupy `builtin` gracza, a błysk wylotowy i odrzut robi
// sobie sama superweapon.js (getMuzzlePos + własne cząstki). Nie „naprawiać" tego
// przez zdjęcie filtra — najpierw trzeba przesunąć hardpoint poza kil.
// Wyjątek z danych: `builtinTurret: true` — broń wbudowana Z WŁASNĄ WIEŻĄ (promień
// śmierci Colossusa, 2026-10-20: wieża na dziobie, NPC — autoWeapons grupy `builtin`).
export function shouldRenderTurret(def) {
  if (!def) return false;
  const mountType = String(def.mountType || '').toLowerCase();
  if (mountType === 'hangar') return false;
  if (mountType === 'builtin') return def.builtinTurret === true;
  return true;
}

// ── Cache per broń i per slot ───────────────────────────────────────────────
// sync() leci co klatkę dla każdej encji w pudle cullingu hexShips3D. Dawniej
// KAŻDA wieżyczka składała uid (`npc_wep_3_…`) i klucz rekordu z konkatenacji,
// a resolveSpec / fxKeyFor / weaponScale / shouldRenderTurret robiły
// toLowerCase + serię includes — przy 200 okrętach ~15 000 stringów na klatkę,
// także przy dalekim zoomie, gdzie wież i tak nie widać. Definicja broni
// i slot są stabilne, więc liczymy to raz. WeakMap zamiast pól na obiektach
// gry: loadout gracza jest zapisywany. Odrzut i wstrząs — z danych broni (18-D).
const defInfoCache = new WeakMap();

function getDefInfo(def) {
  let info = defInfoCache.get(def);
  if (info === undefined || info.id !== def.id || info.category !== def.category
    || info.size !== def.size || info.mountType !== def.mountType
    || info.recoilSrc !== def.recoil || info.shakeSrc !== def.shake) {
    info = {
      id: def.id,
      category: def.category,
      size: def.size,
      mountType: def.mountType,
      recoilSrc: def.recoil,
      shakeSrc: def.shake,
      renders: shouldRenderTurret(def),
      spec: resolveSpec(def.id, def.category),
      fxKey: fxKeyFor(def.id),
      weaponId: String(def.id || ''),
      recoil: weaponRecoil(def),
      shake: weaponShake(def),
      scale: weaponScale(def.size, def.category)
    };
    defInfoCache.set(def, info);
  }
  return info;
}

const slotKeyCache = new WeakMap();

// uid slotu (`<prefix>_<indeks>_<id broni>`) i klucz rekordu `<serial>|<uid>` —
// ten sam format co dawniej, bo po nim wiązka ciągła odnajduje swoją lufę.
function getSlotKeys(slot, entity, prefix, index, def) {
  let keys = slotKeyCache.get(slot);
  if (keys === undefined || keys.entity !== entity || keys.index !== index
    || keys.prefix !== prefix || keys.def !== def) {
    const uid = `${prefix}_${index}_${def.id || def.category || 'x'}`;
    keys = { entity, index, prefix, def, uid, key: entitySerial(entity) + '|' + uid, state: null };
    slotKeyCache.set(slot, keys);
  }
  return keys;
}

// Parametry bieżącej encji dla emitTurret — moduł zamiast domknięcia tworzonego
// w każdym sync().
const _emit = { entity: null, localX: 1, localY: 1, tierScale: 1, cosA: 1, sinA: 0, shipEx: 0, shipEy: 0, shipScale: 1, renderScale: 1, powered: true };

function writeEntityLocalScale(entity, out) {
  const sxRaw = Number(entity?.__hardpointScaleX);
  const syRaw = Number(entity?.__hardpointScaleY);
  const uniformRaw = Number(entity?.__hardpointScale);
  const uniform = Number.isFinite(uniformRaw) && uniformRaw > 0 ? uniformRaw : 1;
  out.localX = Number.isFinite(sxRaw) && sxRaw > 0 ? sxRaw : uniform;
  out.localY = Number.isFinite(syRaw) && syRaw > 0 ? syRaw : uniform;
}

function emitTurret(slot, prefix, index, def, info, localX, localY, angle, useHardpointScale, ready) {
  const f = _emit;
  const entity = f.entity;
  const psx = useHardpointScale ? f.localX : (entity.isPlayer ? 1 : f.shipScale);
  const psy = useHardpointScale ? f.localY : (entity.isPlayer ? 1 : f.shipScale);
  const lx = (Number(localX) || 0) * psx * f.renderScale;
  const ly = (Number(localY) || 0) * psy * f.renderScale;
  const wx = f.shipEx + lx * f.cosA - ly * f.sinA;
  const wy = f.shipEy + lx * f.sinA + ly * f.cosA;
  const scale = info.spec.fixedScale ?? info.scale * f.tierScale;
  pushRecord(entity, getSlotKeys(slot, entity, prefix, index, def), info, wx, wy, angle, scale * f.renderScale, ready);
}

// ── Lampki gotowości (src/data/turretReadyLamp.js) ───────────────────────────────────────────────────────────
// Grupy gniazd gracza → pole przeładowania na gnieździe: działa główne `hp.fcCd` (kierowanie ogniem), specjalne
// `hp.specialCd`, wyrzutnie i torpedy `hp.missileCd`, obrona punktowa `ship.ciws[i].cd` (ciwsStep).
const PLAYER_CD_MAIN = 0, PLAYER_CD_SPECIAL = 1, PLAYER_CD_MISSILE = 2;

/** Kod lampki wieży NPC z wpisu `autoWeapons` (src/ai/capitalAI.js: `cd`, `ammo`, `charge`, `hpOffset`). */
export function npcTurretLampCode(w, powered) {
  if (!powered) return TURRET_LAMP.DARK;
  const charging = !!(w.charge && w.charge.charge >= 0);
  return turretLampCode(true, !!w.hpOffset?.destroyed, w.ammo, Number(w.cd) || 0, Number(w.def?.cooldown) || 2.0, charging);
}

/** Kod lampki wieży gracza z gniazda (`slot.hp`, `slot.weapon`); `left` — sekundy do końca przeładowania. */
export function playerTurretLampCode(entity, slot, left, powered, withCharge) {
  if (!powered) return TURRET_LAMP.DARK;
  const hp = slot.hp;
  let charging = false;
  if (withCharge && hp && !hp.destroyed) {
    const ch = getMountedWeaponAim(entity, slot).charge;
    charging = !!(ch && ch.charge >= 0);
  }
  return turretLampCode(true, !!hp?.destroyed, hp?.ammo, left, Number(slot.weapon?.cooldown) || 0, charging);
}

function emitPlayerTurretList(list, prefix, aimAlpha, cdKind) {
  const entity = _emit.entity;
  const powered = _emit.powered;
  for (let i = 0; i < list.length; i++) {
    const slot = list[i];
    const def = slot?.weapon;
    if (!def) continue;
    const info = getDefInfo(def);
    if (!info.renders) continue;
    const hp = slot.hp?.pos || slot.hp;
    if (!hp) continue;
    const h = slot.hp;
    const left = cdKind === PLAYER_CD_MAIN ? Number(h.fcCd) || 0
      : cdKind === PLAYER_CD_SPECIAL ? Number(h.specialCd) || 0 : Number(h.missileCd) || 0;
    emitTurret(slot, prefix, i, def, info, hp.x ?? 0, hp.y ?? 0,
      mountedWeaponRenderAngle(entity, slot, aimAlpha), false,
      playerTurretLampCode(entity, slot, left, powered && mountPowered(entity, h), cdKind !== PLAYER_CD_MISSILE));
  }
}

let lastFxTimeSec = 0;
const _syncEntities = [];

export const Turret2D = {
  enabled: true,

  /** Sylwetka dla danej broni — wystawione dla testów i podglądu w konsoli. */
  resolveSpec,

  /** Rekordy wieżyczek encji z tej klatki (tablica z puli — tylko do odczytu w tej klatce) albo null. */
  recordsFor(entity) {
    return recordsByEntity.get(entity) || null;
  },

  // Pure geometry lookup: usable by simulation even offscreen or with VFX off.
  // The caller owns out; no render records, interpolation or recoil affect it.
  writeMuzzleOffset(entity, def, barrelIndex, out) {
    const spec = resolveSpec(def.id, def.category);
    const tier = getEntityWeaponTier(entity);
    const scale = spec.fixedScale ?? weaponScale(def.size, def.category) * (WEAPON_TIER_SCALE[tier] || WEAPON_TIER_SCALE.Capital).turret;
    const muzzle = spec.m[Math.max(0, barrelIndex | 0) % spec.m.length];
    out.x = muzzle[0] * scale;
    out.y = muzzle[1] * scale;
    return out;
  },

  beginFrame() {
    frameCount = 0;
    recordsByKey.clear();
    resetEntityRecordIndex();
    const timeSec = (typeof performance !== 'undefined') ? performance.now() / 1000 : 0;
    const dt = lastFxTimeSec > 0 ? Math.max(0.001, Math.min(0.05, timeSec - lastFxTimeSec)) : (1 / 60);
    lastFxTimeSec = timeSec;
    this._dt = dt;
  },

  _dt: 1 / 60,

  /**
   * Rekordy klatki po stronie GRY (RW-26, docs/PLAN-render-worker.md): raz na klatkę renderu PRZED
   * updateHexShips3D (i przed pakowaniem migawki) — encje w pudle rysowania (te same co kadłuby 3D:
   * src/render/drawBox.js), poza z `poseOf(e)` (interpolowana poza gracza) albo z encji, potem wygaszanie
   * odrzutu. o: { cull, zoom, hidden(e) — ukryta (mgła wojny), poseOf(e) → { x, y, angle } | null, enabled }.
   */
  syncFrame(entities, o) {
    this.enabled = o?.enabled !== false;
    this.beginFrame();
    const zoom = Math.max(0.0001, Number(o?.zoom) || 1);
    const list = collectDrawBoxEntities(entities, o?.cull || null, zoom, o?.hidden || null, _syncEntities);
    const poseOf = typeof o?.poseOf === 'function' ? o.poseOf : null;
    for (let i = 0; i < list.length; i++) {
      const entity = list[i];
      const pose = poseOf ? poseOf(entity) : null;
      this.sync(entity, pose ? pose.x : getEntityPosX(entity), pose ? pose.y : getEntityPosY(entity),
        pose ? pose.angle : (entity.angle || 0), getEntityScale(entity));
    }
    list.length = 0;
    // Wygaszanie odrzutu — raz na klatkę.
    this.update();
    return frameCount;
  },

  /**
   * Odrzut wieży za strzał z szyny strzałów (strona gry, RW-26 — słuchacz WeaponShotBus w index.html): ta sama
   * wieża i lufa, którą efekt wylotu (WeaponFx, `shotMuzzle`) bierze na błysk. Wiązka ciągła odrzutu nie daje.
   */
  recoilForShot(detail) {
    if (!detail) return null;
    if (detail.isBeam && detail.beam && (detail.beam.kind || detail.beamMode || detail.beam.mode) === 'continuous') return null;
    const x = Number(detail.x); const y = Number(detail.y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
    return this.recoilAt(detail.weaponId, x, y, detail.shooter || null);
  },

  /** Odrzut wieży broni `weaponId` strzelca przy punkcie wylotu (strona gry — także PD gracza spoza szyny). */
  recoilAt(weaponId, x, y, shooter = null) {
    return this.triggerShot(normalizeWeaponFxKey(weaponId), x, y, shooter);
  },

  /**
   * Zbiera wieżyczki jednej encji do bufora klatki. Wywoływane z hexShips3D
   * dla widocznych encji, z pozycją i kątem już zinterpolowanymi.
   */
  sync(entity, shipEx, shipEy, shipAngle, shipScale) {
    if (!this.enabled || !entity) return;
    // Taktyczna nakładka CIC zasłania świat — wieżyczek nie ma po co liczyć.
    // Sięgamy przez window, bo cicDisplay.js dotyka DOM już przy imporcie, a ten
    // moduł ma zostać czysty (test node importuje go bez przeglądarki).
    if (typeof window !== 'undefined' && window.CICDisplay?.active) return;

    // Fregata zwiadu w luku Atlasa (src/3d/cargo/scoutBay3D.js): wieże ukryte przy zamkniętych wrotach,
    // w luku mniejsze (`__renderScale` — skala obrazu okrętu wokół jego środka).
    if (entity.__turretsHidden === true) return;
    const f = _emit;
    f.entity = entity;
    const rs = Number(entity.__renderScale);
    f.renderScale = rs > 0 ? rs : 1;
    writeEntityLocalScale(entity, f);
    const tier = getEntityWeaponTier(entity);
    f.tierScale = (WEAPON_TIER_SCALE[tier] || WEAPON_TIER_SCALE.Capital).turret;
    f.cosA = Math.cos(shipAngle);
    f.sinA = Math.sin(shipAngle);
    f.shipEx = shipEx;
    f.shipEy = shipEy;
    f.shipScale = shipScale;
    // Wyłączony okręt (stan zasilania, src/game/shipPower.js): lampki gotowości gasną, akcenty wież przygasają.
    f.powered = shipPowerOn(entity);

    if (entity.autoWeapons) {
      for (let i = 0; i < entity.autoWeapons.length; i++) {
        const w = entity.autoWeapons[i];
        const def = w?.def;
        if (!def || !w.hpOffset || w.hpOffset.x == null || w.hpOffset.y == null) continue;
        const info = getDefInfo(def);
        if (!info.renders) continue;
        emitTurret(
          w,
          'npc_wep',
          i,
          def,
          info,
          w.hpOffset.x,
          w.hpOffset.y,
          w.visualAngle !== undefined ? w.visualAngle : shipAngle,
          true,
          npcTurretLampCode(w, f.powered && mountPowered(entity, w.hpOffset))
        );
      }
      return;
    }

    if (!entity.isPlayer || !entity.weapons) return;

    const interp = (typeof window !== 'undefined' && entity === window.ship && window.__interpShipTurretAngles)
      ? window.__interpShipTurretAngles
      : null;
    const aimAlpha = (typeof window !== 'undefined' && Number.isFinite(window.__weaponAimAlpha))
      ? window.__weaponAimAlpha : 1;
    const ciwsInterp = Array.isArray(interp?.ciws) ? interp.ciws : null;

    emitPlayerTurretList(entity.weapons.main || [], 'p_main', aimAlpha, PLAYER_CD_MAIN);

    const auxes = entity.weapons.aux || [];
    for (let i = 0; i < auxes.length; i++) {
      const slot = auxes[i];
      const def = slot?.weapon;
      if (!def) continue;
      const info = getDefInfo(def);
      if (!info.renders) continue;
      const c = entity.ciws?.[i];
      const hp = slot.hp?.pos || slot.hp;
      const interpAngle = ciwsInterp?.[i];
      emitTurret(
        slot,
        'p_aux',
        i,
        def,
        info,
        hp?.x ?? c?.offset?.x ?? 0,
        hp?.y ?? c?.offset?.y ?? 0,
        Number.isFinite(interpAngle) ? interpAngle : (c?.angle !== undefined ? c.angle : shipAngle),
        false,
        playerTurretLampCode(entity, slot, Number(c?.cd) || 0, f.powered && mountPowered(entity, slot?.hp), false)
      );
    }

    emitPlayerTurretList(entity.weapons.missile || [], 'p_missile', aimAlpha, PLAYER_CD_MISSILE);
    emitPlayerTurretList(entity.weapons.special || [], 'p_special', aimAlpha, PLAYER_CD_SPECIAL);
    emitPlayerTurretList(entity.weapons.special_missile || [], 'p_special_missile', aimAlpha, PLAYER_CD_MISSILE);
    // Grupy `builtin` i `hangar` celowo nie ma na liście — patrz shouldRenderTurret().
  },

  /**
   * Znajduje wieżyczkę, która oddała strzał (najbliższy punkt wylotowy do
   * podanego punktu w świecie), zadaje jej odrzut i zwraca dane dla błysku 3D.
   * Zwraca null, gdy żadna wieżyczka nie jest w tej klatce widoczna.
   *
   * `owner` = encja, która strzeliła — szukamy WYŁĄCZNIE na jej kadłubie.
   * Myśliwiec nie ma wieżyczek, więc jego strzał nie dostaje cudzego błysku.
   * Dawniej wygrywała najbliższa wieżyczka tego typu bez limitu odległości:
   * dogfight 30 km dalej odpalał błyski i odrzut na CIWS-ach Atlasa, a każdy
   * strzał dokładał wstrząs kamery.
   */
  triggerShot(weaponKey, shotX, shotY, owner = null) {
    return this._shot(weaponKey, shotX, shotY, owner, true);
  },

  /**
   * Jak triggerShot, ale BEZ odrzutu — tylko wylot (efekt wylotu WeaponFx; odrzut zadaje strona gry:
   * recoilForShot / triggerShot). Wynik — ten sam obiekt co triggerShot.
   */
  shotMuzzle(weaponKey, shotX, shotY, owner = null) {
    return this._shot(weaponKey, shotX, shotY, owner, false);
  },

  _shot(weaponKey, shotX, shotY, owner, recoil) {
    if (!this.enabled || frameCount === 0) return null;

    let best = null;
    let bestDistSq = Infinity;
    let bestMuzzle = 0;

    // Ze strzelcem: tylko jego rekordy (indeks per encja); bez — wszystkie.
    const records = owner ? recordsByEntity.get(owner) : frameRecords;
    if (!records) return null;
    const count = owner ? records.length : frameCount;
    for (let i = 0; i < count; i++) {
      const rec = records[i];
      if (owner && rec.entity !== owner) continue;
      if (weaponKey && rec.fxKey !== weaponKey) continue;
      const limitSq = owner ? Infinity : ownerlessSnapSq(rec);
      const muzzles = rec.spec.m;
      const cosA = Math.cos(rec.ang);
      const sinA = Math.sin(rec.ang);
      for (let m = 0; m < muzzles.length; m++) {
        const mx = muzzles[m][0] * rec.scale;
        const my = muzzles[m][1] * rec.scale;
        const wx = rec.wx + mx * cosA - my * sinA;
        const wy = rec.wy + mx * sinA + my * cosA;
        const dx = wx - shotX;
        const dy = wy - shotY;
        const d2 = dx * dx + dy * dy;
        if (d2 < bestDistSq && d2 <= limitSq) {
          bestDistSq = d2;
          best = rec;
          bestMuzzle = m;
        }
      }
    }

    if (!best) return null;

    // Odrzut i wstrząs z danych broni (rekord niesie je z getDefInfo — src/game/weaponFeel.js).
    const st = best.state;
    const kick = Math.max(0.1, best.recoil);
    if (recoil) {
      st.housing = Math.min(st.housing + kick * 0.4, kick * 3.0);
      st.barrel = Math.max(st.barrel, kick);
    }

    // Punkt wylotowy wybieramy cyklicznie, jeśli broń ma kilka luf, ale ten
    // najbliższy strzałowi ma pierwszeństwo — pociski wychodzą z właściwej lufy.
    const muzzles = best.spec.m;
    const idx = muzzles.length > 1 ? bestMuzzle : 0;
    if (recoil) st.nextBarrel = (idx + 1) % Math.max(1, muzzles.length);

    const cosA = Math.cos(best.ang);
    const sinA = Math.sin(best.ang);
    // Błysk przesuwamy lekko PRZED wylot (z czasów wieżyczek kanwy, które leżały nad warstwą WebGL; zostaje —
    // przesunięcie efektów wylotu bez zmian), więc
    // płomień wyśrodkowany na wylocie byłby do połowy przykryty lufą.
    const forward = best.spec.r * 0.06 + 3;
    const mx = muzzles[idx][0] * best.scale + forward;
    const my = muzzles[idx][1] * best.scale;

    const out = _shotResult;
    out.x = best.wx + mx * cosA - my * sinA;
    out.y = best.wy + mx * sinA + my * cosA;
    out.angle = best.ang;
    out.scale = best.scale;
    out.color = MUZZLE_COLOR[best.fxKey] || '#b8d7ff';
    out.shake = Math.max(0, best.shake);
    out.recoil = kick;
    out.entity = best.entity || null;
    return out;
  },

  /**
   * Uchwyt do wieżyczki najbliższej podanemu punktowi. Zwracany klucz jest
   * stabilny między klatkami (numer encji + uid hardpointu), więc wiązka ciągła
   * może po nim odnajdywać swoją lufę, dopóki wieżyczka jest widoczna.
   * Format: `<serial>|<uid>#<indeks lufy>`.
   * `owner` jak w triggerShot: wiązka strzelca bez wieżyczek nie przykleja się
   * do cudzej lufy.
   */
  findTurretKey(x, y, weaponKey = '', owner = null) {
    if (!this.enabled || frameCount === 0) return null;
    let bestKey = null;
    let bestDistSq = Infinity;

    const records = owner ? recordsByEntity.get(owner) : frameRecords;
    if (!records) return null;
    const count = owner ? records.length : frameCount;
    for (let i = 0; i < count; i++) {
      const rec = records[i];
      if (owner && rec.entity !== owner) continue;
      if (weaponKey && rec.fxKey !== weaponKey) continue;
      const limitSq = owner ? Infinity : ownerlessSnapSq(rec);
      const muzzles = rec.spec.m;
      const cosA = Math.cos(rec.ang);
      const sinA = Math.sin(rec.ang);
      for (let m = 0; m < muzzles.length; m++) {
        const mx = muzzles[m][0] * rec.scale;
        const my = muzzles[m][1] * rec.scale;
        const dx = rec.wx + mx * cosA - my * sinA - x;
        const dy = rec.wy + mx * sinA + my * cosA - y;
        const d2 = dx * dx + dy * dy;
        if (d2 < bestDistSq && d2 <= limitSq) {
          bestDistSq = d2;
          bestKey = rec.key + '#' + m;
        }
      }
    }
    return bestKey;
  },

  /**
   * Jak findTurretKey, ale bez składania napisu (efekty broni co zdarzenie wiązki — zadanie 17):
   * out.key = klucz rekordu (napis już istniejący w rekordzie), out.muzzle = indeks lufy.
   * Zwraca out albo null.
   */
  findTurretSlot(x, y, weaponKey = '', owner = null, out) {
    if (!this.enabled || frameCount === 0 || !out) return null;
    let bestRec = null;
    let bestMuzzle = 0;
    let bestDistSq = Infinity;
    const records = owner ? recordsByEntity.get(owner) : frameRecords;
    if (!records) return null;
    const count = owner ? records.length : frameCount;
    for (let i = 0; i < count; i++) {
      const rec = records[i];
      if (owner && rec.entity !== owner) continue;
      if (weaponKey && rec.fxKey !== weaponKey) continue;
      const limitSq = owner ? Infinity : ownerlessSnapSq(rec);
      const muzzles = rec.spec.m;
      const cosA = Math.cos(rec.ang);
      const sinA = Math.sin(rec.ang);
      for (let m = 0; m < muzzles.length; m++) {
        const mx = muzzles[m][0] * rec.scale;
        const my = muzzles[m][1] * rec.scale;
        const dx = rec.wx + mx * cosA - my * sinA - x;
        const dy = rec.wy + mx * sinA + my * cosA - y;
        const d2 = dx * dx + dy * dy;
        if (d2 < bestDistSq && d2 <= limitSq) {
          bestDistSq = d2;
          bestRec = rec;
          bestMuzzle = m;
        }
      }
    }
    if (!bestRec) return null;
    out.key = bestRec.key;
    out.muzzle = bestMuzzle;
    return out;
  },

  /**
   * Lufa dla klucza rekordu i indeksu z `findTurretSlot`, w tej klatce, do `out` (x, y — wylot
   * przesunięty lekko przed lufę jak w triggerShot, angle, scale). Bez alokacji. false, gdy
   * wieżyczka zniknęła (encja martwa, kamera odjechała, CIC).
   */
  resolveMuzzleSlot(key, muzzle, out) {
    if (!key || frameCount === 0 || !out) return false;
    const rec = recordsByKey.get(key);
    if (!rec) return false;
    const muzzles = rec.spec.m;
    const idx = Math.min(Math.max(0, muzzle | 0), muzzles.length - 1);
    const cosA = Math.cos(rec.ang);
    const sinA = Math.sin(rec.ang);
    const forward = rec.spec.r * 0.06 + 3;
    const mx = muzzles[idx][0] * rec.scale + forward;
    const my = muzzles[idx][1] * rec.scale;
    out.x = rec.wx + mx * cosA - my * sinA;
    out.y = rec.wy + mx * sinA + my * cosA;
    out.angle = rec.ang;
    out.scale = rec.scale;
    return true;
  },

  /** Skala wieżyczki broni na kadłubie encji (efekt strzelca bez rekordu wieżyczki). */
  turretScaleFor(def, entity) {
    if (!def) return 1;
    const tier = entity ? getEntityWeaponTier(entity) : 'Capital';
    return getDefInfo(def).spec.fixedScale ?? weaponScale(def.size, def.category) * (WEAPON_TIER_SCALE[tier] || WEAPON_TIER_SCALE.Capital).turret;
  },

  /**
   * Pozycja lufy dla klucza z `findTurretKey`, w tej klatce.
   * null, gdy wieżyczka zniknęła (encja martwa, kamera odjechała, CIC).
   */
  resolveMuzzle(turretKey) {
    if (!turretKey || frameCount === 0) return null;
    const hashAt = turretKey.lastIndexOf('#');
    if (hashAt < 0) return null;
    const rec = recordsByKey.get(turretKey.slice(0, hashAt));
    if (!rec) return null;
    const muzzles = rec.spec.m;
    const idx = Math.min(Math.max(0, Number(turretKey.slice(hashAt + 1)) || 0), muzzles.length - 1);
    const cosA = Math.cos(rec.ang);
    const sinA = Math.sin(rec.ang);
    const mx = muzzles[idx][0] * rec.scale;
    const my = muzzles[idx][1] * rec.scale;
    return {
      x: rec.wx + mx * cosA - my * sinA,
      y: rec.wy + mx * sinA + my * cosA
    };
  },

  /** Wygaszanie odrzutu. Wołane raz na klatkę, przed rysowaniem. */
  update(dt) {
    const step = Number.isFinite(dt) && dt > 0 ? Math.min(0.05, dt) : this._dt;
    for (let i = 0; i < frameCount; i++) {
      const st = frameRecords[i].state;
      if (!st) continue;
      if (st.housing > 0) st.housing = Math.max(0, st.housing - st.housing * 10 * step);
      if (st.barrel > 0) st.barrel = Math.max(0, st.barrel - st.barrel * 15 * step);
    }
  },

  /** Liczba wieżyczek zebranych w tej klatce (dla perf HUD). */
  get frameCount() { return frameCount; },

  /** i-ty rekord tej klatki (0 ≤ i < frameCount; tylko do odczytu w tej klatce) — podgląd kanwy, narzędzia. */
  recordAt(i) {
    return i >= 0 && i < frameCount ? frameRecords[i] : null;
  },

  clear() {
    frameCount = 0;
    frameRecords.length = 0;
    recordsByKey.clear();
    resetEntityRecordIndex();
  }
};

if (typeof window !== 'undefined') window.Turret2D = Turret2D;

export { SPECS as TURRET_SPECS };
