// Stocznia ringu z klocków (próba układu w nowej grze, 2026-12-14): czysty układ `src/game/ringStocznia/ukladStoczni.js`,
// wejście z ringu Ziemi (`src/gra/stocznia/stanStoczni.js`), dane instancji i WGSL obrazu (`src/3d/ringStocznia/`).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ukladStoczni, wymiaryStoczni, lukBryly, ATLAS } from '../src/game/ringStocznia/ukladStoczni.js';
import { wejscieStoczni, PRZELACZNIK_STOCZNI, MARGINES_STOCZNI } from '../src/gra/stocznia/stanStoczni.js';
import { zbudujUklad, miejsceStartu } from '../src/gra/mapaUkladu.js';
import { haloTransitAngles, haloPortSites, HALO_TRANSIT } from '../src/3d/haloRing/haloRingConfig.js';
import { haloRingLayoutFor } from '../src/game/haloRingPlanets.js';
import { utworzRejestr } from '../src/gra/przelaczniki.js';

const TAU = Math.PI * 2;
const zawin = (a) => ((a % TAU) + TAU) % TAU;
const roznica = (a, b) => { let d = zawin(b - a); if (d > Math.PI) d -= TAU; return d; };

/** Gracz i kukły jak na starcie gry (start `ODSTEP_OD_RINGU` = 2400 j. za ringiem na zachód; gracz ~1,5 tys. j. na południe). */
function wejscieTestowe() {
  const mapa = zbudujUklad();
  const st = miejsceStartu(mapa, 2400);
  const X = st.x, Y = -st.y;
  const omin = [{ x: X, y: Y - 1530, r: 1000 }, { x: X, y: Y, r: 1100 }, { x: X, y: Y + 1400, r: 900 }, { x: X, y: Y + 2700, r: 900 }];
  return { mapa, we: wejscieStoczni(mapa, omin), omin };
}

test('układ powtarzalny: te same liczby wejścia → ta sama lista brył; łuk zaczyna się tuż za graczem, na południe', () => {
  const { we } = wejscieTestowe();
  const a = ukladStoczni(we), b = ukladStoczni(wejscieTestowe().we);
  assert.deepEqual(a, b);
  assert.ok(a.n >= 6, `komórek ${a.n}`);
  assert.ok(a.bryly.length > 300 && a.ruchome.length >= 24, `brył ${a.bryly.length}, ruchomych ${a.ruchome.length}`);
  for (const x of [...a.bryly, ...a.ruchome]) for (const k of Object.keys(x)) if (typeof x[k] === 'number') assert.ok(Number.isFinite(x[k]), `${x.rola}.${k}`);
  for (const x of a.bryly) assert.ok(x.sx > 0 && x.sy > 0 && x.sz > 0, `wymiary ${x.rola}`);
  // kierunek +1 — kąty rosną (na południe od startu na zachód od Ziemi); początek w kilku tys. j. od gracza
  const g = we.omin[0];
  const thG = Math.atan2(g.y - we.srodek.y, g.x - we.srodek.x);
  const dOd = roznica(thG, a.luk.od) * (we.rim + 2400);
  assert.ok(dOd > g.r && dOd < g.r + 3 * MARGINES_STOCZNI, `początek łuku ${dOd.toFixed(0)} j. od gracza`);
  assert.ok(a.poczatek.y < g.y, 'łuk leży na południe od gracza');
});

test('bryły nie wchodzą w hale K-7, zatoki ani tranzyty ringu; okręty na starcie poza klockami', () => {
  const { we, omin } = wejscieTestowe();
  const u = ukladStoczni(we);
  const L = haloRingLayoutFor(we && zbudujUklad().planets.find((p) => p.id === 'earth'));
  const fm = L.radii.floorMid;
  const sites = haloPortSites(fm);
  const tranzyty = haloTransitAngles();
  for (const b of [...u.bryly]) {
    const l = lukBryly(b, we.srodek, we.obrot);
    assert.ok(l.rMin >= we.rim - 1, `${b.rola} wchodzi w ring (r ${l.rMin.toFixed(0)} < ${we.rim})`);
    for (const s of sites) {
      // łuk płyty (halfS na promieniu podłogi) + margines — obejmuje halę, zatoki, pylony i płytę przed bramą
      const pol = s.halfS / fm + MARGINES_STOCZNI / we.rim * 0.99;
      const d0 = roznica(s.theta, l.od), d1 = roznica(s.theta, l.do);
      const poza = (d0 >= pol && d1 >= pol && d1 >= d0) || (d0 <= -pol && d1 <= -pol && d1 >= d0);
      assert.ok(poza, `${b.rola} (komórka ${b.komorka}) w łuku ${s.kind} ${s.complex}/${s.index}`);
    }
    for (const t of tranzyty) {
      const pol = (HALO_TRANSIT.halfWidth + HALO_TRANSIT.wall + HALO_TRANSIT.frame) / fm;
      assert.ok(Math.abs(roznica(t, l.od)) > pol && Math.abs(roznica(t, l.do)) > pol && Math.sign(roznica(t, l.od)) === Math.sign(roznica(t, l.do)), `${b.rola} w tranzycie`);
    }
    // okręty na starcie: żadna bryła nie obejmuje ich koła (rzut na płaszczyznę, z pominięty — klocki są w całym pionie)
    for (const p of omin) {
      const c = Math.cos(b.yaw), s = Math.sin(b.yaw), dx = p.x - b.x, dy = p.y - b.y;
      const lx = Math.abs(dx * c + dy * s) - b.sx, ly = Math.abs(-dx * s + dy * c) - b.sy;
      const odl = Math.sqrt(Math.max(lx, 0) ** 2 + Math.max(ly, 0) ** 2);
      assert.ok(odl > p.r, `${b.rola} ${odl.toFixed(0)} j. od okrętu na starcie (r ${p.r})`);
    }
  }
});

test('wlot hali i dok mają zapas względem Atlasa; taras, wąwóz i dno w zadanych granicach', () => {
  const M = wymiaryStoczni();
  const A = ATLAS;
  assert.ok(M.wlotS >= 3 * A.W && M.wlotH >= 3 * A.H, `wlot ${M.wlotS} × ${M.wlotH}`);
  assert.equal(M.hala.dol + M.hala.gora, 0, 'środek wlotu na płaszczyźnie gry');
  assert.ok(M.hala.glebokosc >= 1.4 * A.L, `głębokość hali ${M.hala.glebokosc}`);
  assert.ok(Math.abs(M.dokL / (1.3 * A.L) - 1) < 0.1 && Math.abs(M.dokS / (3 * A.W) - 1) < 0.1, `dok ${M.dokL} × ${M.dokS}`);
  assert.ok(M.taras >= 2 * A.L && M.taras <= 2.5 * A.L, `taras ${M.taras}`);
  assert.ok(M.wawozS >= 2600 && M.wawozS >= 1.5 * A.L, `wąwóz ${M.wawozS}`);
  assert.ok(-M.dno >= 0.5 * A.L && -M.dno <= 0.7 * A.L, `dno ${M.dno}`);
  // okręt na z = 0 wisi nad pokładem z zapasem; pod belką portalu się mieści; okręt w doku nie wystaje nad pokład
  assert.ok(M.poklad < -A.H / 2 - 150, `pokład ${M.poklad}`);
  assert.ok(M.portal.dolBelki > A.H / 2 + 200, `belka portalu ${M.portal.dolBelki}`);
  assert.ok(M.okretSpod + A.H <= M.poklad, 'okręt w doku nie wystaje nad pokład');
  // Atlas w wąwozie (nad dnem, między pasami) cały pod pokładem tarasu
  assert.ok(M.dno + 60 + A.H < M.poklad, 'okręt w wąwozie mieści się pod pokładem');
  // w komórce mieści się wlot z filarami i dok z portalami
  assert.ok(M.komorka >= M.wlotS + 400 && M.komorka >= M.dokL + 200 && M.komorka >= M.dokS + 2 * (30 + M.portal.noga));
});

test('korytarz wąwozu wolny: nad dnem, poza kręgosłupem, do poziomu pokładu tylko mosty i znaczniki; wlot hali pusty', () => {
  const { we } = wejscieTestowe();
  const u = ukladStoczni(we), M = u.wymiary, P = u.przekroj;
  const pasS = (M.wawozS - M.kregoslup) / 2;
  const tory = [P.vTarasu + pasS / 2, P.vWawozuK - pasS / 2];      // osie pasów po obu stronach kręgosłupa
  for (const b of u.bryly) {
    if (['znakPasa', 'most'].includes(b.rola)) continue;
    // środek bryły w (v, z) — promień od środka ringu
    const v = Math.hypot(b.x - we.srodek.x, b.y - we.srodek.y) - we.rim;
    const zTop = b.z + b.sz, zBot = b.z - b.sz;
    for (const vt of tory) {
      const w = (ATLAS.W / 2 + 80);
      const naPasie = Math.abs(v - vt) < b.sy + w;
      const wKorytarzu = zTop > M.dno + 20 && zBot < M.poklad;
      assert.ok(!(naPasie && wKorytarzu), `${b.rola} (komórka ${b.komorka}) w korytarzu pasa v=${vt.toFixed(0)}`);
    }
  }
  // wlot hali: w hali i na płycie podejścia nic nie stoi w prostokącie wlotu nad pokładem (poza polem i ramką)
  const H = M.hala;
  for (const b of u.bryly) {
    if (['pole', 'ramka', 'emiter', 'swiatloHali'].includes(b.rola)) continue;
    const v = Math.hypot(b.x - we.srodek.x, b.y - we.srodek.y) - we.rim;
    if (v < H.tyl + 50 || v > P.vHal + 300) continue;
    const kom = u.komorki[b.komorka];
    if (!kom) continue;
    const a = (b.x - we.srodek.x) * -Math.sin(kom.theta) + (b.y - we.srodek.y) * Math.cos(kom.theta);
    const wPoziomie = Math.abs(a) + b.sx > 0 && Math.abs(a) - b.sx < H.wlotS / 2 - 60;
    const wPionie = b.z + b.sz > Math.max(H.dol, M.poklad) + 60 && b.z - b.sz < H.gora - 30;   // korytarz lotu nad pokładem
    assert.ok(!(wPoziomie && wPionie), `${b.rola} zatyka wlot hali ${b.komorka}`);
  }
  // ruch: tory w pasach, nad dnem, pod pokładem
  for (const r of u.ruchome) {
    const v = r.R - we.rim;
    assert.ok(v > P.vTarasu && v < P.vWawozuK && Math.abs(v - P.vKreg) > M.kregoslup / 2 + r.sy, `tor ruchu v=${v}`);
    assert.ok(r.z - r.sz >= M.dno && r.z + r.sz < M.poklad);
    assert.ok(r.span > 0 && Math.abs(r.omega) > 0);
  }
});

test('przełącznik w grze: domyślnie wyłączony, przeładowanie; moduł obrazu tylko z importu dynamicznego', () => {
  const R = utworzRejestr({ magazyn: null, adres: '' });
  assert.equal(R.dodaj(PRZELACZNIK_STOCZNI), 'wylaczona');
  assert.equal(PRZELACZNIK_STOCZNI.tryb, 'przeladuj');
  const src = readFileSync(new URL('../src/gra/stocznia/modul.js', import.meta.url), 'utf8');
  assert.ok(!/^import .*3d\/ringStocznia/m.test(src), 'obraz nie jest importowany statycznie');
  assert.match(src, /await import\('\.\.\/\.\.\/3d\/ringStocznia\/klockiStoczni3D\.js'\)/);
  const mod = readFileSync(new URL('../src/gra/moduly.js', import.meta.url), 'utf8');
  assert.match(mod, /modulStoczni/);
  // obraz nie czyta gry: bez importów src/game, src/gra i bez window / document
  const obraz = readFileSync(new URL('../src/3d/ringStocznia/klockiStoczni3D.js', import.meta.url), 'utf8');
  assert.ok(!/from '\.\.\/\.\.\/(game|gra)\//.test(obraz) && !/\bwindow\b|\bdocument\b/.test(obraz.replace(/\/\/.*$/gm, '')));
  // czysty układ: bez three
  const czysty = readFileSync(new URL('../src/game/ringStocznia/ukladStoczni.js', import.meta.url), 'utf8');
  assert.ok(!/from 'three/.test(czysty) && !/\bwindow\b|\bdocument\b/.test(czysty.replace(/\/\/.*$/gm, '')));
});

test('obraz: dwie partie (bryły, pola), dane instancji ze środka łuku, rozgrzewka przed odsłonięciem, WGSL w Node', async () => {
  globalThis.window = globalThis.window || {};
  globalThis.document = globalThis.document ?? { createElement: () => ({ width: 0, height: 0, getContext: () => null }) };
  const THREE = await import('three/webgpu');
  const { Core3D } = await import('../src/3d/core3d.js');
  const { KlockiStoczni3D, daneInstancji, STRIDE_STOCZNI } = await import('../src/3d/ringStocznia/klockiStoczni3D.js');
  const { we } = wejscieTestowe();
  const u = ukladStoczni(we);
  const d = daneInstancji(u.bryly, u.ruchome, u.poczatek);
  assert.equal(d.count, u.bryly.length + u.ruchome.length);
  let maks = 0;
  for (let i = 0; i < u.bryly.length; i++) maks = Math.max(maks, Math.abs(d.data[i * STRIDE_STOCZNI]), Math.abs(d.data[i * STRIDE_STOCZNI + 1]));
  assert.ok(maks < 30000, `dane względem początku łuku (max ${maks.toFixed(0)} j.) — bez milionów we float32`);
  Core3D.isInitialized = true;
  Core3D.scene = new THREE.Scene();
  const warm = [], kroki = [];
  let rozgrzane = null;
  Core3D.warmup = { add: (e) => { warm.push(e); return { promise: new Promise((ok) => { rozgrzane = ok; }) }; } };
  Core3D.addFxStep = (s) => { kroki.push(s); return s; };
  Core3D.frameNowMs = () => 12345;
  const obraz = new KlockiStoczni3D(u, { kierunekSlonca: new THREE.Vector3(0, 0, 1) });
  assert.equal(obraz.dodaj(), true);
  assert.equal(obraz.siatki.length, 2);
  assert.equal(warm.length, 1);
  assert.equal(warm[0].ortho, false);
  assert.ok(obraz.siatki.every((m) => !m.visible && m.layers.mask === 1 && !m.isInstancedMesh));
  assert.equal(obraz.grupa.position.x, u.poczatek.x);
  kroki[0].update();
  assert.ok(Math.abs(obraz.U.czas.value - 12.345) < 1e-9);
  rozgrzane(); await new Promise((ok) => setTimeout(ok, 0));
  assert.ok(obraz.siatki.every((m) => m.visible), 'odsłonięte po rozgrzewce');
  // WGSL obu materiałów (Node, bez GPU): ≤ 3 bufory wierzchołków, emisja HDR, mieszanie addytywne pól
  const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } };
  const renderer = new THREE.WebGPURenderer({ canvas });
  renderer.hasFeature = () => false;
  for (const siatka of obraz.siatki) {
    const b = renderer.backend.createNodeBuilder(siatka, renderer);
    b.material = siatka.material; b.scene = Core3D.scene; b.camera = new THREE.PerspectiveCamera(); b.context.material = siatka.material;
    b.build();
    assert.match(b.vertexShader, /fn main/);
    assert.match(b.fragmentShader, /fn main/);
    const wejscia = ((b.vertexShader.match(/fn main\s*\(([\s\S]*?)\)\s*->/) || ['', ''])[1].match(/@location\( ?\d+ ?\)/g) || []).length;
    assert.ok(wejscia <= 6, `${wejscia} atrybutów wierzchołka`);
  }
  assert.equal(obraz.siatki[1].material.depthWrite, false);
  assert.equal(obraz.siatki[1].material.blendSrc, THREE.OneFactor);
  obraz.dispose();
});
