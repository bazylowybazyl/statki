// ============================================================
// NOWA GRA — DANE KOKPITU (moduł czysty: bez three, DOM i okna). Składa trzy obiekty wejścia `CockpitUI.update(ship,
// systems, environment)` z encji gracza (`encje.js`) i stanu modułów (napęd `window.__gra.naped`, walka
// `window.__gra.walka` — opcjonalne: brak nie psuje kokpitu) oraz teksty odczytów spoza klastra starej gry.
// Obraz (DOM): `kokpit.js`.
// ============================================================
import { PION } from '../../okrety-szkielet/lot.js';
import { kursNawigacyjny } from '../uklad.js';
import { opisEncji, afiliacja, odleglosc3D } from './encje.js';

/** v_max Atlasa w zwykłym locie [j/s] (łuk prędkości; `KAMERA_GRY.maxSpeed`). */
export const V_MAX_LOTU = 700;
export const NAZWY_BRONI = Object.freeze({ lekka: 'TEMPEST', ciezka: 'YAMATO L', rakieta: 'RAKIETA' });
export const SLOT_BRONI = Object.freeze({ main: 'lekka', special: 'ciezka', missile: 'rakieta' });
export const UKRYTE_SLOTY = new Set(['4', '5', '6', 'F', 'Z', 'R']);

export const znak = (v) => (v > 0 ? `+${v}` : v < 0 ? `−${-v}` : '0');

/**
 * Wejście kokpitu (czyste; obiekty trwałe `d`). we = { gracz (encja interfejsu), bron ('lekka'|…), kamera ('zablokowana'|'wolna'|'powrot'),
 * skaner, namiar, radar (feed), naped (stan modułu napędu albo null), walka (stan modułu walki albo null), lokacja }.
 */
export function daneKokpitu(we, d = utworzDaneKokpitu()) {
  const g = we.gracz;
  const s = d.ship, sys = d.sys, env = d.env;
  if (g) {
    s.vel.x = g.vx; s.vel.y = g.vy;
    s.hull.val = g.hull.val; s.hull.max = g.hull.max;
    s.shield.val = g.plyty; s.shield.max = Math.max(1, g.plytyMax);
  }
  const vmax = Number(we.naped?.vMax) > 0 ? Number(we.naped.vMax) : V_MAX_LOTU;
  sys.driveModeMaxSpeed = vmax;
  sys.driveSpeedLimit = 0;
  sys.driveRpm = g ? Math.min(1, Math.abs(g.vz) / PION.maks) : 0;
  sys.warpState = we.naped?.warp ? (we.naped.warp === true ? 'active' : String(we.naped.warp)) : 'idle';
  env.locationName = we.naped?.lokacja || we.lokacja || 'Przestrzeń międzyplanetarna';
  env.radar = we.radar || null;
  env.target = we.namiar ? we.namiar.cel : null;
  env.lockedTargets = we.namiar ? we.namiar.zablokowane : [];
  env.scanSerial = we.skaner ? we.skaner.numer : 0;
  env.boostActive = !!we.dopalacz;
  // broń: grupy modułu walki (gdy są) albo broń w ręku kroku 1
  const wh = env.weaponHud;
  for (const typ of ['main', 'special', 'missile']) {
    const st = wh[typ];
    const id = SLOT_BRONI[typ];
    const grupa = Array.isArray(we.walka?.grupy) ? we.walka.grupy.find((x) => x && (x.slot === typ || x.id === id)) : null;
    st.weapon = grupa ? (grupa.weapon || { name: String(grupa.nazwa || NAZWY_BRONI[id]) }) : { name: NAZWY_BRONI[id] };
    st.charge = grupa && Number.isFinite(grupa.gotowosc) ? grupa.gotowosc : 1;
    st.enabled = false;
    st.wReku = grupa ? !!grupa.wReku : we.bron === id;
  }
  d.linia = linieKokpitu(we, d.linia);
  return d;
}

export function utworzDaneKokpitu() {
  return {
    ship: { vel: { x: 0, y: 0 }, hull: { val: 1, max: 1 }, shield: { val: 1, max: 1 } },
    sys: { warpState: 'idle', driveMode: 'combat', driveGear: 1, driveGearCount: 1, driveRpm: 0, driveShiftCueIntensity: 0, driveShiftCueDanger: 0,
      driveAuto: false, roadLights: false, power: 2, powerLeft: 0, driveShiftBoost: false, driveSpeedLimit: 0, driveModeMaxSpeed: V_MAX_LOTU },
    env: { locationName: '', weaponHud: { main: {}, special: {}, missile: {}, builtin: null, special_missile: null }, radar: null, target: null,
      lockedTargets: [], scanSerial: 0, repairActive: false, repair: null, boostActive: false, hangar: null, shipSystem: null },
    linia: { kurs: '', wys: '', pion: '', kamera: '', czesci: '', naped: '' }
  };
}

/** Teksty odczytów spoza klastra starej gry (kurs, wysokość, pion, kamera, części, napęd). */
export function linieKokpitu(we, o) {
  const g = we.gracz;
  o.kurs = g ? `KURS ${String(Math.round(kursNawigacyjny(g.kurs)) % 360).padStart(3, '0')}°` : 'KURS ---';
  o.wys = g ? `${znak(Math.round(g.wys))}` : '0';
  o.pion = g ? `PION ${znak(Math.round(g.vz))} J/S` : '';
  o.kamera = we.kamera === 'wolna' ? 'KAMERA WOLNA' : 'KAMERA ZABLOKOWANA';
  o.czesci = g && g.czesci > 1 ? `CZĘŚCI ${g.czesci}` : '';
  o.naped = we.naped?.tryb ? String(we.naped.tryb).toUpperCase() : '';
  return o;
}

/** Opis celu dla karty (kształt `CockpitUI.describeTarget`) — z encji interfejsu. */
export function opisCelu(cel, gracz, namiar, out = {}) {
  const op = opisEncji(cel, {});
  const aff = afiliacja(cel);
  out.name = op.title;
  out.unitClass = cel.czesc ? 'CZĘŚĆ' : String(cel.klasa || 'okręt').toUpperCase() + (cel.isWreck ? ' · WRAK' : '');
  out.kind = aff === 'hostile' ? 'hostile' : aff === 'friendly' ? 'friendly' : 'neutral';
  out.distance = gracz ? odleglosc3D(gracz, cel) : 0;
  out.dz = gracz ? Math.round((cel.z || 0) - (gracz.z || 0)) : 0;
  out.hp = cel.hp; out.hpMax = cel.maxHp;
  out.shield = cel.plyty; out.shieldMax = cel.plytyMax;
  out.locked = !!namiar && namiar.cel === cel;
  return out;
}

