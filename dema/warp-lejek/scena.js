// ============================================================
// DEMO „WARP — LEJEK ZE ŚLADEM” (etap 1, decyzja użytkownika 2026-12-14; opis: docs/WARP-KILWATER-wdrozenie.md § 11).
//
// Kilwater skoku gracza jako BRYŁA — przezroczysty lejek refrakcji wokół toru lotu — ze śladem po prawdziwym, wygiętym
// torze (src/3d/warp/kilwater/lejek*.js). Wygląd = przyjęty wzór Gemini (tafla etapu A), nowa jest tylko geometria.
// Świat i kamera NOWEJ GRY: Core3D.jedenSwiat, kamera perspektywy `src/gra/kamera.js` (zablokowana / wolna pod Altem),
// planety w prawdziwych miejscach i wielkości (`src/gra/swiat.js`, `mapaUkladu.js` — ziarno startu gry), Atlas nowej gry
// (obraz okrętu na szkielecie — okret.js). Obraz skoku: warp „Nurt” gry z kilwaterem etapu A (fazy, ładowanie, kop, drobiny,
// osiadanie) — lejek przejmuje klin lotu i hamowania (przycisk „Lejek”), „Tafla (dziś)” — obraz jak w grze.
// Przyciski: obraz, scena (skok prosty / z omijaniem planety / przelot obok planety), kamera (zablokowana / od tyłu /
// z boku / swobodna — Alt), koniec śladu, pętla, pauza. Stery: W / S ciąg, A / D obrót, CapsLock / 9 — skok w dziób,
// kółko — zoom, w swobodnej PPM obrót, ŚPM przesuw.
// Hak narzędzi: window.__demo (stats, ustaw, scena, kamera, runFrames) — scripts/webgpu/warp-lejek-demo.mjs.
// ============================================================
import * as THREE from 'three/webgpu';
import { Core3D } from '../../src/3d/core3d.js';
import { WarpNurt } from '../../src/3d/warp/warpNurt.js';
import { LejekKilwatera, LEJEK_TRYB, LEJEK_KONIEC } from '../../src/3d/warp/kilwater/lejek.js';
import { zbudujUklad, miejsceStartu, ZIARNO_STARTU } from '../../src/gra/mapaUkladu.js';
import { utworzUklad, fizykaNaGre, graNaFizyke } from '../../src/gra/uklad.js';
import { utworzKamere, ustawOkno, krokKamery, przelaczTryb, kolko, obroc, przesun, odlegloscWolnej, KAMERA_GRY } from '../../src/gra/kamera.js';
import { utworzStanRenderu, podepnijGlobale, ustawKamereGlobalna, startSwiata, klatkaSwiata } from '../../src/gra/swiat.js';
import { kuleSwiata } from '../../src/gra/cialaNiebieskie.js';
import { kuleFizyki } from '../../src/gra/naped/kule.js';
import { planujTrase } from '../../src/okrety-szkielet/naped/trasa.js';
import { stepCameraRigWarp, noteCameraRigWarp, cameraRigTune } from '../../src/game/cameraRig.js';
import { View3D } from '../../src/game/view3D.js';
import { AtlasDema } from './okret.js';
import { SkokAtlasa, torOdcinek, torZTrasy, cialaZwolnienia } from './skok.js';

const DEG = Math.PI / 180;
const $ = (id) => document.getElementById(id);
const hak = window.__demo = { ready: false, error: null };
const S = {
  bledy: [], pipelineSync: 0, pipelineSyncNazwy: [], odsloniete: false, klatki: 0, fps: 0, fpsK: 0, fpsT: 0, ost: 0,
  obraz: LEJEK_TRYB.bryla, scena: 'luk', kamera: 'zablokowana', petla: true, pauza: false, tempo: 1, wysokosc: 0,
  koniecSkoku: -1, recznie: false, czekajacy: []
};
function zglos(t) {
  t = String(t);
  if (S.bledy.length < 60) S.bledy.push(t);
  if (!hak.ready && !hak.error) hak.error = t;
  const el = $('errors');
  if (el) { el.style.display = 'block'; if (el.textContent.length < 6000) el.textContent += `${t}\n`; }
}
window.addEventListener('error', (e) => zglos(`JS: ${e.message} @ ${e.filename}:${e.lineno}`));
window.addEventListener('unhandledrejection', (e) => zglos(`Promise: ${e.reason?.stack || e.reason}`));
{
  const ce = console.error.bind(console);
  console.error = (...a) => { if (S.bledy.length < 60) S.bledy.push(a.map((x) => (x && x.stack) || String(x)).join(' ').slice(0, 600)); ce(...a); };
}
const kurtyna = (t) => { const el = $('loading'); if (el) el.textContent = t; };

/** Pipeline'y renderu tworzone SYNCHRONICZNIE po odsłonięciu (ma być 0 — zasada żelazna 5; wzór src/gra/start.js). */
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

/**
 * Sceny: tory w układzie gry na prawdziwych planetach (ziarno startu gry). Omijanie kuli — łamana z planera kroku 2
 * (`planujTrase` na kulach `kuleFizyki` — te same promienie omijania co gra), narożnik zaokrąglony (`torZTrasy`).
 */
function zbudujSceny(uklad, u) {
  const kule = kuleSwiata(uklad);
  const kula = (id) => kule.find((k) => k.id === id);
  const kf = kuleFizyki(uklad, u);
  const start = miejsceStartu(uklad, 2400);
  const E = kula('earth'), M = kula('mars'), Ef = kf.find((k) => k.id === 'earth');
  const dirP = [-0.94, -0.34], dl = Math.hypot(dirP[0], dirP[1]);
  // przy Ziemi (ring „Halo”): 90 tys. j. na północny zachód → 90 tys. j. na południowy wschód (kąty gry 230° / 60°) —
  // planer objeżdża Ziemię od strony kamery (punkt objazdu 54 tys. j. od środka), zakręt ~54°; Luna (węzeł mapy 96 tys. j.
  // pod kątem 0,42 rad — planer gry księżyców nie omija) zostaje ≥ 45 tys. j. od toru
  const g = [0, 0];
  const naGre = (kat, r) => ({ x: E.x + Math.cos(kat * Math.PI / 180) * r, y: E.y + Math.sin(kat * Math.PI / 180) * r });
  const S = naGre(230, 90000), K = naGre(60, 90000);
  graNaFizyke(u, S.x, S.y, g); const a = { x: g[0], y: g[1], z: 0 };
  graNaFizyke(u, K.x, K.y, g); const b = { x: g[0], y: g[1], z: 0 };
  const trasa = planujTrase(a, b, kf);
  const punkty = [a, ...trasa].map((q) => { fizykaNaGre(u, q.x, q.y, g); return { x: g[0], y: g[1] }; });
  const kuleGry = kf.map((k) => { fizykaNaGre(u, k.x, k.y, g); return { x: g[0], y: g[1], r: k.rOmin }; });
  return {
    prosty: { nazwa: 'Skok prosty', tor: torOdcinek(start.x, start.y, start.x + dirP[0] / dl * 450000, start.y + dirP[1] / dl * 450000) },
    luk: { nazwa: 'Skok z omijaniem planety', tor: torZTrasy(punkty, 60000, kuleGry), cialo: 'earth', rOmin: Ef.rOmin, kulaE: { x: E.x, y: E.y } },
    // przelot 48 tys. j. na południe od środka Marsa (zwolnienie przy ciele z gry)
    przelot: { nazwa: 'Przelot obok planety', tor: torOdcinek(M.x - 320000, M.y + 48000, M.x + 320000, M.y + 48000), cialo: 'mars' }
  };
}

/** Pozy kamery demo (wolna kamera prowadzona kursem statku): od tyłu — wzdłuż kursu, z boku — od prawej burty. */
const POZY = Object.freeze({ tyl: { kat: 80 }, bok: { kat: 84 } });
const POZA_PRZEJSCIE = 1.2;   // [s] obrót kamery między pozami (smoothstep)
const katNaj = (a) => ((a + 180) % 360 + 360) % 360 - 180;
const gladko = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
/** Azymut kamery `kamera.js` (° wokół Z, 0 = patrzy na północ) dla kierunku patrzenia (lx, ly) sceny. */
const azPatrz = (lx, ly) => Math.atan2(-lx, ly) / DEG;

async function main() {
  const t0 = performance.now();
  const kanwa = $('gl');
  let W = innerWidth, H = innerHeight;
  const uklad = zbudujUklad(ZIARNO_STARTU);
  const start = miejsceStartu(uklad, 2400);
  const u = utworzUklad(start.x, -start.y);
  const stan = utworzStanRenderu(uklad);
  const kam = utworzKamere(W, H);
  // kadr demo: ~9000 j. na wysokość przy celu (gra: 4800) — klin lotu mieści się w kadrze także po oddaleniu skoku
  kam.zoom = kam.zoomCel = H / 9000;
  stan.camera = krokKamery(kam, { dt: 0, u, poza: [0, 0, 0], v: [0, 0] });
  podepnijGlobale(stan);
  kanwa.width = W; kanwa.height = H;
  Core3D.init(kanwa);
  Core3D.jedenSwiat = true;
  Core3D.resize(W, H);
  window.Core3D = Core3D;
  kurtyna('WebGPU…');
  if (!(await Core3D.ready)) {
    $('nogpu').style.display = 'flex';
    $('nogpu-detail').textContent = Core3D.gpuError || 'brak adaptera';
    hak.error = 'webgpu';
    return;
  }
  Core3D.planeShadowCatcher = false;
  licznikPipelineow(Core3D.renderer);
  Core3D.renderer.backend.device?.addEventListener?.('uncapturederror', (e) => zglos(`WebGPU: ${e.error?.message || e.error}`));
  const sw = await startSwiata(uklad, stan, { postep: kurtyna });
  const atlas = await AtlasDema.utworz(kurtyna);
  stan.ship.h = atlas.dlugosc; stan.ship.w = atlas.szerokosc;
  kurtyna('warp „Nurt” i lejek…');
  WarpNurt.init();
  const lejek = new LejekKilwatera().attach(Core3D.scene, WarpNurt.kilwater);
  lejek.tryb = S.obraz;
  const kule = kuleSwiata(uklad);
  const sceny = zbudujSceny(uklad, u);
  const skok = new SkokAtlasa({ L: atlas.dlugosc, cialaSpowolnienia: cialaZwolnienia(kule) });
  // encja gracza dla „Nurtu” (układ GRY: y w dół; w = długość, h = szerokość — konwencja entityWarpHullLength)
  const statek = { x: 0, y: 0, vx: 0, vy: 0, angle: 0, w: atlas.dlugosc, h: atlas.szerokosc, dead: false, pos: { x: 0, y: 0 }, vel: { x: 0, y: 0 } };
  const hiper = { state: 'idle', charge: 0, chargeTime: 4, dir: 0, speed: 0, vmax: 0 };
  const ramka = { dt: 0, cam: null, camShake: null, camFollow: true, ship: statek, warp: skok.warp, hyper: hiper, trafficTime: 0,
    lensAllowed: true, anchorSX: NaN, anchorSY: NaN,
    // jak gra w kamerze perspektywy (krok 2, `obrazSkoku.js`): z „Nurtu” tylko kilwater i opływ hipercruise'u — bez gałęzi
    // liczonych z góry (smugi „jak w Gwiezdnych Wojnach”, soczewka świata, smugi gwiazd, boki kadru)
    tylkoKilwater: true };
  const wi = { dt: 0, state: 'idle', charge: 0, dirX: 1, dirY: 0, exitAge: -1, exitSlow: 0.7, exitHalt: 1.35, zoomRef: 0, zoomRefFar: 0,
    zoomBase: 0, arriving: false, arrivalDist: -1, viewW: W, viewH: H, hyper: false };
  let czasRuchu = 0, ostStan = 'idle';

  // ------------------------------------------------------------------------------------------ sceny, kamera, panel
  function uruchomScene(id) {
    if (!sceny[id]) return;
    S.scena = id; S.recznie = false; S.koniecSkoku = -1;
    lejek.wyczysc();
    skok.skok(sceny[id].tor);
    odswiezPanel();
  }
  const poza = { id: 'zablokowana', t: 1e9, az0: 0, kat0: 40, przes0: [0, 0, 0] };
  function ustawKamere(id) {
    S.kamera = id;
    if (id === 'zablokowana') przelaczTryb(kam, 'zablokowana');
    else {
      if (kam.tryb !== 'wolna') przelaczTryb(kam, 'wolna');
      poza.id = id; poza.t = 0; poza.az0 = kam.az; poza.kat0 = kam.kat;
      for (let q = 0; q < 3; q++) poza.przes0[q] = kam.przes[q];
    }
    if (id === 'zablokowana' || id === 'swobodna') poza.id = id;
    odswiezPanel();
  }
  /** Pozy „od tyłu” i „z boku”: cele wolnej kamery z kursu statku (scena), przejście smoothstep z pozy w chwili wyboru. */
  function prowadzKamere(dtK, hx, hy) {
    if (kam.tryb !== 'wolna' || (poza.id !== 'tyl' && poza.id !== 'bok')) return;
    poza.t += dtK;
    const g = gladko(poza.t / POZA_PRZEJSCIE);
    const az = poza.id === 'tyl' ? azPatrz(hx, hy) : azPatrz(-hy, hx);
    const kat = POZY[poza.id].kat;
    kam.azCel = poza.az0 + katNaj(az - poza.az0) * g;
    kam.katCel = poza.kat0 + (kat - poza.kat0) * g;
    for (let q = 0; q < 3; q++) kam.przesCel[q] = poza.przes0[q] * (1 - g);
    if (g >= 1) poza.az0 = kam.azCel;   // dalej za kursem (wolna kamera wygładza sama)
  }

  const panel = $('panel');
  function przyciski(rodzaj, lista, akcja) {
    const box = panel.querySelector(`[data-grupa="${rodzaj}"]`);
    box.innerHTML = '';
    for (const [id, napis] of lista) {
      const b = document.createElement('button');
      b.textContent = napis; b.dataset.id = id;
      b.addEventListener('click', () => { akcja(id); b.blur(); });
      box.appendChild(b);
    }
  }
  przyciski('obraz', [[LEJEK_TRYB.tafla, 'Tafla (dziś)'], [LEJEK_TRYB.lejek, 'Lejek'], [LEJEK_TRYB.bryla, 'Bryła 3D (Gemini)']], (id) => { S.obraz = id; lejek.tryb = id; odswiezPanel(); });
  przyciski('ogon', [['waski', 'Wąski'], ['sredni', 'Średni'], ['szeroki', 'Szeroki (prototyp)']], (id) => { lejek.ogonBryly = id; odswiezPanel(); });
  przyciski('scena', Object.entries(sceny).map(([id, s]) => [id, s.nazwa]), uruchomScene);
  przyciski('kamera', [['zablokowana', 'Zablokowana'], ['tyl', 'Od tyłu'], ['bok', 'Z boku'], ['swobodna', 'Swobodna (Alt)']], ustawKamere);
  przyciski('koniec', [[LEJEK_KONIEC.wzor, 'Jak tafla (przy żyłkach)'], [LEJEK_KONIEC.swiat, 'W miejscu kopu (świat)']], (id) => { lejek.koniec = id; odswiezPanel(); });
  $('b-skok').addEventListener('click', (e) => { uruchomScene(S.scena); e.target.blur(); });
  $('b-petla').addEventListener('click', (e) => { S.petla = !S.petla; odswiezPanel(); e.target.blur(); });
  $('b-pauza').addEventListener('click', (e) => { S.pauza = !S.pauza; odswiezPanel(); e.target.blur(); });
  function odswiezPanel() {
    const zaznacz = (rodzaj, id) => panel.querySelectorAll(`[data-grupa="${rodzaj}"] button`).forEach((b) => b.classList.toggle('on', b.dataset.id === id));
    zaznacz('obraz', S.obraz); zaznacz('scena', S.scena); zaznacz('kamera', S.kamera); zaznacz('koniec', lejek.koniec);
    zaznacz('ogon', lejek.ogonBryly);
    $('b-petla').textContent = `Pętla: ${S.petla ? 'wł.' : 'wył.'}`; $('b-petla').classList.toggle('on', S.petla);
    $('b-pauza').textContent = S.pauza ? 'Wznów' : 'Pauza'; $('b-pauza').classList.toggle('on', S.pauza);
  }

  // ------------------------------------------------------------------------------------------ wejście
  const klawisze = new Set();
  let altSam = false;
  window.addEventListener('keydown', (e) => {
    if (e.code === 'AltLeft' || e.code === 'AltRight') { e.preventDefault(); if (!e.repeat) altSam = true; return; }
    altSam = false;
    if (['KeyW', 'KeyS', 'KeyA', 'KeyD', 'CapsLock', 'Digit9', 'KeyP'].includes(e.code)) e.preventDefault();
    klawisze.add(e.code);
    if (e.repeat) return;
    if (e.code === 'CapsLock' || e.code === 'Digit9') { S.recznie = true; lejek.wyczysc(); skok.skokWDziob(); }
    if (e.code === 'KeyP') { S.pauza = !S.pauza; odswiezPanel(); }
  });
  window.addEventListener('keyup', (e) => {
    klawisze.delete(e.code);
    if ((e.code === 'AltLeft' || e.code === 'AltRight') && altSam) {
      altSam = false;
      ustawKamere(kam.tryb === 'wolna' ? 'zablokowana' : 'swobodna');
    }
  });
  window.addEventListener('blur', () => { klawisze.clear(); altSam = false; });
  const mysz = { x: 0, y: 0, prawy: false, srodek: false };
  kanwa.addEventListener('contextmenu', (e) => e.preventDefault());
  kanwa.addEventListener('pointerdown', (e) => {
    kanwa.setPointerCapture(e.pointerId); altSam = false;
    mysz.x = e.clientX; mysz.y = e.clientY;
    if (e.button === 2) mysz.prawy = true;
    if (e.button === 1) { mysz.srodek = true; e.preventDefault(); }
  });
  kanwa.addEventListener('pointermove', (e) => {
    const dx = e.clientX - mysz.x, dy = e.clientY - mysz.y;
    mysz.x = e.clientX; mysz.y = e.clientY;
    if (!mysz.prawy && !mysz.srodek) return;
    if (kam.tryb !== 'wolna') return;
    if (poza.id !== 'swobodna') { poza.id = 'swobodna'; S.kamera = 'swobodna'; odswiezPanel(); }
    if (mysz.srodek || e.shiftKey) przesun(kam, dx, dy); else obroc(kam, dx, dy);
  });
  kanwa.addEventListener('pointerup', (e) => { if (e.button === 2) mysz.prawy = false; if (e.button === 1) mysz.srodek = false; });
  kanwa.addEventListener('wheel', (e) => { e.preventDefault(); kolko(kam, e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY); }, { passive: false });
  window.addEventListener('resize', () => { W = innerWidth; H = innerHeight; Core3D.resize(W, H); ustawOkno(kam, W, H); });

  // ------------------------------------------------------------------------------------------ klatka
  const _poza = [0, 0, 0], _v = [0, 0], _kier = new THREE.Vector3();
  const _cel3D = { x: 0, y: 0, z: 0 }, _gora3D = { x: 0, y: 0, z: 1 };
  const statekScena = { x: 0, y: 0, z: 0 }, kursScena = { x: 1, y: 0, z: 0 };
  function klatka(teraz) {
    const dtK = S.ost ? Math.min(0.1, Math.max(0, (teraz - S.ost) / 1000)) : 0;
    S.ost = teraz;
    const dtGry = S.pauza ? 0 : dtK * S.tempo;
    // stery ręczne (w postoju)
    const st = skok.stery;
    st.naprzod = klawisze.has('KeyW'); st.wstecz = klawisze.has('KeyS'); st.lewo = klawisze.has('KeyA'); st.prawo = klawisze.has('KeyD');
    if (skok.stan === 'postoj' && (st.naprzod || st.wstecz || st.lewo || st.prawo)) S.recznie = true;
    if (dtGry > 0) skok.krok(dtGry);
    // pętla: po zatrzymaniu (i hamulcu) — ta sama scena od nowa
    if (skok.stan === 'postoj' && !S.recznie && S.petla) {
      if (S.koniecSkoku < 0) S.koniecSkoku = 0;
      S.koniecSkoku += dtGry;
      if (S.koniecSkoku > 2.2) uruchomScene(S.scena);
    }
    // poza statku: gra → scena
    const X = skok.x, Y = -skok.y, Z = S.wysokosc, hx = skok.dx, hy = -skok.dy;
    _poza[0] = X - u.X; _poza[1] = Y - u.Y; _poza[2] = Z;
    _v[0] = hx * skok.v; _v[1] = hy * skok.v;
    prowadzKamere(dtK, hx, hy);
    const cam = krokKamery(kam, { dt: dtK, u, poza: _poza, v: _v, kule });
    // kadr skoku (rig gry — oddalenie na czas ładowania i skoku; kamera perspektywy: oko wzdłuż osi widoku — krok 2)
    const w = skok.warp, r = w.exitRamp;
    if (w.state === 'active' && ostStan !== 'active') noteCameraRigWarp(kam.rig, 'kick');
    if (ostStan === 'active' && w.state !== 'active') noteCameraRigWarp(kam.rig, 'exit');
    ostStan = w.state;
    wi.dt = dtGry; wi.viewW = W; wi.viewH = H; wi.zoomBase = kam.zoom;
    wi.state = w.state === 'charging' ? 'charging' : w.state === 'active' ? 'active' : 'idle';
    wi.charge = w.chargeTime > 0 ? w.charge / w.chargeTime : 0;
    wi.dirX = w.dir.x; wi.dirY = w.dir.y;
    wi.exitAge = r ? r.age : -1; wi.exitSlow = r ? r.tSlowEnd : 0.7; wi.exitHalt = r ? r.tHalt : 1.35;
    wi.arriving = w.exitSlide.active;
    stepCameraRigWarp(kam.rig, wi, cameraRigTune);
    const mnoz = Math.exp(kam.rig.warpZoomLog || 0);
    if (Math.abs(mnoz - 1) > 1e-4) {
      const f = kam.baza.przod, dl = (1 / mnoz - 1) * odlegloscWolnej(kam.zoom, H);
      cam.position.x -= f[0] * dl; cam.position.y -= f[1] * dl; cam.position.z -= f[2] * dl;
    }
    // widok 3D dla pasa asteroid (jeden świat — pas w perspektywie liczy okno z View3D; krok 2: obrazSkoku._widok3D)
    {
      const p = cam.position, f = kam.baza.przod, d = odlegloscWolnej(kam.zoom, H) / mnoz;
      _cel3D.x = p.x + f[0] * d; _cel3D.y = p.y + f[1] * d; _cel3D.z = p.z + f[2] * d;
      _gora3D.x = kam.baza.gora[0]; _gora3D.y = kam.baza.gora[1]; _gora3D.z = kam.baza.gora[2];
      View3D.setLookAt(p, _cel3D, _gora3D, cam.fov, W, H, cam.near, cam.far);
      View3D.active = true; View3D.mode = 'wolna';
    }
    // „Nurt” (kilwater etapu A: fazy, tafla, strugi, drobiny, kop) — encja gracza w układzie gry
    statek.x = statek.pos.x = skok.x; statek.y = statek.pos.y = skok.y; statek.angle = skok.kurs;
    statek.vx = statek.vel.x = skok.dx * skok.v; statek.vy = statek.vel.y = skok.dy * skok.v;
    czasRuchu += dtGry;
    ramka.dt = dtGry; ramka.cam = cam; ramka.camShake = cam; ramka.trafficTime = czasRuchu;
    ramka.anchorSX = -(kam.rig.nominalX || 0); ramka.anchorSY = -(kam.rig.nominalY || 0);
    WarpNurt.player?.setLensFrame?.(kam.zoom, kam.zoom * cameraRigTune.warpZoomOut, cameraRigTune.warpArrivalFill, w.exitSlide.active);
    WarpNurt.update(ramka);
    // lejek: ślad toru (środek kadłuba, kurs) i oko kamery — scena
    statekScena.x = X; statekScena.y = Y; statekScena.z = Z; kursScena.x = hx; kursScena.y = hy;
    lejek.klatka(statekScena, kursScena, cam.position);
    // Atlas (obraz nowej gry, przesuwany sztywno) i światło brył belek (jak start.js)
    { let dx = uklad.SUN.x - cam.x, dy = -(uklad.SUN.y - cam.y); const l = Math.sqrt(dx * dx + dy * dy) || 1; _kier.set(dx / l * 2600, dy / l * 2600, 3000).normalize(); }
    atlas.klatka(X, Y, Z, -skok.kurs, cam.przod, _kier);
    ustawKamereGlobalna(stan, cam, teraz);
    const sh = stan.ship;
    sh.pos.x = sh.x = skok.x; sh.pos.y = sh.y = skok.y; sh.vel.x = sh.vx = statek.vx; sh.vel.y = sh.vy = statek.vy; sh.angle = skok.kurs;
    stan.playerPose.x = skok.x; stan.playerPose.y = skok.y; stan.playerPose.angle = skok.kurs;
    Core3D.syncCamera(cam);
    klatkaSwiata(sw, cam, dtGry, dtK, teraz);
    Core3D.render();
    S.klatki++; S.fpsK++;
    if (teraz - S.fpsT >= 500) { S.fps = S.fpsK * 1000 / Math.max(1, teraz - S.fpsT); S.fpsK = 0; S.fpsT = teraz; status(); }
    const cz = S.czekajacy;
    for (let i = cz.length - 1; i >= 0; i--) { if (--cz[i].n > 0) continue; const ok = cz[i].ok; cz.splice(i, 1); ok(true); }
  }
  const NAZWY_STANU = { postoj: 'postój', ladowanie: 'ładowanie', lot: 'lot', wyjscie: 'wyjście', slizg: 'ślizg', hamulec: 'hamulec' };
  function status() {
    const el = $('status');
    if (!el) return;
    const ls = lejek.stats;
    el.textContent = `${NAZWY_STANU[skok.stan] || skok.stan} · ${Math.round(skok.v).toLocaleString('pl-PL')} j/s · ${Math.round(S.fps)} kl/s`
      + (S.obraz === 'lejek' && ls.widoczny ? ` · lejek ${Math.round(ls.dlugosc)} j. wzoru${ls.wLejku ? ' · kamera w lejku' : ''}` : '');
  }
  let bledyK = 0;
  function petla(t) {
    try { klatka(t); bledyK = 0; } catch (e) { zglos(`Klatka: ${e?.stack || e}`); if (++bledyK > 20) return; }
    requestAnimationFrame(petla);
  }
  const czekajKlatek = (n = 1) => new Promise((ok) => S.czekajacy.push({ n: Math.max(1, n | 0), ok }));

  // ------------------------------------------------------------------------------------------ start
  odswiezPanel();
  uruchomScene(S.scena);
  kurtyna('kompilacja shaderów…');
  klatka(performance.now());
  await Core3D.warmup.flush?.({ timeoutMs: 15000 });
  requestAnimationFrame(petla);
  await czekajKlatek(6);
  S.odsloniete = true;
  $('loading').style.display = 'none';
  uruchomScene(S.scena);

  Object.assign(hak, {
    stats() {
      const kg = WarpNurt.kilwater;
      return {
        bledy: S.bledy.slice(), pipelineSync: S.pipelineSync, pipelineSyncNazwy: S.pipelineSyncNazwy.slice(), ladowanieMs: Math.round(performance.now() - t0),
        klatka: { numer: S.klatki, fps: Math.round(S.fps), gpuMs: +(Number(Core3D.gpuFrameMs) || 0).toFixed(3) },
        obraz: S.obraz, scena: S.scena, kamera: { tryb: kam.tryb, poza: S.kamera, az: +kam.az.toFixed(2), kat: +kam.kat.toFixed(2), zoom: +kam.zoom.toFixed(4) },
        skok: { stan: skok.stan, t: +skok.t.toFixed(3), v: Math.round(skok.v), s: Math.round(skok.s), dlugosc: skok.tor ? Math.round(skok.tor.len) : 0, vc: Math.round(skok.vc), kopy: skok.kopy,
          rampaWiek: skok.rampa ? +skok.rampa.age.toFixed(3) : null, x: skok.x, y: skok.y, kurs: +skok.kurs.toFixed(4) },
        kilwater: kg ? { ...kg.stats, k: +kg.k.toFixed(2) } : null, lejek: { ...lejek.stats, koniec: lejek.koniec, tryb: lejek.tryb }, bryla: { ...lejek.statsBryla },
        kilwaterPass: { ...Core3D.kilwaterStats }
      };
    },
    runFrames: async (n = 1) => { await czekajKlatek(n); return S.klatki; },
    /** o: { obraz, scena, kamera, koniec, ogon (bryła: waski / sredni / szeroki), petla, pauza, tempo, zoom, wysokosc, statek (widoczny) } */
    ustaw(o = {}) {
      if (o.obraz) { S.obraz = o.obraz; lejek.tryb = o.obraz; }
      if (o.koniec) lejek.koniec = o.koniec;
      if (o.ogon) lejek.ogonBryly = o.ogon;
      if (o.petla !== undefined) S.petla = !!o.petla;
      if (o.pauza !== undefined) S.pauza = !!o.pauza;
      if (Number.isFinite(o.tempo)) S.tempo = o.tempo;
      if (Number.isFinite(o.zoom)) { kam.zoomCel = kam.zoom = o.zoom; }
      if (Number.isFinite(o.wysokosc)) S.wysokosc = o.wysokosc;
      if (Number.isFinite(o.skalaUkladu)) lejek.ustawSkaleUkladu(o.skalaUkladu);
      if (o.statek !== undefined) atlas.widoczny = !!o.statek;
      if (o.kamera) ustawKamere(o.kamera);
      if (o.scena) uruchomScene(o.scena);
      odswiezPanel();
      return true;
    },
    /** Kamera swobodna wprost: { az, kat, przes: [x, y, z] } (scena; przes — cel kamery względem statku). */
    kamera(o = {}) {
      if (kam.tryb !== 'wolna') przelaczTryb(kam, 'wolna');
      poza.id = 'swobodna'; S.kamera = 'swobodna';
      if (Number.isFinite(o.az)) kam.az = kam.azCel = o.az;
      if (Number.isFinite(o.kat)) kam.kat = kam.katCel = o.kat;
      if (Array.isArray(o.przes)) for (let q = 0; q < 3; q++) kam.przes[q] = kam.przesCel[q] = o.przes[q] || 0;
      odswiezPanel();
      return { az: kam.az, kat: kam.kat };
    },
    /** Kule świata (gra: x, y, R, atm) i statek (gra) — narzędzia. */
    kule: () => kule.map((k) => ({ ...k })),
    wnetrze: { Core3D, kam, skok, lejek, atlas, WarpNurt, sceny, u }
  });
  if (!hak.error) hak.ready = true;
}

main().catch((e) => { kurtyna('Błąd startu — szczegóły na dole strony.'); zglos(`Start: ${e?.stack || e}`); });
