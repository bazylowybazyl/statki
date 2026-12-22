// ============================================================
// DEMO „TARCZA BEZ HEKSÓW” (prośba użytkownika 2026-12-22: „chcę być inny niż inni”) — WSPÓLNA SCENA wariantów.
// Prawdziwy Atlas i rdzeń tarczy gry (HP, dziury, pękanie, rozruch) liczone na stronie; warianty to tylko obraz tych samych
// zdarzeń. Kontrakt wariantu: KONTRAKT.md. Hak narzędzi: window.__demo — scripts/webgpu/tarcza-wyglad-demo.mjs.
// ?tylko=<id>[,<id>] — ładuje wybrane warianty (narzędzia; błąd cudzego modułu nie przeszkadza).
// ============================================================
import * as THREE from 'three/webgpu';
import { Core3D } from '../../src/3d/core3d.js';
import '../../src/3d/planet3d.assets.js';
import { ustawTrybCieniCial3D } from '../../src/3d/sunShadowMask.js';
import { FX_DISTORT_LAYER } from '../../src/3d/fx/fxFrame.js';
import { WARIANT_INSTANCJI } from '../../src/3d/rozgrzewka.js';
import { SwiatOkretow3D } from '../../src/3d/okretySzkielet/obrazOkretow.js';
import { ksztaltTarczy } from '../../src/okrety-szkielet/tarcze/ksztalt.js';
import { STAN_TARCZY, TARCZE } from '../../src/okrety-szkielet/tarcze/tarcza.js';
import { ZD_TARCZA } from '../../src/okrety-szkielet/walka/walka.js';
import { DT, prng } from '../../src/okrety-szkielet/stale.js';
import { przesuniecieSwiatla } from '../../src/data/kierunekSwiatlaSlonca.js';
import { SimClock } from '../../src/game/simClock.js';
import { zbudujUklad, miejsceStartu, ZIARNO_STARTU } from '../../src/gra/mapaUkladu.js';
import { utworzUklad, fizykaNaGre, scenaNaFizyke, yawZMacierzy } from '../../src/gra/uklad.js';
import { utworzKamere, ustawOkno, krokKamery, przelaczTryb, kolko, obroc, przesun, promienEkranu } from '../../src/gra/kamera.js';
import { utworzStanRenderu, podepnijGlobale, ustawKamereGlobalna } from '../../src/gra/swiat.js';
import { kuleSwiata } from '../../src/gra/cialaNiebieskie.js';
import { ObrazTarcz } from '../../src/gra/tarcze/obraz.js';
import { wczytajLod } from '../../src/gra/lod.js';
import { BRONIE_DEMA, STRONY, drogaDoCelu, kierunekDoRamy, strzal, torWPunkt } from './strzal.js';
import { WARSTWA_TARCZ } from './pole.js';
import { WARIANTY } from './warianty.js';
import { KLUCZ, liczWidocznosc, wczytajAtlasa } from './okret.js';

const $ = (id) => document.getElementById(id), par = new URLSearchParams(location.search);
const hak = window.__demo = { ready: false, error: null };
const S = { bledy: [], pipelineSync: 0, pipelineSyncNazwy: [], odsloniete: false, klatki: 0, fps: 0, fpsK: 0, fpsT: 0, ost: 0, czekajacy: [],
  wariant: 'wlokna', bron: 'ciezka', kamera: 'gra', tempo: '1', tlo: 'kosmos', pokaz: false, slabe: false, tryb: false, msWariant: 0, msKlatka: 0 };
function zglos(t) {
  t = String(t);
  if (S.bledy.length < 60) S.bledy.push(t);
  const el = $('errors');
  el.style.display = 'block'; if (el.textContent.length < 6000) el.textContent += `${t}\n`;
}
window.addEventListener('error', (e) => zglos(`JS: ${e.message} @ ${e.filename}:${e.lineno}`));
window.addEventListener('unhandledrejection', (e) => zglos(`Promise: ${e.reason?.stack || e.reason}`));
{ const ce = console.error.bind(console); console.error = (...a) => { if (S.bledy.length < 60) S.bledy.push(a.map((x) => (x && x.stack) || String(x)).join(' ').slice(0, 900)); ce(...a); }; }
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
const KAMERY = { gra: ['Jak w grze', 3000], blisko: ['Z bliska', 1500], detal: ['Detal', 760] };   // [j.] wysokości kadru
const TEMPA = { 1: '1×', 0.25: '0,25×', 0: 'Pauza' }, TLA = { kosmos: 'Kosmos', ziemia: 'Jasna Ziemia' };
const ZDARZENIA = { pokaz: 'Pokaz na okrągło', seria: 'Szybka seria', salwa: 'Ciężka salwa', rakiety: 'Rakiety', punkt: 'Ogień w jeden punkt', pekniecie: 'Pęknięcie pola' };
const ST = STAN_TARCZY;

async function main() {
  const t0 = performance.now(), los = prng(0x51ab7), kanwa = $('gl');
  let W = innerWidth, H = innerHeight;
  const uklad = zbudujUklad(ZIARNO_STARTU), start = miejsceStartu(uklad, 2400);
  const u = utworzUklad(start.x, -start.y), kule = kuleSwiata(uklad), stan = utworzStanRenderu(uklad), kam = utworzKamere(W, H);
  kam.zoom = kam.zoomCel = H / KAMERY.gra[1];
  stan.camera = krokKamery(kam, { dt: 0, u, poza: [0, 0, 0], v: [0, 0] });
  podepnijGlobale(stan);
  const daneP = wczytajAtlasa();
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
  kurtyna('Atlas…');
  const { fiz } = await daneP, d = fiz.gracz.d, K = ksztaltTarczy(d);
  { const ob = d.obrys; stan.ship.h = ob.x1 - ob.x0; stan.ship.w = ob.y1 - ob.y0; }
  const okr3d = new SwiatOkretow3D({ liczWidocznosc, nowyWyglad: true });
  okr3d.ustawPoczatek(u.X, u.Y, 0); okr3d.podepnijScene(fiz); okr3d.zglosRozgrzewke();
  await wczytajLod([KLUCZ], (k, l, ab) => okr3d.zasoby.dodajLod(fiz.dane(k), l, ab), S.bledy, [0.5, 1, 2]);
  const heksy = new ObrazTarcz({ fiz, okr3d, u });
  heksy.start();

  // ------------------------------------------------------------------------------------------ warianty
  const poleG = new THREE.Group(); poleG.name = 'pole (rama M okrętu)'; poleG.matrixAutoUpdate = false;
  okr3d.grupa.add(poleG);
  const rama = { pos: [0, 0, 0], R: [1, 0, 0, 0, 1, 0, 0, 0, 1] }, _g = [0, 0];
  const swiat = (x, y, z, out) => { const { pos: p, R } = rama; out[0] = p[0] + R[0] * x + R[1] * y + R[2] * z; out[1] = p[1] + R[3] * x + R[4] * y + R[5] * z; out[2] = p[2] + R[6] * x + R[7] * y + R[8] * z; return out; };
  const _s = [0, 0, 0], barwa = new THREE.Color('#5992f7');
  const ctx = { Core3D, renderer: Core3D.renderer, K, d, los, barwa,
    /** Błysk światła w punkcie ramy M na kadłubie: barwa liniowa, moc ~2…9, zasięg [j.], życie [s]. */
    blysk(x, y, z, r, g, b, moc, zasieg, zycie) { const fl = Core3D.fx?.lights; if (!fl) return; swiat(x, y, z, _s); fizykaNaGre(u, _s[0], _s[1], _g); fl.flash(_g[0], _g[1], r, g, b, moc, zasieg, zycie, 2, 0, _s[2]); },
    /** Światło na JEDNĄ klatkę (wołane co klatkę z `klatka`); r, g, b już z mocą. */
    swiatlo(x, y, z, r, g, b, zasieg) { const fl = Core3D.fx?.lights; if (!fl) return; swiat(x, y, z, _s); fizykaNaGre(u, _s[0], _s[1], _g); fl.point(_g[0], _g[1], r, g, b, 1, zasieg, _s[2]); } };
  const V = new Map(), tylko = par.get('tylko')?.split(',');
  for (const w of WARIANTY) {
    if (!w.wczytaj || (tylko && !tylko.includes(w.id))) continue;
    kurtyna(`${w.nazwa}…`);
    try {
      const v = await (await w.wczytaj()).utworz(ctx);
      for (const m of v.siatki) { m.layers.set(WARSTWA_TARCZ); m.frustumCulled = false; poleG.add(m); }
      for (const m of v.siatkiDist || []) { m.layers.set(FX_DISTORT_LAYER); m.frustumCulled = false; poleG.add(m); }
      const wariant = v.instancje ? WARIANT_INSTANCJI : undefined;
      Core3D.warmup.add({ name: `tarcza ${w.id}`, objects: () => v.siatki, phase: 'loading', layer: WARSTWA_TARCZ, ortho: false, variant: wariant });
      if (v.siatkiDist?.length) Core3D.warmup.add({ name: `tarcza ${w.id} (DIST)`, objects: () => v.siatkiDist, phase: 'loading', layer: FX_DISTORT_LAYER, ortho: false, variant: wariant });
      if (v.compute) Core3D.addFxStep({ name: `tarcza ${w.id}`, update: (c) => { if (S.wariant === w.id && dtKlatki > 0) v.compute(c.renderer, dtKlatki); }, warm: (c) => (v.warm ? v.warm(c.renderer) : v.compute(c.renderer, 0)) });
      V.set(w.id, v);
    } catch (e) { zglos(`Wariant „${w.id}”: ${e?.stack || e}`); }
  }
  if (!V.has(S.wariant)) S.wariant = V.keys().next().value || 'heksy';

  // ------------------------------------------------------------------------------------------ pociski: smuga leci, trafienie liczy rdzeń w chwili dolotu
  const grupaP = new THREE.Group(), geoP = new THREE.BoxGeometry(1, 1, 1), matP = {}, pociski = [];
  for (const [id, kol] of Object.entries({ lekka: [5, 3.2, 1.2], ciezka: [6, 2.4, 0.7], rakieta: [6, 4.2, 2.6] })) { const m = new THREE.MeshBasicNodeMaterial({ color: new THREE.Color(...kol) }); m.name = `pocisk dema (${id})`; m.fog = false; matP[id] = m; }
  for (let i = 0; i < 64; i++) { const m = new THREE.Mesh(geoP, matP.ciezka); m.visible = false; m.frustumCulled = false; grupaP.add(m); pociski.push({ m, t: -1, T: 0, bron: '', o: [0, 0, 0], d: [0, 0, 0] }); }
  okr3d.grupa.add(grupaP);
  Core3D.warmup.add({ name: 'pociski dema', objects: () => Object.values(matP).map((m, i) => { pociski[i].m.material = m; return pociski[i].m; }), phase: 'loading', ortho: false });
  const WYMIAR = { lekka: [90, 4], ciezka: [170, 9], rakieta: [70, 13] }, _x = new THREE.Vector3(1, 0, 0), _dk = new THREE.Vector3();
  function wystrzel(bron, o, k) {
    const p = pociski.find((q) => q.t < 0), droga = drogaDoCelu(fiz, fiz.gracz, o, k);
    if (!p) return;
    p.t = 0; p.T = Math.min(droga, 6000) / BRONIE_DEMA[bron].v; p.bron = bron;
    for (let q = 0; q < 3; q++) { p.o[q] = o[q]; p.d[q] = k[q]; }
    p.m.material = matP[bron]; p.m.scale.set(WYMIAR[bron][0], WYMIAR[bron][1], WYMIAR[bron][1]);
    p.m.quaternion.setFromUnitVectors(_x, _dk.set(k[0], k[1], k[2])); p.m.visible = true;
  }
  let czas = 0, dtKlatki = 0, ostPunkt = null;
  const _k = [0, 0, 0];
  /** Zdarzenia pola z rdzenia → wybrany wariant (heksy biorą je z `walka.zd`, jak w grze). */
  function zdarzeniaPola(kier) {
    const w = fiz.walka, n = w.nTarcz, Z = w.tarczeZd;
    if (!n) return;
    for (let i = 0; i < n; i++) {
      const o = i * ZD_TARCZA;
      ostPunkt = [Z[o + 1], Z[o + 2], Z[o + 3]];
      if (kier) kierunekDoRamy(fiz.gracz, kier, _k); else { _k[0] = -Z[o + 4]; _k[1] = -Z[o + 5]; _k[2] = -Z[o + 6]; }
      V.get(S.wariant)?.trafienie({ x: Z[o + 1], y: Z[o + 2], z: Z[o + 3], nx: Z[o + 4], ny: Z[o + 5], nz: Z[o + 6], kx: _k[0], ky: _k[1], kz: _k[2], obr: Z[o + 7], klasa: Z[o + 8], rakieta: Z[o + 9] === 1, hp: Z[o + 14], czas });
    }
    w.zd = { tarcze: Z.slice(0, n * ZD_TARCZA), nTarcz: n };
    if (S.wariant === 'heksy') heksy.poKroku(); else heksy._ostZd = w.zd;
    w.nTarcz = 0;
  }

  // ------------------------------------------------------------------------------------------ zdarzenia pokazu
  const kolejka = [];                                        // { t, bron, c, k, r }
  const ob = d.obrys, wPrz = (f, a, b) => a + (b - a) * f;
  const celLosowy = () => [wPrz(0.1 + 0.8 * los(), ob.x0, ob.x1), wPrz(0.35 + 0.3 * los(), ob.y0, ob.y1), wPrz(0.4 + 0.3 * los(), ob.z0, ob.z1)];
  const PUNKT = [wPrz(0.52, ob.x0, ob.x1), wPrz(0.38, ob.y0, ob.y1), wPrz(0.7, ob.z0, ob.z1)];
  const DZIALANIA = {
    seria(t = 0) { const c = celLosowy(); for (let i = 0; i < 26; i++) kolejka.push({ t: t + i * 0.07, bron: 'lekka', c: [c[0] + (los() - 0.5) * 260, c[1], c[2]], k: STRONY.prawa, r: 0.14 }); },
    salwa(t = 0) { for (let i = 0; i < 7; i++) kolejka.push({ t: t + i * 0.13, bron: 'ciezka', c: celLosowy(), k: STRONY.prawa, r: 0.1 }); },
    rakiety(t = 0) { for (let i = 0; i < 3; i++) kolejka.push({ t: t + i * 0.45, bron: 'rakieta', c: celLosowy(), k: i === 1 ? STRONY.gora : STRONY.prawa, r: 0.1 }); },
    punkt(t = 0) { for (let i = 0; i < 48; i++) kolejka.push({ t: t + i * 0.085, bron: 'ciezka', c: PUNKT, k: STRONY.prawa, r: 0.012 }); },
    pekniecie(t = 0) { kolejka.push({ t, bron: 'rakieta', c: PUNKT, k: STRONY.prawa, r: 0.02, zeruj: true }); }
  };
  const POKAZ = [['seria', 3.2], ['salwa', 3.4], ['rakiety', 4.2], ['punkt', 7.2], ['pekniecie', 5.5]];
  let pokazT = 0, pokazI = 0;
  function krokPokazu(dt) {
    if (!S.pokaz) return;
    pokazT -= dt;
    if (pokazT > 0) return;
    const [z, t] = POKAZ[pokazI++ % POKAZ.length];
    if (z === 'seria') napelnij();
    DZIALANIA[z](); pokazT = t;
  }
  function napelnij() { const T = fiz.gracz.tarcza; T.val = T.max * (S.slabe ? 0.22 : 1); T.zegar = S.slabe ? 1e6 : 0; }
  function nowyOkret() {
    fiz.reset(); fiz.ustawPostaweTarcz(S.tryb); okr3d.podepnijWszystkie(); heksy.synchronizuj();
    for (const p of pociski) { p.t = -1; p.m.visible = false; }
    kolejka.length = 0; ostPunkt = null; stanPoprz = -1;
    for (const v of V.values()) v.czysc?.();
    for (let i = 0; i < 45; i++) krokFizyki(false);
    napelnij();
  }

  // ------------------------------------------------------------------------------------------ fizyka
  function krokFizyki(obraz = true) {
    fiz.walka.nTarcz = 0;
    fiz.krok(); SimClock.advance(DT);
    if (obraz) okr3d.poKroku(null); else okr3d.obrazGracza()?.zapisz();
  }
  let akum = 0, mysz = { x: 0, y: 0, lewy: false, prawy: false, srodek: false, t: 0 };
  function fizyka(dt) {
    akum = Math.min(akum + dt, 5 * DT);
    while (akum >= DT) {
      akum -= DT;
      for (let i = kolejka.length - 1; i >= 0; i--) {
        const s = kolejka[i]; s.t -= DT;
        if (s.t > 0) continue;
        kolejka.splice(i, 1);
        if (s.zeruj) { const T = fiz.gracz.tarcza; T.val = Math.min(T.val, 500); }
        const tor = torWPunkt(fiz.gracz, s.c, s.k, 2600, los, s.r);
        wystrzel(s.bron, tor.o, tor.d);
      }
      for (const p of pociski) {
        if (p.t < 0) continue;
        p.t += DT;
        if (p.t < p.T) continue;
        p.t = -1; p.m.visible = false;
        const w = strzal(fiz, fiz.gracz, p.bron, p.o, p.d);
        if (w && !w.tarcza) okr3d.iskryStrzalu(w, p.bron);
        zdarzeniaPola(p.d);
      }
      krokFizyki();
    }
    return akum / DT;
  }

  // ------------------------------------------------------------------------------------------ stan pola dla wariantu
  const SP = { czas: 0, hp: 1, stan: 0, postep: 0, slabe: 0, pokaz: 0, dziury: null, nDziur: 0, wersjaDziur: 0, twardosc: 1 };
  let stanPoprz = -1;
  function klatkaWariantu(dt) {
    const T = fiz.gracz.tarcza, v = V.get(S.wariant), t = performance.now();
    if (T.stan !== stanPoprz) {
      if (T.stan === ST.PEKANIE) { const p = ostPunkt || [K.c[0], K.c[1], K.c[2] + K.e[2]]; v?.pekniecie({ x: p[0], y: p[1], z: p[2], czas }); }
      stanPoprz = T.stan;
    }
    const zywe = T.stan === ST.AKTYWNA || T.stan === ST.ROZRUCH;
    SP.czas = czas; SP.hp = T.udzial(); SP.stan = T.stan; SP.postep = T.postep; SP.twardosc = T.twardosc;
    SP.slabe = zywe ? Math.max(0, (TARCZE.slabe - SP.hp) / TARCZE.slabe) : 0;
    SP.pokaz = T.pokaz && zywe ? Math.min(1, SP.pokaz + dt / 0.45) : Math.max(0, SP.pokaz - dt / 0.45);
    SP.dziury = T.nDziur ? T.dziury : null; SP.nDziur = T.nDziur; SP.wersjaDziur = T.wersjaDziur;
    for (const [id, w] of V) if (id !== S.wariant) { for (const m of w.siatki) m.visible = false; for (const m of w.siatkiDist || []) m.visible = false; }
    if (v) {
      const rysuje = v.klatka(dt, SP) !== false;
      Core3D.setShieldLayerActive(rysuje);
      if (rysuje && v.siatkiDist?.some((m) => m.visible)) Core3D.setDistortLayerActive(true);
    }
    S.msWariant += (performance.now() - t - S.msWariant) * 0.05;
  }

  // ------------------------------------------------------------------------------------------ panel
  const panel = $('panel');
  function przyciski(grupa, lista, akcja) {
    for (const [id, napis] of lista) {
      const b = document.createElement('button');
      b.textContent = napis; b.dataset.id = id;
      b.addEventListener('click', () => { akcja(id); b.blur(); odswiezPanel(); });
      panel.querySelector(`[data-grupa="${grupa}"]`).appendChild(b);
    }
  }
  function ustawWariant(id) {
    if (id !== 'heksy' && !V.has(id)) return;
    S.wariant = id;
    heksy.pokaz = id === 'heksy';
    V.get(id)?.czysc?.();
    odswiezPanel();
  }
  function ustawTlo(id) {
    S.tlo = id;
    const Z = kule.find((c) => c.id === 'earth');
    u.X = id === 'ziemia' ? Z.x + 0.42 * (Z.R + 1100) : Z.x; u.Y = -(id === 'ziemia' ? Z.y - 0.907 * (Z.R + 1100) : Z.y - Z.R * 6);
    okr3d.ustawPoczatek(u.X, u.Y, 0);
  }
  function ustawKamere(id) { S.kamera = id; if (kam.tryb === 'wolna') przelaczTryb(kam, 'zablokowana'); kam.zoomCel = H / KAMERY[id][1]; }
  function zdarzenie(id) {
    if (id === 'pokaz') { S.pokaz = !S.pokaz; pokazT = 0; pokazI = 0; if (S.pokaz) kolejka.length = 0; return; }
    S.pokaz = false; DZIALANIA[id]();
  }
  function przelaczStan(id) {
    if (id === 'slabe') { S.slabe = !S.slabe; napelnij(); }
    if (id === 'tryb') { S.tryb = !S.tryb; fiz.ustawPostaweTarcz(S.tryb); }
    if (id === 'rozruch') { const T = fiz.gracz.tarcza; T.stan = ST.ROZRUCH; T.postep = 0; napelnij(); }
    if (id === 'nowy') nowyOkret();
  }
  przyciski('wariant', WARIANTY.map((w) => [w.id, w.nazwa]), ustawWariant);
  przyciski('zdarzenie', Object.entries(ZDARZENIA), zdarzenie);
  przyciski('bron', Object.entries(BRONIE_DEMA).map(([k, b]) => [k, b.nazwa]), (id) => { S.bron = id; });
  przyciski('stan', [['tryb', 'Tryb TARCZE (widoczna)'], ['slabe', 'Słabe pole'], ['rozruch', 'Włączenie pola'], ['nowy', 'Nowy okręt']], przelaczStan);
  przyciski('kamera', Object.entries(KAMERY).map(([k, v]) => [k, v[0]]), ustawKamere);
  przyciski('tempo', [['1', TEMPA[1]], ['0.25', TEMPA[0.25]], ['0', TEMPA[0]]], (id) => { S.tempo = id; });
  przyciski('tlo', Object.entries(TLA), ustawTlo);
  function odswiezPanel() {
    const zaznacz = (g, f) => panel.querySelectorAll(`[data-grupa="${g}"] button`).forEach((b) => b.classList.toggle('on', f(b.dataset.id)));
    for (const g of ['wariant', 'bron', 'kamera', 'tempo', 'tlo']) zaznacz(g, (id) => id === S[g]);
    zaznacz('zdarzenie', (id) => id === 'pokaz' && S.pokaz); zaznacz('stan', (id) => (id === 'tryb' && S.tryb) || (id === 'slabe' && S.slabe));
    panel.querySelectorAll('[data-grupa="wariant"] button').forEach((b) => { b.disabled = b.dataset.id !== 'heksy' && !V.has(b.dataset.id); });
    $('opis').textContent = WARIANTY.find((w) => w.id === S.wariant).opis;
  }

  // ------------------------------------------------------------------------------------------ wejście
  let altSam = false;
  const KL = { KeyW: 'naprzod', KeyS: 'wstecz', KeyA: 'lewo', KeyD: 'prawo' };
  window.addEventListener('keydown', (e) => {
    if (e.code === 'AltLeft' || e.code === 'AltRight') { e.preventDefault(); if (!e.repeat) altSam = true; return; }
    altSam = false;
    if (KL[e.code]) { fiz.wejscie[KL[e.code]] = true; e.preventDefault(); return; }
    const nr = /^Digit([1-4])$/.exec(e.code);
    if (nr && !e.repeat) ustawWariant(WARIANTY[nr[1] - 1].id);
  });
  window.addEventListener('keyup', (e) => { if (KL[e.code]) fiz.wejscie[KL[e.code]] = false; if ((e.code === 'AltLeft' || e.code === 'AltRight') && altSam) { altSam = false; przelaczTryb(kam); } });
  window.addEventListener('blur', () => { altSam = false; mysz.lewy = false; for (const k of Object.values(KL)) fiz.wejscie[k] = false; });
  const _r = { o: [0, 0, 0], d: [0, 0, 0] }, _o = [0, 0, 0];
  function strzalMyszy() {
    promienEkranu(kam, mysz.x, mysz.y, _r); scenaNaFizyke(u, _r.o[0], _r.o[1], _r.o[2], _o);
    const p = fiz.gracz.model.bodies[0].pos, dl = (p.x - _o[0]) * _r.d[0] + (p.y - _o[1]) * _r.d[1] + (p.z - _o[2]) * _r.d[2] - 1500;
    if (dl > 0) for (let q = 0; q < 3; q++) _o[q] += _r.d[q] * dl;
    wystrzel(S.bron, _o, _r.d);
  }
  kanwa.addEventListener('contextmenu', (e) => e.preventDefault());
  kanwa.addEventListener('pointerdown', (e) => { kanwa.setPointerCapture(e.pointerId); altSam = false; mysz.x = e.clientX; mysz.y = e.clientY; if (e.button === 0) { mysz.lewy = true; mysz.t = 0; } if (e.button === 2) mysz.prawy = true; if (e.button === 1) { mysz.srodek = true; e.preventDefault(); } });
  kanwa.addEventListener('pointermove', (e) => { const dx = e.clientX - mysz.x, dy = e.clientY - mysz.y; mysz.x = e.clientX; mysz.y = e.clientY; if (kam.tryb !== 'wolna') return; if (mysz.srodek || (mysz.prawy && e.shiftKey)) przesun(kam, dx, dy); else if (mysz.prawy) obroc(kam, dx, dy); });
  kanwa.addEventListener('pointerup', (e) => { if (e.button === 0) mysz.lewy = false; if (e.button === 2) mysz.prawy = false; if (e.button === 1) mysz.srodek = false; });
  kanwa.addEventListener('wheel', (e) => { e.preventDefault(); kolko(kam, e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY); }, { passive: false });
  window.addEventListener('resize', () => { W = innerWidth; H = innerHeight; Core3D.resize(W, H); ustawOkno(kam, W, H); });
  const KADENCJA = { lekka: 0.07, ciezka: 0.16, rakieta: 0.6 };

  // ------------------------------------------------------------------------------------------ klatka
  const _v = [0, 0], _gr = [0, 0], _sw = [0, 0, 0];
  function klatka(teraz) {
    const t1 = performance.now(), dtK = S.ost ? Math.min(0.1, Math.max(0, (teraz - S.ost) / 1000)) : 0;
    S.ost = teraz;
    const dt = dtKlatki = dtK * Number(S.tempo);
    czas += dt;
    krokPokazu(dt);
    if (mysz.lewy) { mysz.t -= dt; if (mysz.t <= 0) { strzalMyszy(); mysz.t = KADENCJA[S.bron]; } }
    const alpha = dt > 0 ? fizyka(dt) : (S.alfa ?? 1), ok = fiz.gracz;
    S.alfa = alpha;
    okr3d.klatka(alpha, fiz.czas - (1 - alpha) * DT);
    for (const p of pociski) if (p.t >= 0) { const s = BRONIE_DEMA[p.bron].v * (p.t + alpha * DT); p.m.position.set(p.o[0] + p.d[0] * s, p.o[1] + p.d[1] * s, p.o[2] + p.d[2] * s); }
    const og = okr3d.obrazGracza(), b0 = ok.model.bodies[0];
    if (og) { rama.pos = og.rama.pos; rama.R = og.rama.R; }
    { const p = rama.pos, R = rama.R; poleG.matrix.set(R[0], R[1], R[2], p[0], R[3], R[4], R[5], p[1], R[6], R[7], R[8], p[2], 0, 0, 0, 1); poleG.matrixWorldNeedsUpdate = true; }
    _v[0] = b0.vel.x; _v[1] = b0.vel.y;
    const cam = krokKamery(kam, { dt: dtK, u, poza: rama.pos, v: _v, kule });
    okr3d.ustawLod(cam); ustawKamereGlobalna(stan, cam, teraz);
    fizykaNaGre(u, rama.pos[0], rama.pos[1], _gr);
    const sh = stan.ship, yaw = og ? yawZMacierzy(og.rama.R) : 0;
    sh.pos.x = sh.x = _gr[0]; sh.pos.y = sh.y = _gr[1]; sh.vel.x = sh.vx = _v[0]; sh.vel.y = sh.vy = -_v[1]; sh.angle = -yaw;
    stan.playerPose.x = _gr[0]; stan.playerPose.y = _gr[1]; stan.playerPose.angle = -yaw;
    przesuniecieSwiatla(uklad.SUN.x - cam.x, -(uklad.SUN.y - cam.y), _sw);
    okr3d.kierunekSlonca.set(_sw[0], _sw[1], _sw[2]).normalize();
    Core3D.syncCamera(cam); SimClock.beginRender(1, DT, dt <= 0);
    window.updatePlanets3D(dt, cam);
    heksy.klatka(dt, cam);
    klatkaWariantu(dt);
    Core3D.render();
    S.msKlatka += (performance.now() - t1 - S.msKlatka) * 0.05; S.klatki++; S.fpsK++;
    if (teraz - S.fpsT >= 500) { S.fps = S.fpsK * 1000 / Math.max(1, teraz - S.fpsT); S.fpsK = 0; S.fpsT = teraz; $('status').textContent = `tarcza ${Math.round(ok.tarcza.udzial() * 100)}%${ok.tarcza.nDziur ? ' · dziura w polu' : ''} · ${Math.round(S.fps)} kl/s`; }
    for (let i = S.czekajacy.length - 1; i >= 0; i--) { const c = S.czekajacy[i]; if (--c.n > 0) continue; S.czekajacy.splice(i, 1); c.ok(true); }
  }
  let bledyK = 0;
  function petla(t) { try { klatka(t); bledyK = 0; } catch (e) { zglos(`Klatka: ${e?.stack || e}`); if (++bledyK > 20) return; } requestAnimationFrame(petla); }
  const czekajKlatek = (n = 1) => new Promise((ok) => S.czekajacy.push({ n: Math.max(1, n | 0), ok }));

  // ------------------------------------------------------------------------------------------ start
  nowyOkret();
  kurtyna('kompilacja shaderów…');
  ustawTlo('ziemia'); klatka(performance.now());
  await Core3D.warmup.flush?.({ timeoutMs: 30000, pelnaKolejka: true });
  for (const p of pociski) p.m.visible = false;
  requestAnimationFrame(petla);
  await czekajKlatek(8); ustawTlo(S.tlo = 'kosmos'); await czekajKlatek(4);
  S.odsloniete = true;
  const chce = par.get('wariant'); ustawWariant(chce && (chce === 'heksy' || V.has(chce)) ? chce : S.wariant);
  $('loading').style.display = 'none';
  if (par.get('pokaz') !== '0') zdarzenie('pokaz');
  odswiezPanel();
  Object.assign(hak, {
    stats: () => ({ bledy: S.bledy.slice(), pipelineSync: S.pipelineSync, pipelineSyncNazwy: S.pipelineSyncNazwy.slice(), ladowanieMs: Math.round(performance.now() - t0), wariant: S.wariant, warianty: [...V.keys()],
      klatka: { fps: Math.round(S.fps), cpuMs: +S.msKlatka.toFixed(2), wariantMs: +S.msWariant.toFixed(3), gpuMs: +(Number(Core3D.gpuFrameMs) || 0).toFixed(3), gpuComputeMs: +(Number(Core3D.gpuComputeMs) || 0).toFixed(3), probki: Core3D.gpuFrameSamples | 0 },
      tarcza: +fiz.gracz.tarcza.udzial().toFixed(3), stan: fiz.gracz.tarcza.stan, dziury: fiz.gracz.tarcza.nDziur, stat: V.get(S.wariant)?.stat?.() ?? null }),
    runFrames: async (n = 1) => { await czekajKlatek(n); return S.klatki; },
    /** o: { wariant, zdarzenie, bron, kamera, zoom, tempo, tlo, tryb, slabe, rozruch, nowy, kat: [az, kat] (wolna kamera) } */
    ustaw(o = {}) {
      if (o.nowy) nowyOkret();
      if (o.tlo) ustawTlo(o.tlo);
      if (o.wariant) ustawWariant(o.wariant);
      if (o.bron) S.bron = o.bron;
      if (o.kamera) { ustawKamere(o.kamera); kam.zoom = kam.zoomCel; }
      if (Number.isFinite(o.zoom)) kam.zoom = kam.zoomCel = o.zoom;
      if (o.kat) { if (kam.tryb !== 'wolna') przelaczTryb(kam, 'wolna'); kam.az = o.kat[0]; kam.kat = o.kat[1]; }
      if (o.tempo !== undefined) S.tempo = String(o.tempo);
      if (o.tryb !== undefined && !!o.tryb !== S.tryb) przelaczStan('tryb');
      if (o.slabe !== undefined && !!o.slabe !== S.slabe) przelaczStan('slabe');
      if (o.rozruch) przelaczStan('rozruch');
      if (o.zdarzenie) { if (o.zdarzenie === 'stop') { S.pokaz = false; kolejka.length = 0; } else zdarzenie(o.zdarzenie); }
      odswiezPanel();
      return true;
    },
    wnetrze: { Core3D, fiz, okr3d, heksy, kam, u, V, K, ctx }
  });
  hak.ready = true;
}
main().catch((e) => { kurtyna('Błąd startu — szczegóły na dole strony.'); hak.error = String(e?.stack || e); zglos(`Start: ${hak.error}`); });
