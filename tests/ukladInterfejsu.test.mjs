// Układ interfejsu gracza: miejsca i rozmiary elementów, zapis, przyciąganie, strefy pasa (`src/gra/interfejs/ukladGracza.js`, `kokpit.js`).
import test from 'node:test';
import assert from 'node:assert/strict';
import { ELEMENTY, IDY, ROZMIAR, UkladGracza, arkuszPaneli, przyciagnij } from '../src/gra/interfejs/ukladGracza.js';
import { ustawEkran, utworzEkran } from '../src/gra/interfejs/rysik.js';

const okno = (W, H) => ustawEkran(utworzEkran(), W, H, 1), OKNA = [[1366, 768], [1920, 1080], [2560, 1440], [5120, 1440]];
const magazyn = (tekst = null) => ({ tekst, getItem() { return this.tekst; }, setItem(k, v) { this.tekst = v; }, removeItem() { this.tekst = null; } });
const nowy = (W, H, m = null) => { const U = new UkladGracza(m); U.przelicz(okno(W, H)); return U; };
const pole = (U, id) => { const M = U.miejsca[id]; return [M.x0, M.y0, M.x1, M.y1]; };
const blisko = (a, b, e = 0.01, opis = '') => a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) <= e, `${opis} [${i}]: ${v} zamiast ${b[i]}`));

test('bez zmian gracza każdy element stoi tam, gdzie go zaprojektowano, i nic nie trafia do zapisu', () => {
  for (const [W, H] of OKNA) {
    const m = magazyn(), U = nowy(W, H, m), { s } = U.E;
    for (const id of IDY) { const M = U.miejsca[id]; assert.equal(M.wlasne, false); if (!ELEMENTY[id].dom) assert.deepEqual([M.x, M.y, M.s], [W / 2, H, s]); assert.ok(M.x0 >= -1 && M.x1 <= W + 1 && M.y0 >= 0 && M.y1 <= H + 1, `${id} poza oknem ${W} × ${H}`); blisko(pole(U, id), U.projekt(id)); }
    assert.equal(U.zmieniony, false); U.zapisz(); assert.equal(m.tekst, null); assert.equal(arkuszPaneli(U), '');
  }
});

test('przestawiony element trzyma się swojej krawędzi po zapisie i w innym oknie', () => {
  const m = magazyn(), U = nowy(5120, 1440, m);
  U.ustaw('radar', 0, 99999, 1.5); U.ustaw('okret', 99999, 0); U.ustaw('lot', 2560 - 176, 700);
  const M = U.miejsca; assert.deepEqual([M.radar.x0, Math.round(M.radar.y1)], [0, 1440]); assert.ok(M.radar.wlasne && !M.radar.gora && !M.radar.prawo);
  assert.ok(Math.abs(M.okret.x1 - 5120) < 1e-6 && M.okret.y0 === 0 && M.okret.gora && M.okret.prawo); assert.ok(Math.abs(M.radar.s - 1.5 * U.E.s) < 1e-9);
  U.zapisz();
  for (const [W, H] of OKNA) {
    const V = nowy(W, H, magazyn(m.tekst)), N = V.miejsca;
    assert.ok(Math.abs(N.radar.x0) < 1e-6 && Math.abs(N.radar.y1 - H) < 1e-6, `radar w rogu okna ${W} × ${H}`); assert.ok(Math.abs(N.okret.x1 - W) < 1e-6 && Math.abs(N.okret.y0) < 1e-6);
    assert.ok(Math.abs((N.lot.x0 + N.lot.x1) / 2 - W / 2) < 0.01 * W, 'środek zostaje środkiem');
    for (const id of IDY) { const p = pole(V, id); assert.ok(p[0] >= -1 && p[1] >= -1 && p[2] <= W + 1 && p[3] <= H + 1, `${id} poza oknem ${W} × ${H}`); }
  }
});

test('rozmiar ma granice, element nie wychodzi poza ekran, a postawiony na swoim miejscu wraca do projektu', () => {
  const U = nowy(1920, 1080), P = U.projekt('radar');
  U.rozmiar('radar', 99); assert.equal(U.el.radar.k, ROZMIAR.max); U.rozmiar('radar', 0.01); assert.equal(U.el.radar.k, ROZMIAR.min);
  U.ustaw('radar', P[0] + 0.4, P[1] - 0.4, 1); assert.equal(U.el.radar, undefined); blisko(pole(U, 'radar'), P);
  U.ustaw('cel', -500, -500, 2.5); let p = pole(U, 'cel'); assert.ok(p[0] === 0 && Math.abs(p[1]) < 1e-6 && p[3] <= 1080.01, 'za wysoki element maleje do okna');
  const M = U.miejsca.okret, x = M.x0, y = M.y0; U.rozmiar('okret', 1.4, x, y); p = pole(U, 'okret'); assert.ok(p[2] <= 1920.01 && p[3] <= 1080.01, 'rośnie, ale zostaje na ekranie');
  U.przywroc('okret'); assert.equal(U.el.okret, undefined); U.przywroc(); assert.equal(U.zmieniony, false);
});

test('całość: rośnie najwyżej tyle, żeby pas zmieścił się w oknie; wezwania zawsze w skali z projektu', () => {
  const A = nowy(1920, 1080), B = nowy(5120, 1440); assert.equal(A.maksCalosc, 1); assert.ok(B.maksCalosc > 1.5);
  for (const U of [A, B]) {
    U.calosc = 1.5; U.przelicz(); const { W, H, s } = U.E, c = Math.min(1.5, U.maksCalosc);
    for (const id of ['bron', 'radar', 'okret', 'systemy']) { const p = pole(U, id); assert.ok(p[0] >= -1 && p[2] <= W + 1 && p[3] <= H + 1, id); assert.ok(Math.abs(U.miejsca[id].s - s * c) < 1e-9); }
    assert.deepEqual([U.wezwania.x, U.wezwania.y, U.wezwania.s], [W / 2, H, s]);
  }
});

test('zepsuty zapis niczego nie psuje, a kopia cofa wszystkie zmiany', () => {
  for (const t of ['{', '[]', '7', '{"el":{"radar":{"k":"x"},"nieznany":{"k":1}},"calosc":null}', '{"el":{"radar":{"k":1,"x":5,"y":0,"dx":0,"dy":0}}}']) assert.equal(nowy(1920, 1080, magazyn(t)).zmieniony, false, t);
  const U = nowy(1920, 1080); U.ustaw('lot', 40, 40, 1.2); const k = JSON.stringify(U.kopia()), p = pole(U, 'lot');
  U.ustaw('lot', 700, 300, 2); U.znaki = 1.6; U.ustaw('bron', 5, 5); U.wczytaj(JSON.parse(k)); assert.equal(JSON.stringify(U.kopia()), k); blisko(pole(U, 'lot'), p);
});

test('przyciąganie: najbliższa linia w zasięgu, środek tylko do linii środka', () => {
  const L = { x: [0, 1000, 400], y: [0, 600], sx: [500], sy: [] };
  assert.deepEqual(przyciagnij([6, 50, 206, 90], L, 9), { dx: -6, dy: 0, lx: 0, ly: null });
  assert.deepEqual(przyciagnij([396, 300, 596, 595], L, 9), { dx: 4, dy: 5, lx: 400, ly: 600 });
  const s = przyciagnij([397, 100, 597, 200], { ...L, x: [0] }, 9); assert.deepEqual([s.dx, s.lx], [3, 500]);
  assert.equal(przyciagnij([297, 100, 503, 200], { ...L, sx: [] }, 9).lx, null, 'środek elementu nie łapie się brzegów sąsiada');
});

test('panele DOM: arkusz tylko dla przestawionych, zaczepiony o tę krawędź, przy której stoją', () => {
  const U = nowy(1920, 1080); U.ustaw('kolej', 1920, 0, 1.2); let css = arkuszPaneli(U);
  assert.match(css, /#kolej-ringu:not\(#_\)\{right:0\.0px!important;left:auto!important;top:0\.0px!important;bottom:auto!important;transform-origin:100% 0;transform:translate\(0,0\) scale\(1\.2000\)\}/); assert.doesNotMatch(css, /lot-planetarny/);
  U.ustaw('przyrzady', 745, 1080); css = arkuszPaneli(U); assert.match(css, /#lot-planetarny[^}]*left:960\.0px!important[^}]*bottom:0\.0px!important[^}]*translate\(-50%,0\)/);
});

test('strefy pasa: układ z projektu bez zmian, przestawione elementy zajmują miejsce tam, gdzie stoją', async () => {
  const plotno = () => ({ width: 0, height: 0, getContext: () => new Proxy({}, { get: (o, k) => o[k] ?? (() => ({ addColorStop() {} })), set: (o, k, v) => { o[k] = v; return true; } }) });
  const dok = globalThis.document; globalThis.document = { createElement: plotno };
  try {
    const { Kokpit } = await import('../src/gra/interfejs/kokpit.js'), U = new UkladGracza(), k = new Kokpit({}, U), S = Array.from({ length: 7 }, () => ({ x0: 0, y0: 0, x1: 0, y1: 0 })), strefy = () => { k.strefy(S[0], S[1], S[2], S.slice(3)); return S.map((r) => [r.x0, r.y0, r.x1, r.y1].map(Math.round)); };
    ustawEkran(k.ekran, 1920, 1080, 1); U.przelicz(k.ekran); const { s } = k.ekran, n = (v) => Math.round(v);
    let q = strefy(); assert.deepEqual(q[1], [960 - 250, 1080 - 214, 960 + 250, 1080].map((v, i) => n(i === 1 ? 1080 - 214 * s : i === 3 ? 1080 : 960 + (i ? 250 : -250) * s))); assert.equal(q[2][1], n(1080 - 200 * s)); assert.deepEqual(q.slice(3), Array(4).fill([0, 0, 0, 0]));
    assert.equal(k.wysokosc, n(226 * s));
    U.ustaw('radar', 700, 0); U.ustaw('okret', 0, 300); q = strefy();
    assert.equal(q[1][1] <= 0 && q[1][3] < 300, true, 'wieżyczka u góry'); assert.deepEqual(q[4], pole(U, 'okret').map(n)); assert.deepEqual(q[3], pole(U, 'lot').map(n));
    assert.ok(q[2][3] > 1000 && q[2][1] > 800, 'wysokość pasa z tego, co stoi na dole, nie z okrętu na środku ekranu'); assert.ok(k.wysokosc < 226 * s && k.wysokosc > 0);
    // wezwania: karty stoją wokół wieżyczki, więc radar wraca między nie
    k.stan.samaWieza = true; q = strefy(); assert.equal(q[1][3], 1080); assert.deepEqual(q.slice(3), Array(4).fill([0, 0, 0, 0])); assert.equal(k.miejsce('radar'), U.wezwania); assert.equal(k.miejsce('okret'), U.miejsca.okret);
  } finally { globalThis.document = dok; }
});
