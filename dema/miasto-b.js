// PALMA NOVA BEZ GRY: obraz miasta rozrywki (`src/3d/miastoB/*`) na potoku Core3D gry, bez ringu, okrętu i planety. Do oglądania modeli
// i kadrów w kilka sekund zamiast całego startu gry. Zrzuty: `node scripts/webgpu/miasto-b-podglad.mjs`.
//   ?bez=laguna,podlogi — bez wybranych części   ?noc=1   ?kadr=x:7500 | punkt:x,g,h:x,g,h:fov   ?zrzut=1 — bez panelu
// Hak: window.__miastoB = { gotowe, bledy, sync, kadr(napis), noc(wl), czas(s), czekaj(n), stan() }.
import * as THREE from 'three/webgpu';
import { uniform } from 'three/tsl';
import { Core3D } from '../src/3d/core3d.js';
import { SimClock } from '../src/game/simClock.js';
import { zbudujUklad, ZIARNO_STARTU } from '../src/gra/mapaUkladu.js';
import { utworzKamere, ustawOkno } from '../src/gra/kamera.js';
import { utworzStanRenderu, podepnijGlobale, ustawKamereGlobalna } from '../src/gra/swiat.js';
import { cienCialUniforms } from '../src/3d/slonce/cienCial.js';
import { WARIANT_INSTANCJI } from '../src/3d/rozgrzewka.js';
import { planOrbity21 } from '../src/game/ringStocznia/orbita21.js';
import { utworzUkladB } from '../src/game/miastoB/uklad.js';
import { utworzRameB } from '../src/3d/miastoB/ramaB.js';
import { wczytajDaneMiasta } from '../src/gra/miastoB/stanMiasta.js';

const start = document.querySelector('#start'), panel = document.querySelector('aside'), gl = document.querySelector('#gl'), odczyt = document.querySelector('output'), args = new URLSearchParams(location.search);
const hak = window.__miastoB = { gotowe: false, bledy: [], sync: [], nr: 0, klatki: [] };
function blad(e) { const opis = String(e?.stack || e); if (hak.bledy.length < 30) hak.bledy.push(opis); start.hidden = false; start.textContent = opis; }
window.addEventListener('error', (e) => blad(e.error ?? e.message)); window.addEventListener('unhandledrejection', (e) => blad(e.reason));
const PLIKI = import.meta.glob('../src/3d/miastoB/{zestaw,laguna,podlogi,kolejka,hologramy,zielen,ruch}.js');
const CZESCI = [['zestaw', 'wczytajZestaw'], ['laguna', 'wczytajLagune'], ['podlogi', 'wczytajPodlogi'], ['kolejka', 'wczytajKolejke'], ['hologramy', 'wczytajHologramy'], ['zielen', 'wczytajZielen'], ['ruch', 'wczytajRuch']];
/** Miejsca przelotu z kontraktu i widoki projektu. */
const KADRY = { 'po rampie': 'x:1500', '6 km': 'x:6000', '7,5 km': 'x:7500', '12 km': 'x:12000', '16 km': 'x:16000', '21 km': 'x:21000', laguna: 'punkt:7600,4300,1250:15800,4950,230:50', zapadlisko: 'punkt:7500,-2150,-250:10700,1300,-820:56', park: 'punkt:15560,330,600:17850,1470,470:60', wachlarz: 'punkt:24100,-300,300:25050,1080,620:56', perla: 'punkt:5500,2500,260:6100,3350,250:50' };

async function scena() {
  const mapa = zbudujUklad(ZIARNO_STARTU, { orbity: 10 }), stan = utworzStanRenderu(mapa), kam = utworzKamere(innerWidth, innerHeight), c = stan.camera = kam.cam; podepnijGlobale(stan);
  gl.width = innerWidth; gl.height = innerHeight; window.Core3D = Core3D; Core3D.init(gl); Core3D.jedenSwiat = true;
  const rozmiar = () => { ustawOkno(kam, innerWidth, innerHeight); Core3D.resize(innerWidth, innerHeight); c.viewW = innerWidth; c.viewH = innerHeight; c.aspect = innerWidth / innerHeight; }; rozmiar(); window.addEventListener('resize', rozmiar);
  if (!(await Core3D.ready)) throw new Error('Wymagany WebGPU. ' + Core3D.gpuError); Core3D.planeShadowCatcher = false; Core3D.gpuTimerSampleEvery = 1;
  const pu = Core3D.renderer.backend.pipelineUtils, buduj = pu.createRenderPipeline; pu.createRenderPipeline = function (ro, promises) { if (!promises && hak.gotowe) hak.sync.push(ro.material?.name || ro.object.name); return buduj.call(this, ro, promises); };
  Core3D.renderer.backend.device.addEventListener('uncapturederror', (e) => blad(e.error.message));

  // ── Miasto na ringu Ziemi, początek sceny blisko oka ──
  const plan = planOrbity21({ x: 0, y: 0, R: 6371000 }, { x: 6.2e7, y: 2.6e7 }, { dlugosc: 1, gruboscBramy: 1, odRingu: 0, polowaObrysu: 1 }), dane = await wczytajDaneMiasta(), U = utworzUkladB({ orbita: plan.orbita, dane: dane.dane, mapy: dane.mapy, srodekRingu: plan.srodek, poczatek: plan.srodek }), W = utworzRameB(U), L = new THREE.Vector3(-.42, .50, .756).normalize(), C = Math.cos(U.kurs0), T = Math.sin(U.kurs0);
  W.slonce.value.copy(L); const slonce = uniform(new THREE.Vector3(L.x * C - L.y * T, L.x * T + L.y * C, L.z)), ring = new THREE.Group(), grupa = new THREE.Group(); ring.name = 'RingStocznia'; grupa.name = 'RingStocznia:B'; ring.position.set(plan.srodek.x, plan.srodek.y, 0); grupa.position.set(U.zero.x, U.zero.y, 0); grupa.rotation.z = U.kurs0; ring.add(grupa); Core3D.scene.add(ring); ring.updateMatrixWorld(true);
  const czesci = [], bez = (args.get('bez') ?? '').split(','), ctx = { Core3D, okno: { W: innerWidth, H: innerHeight }, kam, zglos: (s) => hak.bledy.push(s), miastoB: { ekrany: [], czesci } };      // jak klej gry: hologramy biorą stąd ekrany zestawu
  for (const [plik, f] of CZESCI) {
    const wez = PLIKI[`../src/3d/miastoB/${plik}.js`]; if (!wez || bez.includes(plik)) continue; start.textContent = `Palma Nova / ${plik}…`;
    try { const m = await wez(), O = await m[f]({ uklad: U, slonce, ctx, W }); if (!O) continue; for (const s of O.siatki) { s.visible = false; s.updateMatrix(); s.matrixAutoUpdate = false; grupa.add(s); } for (const k of O.kroki ?? []) Core3D.addFxStep(k); if (O.siatki.length) Core3D.warmup.add({ name: 'Palma Nova: ' + plik, objects: () => O.siatki, ortho: false, variant: WARIANT_INSTANCJI }); czesci.push({ id: plik, O, wl: true }); if (O.ekrany) ctx.miastoB.ekrany.push(...O.ekrany); } catch (e) { hak.bledy.push(`${plik}: ${e?.stack ?? e}`); }
  }
  // kanał: dno i mury, żeby miasto nie wisiało w próżni
  const mur = new THREE.MeshBasicNodeMaterial({ color: 0x2a2f36 }), piasek = new THREE.MeshBasicNodeMaterial({ color: 0x6e6147 }), pudlo = (x, y, z, sx, sy, sz, m) => { const q = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), m); q.position.set(x, y, z); q.frustumCulled = false; grupa.add(q); }; pudlo(0, 0, -2110, 90000, 3080, 40, mur); pudlo(0, 3800, -1200, 90000, 4400, 1800, piasek); pudlo(-25400, -1840, -1270, 24200, 600, 1660, piasek); pudlo(11525, -1840, -1270, 29950, 600, 1660, piasek);      // przerwa na Zapadlisko z oboma bastionami grupa.updateMatrixWorld(true);

  // ── Kadr ──
  const oko = { x: 0, y: 0, z: 0, px: 0, g: 0, h: 0 }, widok = { przod: [1, 0, 0], fov: 50, aspect: 16 / 9, wiersze: 1080, gotowe: false, noc: 0, odleglosc: 0 }, a = {}, b = {}, p = {}, up = new THREE.Vector3(0, 0, 1), mat = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), cel = new THREE.Vector3(); let noc = args.get('noc') === '1', stalyCzas = null, yaw = 0, pitch = 0;
  const { wlaczony, slonce: sU, cialo: [b0], atm: [a0], zasieg: [z0], poswiata: pU, poswiataBarwa: qU } = cienCialUniforms; Object.defineProperty(wlaczony, 'value', { get: () => (noc ? 1 : 0), set() {} });
  for (const [u, w] of [[sU, () => [slonce.value.x * 1.5e11, slonce.value.y * 1.5e11, slonce.value.z * 1.5e11, 7e8]], [b0, () => (noc ? [slonce.value.x * 1e7, slonce.value.y * 1e7, slonce.value.z * 1e7, 7e6] : [0, 0, 0, 0])], [a0, () => [0, 1, 1, 1]], [pU, () => [plan.srodek.x - c.position.x, plan.srodek.y - c.position.y, -c.position.z, 6371000]], [qU, () => (noc ? [.012, .016, .022] : [.34, .44, .58])]]) { const V = u.value, set = Object.getPrototypeOf(V).set; V.set = function () { return set.apply(this, w()); }; } { const V = z0.value, set = Object.getPrototypeOf(V).set; V.set = function () { return set.call(this, 1e30, 2e30); }; }
  hak.noc = (wl) => { noc = !!wl; for (const u of [sU, b0, a0, z0, pU, qU]) u.value.set(0, 0, 0, 0); W.noc.value = noc ? 1 : 0; };
  hak.kadr = (napis) => {
    const [rodzaj, ...r] = napis.split(':'); yaw = pitch = 0; hak.napis = napis;
    if (rodzaj === 'x') { const x = Number(r[0]), kat = Number(r[1] ?? 22) * Math.PI / 180, d = Number(r[2] ?? 3654); U.rama(x, -2160, 419, a); widok.przod = [Math.cos(kat) * Math.cos(a.kat), Math.cos(kat) * Math.sin(a.kat), -Math.sin(kat)]; oko.x = a.x - widok.przod[0] * d; oko.y = a.y - widok.przod[1] * d; oko.z = a.z + 266 - widok.przod[2] * d; widok.fov = 50; }
    else { const A = r[0].split(',').map(Number), B = r[1].split(',').map(Number); U.rama(...A, a); U.rama(...B, b); const f = [b.x - a.x, b.y - a.y, b.z - a.z], l = Math.hypot(...f); widok.przod = f.map((x) => x / l); Object.assign(oko, { x: a.x, y: a.y, z: a.z }); widok.fov = Number(r[2] ?? 50); }
  };
  function kamera() {
    const f = widok.przod, k0 = Math.atan2(f[1], f[0]) + yaw, e = Math.max(-1.5, Math.min(1.5, Math.asin(f[2]) + pitch)); if (yaw || pitch) { widok.przod = [Math.cos(e) * Math.cos(k0), Math.cos(e) * Math.sin(k0), Math.sin(e)]; yaw = pitch = 0; } const F = widok.przod;
    v.set(oko.x, oko.y, oko.z).applyMatrix4(grupa.matrixWorld); cel.set(oko.x + F[0] * 1000, oko.y + F[1] * 1000, oko.z + F[2] * 1000).applyMatrix4(grupa.matrixWorld); mat.lookAt(v, cel, up); q.setFromRotationMatrix(mat);
    c.fov = widok.fov; c.quaternion.x = q.x; c.quaternion.y = q.y; c.quaternion.z = q.z; c.quaternion.w = q.w; c.position.x = v.x; c.position.y = v.y; c.position.z = v.z; for (let i = 0; i < 3; i++) { c.prawo[i] = mat.elements[i]; c.gora[i] = mat.elements[i + 4]; c.przod[i] = -mat.elements[i + 8]; }
    cel.toArray(c.cel); c.x = cel.x; c.y = -cel.y; c.odleglosc = 1000; c.zoom = c.pxNaJednostke = innerHeight / (2000 * Math.tan(c.fov * Math.PI / 360)); c.near = 5; c.far = 4e6; stan.ship.x = stan.ship.pos.x = stan.playerPose.x = c.x; stan.ship.y = stan.ship.pos.y = stan.playerPose.y = c.y;
  }
  function klatka(now, gotowe = true) {
    const t0 = performance.now(); ruch(now); kamera(); ustawKamereGlobalna(stan, c, now); Core3D.syncCamera(c); SimClock.beginRender(1, 1 / 60, false);
    W.oko.value.set(oko.x, oko.y, oko.z); U.zRamy(oko.x, oko.y, oko.z, p); oko.px = p.x; oko.g = p.g; oko.h = p.h; const czas = stalyCzas ?? now / 1000; W.czas.value = czas % 3600; W.noc.value = widok.noc = noc ? 1 : 0; widok.aspect = innerWidth / innerHeight; widok.wiersze = innerHeight * (Core3D.pxScale || 1); widok.gotowe = gotowe;
    hak.cpu = {}; for (const q_ of czesci) { const t = performance.now(); widok.gotowe = gotowe && q_.wl; try { q_.O.klatka(oko, czas, widok); } catch (e) { q_.wl = false; hak.bledy.push(`${q_.id}: ${e?.stack ?? e}`); } hak.cpu[q_.id] = performance.now() - t; }
    Core3D.render(); hak.cpuMs = performance.now() - t0; hak.nr++; for (let i = hak.klatki.length - 1; i >= 0; i--) if (--hak.klatki[i].n <= 0) hak.klatki.splice(i, 1)[0].ok();
    if (!panel.hidden && hak.nr % 20 === 0) odczyt.textContent = `x ${oko.px.toFixed(0)}  g ${oko.g.toFixed(0)}  h ${oko.h.toFixed(0)}\nGPU ${(Core3D.gpuFrameMs || 0).toFixed(2)} ms  CPU ${hak.cpuMs.toFixed(1)} ms\n` + czesci.map((x) => `${x.id}: ${(x.O.stan.trojkaty / 1e3).toFixed(0)} tys. tr., ${x.O.stan.rysunki} rys., ${hak.cpu[x.id].toFixed(2)} ms`).join('\n') + (hak.bledy.length ? `\nbłędy: ${hak.bledy.length}` : '');
  }
  // ── Sterowanie: przeciąganie obraca, WSAD + R / F lecą, Shift szybciej ──
  const klaw = new Set(); let bylo = 0; window.addEventListener('keydown', (e) => { klaw.add(e.code); if (e.code === 'KeyH') panel.hidden = !panel.hidden; }); window.addEventListener('keyup', (e) => klaw.delete(e.code)); gl.oncontextmenu = (e) => e.preventDefault(); gl.onpointerdown = (e) => gl.setPointerCapture(e.pointerId); gl.onpointermove = (e) => { if (e.buttons) { yaw -= e.movementX * .0022; pitch -= e.movementY * .0022; } };
  function ruch(now) { const dt = Math.min(.05, (now - bylo) / 1000); bylo = now; if (!klaw.size) return; const s = (klaw.has('ShiftLeft') ? 2600 : 480) * dt, f = widok.przod, l = Math.hypot(f[0], f[1]) || 1, i = (+klaw.has('KeyW') - +klaw.has('KeyS')) * s, j = (+klaw.has('KeyD') - +klaw.has('KeyA')) * s, k = (+klaw.has('KeyR') - +klaw.has('KeyF')) * s; oko.x += f[0] * i + f[1] / l * j; oko.y += f[1] * i - f[0] / l * j; oko.z += f[2] * i + k; }
  const przycisk = (gdzie, tekst, fn) => { const x = document.createElement('button'); x.textContent = tekst; x.onclick = fn; document.getElementById(gdzie).append(x); }; for (const [n, k] of Object.entries(KADRY)) przycisk('kadry', n, () => hak.kadr(k)); przycisk('opcje', 'dzień / noc', () => hak.noc(!noc)); for (const x of czesci) przycisk('opcje', x.id, () => { x.wl = !x.wl; });
  Object.assign(hak, { czas: (s) => { stalyCzas = s; }, czekaj: (n) => new Promise((ok) => hak.klatki.push({ n, ok })), czesc: (id, wl) => { const x = czesci.find((y) => y.id === id); if (x) x.wl = wl; }, stan: () => ({ napis: hak.napis, noc, gpu: Core3D.gpuFrameMs, cpu: { ...hak.cpu }, czesci: czesci.map((x) => ({ id: x.id, wl: x.wl, stan: { ...x.O.stan } })), bledy: [...hak.bledy], sync: [...hak.sync] }), kadry: KADRY });
  hak.kadr(args.get('kadr') ?? 'x:1500'); hak.noc(noc); start.textContent = 'Palma Nova / rozgrzewka…'; klatka(performance.now(), false); await Core3D.warmup.flush({ timeoutMs: 60000 });
  const petla = (now) => { klatka(now); requestAnimationFrame(petla); }; requestAnimationFrame(petla); await hak.czekaj(20); hak.gotowe = true; start.hidden = hak.bledy.length === 0; panel.hidden = args.has('zrzut'); if (hak.bledy.length) { start.hidden = true; }
}
scena().catch(blad);
