// Ring — miasto: STRONA DEMA (etap 1, niewpięte w grę). Świat jak w nowej grze (`src/gra/swiat.js` bez pasa asteroid i bez
// okrętów): Core3D w trybie jednego świata 3D, układ Sol z ziarna startu gry, planety, ring „Halo” Ziemi (`HaloRingGame`),
// kamera nowej gry (`src/gra/kamera.js`: perspektywa, poza zablokowana 40°, Alt — wolna). Zamiast okrętu kamera prowadzi
// PUNKT LOTU (A / D wzdłuż ringu, W / S do ringu i od ringu) na płaszczyźnie gry.
// Na jednym wycinku habitatu (strona południowa ringu — tam habitat patrzy w kamerę gry) stoi zabudowa city buildera
// (`budynki.js`, układ `uklad.js`); „Dawna” chowa ją i oddaje łuk miastu ringu (hak ringu `setCityHide`).
// Hak narzędzi: window.__ringMiasto = { ready, error, stats(), ustaw(o), kadr(nazwa), runFrames(n) }.
import * as THREE from 'three/webgpu';
import { Core3D } from '../../src/3d/core3d.js';
import '../../src/3d/planet3d.assets.js';
import { HaloRingWorld } from '../../src/game/haloRingWorld.js';
import { HaloRingGame } from '../../src/3d/haloRing/haloRingGame.js';
import { haloPortSites } from '../../src/3d/haloRing/haloRingConfig.js';
import { SimClock } from '../../src/game/simClock.js';
import { zbudujUklad, ZIARNO_STARTU } from '../../src/gra/mapaUkladu.js';
import { utworzUklad } from '../../src/gra/uklad.js';
import { utworzKamere, ustawOkno, krokKamery, przelaczTryb, kolko, obroc, przesun, KAMERA_GRY } from '../../src/gra/kamera.js';
import { utworzStanRenderu, podepnijGlobale, ustawKamereGlobalna } from '../../src/gra/swiat.js';
import { WARIANT_INSTANCJI } from '../../src/3d/rozgrzewka.js';
import { ukladRingCityBuilder } from './uklad.js';
import { MiastoRingu } from './budynki.js';
import { ustawCzasTn } from '../budowa-miasta/materialTn.js';

const $ = (id) => document.getElementById(id);
const adres = new URLSearchParams(location.search);
const hak = window.__ringMiasto = { ready: false, error: null };
const S = { cpuMiasto: 0, cpuRender: 0, cpuKlatka: 0, bledy: [], pipelineSync: 0, pipelineSyncNazwy: [], odsloniete: false, klatki: 0, fps: 0, fpsK: 0, fpsT: 0, ost: 0, czekajacy: [], czasy: {} };
function zglos(t) {
  t = String(t);
  if (S.bledy.length < 60) S.bledy.push(t);
  if (!hak.ready && !hak.error) hak.error = t;
  const el = $('bledy');
  if (el) { el.style.display = 'block'; if (el.textContent.length < 6000) el.textContent += `${t}\n`; }
}
window.addEventListener('error', (e) => zglos(`JS: ${e.message} @ ${e.filename}:${e.lineno}`));
window.addEventListener('unhandledrejection', (e) => zglos(`Promise: ${e.reason?.stack || e.reason}`));
{
  const ce = console.error.bind(console);
  console.error = (...a) => { if (S.bledy.length < 60) S.bledy.push(a.map((x) => (x && x.stack) || String(x)).join(' ').slice(0, 600)); ce(...a); };
}
const kurtyna = (t) => { const el = $('kurtyna-tekst'); if (el) el.textContent = t; };
if (adres.get('zrzut') === '1') document.body.classList.add('zrzut');

function licznikPipelineow(renderer) {
  const pu = renderer?.backend?.pipelineUtils;
  if (!pu || typeof pu.createRenderPipeline !== 'function') return;
  const orig = pu.createRenderPipeline;
  pu.createRenderPipeline = function (ro, promises) {
    if (!promises && S.odsloniete) {
      S.pipelineSync++;
      if (S.pipelineSyncNazwy.length < 16) S.pipelineSyncNazwy.push(`${ro?.material?.name || ro?.material?.type} @ ${ro?.object?.name || ro?.object?.type}`);
    }
    return orig.call(this, ro, promises);
  };
}

// ---------------------------------------------------------------------------------------------- wybory (przyciski)
const MAG = 'ringMiasto.wybory';
const wybory = (() => {
  let z = {};
  try { z = JSON.parse(localStorage.getItem(MAG) || '{}'); } catch { z = {}; }
  const w = { zabudowa: z.zabudowa === 'dawna' ? 'dawna' : 'nowa', pora: z.pora === 'noc' ? 'noc' : 'dzien', skala: [1, 1.5, 2].includes(z.skala) ? z.skala : 1.5 };
  // narzędzie zrzutów: ?zabudowa=, ?pora=, ?skala= (nadpisanie)
  if (adres.get('zabudowa')) w.zabudowa = adres.get('zabudowa') === 'dawna' ? 'dawna' : 'nowa';
  if (adres.get('pora')) w.pora = adres.get('pora') === 'noc' ? 'noc' : 'dzien';
  if (adres.get('skala')) w.skala = [1, 1.5, 2].includes(+adres.get('skala')) ? +adres.get('skala') : 1.5;
  return w;
})();
const zapiszWybory = () => { try { localStorage.setItem(MAG, JSON.stringify(wybory)); } catch { /* bez magazynu */ } };

/**
 * Wycinek: łuk na POŁUDNIU ringu (tam habitat patrzy w kamerę gry 40°) — środek na kącie świata −90°.
 * Przeszkody na podłodze (płyty portu i tranzytu, place i parki megabudowli, kopuły, woda) zostają wolne: kwartał na
 * przeszkodzie nie dostaje zabudowy (`maska` układu), więc miasto obrasta je jak w dawnym ringu.
 */
function wybierzWycinek(ring, place) {
  const wrap = (a) => ((a % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
  const thW = -Math.PI / 2;
  const th = wrap(thW - place.rot);
  const L = ring.layout;
  return { theta: th, thetaSwiat: thW, typ: L.sectors[L.sectorIndexAt(th)].type };
}

/** Maska przeszkód wycinka (u — wzdłuż od środka, v — t podłogi, bok kwartału) i wysokość gruntu pod kwartałem. */
function przeszkodyWycinka(ring, wycinek) {
  const L = ring.layout;
  const R0 = L.radii.floorMid;
  const TAU = Math.PI * 2;
  const dS = (theta) => { let d = theta - wycinek.theta; d -= TAU * Math.round(d / TAU); return d * R0; };
  const tZ = (z) => (z - L.z.botIn) / (L.floor.tangent.z || 1);
  const prost = [];
  for (const s of haloPortSites(R0)) {
    const u = dS(s.theta);
    if (Math.abs(u) > wycinek.dl) continue;
    prost.push({ u, pu: s.halfS + 160, v0: tZ(s.zMin) - 300, v1: tZ(s.zMax) + 300, rodzaj: s.kind });
  }
  for (const lm of ring.landmarks) {
    const u = dS(lm.theta);
    if (Math.abs(u) > wycinek.dl) continue;
    prost.push({ u, pu: (lm.reachA || 600) + 60, v0: lm.t - (lm.reachQ || 600) - 60, v1: lm.t + (lm.reachQ || 600) + 60, rodzaj: 'megabudowla' });
  }
  for (const d of ring.domes) {
    const u = dS(d.theta);
    if (Math.abs(u) > wycinek.dl) continue;
    prost.push({ u, pu: (d.r || 600) + 80, v0: d.t - (d.r || 600) - 80, v1: d.t + (d.r || 600) + 80, rodzaj: 'kopuła' });
  }
  const sC = wycinek.theta * R0;
  const fp = {};
  // mapa CPU ringu = teren + dachy dawnego miasta (wysokości co 12 j.), woda < 0
  const h = (u, v) => { const p = L.floorPoint(sC + u, Math.max(0, Math.min(L.floor.length, v)), 0, fp); return ring.terrainHeightAt(p.x, p.y, p.z); };
  const maska = (u, v, bok) => {
    for (const r of prost) if (Math.abs(u - r.u) < r.pu + bok / 2 && v + bok / 2 > r.v0 && v - bok / 2 < r.v1) return true;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if (h(u + a * bok * 0.45, v + b * bok * 0.45) < -1) return true;
    return false;
  };
  // teren pod punktem (mapa CPU = rzeźba terenu ringu w niskiej rozdzielczości; woda → 0) — tylko kotwice CPU (kadr);
  // budynki i płyty stawia shader na mapie terenu ringu (`budynki.js`)
  const wysokosc = (u, v) => Math.max(0, h(u, v));
  return { maska, wysokosc, prost };
}

async function main() {
  const t0 = performance.now();
  const kanwa = $('gl');
  let W = innerWidth, H = innerHeight;
  // skala układu ×10 (decyzja użytkownika 2026-12-14; w grze przełącznik „Skala układu”) — inne ringi daleko, buduje się tylko Ziemia
  const uklad = zbudujUklad(ZIARNO_STARTU, { orbity: 10 });
  const ziemia = uklad.planets.find((p) => p.id === 'earth');
  const stan = utworzStanRenderu(uklad);
  const kam = utworzKamere(W, H, { farMax: KAMERA_GRY.farMax * uklad.skalaOrbit });
  const u = utworzUklad(ziemia.x, -ziemia.y);
  const poza = [0, 0, 0];
  stan.camera = krokKamery(kam, { dt: 0, u, poza, v: [0, 0] });
  podepnijGlobale(stan);
  kanwa.width = W; kanwa.height = H;
  Core3D.init(kanwa);
  Core3D.jedenSwiat = true;
  Core3D.resize(W, H);
  window.Core3D = Core3D;
  if (!(await Core3D.ready)) { kurtyna(`Demo wymaga WebGPU (${Core3D.gpuError || 'brak adaptera'}).`); hak.error = 'webgpu'; return; }
  Core3D.planeShadowCatcher = false;
  licznikPipelineow(Core3D.renderer);
  Core3D.renderer.backend.device?.addEventListener?.('uncapturederror', (e) => zglos(`WebGPU: ${e.error?.message || e.error}`));
  if (!Core3D.renderer.hasFeature?.('texture-compression-bc')) { /* tn-1 nie ma tekstur — bez znaczenia */ }

  // świat: planety (stałe światła sceny przed rozgrzewką), ring Ziemi
  kurtyna('planety…');
  window.WORLD_UNITS_PER_AU = uklad.auInWorldUnits;
  window.AU_IN_WORLD_UNITS = uklad.auInWorldUnits;
  window.initPlanets3D(uklad.planets, uklad.SUN);
  kurtyna('ring „Halo” Ziemi…');
  const haloWorld = new HaloRingWorld({ planets: uklad.planets });
  const haloRings = new HaloRingGame({ world: haloWorld, quality: 'high' });
  const ring = haloRings.showcaseRing('earth');
  let gotowy = false;
  Promise.resolve(ring.ready).then(() => { gotowy = true; }, () => { gotowy = true; });
  for (let i = 0; i < 1200 && !gotowy; i++) {
    haloRings.update(0, stan.camera, { sun: uklad.SUN, ship: null, gameDt: 0, quality: 'high', splitScreen: false });
    await new Promise((ok) => requestAnimationFrame(() => ok()));
  }
  if (!ring.isReady) throw new Error(`ring Ziemi nie zbudował się: ${ring.error || 'limit czasu'}`);
  S.czasy.ringMs = Math.round(performance.now() - t0);
  const wpis = haloRings.entries.find((e) => e.key === 'earth');
  const place = wpis.place;
  const L = ring.layout;
  const R0 = L.radii.floorMid;

  // wycinek i punkt lotu
  const DL = 9000;
  const wyc = wybierzWycinek(ring, place);
  const wycinek = { theta: wyc.theta, dl: DL, vMin: 0, vMax: L.floor.length, typSektora: wyc.typ };
  // świat sceny ↔ ring lokalny: X = place.x + r cos(θ + rot), Y = −place.y + r sin(θ + rot)
  const lot = { phi: wyc.thetaSwiat, r: L.radii.rim + 1400, z: 0 };
  const ustawPoze = () => {
    poza[0] = place.x + lot.r * Math.cos(lot.phi) - u.X;
    poza[1] = -place.y + lot.r * Math.sin(lot.phi) - u.Y;
    poza[2] = lot.z;
  };
  ustawPoze();

  // słońce: dzień — Słońce po stronie wycinka, noc — po drugiej stronie Ziemi (tylko w demie; odległość jak w układzie)
  const SUN0 = { x: uklad.SUN.x, y: uklad.SUN.y };
  const dSun = Math.hypot(SUN0.x - ziemia.x, SUN0.y - ziemia.y);
  const ustawPore = () => {
    // kąt świata gry (y w dół): wycinek na kącie sceny thetaSwiat → w grze −thetaSwiat; dzień z lekkim skosem
    const a = wybory.pora === 'noc' ? -wyc.thetaSwiat + Math.PI : -wyc.thetaSwiat + 0.35;
    uklad.SUN.x = ziemia.x + Math.cos(a) * dSun;
    uklad.SUN.y = ziemia.y + Math.sin(a) * dSun;
  };
  ustawPore();
  void SUN0;

  // modele i układ
  kurtyna('modele city buildera (Terra Nova)…');
  const spis = await (await fetch('/dema/budynki-miasta/tn2/spis.json')).json();
  const raporty = await Promise.all(spis.modele.map(async (n) => ({ nazwa: n, ...(await (await fetch(`/dema/budynki-miasta/tn2/${n}.json`)).json()) })));
  // modele jak w city builderze (zestawy „Terra Nova — nowe” i „— handel”), pierwsza odmiana każdego typu (`-z1`) — mniej plików
  const dostepne = new Set(raporty.map((r) => r.nazwa).filter((n) => /-z1$/.test(n)));
  const wysokosci = new Map(raporty.map((r) => [r.nazwa, r.wysokosc]));
  const ziarno = 20261214;
  const P = przeszkodyWycinka(ring, wycinek);
  const ukladMiasta = (sk) => ukladRingCityBuilder(wycinek, { ziarno, skala: sk, maska: P.maska, dostepne, wysokosci });
  let uk = ukladMiasta(wybory.skala);
  const potrzebne = [...new Set([1, 1.5, 2].flatMap((sk) => ukladMiasta(sk).budynki.map((b) => b.model)))];
  const miasto = new MiastoRingu({ ring, Core3D });
  await miasto.wczytaj(potrzebne, (i, n) => kurtyna(`modele city buildera (Terra Nova): ${i} / ${n}`));
  const wysokosc = P.wysokosc;
  miasto.zbuduj(uk, wycinek, wysokosc);
  ring.group.add(miasto.grupa);
  miasto.ustawWlaczone(wybory.zabudowa === 'nowa');
  S.czasy.modeleMs = Math.round(performance.now() - t0);

  // rozgrzewka partii (jeden graf, wiele geometrii) — przed pierwszą klatką z miastem
  kurtyna('kompilacja shaderów…');
  const rozgrzej = async () => {
    const siatki = miasto.siatki();
    for (const m of siatki) m.visible = true;
    await Core3D.warmup.now(siatki, { layer: 'all', variant: WARIANT_INSTANCJI });
    for (const m of siatki) m.visible = false;
  };
  await rozgrzej();

  // ---------------------------------------------------------------------------------------------- wejście
  const klawisze = new Set();
  const mysz = { x: 0, y: 0, prawy: false, srodek: false };
  const ustawKadr = (nazwa) => {
    // kadr = wysokość widoku przy celu [j.]; punkt lotu nad środkiem wycinka (z = 0), cel kamery tuż przy krawędzi ścian
    const K = { detal: 380, blisko: 1100, srednio: 4800, daleko: 16000, calosc: 60000 }[nazwa] || 4800;
    kam.zoomCel = kam.zoom = H / K;
    lot.phi = wyc.thetaSwiat;
    // z bliska cel kamery nad podłogą habitatu, nad najbliższym środka kwartałem wysokiej zabudowy w widocznej (dolnej) części
    // podłogi — w grze okręt lata poza płytą; tu tylko do obejrzenia zabudowy z bliska
    lot.z = 0;
    if (nazwa === 'detal' || nazwa === 'blisko') {
      let best = null, bs = Infinity;
      for (const k of uk.kwartaly) {
        if (k.poziom < 3 || k.typ === 'handlowa') continue;
        const sc = Math.abs(k.u) + Math.abs(k.v - 1500) * 1.5;
        if (sc < bs) { bs = sc; best = k; }
      }
      if (best) {
        lot.phi = wyc.thetaSwiat + best.u / R0;
        lot.z = L.z.botIn + best.v * L.floor.tangent.z;
      }
      lot.r = nazwa === 'detal' ? R0 + 40 : R0 + 300;
    } else lot.r = L.radii.rim + (nazwa === 'srednio' ? 1400 : 2600);
    if (kam.tryb !== 'zablokowana') { przelaczTryb(kam, 'zablokowana'); kam.powrotT = 1e9; }
    ustawPoze();
    S.kadr = nazwa;
  };
  window.addEventListener('keydown', (e) => {
    if (e.altKey || e.code === 'AltLeft' || e.code === 'AltRight') e.preventDefault();
    klawisze.add(e.code);
    if (e.repeat) return;
    if (e.code === 'AltLeft' || e.code === 'AltRight') przelaczTryb(kam);
    else if (e.code === 'Digit1') ustawZabudowe('nowa');
    else if (e.code === 'Digit2') ustawZabudowe('dawna');
    else if (e.code === 'Digit7') ustawKadr('detal');
    else if (e.code === 'Digit3') ustawKadr('blisko');
    else if (e.code === 'Digit4') ustawKadr('srednio');
    else if (e.code === 'Digit5') ustawKadr('daleko');
    else if (e.code === 'Digit6') ustawKadr('calosc');
    else if (e.code === 'KeyN') ustawPoreW(wybory.pora === 'noc' ? 'dzien' : 'noc');
    else if (e.code === 'KeyH') $('panel').style.display = $('panel').style.display === 'none' ? '' : 'none';
  });
  window.addEventListener('keyup', (e) => klawisze.delete(e.code));
  window.addEventListener('blur', () => klawisze.clear());
  kanwa.addEventListener('contextmenu', (e) => e.preventDefault());
  kanwa.addEventListener('pointerdown', (e) => {
    kanwa.setPointerCapture(e.pointerId);
    mysz.x = e.clientX; mysz.y = e.clientY;
    if (e.button === 2) mysz.prawy = true;
    if (e.button === 1) { mysz.srodek = true; e.preventDefault(); }
  });
  kanwa.addEventListener('pointermove', (e) => {
    const dx = e.clientX - mysz.x, dy = e.clientY - mysz.y;
    mysz.x = e.clientX; mysz.y = e.clientY;
    if (kam.tryb !== 'wolna') return;
    if (mysz.srodek || (mysz.prawy && e.shiftKey)) przesun(kam, dx, dy);
    else if (mysz.prawy) obroc(kam, dx, dy);
  });
  kanwa.addEventListener('pointerup', (e) => { if (e.button === 2) mysz.prawy = false; if (e.button === 1) mysz.srodek = false; });
  kanwa.addEventListener('wheel', (e) => { e.preventDefault(); kolko(kam, e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY); }, { passive: false });
  window.addEventListener('resize', () => { W = innerWidth; H = innerHeight; Core3D.resize(W, H); ustawOkno(kam, W, H); });

  // ---------------------------------------------------------------------------------------------- przyciski
  const grupy = {};
  const przyciski = (id, opcje, akt) => {
    const el = $(id);
    grupy[id] = { el, opcje };
    for (const [w, tekst] of opcje) {
      const b = document.createElement('button');
      b.textContent = tekst;
      b.dataset.w = String(w);
      b.addEventListener('click', () => akt(w));
      el.appendChild(b);
    }
  };
  const zaznacz = () => {
    const biez = { 'g-zabudowa': wybory.zabudowa, 'g-pora': wybory.pora, 'g-skala': String(wybory.skala), 'g-kadr': S.kadr };
    for (const [id, g] of Object.entries(grupy)) for (const b of g.el.children) b.classList.toggle('on', b.dataset.w === String(biez[id]));
  };
  function ustawZabudowe(w) { wybory.zabudowa = w; miasto.ustawWlaczone(w === 'nowa'); zapiszWybory(); zaznacz(); }
  function ustawPoreW(p) { wybory.pora = p; ustawPore(); zapiszWybory(); zaznacz(); }
  async function ustawSkale(s) {
    if (s === wybory.skala) return;
    wybory.skala = s; zapiszWybory(); zaznacz();
    uk = ukladMiasta(s);
    miasto.zbuduj(uk, wycinek, wysokosc);
    miasto.ustawWlaczone(wybory.zabudowa === 'nowa');
    await rozgrzej();
  }
  przyciski('g-zabudowa', [['nowa', 'Nowa (city builder)'], ['dawna', 'Dawna (ring z gry)']], ustawZabudowe);
  przyciski('g-kadr', [['detal', 'Detal'], ['blisko', 'Z bliska'], ['srednio', 'Jak w grze'], ['daleko', 'Z daleka'], ['calosc', 'Cały ring']], (k) => { ustawKadr(k); zaznacz(); });
  przyciski('g-pora', [['dzien', 'Dzień'], ['noc', 'Noc']], ustawPoreW);
  przyciski('g-skala', [[1, '1 j.'], [1.5, '1,5 j. (jak okna ringu)'], [2, '2 j.']], ustawSkale);
  ustawKadr(adres.get('kadr') || 'srednio');
  zaznacz();

  // ---------------------------------------------------------------------------------------------- klatka
  let hudT = -1e9;
  function klatka(teraz) {
    const teraz0 = performance.now();
    const dtK = S.ost ? Math.min(0.1, Math.max(0, (teraz - S.ost) / 1000)) : 0;
    S.ost = teraz;
    // lot punktu: prędkość z kadru (ekran na sekundę ~ pół szerokości kadru)
    const kadrJ = H / kam.zoom;
    const v = kadrJ * 0.45 * dtK;
    if (klawisze.has('KeyA') || klawisze.has('ArrowLeft')) lot.phi -= v / lot.r;
    if (klawisze.has('KeyD') || klawisze.has('ArrowRight')) lot.phi += v / lot.r;
    if (klawisze.has('KeyW') || klawisze.has('ArrowUp')) lot.r = Math.max(R0 + 40, lot.r - v);
    if (klawisze.has('KeyS') || klawisze.has('ArrowDown')) lot.r += v;
    ustawPoze();
    const cam = krokKamery(kam, { dt: dtK, u, poza, v: [0, 0] });
    ustawKamereGlobalna(stan, cam, teraz);
    stan.ship.pos.x = stan.ship.x = u.X + poza[0]; stan.ship.pos.y = stan.ship.y = -(u.Y + poza[1]);
    stan.playerPose.x = stan.ship.x; stan.playerPose.y = stan.ship.y;
    Core3D.syncCamera(cam);
    SimClock.beginRender(1, 1 / 60, false);
    window.updatePlanets3D(dtK, cam);
    haloWorld.frame({ nowMs: teraz, gameDt: dtK, frameDt: dtK, ship: stan.ship, sun: uklad.SUN });
    haloRings.update(dtK, cam, { sun: uklad.SUN, ship: stan.ship, gameDt: dtK, quality: 'high', splitScreen: false });
    ustawCzasTn(teraz / 1000);
    const vh = Core3D.composerTarget?.height || H;
    const tM = performance.now();
    miasto.klatka(Core3D.cameraPersp, vh);
    const tR = performance.now();
    Core3D.render();
    const tK = performance.now();
    S.cpuMiasto = S.cpuMiasto * 0.95 + (tR - tM) * 0.05;
    S.cpuRender = S.cpuRender * 0.95 + (tK - tR) * 0.05;
    S.cpuKlatka = S.cpuKlatka * 0.95 + (tK - teraz0) * 0.05;
    S.klatki++; S.fpsK++;
    if (teraz - S.fpsT >= 500) { S.fps = S.fpsK * 1000 / Math.max(1, teraz - S.fpsT); S.fpsK = 0; S.fpsT = teraz; }
    if (teraz - hudT > 250) {
      hudT = teraz;
      const st = miasto.stat;
      const ri = Core3D.lastFrameRenderInfo?.total;
      $('hud').textContent = `FPS ${S.fps.toFixed(0)}  GPU ${(Number(Core3D.gpuFrameMs) || 0).toFixed(2)} ms  CPU klatki ${S.cpuKlatka.toFixed(2)} ms (miasto ${S.cpuMiasto.toFixed(2)})  rysunki ${ri?.calls ?? '—'}\n`
        + `zabudowa: ${wybory.zabudowa === 'nowa' ? 'nowa (city builder)' : 'dawna (ring z gry)'}  ·  skala 1 m = ${wybory.skala} j.  ·  ${wybory.pora}\n`
        + `budynki: ${st.instancje} w wycinku, w kadrze ${st.widoczne} (blisko ${st.blisko}, daleko ${st.daleko}, bryły ${st.bryla})\n`
        + `partie ${st.rysunki}, trójkąty ${(st.trojkaty / 1e6).toFixed(2)} mln, zanik ${st.zanik}`;
    }
    const cz = S.czekajacy;
    for (let i = cz.length - 1; i >= 0; i--) { if (--cz[i].n > 0) continue; const ok = cz[i].ok; cz.splice(i, 1); ok(true); }
  }
  let bledyK = 0;
  function petla(t) {
    try { klatka(t); bledyK = 0; } catch (e) { zglos(`Klatka: ${e?.stack || e}`); if (++bledyK > 20) return; }
    requestAnimationFrame(petla);
  }
  const czekajKlatek = (n = 1) => new Promise((ok) => S.czekajacy.push({ n: Math.max(1, n | 0), ok }));
  klatka(performance.now());
  await Core3D.warmup.flush?.({ timeoutMs: 15000 });
  requestAnimationFrame(petla);
  await czekajKlatek(6);
  S.odsloniete = true;
  S.czasy.ladowanieMs = Math.round(performance.now() - t0);
  $('kurtyna').classList.add('gotowe');

  Object.assign(hak, {
    stats() {
      const ri = Core3D.lastFrameRenderInfo?.total;
      return {
        bledy: S.bledy.slice(), pipelineSync: S.pipelineSync, pipelineSyncNazwy: S.pipelineSyncNazwy.slice(), czasy: { ...S.czasy },
        klatka: { cpuMiastoMs: +S.cpuMiasto.toFixed(3), cpuRenderMs: +S.cpuRender.toFixed(3), cpuKlatkaMs: +S.cpuKlatka.toFixed(3), fps: Math.round(S.fps), gpuMs: +(Number(Core3D.gpuFrameMs) || 0).toFixed(3), rysunki: ri?.calls ?? null, trojkaty: ri?.triangles ?? null },
        miasto: { ...miasto.stat }, wybory: { ...wybory }, kadr: S.kadr, wycinek: { ...wycinek, thetaSwiat: wyc.thetaSwiat },
        uklad: uk.liczby, siatka: uk.siatka, przeszkody: P.prost, kamera: { zoom: kam.zoom, tryb: kam.tryb, odleglosc: kam.cam.odleglosc }
      };
    },
    async ustaw(o = {}) {
      if (o.zabudowa) ustawZabudowe(o.zabudowa);
      if (o.pora) ustawPoreW(o.pora);
      if (o.skala) await ustawSkale(o.skala);
      if (o.kadr) ustawKadr(o.kadr);
      if (Number.isFinite(o.zoom)) kam.zoomCel = kam.zoom = o.zoom;
      if (Number.isFinite(o.phi)) { lot.phi = wyc.thetaSwiat + o.phi; ustawPoze(); }
      if (Number.isFinite(o.r)) { lot.r = L.radii.rim + o.r; ustawPoze(); }
      if (o.kamera) {
        przelaczTryb(kam, o.kamera.tryb || 'wolna');
        for (const k of ['az', 'kat']) if (Number.isFinite(o.kamera[k])) { kam[`${k}Cel`] = o.kamera[k]; kam[k] = o.kamera[k]; }
      }
      zaznacz();
      return true;
    },
    kadr: (n) => { ustawKadr(n); zaznacz(); },
    runFrames: async (n = 1) => { await czekajKlatek(n); return S.klatki; },
    wnetrze: { Core3D, ring, miasto, haloRings, kam, lot, L, THREE }
  });
  if (!hak.error) hak.ready = true;
}

main().catch((e) => { kurtyna('Błąd startu — szczegóły u góry strony.'); zglos(`Start: ${e?.stack || e}`); });
