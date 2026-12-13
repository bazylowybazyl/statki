// Nowa gra 3D (krok 1, `gra.html`, reguła `gra-3d`): czyste części powłoki — adapter układów (fizyka ↔ scena ↔ gra 2D),
// kamera (pochylona z prawdziwą wysokością, wolna, promień strzału), rejestr akcji wejścia, mapa układu i miejsce startu.
import test from 'node:test';
import assert from 'node:assert/strict';
import { utworzUklad, fizykaNaScene, scenaNaFizyke, fizykaNaGre, graNaFizyke, kursNawigacyjny, yawZMacierzy, kameraNadPunktem, scenaNaEkranPochylony } from '../src/gra/uklad.js';
import { utworzKamere, krokKamery, przelaczTryb, kolko, bazaWolnej, kwaternionBazy, odlegloscWolnej, promienEkranu, KAMERA_GRY } from '../src/gra/kamera.js';
import { AKCJE_GRY, UKLAD_KLAWISZY_GRY, akcjaZbocza, utworzStukniecia, utworzWejscieGry, wejscieLotuZAkcji, sciagaKlawiszy } from '../src/gra/akcje.js';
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

test('kamera: krok trybu gra daje kamerę Core3D (tilt 40°, zoom w sprężynie log), kółko zmienia tylko cel', () => {
  const k = utworzKamere(1600, 900), u = utworzUklad(0, 0);
  const z0 = k.zoom;
  kolko(k, -500);
  assert.ok(k.zoomCel > z0 && k.zoom === z0);
  const c = krokKamery(k, { dt: 1 / 60, u, poza: [0, 0, 0], v: [0, 0] });
  assert.equal(c, k.cam);
  blisko(c.tilt, KAMERA_GRY.tiltDeg * Math.PI / 180);
  assert.ok(c.zoom > z0 && c.zoom < k.zoomCel);
  for (let i = 0; i < 600; i++) krokKamery(k, { dt: 1 / 60, u, poza: [0, 0, 0], v: [0, 0] });
  blisko(k.zoom, k.zoomCel, 1e-9);
  kolko(k, 1e6);
  assert.equal(k.zoomCel, KAMERA_GRY.zoomMin);
});

test('wolna kamera: baza ortonormalna, kwaternion obraca osie three na bazę, skala jak kadr pochylony', () => {
  const b = bazaWolnej(-35, 62, { prawo: [0, 0, 0], gora: [0, 0, 0], przod: [0, 0, 0] });
  const dot = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
  blisko(dot(b.prawo, b.gora), 0); blisko(dot(b.prawo, b.przod), 0); blisko(dot(b.gora, b.przod), 0);
  blisko(dot(b.przod, b.przod), 1);
  const q = kwaternionBazy(b, { x: 0, y: 0, z: 0, w: 1 });
  // obrót wektora (0, 0, −1) kwaternionem = przód
  const v = [0, 0, -1], { x, y, z, w } = q;
  const tx = 2 * (y * v[2] - z * v[1]), ty = 2 * (z * v[0] - x * v[2]), tz = 2 * (x * v[1] - y * v[0]);
  const r = [v[0] + w * tx + (y * tz - z * ty), v[1] + w * ty + (z * tx - x * tz), v[2] + w * tz + (x * ty - y * tx)];
  for (let i = 0; i < 3; i++) blisko(r[i], b.przod[i], 1e-9);
  // odległość: 1 j. na `zoom` px w środku kadru
  const d = odlegloscWolnej(0.5, 900, 50);
  blisko(900 / (2 * d * Math.tan(25 * Math.PI / 180)), 0.5, 1e-9);
  const k = utworzKamere(1600, 900);
  assert.equal(przelaczTryb(k), 'wolna');
  assert.equal(k.kat, KAMERA_GRY.katWolnej);
  const f = krokKamery(k, { dt: 0, u: utworzUklad(1e6, 2e6), poza: [10, 20, 30], v: [0, 0] });
  assert.equal(f.mode, 'free3d');
  const dd = Math.hypot(f.position.x - (1e6 + 10), f.position.y - (2e6 + 20), f.position.z - 30);
  blisko(dd, odlegloscWolnej(k.zoom, 900), 1e-6);
  assert.equal(przelaczTryb(k), 'gra');
});

test('promień strzału z kamery pochylonej trafia w punkt płaszczyzny pod kursorem (środek kadru = środek kamery)', () => {
  const k = utworzKamere(1600, 900), u = utworzUklad(0, 0);
  krokKamery(k, { dt: 0, u, poza: [0, 0, 0], v: [0, 0] });
  const r = promienEkranu(k, 800, 450);
  const t = r.o[2] / -r.d[2];
  blisko(r.o[0] + r.d[0] * t, k.cam.x, 1e-6);
  blisko(r.o[1] + r.d[1] * t, -k.cam.y, 1e-6);
  // punkt ekranu → płaszczyzna → z powrotem na ekran (lustro rzutu)
  const r2 = promienEkranu(k, 1200, 200), t2 = r2.o[2] / -r2.d[2], e = [0, 0];
  scenaNaEkranPochylony(k.cam, r2.o[0] + r2.d[0] * t2, r2.o[1] + r2.d[1] * t2, 0, 1600, 900, e);
  blisko(e[0], 1200, 1e-6); blisko(e[1], 200, 1e-6);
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
  // krok 4: klawisze deweloperskie kroku 1 na F5 / F8 / F9, litery T / X i Tab — interfejs
  assert.equal(akcjaZbocza('F5'), 'scena.taran');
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
