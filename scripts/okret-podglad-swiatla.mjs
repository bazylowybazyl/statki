// OKRĘT W ŚWIETLE GRY BEZ GRY I BEZ KARTY: prawdziwe płyty modelu i prawdziwy WGSL kadłuba liczone na procesorze.
//   node scripts/okret-podglad-swiatla.mjs [okret=supercapital-mars] [sceny=bitwa,cien,brama,kanal,noc,miasto] [stany=dawne,nowe] [szer=960] [katalog=.tmp/okret-podglad]
// Sceny: `bitwa` — trafienia rakiet i pociski przy burcie odwróconej od Słońca, `cien` — to samo w cieniu planety z lampami okrętu, `brama`, `kanal`
// i `noc` — okręt przy ringu Terra Novy nad Ziemią ze światłem z wypieku (`pole-swiatla-21.bin`), `kanalnoc`, `wlotnoc` (przed bramą), `dok` (uchwyty D01), `miasto` — nisko
// nad nocnym miastem, od spodu. Opcje: `moc=2.2` (lampy ringu), `pary=0.5` (oprawy obok okrętu), `miastoMoc=4.5`, `odbite=0.15` (Słońce odbite od ringu) — strojenie bez zmiany kodu.
// Różnica wobec gry: bez mapy otoczenia (ciemna burta w Słońcu jest tu czarna, w grze ma odbicia nieba), bez wież, belek, dysz i efektów, a cień brył
// ringu to cały okręt naraz (`cienRinguCpu` w jego środku). Cień własny kadłuba liczy się z tych samych trójkątów. Wypisuje średnią jasność kadłuba.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import * as THREE from 'three/webgpu';
import { atrapaGpu } from '../tests/helpers/atrapaGpu.mjs';
import { daneModelu } from '../tests/helpers/aiScena.mjs';
import { GGX, probnik3D } from '../tests/helpers/pikselKadluba.mjs';
import { opisTekstury, probnikTekstury, tlumaczRysunek } from '../tests/helpers/wgslPiksel.mjs';
import { naPng } from './miasto-b/rysownik.mjs';
import { wariantRzadki } from '../src/okrety-szkielet/scena.js';
import { POZA_FLOAT } from '../src/okrety-szkielet/plyty/plyty.js';
import { wartosciDrgan } from '../src/3d/okretySzkielet/drganiaTSL.js';
import { PartiePlyt, ZasobyPlyt } from '../src/3d/okretySzkielet/partia.js';
import { GridLighting, LightGrid } from '../src/3d/fx/lightGrid.js';
import { cienCialUniforms as C, STAN_CIENIA } from '../src/3d/slonce/cienCial.js';
import { krokSwiatel } from '../src/3d/okretySzkielet/swiatlaWlasne.js';
import { ZRODLA } from '../src/3d/swiatloZrodel.js';
import { ustawPlanPola, ustawPoleRingu, wczytajPoleRingu } from '../src/3d/ringStocznia/poleSwiatla21.js';
import { cienPortu21, cienRinguCpu } from '../src/3d/ringStocznia/cienPortu21.js';
import { POLE_RINGU } from '../src/3d/ringStocznia/poleSwiatla21.js';
import { SWIATLO_KADLUBA, ustawSwiatloDoku } from '../src/3d/okretySzkielet/swiatloKadluba.js';
import { ustawSwiatloKanalu } from '../src/3d/swiatloKanalu.js';
import { stanowiskaR01, zDoku } from '../src/okrety-szkielet/dok/stanowiska.js';

const arg = Object.fromEntries(process.argv.slice(2).map((a) => a.split('=')));
const klucz = arg.okret ?? 'supercapital-mars', SCENY = (arg.sceny ?? 'bitwa,cien,brama,kanal,noc').split(','), STANY = (arg.stany ?? 'dawne,nowe').split(','), W = Number(arg.szer ?? 960), H = Math.round(W * 9 / 16), katalog = arg.katalog ?? '.tmp/okret-podglad';
mkdirSync(katalog, { recursive: true });
if (arg.moc) POLE_RINGU.mocOpraw.value = Number(arg.moc); if (arg.pary) SWIATLO_KADLUBA.lampyPary.value = Number(arg.pary); if (arg.miastoMoc) POLE_RINGU.mocMiasta.value = Number(arg.miastoMoc); if (arg.odbite) POLE_RINGU.odbite.value = Number(arg.odbite); if (arg.nasycenie) POLE_RINGU.nasycenie.value = Number(arg.nasycenie);

// ── okręt ────────────────────────────────────────────────────────────────────────────────────────────────────────────
const t0 = performance.now(), d = wariantRzadki(await daneModelu(klucz)), A = atrapaGpu({ szer: W, wys: H }), renderer = new THREE.WebGPURenderer({ canvas: A.kanwa, device: A.device, context: A.kontekst }), grid = new LightGrid();
renderer.lighting = new GridLighting(grid); renderer.outputColorSpace = THREE.LinearSRGBColorSpace; await renderer.init();
const zasoby = new ZasobyPlyt({ obiekty: 2 * d.M.n, wektoryPbr: 2048, nowyWyglad: true }), okret = new PartiePlyt(zasoby, d, wartosciDrgan(), null, { faza: false });
for (let o = 0; o < d.M.n; o++) for (const k of [0, 5, 10]) okret.poza[o * POZA_FLOAT + k] = 1;
okret.zasilanie?.ustaw({}, 1);
const scena = new THREE.Scene(), kamera = new THREE.PerspectiveCamera(50, W / H, 10, 60000), sun = new THREE.DirectionalLight(new THREE.Color(1, 0.88, 0.72), 1.45);
const wRingu = new THREE.PerspectiveCamera(); kamera.up.set(0, 0, 1); sun.castShadow = true; scena.add(sun, sun.target, okret.grupa);
const siatka = okret.siatki[0]; siatka.frustumCulled = false; for (const m of okret.grupa.children) if (m !== siatka) m.visible = false;
let ro = null; const rysuj = renderer.backend.draw; renderer.backend.draw = function (o, i) { if (o.object === siatka) ro = o; return rysuj.call(this, o, i); };
console.log(`${klucz}: ${siatka.geometry.index ? siatka.geometry.index.count / 3 : siatka.geometry.attributes.position.count / 3} trójkątów, wczytany w ${((performance.now() - t0) / 1000).toFixed(1)} s`);

// ── wierzchołki i piksele ───────────────────────────────────────────────────────────────────────────────────────────
let VS = null, FS = null, OV = null, OF = null, uniformy = null;
function zlacz() {
  const st = ro.getNodeBuilderState(), G = [new Float64Array(4), new Float64Array(4)];
  // funkcje spoza `main` z wektorem na wejściu (szum brudu, zwój warpa w atmosferze) dają zero: same płaskie barwy płyt
  const szum = Object.fromEntries([...(st.fragmentShader + st.vertexShader).matchAll(/^fn (?!main|tsl_)(\w+)/gm)].map((m) => [m[1], () => 0]));
  VS = tlumaczRysunek(st.vertexShader, { galezie: true, funkcje: szum }); FS = tlumaczRysunek(st.fragmentShader, { galezie: true, funkcje: { ...szum, ...GGX } });
  OV = { g: G[0], uniformy: {}, bufory: {}, tekstury: {} }; OF = { g: G[1], uniformy: {}, bufory: {}, tekstury: {} }; uniformy = [];
  for (const g of ro.getBindings()) for (const b of g.bindings) {
    if (b.uniforms) for (const x of b.uniforms) uniformy.push(x);
    else if (b.isSampledTexture) {
      const t = b.texture;
      [OV, OF].forEach((O, i) => { O.tekstury[b.name] = t.isData3DTexture ? probnik3D(t, G[i]) : t === planMiasta?.obraz ? probnikTekstury(planMiasta.opis, G[i]) : t.isDataTexture && t.image?.data ? probnikTekstury(opisTekstury(t), G[i]) : { load() { G[i].fill(0); }, lod() { G[i].fill(0); }, grad() { G[i].fill(0); } }; });
    } else if (b.isStorageBuffer || b.isUniformBuffer) { const n = b.nodeUniform.name, a = b.nodeUniform.value.array ?? b.nodeUniform.value; OV.bufory[n] = OF.bufory[n] = a; }
  }
  for (const O of [OV, OF]) { O.bufory.fxGridIndex = grid.index; O.bufory.fxGridLights = grid.lights; }
}
/** Wartości uniformów tej klatki jako zwykłe obiekty (getter na każdy piksel byłby kilka razy wolniejszy). */
function migawka() {
  const U = {};
  for (const x of uniformy) { const v = x.getValue(); U[x.name] = v?.elements ? { elements: Float64Array.from(v.elements) } : typeof v === 'number' ? v : { x: v.x ?? v.r, y: v.y ?? v.g, z: v.z ?? v.b, w: v.w }; }
  return U;
}
function wierzcholki(U) {
  const g = siatka.geometry, n = g.attributes.position.count, wy = new Float32Array(n * VS.rozmiarWy), I = new Float64Array(VS.rozmiarWe), w = new Float64Array(VS.rozmiarWy), we = VS.wejscia.map((q) => ({ ...q, a: g.attributes[q.nazwa] }));
  OV.uniformy = U;
  for (let i = 0; i < n; i++) {
    for (const q of we) { if (q.wbudowane === 'vertex_index') I[q.od] = i; else if (q.a) for (let k = 0; k < q.n; k++) I[q.od + k] = k < q.a.itemSize ? q.a.getComponent(i, k) : k === 3 ? 1 : 0; }
    VS.f(I, OV, w); wy.set(w, i * VS.rozmiarWy);
  }
  return wy;
}
/** Bufor głębi i numer trójkąta na piksel: `rzut(i, out)` → x, y [px], głębia (rosnąco), 1/w. */
function raster(szer, wys, rzut) {
  const g = siatka.geometry, ix = g.index?.array, n = (ix ? ix.length : g.attributes.position.count) / 3 | 0, gl = new Float32Array(szer * wys).fill(Infinity), nr = new Int32Array(szer * wys).fill(-1), P = [new Float64Array(4), new Float64Array(4), new Float64Array(4)];
  for (let t = 0; t < n; t++) {
    let zle = false;
    for (let k = 0; k < 3; k++) if (!rzut(ix ? ix[3 * t + k] : 3 * t + k, P[k])) { zle = true; break; }
    if (zle) continue;
    const [a, b, c] = P, D = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]); if (Math.abs(D) < 1e-9) continue;
    const x0 = Math.max(0, Math.ceil(Math.min(a[0], b[0], c[0]) - 0.5)), x1 = Math.min(szer - 1, Math.floor(Math.max(a[0], b[0], c[0]) - 0.5)), y0 = Math.max(0, Math.ceil(Math.min(a[1], b[1], c[1]) - 0.5)), y1 = Math.min(wys - 1, Math.floor(Math.max(a[1], b[1], c[1]) - 0.5));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const u = x + 0.5, v = y + 0.5, l1 = ((u - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (v - a[1])) / D, l2 = ((b[0] - a[0]) * (v - a[1]) - (u - a[0]) * (b[1] - a[1])) / D, l0 = 1 - l1 - l2;
      if (l0 < 0 || l1 < 0 || l2 < 0) continue;
      const z = l0 * a[2] + l1 * b[2] + l2 * c[2], i = y * szer + x; if (z < gl[i]) { gl[i] = z; nr[i] = t; }
    }
  }
  return { gl, nr };
}

// ── ring ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
let ring = null, planMiasta = null;
/** Mipmapy planu miasta na procesorze: karta liczy je sama. */
function poziomy(t) {
  const P = [{ data: t.image.data, width: t.image.width, height: t.image.height }];
  while (P.at(-1).width > 1 && P.at(-1).height > 1) {
    const { data: a, width: w, height: h } = P.at(-1), W2 = w >> 1, H2 = h >> 1, d = new Uint8Array(W2 * H2 * 4);
    for (let y = 0; y < H2; y++) for (let x = 0; x < W2; x++) for (let k = 0; k < 4; k++) { const i = 4 * (2 * y * w + 2 * x) + k; d[4 * (y * W2 + x) + k] = (a[i] + a[i + 4] + a[i + 4 * w] + a[i + 4 * w + 4] + 2) >> 2; }
    P.push({ data: d, width: W2, height: H2 });
  }
  return { obraz: t, opis: { poziomy: P, kan: 4, polowki: false, powtarza: true, liniowo: true, aniso: 1 } };
}
async function otworzRing() {
  if (ring) return ring;
  const [{ ukladStoczni }, { zbudujDuzyUklad }, { wejscieStoczni }, { lukBramy21, najblizszaBrama21 }, { rozwiniecie21 }] = await Promise.all([import('../src/game/ringStocznia/ukladStoczni.js'), import('../src/gra/duzyUklad.js'), import('../src/gra/stocznia/stanStoczni.js'), import('../src/game/ringStocznia/bramy21.js'), import('../src/game/ringStocznia/dzielnice21.js')]);
  const uk = ukladStoczni(wejscieStoczni(zbudujDuzyUklad(0), [], 'C')), o = uk.droga.orbita, plik = 'assets/terra-nova/pole-swiatla-21.bin';
  if (!existsSync(plik)) throw new Error('Brak ' + plik + ': node scripts/ring21-pole-swiatla.mjs');
  await wczytajPoleRingu(new Uint8Array(readFileSync(plik)), { zostaw: true });
  const siec = globalThis.fetch; globalThis.fetch = async (u) => new Response(readFileSync(u));
  const { mapa } = await (await import('../src/3d/ringStocznia/daneDzielnic21.js')).wczytajDzielnice21(); globalThis.fetch = siec;
  ustawPlanPola(mapa); planMiasta = poziomy(mapa);
  return ring = { uk, o, u: rozwiniecie21(o), c: uk.srodekRingu, P: cienPortu21({ uklad: uk }), brama: lukBramy21(o, najblizszaBrama21(o, -9.5 * o.krok)) };
}

// ── sceny: miejsce, kurs, Słońce, oko (azymut od rufy, kąt od pionu, odległość), światła siatki ─────────────────────────────────────
const rak = (x, y, z, k = 1) => [x, y, z, 960, 6 * k, 4.3 * k, 2.7 * k], dl = d.obrys.x1 - d.obrys.x0, bok = d.obrys.y1;
const SALWA = [rak(0.18 * dl, -bok - 60, 30, 0.9), rak(-0.05 * dl, -bok - 90, -20, 0.35), rak(-0.24 * dl, -bok - 40, 60, 0.2), [0.32 * dl, -bok - 150, 120, 210, 1.4, 0.35, 0.18], [-0.15 * dl, -bok - 200, 90, 210, 1.4, 0.35, 0.18], [0.05 * dl, -bok - 220, 40, 520, 0.9, 3, 6]];
const OPIS = {
  bitwa: { slonce: [0.25, 0.62, 0.74], oko: [62, 72, 0.8], swiatla: SALWA },
  cien: { slonce: [0.25, 0.62, 0.74], oko: [62, 72, 0.8], swiatla: SALWA, umbra: true },
  spokoj: { slonce: [0.25, 0.62, 0.74], oko: [62, 72, 0.8], swiatla: [] },
  // `para` — oprawy żeber albo stanowiska obok okrętu (`src/gra/stocznia/modul.js`): [wysokość, rozstaw, moc]
  brama: { ring: [0, 4200, 0, 'kosmos'], oko: [24, 72, 0.85], swiatla: [], para: [1510, 892, 2.1] },
  wlot: { ring: [0, 14500, 0, 'kosmos'], oko: [24, 72, 0.85], swiatla: [], para: [1510, 892, 2.2] },
  start: { ring: [0, 16270, 0, 'kosmos'], oko: [28, 68, 0.85], swiatla: [], para: [1510, 892, .4] },
  wlotnoc: { ring: [0, 16270, 0, 'kosmos'], oko: [28, 68, 0.85], swiatla: [], para: [1510, 892, .4], umbra: true },
  dok: { dok: [6000, 0, 0], ring: true, oko: [30, 52, 0.85], swiatla: [], para: [480, 1120, 3], mnoznik: 1.75 },
  kanalnoc: { ring: [9500, 0, -300, 'kanal'], oko: [-30, 66, 0.85], swiatla: [], umbra: true },
  kanal: { ring: [9500, 0, 0, 'kanal'], oko: [28, 66, 0.85], swiatla: [] },
  noc: { ring: [0, 4200, 0, 'kosmos'], oko: [24, 72, 0.85], swiatla: [], para: [1510, 892, 2.1], umbra: true },
  miasto: { ring: [9500, -9000, 900, 'kanal'], oko: [40, 118, 0.85], swiatla: [], umbra: true },
  dzienmiasto: { ring: [9500, -9000, 900, 'kanal'], oko: [40, 118, 0.85], swiatla: [] }
};
function ustawScene(o) {
  let kurs = 0, L = o.slonce, Q = null;
  if (o.ring) {
    const { o: orb, c, P } = ring, luk = ring.brama + o.ring[0], a = orb.kat - luk / orb.r, r = orb.r + o.ring[1];
    Q = [c.x + r * Math.cos(a), c.y + r * Math.sin(a), o.ring[2]]; kurs = o.ring[3] === 'kosmos' ? a + Math.PI : a - Math.PI / 2;
    if (o.dok) { const m = stanowiskaR01(ring.uk.punkty.porty.find((q) => q.id === 'R01'))[0], w = zDoku(m, o.dok[0], o.dok[1], {}); Q = [w.x, w.y, o.dok[2]]; kurs = m.kat; }
    const s = zbudowaneSlonce(Q); L = s;
    P.ustawOko({ x: Q[0], y: Q[1], z: Q[2] }, [0, 0, -1], 1000, { x: L[0], y: L[1], z: L[2] }, 1e-3, false);
  }
  const ca = Math.cos(kurs), sa = Math.sin(kurs);
  okret.ustawRame({ pos: [0, 0, 0], sh: [0, 0, 0], R: [ca, -sa, 0, sa, ca, 0, 0, 0, 1] });
  const [az, kat, odl] = o.oko, f = kurs + Math.PI + az * Math.PI / 180, q = kat * Math.PI / 180, D = odl * dl;
  kamera.position.set(D * Math.sin(q) * Math.cos(f), D * Math.sin(q) * Math.sin(f), D * Math.cos(q)); kamera.lookAt(0, 0, 0); kamera.updateMatrixWorld();
  // oprawy w metrach od okrętu, a kanał liczy miejsce w ringu: osobna kamera w prawdziwym miejscu
  POLE_RINGU.dok.value = o.mnoznik ?? 1; POLE_RINGU.dokGdzie.value.set(-kamera.position.x, -kamera.position.y, -kamera.position.z, 2600);
  if (o.para) { const [h, bok, moc] = o.para, dol = Q[2]; ustawSwiatloDoku(kamera, 0, 0, h - dol, sa * bok, -ca * bok, moc); } else ustawSwiatloDoku();
  if (Q) { wRingu.position.set(Q[0] + kamera.position.x, Q[1] + kamera.position.y, Q[2] + kamera.position.z); wRingu.updateMatrixWorld(); ustawSwiatloKanalu(wRingu, ring.uk); } else ustawSwiatloKanalu();
  sun.position.set(...L).multiplyScalar(1000); sun.intensity = 1.45;
  C.wlaczony.value = o.umbra ? 1 : 0; C.slonce.value.set(L[0] * 1e7, L[1] * 1e7, L[2] * 1e7, 4e5); C.cialo[0].value.set(L[0] * 1e6, L[1] * 1e6, L[2] * 1e6, o.umbra ? 4e5 : 0); C.zasieg[0].value.set(1e8, 2e8);
  C.barwaSlonca.value.set(sun.color.r, sun.color.g, sun.color.b).multiplyScalar(1.45);
  STAN_CIENIA.aktywny = STAN_CIENIA.wlaczony = true; STAN_CIENIA.slonce = { x: L[0] * 1e7, y: L[1] * 1e7, z: L[2] * 1e7, R: 4e5 }; STAN_CIENIA.nWszystkich = 1; STAN_CIENIA.wszystkie[0] = { x: L[0] * 1e6, y: L[1] * 1e6, z: L[2] * 1e6, R: o.umbra ? 4e5 : 1, atm: 0, tint: [1, 1, 1] };
  scena.updateMatrixWorld(true);
  // światła walki i lampy własne; miejsce w scenie jest małe, więc cień ringu na procesorze pyta o prawdziwe
  grid.begin(0, 0);
  for (const s of o.swiatla) { const [x, y, ...reszta] = s; grid.add(x * ca - y * sa, x * sa + y * ca, ...reszta); }
  const podDachem = Q ? cienRinguCpu(...Q) : 1;
  const ob = { okret: {}, d, rama: { pos: podDachem < 0.5 ? [L[0] * -2e5, L[1] * -2e5, L[2] * -2e5] : [0, 0, 0] }, partie: okret };
  if (podDachem < 0.5) STAN_CIENIA.wszystkie[0] = { x: 0, y: 0, z: 0, R: 1e5, atm: 0, tint: [1, 1, 1] };
  krokSwiatel({ obrazy: [ob], obrazGracza: () => ob }, { grid, origin: { x: 0, y: 0 } });
  grid.build(-dl, -dl, dl, dl);
  if (Q) ustawPoleRingu(Q[0] + kamera.position.x - ring.c.x, Q[1] + kamera.position.y - ring.c.y, Q[2] + kamera.position.z, ring.o, ring.u); else ustawPoleRingu();
  return { L, podDachem };
}
/** Kierunek światła Słońca gry w miejscu na ringu: azymut prawdziwy, wysokość 49°. */
function zbudowaneSlonce([x, y]) { const l = Math.sqrt(x * x + y * y), e = 49 * Math.PI / 180; return [-x / l * Math.cos(e), -y / l * Math.cos(e), Math.sin(e)]; }

for (const nazwa of SCENY) {
  const o = OPIS[nazwa]; if (!o) throw new Error('nie ma sceny ' + nazwa); if (o.ring) await otworzRing();
  for (const stan of STANY) {
    const t1 = performance.now(); ZRODLA.nowe.value = stan === 'nowe' ? 1 : 0;
    const { L, podDachem } = ustawScene(o);
    if (stan === 'nowe' && podDachem < 0.5) sun.intensity = 0;      // cień brył ringu na całym okręcie
    if (o.ring) VS = null;      // tekstury pola mogły się podmienić
    renderer.render(scena, kamera); if (!VS) zlacz();
    const U = migawka(); sun.intensity = 0; renderer.render(scena, kamera); const bez = migawka();
    const V = wierzcholki(U), nw = VS.rozmiarWy, iw = VS.wyjscia.find((q) => q.wbudowane === 'position').od;
    const kadr = raster(W, H, (i, p) => { const k = i * nw + iw, w = V[k + 3]; if (w < 1) return false; p[0] = (V[k] / w * 0.5 + 0.5) * W; p[1] = (0.5 - V[k + 1] / w * 0.5) * H; p[2] = V[k + 2] / w; p[3] = 1 / w; return true; });
    // cień własny: ten sam kadłub widziany od Słońca
    const S = 2048, zas = 0.62 * dl, e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), Lv = new THREE.Vector3(...L).normalize(), poz = siatka.geometry.attributes.position, m = okret.grupa.matrixWorld, q = new THREE.Vector3(), O3 = new THREE.Vector3();
    e1.set(0, 0, 1).cross(Lv).normalize(); e2.copy(Lv).cross(e1);
    const naMape = (p, out) => { out[0] = (p.dot(e1) / zas * 0.5 + 0.5) * S; out[1] = (p.dot(e2) / zas * 0.5 + 0.5) * S; out[2] = -p.dot(Lv); return true; };
    const mapa = raster(S, S, (i, out) => naMape(q.fromBufferAttribute(poz, i).applyMatrix4(m), out));
    // piksele
    const rgb = new Float32Array(W * H * 3), I = new Float64Array(FS.rozmiarWe), wy = new Float64Array(FS.rozmiarWy + 4), zera = new Float64Array(FS.pochodne), R = { v: new Float64Array(FS.pochodne), dx: zera, dy: zera }, ix = siatka.geometry.index?.array;
    const we = FS.wejscia.map((s) => ({ ...s, z: VS.wyjscia.find((x) => x.nazwa === s.nazwa)?.od ?? -1 })), P = [0, 1, 2].map(() => new Float64Array(4)), sm = new Float64Array(3);
    let suma = 0, ile = 0, czarne = 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x, t = kadr.nr[i]; if (t < 0) continue;
      const tr = [0, 1, 2].map((k) => (ix ? ix[3 * t + k] : 3 * t + k));
      tr.forEach((v, k) => { const a = v * nw + iw, w = V[a + 3]; P[k][0] = (V[a] / w * 0.5 + 0.5) * W; P[k][1] = (0.5 - V[a + 1] / w * 0.5) * H; P[k][3] = 1 / w; });
      const [a, b, c] = P, D = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]), l1 = ((x + 0.5 - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (y + 0.5 - a[1])) / D * b[3], l2 = ((b[0] - a[0]) * (y + 0.5 - a[1]) - (x + 0.5 - a[0]) * (b[1] - a[1])) / D * c[3], l0 = (1 - l1 / b[3] - l2 / c[3]) * a[3], s = l0 + l1 + l2;
      for (const v of we) for (let k = 0; k < v.n; k++) I[v.od + k] = v.wbudowane === 'front_facing' ? 1 : v.z < 0 ? 0 : (V[tr[0] * nw + v.z + k] * l0 + V[tr[1] * nw + v.z + k] * l1 + V[tr[2] * nw + v.z + k] * l2) / s;
      q.set(0, 0, 0); tr.forEach((v, k) => q.addScaledVector(O3.fromBufferAttribute(poz, v), [l0, l1, l2][k] / s)); q.applyMatrix4(m).addScaledVector(Lv, 3); naMape(q, sm);
      const u = Math.floor(sm[0]), v = Math.floor(sm[1]), wCieniu = u >= 0 && v >= 0 && u < S && v < S && mapa.gl[v * S + u] < sm[2] - 1.5;
      OF.uniformy = wCieniu ? bez : U;
      if (FS.pochodne) FS.f(I, OF, wy, R);
      FS.f(I, OF, wy, R);
      const j = wy[0] * 0.2126 + wy[1] * 0.7152 + wy[2] * 0.0722; if (!Number.isFinite(j)) throw new Error(`nieliczba w pikselu ${x}, ${y}`);
      rgb[3 * i] = wy[0]; rgb[3 * i + 1] = wy[1]; rgb[3 * i + 2] = wy[2]; suma += j; ile++; if (j < 0.02) czarne++;
    }
    writeFileSync(`${katalog}/${klucz}-${nazwa}-${stan}.png`, naPng(rgb, W, H, { swiecenie: 0.35 }));
    console.log(`${nazwa.padEnd(6)} ${stan.padEnd(5)} średnia kadłuba ${(suma / ile).toFixed(3)}, prawie czarne ${(100 * czarne / ile).toFixed(0)}%, świateł w siatce ${grid.count}, cień ringu ${podDachem.toFixed(2)}, ${((performance.now() - t1) / 1000).toFixed(1)} s`);
  }
}
process.exit(0);
