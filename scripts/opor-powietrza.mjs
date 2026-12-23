// Pomiar lotu w powietrzu (bez przeglądarki): prędkość ustalona na wysokościach, czas zejścia z orbity i startu, zwrot o 90°.
//   node scripts/opor-powietrza.mjs [--okret supercapital-tn] [--co predkosci,zejscie,nurkowanie,start,zwrot,manewry] [--ciala earth,mars]
//   [--opor nowy|dawny]   (domyślnie oba, dla porównania; wyniki w s i m/s)
import { daneModelu } from '../tests/helpers/aiScena.mjs';
import { ScenaSzkieletu } from '../src/okrety-szkielet/scena.js';
import { orientacjaStartu, strefaPlanety } from '../src/okrety-szkielet/lotPlanetarny.js';
import { oplyw, rozkazLotu } from '../src/okrety-szkielet/aerodynamika.js';
import { krokLotu, utworzLot, wejscieLotu } from '../src/okrety-szkielet/lot.js';
import { createDriveTransmission } from '../src/game/flight/driveTransmission.js';
import { powietrzeCiala } from '../src/game/planeta21/powietrzeCial.js';
import { przygotujPole } from '../src/game/planeta21/pole.js';
import { CIALA_LOTU, bezGruntu } from '../src/game/planeta21/uklad.js';

const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const OKRET = arg('okret', 'supercapital-tn'), CO = arg('co', 'predkosci,zejscie,nurkowanie,start,zwrot,manewry').split(',');
const CIALA = arg('ciala', 'earth').split(','), TRYBY = arg('opor', 'dawny,nowy').split(',');
const DT = 1 / 60, POZIOM = id => CIALA_LOTU[id]?.poziom ?? 0;

/** Prędkość ustalona w locie na wprost na stałej wysokości: ciąg modelu lotu i opór, bez ruchu w pionie. */
export function ustalona(id, h, tryb, { dopalacz = false, klapy = false, rewers = 0, dt = DT, v0 = 0, s: sek = 240 } = {}) {
  const p = strefaPlanety({ id }, null), a = p.stan, s = utworzLot(), w = wejscieLotu();
  s.naped = createDriveTransmission({ hullClass: 'atlas' }); s.spec = s.naped.flightSpec; s.kurs = 0; s.vx = v0;
  p.oporDawny = tryb === 'dawny'; a.h = h + POZIOM(id); a.reczny = true; a.klapyWl = klapy; a.rewers = rewers;
  w.naprzod = true; w.dopalacz = dopalacz;
  for (let i = 0; i < sek / dt; i++) { krokLotu(s, w, dt, p); s.vz = 0; oplyw(p, s, dt); s.vz = s.vy = 0; s.kurs = s.omega = 0; }
  return s.vx;
}

const plaskie = (id, R) => przygotujPole({ width: 32, height: 16, data: new Uint8Array(2048), heightM: new Int16Array(512).fill(210 + POZIOM(id)),
  temp: new Uint8Array(512), moist: new Uint8Array(512) }, R, 21);

export async function scena(id, h, tryb, okret = OKRET) {
  const R = CIALA_LOTU[id]?.R ?? 5675000, gaz = bezGruntu({ id });
  const sc = new ScenaSzkieletu({ [okret]: await daneModelu(okret) }, { gracz: okret, kukly: [], szkielet: 'rzadki', masy: 'gra', zgniot: 'wgryzanie', trybKukiel: 'dzialajace' });
  sc.ustawOpor?.(tryb);
  const p = sc.planeta21 = strefaPlanety({ x: 0, y: 0, R, id }, gaz ? { gaz: true, R, profil: null } : plaskie(id, R));
  sc.gracz.ustawPoze(R + h, 0, 0, Math.PI / 2, 0, 0, 0, orientacjaStartu(p, R + h, 0, 0, Math.PI / 2));
  sc.krok();
  return { sc, p, a: p.stan, b: sc.gracz.model.bodies[0] };
}
function stery(sc, t) {
  const w = sc.wejscie;
  w.naprzod = t.includes('W'); w.wstecz = t.includes('S'); w.dopalacz = t.includes('+'); w.gora = t.includes('R'); w.dol = t.includes('F');
  w.dziobGora = t.includes('↑'); w.dziobDol = t.includes('↓'); w.lewo = t.includes('A'); w.prawo = t.includes('D');
  w.beczkaL = t.includes('←'); w.bokL = t.includes('Q');
}
const wynik = (a, n) => `${(n * DT).toFixed(0)} s${a.naGruncie ? (a.twardo ? ' (twardo: ' + a.powod + ')' : '') : a.rozbity ? ' ROZBITY ' + a.powod : ' —'}`;

/** Zejście na trzymanym F (z Shiftem albo bez) od 141 km do przyziemienia. Zapisuje największe hamowanie i prędkość na 1 km. */
async function zejscie(id, tryb, klawisze) {
  const { sc, a } = await scena(id, 141000, tryb);
  stery(sc, klawisze);
  let n = 0, g = 0, v = 0, v5 = 0;
  for (; n < 30000 && !a.naGruncie && !a.rozbity; n++) { sc.krok(); g = Math.max(g, (v - a.predkosc) / DT); v = a.predkosc; if (a.nad > 5000) v5 = v; }
  return `${wynik(a, n)}, na 5 km ${v5.toFixed(0)} m/s, hamowanie do ${g.toFixed(0)} m/s²`;
}

/** Nurkowanie W + Shift z 141 km; hamowanie S od wysokości `hB`, potem F + Shift do gruntu. Szuka najniższego udanego `hB`. */
async function nurkowanie(id, tryb) {
  const proba = async hB => {
    const { sc, p, a } = await scena(id, 141000, tryb);
    let n = 0, vB = 0, faza = 0;
    for (; n < 30000 && !a.naGruncie && !a.rozbity; n++) {
      if (faza === 0) { stery(sc, n < 240 ? '↓W+' : 'W+'); if (a.nad < hB) { faza = 1; vB = a.predkosc; rozkazLotu(p, 'poziom', sc.lot); } }
      if (faza === 1) { stery(sc, 'S'); if (!a.reczny) faza = 2; }
      if (faza === 2) stery(sc, 'F+');
      sc.krok();
    }
    // sztuczny teren ma zbocza: „stok” to pech miejsca, nie za duża prędkość
    return { ok: a.powod !== 'opadanie' && a.powod !== 'poslizg' && (a.naGruncie || a.rozbity), n, a, vB };
  };
  let zle = 500, dobrze = 90000, r = await proba(dobrze);
  if (!r.ok) return 'nie do wyhamowania';
  while (dobrze / zle > 1.12) { const s = Math.sqrt(zle * dobrze), q = await proba(s); if (q.ok) { dobrze = s; r = q; } else zle = s; }
  return `${wynik(r.a, r.n)}, hamowanie najpóźniej na ${(dobrze / 1000).toFixed(1)} km przy ${r.vB.toFixed(0)} m/s`;
}

async function start(id, tryb, klawisze) {
  const { sc, a } = await scena(id, POZIOM(id) + 600, tryb);
  stery(sc, klawisze);
  let n = 0;
  for (; n < 30000 && a.h < 135000; n++) sc.krok();
  return `${(n * DT).toFixed(0)} s`;
}

/** Zwrot w locie z ciągiem na 3 km: czas, aż dziób i aż kierunek lotu obrócą się o 90° (A z W, puszczone A po 90° dziobu). */
async function zwrot(id, tryb, h) {
  const { sc, a, b } = await scena(id, POZIOM(id) + h, tryb);
  stery(sc, 'W'); for (let i = 0; i < 900; i++) sc.krok();
  const k0 = a.kurs, v0 = a.v, t0 = Math.atan2(a.vy, a.vx), kat = (x, y) => Math.abs(Math.atan2(Math.sin(x - y), Math.cos(x - y)));
  let dziob = 0, tor = 0, n = 0;
  for (; n < 6000 && !tor; n++) {
    stery(sc, dziob ? 'W' : 'WA'); sc.krok();
    if (!dziob && kat(a.kurs, k0) > Math.PI / 2 - 0.05) dziob = n * DT;
    if (kat(Math.atan2(a.vy, a.vx), t0) > Math.PI / 2 - 0.17) tor = n * DT;
  }
  return `przy ${v0.toFixed(0)} m/s: dziób ${dziob.toFixed(1)} s, tor lotu (80°) ${tor.toFixed(1)} s`;
}

/** Obroty z zawisu i przesuw w bok na wysokości h: czas do kąta, prędkość po 3 s trzymania Q. */
async function manewry(id, tryb, h) {
  const doKata = async (klawisz, ile) => {
    const { sc, a } = await scena(id, POZIOM(id) + h, tryb), k0 = a.kurs;
    const kat = () => klawisz === 'A' ? Math.abs(Math.atan2(Math.sin(a.kurs - k0), Math.cos(a.kurs - k0))) : klawisz === '↓' ? -a.kat : -a.przechyl;
    stery(sc, klawisz); let n = 0; for (; n < 3000 && kat() < ile * Math.PI / 180; n++) sc.krok();
    return (n * DT).toFixed(1);
  };
  const { sc, a } = await scena(id, POZIOM(id) + h, tryb);
  stery(sc, 'Q'); for (let i = 0; i < 180; i++) sc.krok();
  return `kurs 90° ${await doKata('A', 90)} s, dziób 45° ${await doKata('↓', 45)} s, beczka 90° ${await doKata('←', 90)} s, w bok po 3 s ${a.v.toFixed(0)} m/s`;
}

if (process.argv[1]?.endsWith('opor-powietrza.mjs')) for (const id of CIALA) {
  console.log(`\n== ${id}, ${OKRET}`);
  if (CO.includes('predkosci')) {
    console.log(['wysokość [km]', 'ρ [kg/m³]', ...TRYBY.flatMap(t => [`W ${t}`, `W+Shift ${t}`])].join(' | '));
    for (const km of bezGruntu({ id }) ? [-40, 0, 20, 40, 60, 80, 100, 130] : [0, 2, 5, 10, 15, 20, 30, 40, 60, 80, 100, 130]) console.log([km, powietrzeCiala({ id }, km * 1000 + POZIOM(id), {}).rho.toPrecision(3),
      ...TRYBY.flatMap(t => [ustalona(id, km * 1000, t).toFixed(0), ustalona(id, km * 1000, t, { dopalacz: true }).toFixed(0)])].join(' | '));
  }
  for (const t of TRYBY) {
    if (CO.includes('zejscie') && !bezGruntu({ id })) { console.log(`F+Shift, ${t}: ${await zejscie(id, t, 'F+')}`); console.log(`F, ${t}: ${await zejscie(id, t, 'F')}`); }
    if (CO.includes('nurkowanie') && !bezGruntu({ id })) console.log(`nurkowanie W+Shift, ${t}: ${await nurkowanie(id, t)}`);
    if (CO.includes('start') && !bezGruntu({ id })) { console.log(`start R+Shift do 135 km, ${t}: ${await start(id, t, 'R+')}`); console.log(`start R, ${t}: ${await start(id, t, 'R')}`); }
    if (CO.includes('manewry')) console.log(`manewry na 6 km, ${t}: ${await manewry(id, t, 6000)}`);
    if (CO.includes('zwrot')) for (const h of [3000, 12000, 60000]) console.log(`zwrot na ${h / 1000} km, ${t}: ${await zwrot(id, t, h)}`);
  }
}
