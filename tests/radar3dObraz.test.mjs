// Radar 3D kokpitu — obraz „dysk z nóżkami” (`src/ui/radar3d/`: obraz, rzut, dysk, podklad, uklad): rzut i skala wysokości,
// zasady obrazu na każdej scenie (`wejscie.js`), wskazywanie, tłum, napisy. Widok i wejście: `radar3d.test.mjs`.
import test from 'node:test';
import assert from 'node:assert/strict';
import { elipsa, katNaEkranie, koloWDysku, naDysk, rzutuj, scisnijWysokosc, ustawRzut } from '../src/ui/radar3d/rzut.js';
import { POLNOC, utworzDysk } from '../src/ui/radar3d/dysk.js';
import { granice, szerNapisu, utworzUklad } from '../src/ui/radar3d/uklad.js';
import { BARWY_RADARU, thetaKamery, ustawKadr, utworzWejscie, zRadaru } from '../src/ui/radar3d/wejscie.js';
import { angleDelta } from '../src/ui/radar/radarTracker.js';
import { SCENY, encja } from '../scripts/webgpu/radar3d-sceny.mjs';
import { allocatedBytes, untilSteady } from './helpers/alokacje.mjs';
import { PlotnoCiche, PlotnoTestowe, radarGry, widokSceny } from './helpers/radar3dScena.mjs';

const BARWA = { hostile: BARWY_RADARU.wrog, friendly: BARWY_RADARU.swoj, neutral: BARWY_RADARU.neutralny };
const kadr = (W = 629, H = 248) => ustawKadr(utworzWejscie().kadr, W, H, 1);
const rzut = (W, H) => ustawRzut(kadr(W, H));

test('skala wysokości rośnie, jest symetryczna, czytelna przy ±60 i ±1000 j.', () => {
  assert.equal(scisnijWysokosc(0), 0);
  let p = 0;
  for (const dz of [10, 60, 200, 600, 1000, 3000, 4000]) {
    const v = scisnijWysokosc(dz);
    assert.ok(v > p, `rośnie przy ${dz}`);
    assert.equal(scisnijWysokosc(-dz), -v);
    p = v;
  }
  assert.ok(scisnijWysokosc(60) > 0.2, '±60 j. widać');
  assert.ok(scisnijWysokosc(1000) < 0.8, '±1000 j. nie na końcu skali');
  assert.equal(scisnijWysokosc(50000), 1);
});

test('rzut — środek, prawo, głąb mniejszy od bliży, wysokość w górę ekranu, odwrotność', () => {
  const r = rzut(), q = {}, d = {};
  rzutuj(r, 0, 0, 0, q);
  assert.ok(Math.abs(q.x - r.cx) < 1e-9 && Math.abs(q.y - r.cy) < 1e-9 && q.s === 1);
  const dal = rzutuj(r, 0, 1, 0, {}), bliz = rzutuj(r, 0, -1, 0, {});
  assert.ok(dal.y < r.cy && bliz.y > r.cy && dal.s < 1 && bliz.s > 1);
  assert.ok(rzutuj(r, 0.4, 0.2, 0.5, {}).y < rzutuj(r, 0.4, 0.2, 0, {}).y);
  assert.ok(rzutuj(r, 0.4, 0.2, -0.5, {}).y > rzutuj(r, 0.4, 0.2, 0, {}).y);
  assert.equal(rzutuj(r, 0.4, 0.2, 0.9, {}).x, rzutuj(r, 0.4, 0.2, 0, {}).x, 'nóżka pionowa na ekranie');
  for (const [X, Y] of [[0.3, 0.8], [-0.9, -0.1], [0.05, -0.95]]) {
    rzutuj(r, X, Y, 0, q);
    assert.ok(naDysk(r, q.x, q.y, d));
    assert.ok(Math.abs(d.X - X) < 1e-9 && Math.abs(d.Y - Y) < 1e-9);
  }
  assert.equal(naDysk(r, 10, r.yh - 1, d), false);
});

test('elipsa okręgu przechodzi przez rzuty punktów okręgu', () => {
  const r = rzut(), e = {}, q = {};
  for (const ro of [0.25, 0.5, 1]) {
    elipsa(r, ro, e);
    for (let a = 0; a < 6.28; a += 0.37) {
      rzutuj(r, Math.cos(a) * ro, Math.sin(a) * ro, 0, q);
      const v = ((q.x - r.cx) / e.a) ** 2 + ((q.y - e.y) / e.b) ** 2;
      assert.ok(Math.abs(v - 1) < 1e-9, `ro ${ro}, kąt ${a}: ${v}`);
    }
  }
});

// pierwszy z testów rysowania: kod widzi jedno płótno (puste metody się wklejają); po testach z drugim V8 pakuje liczby
// przy każdym wywołaniu
test('bez alokacji na klatkę w stanie ustalonym', async () => {
  const { widok, zegar, we } = widokSceny('tlok');
  const ctx = new PlotnoCiche();
  let kat = 0;
  const klatka = () => { kat += 0.004; zegar.t += 4; widok.odswiez(); widok.klatka(ctx, zegar.t, kat); };
  for (let i = 0; i < 400; i++) klatka();
  // próg: liczby zmiennoprzecinkowe stempli (~16 B na symbol) i rzutu; obiekt albo napis na kontakt go przekracza
  const n = 60, prog = 1500 + 80 * we.slady.length;
  const b = await untilSteady(() => allocatedBytes(klatka, n) / n, (v) => v < prog, { warm: () => { for (let i = 0; i < 120; i++) klatka(); }, rounds: 12 });
  assert.ok(b < prog, `alokacja na klatkę: ${Math.round(b)} B`);
});

const migawka = (we) => JSON.stringify([we.okret, we.theta, we.zasieg, we.czas, we.kadr, we.teren.kule, we.teren.pierscienie, we.teren.pasy, we.celeFabuly.map((m) => [m.etykieta, m.x, m.y]),
  we.slady.map((t) => [t.sx, t.sy, t.sz, t.no, t.classified, t.locked, t.selected, t.objective, t.dist, t.pingT, Object.keys(t).length])]);

for (const scena of Object.keys(SCENY)) {
  test(`scena „${scena}” — rysunek poprawny, wejście nietknięte, wskazania w płótnie`, () => {
    for (const skala of [4 / 3, 0.833, 2.5]) {
      const { widok, zegar, we, obraz } = widokSceny(scena, skala);
      const ctx = new PlotnoTestowe();
      for (let i = 0; i < 24; i++) {
        zegar.t += 1000 / 60;
        const kat = angleDelta(0, i * 0.27);
        widok.odswiez();
        assert.equal(widok.klatka(ctx, zegar.t, thetaKamery([Math.cos(kat), Math.sin(kat), 0])), true);
        assert.ok(Math.abs(angleDelta(we.theta, kat)) < 1e-9, 'orientacja kamery');
        const przed = migawka(we);
        obraz.rysuj(ctx, we);
        assert.equal(migawka(we), przed, 'wejście bez zmian');
        assert.deepEqual(ctx.zle, [], `skala ${skala}, klatka ${i}`);
        assert.equal(ctx.stos, 0, 'save / restore sparowane');
        for (const w of obraz.wskazania()) {
          assert.ok(we.slady.includes(w.slad), 'wskazanie należy do śladu z wejścia');
          assert.ok(w.x >= 0 && w.x <= we.kadr.W && w.y >= 0 && w.y <= we.kadr.H, `symbol w płótnie: ${w.slad.name} (${w.x.toFixed(1)}, ${w.y.toFixed(1)})`);
          assert.ok(w.r > 0);
        }
      }
      assert.ok(ctx.rysunki > 0);
    }
  });
}

test('wskazanie myszą trafia w narysowany kontakt, pusto poza nimi', () => {
  for (const scena of ['bitwa', 'wysokosci', 'tlok']) {
    const { widok, zegar, we, obraz } = widokSceny(scena);
    widok.klatka(new PlotnoTestowe(), zegar.t + 16, 0);
    const W = obraz.wskazania();
    assert.ok(W.length >= 8, `${scena}: narysowane kontakty (${W.length})`);
    let samotne = 0;
    for (const w of W) {
      const t = widok.pick(w.x, w.y, 1);
      assert.ok(t, `${scena}: klik w środek symbolu daje kontakt`);
      const sasiad = W.some((q) => q !== w && Math.hypot(q.x - w.x, q.y - w.y) < 3 * (q.r + w.r));
      if (!sasiad) { samotne++; assert.equal(t, w.slad, `${scena}: ${w.slad.name}`); }
      const blisko = W.find((q) => q.slad === t);
      assert.ok(blisko && Math.hypot(blisko.x - w.x, blisko.y - w.y) <= Math.max(blisko.r, 1) * 1.6 + 1, 'wskazany symbol leży pod kursorem');
    }
    if (scena !== 'tlok') assert.ok(samotne >= 3);
    assert.equal(widok.pick(-50, -50, 6), null);
    assert.equal(we.slady.length >= W.length, true);
  }
});

test('kąt klina na ekranie = kierunek ruchu rzutu punktu', () => {
  const r = rzut(), a = {}, b = {};
  for (const [X, Y, vX, vY] of [[0, 0, 1, 0], [0.4, 0.6, 0.3, -1], [-0.7, -0.5, -1, 0.2], [0.1, 0.9, 0, 1]]) {
    rzutuj(r, X, Y, 0, a);
    rzutuj(r, X + vX * 1e-5, Y + vY * 1e-5, 0, b);
    const d = Math.atan2(b.y - a.y, b.x - a.x) - katNaEkranie(r, X, Y, vX, vY);
    assert.ok(Math.abs(Math.atan2(Math.sin(d), Math.cos(d))) < 1e-3, `(${X}, ${Y}) → (${vX}, ${vY})`);
  }
});

test('koło podkładu przycięte do dysku — cztery stany, łuki leżą w dysku i w kole, także dla planety większej od zasięgu', () => {
  const k = {};
  assert.equal(koloWDysku(3, 0, 1, k).stan, 0);
  assert.equal(koloWDysku(0.2, -0.1, 0.5, k).stan, 1);
  assert.equal(koloWDysku(1, 1, 12, k).stan, 2);
  for (const [X, Y, ro] of [[1.1, 0.3, 0.6], [-17.6, 2, 17.4], [0.9, 0, 0.5], [0, -12, 12.5]]) {
    koloWDysku(X, Y, ro, k);
    assert.equal(k.stan, 3, `(${X}, ${Y}, ${ro})`);
    for (let i = 0; i <= 10; i++) {
      const a = k.a0 + (k.a1 - k.a0) * i / 10, b = k.b0 + (k.b1 - k.b0) * i / 10;
      assert.ok(Math.hypot(X + Math.cos(a) * ro, Y + Math.sin(a) * ro) <= 1 + 1e-9, 'łuk koła w dysku');
      assert.ok(Math.hypot(Math.cos(b) - X, Math.sin(b) - Y) <= ro + 1e-9, 'łuk brzegu w kole');
    }
    // koniec łuku koła = początek łuku brzegu (obszar domyka się bez skoku)
    assert.ok(Math.hypot(X + Math.cos(k.a1) * ro - Math.cos(k.b0), Y + Math.sin(k.a1) * ro - Math.sin(k.b0)) < 1e-9);
    assert.ok(Math.hypot(X + Math.cos(k.a0) * ro - Math.cos(k.b1), Y + Math.sin(k.a0) * ro - Math.sin(k.b1)) < 1e-9);
  }
});

/** Połowa szerokości szyby na wysokości y. */
const polSzyby = (K, y) => (y <= K.szyba.y ? K.szyba.gora + (K.szyba.zlam - K.szyba.gora) * y / K.szyba.y : K.szyba.zlam + (K.szyba.dol - K.szyba.zlam) * (y - K.szyba.y) / (K.H - K.szyba.y));

test('symbol zostaje w szybie wieżyczki', () => {
  for (const [W, H] of [[629, 248], [393, 155]]) {
    const K = kadr(W, H), out = {}, prom = 4 * K.u;
    for (let x = K.srodek.x - 101 * K.u; x <= K.srodek.x + 101 * K.u; x += 5) {
      granice(K, x, prom, out);
      assert.ok(out.gora - prom >= 0 && Math.abs(x - K.srodek.x) + prom <= polSzyby(K, out.gora) + 1e-6, `x ${x}`);
      assert.ok(out.dol + prom <= K.dol && out.gora < out.dol);
    }
  }
});

test('napisy nie nachodzą na siebie, stoją w szybie, omijają to, co zasłoniłyby najdrożej, bez miejsca — brak napisu', () => {
  const K = kadr(), uk = utworzUklad(), P = [], X = K.srodek.x;
  uk.zacznij(K);
  const szer = szerNapisu(K, 'PRZEMYTNIK'), wys = K.czcionka * 2;
  for (const [x, y] of [[X, 140], [X, 140], [80, 130], [560, 130], [X, 236]]) {
    if (!uk.znajdz(x, y, 5, szer, wys)) continue;
    P.push([uk.x, uk.y, uk.x + szer, uk.y + wys]);
  }
  assert.ok(P.length >= 4);
  for (let i = 0; i < P.length; i++) {
    const [x0, y0, x1, y1] = P[i];
    assert.ok(y0 >= 0 && y1 <= K.dol);
    for (const x of [x0, x1]) assert.ok(Math.abs(x - X) <= polSzyby(K, y0) + 1e-6, 'róg w szybie');
    for (let j = 0; j < i; j++) { const q = P[j]; assert.ok(x0 >= q[2] || x1 <= q[0] || y0 >= q[3] || y1 <= q[1], `napisy ${i} i ${j}`); }
  }
  uk.zacznij(K);
  assert.ok(uk.znajdz(X, 140, 5, szer, wys, (x0) => (x0 > X ? 5 : 0)));
  assert.ok(uk.x < X, 'droższa prawa strona przegrywa');
  assert.equal(uk.znajdz(X, 140, 5, K.W * 2, wys), false);
});

test('podpis obok symbolu przy dolnym skraju szyby zsuwa się w górę, a nie nad symbol', () => {
  for (const [W, H] of [[629, 248], [393, 155]]) {
    const K = kadr(W, H), uk = utworzUklad(), wys = K.czcionka * 2.15, szer = szerNapisu(K, '6,96 km, 640 m niżej'), y = K.dol - 11 * K.u;
    uk.zacznij(K);
    assert.ok(uk.znajdz(K.W * 0.74, y, 7 * K.u, szer, wys, () => 0, 0), `${W} × ${H}`);
    assert.equal(uk.strona, -1);
    assert.ok(uk.y + wys <= K.dol - 1 && uk.y < y && uk.y + wys > y, 'na wysokości symbolu');
  }
});

test('litera N nie styka się z opisami okręgów w żadnym obrocie (opisy przechodzą na drugą stronę dysku)', () => {
  const q = { x: 0, y: 0, s: 1 };
  for (const [W, H] of [[629, 248], [393, 155]]) for (const zasieg of [5000, 10000, 20000, 40000, 60000]) {
    const K = kadr(W, H), r = ustawRzut(K), we = utworzWejscie(), dysk = utworzDysk(), px = K.czcionka * 0.27, py = K.czcionka * 0.4;
    we.kadr = K; we.zasieg = zasieg; we.zasiegStaly = true;
    dysk.przygotuj(r, we, 1);
    let wOpisach = 0;
    for (let st = 0; st < 360; st += 2) {
      const c = Math.cos(st * Math.PI / 180), s = Math.sin(st * Math.PI / 180);
      dysk.siatka(new PlotnoCiche(), r, we, 1, c, s);
      rzutuj(r, s * POLNOC, c * POLNOC, 0, q);
      assert.equal(dysk.zaslonieteOpisy(K, q.x - px, q.y - py, q.x + px, q.y + py), 0, `${W} × ${H}, ${zasieg / 1000} km, obrót ${st}°`);
      wOpisach += dysk.zaslonieteOpisy(K, 0, 0, K.W, K.H) > 0 ? 1 : 0;
    }
    assert.equal(wOpisach, 180, 'opisy są zawsze po którejś stronie');
  }
});

/** Płótno zapisujące prostokąty (nóżki, kropki) z barwą wypełnienia. */
class Spis extends PlotnoTestowe {
  constructor() { super(); this.prost = []; this.wypelnione = []; this.wypelnienia = []; }
  beginPath() { this.prost = []; }
  rect(x, y, w, h) { super.rect(x, y, w, h); this.prost.push({ x, y, w, h }); }
  fill() {
    super.fill();
    this.wypelnienia.push({ barwa: this.fillStyle, prostokatow: this.prost.length });
    for (const p of this.prost) this.wypelnione.push({ ...p, barwa: this.fillStyle });
  }
}
const klatkaSceny = (scena) => {
  const w = widokSceny(scena), ctx = new Spis();
  w.widok.klatka(ctx, w.zegar.t + 16, 0);
  return { ...w, ctx, W: w.obraz.wskazania(), lw: Math.max(1, Math.round(0.75 * w.we.kadr.u)) };
};

test('nóżka od stopy do symbolu — nad płaszczyzną jedna pełna kreska, pod nią przerywana', () => {
  const { ctx, W, lw } = klatkaSceny('wysokosci');
  for (const w of W) {
    const dz = Number(w.slad.name);
    if (!dz) continue;
    // nad i pod dyskiem bywa kontakt w tej samej kolumnie — rozróżnia je barwa strony
    const x = Math.round(w.x) - (lw >> 1), rgb = BARWA[w.slad.aff], kr = ctx.wypelnione.filter((p) => p.w === lw && p.x === x && p.barwa.startsWith(`rgba(${rgb}`));
    if (dz > 0) {
      assert.equal(kr.length, 1, `${w.slad.name}: jedna kreska`);
      assert.ok(kr[0].y >= w.y && kr[0].y + kr[0].h <= w.ys + 1);
    } else if (dz < -100) {
      assert.ok(kr.length >= 2, `${w.slad.name}: przerywana (${kr.length})`);
      assert.ok(kr.every((p) => p.y >= w.ys - 1 && p.y + p.h <= w.y + 1));
    }
    assert.equal(Math.sign(w.ys - w.y), Math.sign(dz), `${w.slad.name}: strona płaszczyzny`);
  }
});

test('tłum neutralnych to kropki bez nóżek, przemytnik (cel misji) ma nóżkę, podpis i pierwszeństwo klikania', () => {
  const napisy = [], stary = PlotnoCiche.prototype.fillText;
  PlotnoCiche.prototype.fillText = function (t) { napisy.push(t); };
  let k;
  try { k = klatkaSceny('tlok'); } finally { PlotnoCiche.prototype.fillText = stary; }
  const { ctx, W, widok, s, lw } = k;
  const zly = s.znaki.get('przemytnik').entity, w = W.find((q) => q.slad.key === zly);
  const kreski = ctx.wypelnione.filter((p) => p.w === lw && p.h !== p.w);
  assert.ok(kreski.length > 0 && kreski.every((p) => p.x === Math.round(w.x) - (lw >> 1)), 'nóżkę ma tylko cel misji');
  assert.ok(ctx.wypelnione.filter((p) => p.w >= 2 && p.w === p.h).length >= 100, 'kropki tłumu');
  assert.ok(napisy.includes('PRZEMYTNIK'));
  // klik w przemytnika wybiera jego, także obok środka, gdzie leżą kropki tłumu
  assert.equal(widok.pick(w.x, w.y, 6)?.key, zly);
  assert.equal(widok.pick(w.x + 1.5, w.y - 1.5, 8)?.key, zly);
  // kursor na celu misji: jeden podpis (etykieta misji + liczby), bez drugiego napisu obok
  const podKursorem = [];
  PlotnoCiche.prototype.fillText = function (t) { podKursorem.push(t); };
  try {
    widok.ustawKadr(k.we.kadr.W, k.we.kadr.H, 1);   // świeże stemple napisów
    widok.setHover(w.x, w.y);
    widok.klatka(new Spis(), k.zegar.t + 48, 0);
  } finally { PlotnoCiche.prototype.fillText = stary; }
  assert.ok(podKursorem.some((t) => /km, \d+ m (wyżej|niżej)/.test(t)));
  assert.ok(!podKursorem.includes(zly.nazwa));
});

test('po odświeżeniu wiązką symbol dojeżdża na nowe miejsce, a w locie po prostej nie zostaje w tyle', () => {
  const { we, obraz } = widokSceny('bitwa'), ctx = new PlotnoCiche();
  const t = we.slady.find((q) => q.kind === 'ship' && q.aff === 'hostile' && !q.locked);
  const miejsce = () => { const w = obraz.wskazania().find((q) => q.slad === t); return [w.xs, w.ys]; };
  const wzor = ustawRzut(we.kadr), p = { X: 0, Y: 0, Z: 0 }, q = { x: 0, y: 0, s: 1 };
  const prawdziwe = () => {
    zRadaru((t.sx - we.okret.x) / we.zasieg, (t.sy - we.okret.y) / we.zasieg, 0, Math.cos(we.theta), Math.sin(we.theta), p);
    rzutuj(wzor, p.X, p.Y, 0, q);
    return [q.x, q.y];
  };
  const rozjazd = () => { const a = miejsce(), b = prawdziwe(); return Math.hypot(a[0] - b[0], a[1] - b[1]); };
  const klatka = () => { we.dt = 1 / 60; we.czas += 1 / 60; t.sx += t.svx / 60; t.sy += t.svy / 60; obraz.rysuj(ctx, we); };
  t.sx = we.okret.x + 0.3 * we.zasieg; t.sy = we.okret.y; t.svx = 600; t.svy = -350;
  for (let i = 0; i < 90; i++) klatka();
  assert.ok(rozjazd() < 1e-6, `lot po prostej: ${rozjazd()}`);
  t.sx -= 0.15 * we.zasieg;   // zwrot między odświeżeniami
  const skok = rozjazd();
  assert.ok(skok > 5);
  klatka();
  assert.ok(rozjazd() > skok * 0.8, 'pierwsza klatka nie przeskakuje');
  for (let i = 0; i < 45; i++) klatka();
  assert.ok(rozjazd() < 0.1, `po 0,75 s: ${rozjazd()}`);
  // ten sam ślad dla nowego bytu (miejsce puli rakiet użyte ponownie) — od razu na swoim miejscu
  t.sx = we.okret.x - 0.4 * we.zasieg; t.sy = we.okret.y + 0.2 * we.zasieg; t.bornT = we.czas;
  klatka();
  assert.ok(rozjazd() < 1e-6, `nowy byt: ${rozjazd()}`);
});

test('strumień neutralnych przechodzi POD własnym okrętem — środek radaru zostaje widoczny', () => {
  const { ctx, we } = klatkaSceny('tlok');
  const okret = ctx.wypelnienia.findLastIndex((q) => q.barwa === `rgba(${BARWY_RADARU.okret}, 1.000)`);
  const kropki = ctx.wypelnienia.map((q, i) => (q.prostokatow > 20 && q.barwa.startsWith(`rgba(${BARWY_RADARU.neutralny}`) ? i : -1)).filter((i) => i >= 0);
  assert.ok(okret > 0 && kropki.length > 0, `okręt ${okret}, partie kropek ${kropki.length}`);
  assert.ok(Math.max(...kropki) < okret);
  assert.ok(we.slady.length > 100);
});

test('namierzony i cel misji poza zasięgiem mają grot na skraju dysku i są klikalne', () => {
  const { W, widok, we } = klatkaSceny('poza');
  const daleko = W.filter((w) => w.slad.dist > we.zasieg);
  assert.equal(daleko.length, 2);
  const r = rzut(we.kadr.W, we.kadr.H), d = {};
  for (const w of daleko) {
    naDysk(r, w.x, w.y, d);
    assert.ok(Math.hypot(d.X, d.Y) > 0.85 && Math.hypot(d.X, d.Y) <= 1.001, 'na skraju');
    assert.ok(d.X * (w.slad.sx - we.okret.x) - d.Y * (w.slad.sy - we.okret.y) > 0, 'w stronę celu');
    assert.equal(widok.pick(w.x, w.y, 6), w.slad);
  }
});

test('klik i rączka biorą kontakt do namierzenia przed maszyną i częścią, które leżą bliżej kursora', () => {
  const okret = encja({ x: 7000, y: -6000, z: 300, typ: 'battleship', strona: 'wrog', nazwa: 'BELLATOR', dl: 620 });
  const wysoki = encja({ x: -6000, y: -8000, z: 3000, typ: 'destroyer', strona: 'wrog', nazwa: 'SCYTHE', dl: 260 });
  const wrak = encja({ x: -9000, y: 3000, z: -200, typ: 'battleship', strona: 'wrog', nazwa: 'IRON SKULL', isWreck: true, dzialajacy: false });
  const daleki = encja({ x: 120000, y: 4000, nazwa: 'KOBOLD' });
  const maszyna = (x, y, z) => encja({ x, y, z, typ: 'fighter', strona: 'wrog', nazwa: 'MYŚLIWIEC', dl: 24, fighter: true });
  const obok = [maszyna(7350, -6000, 300), maszyna(7000, -6500, 420), maszyna(6600, -5800, 250)];
  const przyStopie = maszyna(-6000, -8000, 0), sama = maszyna(9000, 6000, 100);
  const czesc = encja({ x: -9400, y: 3000, z: -200, typ: 'wreck', nazwa: 'IRON SKULL — część', czesc: true, isWreck: true });
  const R = radarGry({ npcs: [okret, wysoki, wrak, daleki], maszyny: [...obok, przyStopie, sama], czesci: [czesc] },
    { cele: new Map([['przemytnik', { okret: daleki._ok.id, label: 'PRZEMYTNIK' }]]) });
  R.graj(4);
  const promien = 6.5 * R.we.kadr.u;
  // punkt = środek symbolu, którego namierzyć się nie da; obok, w promieniu wskazania, okręt (albo jego stopa na dysku)
  for (const [m, cel] of [...obok.map((q) => [q, okret]), [przyStopie, wysoki], [czesc, wrak]]) {
    const w = R.symbol(m), c = R.symbol(cel), d = m === przyStopie ? Math.hypot(w.x - c.xs, w.y - c.ys) : Math.hypot(w.x - c.x, w.y - c.y);
    assert.ok(d < promien * 0.75, `${m.nazwa}: ${cel.nazwa} w promieniu wskazania (${d.toFixed(1)} px)`);
    R.mysz('pointermove', w.x, w.y);
    assert.equal(R.raczka(), true, `${cel.nazwa}: rączka`);
    R.mysz('click', w.x, w.y);
    assert.equal(R.wybrane.at(-1)?.key.nazwa, cel.nazwa, `klik w ${m.nazwa}`);
  }
  // sama maszyna i cel misji za zasięgiem namiaru: kontakt jest wskazany (podpis pod kursorem), ale bez rączki
  for (const m of [sama, daleki]) {
    const w = R.symbol(m);
    R.mysz('pointermove', w.x, w.y);
    assert.ok(R.widok.pick(w.x, w.y, promien)?.key === m, m.nazwa);
    assert.equal(R.raczka(), false, `${m.nazwa}: bez rączki`);
  }
  R.mysz('pointermove', 2, 2);
  assert.equal(R.raczka(), false);
});
