// NOWE SILNIKI — strona do oceny mechanizmów (zlecenie użytkownika 2026-12-27): gondole Aquili, trzy silniki wbudowane Olimpu (środkowy — wersja D z obrazu Codexa, boczne pionowe) i odłożony dla Złomiarzy silnik ze szczękami (na kadłubie Olimpu, bo ich superkapitału jeszcze nie ma). Prawdziwy obraz
// gry: Core3D, światło kadłubów i okręty; dawne silniki wycięte z modelu, w ich miejscu maszyny z `src/3d/okretySzkielet/gondola/`.
// ?okret=olimp | zlomiarze (przycisk na stronie przeładowuje); ?okret=lamele — pierwsza, niewybrana wersja dla Olimpu, bez przycisku.
// Hak narzędzi: window.__demo — scripts/webgpu/gondola-demo.mjs.
import * as THREE from 'three/webgpu';
import { Core3D } from '../../src/3d/core3d.js';
import '../../src/3d/planet3d.assets.js';
import { ustawTrybCieniCial3D } from '../../src/3d/sunShadowMask.js';
import { SwiatOkretow3D } from '../../src/3d/okretySzkielet/obrazOkretow.js';
import { Gondole3D, RODZAJE, bezCzesci, miejscaGondoli, miejsceSzerokiego, polowkiWSilnikach } from '../../src/3d/okretySzkielet/gondola/gondola3D.js';
import { SL } from '../../src/3d/okretySzkielet/gondola/brylyLamel.js';
import { maszynyModelu } from '../../src/3d/okretySzkielet/gondola/silnikiGry.js';
import { daneModelu, ScenaSzkieletu } from '../../src/okrety-szkielet/scena.js';
import { MODELE_SZKIELETU, plikiModelu } from '../../src/okrety-szkielet/modele.js';
import { parsujGlb } from '../../src/okrety-szkielet/obraz/glb.js';
import { DT } from '../../src/okrety-szkielet/stale.js';
import { przesuniecieSwiatla } from '../../src/data/kierunekSwiatlaSlonca.js';
import { SimClock } from '../../src/game/simClock.js';
import { zbudujUklad, miejsceStartu, ZIARNO_STARTU } from '../../src/gra/mapaUkladu.js';
import { utworzUklad, fizykaNaGre } from '../../src/gra/uklad.js';
import { utworzKamere, ustawOkno, krokKamery, przelaczTryb, kolko, obroc, przesun } from '../../src/gra/kamera.js';
import { utworzStanRenderu, podepnijGlobale, ustawKamereGlobalna } from '../../src/gra/swiat.js';
import { kuleSwiata } from '../../src/gra/cialaNiebieskie.js';
import { liczWidocznosc, pobierz } from '../tarcza-wyglad/okret.js';

const $ = (id) => document.getElementById(id), par = new URLSearchParams(location.search), KTORY = par.get('okret') || 'aquila', ZLOM = KTORY === 'zlomiarze', LAMELE = KTORY === 'lamele', SKRZYDLO = KTORY === 'olimp', OLIMP = ZLOM || LAMELE || SKRZYDLO, KLUCZ = OLIMP ? 'olimp-mars' : 'supercapital-tn';
const hak = window.__demo = { ready: false, error: null };
const S = { bledy: [], pipelineSync: 0, pipelineSyncNazwy: [], odsloniete: false, klatki: 0, fps: 0, fpsK: 0, fpsT: 0, ost: 0, czekajacy: [], tempo: 1, pauza: false, pokaz: false, pokazT: 0, pokazI: 0, widok: 'rufa', tlo: 'kosmos', msKlatka: 0 };
function zglos(t) {
  t = String(t);
  if (S.bledy.length < 60) S.bledy.push(t);
  const el = $('errors');
  el.style.display = 'block'; if (el.textContent.length < 6000) el.textContent += `${t}\n`;
}
window.addEventListener('error', (e) => zglos(`JS: ${e.message} @ ${e.filename}:${e.lineno}`));
window.addEventListener('unhandledrejection', (e) => zglos(`Promise: ${e.reason?.stack || e.reason}`));
{ const ce = console.error.bind(console); console.error = (...a) => { if (S.bledy.length < 60) S.bledy.push(a.map((x) => (x && x.stack) || String(x)).join(' ').slice(0, 1500)); ce(...a); }; }
const kurtyna = (t) => { $('loading').textContent = t; };

/** Pipeline'y renderu tworzone SYNCHRONICZNIE po odsłonięciu (ma być 0 — zasada żelazna 5). */
function licznikPipelineow(renderer) {
  const pu = renderer?.backend?.pipelineUtils, orig = pu?.createRenderPipeline;
  if (!orig) return;
  pu.createRenderPipeline = function (ro, promises) {
    if (!promises && S.odsloniete) { S.pipelineSync++; if (S.pipelineSyncNazwy.length < 16) S.pipelineSyncNazwy.push(`${ro?.material?.name || ro?.material?.type} @ ${ro?.object?.name || ro?.object?.type}`); }
    return orig.call(this, ro, promises);
  };
}

// [nazwa, silnik, x wzdłuż osi, azymut, kąt od pionu, wysokość kadru, sam silnik bez okrętu]
// Aquila stoi dziobem na północ (+Y): azymut 0 patrzy od rufy ku dziobowi
const WIDOKI = SKRZYDLO ? {
  rufa: ['Rufa Olimpu', 0, 45, -32, 60, 1500, false], silnik: ['Cały silnik', 0, 60, -34, 64, 980, true], gora: ['Okno na plazmę', 0, 34, -28, 50, 330, false, [62, 20]], szczeki: ['W głąb wylotu', 0, 66, -14, 80, 470, true, [2, 0]],
  wnetrze: ['Szczelina na pokładzie', 0, 14, -66, 58, 420, false, [92, 40]], okret: ['Kamera gry', -1, 0, 0, 40, 6800, false], boczny: ['Boczny silnik', 0, 45, 40, 58, 620, false, null, 1]
} : LAMELE ? {
  rufa: ['Rufa Olimpu', 0, 60, -42, 60, 1500, false], silnik: ['Poprzeczny silnik', 0, 70, -38, 64, 880, true], gora: ['Pierścienie z góry', 0, 45, -74, 40, 520, false], szczeki: ['Lamele od tyłu', 0, 108, -24, 72, 560, true],
  wnetrze: ['Szczeliny z bliska', 0, 72, -62, 46, 330, false], okret: ['Kamera gry', -1, 0, 0, 40, 6800, false]
} : ZLOM ? {
  rufa: ['Rufa Olimpu', 0, 90, -42, 60, 1900, false], silnik: ['Szeroki silnik', 0, 130, -38, 66, 1250, true], gora: ['Cewki z góry', 0, 62, -74, 42, 720, false], szczeki: ['Szczęki z boku', 0, 112, -72, 82, 900, true],
  wnetrze: ['W głąb wylotu', 0, 125, -8, 82, 760, true], okret: ['Kamera gry', -1, 0, 0, 40, 6800, false]
} : {
  rufa: ['Rufa Aquili', 0, 130, 52, 56, 440, false], silnik: ['Cały silnik', 0, 130, 56, 64, 330, true], bok: ['Cewki z boku', 0, 70, 88, 68, 150, true], lopatki: ['Łopatki', 0, 128, 62, 66, 160, true],
  wnetrze: ['W głąb dyszy', 0, 170, 8, 84, 160, true], okret: ['Kamera gry', -1, 0, 0, 40, 2300, false]
};
// pokaz: [czas, rozkazy, widok]
const POKAZ = OLIMP ? [[3.2, { gaz: 1 }, 'rufa'], [3, { dopalacz: true }, 'rufa'], [4.8, { dopalacz: false, hamulec: true }, 'rufa'], [3.6, { hamulec: false }, 'rufa'], [2.6, {}, 'silnik'], [4.8, { hamulec: true }, 'silnik'], [3.4, { hamulec: false }, 'silnik'],
  [4.6, { hamulec: true }, 'szczeki'], [3.4, { hamulec: false }, 'szczeki'], [2.6, {}, 'wnetrze'], [4, { hamulec: true }, 'wnetrze'], [3.4, { hamulec: false }, 'wnetrze'], [4, { wlaczony: false }, 'gora'], [4.4, { wlaczony: true }, 'gora'], [3, { dopalacz: true }, 'gora'], [1, { dopalacz: false }, 'rufa']] : [[3.2, { gaz: 1 }, 'rufa'], [3, { dopalacz: true }, 'rufa'], [4.8, { dopalacz: false, hamulec: true }, 'rufa'], [3.4, { hamulec: false }, 'rufa'], [2.6, {}, 'silnik'], [4.8, { hamulec: true }, 'silnik'], [3, { hamulec: false }, 'silnik'],
  [4.4, { hamulec: true }, 'lopatki'], [3.2, { hamulec: false }, 'lopatki'], [2.4, {}, 'wnetrze'], [4, { hamulec: true }, 'wnetrze'], [3, { hamulec: false }, 'wnetrze'], [4, { wlaczony: false }, 'bok'], [4.2, { wlaczony: true }, 'bok'], [3, { dopalacz: true }, 'bok'], [1, { dopalacz: false }, 'rufa']];

async function main() {
  const t0 = performance.now(), kanwa = $('gl');
  let W = innerWidth, H = innerHeight;
  const uklad = zbudujUklad(ZIARNO_STARTU), start = miejsceStartu(uklad, 2400);
  const u = utworzUklad(start.x, -start.y), kule = kuleSwiata(uklad), stan = utworzStanRenderu(uklad), kam = utworzKamere(W, H);
  kam.zoomMaxWolna = 24; przelaczTryb(kam, 'wolna');
  stan.camera = krokKamery(kam, { dt: 0, u, poza: [0, 0, 0], v: [0, 0] });
  podepnijGlobale(stan);
  const p = plikiModelu(KLUCZ), mdl = MODELE_SZKIELETU[KLUCZ];
  const daneP = Promise.all([pobierz(p.szkielet, 'json'), pobierz(p.plyty, 'json'), pobierz(p.glb), pobierz(p.rzadki.szkielet, 'json'), pobierz(p.rzadki.plyty, 'json')]);
  kanwa.width = W; kanwa.height = H;
  Core3D.init(kanwa); Core3D.jedenSwiat = true; ustawTrybCieniCial3D(true); Core3D.resize(W, H);
  window.Core3D = Core3D;
  kurtyna('WebGPU…');
  if (!(await Core3D.ready)) { $('nogpu').style.display = 'flex'; $('nogpu-detail').textContent = Core3D.gpuError || 'brak adaptera'; hak.error = 'webgpu'; return; }
  Core3D.planeShadowCatcher = false;
  licznikPipelineow(Core3D.renderer);
  Core3D.renderer.backend.device?.addEventListener?.('uncapturederror', (e) => zglos(`WebGPU: ${e.error?.message || e.error}`));
  kurtyna('planety i niebo…');
  window.WORLD_UNITS_PER_AU = window.AU_IN_WORLD_UNITS = uklad.auInWorldUnits;
  window.initPlanets3D(uklad.planets, uklad.SUN);
  kurtyna(OLIMP ? 'Olimp…' : 'Aquila…');
  const [sj, pj, ab, sjR, pjR] = await daneP;
  const d = daneModelu(sj, pj, parsujGlb(ab), { uklad: mdl.uklad, klucz: KLUCZ, nazwa: mdl.nazwa, rzadki: { sj: sjR, pj: pjR } });
  // dawne silniki → gondole w tych samych miejscach (najpierw dwa duże)
  const silniki = [];
  for (let o = 0; o < d.M.n; o++) if (/^czesc__silnik/.test(d.M.nazwa[o])) silniki.push(o);
  const maszyny = [], usun = new Set();      // { rodzaj, miejsca } → potem obraz i stan
  if (OLIMP && !SKRZYDLO) {
    const m = miejsceSzerokiego(d, silniki, LAMELE ? SL.odsuniecie : 0), duze = miejscaGondoli(d, silniki.filter((o) => !m.szczeliny.includes(o))).filter((q) => q.s > 1.5);      // cztery małe dysze zostają dawne
    maszyny.push({ rodzaj: ZLOM ? RODZAJE.szczeki : RODZAJE.lamele, miejsca: [m] }, { rodzaj: RODZAJE.gondolaMarsa, miejsca: duze });
    for (const o of [...m.szczeliny, ...(ZLOM ? [] : m.ramki), ...duze.map((q) => q.plyta)]) usun.add(o);
  } else for (const { rodzaj, miejsca } of maszynyModelu(d)) { maszyny.push({ rodzaj: RODZAJE[rodzaj], miejsca }); for (const m of miejsca) for (const o of m.ukryj) usun.add(o); }      // te same miejsca co w grze
  bezCzesci(d, [...usun]);
  const fiz = new ScenaSzkieletu({ [KLUCZ]: d }, { gracz: KLUCZ, kukly: [], pudlaT: null, stezenia: true, siatka: 'pelna', tryb: 'okret', trybKukiel: 'dzialajace', stabilizatory: 'mocne', zgniot: 'wgryzanie', masy: 'gra', szkielet: 'rzadki' });
  { const ob = d.obrys; stan.ship.h = ob.x1 - ob.x0; stan.ship.w = ob.y1 - ob.y0; }
  const okr3d = new SwiatOkretow3D({ liczWidocznosc, nowyWyglad: true });
  okr3d.ustawPoczatek(u.X, u.Y, 0); okr3d.podepnijScene(fiz);
  { const og = okr3d.obrazGracza(); og.brylyDla(og.okret).ustawSchowane(polowkiWSilnikach(og.okret.sz, d.com, maszyny.flatMap((m) => m.miejsca.map((q) => q.pudlo)))); }      // pręty z wnętrza dawnych silników
  { const G = okr3d.dyszeGracza.glowne; for (let i = G.length - 1; i >= 0; i--) if (usun.has(G[i].plyta)) G.splice(i, 1); }
  okr3d.dyszeGracza.oslony = null; okr3d.oslony = null;      // dawna struga i pokrywy
  okr3d.zglosRozgrzewke();
  kurtyna('gondole…');
  for (const m of maszyny) {
    m.obraz = new Gondole3D(okr3d, m.miejsca, m.rodzaj); m.s = m.rodzaj.utworz(); m.s.gaz = 1;
    Core3D.warmup.add({ name: 'silniki', objects: () => m.obraz.bryly.slice(0, 1), phase: 'loading', shadow: true });
    Core3D.warmup.add({ name: 'silniki: gaz', objects: () => m.obraz.zestawy[0].gaz, phase: 'loading' });
  }
  const { obraz: gondole, s: g } = maszyny[0];

  // ------------------------------------------------------------------------------------------ rozkazy i panel
  const rozkaz = (o) => { for (const k of ['gaz', 'dopalacz', 'hamulec', 'wlaczony']) if (o[k] !== undefined) for (const m of maszyny) m.s[k] = o[k]; odswiez(); };
  const recznie = (o) => { S.pokaz = false; rozkaz(o); };
  function odswiez() {
    $('hamulec').classList.toggle('on', g.hamulec); $('dopalacz').classList.toggle('on', g.dopalacz); $('silnik').classList.toggle('on', g.wlaczony);
    $('pokaz').classList.toggle('on', S.pokaz); $('wolno').classList.toggle('on', S.tempo !== 1); $('pauza').classList.toggle('on', S.pauza); $('obudowa').classList.toggle('on', gondole.U.zdejmij.value > 0.5); $('tlo').classList.toggle('on', S.tlo === 'ziemia'); $('sam').classList.toggle('on', !!S.sam);
    $('gaz').value = Math.round(g.gaz * 100); $('gaz-out').textContent = `${Math.round(g.gaz * 100)}%`;
    for (const b of $('widoki').children) b.classList.toggle('on', b.dataset.id === S.widok);
  }
  const PASKI = [...(SKRZYDLO ? [['drzwi', 'Lamele'], ['zamki', 'Szczeliny']] : LAMELE ? [['drzwi', 'Lamele'], ['zamki', 'Wargi'], ['iglica', 'Pierścienie']] : ZLOM ? [['zamki', 'Rygle'], ['drzwi', 'Szczęki'], ['iglica', 'Klin']] : [['zamki', 'Zamki'], ['plaszcz', 'Płaszcz'], ['drzwi', 'Przesłony'], ['iglica', 'Iglica']]), ['ciag', 'Gaz do tyłu', 'g'], ['wstecz', 'Gaz do przodu', 'g']];
  const paski = PASKI.map(([k, n, kl]) => { const e = document.createElement('span'), i = document.createElement('i'), b = document.createElement('b'); e.textContent = n; if (kl) b.className = kl; i.append(b); $('stan').append(e, i); return [k, b]; });
  const _c = [0, 0, 0], _c2 = [0, 0, 0];
  /** Sam silnik: bez okrętu i pozostałych gondoli. */
  function ustawSam(sam) { S.sam = sam; okr3d.pokazGracza = !sam; maszyny.forEach((m, i) => { m.obraz.tylko = sam ? (i ? -2 : 0) : -1; }); }
  function widok(id, od = false) {
    const v = WIDOKI[id];
    if (!v) return;
    S.widok = id; ustawSam(v[6]);
    if (kam.tryb !== 'wolna') przelaczTryb(kam, 'wolna');
    const rama = okr3d.obrazGracza()?.rama;
    if (v[1] >= 0 && rama) { maszyny[v[8] || 0].obraz.punkt(v[1], v[2], _c, v[7]); for (let q = 0; q < 3; q++) kam.przesCel[q] = _c[q] - rama.pos[q]; } else kam.przesCel.fill(0);
    kam.azCel = v[3]; kam.katCel = v[4]; kam.zoomCel = H / v[5];
    if (od) { kam.az = kam.azCel; kam.kat = kam.katCel; kam.zoom = kam.zoomCel; for (let q = 0; q < 3; q++) kam.przes[q] = kam.przesCel[q]; }
    odswiez();
  }
  for (const [id, v] of Object.entries(WIDOKI)) { const b = document.createElement('button'); b.dataset.id = id; b.innerHTML = `${v[0]} <kbd>${$('widoki').children.length + 1}</kbd>`; b.addEventListener('click', () => { widok(id); b.blur(); }); $('widoki').append(b); }
  function pokaz(wl) { S.pokaz = wl; S.pokazT = 0; S.pokazI = 0; if (wl) rozkaz({ wlaczony: true, hamulec: false, dopalacz: false, gaz: 1 }); odswiez(); }
  function ustawTlo(id) {
    S.tlo = id;
    const Z = kule.find((c) => c.id === 'earth');
    u.X = id === 'ziemia' ? Z.x + 0.42 * (Z.R + 1100) : Z.x; u.Y = -(id === 'ziemia' ? Z.y - 0.907 * (Z.R + 1100) : Z.y - Z.R * 6);
    // Olimp rufą do Słońca: inaczej ciemny pancerz ginie w cieniu
    if (OLIMP && id !== 'ziemia') { const S0 = uklad.SUN, r = Math.hypot(Z.x - S0.x, Z.y - S0.y); u.X = S0.x + 0.62 * r; u.Y = -S0.y + 0.78 * r; }
    okr3d.ustawPoczatek(u.X, u.Y, 0); odswiez();
  }
  for (const b of $('okrety').children) { b.classList.toggle('on', b.dataset.id === KTORY); b.addEventListener('click', () => { if (b.dataset.id !== KTORY) location.search = b.dataset.id === 'aquila' ? '' : `?okret=${b.dataset.id}`; }); }
  const klik = (id, fn) => $(id).addEventListener('click', () => { fn(); $(id).blur(); odswiez(); });
  klik('hamulec', () => recznie({ hamulec: !g.hamulec })); klik('dopalacz', () => recznie({ dopalacz: !g.dopalacz, gaz: g.dopalacz ? g.gaz : 1 })); klik('silnik', () => recznie({ wlaczony: !g.wlaczony }));
  klik('pokaz', () => pokaz(!S.pokaz)); klik('obudowa', () => { const v = gondole.U.zdejmij.value > 0.5 ? 0 : 1; for (const m of maszyny) m.obraz.U.zdejmij.value = v; }); klik('wolno', () => { S.tempo = S.tempo === 1 ? 0.25 : 1; }); klik('pauza', () => { S.pauza = !S.pauza; });
  klik('sam', () => ustawSam(!S.sam));
  klik('tlo', () => ustawTlo(S.tlo === 'ziemia' ? 'kosmos' : 'ziemia')); klik('panele', () => document.body.classList.toggle('clean'));
  $('gaz').addEventListener('input', (e) => recznie({ gaz: e.target.value / 100 }));
  const PRZYC = { KeyP: 'pokaz', KeyO: 'obudowa', KeyT: 'wolno', Space: 'pauza', KeyH: 'panele', Digit0: 'silnik' };
  window.addEventListener('keydown', (e) => {
    if (e.target.tagName === 'INPUT' && e.code.startsWith('Arrow')) return;
    if (e.repeat) { if (e.code === 'Space') e.preventDefault(); return; }
    if (e.code === 'KeyS') recznie({ hamulec: true });
    else if (e.code === 'KeyW') recznie({ gaz: 1, hamulec: false, wlaczony: true });
    else if (e.code.startsWith('Shift')) recznie({ dopalacz: true, gaz: 1 });
    else if (PRZYC[e.code]) { e.preventDefault(); $(PRZYC[e.code]).click(); }
    else { const nr = /^Digit([1-9])$/.exec(e.code), id = nr && Object.keys(WIDOKI)[nr[1] - 1]; if (id) widok(id); }
  });
  window.addEventListener('keyup', (e) => { if (e.code === 'KeyS') recznie({ hamulec: false }); else if (e.code.startsWith('Shift')) recznie({ dopalacz: false }); });
  const mysz = { x: 0, y: 0, obrot: false, przes: false };
  kanwa.addEventListener('contextmenu', (e) => e.preventDefault());
  kanwa.addEventListener('pointerdown', (e) => { kanwa.setPointerCapture(e.pointerId); mysz.x = e.clientX; mysz.y = e.clientY; if (e.button === 1 || e.shiftKey) { mysz.przes = true; e.preventDefault(); } else mysz.obrot = true; });
  kanwa.addEventListener('pointermove', (e) => { const dx = e.clientX - mysz.x, dy = e.clientY - mysz.y; mysz.x = e.clientX; mysz.y = e.clientY; if (mysz.przes) przesun(kam, dx, dy); else if (mysz.obrot) obroc(kam, dx, dy); });
  for (const t of ['pointerup', 'pointercancel']) kanwa.addEventListener(t, () => { mysz.obrot = mysz.przes = false; });
  kanwa.addEventListener('wheel', (e) => { e.preventDefault(); kolko(kam, e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY); }, { passive: false });
  window.addEventListener('resize', () => { W = innerWidth; H = innerHeight; Core3D.resize(W, H); ustawOkno(kam, W, H); });

  // ------------------------------------------------------------------------------------------ światło gazu na piórach i kadłubie
  function swiatla() {
    const fl = Core3D.fx?.lights;
    if (!fl) return;
    for (const [nr, m] of maszyny.entries()) for (let i = 0; i < (S.sam ? (nr ? 0 : 1) : m.miejsca.length); i++) {
      const { s: k, plyta } = m.miejsca[i], q = m.s, W = m.rodzaj.wariant.plazma, j = 1 / Math.max(...W);
      if (fiz.gracz.stan.stan[plyta] !== 0) continue;
      // `z` — w poprzek szerokiego silnika
      const daj = (x, y, moc, zas) => { if (moc < 0.02) return; m.obraz.punkt(i, x, _c, y); fizykaNaGre(u, _c[0], _c[1], _c2); fl.point(_c2[0], _c2[1], W[0] * j * 1.3 * moc, W[1] * j * 1.3 * moc, W[2] * j * 1.3 * moc, 1, zas * k, _c[2]); };
      if (m.rodzaj.swiatla) m.rodzaj.swiatla(q, (x, y, z, moc, zas) => daj(x, [y, z], moc, zas), true);
      else if (m.rodzaj === RODZAJE.lamele) for (const z of [-56, 0, 56]) { daj(40, [0, z], 1.2 * q.komora, 90); daj(158, [0, z], 4 * q.plomien * (1 + 0.6 * q.moc + 1.4 * q.kop + 0.15 * q.migot), 190); for (const y of [-68, 68]) daj(34, [y, z], 4.4 * q.wstecz * (1 + q.kopWstecz), 150); }
      else if (m.rodzaj.wariant.plaski) for (const y of [-80, 0, 80]) { daj(48, [0, y], 1.3 * q.komora, 110); daj(170, [0, y], 4 * q.plomien * (1 + 0.6 * q.moc + 1.4 * q.kop + 0.15 * q.migot), 230); daj(128, [84, y], 5 * q.wstecz * (1 + q.kopWstecz), 170); daj(128, [-84, y], 5 * q.wstecz * (1 + q.kopWstecz), 170); }
    }
  }

  // ------------------------------------------------------------------------------------------ klatka
  /** Uderzenie silnika w kadr: odpalenie, dopalacz, gaz w przesłony albo szczęki; przy ciągu lekkie drżenie. Z daleka słabsze. */
  function wstrzasnij(cam) {
    const h = H / cam.pxNaJednostke, blisko = Math.min(1, (OLIMP ? 2400 : 800) / h), t = g.czas * 6.28318, A = h * blisko * (0.014 * g.wstrzas + 0.0008 * (g.ciag + 1.2 * g.moc + 0.8 * g.wstecz));
    if (A < 1e-4) return;
    const x = A * (Math.sin(t * 13.7) + 0.6 * Math.sin(t * 22.9 + 1.3)), y = A * (Math.sin(t * 16.1 + 0.7) + 0.6 * Math.sin(t * 27.3 + 2.1)), p = cam.position;
    p.x += cam.prawo[0] * x + cam.gora[0] * y; p.y += cam.prawo[1] * x + cam.gora[1] * y; p.z += cam.prawo[2] * x + cam.gora[2] * y;
  }
  let akum = 0, czas = 0;
  const _gr = [0, 0], _sw = [0, 0, 0], _v = [0, 0];
  function krokMaszyny(dt) {
    if (S.pokaz) {
      S.pokazT -= dt;
      if (S.pokazT <= 0) { const [t, o, w] = POKAZ[S.pokazI++ % POKAZ.length]; S.pokazT += t; rozkaz(o); if (w !== S.widok && !mysz.obrot) widok(w); }
    }
    for (const m of maszyny) m.rodzaj.krok(m.s, dt);
    okr3d.dyszeGracza.ciag = g.ciag;      // małe dysze Olimpu: dawna struga gry
  }
  function klatka(teraz) {
    const t1 = performance.now(), dtK = S.ost ? Math.min(0.1, Math.max(0, (teraz - S.ost) / 1000)) : 0, dt = S.pauza ? 0 : dtK * S.tempo;
    S.ost = teraz; czas += dt; akum = dt;
    while (akum > 1e-6) { const k = Math.min(akum, 1 / 60); krokMaszyny(k); akum -= k; }
    if (dt > 0) SimClock.advance(dt);
    okr3d.klatka(1, czas);
    const og = okr3d.obrazGracza(), rama = og.rama;
    for (const m of maszyny) { m.obraz.ustaw(m.s); m.obraz.poza(fiz.gracz, rama); }
    swiatla();
    const cam = krokKamery(kam, { dt: dtK, u, poza: rama.pos, v: _v, kule });
    wstrzasnij(cam);
    okr3d.ustawLod(cam); ustawKamereGlobalna(stan, cam, teraz);
    fizykaNaGre(u, rama.pos[0], rama.pos[1], _gr);
    const sh = stan.ship; sh.pos.x = sh.x = _gr[0]; sh.pos.y = sh.y = _gr[1]; sh.angle = 0;
    stan.playerPose.x = _gr[0]; stan.playerPose.y = _gr[1]; stan.playerPose.angle = 0;
    przesuniecieSwiatla(uklad.SUN.x - cam.x, -(uklad.SUN.y - cam.y), _sw);
    okr3d.kierunekSlonca.set(_sw[0], _sw[1], _sw[2]).normalize();
    Core3D.syncCamera(cam); SimClock.beginRender(1, DT, dt <= 0);
    window.updatePlanets3D(dt, cam);
    Core3D.render();
    for (const [k, b] of paski) b.style.transform = `scaleX(${Math.min(1, g[k]).toFixed(3)})`;
    S.msKlatka += (performance.now() - t1 - S.msKlatka) * 0.05; S.klatki++; S.fpsK++;
    if (teraz - S.fpsT >= 500) { S.fps = S.fpsK * 1000 / Math.max(1, teraz - S.fpsT); S.fpsK = 0; S.fpsT = teraz; }
    for (let i = S.czekajacy.length - 1; i >= 0; i--) { const c = S.czekajacy[i]; if (--c.n > 0) continue; S.czekajacy.splice(i, 1); c.ok(true); }
  }
  let bledyK = 0;
  function petla(t) { try { klatka(t); bledyK = 0; } catch (e) { zglos(`Klatka: ${e?.stack || e}`); if (++bledyK > 20) return; } requestAnimationFrame(petla); }
  const czekajKlatek = (n = 1) => new Promise((ok) => S.czekajacy.push({ n: Math.max(1, n | 0), ok }));

  // ------------------------------------------------------------------------------------------ start
  for (let i = 0; i < 40; i++) fiz.krok();      // okręt osiada w swojej pozie, potem stoi
  okr3d.poKroku(null);
  kurtyna('kompilacja shaderów…');
  ustawTlo('ziemia'); klatka(performance.now()); widok('rufa', true); klatka(performance.now());
  await Core3D.warmup.flush?.({ timeoutMs: 30000, pelnaKolejka: true });
  requestAnimationFrame(petla);
  await czekajKlatek(8); ustawTlo('kosmos'); await czekajKlatek(4);
  S.odsloniete = true;
  for (let i = 0; i < 480; i++) for (const m of maszyny) m.rodzaj.krok(m.s, 1 / 60);
  $('loading').style.display = 'none';
  pokaz(par.get('pokaz') !== '0');
  Object.assign(hak, {
    stats: () => ({ bledy: S.bledy.slice(), pipelineSync: S.pipelineSync, pipelineSyncNazwy: S.pipelineSyncNazwy.slice(), ladowanieMs: Math.round(performance.now() - t0), trojkaty: gondole.zestawy[0].bryla.geometry.userData.trojkatow,
      klatka: { fps: Math.round(S.fps), cpuMs: +S.msKlatka.toFixed(2), gpuMs: +(Number(Core3D.gpuFrameMs) || 0).toFixed(3), probki: Core3D.gpuFrameSamples | 0 }, stan: Object.fromEntries(['komora', 'czolo', 'ciag', 'moc', 'wstecz', 'zamki', 'plaszcz', 'drzwi', 'iglica', 'platki'].map((k) => [k, +g[k].toFixed(3)])), okret: KLUCZ, zar: [...g.zar].map((v) => +v.toFixed(2)) }),
    runFrames: async (n = 1) => { await czekajKlatek(n); return S.klatki; },
    /** Przewija maszynę o `s` sekund bez czekania (zrzuty). */
    przewin: (s) => { for (let i = 0; i < Math.round(s * 60); i++) krokMaszyny(1 / 60); },
    /** o: { gaz, dopalacz, hamulec, wlaczony, widok, kat: [az, kat], cel: [silnik, x], kadr: wysokość [j.], obudowa, tlo, pauza, tempo, pokaz } */
    ustaw(o = {}) {
      if (o.pokaz !== undefined) pokaz(!!o.pokaz);
      rozkaz(o);
      if (o.tlo) ustawTlo(o.tlo);
      if (o.widok) widok(o.widok, true);
      if (o.sam !== undefined) ustawSam(!!o.sam);
      if (o.kat) { kam.az = kam.azCel = o.kat[0]; kam.kat = kam.katCel = o.kat[1]; }
      if (o.kadr) kam.zoom = kam.zoomCel = H / o.kadr;
      if (o.cel) { const rama = okr3d.obrazGracza().rama; gondole.punkt(o.cel[0], o.cel[1], _c); for (let q = 0; q < 3; q++) kam.przes[q] = kam.przesCel[q] = _c[q] - rama.pos[q]; }
      if (o.obudowa !== undefined) for (const m of maszyny) m.obraz.U.zdejmij.value = o.obudowa ? 0 : 1;
      if (o.pauza !== undefined) S.pauza = !!o.pauza;
      if (o.tempo) S.tempo = o.tempo;
      odswiez();
      return true;
    },
    wnetrze: { Core3D, fiz, okr3d, gondole, maszyny, g, kam, u, THREE }
  });
  hak.ready = true;
}
main().catch((e) => { kurtyna('Błąd startu — szczegóły na dole strony.'); hak.error = String(e?.stack || e); zglos(`Start: ${hak.error}`); });
