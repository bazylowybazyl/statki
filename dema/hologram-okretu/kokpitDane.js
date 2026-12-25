// ============================================================
// DANE KOKPITU SPRZED 2026-12-25 (tylko demo; moduł czysty: bez three, DOM i okna). Składa trzy obiekty wejścia `CockpitUI.update(ship,
// systems, environment)` z encji gracza (`encje.js`) i stanu modułów (napęd `window.__gra.naped`, walka
// `window.__gra.walka` — opcjonalne: brak nie psuje kokpitu) oraz teksty odczytów spoza klastra starej gry.
// Obraz (DOM): `kokpitGry.js`.
// ADAPTERY KROKÓW 2 i 3 (kształty z ich modułów — zmiana tam = zmiana tutaj i w teście `graInterfejs`):
//  - napęd: `naped.stan()` → migawka automatu (`src/okrety-szkielet/naped/automat.js`, `migawka()`): `{ tryb: 'bojowy' |
//    'warp' | 'hiper', warp: { state: 'idle' | 'charging' | 'active', speed, cruise… }, hiper: { state, speed, vmax, vcap… },
//    cel: { id, nazwa }, podroz: { cel: { x, y, z, nazwa, id } (układ FIZYKI), etap… } }` → `stanNapedu` (łuk prędkości,
//    kontrolka WARP, broń zimna w ładowaniu skoku, skoku i hipercruise, punkt celu podróży na radarze);
//  - walka: `walka.grupy()` → `[{ grupa: 1 | 2 | 3 | 4, nazwa, bron, wieze, zywe, gotowe, przeladowanieS, wRece }]`
//    (grupa 1 — działa, 2 — bateria główna, 3 — rakiety) → `stanWalki` (sloty 1 / 2 / 3 kokpitu).
// Oba adaptery piszą do obiektów trwałych (bez alokacji w rytmie kokpitu; napisy budowane tylko przy zmianie).
// ============================================================
import { PION } from '../../src/okrety-szkielet/lot.js';
import { powerHudLabel, powerStartupLeft, powerStateOf } from '../../src/game/shipPower.js';
import { engineHudLabel, engineRunning } from '../../src/game/engineIgnition.js';
import { kursNawigacyjny, fizykaNaGre } from '../../src/gra/uklad.js';
import { opisEncji, afiliacja, odleglosc3D } from '../../src/gra/interfejs/encje.js';

/** v_max Atlasa w zwykłym locie [j/s] (łuk prędkości; `KAMERA_GRY.maxSpeed`). */
export const V_MAX_LOTU = 700;
export const NAZWY_BRONI = Object.freeze({ lekka: 'TEMPEST', ciezka: 'YAMATO L', rakieta: 'RAKIETA' });
export const SLOT_BRONI = Object.freeze({ main: 'lekka', special: 'ciezka', missile: 'rakieta' });
/** Grupa broni kroku 3 → slot kokpitu (1 działa → main, 2 bateria główna → special, 3 rakiety → missile). */
export const SLOT_GRUPY = Object.freeze({ 1: 'main', 2: 'special', 3: 'missile' });
const SLOTY = Object.freeze(['main', 'special', 'missile']);
const NAPIS_TRYBU = Object.freeze({ bojowy: '', warp: 'WARP', hiper: 'HIPERCRUISE' });
export const UKRYTE_SLOTY = new Set(['4', '5', '6', 'F', 'Z', 'R']);

export const znak = (v) => (v > 0 ? `+${v}` : v < 0 ? `−${-v}` : '0');

/** Stan napędu po adapterze (obiekt trwały). */
export function utworzStanNapedu() {
  return { jest: false, tryb: 'bojowy', napis: '', warpState: 'idle', vMax: V_MAX_LOTU, zimna: false, cel: null, _cel: { x: 0, y: 0, label: '' }, _g: [0, 0] };
}

/**
 * Migawka napędu kroku 2 (`naped.stan()`; null — brak modułu) → `out` (`utworzStanNapedu`). `u` — układ (`ctx.u`):
 * punkt celu podróży z układu fizyki na układ gry.
 */
export function stanNapedu(st, u, out = utworzStanNapedu()) {
  out.jest = !!st;
  out.tryb = 'bojowy'; out.napis = ''; out.warpState = 'idle'; out.vMax = V_MAX_LOTU; out.zimna = false; out.cel = null;
  if (!st) return out;
  const tryb = st.tryb === 'warp' || st.tryb === 'hiper' ? st.tryb : 'bojowy';
  out.tryb = tryb; out.napis = NAPIS_TRYBU[tryb];
  const w = st.warp, h = st.hiper;
  out.warpState = w && typeof w === 'object' && typeof w.state === 'string' ? w.state : 'idle';
  if (tryb === 'hiper' && h) out.vMax = Math.max(Number(h.vmax) || 0, Number(h.vcap) || 0, Number(h.speed) || 0) || V_MAX_LOTU;
  else if (tryb === 'warp' && w) out.vMax = Math.max(Number(w.cruise) || 0, Number(w.speed) || 0) || V_MAX_LOTU;
  // broń gracza zablokowana w rdzeniu w ładowaniu skoku, w skoku (i w hipercruise) — celownik „zimny”
  out.zimna = tryb !== 'bojowy' || out.warpState === 'charging';
  const c = st.podroz?.cel;
  if (c && Number.isFinite(c.x) && Number.isFinite(c.y) && u) {
    fizykaNaGre(u, c.x, c.y, out._g);
    out._cel.x = out._g[0]; out._cel.y = out._g[1];
    if (out._cel.label !== c.nazwa) out._cel.label = c.nazwa || '';
    out.cel = out._cel;
  }
  return out;
}

/** Stan broni po adapterze (obiekt trwały): sloty main / special / missile. */
export function utworzStanWalki() {
  const slot = () => ({ jest: false, nazwa: '', _src: '', gotowosc: 1, wReku: false, auto: false, wieze: 0, zywe: 0, gotowe: 0, przeladowanie: 0 });
  // kierowanie ogniem (moduł walki): cele wskazane (liczba), tryb namierzania, komunikat przy celowniku
  // obrona punktowa (hak `obrona()` modułu walki): lufy PD żywe / wszystkie, działa
  return { jest: false, main: slot(), special: slot(), missile: slot(), wReku: '', zasieg: NaN, celownik: null, cele: 0, namierzanie: false, autoBezReki: false, _reka: [],
    pd: { wieze: 0, zywe: 0, aktywna: false } };
}

/**
 * Hak walki kroku 3 (`window.__gra.walka`; null — brak) → `out` (`utworzStanWalki`). `zasieg` — zasięg grup w RĘCE (j.,
 * największy — LPM strzela wszystkimi grupami w ręce) z pola `zasieg` wpisu `grupy()`, gdy hak go poda (moduł walki: zasięg
 * PO mnożniku — tym wieże naprawdę strzelają); bez pola — NaN (nakładka nie pokazuje wtedy „poza zasięgiem”). `wReku` —
 * nazwy grup w ręce („BATERIA GŁÓWNA”, „DZIAŁA + BATERIA GŁÓWNA”), `auto` slotu — grupa na automacie. Interfejs nie liczy
 * zasięgu z tabeli broni.
 */
export function stanWalki(h, out = utworzStanWalki()) {
  out.jest = false; out.wReku = ''; out.zasieg = NaN; out.celownik = null; out.cele = 0; out.namierzanie = false; out.autoBezReki = false;
  for (let i = 0; i < 3; i++) { const s = out[SLOTY[i]]; s.jest = false; s.wReku = false; s.auto = false; s.gotowosc = 1; s.wieze = s.zywe = s.gotowe = 0; s.przeladowanie = 0; }
  let O = null;
  try { O = typeof h?.obrazCelow === 'function' ? h.obrazCelow() : null; } catch { O = null; }
  if (O) { out.cele = O.n | 0; out.namierzanie = !!O.namierzanie; }
  let P = null;
  try { P = typeof h?.obrona === 'function' ? h.obrona() : null; } catch { P = null; }
  if (!out.pd) out.pd = { wieze: 0, zywe: 0, aktywna: false };
  out.pd.wieze = P ? P.wieze | 0 : 0; out.pd.zywe = P ? P.zywe | 0 : 0; out.pd.aktywna = !!(P && P.aktywna);
  let grupy = null;
  try { grupy = typeof h?.grupy === 'function' ? h.grupy() : (Array.isArray(h?.grupy) ? h.grupy : null); } catch { grupy = null; }
  if (!Array.isArray(grupy)) return out;
  out.jest = true;
  for (let i = 0; i < grupy.length; i++) {
    const g = grupy[i];
    const typ = g ? SLOT_GRUPY[g.grupa] : null;
    if (!typ) continue;
    const s = out[typ];
    s.jest = true;
    const src = String(g.nazwa || '');
    if (src !== s._src) { s._src = src; s.nazwa = src.toUpperCase(); }
    s.wieze = g.wieze | 0; s.zywe = g.zywe | 0; s.gotowe = g.gotowe | 0;
    s.przeladowanie = Number(g.przeladowanieS) || 0;
    s.gotowosc = s.zywe > 0 ? Math.max(0, Math.min(1, s.gotowe / s.zywe)) : 0;
    s.wReku = !!(g.wRece ?? g.wReku);
    s.auto = !!g.auto;
    if (s.wReku) { const z = Number(g.zasieg); if (Number.isFinite(z) && z > 0 && !(out.zasieg >= z)) out.zasieg = z; }
  }
  // nazwy grup w ręce: napis składany raz na zestaw (pamięć po masce slotów — bez napisu na klatkę)
  let m = 0;
  for (let i = 0; i < 3; i++) if (out[SLOTY[i]].wReku) m |= 1 << i;
  // żadna grupa w ręce, a któraś na automacie — LPM nic nie strzela (podpis celownika „AUTO”, nie broń testowa)
  if (!m) for (let i = 0; i < 3; i++) if (out[SLOTY[i]].auto) out.autoBezReki = true;
  if (m) {
    let t = out._reka[m];
    if (t === undefined) { t = ''; for (let i = 0; i < 3; i++) if (m & (1 << i)) t = t ? `${t} + ${out[SLOTY[i]].nazwa}` : out[SLOTY[i]].nazwa; out._reka[m] = t; }
    out.wReku = t;
  }
  return out;
}

/**
 * Wejście kokpitu (czyste; obiekty trwałe `d`). we = { gracz (encja interfejsu), bron ('lekka'|…), kamera ('zablokowana'|'wolna'|'powrot'),
 * skaner, namiar, radar (feed), naped (`stanNapedu`), walka (`stanWalki`), lokacja }.
 */
export function daneKokpitu(we, d = utworzDaneKokpitu()) {
  const g = we.gracz;
  const s = d.ship, sys = d.sys, env = d.env;
  if (g) {
    s.vel.x = we.atmosfera?.vx ?? g.vx; s.vel.y = we.atmosfera?.vy ?? g.vy;
    s.hull.val = g.hp; s.hull.max = g.maxHp;
    s.shield.val = g.tarcza || 0; s.shield.max = Math.max(1, g.tarczaMax || 0);
  }
  const N = we.naped, W = we.walka;
  sys.power = powerStateOf(g);
  sys.powerLeft = powerStartupLeft(g);
  sys.driveModeMaxSpeed = N ? N.vMax : V_MAX_LOTU;
  sys.driveSpeedLimit = 0;
  // Prędkościomierz w atmosferze obejmuje także pion. Radar nadal
  // dostaje składowe styczne w s.vel, we własnym układzie lotu.
  sys.driveSpeed3D = we.atmosfera?.predkosc ?? null;
  sys.driveRpm = g ? Math.min(1, Math.abs(we.atmosfera?.vz ?? g.vz) / PION.maks) : 0;
  sys.warpState = N ? N.warpState : 'idle';
  env.locationName = we.lokacja || 'Przestrzeń międzyplanetarna';
  env.radar = we.radar || null;
  env.target = we.namiar ? we.namiar.cel : null;
  env.lockedTargets = we.namiar ? we.namiar.zablokowane : [];
  env.scanSerial = we.skaner ? we.skaner.numer : 0;
  env.boostActive = !!we.dopalacz && engineRunning(g);
  // broń: grupy modułu walki (gdy są) albo broń w ręku kroku 1
  const wh = env.weaponHud;
  d.walkaJest = !!(W && W.jest);
  for (let i = 0; i < 3; i++) {
    const typ = SLOTY[i], st = wh[typ], id = SLOT_BRONI[typ];
    const gr = W && W.jest ? W[typ] : null;
    const bron = st.weapon || (st.weapon = { name: '' });
    bron.name = gr && gr.jest ? gr.nazwa : NAZWY_BRONI[id];
    st.charge = gr && gr.jest ? gr.gotowosc : 1;
    st.enabled = !!(gr && gr.jest && gr.auto);    // znaczek AUTO slotu (kierowanie ogniem)
    st.wReku = gr && gr.jest ? gr.wReku : (!W?.jest && we.bron === id);
    st.auto = st.enabled;
  }
  d.linia = linieKokpitu(we, d.linia);
  return d;
}

export function utworzDaneKokpitu() {
  return {
    ship: { vel: { x: 0, y: 0 }, hull: { val: 1, max: 1 }, shield: { val: 1, max: 1 } },
    sys: { warpState: 'idle', driveMode: 'combat', driveGear: 1, driveGearCount: 1, driveRpm: 0, driveShiftCueIntensity: 0, driveShiftCueDanger: 0,
      driveAuto: false, roadLights: false, power: 2, powerLeft: 0, driveShiftBoost: false, driveSpeed3D: null, driveSpeedLimit: 0, driveModeMaxSpeed: V_MAX_LOTU },
    env: { locationName: '', weaponHud: { main: {}, special: {}, missile: {}, builtin: null, special_missile: null }, radar: null, target: null,
      lockedTargets: [], scanSerial: 0, repairActive: false, repair: null, boostActive: false, hangar: null, shipSystem: null },
    linia: { kurs: '', wys: '', pion: '', kamera: '', czesci: '', naped: '', pd: '', pdWyl: false, stab: '', stabWyl: false }
  };
}

/** Teksty odczytów spoza klastra starej gry (kurs, wysokość, pion, kamera, części, napęd). */
export function linieKokpitu(we, o) {
  const g = we.gracz, c = o._c || (o._c = { kurs: NaN, wys: NaN, pion: NaN, czesci: -1, cele: -1, nam: false, pd: -2, stab: -1 });
  if (g) {
    const a = we.atmosfera;
    const k = Math.round(kursNawigacyjny(a?.kurs ?? g.kurs)) % 360, w = Math.round(a?.gaz ? a.h : a?.nad ?? g.wys), p = Math.round(a?.vz ?? g.vz);
    if (k !== c.kurs) { c.kurs = k; o.kurs = `KURS ${String(k).padStart(3, '0')}°`; }
    if (w !== c.wys) { c.wys = w; o.wys = znak(w); }
    if (p !== c.pion) { c.pion = p; o.pion = `PION ${znak(p)} J/S`; }
    const cz = g.czesci > 1 ? g.czesci : 0;
    // wnętrzności: rdzeń i silniki (tylko uszkodzone — pełne nic nie piszą), okręt zniszczony
    const rd = g.zniszczony ? -1 : Math.round((g.rdzen ?? 1) * 100), sz = g.silniki > 0 ? g.silnikiZywe : -1;
    const klucz = cz * 1e6 + (rd + 1) * 1e3 + (sz + 1);
    if (klucz !== c.czesci) {
      c.czesci = klucz;
      const t = [];
      if (cz) t.push(`CZĘŚCI ${cz}`);
      if (rd < 0) t.push('OKRĘT ZNISZCZONY');
      else if (rd < 100) t.push(`RDZEŃ ${rd}%`);
      if (sz >= 0 && sz < g.silniki) t.push(`SILNIKI ${sz}/${g.silniki}`);
      o.czesci = t.join(' · ');
    }
  } else {
    c.kurs = c.wys = c.pion = NaN; c.czesci = -1;
    o.kurs = 'KURS ---'; o.wys = '0'; o.pion = ''; o.czesci = '';
  }
  o.kamera = we.kamera === 'wolna' ? 'KAMERA WOLNA' : 'KAMERA ZABLOKOWANA';
  // obrót kadłuba (decyzja użytkownika 2026-12-21: „klawisz l + kokpit”): stabilizacja i powrót do płaszczyzny gry
  const stab = we.stabilizacja !== false, pw = !!we.powrot, ks = !g || g.zniszczony ? 0 : 1 + (stab ? 2 : 0) + (pw ? 4 : 0);
  if (ks !== c.stab) {
    c.stab = ks;
    o.stab = !ks ? '' : `${stab ? 'STABILIZACJA' : 'STABILIZACJA WYŁ.'} [L]${pw ? ' · DO PŁASZCZYZNY [Home]' : ''}`;
    o.stabWyl = !!ks && !stab;
  }
  const zasilanie = powerHudLabel(g), silniki = engineHudLabel(g);
  if (!zasilanie && !silniki) o.naped = we.naped ? we.naped.napis : '';
  else if (zasilanie !== c.zasilanie || silniki !== c.silniki) {
    o.naped = zasilanie ? `ZASILANIE ${zasilanie} [−]` : `SILNIKI ${silniki} [0]`;
  }
  c.zasilanie = zasilanie; c.silniki = silniki;
  // kierowanie ogniem: liczba celów wskazanych, tryb namierzania
  const W = we.walka, n = W && W.jest ? W.cele : 0, nam = !!(W && W.namierzanie);
  if (n !== c.cele || nam !== c.nam) { c.cele = n; c.nam = nam; o.cele = nam ? `NAMIERZANIE · CELE ${n}` : n ? `CELE ${n}` : ''; }
  // obrona punktowa: lufy CIWS żywe / wszystkie; wyłączona (przełącznik, skok, zniszczony) — „PD WYŁ.”
  const pd = W && W.jest && W.pd ? W.pd : null, kpd = pd && pd.wieze ? pd.zywe * 1000 + pd.wieze * 2 + (pd.aktywna ? 1 : 0) : -1;
  if (kpd !== c.pd) {
    c.pd = kpd;
    o.pd = kpd < 0 ? '' : `PD ${pd.zywe}/${pd.wieze}${pd.aktywna ? '' : ' WYŁ.'}`;
    o.pdWyl = kpd >= 0 && (!pd.aktywna || pd.zywe === 0);
  }
  return o;
}

/** Opis celu dla karty (kształt `CockpitUI.describeTarget`) — z encji interfejsu. */
const _op = { title: '', sub: '' };
export function opisCelu(cel, gracz, namiar, out = {}) {
  const op = opisEncji(cel, _op);
  const aff = afiliacja(cel);
  out.name = op.title;
  // wnętrzności: rdzeń uszkodzony i silniki (karta celu — krótko)
  const rd = Math.max(1, Math.round((cel.rdzen ?? 1) * 100));
  const wn = cel.czesc ? '' : `${rd < 100 ? ` · RDZEŃ ${rd}%` : ''}${cel.silniki > 0 && cel.silnikiZywe < cel.silniki ? ` · SILNIKI ${cel.silnikiZywe}/${cel.silniki}` : ''}`;
  const przyczyna = cel.rdzenZniszczony ? 'WYBUCH REAKTORA' : 'ROZPAD KADŁUBA';
  const kl = cel.czesc ? 'CZĘŚĆ' : cel.zniszczony ? `WRAK · ${przyczyna}`
    : `${cel.klasa || 'okręt'}${cel.isWreck ? ' · WRAK' : ''}${wn}`;
  if (kl !== out._kl) { out._kl = kl; out.unitClass = kl.toUpperCase(); }
  out.kind = aff === 'hostile' ? 'hostile' : aff === 'friendly' ? 'friendly' : 'neutral';
  out.distance = gracz ? odleglosc3D(gracz, cel) : 0;
  out.dz = gracz ? Math.round((cel.z || 0) - (gracz.z || 0)) : 0;
  out.hp = cel.czesc ? 0 : cel.hp; out.hpMax = cel.maxHp;
  out.shield = cel.tarcza || 0; out.shieldMax = Math.max(1, cel.tarczaMax || 0);
  out.locked = !!namiar && namiar.cel === cel;
  return out;
}

