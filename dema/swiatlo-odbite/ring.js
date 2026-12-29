// DEMO: światło odbite według idTech 8 na ringu Terra Novy (Palma Nova, niewpięte). Scena jak w `dema/miasto-b.js`: części `src/3d/miastoB/*`
// na Core3D, bez okrętu, planety i reszty ringu. Kostki biorą gotowy obraz miasta (`utworzSwiatlo({ gotowe: true })`), a wynik wraca do
// materiałów przez `siatkaRingu.js`. Wszystko liczy się w RAMIE MIASTA (X lot, Y kosmos, Z góra), bo scena ma obrót ringu.
// Hak narzędzi: window.__odbite = { ready, error, bledy, ustaw({ porownanie, podzial, pora, neony, widok, tryb, kadr }), klatki(n), spokoj(), stats() }.
import * as THREE from 'three/webgpu';
import { uniform, vec4 } from 'three/tsl';
import { Core3D } from '../../src/3d/core3d.js';
import { SimClock } from '../../src/game/simClock.js';
import { zbudujUklad, ZIARNO_STARTU } from '../../src/gra/mapaUkladu.js';
import { utworzKamere, ustawOkno } from '../../src/gra/kamera.js';
import { utworzStanRenderu, podepnijGlobale, ustawKamereGlobalna } from '../../src/gra/swiat.js';
import { cienCialUniforms } from '../../src/3d/slonce/cienCial.js';
import { WARIANT_INSTANCJI } from '../../src/3d/rozgrzewka.js';
import { acesGry, linearDoSrgb } from '../../src/3d/tsl/kolorGry.js';
import { ustawSiatkeRingu } from '../../src/3d/ringStocznia/swiatloRingu.js';
import { planOrbity21 } from '../../src/game/ringStocznia/orbita21.js';
import { utworzUkladB } from '../../src/game/miastoB/uklad.js';
import { utworzRameB } from '../../src/3d/miastoB/ramaB.js';
import { wczytajDaneMiasta } from '../../src/gra/miastoB/stanMiasta.js';
import { LISTA_WIDOKOW, NS, NV, SONDY, kaskada, kula, obrotKuli, polozenie } from './siatka.js';
import { MAPA, utworzSwiatlo } from './swiatlo.js';
import { utworzSiatkeRingu } from './siatkaRingu.js';

const $ = (id) => document.getElementById(id), DEG = Math.PI / 180, gl = $('gl');
const hak = window.__odbite = { ready: false, error: null, bledy: [] };
const napis = (t) => { $('sw-kurtyna-tekst').textContent = t; };
const uwaga = (e) => { if (hak.bledy.length < 30) hak.bledy.push(String(e?.stack || e)); console.error('[światło odbite, ring]', e); };
const zglos = (e) => { hak.error ??= String(e?.stack || e); uwaga(e); napis(`Nie udało się: ${e?.message || e}`); $('sw-kurtyna').classList.remove('gotowe'); };
addEventListener('error', (e) => uwaga(e.error ?? e.message)); addEventListener('unhandledrejection', (e) => uwaga(e.reason));

const PLIKI = import.meta.glob('../../src/3d/miastoB/{zestaw,laguna,podlogi,kolejka,hologramy,zielen,ruch}.js');
const CZESCI = [['zestaw', 'wczytajZestaw'], ['laguna', 'wczytajLagune'], ['podlogi', 'wczytajPodlogi'], ['kolejka', 'wczytajKolejke'], ['hologramy', 'wczytajHologramy'], ['zielen', 'wczytajZielen'], ['ruch', 'wczytajRuch']];
/** Miejsca z projektu miasta: oko i cel w planie (x, g, h) [m], kąt widzenia. */
const KADRY = {
  zapadlisko: { nazwa: 'Zapadlisko', oko: [7500, -2150, -250], cel: [10700, 1300, -820], fov: 56 },
  laguna: { nazwa: 'Laguna', oko: [7600, 4300, 1250], cel: [15800, 4950, 230], fov: 50 },
  park: { nazwa: 'Park', oko: [15560, 330, 600], cel: [17850, 1470, 470], fov: 60 },
  wachlarz: { nazwa: 'Wachlarz', oko: [24100, -300, 300], cel: [25050, 1080, 620], fov: 56 },
  perla: { nazwa: 'Perła', oko: [5500, 2500, 260], cel: [6100, 3350, 250], fov: 50 }
};
/** Ile razy mocniej neony i okna oświetlają okolicę, niż świecą na ekranie. */
const NEONY = { slabo: 1, mocno: 3, bardzo: 8 };
const S = { porownanie: 'podzial', podzial: 0.5, pora: 'noc', neony: 'mocno', widok: 0, tryb: 'piksel', kadr: 'laguna' };
hak.KADRY = KADRY;

/** Bok kostki [m]: domy mają tu 100–700 m, więc jest większy niż w mieście na planecie. */
const bokKostki = (d) => (d < 900 ? 2 : 4);

async function start() {
  if (!('gpu' in navigator)) throw new Error('demo wymaga przeglądarki z WebGPU');
  if (new URLSearchParams(location.search).get('czysto') === '1') document.body.classList.add('sw-czysto');
  const polowa = (v) => Math.ceil(v * Math.min(Math.max(devicePixelRatio || 1, 0.5), 2) / 2);
  const swiatlo = utworzSwiatlo({ gotowe: true, maksPikseli: Math.max(polowa(innerWidth) * polowa(innerHeight), polowa(screen.width) * polowa(screen.height)) }), { U, Q } = swiatlo;
  U.cytadela.value.w = 1; U.odbicia.value = 1;

  // ------------------------------------------------------------------------------------------------ scena ringu
  napis('Core3D…');
  const mapa = zbudujUklad(ZIARNO_STARTU, { orbity: 10 }), stanGry = utworzStanRenderu(mapa), kam = utworzKamere(innerWidth, innerHeight), c = stanGry.camera = kam.cam;
  podepnijGlobale(stanGry);
  gl.width = innerWidth; gl.height = innerHeight; window.Core3D = Core3D;
  Core3D.init(gl); Core3D.jedenSwiat = true;
  const rozmiar = () => { ustawOkno(kam, innerWidth, innerHeight); Core3D.resize(innerWidth, innerHeight); c.viewW = innerWidth; c.viewH = innerHeight; c.aspect = innerWidth / innerHeight; };
  rozmiar(); addEventListener('resize', rozmiar);
  if (!(await Core3D.ready)) throw new Error('wymagany WebGPU. ' + (Core3D.gpuError || ''));
  Core3D.planeShadowCatcher = false; Core3D.gpuTimerSampleEvery = 1;
  const renderer = Core3D.renderer;
  renderer.backend.device.addEventListener('uncapturederror', (e) => uwaga(new Error('WebGPU: ' + e.error.message)));

  const plan = planOrbity21({ x: 0, y: 0, R: 6371000 }, { x: 6.2e7, y: 2.6e7 }, { dlugosc: 1, gruboscBramy: 1, odRingu: 0, polowaObrysu: 1 }), dane = await wczytajDaneMiasta();
  const M = utworzUkladB({ orbita: plan.orbita, dane: dane.dane, mapy: dane.mapy, srodekRingu: plan.srodek, poczatek: plan.srodek }), W = utworzRameB(M);
  const L = new THREE.Vector3(-0.42, 0.5, 0.756).normalize(), C = Math.cos(M.kurs0), D = Math.sin(M.kurs0), slonce = uniform(new THREE.Vector3(L.x * C - L.y * D, L.x * D + L.y * C, L.z));
  W.slonce.value.copy(L);
  ustawSiatkeRingu(utworzSiatkeRingu(swiatlo, W));      // przed pierwszym materiałem miasta
  const ring = new THREE.Group(), grupa = new THREE.Group();
  ring.name = 'RingStocznia'; grupa.name = 'RingStocznia:B';
  ring.position.set(plan.srodek.x, plan.srodek.y, 0); grupa.position.set(M.zero.x, M.zero.y, 0); grupa.rotation.z = M.kurs0;
  ring.add(grupa); Core3D.scene.add(ring); ring.updateMatrixWorld(true);
  const czesci = [], ctx = { Core3D, okno: { W: innerWidth, H: innerHeight }, kam, zglos: uwaga, miastoB: { ekrany: [], czesci } };
  for (const [plik, f] of CZESCI) {
    const wez = PLIKI[`../../src/3d/miastoB/${plik}.js`];
    if (!wez) continue;
    napis(`Palma Nova: ${plik}…`);
    try {
      const O = await (await wez())[f]({ uklad: M, slonce, ctx, W });
      if (!O) continue;
      for (const s of O.siatki) { s.visible = false; s.updateMatrix(); s.matrixAutoUpdate = false; grupa.add(s); }
      for (const k of O.kroki ?? []) Core3D.addFxStep(k);
      if (O.siatki.length) Core3D.warmup.add({ name: 'Palma Nova: ' + plik, objects: () => O.siatki, ortho: false, variant: WARIANT_INSTANCJI });
      czesci.push({ id: plik, O, wl: true });
      if (O.ekrany) ctx.miastoB.ekrany.push(...O.ekrany);
    } catch (e) { uwaga(e); }
  }
  // dno i mury kanału, żeby miasto nie wisiało w próżni (przerwa na Zapadlisko)
  const mur = new THREE.MeshBasicNodeMaterial({ color: 0x07090b }), piasek = new THREE.MeshBasicNodeMaterial({ color: 0x14120d });
  for (const [x, y, z, sx, sy, sz, m] of [[0, 0, -2110, 90000, 3080, 40, mur], [0, 3800, -1200, 90000, 4400, 1800, piasek], [-25400, -1840, -1270, 24200, 600, 1660, piasek], [11525, -1840, -1270, 29950, 600, 1660, piasek]]) {
    const q = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), m); q.position.set(x, y, z); q.frustumCulled = false; grupa.add(q);
  }
  grupa.updateMatrixWorld(true);

  // ------------------------------------------------------------------------------------------------ oko i pora
  const oko = { x: 0, y: 0, z: 0, px: 0, g: 0, h: 0 }, widok = { przod: [1, 0, 0], fov: 50, aspect: 16 / 9, wiersze: 1080, gotowe: false, noc: 1, odleglosc: 0 }, a = {}, p = {};
  const GORA = new THREE.Vector3(0, 0, 1), m4 = new THREE.Matrix4(), v = new THREE.Vector3(), cel = new THREE.Vector3(), q4 = new THREE.Quaternion(), G = grupa.matrixWorld;
  let noc = true, yaw = 0, pitch = 0;
  // Noc: ciemna kula zasłania Słońce. Te same wartości co w `dema/miasto-b.js`, bo Core3D wpisuje je co klatkę po swojemu.
  {
    const { wlaczony, slonce: sU, cialo: [b0], atm: [a0], zasieg: [z0], poswiata: pU, poswiataBarwa: qU } = cienCialUniforms;
    Object.defineProperty(wlaczony, 'value', { get: () => (noc ? 1 : 0), set() {} });
    const s = slonce.value;
    for (const [u, w] of [
      [sU, () => [s.x * 1.5e11, s.y * 1.5e11, s.z * 1.5e11, 7e8]], [b0, () => (noc ? [s.x * 1e7, s.y * 1e7, s.z * 1e7, 7e6] : [0, 0, 0, 0])], [a0, () => [0, 1, 1, 1]],
      [pU, () => [plan.srodek.x - c.position.x, plan.srodek.y - c.position.y, -c.position.z, 6371000]], [qU, () => (noc ? [0, 0, 0] : [0.34, 0.44, 0.58])]
    ]) { const V = u.value, set = Object.getPrototypeOf(V).set; V.set = function () { return set.apply(this, w()); }; }
    { const V = z0.value, set = Object.getPrototypeOf(V).set; V.set = function () { return set.call(this, 1e30, 2e30); }; }
    hak.pora = (wl) => { noc = !!wl; for (const u of [sU, b0, a0, z0, pU, qU]) u.value.set(0, 0, 0, 0); W.noc.value = noc ? 1 : 0; };
  }
  function ustawKadr(k) {
    M.rama(...k.oko, a); Object.assign(oko, { x: a.x, y: a.y, z: a.z }); M.rama(...k.cel, a);
    const f = [a.x - oko.x, a.y - oko.y, a.z - oko.z], l = Math.sqrt(f[0] * f[0] + f[1] * f[1] + f[2] * f[2]);
    widok.przod = f.map((x) => x / l); widok.fov = k.fov; yaw = pitch = 0;
  }
  const kamK = new THREE.PerspectiveCamera(50, 1, 5, 4e6), kamW = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 10);
  for (const k of [kamK, kamW]) { k.coordinateSystem = THREE.WebGPUCoordinateSystem; k.matrixAutoUpdate = k.matrixWorldAutoUpdate = false; }
  function kamera() {
    const f = widok.przod;
    if (yaw || pitch) { const k = Math.atan2(f[1], f[0]) + yaw, e = Math.max(-1.5, Math.min(1.5, Math.asin(f[2]) + pitch)); widok.przod = [Math.cos(e) * Math.cos(k), Math.cos(e) * Math.sin(k), Math.sin(e)]; yaw = pitch = 0; }
    const F = widok.przod;
    v.set(oko.x, oko.y, oko.z).applyMatrix4(G); cel.set(oko.x + F[0] * 1000, oko.y + F[1] * 1000, oko.z + F[2] * 1000).applyMatrix4(G);
    m4.lookAt(v, cel, GORA); q4.setFromRotationMatrix(m4);
    c.fov = widok.fov; for (const o of ['x', 'y', 'z', 'w']) c.quaternion[o] = q4[o];
    c.position.x = v.x; c.position.y = v.y; c.position.z = v.z;
    for (let i = 0; i < 3; i++) { c.prawo[i] = m4.elements[i]; c.gora[i] = m4.elements[i + 4]; c.przod[i] = -m4.elements[i + 8]; }
    cel.toArray(c.cel); c.x = cel.x; c.y = -cel.y; c.odleglosc = 1000; c.zoom = c.pxNaJednostke = innerHeight / (2000 * Math.tan(c.fov * DEG / 2)); c.near = 5; c.far = 4e6;
    stanGry.ship.x = stanGry.ship.pos.x = stanGry.playerPose.x = c.x; stanGry.ship.y = stanGry.ship.pos.y = stanGry.playerPose.y = c.y;
    kamK.fov = widok.fov; kamK.aspect = innerWidth / innerHeight; kamK.updateProjectionMatrix();
    kamK.matrixWorld.compose(v, q4, kamK.scale); kamK.matrixWorldInverse.copy(kamK.matrixWorld).invert();
  }
  /** Listy tego, co widać z `o` w stronę `w`: każda część miasta układa je na procesorze dla jednego oka. */
  function listy(o, w, czas) {
    W.oko.value.set(o.x, o.y, o.z); M.zRamy(o.x, o.y, o.z, p); o.px = p.x; o.g = p.g; o.h = p.h;
    for (const k of czesci) { if (!k.wl) continue; try { k.O.klatka(o, czas, w); } catch (e) { k.wl = false; uwaga(e); } }
  }

  // ------------------------------------------------------------------------------------------------ kostki
  const stan = { siatka: null, nowa: null, widok: 0, brudna: true, bok: 0, szybko: 60, nr: 0, przebudow: 0, dziala: false }, srodek = { x: 0, y: 0, z: 0, d: 0 };
  const licz = (k, n) => swiatlo.licz(renderer, k, n), okoW = { x: 0, y: 0, z: 0 }, widokW = { przod: [0, 0, -1], fov: 50, aspect: 1, wiersze: 1080, gotowe: true, noc: 1, odleglosc: 0 }, celW = new THREE.Vector3(), lokalna = new THREE.Matrix4(), VG = new THREE.Matrix4();
  /** Rysunek samego miasta do celu pomocniczego: bez przezroczystych, z własnym czyszczeniem. */
  function doCelu(rt, kamera_, swiec) {
    const cel0 = renderer.getRenderTarget(), prz = renderer.transparent, czysc = renderer.autoClear;
    renderer.transparent = false; renderer.autoClear = true; U.wymus.value = swiec; const moc = U.moc.value; if (!swiec) U.moc.value = 0;
    renderer.setRenderTarget(rt);
    try { renderer.render(ring, kamera_); } finally { renderer.setRenderTarget(cel0); renderer.transparent = prz; renderer.autoClear = czysc; U.wymus.value = 0; U.moc.value = moc; }
  }
  /**
   * Miejsce, na które patrzy kamera: przecięcie z poziomem miasta (lustro laguny ma z = −405, dno Zapadliska leży kilometr niżej), nie dalej niż
   * 1,9 km, bo przy niskim kącie liczy się to, co bliżej. Najdrobniejsza siatka sięga 128 kostek w bok, a w dół jedną trzecią swojej wysokości.
   */
  function wyznaczSrodek() {
    const f = widok.przod, wDole = oko.z < -500, t = f[2] < -0.02 ? ((wDole ? -1350 : -400) - oko.z) / f[2] : 1e9, d = Math.min(Math.max(t, 350), 1900);
    srodek.x = oko.x + f[0] * d; srodek.y = oko.y + f[1] * d; srodek.z = Math.min(Math.max(oko.z + f[2] * d, -1500), wDole ? -700 : -330); srodek.d = d;
  }
  function wpiszWidok(nr, czas) {
    const [poziom, w] = LISTA_WIDOKOW[nr], q = kula(stan.nowa.poz[poziom], poziom), r = q.r;
    celW.set(q.x, q.y, q.z); v.set(q.x + w[0] * r, q.y + w[1] * r, q.z + w[2] * r);
    lokalna.lookAt(v, celW, w[2] > 0.99 ? new THREE.Vector3(0, 1, 0) : GORA).setPosition(v);
    kamW.left = kamW.bottom = -r; kamW.right = kamW.top = r; kamW.near = 0.1; kamW.far = 2 * r; kamW.updateProjectionMatrix();
    kamW.matrixWorld.multiplyMatrices(G, lokalna); kamW.matrixWorldInverse.copy(kamW.matrixWorld).invert();
    // listy układa oko odsunięte tak, żeby cała kula mieściła się w jego kącie
    okoW.x = q.x + w[0] * 2.5 * r; okoW.y = q.y + w[1] * 2.5 * r; okoW.z = q.z + w[2] * 2.5 * r; widokW.przod = [-w[0], -w[1], -w[2]]; widokW.noc = noc ? 1 : 0;
    listy(okoW, widokW, czas);
    U.poziom.value = poziom; U.odVP.value.multiplyMatrices(lokalna, kamW.projectionMatrixInverse);
    doCelu(swiatlo.rtWidok, kamW, 0); licz(Q.wpisz, MAPA * MAPA);
  }
  function krokSiatki(ile, czas) {
    const s = stan.siatka;
    if (!stan.nowa) {
      const bok = s && srodek.d > 0.85 * s.d && srodek.d < 1.18 * s.d ? s.bok : bokKostki(srodek.d);
      if (s && !stan.brudna && s.bok === bok && Math.abs(srodek.x - s.x) + Math.abs(srodek.y - s.y) + Math.abs(srodek.z - s.z) < 45 * bok) return;
      stan.nowa = { ...srodek, bok, poz: polozenie(srodek.x, srodek.y, bok, srodek.z) }; stan.widok = 0; stan.brudna = false;
      stan.nowa.poz.forEach((w, i) => swiatlo.ustawPoziom(U.tyl.value, i, w)); licz(Q.czysc, NV);
    }
    for (let i = 0; i < ile && stan.widok < LISTA_WIDOKOW.length; i++, stan.widok++) wpiszWidok(stan.widok, czas);
    if (stan.widok < LISTA_WIDOKOW.length) return;
    licz(Q.usrednij, NV);
    U.zestaw.value = U.tyl.value; U.czescCo.value = 1; U.czescOd.value = 0; licz(Q.swiec, NV);
    const t = U.przod.value; U.przod.value = U.tyl.value; U.tyl.value = t;
    if (stan.bok !== stan.nowa.bok) { stan.bok = stan.nowa.bok; U.epoka.value ^= 1; }
    stan.szybko = Math.max(stan.szybko, 40); stan.siatka = stan.nowa; stan.nowa = null; stan.przebudow++;
  }

  // ------------------------------------------------------------------------------------------------ klatka
  const przebieg = (n) => {
    const w = Core3D.composerTarget.width >> 1, h = Core3D.composerTarget.height >> 1;
    if (U.szer.value !== w || U.wys.value !== h) { swiatlo.rtKadr.setSize(w, h); U.szer.value = w; U.wys.value = h; U.reset.value = 1; }
    VG.multiplyMatrices(kamK.matrixWorldInverse, G); U.VP.value.multiplyMatrices(kamK.projectionMatrix, VG); U.odVPkadru.value.copy(U.VP.value).invert();
    const e = VG.elements; U.wGlab.value.set(-e[2], -e[6], -e[10], -e[14]);
    // obraz tej klatki w połowie rozdzielczości: z niego jest głębia i barwa widocznych miejsc, razem ze światłem odbitym z poprzedniej
    U.stronaWyniku.value = 1 - U.strona.value; U.pelne.value.set(w, h); doCelu(swiatlo.rtKadr, kamK, 1); U.pelne.value.set(Core3D.composerTarget.width, Core3D.composerTarget.height);
    licz(Q.prowadnica, n);
    const szybko = stan.szybko > 0; if (szybko) stan.szybko--;
    U.nr.value = stan.nr & 0xffff; U.swiezosc.value = szybko ? 1 : 0; U.klatek.value = szybko ? 10 : 48; U.ileNaj.value = szybko ? 3 : 96;
    const czesciS = szybko ? 2 : 8; U.zestaw.value = U.przod.value; U.czescCo.value = czesciS; U.czescOd.value = stan.nr % czesciS; licz(Q.swiec, Math.ceil(NV / czesciS));
    for (let k = 0; k < SONDY.KASKAD; k++) U.rog.array[k].set(...kaskada(k, srodek.x, srodek.y, stan.siatka.bok, srodek.z));
    for (let i = 0; i < (szybko ? 2 : 1); i++) {
      U.kaskada.value = SONDY.KASKAD - 1 - (stan.nr * (szybko ? 2 : 1) + i) % SONDY.KASKAD; U.obrot.value.fromArray(obrotKuli(Math.random(), Math.random(), Math.random()));
      licz(Q.promienieSond, NS * SONDY.PROMIENI); licz(Q.zbiorSond, NS * SONDY.OKO * SONDY.OKO); licz(Q.stanSond, NS); if (!i) licz(Q.pokaz, SONDY.KASKAD * NS * SONDY.OKO * SONDY.OKO);
    }
    if (stan.nr === 0) U.dawneVP.value.copy(U.VP.value);
    U.obraz.value.set(w, h); U.VPobrazu.value.copy(U.VP.value); U.stronaObrazu.value = U.strona.value;
    licz(zbierz, n); licz(Q.rozlej, n); licz(Q.czasowo, n); U.krok.value = 1; licz(Q.wygladzA, n);
    let z = 0; for (const krok of [2, 4, 8]) { U.krok.value = krok; U.zKtorego.value = z; licz(Q.wygladzB, n); z = 1 - z; }
    U.zKtorego.value = z; licz(Q.pakuj, n); U.stronaWyniku.value = U.strona.value;
  };
  const zbierz = swiatlo.zbierz(swiatlo.rtKadr.texture), uWidok = uniform(0), nakladka = new THREE.NodeMaterial(), plansza = new THREE.QuadMesh(nakladka);
  nakladka.name = 'światło odbite: podgląd'; nakladka.depthTest = nakladka.depthWrite = false; nakladka.fragmentNode = vec4(linearDoSrgb(acesGry(swiatlo.podglad(uWidok))), 1);
  let klatek = 0; const czekaja = [];
  function klatka(now, gotowe = true) {
    lec(now); kamera(); ustawKamereGlobalna(stanGry, c, now); Core3D.syncCamera(c); SimClock.beginRender(1, 1 / 60, false);
    const czas = now / 1000; W.czas.value = czas % 3600; W.noc.value = widok.noc = noc ? 1 : 0; widok.aspect = innerWidth / innerHeight; widok.wiersze = innerHeight * (Core3D.pxScale || 1); widok.gotowe = gotowe;
    if (stan.dziala) { wyznaczSrodek(); krokSiatki(stan.siatka ? 1 : LISTA_WIDOKOW.length, czas); }
    listy(oko, widok, czas);
    const n = (Core3D.composerTarget.width >> 1) * (Core3D.composerTarget.height >> 1);
    if (stan.dziala) { if (n > swiatlo.NP) throw new Error('okno większe niż ekran startowy, odśwież stronę'); przebieg(n); }
    Core3D.render();
    if (stan.dziala) {
      if (S.widok) { const cel0 = renderer.getRenderTarget(), czysc = renderer.autoClear; renderer.setRenderTarget(null); renderer.autoClear = false; plansza.render(renderer); renderer.setRenderTarget(cel0); renderer.autoClear = czysc; }
      U.dawneVP.value.copy(U.VP.value); U.strona.value ^= 1; U.reset.value = 0; stan.nr++;
    }
    klatek++; for (let i = czekaja.length - 1; i >= 0; i--) if (klatek >= czekaja[i].do) czekaja.splice(i, 1)[0].ok();
  }

  // ------------------------------------------------------------------------------------------------ sterowanie i panel
  const klaw = new Set(); let bylo = 0;
  addEventListener('keydown', (e) => { klaw.add(e.code); }); addEventListener('keyup', (e) => klaw.delete(e.code)); addEventListener('blur', () => klaw.clear());
  gl.oncontextmenu = (e) => e.preventDefault(); gl.onpointerdown = (e) => gl.setPointerCapture(e.pointerId);
  gl.onpointermove = (e) => { if (e.buttons) { yaw -= e.movementX * 0.0022; pitch -= e.movementY * 0.0022; } };
  gl.addEventListener('wheel', (e) => { e.preventDefault(); const f = widok.przod, s = -Math.sign(e.deltaY) * Math.max(40, srodek.d * 0.08); oko.x += f[0] * s; oko.y += f[1] * s; oko.z += f[2] * s; }, { passive: false });
  function lec(now) {
    const dt = Math.min(0.05, (now - bylo) / 1000); bylo = now;
    if (!klaw.size) return;
    const s = (klaw.has('ShiftLeft') ? 2600 : 480) * dt, f = widok.przod, l = Math.sqrt(f[0] * f[0] + f[1] * f[1]) || 1, os = (x, y) => (+klaw.has(x) - +klaw.has(y)) * s, i = os('KeyW', 'KeyS'), j = os('KeyD', 'KeyA'), k = os('KeyR', 'KeyF');
    oko.x += f[0] * i + f[1] / l * j; oko.y += f[1] * i - f[0] / l * j; oko.z += f[2] * i + k;
  }
  const zaznacz = (id, w) => { for (const b of $(id).children) { b.classList.toggle('wl', b.dataset.v === String(w)); b.setAttribute('aria-pressed', b.dataset.v === String(w)); } };
  function ustaw(o = {}) {
    if (o.pora && (o.pora !== S.pora || !hak.ready) || o.neony) { stan.brudna = true; stan.szybko = 90; }
    Object.assign(S, o);
    if (o.pora) hak.pora(S.pora === 'noc');
    if (o.kadr) ustawKadr(KADRY[S.kadr]);
    U.moc.value = S.porownanie === 'dawne' ? 0 : 1; U.podzial.value = S.porownanie === 'podzial' ? S.podzial : 0; U.zrodla.value = NEONY[S.neony]; U.naPiksel.value = S.tryb === 'sondy' ? 0 : 1; uWidok.value = S.widok;
    const l = $('sw-linia'); l.style.display = S.porownanie === 'podzial' && !S.widok ? 'block' : 'none'; l.style.left = `${S.podzial * 100}%`;
    for (const k of ['porownanie', 'pora', 'neony', 'kadr', 'widok', 'tryb']) zaznacz('sw-' + k, S[k]);
    return { ...S };
  }
  for (const [k, q] of Object.entries(KADRY)) { const b = document.createElement('button'); b.dataset.v = k; b.textContent = q.nazwa; $('sw-kadr').append(b); }
  for (const k of ['porownanie', 'pora', 'neony', 'kadr', 'widok', 'tryb']) $('sw-' + k).addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; ustaw({ [k]: k === 'widok' ? Number(b.dataset.v) : b.dataset.v }); b.blur(); });
  const linia = $('sw-linia');
  linia.addEventListener('pointerdown', (e) => { linia.setPointerCapture(e.pointerId); e.preventDefault(); });
  linia.addEventListener('pointermove', (e) => { if (linia.hasPointerCapture(e.pointerId)) ustaw({ podzial: Math.min(0.97, Math.max(0.03, e.clientX / innerWidth)) }); });
  setInterval(() => { $('sw-liczby').textContent = `Karta: obraz ${(Core3D.gpuFrameMs || 0).toFixed(1).replace('.', ',')} ms, obliczenia ${(Core3D.gpuComputeMs || 0).toFixed(1).replace('.', ',')} ms`; }, 500);

  // ------------------------------------------------------------------------------------------------ start
  ustaw({ pora: S.pora, kadr: S.kadr });
  napis('Rozgrzewka…'); klatka(performance.now(), false); await Core3D.warmup.flush({ timeoutMs: 60000 });
  let stoi = false;
  const petla = (now) => { if (stoi) return; try { klatka(now); } catch (e) { stoi = true; zglos(e); return; } requestAnimationFrame(petla); };
  requestAnimationFrame(petla);
  hak.klatki = (n) => new Promise((ok) => czekaja.push({ do: klatek + n, ok }));
  await hak.klatki(20);      // mapa cienia miasta i stan Core3D sprzed pierwszego wpisu do kostek
  napis('Światło…');
  for (const k of [...Object.values(Q), zbierz]) licz(k, 0);
  for (const at of swiatlo.atrybuty) at.array = new Uint32Array(4);      // karta ma już bufory
  stan.dziala = true;
  await hak.klatki(80);
  hak.ustaw = ustaw; hak.stan = stan; hak.U = U;
  hak.spokoj = async () => { for (let i = 0; i < 40; i++) { await hak.klatki(10); if (!stan.nowa && !stan.brudna && !stan.szybko) break; } await hak.klatki(60); return hak.stats(); };
  hak.stats = () => ({ ...S, obrazMs: Core3D.gpuFrameMs, obliczeniaMs: Core3D.gpuComputeMs, siatka: stan.siatka && { bok: stan.siatka.bok, d: Math.round(stan.siatka.d) }, przebudow: stan.przebudow, klatek: stan.nr, pikseli: [U.szer.value, U.wys.value], czesci: czesci.map((k) => `${k.id}${k.wl ? '' : ' (wyłączona)'}`), bledy: hak.bledy.length });
  if (stoi) return;
  hak.ready = true; document.body.classList.add('sw-gotowe'); $('sw-kurtyna').classList.add('gotowe');
}
start().catch(zglos);
