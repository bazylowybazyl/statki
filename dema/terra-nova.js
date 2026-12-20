// Porównanie cywilnej podłogi w świecie gry. W obu wariantach te same mapy,
// kamera, słońce i wymiary, bez makiet portów wariantu C.
import * as THREE from 'three/webgpu';
import { Core3D } from '../src/3d/core3d.js';
import '../src/3d/planet3d.assets.js';
import { HaloRingWorld } from '../src/game/haloRingWorld.js';
import { HaloRingGame } from '../src/3d/haloRing/haloRingGame.js';
import { SimClock } from '../src/game/simClock.js';
import { FrameLimiter } from '../src/render/frameLimiter.js';
import { zbudujUklad, ZIARNO_STARTU } from '../src/gra/mapaUkladu.js';
import { utworzKamere, ustawOkno } from '../src/gra/kamera.js';
import { utworzStanRenderu, podepnijGlobale, ustawKamereGlobalna } from '../src/gra/swiat.js';

const start = document.querySelector('#start'), panel = document.querySelector('aside');
const gl = document.querySelector('#gl'), odczyt = document.querySelector('output');
const args = new URLSearchParams(location.search);
const tn = !args.has('baza');
const hak = window.__terraNova = { gotowe: false, bledy: [], sync: [], nr: 0 };
function blad(e) {
  const opis = String(e?.stack || e);
  if (hak.bledy.length < 20) hak.bledy.push(opis);
  start.hidden = false;
  start.textContent = opis;
}
window.addEventListener('error', e => blad(e.error ?? e.message));
window.addEventListener('unhandledrejection', e => blad(e.reason));

// Δs od forum, t, wysokość celu, odległość kamery, odchylenie od pionu
// habitatu i azymut (0 = w poprzek wstęgi).
const kadry = {
  blisko: ['Forum', -18, 4210, 80, 528, 58, -28],
  atlas: ['Wysokość Atlasa', 140, 4700, 0, 4830, 41, -21],
  daleko: ['Panorama', -310, 4330, 0, 11200, 25, -12],
  wezel: ['Węzeł', 1230, 6220, 30, 1650, 30, -23],
  brzeg: ['Nabrzeże', -2220, 2260, 22, 1350, 55, 39],
  lot: ['Przelot', -750, 4600, 20, 4860, 54, -57],
  lotNisko: ['Niski przelot', -1500, 4180, 40, 590, 55, -65],
  tarasy: ['Nad dachami', -5, 4180, 108, 346, 74, -56],
  ogrod: ['Ogród Forum', -47, 4152, 14, 108, 60, -26],
  deptak: ['Deptak', -45, 4161, 15, 69, 82, -12],
  ulica: ['Pierzeja', -165, 4225, 44, 153, 66, 45],
  dachy: ['Zielone dachy', -230, 4010, 41, 234, 29, -70],
  skwer: ['Dziedziniec', 57, 4235, 13, 135, 49, 126],
  aleja: ['Aleja', 180, 4240, 34, 178, 62, -60],
  obwod: ['Cały ring', 0, 4200, -42252, 127000, 61, 0]
};

async function scena() {
  const mapa = zbudujUklad(ZIARNO_STARTU, { orbity: 10 });
  const ziemia = mapa.planets.find(p => p.id === 'earth');
  const stan = utworzStanRenderu(mapa), kam = utworzKamere(innerWidth, innerHeight);
  const c = stan.camera = kam.cam;
  c.position.x = c.x = ziemia.x; c.position.y = -ziemia.y; c.y = ziemia.y; c.position.z = 10000;
  c.zoom = c.pxNaJednostke = 0.1;
  podepnijGlobale(stan);
  gl.width = innerWidth; gl.height = innerHeight;
  window.Core3D = Core3D;
  Core3D.init(gl);
  Core3D.jedenSwiat = true;
  function rozmiar() {
    ustawOkno(kam, innerWidth, innerHeight);
    Core3D.resize(innerWidth, innerHeight);
    c.viewW = innerWidth; c.viewH = innerHeight; c.aspect = innerWidth / innerHeight;
  }
  rozmiar();
  window.addEventListener('resize', rozmiar);
  if (!(await Core3D.ready)) throw new Error('Wymagany WebGPU. ' + Core3D.gpuError);
  Core3D.planeShadowCatcher = false;
  Core3D.gpuTimerSampleEvery = 1;
  const pu = Core3D.renderer.backend.pipelineUtils;
  const buduj = pu.createRenderPipeline;
  pu.createRenderPipeline = function(ro, promises) {
    if (!promises && hak.gotowe) hak.sync.push(ro.material?.name || ro.object.name);
    return buduj.call(this, ro, promises);
  };
  Core3D.renderer.backend.device.addEventListener('uncapturederror', e => blad(e.error.message));
  window.WORLD_UNITS_PER_AU = window.AU_IN_WORLD_UNITS = mapa.auInWorldUnits;
  window.initPlanets3D(mapa.planets, mapa.SUN);
  start.textContent = 'Aurelia　 /　 budowa podłogi ringu…';
  // Przekrój cywilny 9000 × 3500 m. Pomijamy siatki hal w samym obrazie,
  // żeby wybór szerokości wspólnego pokładu stoczni nie przesuwał kamer A/B.
  const world = new HaloRingWorld({ planets: mapa.planets });
  const halo = new HaloRingGame({ world, quality: 'high', ringOptions: { earth: { k7: false, miastoTN: tn } } });
  const ring = halo.showcaseRing('earth');
  if (!await ring.ready) throw ring.error || new Error('Błąd budowy ringu');
  if (tn && !ring.stats.miastoTN) throw new Error('Nie wczytano Terra Novy');
  const L = ring.layout, R = L.radii.floorMid, f = L.sectors.find(p => p.name === 'AURELIA');
  const a0 = f.centerAngle + f.span / 6 + halo.entries.find(p => p.key === 'earth').place.rot;
  const dSun = Math.sqrt((mapa.SUN.x - ziemia.x) ** 2 + (mapa.SUN.y - ziemia.y) ** 2);
  const v = new THREE.Vector3(), cel = new THREE.Vector3(), up = new THREE.Vector3();
  const mat = new THREE.Matrix4(), q = new THREE.Quaternion();
  let s, t, h, dystans, kat, az;
  function kadr(nazwa, pora = hak.pora || 'dzien') {
    hak.kadr = nazwa; hak.pora = pora;
    hak.lot = nazwa.startsWith('lot') && !args.has('zrzut');
    [, s, t, h, dystans, kat, az] = kadry[nazwa];
    const a = -a0 + (pora === 'noc' ? Math.PI : 0.79);
    mapa.SUN.x = ziemia.x + dSun * Math.cos(a);
    mapa.SUN.y = ziemia.y + dSun * Math.sin(a);
    for (const b of panel.querySelectorAll('button[data-id]')) b.setAttribute('aria-pressed', b.dataset.id === nazwa || b.dataset.id === pora);
  }
  function kamera() {
    const theta = a0 + s / R, cx = Math.cos(theta), cy = Math.sin(theta);
    const el = kat * Math.PI / 180, a = az * Math.PI / 180;
    const dx = Math.sin(el) * Math.sin(a), dz = -Math.sin(el) * Math.cos(a), dy = Math.cos(el);
    cel.set(ziemia.x + cx * (R + h), -ziemia.y + cy * (R + h), L.z.botIn + t);
    v.set(dy * cx - dx * cy, dy * cy + dx * cx, dz).multiplyScalar(dystans).add(cel);
    up.set(cx, cy, 0);
    mat.lookAt(v, cel, up);
    q.setFromRotationMatrix(mat);
    c.quaternion.x = q.x; c.quaternion.y = q.y; c.quaternion.z = q.z; c.quaternion.w = q.w;
    c.position.x = v.x; c.position.y = v.y; c.position.z = v.z;
    for (let i = 0; i < 3; i++) {
      c.prawo[i] = mat.elements[i]; c.gora[i] = mat.elements[i + 4]; c.przod[i] = -mat.elements[i + 8];
    }
    cel.toArray(c.cel);
    c.x = cel.x; c.y = -cel.y;
    c.zoom = c.pxNaJednostke = innerHeight / (2 * dystans * Math.tan(c.fov * Math.PI / 360));
    c.odleglosc = dystans; c.near = Math.max(0.5, dystans * 0.004); c.far = 4e6;
    stan.ship.x = stan.ship.pos.x = stan.playerPose.x = c.x;
    stan.ship.y = stan.ship.pos.y = stan.playerPose.y = c.y;
  }
  const przycisk = (id, tekst, fn, grupa) => {
    const b = document.createElement('button');
    if (id) b.dataset.id = id;
    b.textContent = tekst; b.onclick = fn;
    document.getElementById(grupa).append(b);
  };
  for (const [id, opis] of Object.entries(kadry)) przycisk(id, opis[0], () => kadr(id), 'kadry');
  for (const id of ['dzien', 'noc']) przycisk(id, id === 'dzien' ? 'Dzień' : 'Noc', () => kadr(hak.kadr, id), 'pory');
  przycisk('', tn ? 'Pokaż dawny ring' : 'Pokaż Terra Novę', () => {
    const url = new URL(location.href);
    if (tn) url.searchParams.set('baza', 1); else url.searchParams.delete('baza');
    url.searchParams.set('kadr', hak.kadr); url.searchParams.set('pora', hak.pora);
    location.href = url.href;
  }, 'pory');
  gl.addEventListener('wheel', e => { dystans = Math.min(150000, Math.max(55, dystans * Math.exp(e.deltaY * 0.001))); });
  gl.oncontextmenu = e => e.preventDefault();
  gl.onpointerdown = e => gl.setPointerCapture(e.pointerId);
  gl.onpointermove = e => {
    if (e.buttons === 2) { az -= e.movementX * 0.25; kat = Math.min(84, Math.max(1, kat + e.movementY * 0.25)); }
    if (e.buttons === 1) {
      const a = az * Math.PI / 180;
      s -= (e.movementX * Math.cos(a) - e.movementY * Math.sin(a)) / c.zoom;
      t = Math.max(0, Math.min(L.floor.length, t + (e.movementY * Math.cos(a) + e.movementX * Math.sin(a)) / c.zoom));
    }
  };
  window.onkeydown = e => { if (e.code === 'KeyH') panel.hidden = !panel.hidden; };
  kadr(kadry[args.get('kadr')] ? args.get('kadr') : 'atlas', args.get('pora') || 'dzien');
  const opcje = { sun: mapa.SUN, ship: stan.ship, gameDt: 0, quality: 'high', splitScreen: false };
  const limit = new FrameLimiter();
  const klatki = [];
  let poprzednia = 0;
  function klatka(now) {
    const t0 = performance.now(), dt = Math.min(0.05, (now - poprzednia) / 1000);
    poprzednia = now;
    if (hak.lot) s += hak.lot === true ? dt * (hak.kadr === 'lot' ? 370 : 130) : hak.lot;
    kamera();
    ustawKamereGlobalna(stan, c, now);
    Core3D.syncCamera(c);
    SimClock.beginRender(1, 1 / 60, false);
    window.updatePlanets3D(dt, c);
    world.frame({ nowMs: now, gameDt: dt, frameDt: dt, ship: stan.ship, sun: mapa.SUN });
    opcje.gameDt = dt;
    const t1 = performance.now();
    halo.update(dt, c, opcje);
    const t2 = performance.now();
    Core3D.render();
    hak.cpu = performance.now() - t0;
    hak.ringMs = t2 - t1;
    hak.nr++;
    if (!panel.hidden && hak.nr % 30 === 0) {
      odczyt.textContent = (tn ? ring.stats.miastoTN.widoczne.toLocaleString('pl') + ' budynków' : 'Zabudowa Halo') +
        '　·　' + Math.round(dystans) + ' m　·　GPU ' + (Core3D.gpuFrameMs || 0).toFixed(2) + ' ms';
    }
    for (let i = klatki.length - 1; i >= 0; i--) if (--klatki[i].n <= 0) klatki.splice(i, 1)[0].ok();
  }
  const czekaj = n => new Promise(ok => klatki.push({ n, ok }));
  // Headless bez VSync potrafi wypełnić pulę znaczników samą kolejką.
  // W pomiarze nie przyjmujemy więcej niż osiem nieukończonych klatek.
  const kolejka = args.has('zrzut') ? Core3D.renderer.backend.device.queue : null;
  const konce = [];
  function kolejna() { requestAnimationFrame(petla); }
  function petla(now) {
    if (limit.tick(now)) {
      klatka(now);
      if (kolejka) {
        konce.push(kolejka.onSubmittedWorkDone());
        if (konce.length >= 8) { konce.shift().then(kolejna); return; }
      }
    }
    kolejna();
  }
  start.textContent = 'Aurelia　 /　 rozgrzewka…';
  klatka(performance.now());
  await Core3D.warmup.flush({ timeoutMs: 20000 });
  requestAnimationFrame(petla);
  await czekaj(45);
  Object.assign(hak, { kadrNa: kadr, czekaj, ring, gotowe: true });
  start.hidden = true;
  panel.hidden = args.has('zrzut');
}
scena().catch(blad);
