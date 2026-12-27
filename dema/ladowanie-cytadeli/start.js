import * as THREE from 'three/webgpu';
import { Fn, cameraWorldMatrix, output, positionView, vec4 } from 'three/tsl';
import { Core3D } from '../../src/3d/core3d.js';
import { FrameLimiter } from '../../src/render/frameLimiter.js';
import { gfxFrameLimitFps, gfxFrameLimitFromQuery, loadGfxSettings } from '../../src/game/graphicsQuality.js';
import { compileAsyncNaCelu } from '../../src/3d/rozgrzewka.js';
import { describePlanet } from '../../src/3d/planetGen/planetGenSpec.js';
import { PlanetGenBaker } from '../../src/3d/planetGen/planetGenBaker.js';
import { clamp, smooth, przygotujPole } from '../planeta-seamless/pole.js';
import { wczytajGestyLas } from '../planeta-seamless/gestyLas.js';
import { planetaLadowania, krokiPlanety } from './planeta.js';
import { zwarcie } from '../planeta-seamless/roslinnosc.js';
import { wczytajDrzewaLiscie } from '../budynki-miasta/drzewaLiscie3D.js';
import { utworzCytadeleModel } from '../budowa-miasta/cytadelaModel3D.js';
import { adresBudowy } from '../budowa-miasta/ladowisko.js';
import { utworzHamowanie } from '../budowa-miasta/hamowanie3D.js';
import { rekomendacje, skanuj } from './skaner.js';
import { utworzLot } from './lot.js';
import { utworzOplyw } from './oplyw.js';
import { utworzTunel } from './tunel.js';
import { utworzPrzyziemienie } from './przyziemienie.js';
import { pylNaStoku } from './pylNaStoku.js';
import { oddzialywanie } from './oddzialywanie.js';
import { ZANIK } from './sladChmur.js';
import { utworzKadr, czasUstawienia } from './kadr.js';
import { utworzPanel } from './panel.js';
import { utworzPerf } from './perf.js';
import { scalKadlub } from './scalKadlub.js';

const canvas = document.querySelector('canvas'), hud = document.querySelector('#hud');
const ekran = document.querySelector('#start'), debug = window.__cytadela = { ready: false };
function etap(i, tekst) {
  ekran.querySelector('progress').value = i;
  ekran.querySelector('p').textContent = tekst;
}
function blad(e) {
  console.error(e);
  debug.error = e.message || String(e);
  ekran.hidden = false;
  etap(0, debug.error);
}

async function start() {
  Core3D.submitBatching = false;
  Core3D.init(canvas);
  if (!await Core3D.ready) throw Error('Ta przeglądarka nie udostępnia WebGPU.');
  const renderer = Core3D.renderer;
  renderer.autoClear = true;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  renderer.backend.trackTimestamp = false;
  etap(1, 'Wczytuję cytadelę i wyznaczam dorzecza…');
  const baker = new PlanetGenBaker(renderer);
  const [model, buki, las] = await Promise.all([utworzCytadeleModel(),
    wczytajDrzewaLiscie().catch(e => { console.warn('Brak modeli drzew.', e.message); return null; }),
    wczytajGestyLas().catch(e => { console.warn('Gęsty las niedostępny.', e.message); return null; }),
    baker.compile(['terran'])]);
  const spec = describePlanet({ type: 'terran', seed: 21 });
  const [baked] = await baker.bakeSystem([spec], { size: 2048, drainSize: 2048, cities: false });
  const R = spec.rKm * 1000, p = przygotujPole(baked.drainage, R, 21);
  baked.dispose();
  baker.dispose();

  etap(2, 'Skanuję teren i zasoby wokół lądowisk…');
  const miejsca = rekomendacje(p, zwarcie);
  if (!miejsca.length) throw Error('Nie znaleziono bezpiecznych lądowisk.');
  const punkty = Array.from({ length: miejsca.length + 1 }, () => ({ x: 0, y: 0, widoczny: false }));
  const trasa = Array.from({ length: 65 }, () => ({ d: 0, h: 0, x: 0, y: 0, widoczny: false }));
  const stan = { tryb: 'wybor', miejsca, cel: miejsca[0], punkty, trasa, wolna: false, pauza: false,
    obserwator: false, lawica: true };
  const kamera = new THREE.PerspectiveCamera(50, 1, 1, 9 * R);
  model.ustawPoze({ klapy: 0, stopy: 0, wrota: 0, korona: 1 });
  const tunel = utworzTunel(model);
  const efekty = oddzialywanie(model.dysze, R, tunel);
  const pomiar = new URLSearchParams(location.search).get('pomiarMapy');
  const planeta = planetaLadowania(p, kamera, efekty, buki, las,
    () => efekty.ladowisko.hdr.value ? Core3D.composerTarget : null, pomiar !== 'wzorzec');
  const { scena } = planeta;
  etap(3, 'Wyznaczam układ chmur nad planetą…');
  await renderer.computeAsync(planeta.wypiekFrontow);
  if (planeta.przelot) await renderer.computeAsync(planeta.przelot.wypiek);
  const pyl = pylNaStoku(p);
  const silniki = utworzHamowanie({ dysze: model.dysze, dopasujDoStoku: pyl.dopasujDoStoku, pylObjetosciowy: true });
  const oplyw = utworzOplyw(model, tunel);
  // Najpierw bryła gazu i położenie końcówek klap z oryginalnego GLB.
  scalKadlub(model);
  const slonce = new THREE.DirectionalLight(0xffeed9, 3.18);
  // Mapa obejmuje całą Iglicę z rozłożonymi klapami, także w przechyle.
  slonce.castShadow = true;
  slonce.shadow.mapSize.set(2048, 2048);
  Object.assign(slonce.shadow.camera, { left: -260, right: 260, bottom: -260, top: 260, near: 1, far: 1050 });
  slonce.shadow.camera.updateProjectionMatrix();
  slonce.shadow.normalBias = 0.24;
  slonce.shadow.bias = -0.00012;
  const niebo = new THREE.HemisphereLight(0xafcfff, 0x7487ad, 0.65);
  niebo.position.set(0, 0, 1);
  // Jak dla koron drzew, marsz przez chmurę kończy się na pierwszej
  // powierzchni. Pozycja z widoku zachowuje szczegóły nawet na orbicie.
  model.material.outputNode = Fn(() => {
    const lok = cameraWorldMatrix.mul(vec4(positionView, 1)).xyz;
    const swiatlo = planeta.pogoda.cien(lok).mul(0.66).add(0.34);
    // Chmury tłumią odbicie słońca, okna i żar dysz świecą również w cieniu.
    const emisja = model.material.emissiveNode;
    return vec4(planeta.pogoda.widok(lok, output.rgb.sub(emisja).mul(swiatlo).add(emisja)), 1);
  })();
  model.grupa.add(silniki.statek, oplyw.grupa);
  scena.add(model.grupa, silniki.ziemia, niebo, slonce, slonce.target);
  const kadr = utworzKadr(p, kamera, planeta, model, silniki, efekty, slonce, stan);
  const przyziemienie = utworzPrzyziemienie(Core3D, scena, kamera, model, silniki, efekty.ladowisko, p);
  function rozmiar() {
    renderer.setPixelRatio(Math.min(1.5, devicePixelRatio));
    renderer.setSize(innerWidth, innerHeight, false);
    przyziemienie.rozmiary();
    kadr.okno(innerWidth, innerHeight);
  }
  rozmiar();

  let kurs, lot = null, t = 0, czas = 0, numer = 0, nadGruntem, ustawienie;
  const poza = {};
  function zaplanuj(m, orbitalny = stan.orbitalny ?? false) {
    stan.cel = m;
    stan.orbitalny = orbitalny;
    ustawienie = czasUstawienia(orbitalny);
    kurs = utworzLot({ R, grunt: m.wysokosc, orbitalny });
    const f = {};
    for (let i = 0; i < trasa.length; i++) {
      kurs.stan(i === trasa.length - 1 ? kurs.przyziemienie : i * 0.5, f);
      trasa[i].d = f.d;
      trasa[i].h = m.wysokosc + f.h;
    }
  }
  zaplanuj(stan.cel);
  function wybierz(i) {
    if (stan.tryb !== 'wybor' || !miejsca[i]) return;
    if (stan.cel !== miejsca[i]) zaplanuj(miejsca[i]);
    if (stan.wolna) kadr.zmienKamere();
    if (!punkty[i].widoczny) kadr.pokaz(stan.cel);
  }
  function laduj() {
    if (stan.tryb !== 'wybor' || stan.cel.powod) return;
    // Gracz może rozpocząć lot w trakcie powrotu z podglądu na mapę.
    if (!stan.wolna) kadr.reset();
    lot = kurs;
    efekty.chmury.przygotuj(lot, stan.cel);
    pyl.przygotuj(stan.cel);
    t = 0;
    stan.tryb = 'lot';
    stan.pauza = false;
  }
  function powrot() {
    lot = null;
    efekty.chmury.przygotuj(null);
    t = 0;
    stan.tryb = 'wybor';
    stan.pauza = false;
    kadr.reset();
  }
  function pauza() {
    if (stan.tryb === 'lot') stan.pauza = !stan.pauza;
  }
  function pomin() {
    if (stan.tryb !== 'lot') return;
    t = lot.czas + ustawienie;
    stan.pauza = false;
  }
  function buduj() {
    if (stan.tryb === 'grunt') location.assign(adresBudowy(stan.cel));
  }
  function skan(x, y) {
    const m = kadr.traf(x, y);
    if (m) zaplanuj(skanuj(p, zwarcie, m.lon, m.lat));
  }
  function zmienTor(orbitalny) {
    if (stan.tryb === 'wybor' && orbitalny !== stan.orbitalny) zaplanuj(stan.cel, orbitalny);
  }
  const panel = utworzPanel(hud, { wybierz, laduj, powrot, pauza, buduj, pomin, zmienTor, kamera: kadr.zmienKamere,
    zZiemi: kadr.zZiemi, pogoda: () => { if (!lot) stan.lawica = !stan.lawica; } });
  function aktualizuj(dt) {
    kurs.stan(clamp(t - ustawienie, 0, kurs.czas), stan);
    if (lot) {
      efekty.chmury.ustaw(t - ustawienie, stan.czasFizyki + Math.max(0, t - ustawienie - lot.czas));
      stan.postep = Math.min(1, t / (lot.czas + ustawienie));
      if (t < ustawienie) { stan.faza = stan.orbitalny ? 'Ustawianie kursu' : 'Zawis nad celem'; stan.tempo = 1; }
      stan.tryb = stan.postep === 1 ? 'grunt' : 'lot';
    }
    nadGruntem = kadr.ustaw(stan, t, dt, czas);
    const korona = 1 - smooth(0.65, 5.85, stan.tp), wrota = smooth(3.2, 6.25, stan.tp);
    if (poza.klapy !== stan.klapy || poza.stopy !== stan.stopy || poza.korona !== korona || poza.wrota !== wrota) {
      poza.klapy = stan.klapy; poza.stopy = stan.stopy;
      poza.korona = korona; poza.wrota = wrota;
      model.ustawPoze(poza);
    }
    model.U.uNoc.value = 0.17 + 0.45 * smooth(8000, 120000, stan.h);
    const wysokoscSlonca = slonce.position.z;
    slonce.target.position.set(0, 0, 145).applyQuaternion(model.grupa.quaternion).add(model.grupa.position);
    slonce.position.multiplyScalar(520).add(slonce.target.position);
    slonce.intensity = 3.18 * smooth(-0.02, 0.15, wysokoscSlonca);
    model.U.uOslona.value = stan.oslona;
    model.ustawLod(innerHeight * 310 / Math.max(1, kamera.position.distanceTo(model.grupa.position)), 185);
    przyziemienie.ustaw(stan, czas, lot, wysokoscSlonca);
    oplyw.ustaw(stan, t - ustawienie);
    panel.ustaw(stan);
  }

  etap(4, 'Przygotowuję atmosferę, osłonę i napęd…');
  aktualizuj(0);
  const kontekst = { renderer };
  const kroki = [tunel.krok, ...krokiPlanety(planeta)];
  for (const krok of kroki) {
    Core3D.addFxStep(krok);
    krok.warm(kontekst);
  }
  Core3D.warmup.add({ name: 'Cytadela, wejście w atmosferę i Planeta 21', objects: () => scena.children, phase: 'loading', shadow: true });
  const ukryte = scena.children.filter(o => !o.visible);
  for (const o of ukryte) o.visible = true;
  const odrzucane = [];
  model.grupa.traverse(o => {
    if (o.isMesh && o.frustumCulled) { odrzucane.push(o); o.frustumCulled = false; }
  });
  const przywroc = [model.rozgrzewka(), silniki.rozgrzewka(), oplyw.rozgrzewka()];
  try {
    await compileAsyncNaCelu(renderer, scena, kamera);
    await przyziemienie.rozgrzej();
    // Pierwszy rysunek z obiema wersjami kadłuba uruchamia również
    // materiał głębi cienia, którego compileAsync nie zawsze odwiedza.
    efekty.ladowisko.hdr.value = 1;
    przyziemienie.rysuj();
  }
  finally {
    for (const o of odrzucane) o.frustumCulled = true;
    for (const fn of przywroc) fn();
    for (const o of ukryte) o.visible = false;
  }
  window.addEventListener('resize', rozmiar);
  const perf = utworzPerf(hud);
  document.addEventListener('visibilitychange', perf.reset);
  sterowanie(stan, kadr, skan, pauza, perf);
  const fps = gfxFrameLimitFps(gfxFrameLimitFromQuery(location.search) ?? loadGfxSettings(localStorage).frameLimit);
  const limiter = new FrameLimiter({ fps });
  let poprzednia = 0;
  function klatka(ms) {
    if (!debug.pomiar?.stop && limiter.tick(ms)) {
      const dt = poprzednia ? Math.min(0.1, (ms - poprzednia) * 0.001) : 0;
      poprzednia = ms;
      if (!stan.pauza) {
        czas += dt;
        if (lot) t += dt;
      }
      try {
        aktualizuj(dt);
        for (let i = 0; i < kroki.length; i++) kroki[i].update(kontekst);
        przyziemienie.rysuj();
        perf.klatka(ms);
      } catch (e) { blad(e); return; }
      numer++;
      if (numer === 1) { ekran.hidden = true; debug.ready = true; }
    }
    requestAnimationFrame(klatka);
  }
  debug.zmierzGaz = () => tunel.zmierz(renderer);
  if (pomiar !== null) debug.pomiar = { kadr, planeta, renderer, oplyw, zegar: s => { czas = s; } };
  debug.stats = () => ({ ...stan, t, numer, nadGruntem, koniec: lot?.czas, dotyk: lot?.przyziemienie,
    gestyLas: !!planeta.lasNowy?.wlaczona.value, nowaTrawa: !!planeta.trawaNowa.wlaczona.value,
    zaplon: lot?.zaplon, hamowanie: przyziemienie.hamowanie,
    obrot: kamera.quaternion.toArray(), pozycja: model.grupa.position.toArray() });
  debug.czasLotu = sekundy => {
    if (!lot) throw Error('Najpierw wybierz miejsce i rozpocznij lądowanie.');
    t = clamp(sekundy + ustawienie, 0, lot.czas + ustawienie + ZANIK);
    stan.pauza = true;
  };
  requestAnimationFrame(klatka);
}

function sterowanie(stan, kadr, skan, pauza, perf) {
  let gest = null, alt = false;
  canvas.oncontextmenu = e => e.preventDefault();
  canvas.onwheel = e => {
    e.preventDefault();
    kadr.zmienZoom(e.deltaY * (e.deltaMode === 1 ? 16 : 1), e.clientX, e.clientY);
  };
  canvas.onpointerdown = e => {
    if (gest || (e.button !== 0 && e.button !== 2)) return;
    gest = { id: e.pointerId, x: e.clientX, y: e.clientY, prawy: e.button === 2, droga: 0 };
    canvas.setPointerCapture(e.pointerId);
  };
  canvas.onpointermove = e => {
    if (gest?.id !== e.pointerId) return;
    const dx = e.clientX - gest.x, dy = e.clientY - gest.y;
    gest.x += dx; gest.y += dy;
    gest.droga += Math.abs(dx) + Math.abs(dy);
    if (stan.tryb === 'wybor' && !stan.wolna && !gest.prawy) kadr.obrotMapy(dx, dy);
    else if (gest.prawy || e.pointerType === 'touch') kadr.przeciagaj(dx, dy, e.shiftKey);
  };
  canvas.onpointerup = e => {
    if (gest?.id !== e.pointerId) return;
    if (stan.tryb === 'wybor' && stan.mapa && !gest.prawy && gest.droga < 5) skan(gest.x, gest.y);
    gest = null;
  };
  canvas.onlostpointercapture = () => { gest = null; };
  window.addEventListener('blur', () => { alt = false; gest = null; });
  window.addEventListener('keydown', e => {
    if (e.key === 'Alt') { e.preventDefault(); alt = true; return; }
    alt = false;
    if (e.repeat || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.code === 'KeyH') hud.hidden = !hud.hidden;
    if (e.code === 'KeyP') perf.przelacz();
    if (e.code === 'KeyG') kadr.zZiemi();
    if (e.code === 'Space' && stan.tryb === 'lot') { e.preventDefault(); pauza(); }
  });
  window.addEventListener('keyup', e => {
    if (e.key === 'Alt' && alt) { e.preventDefault(); alt = false; kadr.zmienKamere(); }
  });
}

start().catch(blad);
