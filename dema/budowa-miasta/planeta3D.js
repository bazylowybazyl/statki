// Budowa miasta na planecie — PLANETA NA STRONIE BUDOWY (start z orbity, 2026-12-10): planeta terrańska z generatora
// (`src/3d/planetGen/` — te same moduły co `dema/planeta-zblizenie.html`: wypiek map, okna mapy pod kamerą ze stosem
// poziomów, chmury bryłą, atmosfera, pogoda, rzeki regionu) w OSOBNEJ scenie i OSOBNYM RenderPipeline na JEDNYM
// rendererze strony (post jak w demie planety: bloom gry → ACES gry → sRGB). Bez miast generatora: jedynym miastem
// planety jest miasto gracza — jego ŚLAD (`sladMiasta3D.js`) leży na planecie w miejscu budowy.
//
// Kamera perspektywiczna w jednostkach promienia planety (R = 1, planeta w środku sceny, słońce w +X). Dwa tryby:
// ORBITA — parametry { az, el, dist, px, py } jak w demie planety (LPM — obrót wokół planety, PPM — przesuw kadru,
// kółko — odległość z zachowaniem punktu w środku kadru), LOT — poza wprost { pos, cel, gora } (zejście i powrót steruje
// `startZOrbity.js`). Bliska płaszczyzna z wysokości kamery (zejście do ~10 km nad gruntem).
// ZNACZNIK CYTADELI: duszek (HDR, addytywny) — schodząca cytadela widziana z orbity (płomień silników), stały rozmiar
// na ekranie. Wszystkie materiały rozgrzewa `rozgrzej()` (kompilacja w celu passa, przed pierwszym rysunkiem).
import * as THREE from 'three/webgpu';
import { exp, float, max, nodeObject, pass, uniform, uv, vec3, vec4 } from 'three/tsl';
import { BloomGry } from '../../src/3d/tsl/postGry.js';
import { acesGry, linearDoSrgb } from '../../src/3d/tsl/kolorGry.js';
import { BLOOM_DEFAULTS } from '../../src/3d/bloomConfig.js';
import { compileAsyncNaCelu } from '../../src/3d/rozgrzewka.js';
import { describePlanet } from '../../src/3d/planetGen/planetGenSpec.js';
import { PlanetGenBaker } from '../../src/3d/planetGen/planetGenBaker.js';
import { createGenNearBody } from '../../src/3d/planetGen/planetGenNear.js';
import { describePlace } from '../../src/3d/planetGen/planetGenPlace.js';
import { kandydaciMiejsc } from './miejscePlanety.js';
import { utworzSladMiasta } from './sladMiasta3D.js';

const DEG = Math.PI / 180;
/** Planeta strony: bohater dema planety (terrańska, ziarno 21, zachmurzenie 0,33). */
export const PLANETA = Object.freeze({
  typ: 'terran', ziarno: 21, chmury: 0.33, fov: 38,
  /** Orbita startowa i granice kółka [R od środka]. */
  odl: 1.9, odlMin: 1.003, odlMax: 9,
  /** Znacznik cytadeli: rozmiar na ekranie [px CSS], barwa płomienia (liniowo, HDR). */
  znacznik: Object.freeze({ px: 15, barwa: [3.2, 1.9, 1.0] })
});

/**
 * Planeta. `renderer` — renderer strony (gotowy), `dpr`. Wypieka mapy (2048, na szerokich ekranach 4096), buduje ciało
 * z oknami pod kamerą, ślad miasta i znacznik cytadeli. Zwraca api (niżej). `postep(tekst)` — komunikaty kurtyny.
 */
export async function utworzPlanete({ renderer, dpr = 1, poLocie = false, postep = () => {} }) {
  const T0 = performance.now();
  const czasy = {};
  // Po locie rozdzielczość spływu musi być ta sama co przy skanowaniu
  // lądowiska, także po przeniesieniu okna na większy ekran.
  const szerokiEkran = !poLocie && innerWidth * dpr > 3000;
  const mapW = szerokiEkran ? 4096 : 2048, drainW = szerokiEkran ? 4096 : 2048;
  const scena = new THREE.Scene();
  scena.name = 'budowa: planeta';
  const kam = new THREE.PerspectiveCamera(PLANETA.fov, innerWidth / Math.max(1, innerHeight), 0.02, 400);
  kam.name = 'budowa: kamera planety';

  // gwiazdy tła (punkty 1 px, ziarno stałe — jak demo planety)
  {
    const n = 9000, pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
    let s = 12345;
    const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
    for (let i = 0; i < n; i++) {
      const zz = rnd() * 2 - 1, a = rnd() * Math.PI * 2, r = Math.sqrt(1 - zz * zz);
      pos.set([r * Math.cos(a) * 150, zz * 150, r * Math.sin(a) * 150], i * 3);
      const b = Math.pow(rnd(), 4) * 0.7 + 0.03;
      col.set([b, b * 0.97, b * 1.05], i * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const p = new THREE.Points(g, new THREE.PointsNodeMaterial({ vertexColors: true, sizeAttenuation: false, size: 1, depthWrite: false }));
    p.frustumCulled = false;
    p.name = 'budowa: gwiazdy planety';
    scena.add(p);
  }

  // post jak w demie planety
  const pipeline = new THREE.RenderPipeline(renderer);
  const scenePass = pass(scena, kam, { samples: 4 });
  {
    const col = scenePass.getTextureNode('output');
    const bloom = nodeObject(new BloomGry(col, BLOOM_DEFAULTS.strength, BLOOM_DEFAULTS.radius, BLOOM_DEFAULTS.threshold));
    pipeline.outputNode = vec4(linearDoSrgb(acesGry(max(col.rgb.add(bloom.rgb), vec3(0.0)))), 1.0);
    pipeline.outputColorTransform = false;
  }

  // — wypiek planety (bez miast generatora)
  postep('wypiek planety…');
  const baker = new PlanetGenBaker(renderer);
  await baker.compile([PLANETA.typ]);
  const spec0 = describePlanet({ type: PLANETA.typ, seed: PLANETA.ziarno });
  const spec = !poLocie && spec0.clouds ? describePlanet({ type: PLANETA.typ, seed: PLANETA.ziarno, clouds: { ...spec0.clouds, cover: PLANETA.chmury } }) : spec0;
  const tW = performance.now();
  const baked = (await baker.bakeSystem([spec], { size: mapW, mask: true, drainSize: drainW, cities: false }))[0];
  czasy.wypiekMs = Math.round(performance.now() - tW);
  const rKm = spec.rKm;

  // — ciało z oknami pod kamerą (okno 1,3 × ekran w pikselach urządzenia, najgłębszy poziom 11)
  const up64 = (v) => Math.ceil(v / 64) * 64;
  const kOkna = Math.min(1.3, 8192 / (innerWidth * dpr));
  const body = createGenNearBody(spec, baked, baker, {
    lava: 0, patch: { width: up64(innerWidth * dpr * kOkna), height: up64(innerHeight * dpr * kOkna), maxLevel: 11 },
    streams: { size: 1024 }, weather: { speed: 1, time: 0, size: 1024 }
  });
  scena.add(body.group);

  // — ślad miasta (dziecko siatki planety) i znacznik cytadeli
  const slad = utworzSladMiasta({ rKm, sunInt: spec.surface?.sunInt ?? 1 });
  body.mesh.add(slad.mesh);
  const Z = PLANETA.znacznik;
  const uZnak = uniform(1);
  const matZnak = new THREE.SpriteNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  matZnak.name = 'budowa: znacznik cytadeli';
  {
    const d = uv().sub(0.5).length().mul(2.0);
    const rdzen = exp(d.mul(d).mul(-28.0)), poswiata = exp(d.mul(-5.0)).mul(0.35);
    matZnak.colorNode = vec3(...Z.barwa).mul(uZnak);
    matZnak.opacityNode = rdzen.add(poswiata).mul(float(1).sub(d.mul(0.98)).max(0.0));
  }
  const znacznik = new THREE.Sprite(matZnak);
  znacznik.name = 'budowa: cytadela nad planetą';
  znacznik.renderOrder = 8;
  znacznik.frustumCulled = false;
  znacznik.visible = false;
  scena.add(znacznik);

  // — stan kamery i słońca
  const orb = { az: 0.2, el: 0.35, dist: PLANETA.odl, px: 0, py: 0 };
  const lot = { pos: new THREE.Vector3(), cel: new THREE.Vector3(), gora: new THREE.Vector3(0, 1, 0) };
  let trybKamery = 'orbita';
  const slonce = new THREE.Vector3(1, 0, 0);
  const _inv = new THREE.Quaternion(), _o = new THREE.Vector3(), _r = new THREE.Vector3(), _c = new THREE.Vector3();
  const _right = new THREE.Vector3(), _up = new THREE.Vector3(), _tgt = new THREE.Vector3();

  function ustawBliska() {
    const h = Math.max(1e-6, kam.position.length() - 1);
    kam.near = Math.min(0.02, Math.max(1e-5, h * 0.25));
    kam.far = 400;
    kam.aspect = innerWidth / Math.max(1, innerHeight);
    kam.updateProjectionMatrix();
  }
  /** Kamera orbitalna z parametrów (jak `placeOrbitCamera` dema planety). */
  function kameraOrbity(o = orb) {
    const ce = Math.cos(o.el);
    kam.position.set(Math.sin(o.az) * ce * o.dist, Math.sin(o.el) * o.dist, Math.cos(o.az) * ce * o.dist);
    kam.up.set(0, 1, 0);
    kam.lookAt(0, 0, 0);
    kam.updateMatrixWorld();
    _right.setFromMatrixColumn(kam.matrixWorld, 0);
    _up.setFromMatrixColumn(kam.matrixWorld, 1);
    _tgt.set(0, 0, 0).addScaledVector(_right, o.px).addScaledVector(_up, o.py);
    kam.lookAt(_tgt);
    ustawBliska();
    kam.updateMatrixWorld();
  }
  function kameraLotu() {
    kam.position.copy(lot.pos);
    kam.up.copy(lot.gora);
    kam.lookAt(lot.cel);
    ustawBliska();
    kam.updateMatrixWorld();
  }
  function ustawKamere() { if (trybKamery === 'orbita') kameraOrbity(); else kameraLotu(); }

  /** Przecięcie promienia z kamery przez punkt NDC (nx, ny) z kulą jednostkową → kierunek ŚWIATA albo null. */
  function trafienie(nx, ny, out) {
    _o.setFromMatrixPosition(kam.matrixWorld);
    _r.set(nx, ny, 0.5).unproject(kam).sub(_o).normalize();
    const bq = _o.dot(_r), disc = bq * bq - (_o.lengthSq() - 1);
    if (disc <= 0 || -bq - Math.sqrt(disc) <= 0) return null;
    return out.copy(_o).addScaledVector(_r, -bq - Math.sqrt(disc)).normalize();
  }
  /** Kierunek PLANETY (układ obiektu) pod punktem ekranu [px CSS] albo null (poza tarczą). */
  function kierunekPod(px, py) {
    if (!trafienie(px / innerWidth * 2 - 1, -(py / innerHeight) * 2 + 1, _c)) return null;
    _inv.copy(body.mesh.quaternion).invert();
    _c.applyQuaternion(_inv);
    return [_c.x, _c.y, _c.z];
  }
  /** Kierunek planety → świat (po obrocie planety). */
  const doSwiata = (dir, out = new THREE.Vector3()) => out.set(dir[0], dir[1], dir[2]).applyQuaternion(body.mesh.quaternion);
  const _e = new THREE.Vector3(), _n = new THREE.Vector3();
  /** Punkt planety (układ obiektu) na ekranie: { x, y [px CSS], widac } — widać: przed kamerą i po stronie kamery. */
  function naEkran(dir, wysR = 0) {
    doSwiata(dir, _e);
    _n.copy(_e).multiplyScalar(1 + wysR);
    _o.setFromMatrixPosition(kam.matrixWorld);
    const strona = _e.dot(_r.copy(_o).sub(_e)) > 0;
    _n.project(kam);
    return { x: (_n.x + 1) / 2 * innerWidth, y: (1 - _n.y) / 2 * innerHeight, widac: strona && _n.z < 1 && Math.abs(_n.x) < 1.05 && Math.abs(_n.y) < 1.05 };
  }

  // — kierunki kadru i punkt skupienia dla okien pod kamerą (jak demo planety, widok orbitalny)
  function kierunkiKadru() {
    _inv.copy(body.mesh.quaternion).invert();
    _o.setFromMatrixPosition(kam.matrixWorld);
    const out = [];
    let miss = false;
    const NX = 10, NY = 6;
    for (let j = 0; j <= NY; j++) for (let i = 0; i <= NX; i++) {
      if (!trafienie(i / NX * 2 - 1, j / NY * 2 - 1, _c)) { miss = true; continue; }
      _c.applyQuaternion(_inv);
      out.push([_c.x, _c.y, _c.z]);
    }
    if (miss) {
      const d = _o.length(), ch = _o.clone().multiplyScalar(1 / d);
      const e1 = new THREE.Vector3(0, 1, 0).cross(ch);
      if (e1.lengthSq() < 1e-6) e1.set(1, 0, 0);
      e1.normalize();
      const e2 = ch.clone().cross(e1), ct = 1 / d, st = Math.sqrt(Math.max(0, 1 - ct * ct));
      for (let k = 0; k < 96; k++) {
        const a = k / 96 * 2 * Math.PI;
        _c.copy(ch).multiplyScalar(ct).addScaledVector(e1, st * Math.cos(a)).addScaledVector(e2, st * Math.sin(a));
        _r.copy(_c).project(kam);
        if (Math.abs(_r.x) > 1 || Math.abs(_r.y) > 1 || _r.z > 1) continue;
        _c.applyQuaternion(_inv);
        out.push([_c.x, _c.y, _c.z]);
      }
    }
    return out;
  }
  const _f0 = new THREE.Vector3(), _f1 = new THREE.Vector3();
  let ostatniFokus = null;
  function fokus() {
    if (!trafienie(0, 0, _f0)) return ostatniFokus;
    const W = innerWidth * dpr, H = innerHeight * dpr;
    let pxk = Infinity;
    if (trafienie(2 / W, 0, _f1)) pxk = Math.min(pxk, _f0.angleTo(_f1));
    if (trafienie(0, 2 / H, _f1)) pxk = Math.min(pxk, _f0.angleTo(_f1));
    if (!(pxk < Infinity) || !(pxk > 0)) return ostatniFokus;
    _inv.copy(body.mesh.quaternion).invert();
    _f0.applyQuaternion(_inv);
    ostatniFokus = { pixel: pxk, focus: [_f0.x, _f0.y, _f0.z] };
    return ostatniFokus;
  }

  // — zbliżenie kółkiem z zachowaniem punktu w środku kadru (`orbitZoom` dema planety)
  const _zq = new THREE.Vector3(), _zu = new THREE.Vector3(), _zw = new THREE.Vector3(), _zx = new THREE.Vector3(), _zy = new THREE.Vector3();
  function zoomOrbity(dist) {
    const o = orb;
    kameraOrbity();
    if (!trafienie(0, 0, _zq)) { o.dist = dist; return; }
    _zu.copy(kam.position).normalize();
    const a0 = Math.acos(Math.max(-1, Math.min(1, _zq.dot(_zu))));
    const a1 = Math.min(a0 * (dist - 1) / Math.max(o.dist - 1, 1e-6), 0.8 * Math.acos(1 / dist));
    _zw.copy(_zu).addScaledVector(_zq, -_zq.dot(_zu));
    if (_zw.lengthSq() < 1e-12) { o.dist = dist; return; }
    _zw.normalize();
    _zu.copy(_zq).multiplyScalar(Math.cos(a1)).addScaledVector(_zw, Math.sin(a1));
    orbitaNaPunkt(_zq, dist, _zu);
  }
  /**
   * Parametry orbity, przy których kamera stoi nad punktem `podKamera` (świat, jednostkowy) w odległości `dist` [R]
   * i patrzy na punkt `cel` (świat, na kuli) — cel kadru to przecięcie promienia kamera → punkt z płaszczyzną przez środek.
   */
  function orbitaNaPunkt(cel, dist, podKamera) {
    const o = orb;
    o.az = Math.atan2(podKamera.x, podKamera.z);
    o.el = Math.max(-1.5, Math.min(1.5, Math.asin(Math.max(-1, Math.min(1, podKamera.y)))));
    o.dist = dist;
    _zu.set(Math.sin(o.az) * Math.cos(o.el), Math.sin(o.el), Math.cos(o.az) * Math.cos(o.el));
    _zx.set(0, 1, 0).cross(_zu).normalize();
    _zy.copy(_zu).cross(_zx);
    const t = dist / Math.max(dist - cel.dot(_zu), 1e-6);
    o.px = t * cel.dot(_zx);
    o.py = t * cel.dot(_zy);
  }

  // — wejście myszy w trybie orbity (warstwa DOM nad kanwą strony)
  let wejscie = null;
  function podlaczWejscie(el, { klik = () => {} } = {}) {
    let drag = null;
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    el.addEventListener('pointerdown', (e) => {
      if (trybKamery !== 'orbita' || !api.wejscieAktywne) return;
      drag = { x: e.clientX, y: e.clientY, az: orb.az, el: orb.el, px: orb.px, py: orb.py, pan: e.button !== 0 || e.shiftKey, ruch: 0 };
      el.setPointerCapture(e.pointerId);
    });
    el.addEventListener('pointermove', (e) => {
      if (!drag) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      drag.ruch = Math.max(drag.ruch, Math.hypot(dx, dy));
      if (drag.pan) {
        const k = 2 * Math.tan(kam.fov * DEG / 2) * orb.dist / innerHeight;
        orb.px = drag.px - dx * k; orb.py = drag.py + dy * k;
      } else {
        const k = Math.min(0.0045 * Math.min(1, orb.dist - 0.95), 0.012 * (orb.dist - 1));
        orb.az = drag.az - dx * k;
        orb.el = Math.max(-1.5, Math.min(1.5, drag.el + dy * k));
      }
    });
    el.addEventListener('pointerup', (e) => {
      const d = drag;
      drag = null;
      if (d && !d.pan && d.ruch < 5) klik(kierunekPod(e.clientX, e.clientY), e);
    });
    el.addEventListener('wheel', (e) => {
      e.preventDefault();
      if (trybKamery !== 'orbita' || !api.wejscieAktywne) return;
      zoomOrbity(Math.max(PLANETA.odlMin, Math.min(PLANETA.odlMax, 1 + (orb.dist - 1) * Math.exp(e.deltaY * 0.0012))));
    }, { passive: false });
    wejscie = el;
  }

  // — znacznik cytadeli: pozycja (świat, R) albo null; stały rozmiar na ekranie
  const znak = { pos: null, moc: 1 };
  function krokZnacznika() {
    if (!znak.pos) { znacznik.visible = false; return; }
    znacznik.visible = true;
    znacznik.position.copy(znak.pos);
    const d = znak.pos.distanceTo(kam.position);
    const s = d * 2 * Math.tan(kam.fov * DEG / 2) * Z.px / Math.max(1, innerHeight);
    znacznik.scale.set(s, s, 1);
    uZnak.value = znak.moc;
    znacznik.updateMatrixWorld();
  }

  // — klatka
  const stat = { klatki: 0, renderMs: 0, okna: 0 };
  function klatka(dt) {
    ustawKamere();
    body.patches.enabled = true;
    body.setWeather(true, 1);
    body.step(dt, { spin: 0, cloudSpin: 0, lavaRate: 1 });
    body.mesh.updateMatrixWorld(true);
    body.setSun(slonce);
    body.setCamera(kam);
    body.uniforms.uGnLava.value.x = 0;
    body.setCloudMode('volume');
    if (body.aurora) body.aurora.visible = true;
    body.setAtmosphere(true);
    if (body.updatePatches(kierunkiKadru(), dt, false, fokus())) stat.okna++;
    slad.klatka(slonce);
    krokZnacznika();
    const t1 = performance.now();
    pipeline.render();
    stat.renderMs = performance.now() - t1;
    stat.klatki++;
  }

  /** Rozgrzewka: materiały planety, ślad i znacznik widoczne na czas kompilacji w celu passa. */
  async function rozgrzej() {
    const t0 = performance.now();
    kameraOrbity();
    body.mesh.updateMatrixWorld(true);
    if (body.clouds) body.clouds.visible = true;
    if (body.cloudVol) body.cloudVol.visible = true;
    body.plume.visible = true;
    slad.ustaw([1, 0, 0], 4);
    slad.pokaz(true);
    znacznik.visible = true;
    if (renderer.info.calls === 0) renderer.info.calls = 1;
    const poprz = renderer.getRenderTarget();
    try {
      renderer.setRenderTarget(scenePass.renderTarget);
      await compileAsyncNaCelu(renderer, scena, kam);
    } finally { renderer.setRenderTarget(poprz); }
    body.plume.visible = false;
    slad.pokaz(false);
    znacznik.visible = false;
    czasy.rozgrzewkaMs = Math.round(performance.now() - t0);
  }

  // — podpowiedzi miejsc (raz, z danych spływu)
  const tK = performance.now();
  const kandydaci = poLocie ? [] : kandydaciMiejsc(baked.drainage, { ocenMiejsce: (dir) => describePlace(baked, dir) });
  czasy.kandydaciMs = Math.round(performance.now() - tK);

  /**
   * Szacunek pamięci GPU planety [MB]: cele renderu i tekstury danych znalezione w wyniku wypieku, oknach pod kamerą,
   * pogodzie i regionie (szerokość × wysokość × bajty formatu × warstwy, mipmapy × 4/3) + ślad miasta.
   */
  function pamiec() {
    const widziane = new Set();
    let bajty = 0;
    const bpp = (t) => {
      const kan = { [THREE.RedFormat]: 1, [THREE.RGFormat]: 2, [THREE.RGBAFormat]: 4, [THREE.RedIntegerFormat]: 1, [THREE.RGBAIntegerFormat]: 4 }[t.format] ?? 4;
      const na = { [THREE.UnsignedByteType]: 1, [THREE.ByteType]: 1, [THREE.HalfFloatType]: 2, [THREE.FloatType]: 4, [THREE.UnsignedShortType]: 2, [THREE.ShortType]: 2, [THREE.IntType]: 4, [THREE.UnsignedIntType]: 4 }[t.type] ?? 1;
      return kan * na;
    };
    const tekstura = (t) => {
      if (!t || widziane.has(t)) return;
      widziane.add(t);
      const w = t.image?.width || t.width || 0, h = t.image?.height || t.height || 0, d = t.image?.depth || t.depth || 1;
      if (!w || !h) return;
      bajty += w * h * d * bpp(t) * (t.generateMipmaps || t.mipmaps?.length > 1 ? 4 / 3 : 1);
    };
    const szukaj = (o, gl) => {
      if (!o || typeof o !== 'object' || widziane.has(o) || gl > 5) return;
      if (o.isTexture) { tekstura(o); return; }
      widziane.add(o);
      if (o.isRenderTarget) {
        for (const t of o.textures || [o.texture]) tekstura(t);
        if (o.depthBuffer) bajty += o.width * o.height * 4 * (o.samples > 1 ? o.samples : 1);
        if (o.samples > 1) bajty += o.width * o.height * 8 * o.samples;
        return;
      }
      if (o.isObject3D || o.isMaterial || o.isBufferGeometry || o.isNode || ArrayBuffer.isView(o) || o instanceof ArrayBuffer || (Array.isArray(o) && o.length > 256)) return;
      for (const k of Object.keys(o)) { const v = o[k]; if (v && typeof v === 'object') szukaj(v, gl + 1); }
    };
    szukaj(baked, 0);
    szukaj(body.patches, 0);
    if (body.cloudPatches) szukaj(body.cloudPatches, 0);
    if (body.weather) szukaj(body.weather, 0);
    if (body.region) szukaj(body.region, 0);
    for (const t of slad.tex) tekstura(t);
    // cel passa planety (MSAA 4 + rozwiązany HalfFloat) — rozmiar ekranu
    const W = innerWidth * dpr, H = innerHeight * dpr;
    const pas = W * H * (8 * 4 + 4 * 4 + 8);
    return { mapyIOkna: Math.round(bajty / 1048576), passIPost: Math.round(pas / 1048576), razem: Math.round((bajty + pas) / 1048576) };
  }

  function pozaKamery() {
    const pos = kam.position.clone(), dir = new THREE.Vector3();
    kam.getWorldDirection(dir);
    const cel = trafienie(0, 0, new THREE.Vector3()) || pos.clone().add(dir.multiplyScalar(pos.length()));
    return { pos, cel, gora: new THREE.Vector3().setFromMatrixColumn(kam.matrixWorld, 1) };
  }

  czasy.startMs = Math.round(performance.now() - T0);
  const api = {
    scena, kam, pipeline, scenePass, body, baked, spec, rKm, baker, slad, znacznik, orb, lot, slonce, kandydaci, czasy, stat,
    wejscieAktywne: true,
    get trybKamery() { return trybKamery; },
    /** 'orbita' (parametry `orb`) albo 'lot' (poza `lot`). */
    ustawTrybKamery(t) { trybKamery = t === 'lot' ? 'lot' : 'orbita'; ustawKamere(); },
    ustawKamere, kameraOrbity, orbitaNaPunkt, kierunekPod, naEkran, doSwiata, podlaczWejscie, rozgrzej, klatka, pamiec,
    /** Obrót planety wokół osi biegunów [rad] (pora w miejscu — `obrotDlaPory`). */
    ustawObrot(rotY) { body.mesh.rotation.y = rotY; body.mesh.updateMatrixWorld(true); },
    /** Znacznik cytadeli: pozycja świata [R] (Vector3) albo null; moc płomienia. */
    ustawZnacznik(pos, moc = 1) { znak.pos = pos ? (znak.pos || new THREE.Vector3()).copy(pos) : null; znak.moc = moc; },
    /** Poza kamery teraz (świat): { pos, cel, gora } — kopie. */
    poza() { ustawKamere(); return pozaKamery(); },
    /** Poza z parametrów orbity (bez zmiany kamery). */
    pozaOrbity(o) {
      const zap = { ...orb };
      Object.assign(orb, o);
      kameraOrbity();
      const p = pozaKamery();
      Object.assign(orb, zap);
      ustawKamere();
      return p;
    }
  };
  return api;
}
