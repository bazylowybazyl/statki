// Próba „Mars na silniku Planety 21”. Scena planety (dema/planeta-seamless — bez zmian w jej plikach) dostaje
// siatkę z pomiarów MOLA zamiast pola z ziarna; pod M ta sama kamera patrzy na dzisiejszą mapę Marsa na
// materiałach gry (kula z pięcioma obrazami). Dane: `node scripts/planety/mars-siatka21.mjs`.
import * as THREE from 'three/webgpu';
import { max, pass, vec3, vec4 } from 'three/tsl';
import { Core3D } from '../../src/3d/core3d.js';
import { FrameLimiter } from '../../src/render/frameLimiter.js';
import { gfxFrameLimitFps, gfxFrameLimitFromQuery, loadGfxSettings } from '../../src/game/graphicsQuality.js';
import { compileAsyncNaCelu } from '../../src/3d/rozgrzewka.js';
import { acesGry, linearDoSrgb } from '../../src/3d/tsl/kolorGry.js';
import { createPlanetCloudMaterial, createPlanetSurfaceMaterial } from '../../src/3d/planet3d.assets.tsl.js';
import { earthBiteVector } from '../../src/3d/earthBite3D.js';
import { PLANET_MAPS } from '../../src/3d/planetMaps.js';
import { przygotujPole, probka, clamp, smooth } from '../../src/game/planeta21/pole.js';
import { scenaPlanety } from '../planeta-seamless/planeta.js';
import { wczytajDrzewaLiscie } from '../budynki-miasta/drzewaLiscie3D.js';
import { MIEJSCA, POZIOM_MORZA, R_MARSA, dopasujPole, lonSiatki, siatkaMarsa } from './dane.js';

const el = s => document.querySelector(s);
const canvas = el('canvas');
const debug = window.__mars = { ready: false };
const stopien = Math.PI / 180, R = R_MARSA;
const kat = x => Math.atan2(Math.sin(x), Math.cos(x));
const maksLat = Math.PI / 2 - 1e-6;
const komunikat = s => { el('#start p').textContent = s; };
const oddech = () => new Promise(r => requestAnimationFrame(() => setTimeout(r, 0)));
const KLUCZ_WARIANTU = 'hullfall.dema.marsProba.wariant';
const PORY = [['Rano', 0.75], ['Południe', 0], ['Popołudnie', -0.75], ['Świt', 1.38], ['Noc', Math.PI]];

async function start() {
  Core3D.submitBatching = false;
  Core3D.init(canvas);
  if (!await Core3D.ready) throw Error('Ta przeglądarka nie udostępnia WebGPU.');
  const renderer = Core3D.renderer;
  const parametry = new URLSearchParams(location.search);
  renderer.autoClear = true;
  // Jak w demie planety: materiały same kończą się ACES i sRGB.
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  renderer.backend.trackTimestamp = false;

  let wariant = 'dopasowane';
  try { wariant = localStorage.getItem(KLUCZ_WARIANTU) || wariant; } catch { /* bez magazynu zostaje domyślny */ }
  if (parametry.get('wariant')) wariant = parametry.get('wariant');      // tylko narzędzia zrzutów
  if (wariant !== 'surowe') wariant = 'dopasowane';
  el('#wariant').value = wariant;
  el('#wariant').onchange = e => {
    try { localStorage.setItem(KLUCZ_WARIANTU, e.target.value); } catch { /* wybór tylko do przeładowania */ }
    location.reload();
  };

  komunikat('Wczytywanie pomiarów wysokości Marsa (MOLA)…');
  const odp = await fetch('/.tmp/planety/mars-21/siatka-2048.bin');
  const bufor = odp.ok ? await odp.arrayBuffer() : null;
  if (!bufor || bufor.byteLength !== 3 * 2048 * 1024) {
    throw Error('Brak siatki Marsa. Uruchom w folderze gry: node scripts/planety/mars-siatka21.mjs');
  }
  komunikat('Liczenie klimatu i rzek z wysokości…');
  await oddech();
  const las = wczytajDrzewaLiscie().catch(blad => {
    console.warn('Nie udało się wczytać modeli buków.', blad.message);
    return null;
  });
  const t0 = performance.now();
  const d = siatkaMarsa(bufor, 2048, 1024, { bezSnieguZWysokosci: wariant === 'dopasowane' });
  const p = przygotujPole(d, R, 21);
  const dopasowanie = wariant === 'dopasowane' ? dopasujPole(p, d.extra) : null;
  const czasPola = performance.now() - t0;
  komunikat('Budowanie sceny planety…');
  await oddech();
  const buki = await las;
  const czasPogody = parametry.has('czas') && Number.isFinite(Number(parametry.get('czas'))) ? Number(parametry.get('czas')) : null;
  const kamera = new THREE.PerspectiveCamera(51, 1, 0.2, 9 * R);
  const { scena, ustaw, iloscKlebow, wypiekFrontow, promienie } = scenaPlanety(p, czasPogody, false, null, buki, kamera);
  iloscKlebow(true);
  await renderer.computeAsync(wypiekFrontow);

  const s = {}, swiatlo = new THREE.Vector3(), kier = new THREE.Vector3(), cel = new THREE.Vector3();
  const min = 2, maks = 4.8 * R;
  const orbita = () => {
    const tan = Math.tan(kamera.fov * stopien * 0.5) * kamera.aspect * 0.86;
    return Math.min(maks, R * Math.max(2.12, Math.sqrt(1 + 1 / (tan * tan)) - 1));
  };
  let lon = lonSiatki(MIEJSCA[0].lon), lat = MIEJSCA[0].lat * stopien, kurs = 0, pochylenie = 0, tilt = 0;
  let wys = 1, target = 1, chmury = parametry.get('chmury') === '0' ? 0 : 1, pora = 0, lonSlonca = lon;
  let czas = 0, ostatni = 0, panel = -1, tryb = 'silnik';
  const klawisze = new Set();
  const limit = gfxFrameLimitFromQuery(location.search) ?? loadGfxSettings(localStorage).frameLimit;
  const limiter = new FrameLimiter({ fps: gfxFrameLimitFps(limit) });

  function slonce() {
    const a = lonSlonca + PORY[pora][1], b = 0.3;
    swiatlo.set(-Math.cos(a) * Math.cos(b), Math.sin(b), Math.sin(a) * Math.cos(b));
    el('#pora').textContent = PORY[pora][0];
  }
  function rozmiar() {
    limiter.forceNext();
    renderer.setPixelRatio(Math.min(1.5, devicePixelRatio));
    renderer.setSize(innerWidth, innerHeight, false);
    kamera.aspect = innerWidth / Math.max(1, innerHeight);
    kamera.updateProjectionMatrix();
  }
  rozmiar();
  wys = target = orbita();
  addEventListener('resize', rozmiar);
  slonce();

  // Kamera stoi `wys` nad gruntem wygładzonym w skali własnej wysokości (jak demo planety, `ustawKamere`).
  let baza = null, czasBazy = 0;
  function ustawKamere() {
    probka(p, lon, lat, s, wys);
    const dno = s.h - 0.65 * wys, podstawa = Math.max(s.gladka, dno);
    const odRazu = baza === null || czas === czasBazy || Math.abs(podstawa - baza) > 4 * wys;
    baza = odRazu ? podstawa : Math.max(dno, podstawa + (baza - podstawa) * Math.exp((czasBazy - czas) / 0.22));
    czasBazy = czas;
    s.baza = baza;
    const auto = 87 - 20 * smooth(2, 8, Math.log(wys)) - 67 * smooth(6.7, 11.6, Math.log(wys));
    tilt = clamp(pochylenie + auto, -12, 104) * stopien;
    kamera.position.set(0, 0, wys);
    kamera.near = Math.min(wys * 0.085, 350000);
    kamera.updateProjectionMatrix();
    kamera.up.set(Math.sin(kurs) * Math.cos(tilt), Math.cos(kurs) * Math.cos(tilt), Math.sin(tilt));
    kier.set(Math.sin(kurs) * Math.sin(tilt), Math.cos(kurs) * Math.sin(tilt), -Math.cos(tilt));
    cel.copy(kier).multiplyScalar(wys);
    cel.z += wys;
    kamera.lookAt(cel);
    kamera.updateMatrixWorld();
    ustaw(lon, lat, wys, s, swiatlo, czas, chmury, 0, czas);
  }
  ustawKamere();
  const kontekstChmur = { renderer };
  Core3D.addFxStep(promienie.krok);
  promienie.krok.warm(kontekstChmur);
  Core3D.warmup.add({ name: 'Mars (próba) — powierzchnia, roślinność i atmosfera', objects: () => scena.children, phase: 'loading' });
  komunikat('Rozgrzewanie materiałów…');
  const ukryte = scena.children.filter(o => !o.visible);
  for (const o of ukryte) o.visible = true;
  try { await compileAsyncNaCelu(renderer, scena, kamera); }
  finally { for (const o of ukryte) o.visible = false; }

  // ── Dzisiejsza mapa Marsa: kula jednostkowa na materiałach gry, ta sama kamera przeliczona do jej układu ──
  const mapa = { stan: 'brak', scena: new THREE.Scene(), kamera: new THREE.PerspectiveCamera(51, 1, 0.001, 20), U: null, potok: null };
  const rama = new THREE.Matrix4(), osE = new THREE.Vector3(), osN = new THREE.Vector3(), osZ = new THREE.Vector3();
  async function wczytajMape() {
    if (mapa.stan !== 'brak') return;
    mapa.stan = 'wczytywanie';
    const m = PLANET_MAPS.mars, czytnik = new THREE.TextureLoader();
    const tekstura = async (sciezka, srgb) => {
      const t = await czytnik.loadAsync('/' + sciezka);
      t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      t.anisotropy = Core3D.getMaxAnisotropy();
      return t;
    };
    const [dzien, noc, polysk, normalne, oblok] = await Promise.all([
      tekstura(m.day, true), tekstura(m.night, true), tekstura(m.spec, false), tekstura(m.normal, false), tekstura(m.clouds, true)]);
    // Nastawy Marsa jak DirectPlanet (planet3d.assets.js) i PLANET_MAPS.mars.
    const U = mapa.U = {
      uPlanetBloom: { value: 0.4 }, dayTexture: { value: dzien }, nightTexture: { value: noc },
      specularTexture: { value: polysk }, normalTexture: { value: normalne },
      sunPosition: { value: new THREE.Vector3(1e4, 0, 0) }, hasNightTexture: { value: 1 },
      uBrightness: { value: 0.95 }, uSpecular: { value: m.specular }, uSunIntensity: { value: 1.04 },
      uHazeStrength: { value: m.haze.strength }, uHazeColor: { value: new THREE.Vector3(...m.haze.color) },
      uHazeBeta: { value: new THREE.Vector3(...m.haze.beta) },
      uRingShadowStrength: { value: 0 }, uRingShadowRadius: { value: 0 }, uRingShadowReach: { value: 1 },
      uRingShadowCenter: { value: new THREE.Vector2() }, uSunShadowRecv: { value: 0 }, uPitMode: { value: 0 },
      uBite: { value: earthBiteVector() }
    };
    mapa.scena.add(new THREE.Mesh(new THREE.SphereGeometry(1, 256, 128), createPlanetSurfaceMaterial(U)));
    mapa.oblok = new THREE.Mesh(new THREE.SphereGeometry(1.005, 256, 128), createPlanetCloudMaterial({
      cloudTexture: { value: oblok }, sunPosition: U.sunPosition, uOpacity: { value: m.cloudOpacity ?? 0.62 },
      uHazeStrength: U.uHazeStrength, uHazeColor: U.uHazeColor, uHazeBeta: U.uHazeBeta,
      uRingShadowStrength: U.uRingShadowStrength, uRingShadowRadius: U.uRingShadowRadius, uRingShadowReach: U.uRingShadowReach,
      uRingShadowCenter: U.uRingShadowCenter, uSunShadowRecv: U.uSunShadowRecv, uPitMode: { value: 0 }, uBite: { value: earthBiteVector() }
    }));
    mapa.scena.add(mapa.oblok);
    mapa.potok = new THREE.RenderPipeline(renderer);
    const kolor = pass(mapa.scena, mapa.kamera, { samples: 4 }).getTextureNode('output');
    mapa.potok.outputNode = vec4(linearDoSrgb(acesGry(max(kolor.rgb, vec3(0)))), 1);
    mapa.potok.outputColorTransform = false;
    mapa.stan = 'gotowa';
    limiter.forceNext();
  }
  function rysujMape() {
    // Kamera sceny planety stoi w układzie stycznym (E, N, Z) nad punktem (lon, lat); kula mapy leży w osiach generatora.
    osZ.set(s.x, s.y, s.z).multiplyScalar(1 / R);
    osE.set(Math.sin(lon), 0, Math.cos(lon));
    osN.crossVectors(osZ, osE);
    rama.makeBasis(osE, osN, osZ);
    const k = mapa.kamera;
    k.quaternion.setFromRotationMatrix(rama).multiply(kamera.quaternion);
    k.position.copy(osZ).multiplyScalar((R + s.baza + wys) / R);
    k.fov = kamera.fov; k.aspect = kamera.aspect;
    k.near = Math.max(2e-7, kamera.near / R); k.far = 12;
    k.updateProjectionMatrix();
    k.updateMatrixWorld();
    mapa.U.sunPosition.value.copy(swiatlo).multiplyScalar(1e4);
    mapa.oblok.visible = !!chmury;
    mapa.potok.render();
  }
  function ustawTryb(nowy) {
    tryb = nowy === 'mapa' ? 'mapa' : 'silnik';
    const b = el('#tryb');
    b.textContent = tryb === 'mapa' ? 'Obraz: dzisiejsza mapa' : 'Obraz: silnik 21';
    b.setAttribute('aria-pressed', String(tryb === 'mapa'));
    if (tryb === 'mapa') wczytajMape().catch(blad => { mapa.stan = 'blad'; console.error(blad); });
    panel = -100;
    limiter.forceNext();
  }
  el('#tryb').onclick = e => { ustawTryb(tryb === 'mapa' ? 'silnik' : 'mapa'); e.currentTarget.blur(); };

  // ── Sterowanie ──
  function lec(i) {
    const m = MIEJSCA[i];
    lon = lonSiatki(m.lon); lat = m.lat * stopien; kurs = m.kurs; pochylenie = 0; baza = null;
    wys = target = m.wys ?? orbita();
    lonSlonca = lon;
    slonce();
    panel = -100;
  }
  const nawigacja = el('nav');
  MIEJSCA.forEach((m, i) => {
    const b = document.createElement('button');
    b.textContent = m.nazwa;
    b.onclick = () => { lec(i); b.blur(); };
    nawigacja.append(b);
  });
  for (const b of document.querySelectorAll('[data-wys]')) {
    b.onclick = () => { target = Number(b.dataset.wys) || orbita(); pochylenie = 0; b.blur(); };
  }
  el('#chmury').onclick = e => {
    chmury = chmury ? 0 : 1;
    e.currentTarget.setAttribute('aria-pressed', String(!!chmury));
    e.currentTarget.blur();
  };
  el('#chmury').setAttribute('aria-pressed', String(!!chmury));
  el('#pora').onclick = e => { pora = (pora + 1) % PORY.length; slonce(); e.currentTarget.blur(); };

  // Metry gruntu na piksel w środku kadru; z orbity ruch po kącie, nie po odległości.
  const naPiksel = () => 2 * Math.min(wys, 1.6 * R) * Math.tan(kamera.fov * stopien * 0.5) / Math.max(1, innerHeight);
  function przesun(wPrawo, wPrzod) {
    const e = wPrawo * Math.cos(kurs) + wPrzod * Math.sin(kurs), n = -wPrawo * Math.sin(kurs) + wPrzod * Math.cos(kurs);
    lat = clamp(lat + n / R, -maksLat, maksLat);
    lon += e / (R * Math.max(0.02, Math.cos(lat)));
  }
  let chwyt = null;
  canvas.addEventListener('contextmenu', e => e.preventDefault());
  canvas.addEventListener('pointerdown', e => {
    chwyt = { x: e.clientX, y: e.clientY, obrot: e.button === 2 || e.shiftKey };
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', e => {
    if (!chwyt) return;
    const dx = e.clientX - chwyt.x, dy = e.clientY - chwyt.y;
    chwyt.x = e.clientX; chwyt.y = e.clientY;
    if (chwyt.obrot) {
      kurs = kat(kurs + dx * 0.005);
      pochylenie = clamp(pochylenie - dy * 0.2, -100, 100);
    } else {
      const k = naPiksel();
      przesun(-dx * k, dy * k);
    }
  });
  const pusc = () => { chwyt = null; };
  canvas.addEventListener('pointerup', pusc);
  canvas.addEventListener('pointercancel', pusc);
  canvas.addEventListener('wheel', e => {
    e.preventDefault();
    target = clamp(target * Math.exp(e.deltaY * 0.0012), min, maks);
  }, { passive: false });
  addEventListener('keydown', e => {
    if (e.target instanceof HTMLSelectElement) return;
    klawisze.add(e.code);
    if (e.repeat) return;
    if (e.code === 'KeyM') ustawTryb(tryb === 'mapa' ? 'silnik' : 'mapa');
    if (e.code === 'KeyC') el('#chmury').click();
    if (e.code === 'KeyL') el('#pora').click();
    if (e.code === 'KeyH') document.body.classList.toggle('bez-panelu');
  });
  addEventListener('keyup', e => klawisze.delete(e.code));
  addEventListener('blur', () => klawisze.clear());

  function krok(dt) {
    if (wys !== target) {
      const a = 1 - Math.exp(-dt * 7);
      wys = Math.exp(Math.log(wys) + (Math.log(target) - Math.log(wys)) * a);
      if (Math.abs(Math.log(target / wys)) < 0.002) wys = target;
    }
    const tempo = Math.min(wys, 1.6 * R) * 1.1 * dt;
    const bok = (klawisze.has('KeyD') ? 1 : 0) - (klawisze.has('KeyA') ? 1 : 0);
    const przod = (klawisze.has('KeyW') ? 1 : 0) - (klawisze.has('KeyS') ? 1 : 0);
    if (bok || przod) przesun(bok * tempo, przod * tempo);
    const obrot = (klawisze.has('KeyE') ? 1 : 0) - (klawisze.has('KeyQ') ? 1 : 0);
    if (obrot) kurs = kat(kurs + obrot * dt * 0.9);
  }

  const fmt = new Intl.NumberFormat('pl-PL', { maximumFractionDigits: 1 });
  function hud() {
    el('#wys').innerHTML = fmt.format(wys >= 1000 ? wys / 1000 : wys) + '<span> ' + (wys >= 1000 ? 'km' : 'm') + '</span>';
    const wschod = kat(lon - Math.PI);
    el('#geo').textContent = (Math.abs(lat) / stopien).toFixed(2) + '°' + (lat >= 0 ? 'N' : 'S') + '  ·  '
      + (Math.abs(wschod) / stopien).toFixed(2) + '°' + (wschod >= 0 ? 'E' : 'W');
    const rodzaj = s.teren <= 0 ? 'Ocean' : s.susza > 0.6 ? (s.piasek > 0.45 ? 'Pustynia piaszczysta' : 'Pustynia skalista')
      : s.susza > 0.29 ? 'Półpustynia' : 'Ląd';
    el('#teren').textContent = rodzaj + ' · ' + fmt.format(Math.round(s.h)) + ' m n.p.m. (MOLA '
      + fmt.format(Math.round(s.h + POZIOM_MORZA)) + ' m)';
    const uwaga = el('#uwaga');
    const tekst = tryb !== 'mapa' ? '' : mapa.stan === 'gotowa'
      ? (wys < 150000 ? 'Dzisiejsza mapa to obraz na gładkiej kuli: 1 piksel = 2,6 km. Z tej wysokości nie ma w niej nic więcej.' : '')
      : mapa.stan === 'blad' ? 'Nie udało się wczytać dzisiejszej mapy.' : 'Wczytywanie dzisiejszej mapy (5 obrazów 8192 × 4096)…';
    uwaga.hidden = !tekst;
    uwaga.textContent = tekst;
  }

  function klatka(ms) {
    requestAnimationFrame(klatka);
    if (!limiter.tick(ms)) return;
    const dt = Math.min(0.09, (ms - ostatni) / 1000);
    ostatni = ms;
    czas += dt;
    krok(dt);
    ustawKamere();
    if (ms - panel > 80 && !document.body.classList.contains('bez-panelu')) { hud(); panel = ms; }
    if (tryb === 'mapa' && mapa.stan === 'gotowa') { rysujMape(); return; }
    promienie.krok.update(kontekstChmur);
    renderer.render(scena, kamera);
  }
  el('main').hidden = false;
  el('#start').remove();
  hud();
  requestAnimationFrame(klatka);
  Object.assign(debug, {
    ready: true, R, miejsca: MIEJSCA, pole: p,
    stats: () => ({ lon, lat, wys, target, kurs, tilt, chmury, pora, tryb, mapa: mapa.stan, wariant, buki: !!buki,
      czasPola, dopasowanie, splyw: d.stats, h: s.h, teren: s.teren, susza: s.susza, baza: s.baza,
      roslinnoscGotowa: s.roslinnoscGotowa }),
    // Narzędzia zrzutów: miejsce po indeksie albo długość wschodnia i szerokość [°], wysokość [m], kurs i pochylenie [°].
    view({ miejsce, lonE, latN, wysM, kursS = 0, pochylenieS = 0, poraDnia } = {}) {
      if (miejsce !== undefined) lec(miejsce);
      if (lonE !== undefined) { lon = lonSiatki(lonE); lonSlonca = lon; }
      if (latN !== undefined) lat = latN * stopien;
      if (wysM !== undefined) wys = target = clamp(wysM, min, maks);
      kurs = kursS * stopien; pochylenie = pochylenieS; baza = null;
      if (poraDnia !== undefined) pora = poraDnia;
      slonce();
      panel = -100;
    },
    tryb: ustawTryb,
    chmury(wl) { chmury = wl ? 1 : 0; el('#chmury').setAttribute('aria-pressed', String(!!chmury)); },
    frames: n => new Promise(resolve => {
      function tick() { if (--n <= 0) resolve(); else requestAnimationFrame(tick); }
      requestAnimationFrame(tick);
    })
  });
}
start().catch(e => {
  debug.error = String(e.stack || e);
  console.error(e);
  komunikat(e.message);
});
