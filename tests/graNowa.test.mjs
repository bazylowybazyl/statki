// Nowa gra 3D (krok 1, `gra.html`, reguła `gra-3d`): czyste części powłoki — adapter układów (fizyka ↔ scena ↔ gra 2D),
// kamera (pochylona z prawdziwą wysokością, wolna, promień strzału), rejestr akcji wejścia, mapa układu i miejsce startu.
import test from 'node:test';
import assert from 'node:assert/strict';
import { utworzUklad, fizykaNaScene, scenaNaFizyke, fizykaNaGre, graNaFizyke, kursNawigacyjny, yawZMacierzy, kameraNadPunktem, scenaNaEkranPochylony } from '../src/gra/uklad.js';
import { utworzKamere, krokKamery, przelaczTryb, kolko, obroc, przesun, bazaWolnej, kwaternionBazy, odlegloscWolnej, promienEkranu, rzutNaEkran, zakresPerspektywy, KAMERA_GRY } from '../src/gra/kamera.js';
import { AKCJE_GRY, UKLAD_KLAWISZY_GRY, KODY_BEZ_DOMYSLNEJ, akcjaZbocza, utworzStukniecia, utworzWejscieGry, wejscieLotuZAkcji, sciagaKlawiszy } from '../src/gra/akcje.js';
import { zbudujUklad, miejsceStartu, ziarnoZAdresu, ZIARNO_STARTU } from '../src/gra/mapaUkladu.js';
import { odczytHud } from '../src/gra/hud.js';

const blisko = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps, `${a} ≠ ${b}`);

test('układ: fizyka ↔ scena ↔ gra 2D tam i z powrotem (y gry w dół, z bez zmian)', () => {
  const u = utworzUklad(6_349_784.95, -6_947_482.07);
  const s = fizykaNaScene(u, 120.5, -340.25, 777);
  blisko(s[0], 6_349_905.45, 1e-6); blisko(s[1], -6_947_822.32, 1e-6); assert.equal(s[2], 777);
  const f = scenaNaFizyke(u, s[0], s[1], s[2]);
  blisko(f[0], 120.5, 1e-6); blisko(f[1], -340.25, 1e-6); assert.equal(f[2], 777);
  const g = fizykaNaGre(u, 120.5, -340.25);
  blisko(g[0], s[0]); blisko(g[1], -s[1]);
  const f2 = graNaFizyke(u, g[0], g[1]);
  blisko(f2[0], 120.5, 1e-6); blisko(f2[1], -340.25, 1e-6);
});

test('kurs nawigacyjny: 0 = północ (+Y fizyki), zgodnie z zegarem; yaw z macierzy ramy', () => {
  blisko(kursNawigacyjny(Math.PI / 2), 0);
  blisko(kursNawigacyjny(0), 90);
  blisko(kursNawigacyjny(Math.PI), 270);
  blisko(kursNawigacyjny(-Math.PI / 2), 180);
  const a = 0.7, R = [Math.cos(a), -Math.sin(a), 0, Math.sin(a), Math.cos(a), 0, 0, 0, 1];
  blisko(yawZMacierzy(R), a);
});

test('kamera pochylona: punkt na wysokości z stoi w środku kadru (lustro ścięcia Core3D)', () => {
  const u = utworzUklad(6e6, -7e6), tilt = 40 * Math.PI / 180, out = [0, 0];
  for (const z of [-2000, -150, 0, 150, 2000]) {
    const g = kameraNadPunktem(u, 300, -200, z, tilt);
    const cam = { x: g[0], y: g[1], zoom: 0.4, tilt };
    const s = fizykaNaScene(u, 300, -200, z);
    scenaNaEkranPochylony(cam, s[0], s[1], s[2], 1600, 900, out);
    blisko(out[0], 800, 1e-6); blisko(out[1], 450, 1e-6);
  }
  // wyżej = wyżej w kadrze (ten sam punkt płaszczyzny)
  const cam = { x: 6e6, y: 7e6, zoom: 1, tilt }, a = [0, 0], b = [0, 0];
  scenaNaEkranPochylony(cam, 6e6, -7e6, 0, 100, 100, a);
  scenaNaEkranPochylony(cam, 6e6, -7e6, 100, 100, 100, b);
  blisko(a[1] - b[1], 100 * Math.sin(tilt), 1e-9);
});

test('kamera zablokowana: poza „jak rzut izometryczny” — z południa, 40° od pionu, północ u góry, skala = zoom przy celu', () => {
  const k = utworzKamere(1600, 900), u = utworzUklad(1e6, 2e6), z0 = k.zoom;
  const c = krokKamery(k, { dt: 1 / 60, u, poza: [10, 20, 30], v: [0, 0] });
  assert.equal(c.mode, 'free3d'); assert.equal(c.stan, 'zablokowana');
  const t = KAMERA_GRY.tiltDeg * Math.PI / 180;
  for (const [a, b] of [[c.przod, [0, Math.sin(t), -Math.cos(t)]], [c.prawo, [1, 0, 0]], [c.gora, [0, Math.cos(t), Math.sin(t)]]]) for (let q = 0; q < 3; q++) blisko(a[q], b[q], 1e-12);
  // cel = okręt (bez prędkości — bez wyprzedzenia), oko wzdłuż −przód w odległości z zoomu
  blisko(c.cel[0], 1e6 + 10, 1e-9); blisko(c.cel[1], 2e6 + 20, 1e-9); blisko(c.cel[2], 30, 1e-9);
  blisko(c.odleglosc, odlegloscWolnej(z0, 900), 1e-9);
  blisko(c.position.x, c.cel[0], 1e-6); assert.ok(c.position.y < c.cel[1] && c.position.z > c.cel[2], 'oko na południu i nad celem');
  blisko(c.pxNaJednostke, z0, 1e-12);
  // kółko zmienia cel zoomu, sprężyna dochodzi; mysz w zablokowanej nie obraca
  kolko(k, -500); assert.ok(k.zoomCel > z0 && k.zoom === z0);
  for (let i = 0; i < 600; i++) krokKamery(k, { dt: 1 / 60, u, poza: [10, 20, 30], v: [0, 0] });
  blisko(k.zoom, k.zoomCel, 1e-9);
  obroc(k, 300, 100); przesun(k, 50, 50); krokKamery(k, { dt: 1 / 60, u, poza: [10, 20, 30], v: [0, 0] });
  assert.equal(k.az, 0); assert.equal(k.kat, KAMERA_GRY.tiltDeg);
  kolko(k, 1e6); assert.equal(k.zoomCel, KAMERA_GRY.zoomMin);
  // wyprzedzenie lotu: cel przed okrętem w kierunku ruchu (północ)
  const k2 = utworzKamere(1600, 900);
  for (let i = 0; i < 300; i++) krokKamery(k2, { dt: 1 / 60, u, poza: [0, 0, 0], v: [0, 500] });
  assert.ok(k2.cam.cel[1] > u.Y + 1, 'cel przed okrętem lecącym na północ');
});

test('Alt: zablokowana → wolna bez skoku, wolna → zablokowana płynnie (~0,5 s) do tej samej pozy', () => {
  const k = utworzKamere(1600, 900), u = utworzUklad(5e6, -7e6), we = { dt: 1 / 60, u, poza: [100, -50, 250], v: [0, 0] };
  for (let i = 0; i < 120; i++) krokKamery(k, we);
  const poza = (c) => [c.position.x, c.position.y, c.position.z, c.quaternion.x, c.quaternion.y, c.quaternion.z, c.quaternion.w];
  const p0 = poza(k.cam);
  assert.equal(przelaczTryb(k), 'wolna');
  krokKamery(k, we);
  poza(k.cam).forEach((v, i) => blisko(v, p0[i], 1e-6, `wejście w wolną bez skoku [${i}]`));
  assert.equal(k.cam.stan, 'wolna');
  obroc(k, 400, -120); przesun(k, 200, 80);
  for (let i = 0; i < 60; i++) krokKamery(k, we);
  const pW = poza(k.cam);
  assert.ok(Math.abs(pW[0] - p0[0]) > 100, 'wolna rusza się od pozy zablokowanej');
  assert.equal(przelaczTryb(k), 'zablokowana');
  let maxKrok = 0, prev = poza(k.cam);
  for (let i = 0; i < 15; i++) { krokKamery(k, we); const p = poza(k.cam); maxKrok = Math.max(maxKrok, Math.hypot(p[0] - prev[0], p[1] - prev[1], p[2] - prev[2])); prev = p; }
  assert.equal(k.cam.stan, 'powrot');
  const dW = Math.hypot(pW[0] - p0[0], pW[1] - p0[1], pW[2] - p0[2]);
  assert.ok(maxKrok < dW * 0.2, `bez teleportu (krok ${maxKrok.toFixed(1)} przy drodze ${dW.toFixed(1)})`);
  for (let i = 0; i < 30; i++) krokKamery(k, we);       // > 0,5 s od Alt
  assert.equal(k.cam.stan, 'zablokowana');
  poza(k.cam).forEach((v, i) => blisko(v, p0[i], 1e-6, `powrót do tej samej pozy [${i}]`));
  // wejście w wolną W TRAKCIE powrotu — też bez skoku
  przelaczTryb(k); obroc(k, 300, 0); for (let i = 0; i < 30; i++) krokKamery(k, we);
  przelaczTryb(k); for (let i = 0; i < 10; i++) krokKamery(k, we);
  const pM = poza(k.cam); przelaczTryb(k); krokKamery(k, we);
  poza(k.cam).forEach((v, i) => blisko(v, pM[i], 1e-6, `wolna z połowy powrotu [${i}]`));
});

test('wolna kamera przechodzi przez oba piony i horyzont w obie strony bez przeskoku kadru', () => {
  const k = utworzKamere(), we = { dt: 0, u: utworzUklad(0, 0), poza: [0, 0, 0] };
  const c = krokKamery(k, we), d = c.odleglosc;
  przelaczTryb(k);
  for (const znak of [1, -1]) {
    for (let i = 1; i <= 360; i++) {
      const gora = c.gora.slice();
      obroc(k, 0, -4 * znak);
      krokKamery(k, we);
      const rad = (KAMERA_GRY.tiltDeg + znak * i) * Math.PI / 180;
      blisko(c.position.y, -d * Math.sin(rad));
      blisko(c.position.z, d * Math.cos(rad));
      blisko(c.gora[1] * gora[1] + c.gora[2] * gora[2], Math.cos(Math.PI / 180));
    }
  }
});

test('Alt wraca krótką drogą po wielu pełnych obrotach w obu osiach', () => {
  for (const znak of [1, -1]) {
    const k = utworzKamere(), we = { dt: 0, u: utworzUklad(0, 0), poza: [0, 0, 0] };
    przelaczTryb(k);
    obroc(k, 4 * 3260 * znak, -4 * 3260 * znak);
    krokKamery(k, we);
    przelaczTryb(k);
    we.dt = KAMERA_GRY.powrotS / 2;
    krokKamery(k, we);
    blisko(k.az, -3250 * znak);
    blisko(k.kat, KAMERA_GRY.tiltDeg + 3250 * znak);
    krokKamery(k, we);
    assert.equal(k.cam.stan, 'zablokowana');
    assert.equal(k.az, 0);
    assert.equal(k.kat, KAMERA_GRY.tiltDeg);
  }
});

test('kamera: near / far z odległości do celu i kul ciał; baza i kwaternion; promień przez środek kadru = oś widoku', () => {
  const z = zakresPerspektywy(5000, [0, 0, 3000], [{ x: 400000, y: 0, R: 37800, atm: 1250 }]);
  blisko(z.near, 500, 1e-9); blisko(z.far, Math.hypot(400000, 3000) + 37800 + 1250, 1e-6);
  blisko(zakresPerspektywy(5000, [0, 0, 3000], [{ x: 40000, y: 0, R: 37800, atm: 1250 }]).far, 205000, 1e-9, 'kula bliżej — zapas od celu');
  assert.equal(zakresPerspektywy(5, [0, 0, 0]).near, KAMERA_GRY.nearMin);
  const b = bazaWolnej(-35, 62, { prawo: [0, 0, 0], gora: [0, 0, 0], przod: [0, 0, 0] });
  const dot = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
  blisko(dot(b.prawo, b.gora), 0); blisko(dot(b.prawo, b.przod), 0); blisko(dot(b.gora, b.przod), 0);
  const q = kwaternionBazy(b, { x: 0, y: 0, z: 0, w: 1 }), v = [0, 0, -1], { x, y, z: qz, w } = q;
  const tx = 2 * (y * v[2] - qz * v[1]), ty = 2 * (qz * v[0] - x * v[2]), tz = 2 * (x * v[1] - y * v[0]);
  const r = [v[0] + w * tx + (y * tz - qz * ty), v[1] + w * ty + (qz * tx - x * tz), v[2] + w * tz + (x * ty - y * tx)];
  for (let i = 0; i < 3; i++) blisko(r[i], b.przod[i], 1e-9);
  const k = utworzKamere(1600, 900);
  krokKamery(k, { dt: 0, u: utworzUklad(0, 0), poza: [0, 0, 0], v: [0, 0] });
  const p = promienEkranu(k, 800, 450);
  for (let i = 0; i < 3; i++) blisko(p.d[i], k.cam.przod[i], 1e-12);
  const e = rzutNaEkran(k.cam, k.cam.cel[0], k.cam.cel[1], k.cam.cel[2]);
  blisko(e.x, 800, 1e-9); blisko(e.y, 450, 1e-9); assert.ok(e.przed);
});

test('akcje: unikalne id, bez kolizji klawiszy, R góra / F dół, Alt — wolna kamera', () => {
  const ids = new Set(), kody = new Map();
  for (const a of AKCJE_GRY) {
    assert.ok(!ids.has(a.id), `id ${a.id}`); ids.add(a.id);
    assert.ok(a.klawisze.length > 0);
    for (const k of a.klawisze) { assert.ok(!kody.has(k), `klawisz ${k}: ${kody.get(k)} i ${a.id}`); kody.set(k, a.id); }
  }
  assert.deepEqual([...UKLAD_KLAWISZY_GRY['lot.gora']], ['KeyR']);
  assert.deepEqual([...UKLAD_KLAWISZY_GRY['lot.dol']], ['KeyF']);
  assert.equal(akcjaZbocza('AltLeft'), null, 'Alt to stuknięcie, nie zbocze wciśnięcia');
  assert.equal(akcjaZbocza('KeyW'), null);
  assert.equal(akcjaZbocza('Digit7'), 'bomba.supernova');
  assert.equal(akcjaZbocza('Numpad7'), 'bomba.supernova');
  // klawisze deweloperskie: F4 taran, F6 / F7 / F10 — walka, F8 kukły, F9 od nowa; F5 zostaje przeglądarce (przeładowanie);
  // litery T / X i Tab — interfejs
  assert.equal(akcjaZbocza('F4'), 'scena.taran');
  assert.equal(akcjaZbocza('F5'), null, 'F5 — przeładowanie strony, nie akcja gry');
  assert.equal(akcjaZbocza('F6'), 'walka.dodaj');
  assert.equal(akcjaZbocza('F7'), 'walka.tryb');
  assert.equal(akcjaZbocza('F10'), 'walka.usun');
  for (const k of ['F2', 'F4', 'F6', 'F7', 'F8', 'F9', 'F10']) assert.ok(KODY_BEZ_DOMYSLNEJ.has(k), k);
  assert.equal(akcjaZbocza('F2'), 'przelaczniki.panel');
  for (const k of ['F5', 'F11', 'F12']) assert.ok(!KODY_BEZ_DOMYSLNEJ.has(k), k);
  assert.equal(akcjaZbocza('F8'), 'kukly.tryb');
  assert.equal(akcjaZbocza('F9'), 'scena.reset');
  assert.equal(akcjaZbocza('KeyT'), 'interfejs.namierz');
  assert.equal(akcjaZbocza('KeyX'), 'interfejs.skan');
  assert.equal(akcjaZbocza('Tab'), 'interfejs.nastepny');
  const inp = utworzWejscieGry(), w = {};
  inp.keyDown('KeyR'); inp.keyDown('ShiftLeft'); inp.keyDown('KeyQ');
  wejscieLotuZAkcji(inp, w);
  assert.equal(w.gora, true); assert.equal(w.dol, false); assert.equal(w.dopalacz, true); assert.equal(w.bokL, true); assert.equal(w.naprzod, false);
  inp.keyUp('KeyR'); wejscieLotuZAkcji(inp, w); assert.equal(w.gora, false);
  assert.match(sciagaKlawiszy(), /R\/F/);
});

test('strzałki są niezależne od R/F i A/D, zwolnienie oraz utrata fokusu zerują stery', () => {
  const inp = utworzWejscieGry(), w = {};
  for (const [kod, pole] of [['ArrowDown','dziobGora'],['ArrowUp','dziobDol'],['ArrowLeft','beczkaL'],['ArrowRight','beczkaP']]) {
    assert.ok(KODY_BEZ_DOMYSLNEJ.has(kod));
    inp.keyDown(kod);
    wejscieLotuZAkcji(inp,w);
    assert.deepEqual(Object.keys(w).filter(k=>w[k]),[pole]);
    inp.keyUp(kod);
  }
  for (const k of ['ArrowLeft','KeyD','ArrowDown','KeyF']) inp.keyDown(k);
  wejscieLotuZAkcji(inp,w);
  assert.ok(w.beczkaL && w.prawo && w.dziobGora && w.dol);
  inp.clear();
  wejscieLotuZAkcji(inp,w);
  assert.ok(Object.values(w).every(v=>v===false));
});

test('Alt: wolna kamera przy PUSZCZENIU, tylko bez innego klawisza i utraty fokusu w trakcie', () => {
  const t = utworzStukniecia();
  // samo stuknięcie (z powtórzeniami przytrzymanego Alt)
  t.wcisniety('AltLeft'); t.wcisniety('AltLeft'); t.wcisniety('AltLeft');
  assert.equal(t.puszczony('AltLeft'), 'kamera.wolna');
  assert.equal(t.puszczony('AltLeft'), null, 'drugie puszczenie bez wciśnięcia nic nie robi');
  t.wcisniety('AltRight'); assert.equal(t.puszczony('AltRight'), 'kamera.wolna');
  // Alt + Tab, Alt + F4, Alt + strzałka — inny klawisz w trakcie
  for (const inny of ['Tab', 'F4', 'ArrowLeft', 'Digit1']) {
    t.wcisniety('AltLeft'); t.wcisniety(inny); t.puszczony(inny);
    assert.equal(t.puszczony('AltLeft'), null, `Alt + ${inny}`);
  }
  // inny klawisz trzymany przed Alt, puszczony w trakcie — też nie
  t.wcisniety('KeyW'); t.wcisniety('AltLeft'); t.puszczony('KeyW');
  assert.equal(t.puszczony('AltLeft'), 'kamera.wolna', 'trzymany W przed Alt nie rozbraja (wciśnięty wcześniej)');
  // utrata fokusu (Alt + Tab w systemie bywa bez keydown Tab na stronie)
  t.wcisniety('AltLeft'); t.przerwij();
  assert.equal(t.puszczony('AltLeft'), null);
  // oba Alty naraz
  t.wcisniety('AltLeft'); t.wcisniety('AltRight');
  assert.equal(t.puszczony('AltRight'), null); assert.equal(t.puszczony('AltLeft'), null);
});

test('mapa układu: te same stałe co stara gra (świat 12 mln, Słońce w środku, ziarno stałe), start poza ringiem Ziemi', () => {
  assert.equal(ziarnoZAdresu(''), ZIARNO_STARTU);
  assert.equal(ziarnoZAdresu('?ziarno=12345'), 12345);
  const u = zbudujUklad();
  assert.equal(u.worldSize, 12_000_000);
  assert.equal(u.SUN.x, 6_000_000); assert.equal(u.SUN.y, 6_000_000);
  for (const id of ['earth', 'mars', 'jupiter']) assert.ok(u.planets.some((p) => p.id === id), id);
  const u2 = zbudujUklad();
  assert.deepEqual(u.planets.map((p) => [p.x, p.y]), u2.planets.map((p) => [p.x, p.y]));
  const s = miejsceStartu(u, 2400), e = s.ziemia;
  const d = Math.hypot(s.x - e.x, s.y - e.y);
  blisko(d, s.ringR + 2400, 1e-6);
  // na zachód od Ziemi (jeden świat: kamera 40° widzi start, nie za kulą — test w jedenSwiat)
  blisko(s.y, e.y, 1e-6); assert.ok(s.x < e.x);
});

test('HUD: prędkość pozioma, kurs, wysokość nad płaszczyzną, pion', () => {
  const a = Math.PI / 2, R = [Math.cos(a), -Math.sin(a), 0, Math.sin(a), Math.cos(a), 0, 0, 0, 1];
  const o = odczytHud({ pos: [0, 0, 260], R }, { x: 30, y: 40, z: -12.4 }, 10);
  assert.deepEqual(o, { v: 50, kurs: 0, z: 250, vz: -12 });
});
