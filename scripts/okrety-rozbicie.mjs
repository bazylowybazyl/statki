// Próba (bez obrazu): Atlas rozbija się o Planetę 21 w samej fizyce gry — prędkość przed i po uderzeniu, ile kadłuba pęka,
// jak długo trwa krok fizyki (zwolnienie świata). Uruchom z katalogu gry: node scripts/okrety-rozbicie.mjs --scena nurkowanie
import { daneModelu } from '../tests/helpers/aiScena.mjs';
import { ScenaSzkieletu } from '../src/okrety-szkielet/scena.js';
import { orientacjaStartu, strefaPlanety } from '../src/okrety-szkielet/lotPlanetarny.js';
import { rozkazLotu } from '../src/okrety-szkielet/aerodynamika.js';
import { przygotujPole } from '../src/game/planeta21/pole.js';
import { ROZBICIE_KRUCHE } from '../src/okrety-szkielet/wrakPlanety.js';
import * as GRUNT from '../src/okrety-szkielet/osrodek/poleGruntu.js';
import { OSRODEK } from '../src/okrety-szkielet/osrodek/osrodek.js';
import { STEPKA } from '../src/okrety-szkielet/osrodek/stepka.js';

const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i < 0 ? d : process.argv[i + 1]; };
// --scena nurkowanie,plasko,slizg,skos (plasko i slizg: --v prędkość spadku, --vt poślizg; skos: płytkie wejście dziobem), --stepka nośność stępki, --zderzenia kruche|sztywne (domyślnie kruche — jak gra),
// --s sekundy po uderzeniu, --co co ile kroków wiersz przebiegu; strojenie w biegu: --ped, --opor, --obrot, --grunt
// --okret klucz modelu, --podloze ustepuje|sztywny (domyślnie jak gra), --rodzaj ziemia|piasek|snieg|skala|morze (dno 900 m)|plycizna (dno 60 m);
// (`ROZBICIE_KRUCHE`), --wytrz (sufit granic belek). Reguła `zniszczenia-kadluba`, „ZDERZENIA KRUCHE”.
const sceny = String(arg('scena', 'nurkowanie,plasko')).split(',');
const sekundy = Number(arg('s', 12));
const wytrz = arg('wytrz', null);
const co = Number(arg('co', 30));
if (arg('grunt', null) !== null) ROZBICIE_KRUCHE.pancerzGruntu = Number(arg('grunt'));
if (arg('ped', null) !== null) ROZBICIE_KRUCHE.ped = Number(arg('ped'));
if (arg('obrot', null) !== null) ROZBICIE_KRUCHE.gaszenieObrotu = Number(arg('obrot'));
if (arg('opor', null) !== null) ROZBICIE_KRUCHE.oporGruntu = Number(arg('opor'));     // sufit mnożnika granic odkształcenia belek (A/B)

const R = 5675000, szer = 32, wys = 16, dt = 1 / 60;
const okret = arg('okret', 'atlas');
const d = await daneModelu(okret);
function teren(h) {
  return przygotujPole({ width: szer, height: wys, data: new Uint8Array(szer * wys * 4), heightM: new Int16Array(szer * wys).fill(h),
    temp: new Uint8Array(szer * wys), moist: new Uint8Array(szer * wys) }, R, 21);
}
const rodzaj = arg('rodzaj', 'ziemia');
const lad = teren(rodzaj === 'morze' ? -900 : rodzaj === 'plycizna' ? -60 : 210);
// Rodzaj podłoża wprost: klimat pola próbnego jest jednostajny.
const WYMUS = { piasek: 1, snieg: 2, skala: 3 }[rodzaj];

function start(h) {
  const sc = new ScenaSzkieletu({ [okret]: d }, { gracz: okret, grunt: arg('podloze', 'ustepuje'), kukly: [], szkielet: 'rzadki', masy: 'gra', zgniot: 'wgryzanie', trybKukiel: 'dzialajace', zderzenia: arg('zderzenia', 'kruche') });
  sc.zderzeniaOdlamkow = true; sc.ustawSprezystosc(true);
  sc.wnetrznosci.ustaw(true);
  const g = sc.gracz, b = g.model.bodies[0];
  if (WYMUS) { const { PoleGruntu } = GRUNT; PoleGruntu.prototype._teren0 ??= PoleGruntu.prototype._teren; PoleGruntu.prototype._teren = function (i, j, c) { const h = this._teren0(i, j, c); this.rodzaj[c] = WYMUS; return h; }; }
  if (wytrz !== null) {
    const k = Math.min(1, Number(wytrz) / (g.d.twardosc || 1)), e = b.beamStore;
    for (let q = 0; q < e.count; q++) { e.brk[q] *= k; e.deform[q] *= k; }
  }
  const p = sc.planeta21 = strefaPlanety({ x: 0, y: 0, R }, lad);
  const m = orientacjaStartu(p, R + h, 0, 0, Math.PI / 2);
  g.ustawPoze(R + h, 0, 0, Math.PI / 2, 0, 0, 0, m);
  sc.krok();
  return { sc, g, b, p, a: p.stan };
}
function stery(sc, p, s) {
  for (const [k, akcja] of [['K', 'klapy'], [' ', 'poziom']]) if (s.includes(k)) rozkazLotu(p, akcja, sc.lot);
  const w = sc.wejscie;
  w.naprzod = s.includes('W'); w.wstecz = s.includes('S'); w.dopalacz = s.includes('+');
  w.gora = s.includes('R'); w.dol = s.includes('F'); w.dziobGora = s.includes('↑'); w.dziobDol = s.includes('↓');
}
const vCiala = (b) => Math.sqrt(b.vel.x ** 2 + b.vel.y ** 2 + b.vel.z ** 2);
// wszystkie ciała okrętu: żywe węzły, najgłębszy węzeł pod gruntem [m], udział węzłów pod gruntem głębiej niż 15 m
function wezly(g, p) {
  const D = g.model.D, T = p.wrak, k = p.k;
  let n = 0, min = Infinity, pod = 0;
  for (const b of g.model.bodies) {
    if (b.dead) continue;
    const s = b.nodeStore, m = D._refreshRot(b);
    for (let i = 0; i < s.count; i++) {
      if (!s.active[i]) continue;
      n++;
      const x = b.pos.x + m[0] * s.x[i] + m[1] * s.y[i] + m[2] * s.z[i] - k.x, y = b.pos.y + m[3] * s.x[i] + m[4] * s.y[i] + m[5] * s.z[i] - k.y, z = b.pos.z + m[6] * s.x[i] + m[7] * s.y[i] + m[8] * s.z[i];
      const r = Math.sqrt(x * x + y * y + z * z), h = r - T.radius(x / r, y / r, z / r);
      if (h < min) min = h;
      if (h < -15) pod++;
    }
  }
  return { n, min, pod };
}

// Przekrój pola gruntu z góry: znak na 48 m, cyfra = głębokość / 25 m, + wał.
function mapa(G) {
  const { N, OCZKO } = GRUNT; let i0 = N, i1 = 0, j0 = N, j1 = 0;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) if (Math.abs(G.dz[i + N * j]) > 2) { i0 = Math.min(i0, i); i1 = Math.max(i1, i); j0 = Math.min(j0, j); j1 = Math.max(j1, j); }
  for (let j = j0; j <= j1; j += 3) { let w = ''; for (let i = i0; i <= i1; i += 3) { const h = G.dz[i + N * j]; w += h > 4 ? '+' : h < -4 ? String(Math.min(9, Math.floor(-h / 25))) : '.'; } console.log('  ' + w); }
  console.log(`  (${(i1 - i0) * OCZKO} × ${(j1 - j0) * OCZKO} m)`);
}
if (arg('strojenie', null)) Object.assign(OSRODEK, JSON.parse(arg('strojenie')));
if (arg('stepka', null)) STEPKA.przeciazenie = Number(arg('stepka'));

for (const scena of sceny) {
  const { sc, g, b, p, a } = start(scena === 'nurkowanie' ? 2000 : (scena === 'slizg' ? 210 : scena === 'skos' ? 560 : 690) + (lad.mapa[0] > 0 ? 210 : 0));
  let plan;
  if (scena === 'nurkowanie') plan = [[2.8, '↓W+'], [sekundy, 'W+']];
  else if (scena === 'skos') { b.vel.y = 330; plan = [[1.3, '↓W+'], [sekundy + 2, '']]; }
  else if (scena === 'plasko') { b.vel.x = -Number(arg('v', 300)); a.reczny = true; plan = [[sekundy, '']]; }
  else if (scena === 'slizg') { b.vel.x = -Number(arg('v', 60)); b.vel.y = Number(arg('vt', 260)); a.reczny = true; plan = [[sekundy + 3, '']]; }
  else throw new Error('nieznana scena ' + scena);
  let tRdzen = null;
  let t = 0, vPrzed = 0, tUderz = null, vPo = null, krokMax = 0, krokSuma = 0, n = 0, krokMaxPo = 0, wolne = 0;
  const log = [];
  for (const [ile, s] of plan) {
    stery(sc, p, s);
    for (let i = 0; i < Math.round(ile / dt); i++) {
      const v0 = vCiala(b), bylo = a.rozbity;
      const ms = sc.krok();
      t += dt; n++; krokSuma += ms; krokMax = Math.max(krokMax, ms);
      if (!bylo && a.rozbity) { tUderz = t; vPrzed = v0; vPo = vCiala(b); }
      if (tRdzen === null && sc.wnetrznosci.licz.rdzenZniszczone > 0) tRdzen = t;
      if (tUderz !== null) { krokMaxPo = Math.max(krokMaxPo, ms); if (ms > 16.7) wolne++; }
      if (tUderz !== null && Math.round((t - tUderz) / dt) % co === 0) {
        const w = wezly(g, p), R = g.model.D._refreshRot(b), m = p.baza;
        const poch = Math.asin(Math.max(-1, Math.min(1, m[6] * R[0] + m[7] * R[3] + m[8] * R[6]))) * 57.3;
        const vpion = m[6] * b.vel.x + m[7] * b.vel.y + m[8] * b.vel.z, om = Math.sqrt(b.angVel.x ** 2 + b.angVel.y ** 2 + b.angVel.z ** 2) * 57.3;
        log.push(`  +${(t - tUderz).toFixed(1)}s v ${vCiala(b).toFixed(0)} m/s (pion ${vpion.toFixed(0)}), dziób ${poch.toFixed(0)}°, obrót ${om.toFixed(0)}°/s, węzły żywe ${w.n}, najgłębszy ${w.min.toFixed(0)} m, pod gruntem ${w.pod}, nad gruntem ${a.nad.toFixed(0)} m, h ${a.h.toFixed(0)} m, zanurzenie ${a.zanurzenie.toFixed(0)} m, belki ${g.zerwLicz}, płyty ${g.stan.licz.oderwane || 0}, części ${g.model.czesci().length}, węzły gł. ${b.activeNodes}/${g.model.n}, krok ${ms.toFixed(1)} ms`);
      }
    }
  }
  console.log(`\n=== [${sc.zderzenia}] ${scena}${wytrz !== null ? ` (granice belek ×${wytrz})` : ''}: uderzenie po ${tUderz?.toFixed(2)} s — pion ${a.uderzenie.toFixed(0)} m/s, poślizg ${a.poslizg.toFixed(0)} m/s, powód ${a.powod}`);
  console.log(`  prędkość tuż przed ${vPrzed.toFixed(0)} m/s → krok po uderzeniu ${vPo?.toFixed(0)} m/s; rdzeń ${sc.wnetrznosci.licz.rdzenZniszczone}${tRdzen !== null ? ` (wybuch ${(tRdzen - tUderz).toFixed(2)} s po uderzeniu)` : ''}, śmierć ${sc.wnetrznosci.licz.smierci}`);
  console.log(`  koniec: belki ${g.zerwLicz}/${g.sz.a.length} (${(100 * g.zerwLicz / g.sz.a.length).toFixed(1)}%), płyty ${g.stan.licz.oderwane || 0}/${g.stan.n}, części ${g.model.czesci().length}, węzły w kadłubie głównym ${b.activeNodes}/${g.model.n}`);
  if (p.osrodek?.jest) {
    const G = p.osrodek.grunt; let min = 0, max = 0, wykop = 0, wal = 0, pole = 0;
    for (let c = 0; c < G.dz.length; c++) { const h = G.dz[c]; if (h < min) min = h; if (h > max) max = h; if (h < -2) { wykop -= h * 256; pole += 256; } else if (h > 0) wal += h * 256; }
    console.log(`  grunt: najgłębiej ${min.toFixed(0)} m, wał do ${max.toFixed(0)} m, wykop ${(wykop / 1e6).toFixed(1)} mln m³ na ${(pole / 1e6).toFixed(2)} km², wał ${(wal / 1e6).toFixed(1)} mln m³, złamania stępki ${p.osrodek.stepka.zlamania}`);
    if (process.argv.includes('--mapa')) mapa(G);
  }
  console.log(`  krok fizyki: średnio ${(krokSuma / n).toFixed(2)} ms, najdłuższy po uderzeniu ${krokMaxPo.toFixed(1)} ms, kroków dłuższych niż 16,7 ms: ${wolne}`);
  console.log(log.join('\n'));
}
