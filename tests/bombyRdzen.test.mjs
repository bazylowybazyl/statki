// Bomby nowej gry w rdzeniu (`src/okrety-szkielet/walka/bomby.js`): tor, front fali, zrzut (zasięg, przeładowanie,
// blokada), wybuch na okręcie, zrzucający bez obrażeń, tarcza zbiera część fali, kula tnąca plazmy, migawka → lustro,
// powtarzalność.
import test from 'node:test';
import { DLUGI } from './helpers/dlugie.mjs';
import assert from 'node:assert/strict';
import { saDaneOkretow, scenaAi } from './helpers/aiScena.mjs';

const BEZ = saDaneOkretow ? {} : { skip: 'brak danych okrętów (assets/statki-szkielet)' };
const B = await import('../src/okrety-szkielet/walka/bomby.js');
const { DT } = await import('../src/okrety-szkielet/stale.js');

const pozycja = (ok) => { const p = ok.model.bodies[0].pos; return [p.x, p.y, p.z]; };
const kroki = (sc, s) => { for (let i = 0; i < Math.round(s / DT); i++) sc.krok(); };
const plytyCale = (ok) => { let n = 0; for (let o = 0; o < ok.stan.n; o++) if (ok.stan.stan[o] === 0) n++; return n; };

test('bomby: front fali rośnie do zasięgu, tor zaczyna się w luku i kończy w celu', () => {
  for (const r of B.RODZAJE_BOMB) {
    const b = B.BOMBY[r];
    let prev = 0;
    for (let t = 0.01; t < 4; t += 0.01) { const f = B.promienFrontu(t, b.front); assert.ok(f >= prev - 1e-9); prev = f; }
    assert.ok(prev >= b.zasieg, `${r}: front dochodzi do zasięgu fali`);
    assert.equal(B.silaFali(b.para * 0.5, b), 1);
    assert.equal(B.silaFali(b.zasieg + 1, b), 0);
  }
  assert.equal(B.promienKuliTnacej(0.1, B.BOMBY.plazma), 0, 'implozja przed kulą');
  assert.ok(Math.abs(B.promienKuliTnacej(1, B.BOMBY.plazma) - B.BOMBY.plazma.kula) < 1e-9);
  assert.equal(B.promienKuliTnacej(1, B.BOMBY.atom), 0);
  const p0 = [0, 0, -30], v0 = [100, 0, -60], p1 = [4000, 1500, 200], out = new Float64Array(6);
  B.punktToru(p0, v0, p1, 2, 0.85, 0, out);
  assert.deepEqual([...out.slice(0, 3)], p0);
  assert.ok(Math.abs(out[3] - v0[0]) < 1e-9 && Math.abs(out[5] - v0[2]) < 1e-9, 'prędkość startowa = prędkość zrzutu');
  B.punktToru(p0, v0, p1, 2, 0.85, 2, out);
  for (let q = 0; q < 3; q++) assert.ok(Math.abs(out[q] - p1[q]) < 1e-9, 'koniec toru = cel');
  assert.ok(out[5] < 0, 'wejście w cel z góry');
  const d = new Float64Array(2);
  B.odlegloscOdObrysu({ x0: -10, x1: 10, y0: -5, y1: 5, z0: -2, z1: 2 }, 13, 0, 0, d);
  assert.equal(d[0], 3);
  B.odlegloscOdObrysu({ x0: -10, x1: 10, y0: -5, y1: 5, z0: -2, z1: 2 }, 0, 0, 0, d);
  assert.equal(d[0], 0);
});

test('Supernova przechodzi przez formację w 3D po zapłonie, oszczędza własny okręt i cel ponad zasięgiem', { ...BEZ, skip: BEZ.skip || DLUGI.skip }, async () => {
  const sc = await scenaAi('bellator');
  sc.wnetrznosci.ustaw(true);
  sc.ustawTarcze(true);
  const g = sc.gracz, [x, y, z] = pozycja(g), cel = { punkt: [x + 3800, y, z] };
  for (const [dx, dy, dz] of [[0, 0, 0], [2000, 0, 0], [-2000, 1900, 0], [0, -3700, 0], [0, 0, 5500], [0, 0, 9700]]) {
    sc.dodajOkret('iron-skull', { x: cel.punkt[0] + dx, y: y + dy, z: z + dz, kurs: 0 });
  }
  const grupa = sc.kukly.slice(0, 5), poza = sc.kukly[5];
  assert.equal(sc.bomby.zrzuc(g.id, 'supernova', cel), B.WYNIK_BOMBY.POSZLA);
  assert.deepEqual(B.zbierzBomby(sc).gotowe, [0, 0, 45]);
  assert.equal(sc.bomby.zrzuc(g.id, 'supernova', cel), B.WYNIK_BOMBY.PRZELADOWANIE);
  const b = sc.bomby.lista[0];
  kroki(sc, b.T + b.B.implozja - 0.1);
  assert.equal(b.kont.size, 0, 'brak trafień podczas implozji');
  kroki(sc, 0.65);
  assert.ok(b.kont.has(grupa[0].id) && !b.kont.has(grupa[4].id), 'kolejność przejścia frontu');
  kroki(sc, 3.5);
  assert.equal(b.kont.size, grupa.length);
  assert.ok(grupa.every(o => o.zniszczony && o.zerwLicz > 0), 'cała formacja zniszczona');
  for (const o of [poza, g]) {
    assert.ok(!o.zniszczony);
    assert.equal(o.zerwLicz, 0);
    assert.equal(b.kont.has(o.id), false);
  }
  assert.ok(sc.bomby.przeladowanie(g, b.nr) > 0);
  sc.czas = 45;
  assert.equal(sc.bomby.zrzuc(g.id, 'supernova', cel), B.WYNIK_BOMBY.POSZLA);
});

test('bomby: atomowa w okręt — cel rozbity, zrzucający bez obrażeń, zdarzenie i migawka do lustra', BEZ, async () => {
  const { zbierzKrok, zastosujKrok } = await import('../src/okrety-szkielet/migawka.js');
  const sc = await scenaAi('bellator', ['iron-skull', 'frachtowiec']);
  sc.wnetrznosci.ustaw(true);
  const zrz = sc.gracz, cel = sc.kukly[0];
  const kod = sc.bomby.zrzuc(zrz.id, 'atom', { okret: cel.id, lokalny: [0, 0, 30] });
  assert.equal(kod, B.WYNIK_BOMBY.POSZLA);
  assert.equal(sc.bomby.zrzuc(zrz.id, 'atom', { okret: cel.id, lokalny: [0, 0, 30] }), B.WYNIK_BOMBY.PRZELADOWANIE, 'przeładowanie');
  assert.equal(sc.bomby.zrzuc(zrz.id, 'plazma', { punkt: [pozycja(zrz)[0] + 20000, 0, 0] }), B.WYNIK_BOMBY.POZA, 'poza zasięgiem zrzutu');
  const lustro = await scenaAi('bellator', ['iron-skull', 'frachtowiec'], { lustro: true });
  const b = sc.bomby.lista[0];
  let wybuchKroku = null, lot = 0;
  while (sc.bomby.lista.length) {
    sc.krok();
    const k = zbierzKrok(sc, DT);
    if (k.bomby.n) lot++;
    if (k.bomby.nZd) wybuchKroku = k.bomby.zd;
    zastosujKrok(lustro, k);
    if (sc.czas > 10) break;
  }
  assert.ok(lot > 30, 'bomba leci przez kilkadziesiąt kroków');
  assert.ok(wybuchKroku && wybuchKroku[0] === 0, 'zdarzenie wybuchu (rodzaj atom) w pakiecie kroku');
  assert.ok(Math.abs(wybuchKroku[1] - b.x) < 1e-9 && wybuchKroku[5] === zrz.id && wybuchKroku[6] === cel.id);
  kroki(sc, 1);
  assert.ok(cel.zniszczony, 'Iron Skull przy wybuchu ginie');
  assert.ok(cel.zerwLicz > cel.sz.a.length * 0.5, 'szkielet celu rozerwany');
  assert.equal(zrz.zerwLicz, 0, 'zrzucający bez zerwanych belek');
  assert.equal(zrz.stan.licz.oderwane || 0, 0, 'zrzucający bez oderwanych płyt');
  assert.ok(lustro.bomby.lustro && lustro.bomby.lustro.wynik[1] === B.WYNIK_BOMBY.POZA, 'lustro ma wynik ostatniego zrzutu');
  assert.ok(sc.bomby.przeladowanie(zrz, 0) === 0, 'po locie przeładowane');
});

test('bomby: tarcza zbiera część fali; daleko od zasięgu — nic', BEZ, async () => {
  const wynik = async (tarcze, przes) => {
    const sc = await scenaAi('bellator', ['iron-skull']);
    sc.wnetrznosci.ustaw(true);
    sc.ustawTarcze(tarcze);
    kroki(sc, 4);
    const zrz = sc.gracz, cel = sc.kukly[0], p = pozycja(cel);
    const hp0 = cel.tarcza ? cel.tarcza.val : 0;
    assert.equal(sc.bomby.zrzuc(zrz.id, 'atom', { punkt: [p[0], p[1] + przes, p[2]] }), B.WYNIK_BOMBY.POSZLA);
    while (sc.bomby.lista.length && sc.czas < 20) sc.krok();
    return { belki: cel.zerwLicz, plyty: plytyCale(cel), tarcza: cel.tarcza ? hp0 - cel.tarcza.val : 0 };
  };
  const bez = await wynik(false, 1100), z = await wynik(true, 1100);
  assert.ok(z.tarcza > 0, 'pole wzięło obrażenia');
  assert.ok(z.belki < bez.belki, `z tarczą mniej zerwanych belek (${z.belki} < ${bez.belki})`);
  const daleko = await wynik(false, 2600);
  assert.equal(daleko.belki, 0, 'okręt poza zasięgiem fali — bez zerwanych belek');
});

test('bomby: kula plazmy wycina wszystko w swoim promieniu, wynik powtarzalny', BEZ, async () => {
  const bieg = async () => {
    const sc = await scenaAi('bellator', ['iron-skull']);
    const zrz = sc.gracz, cel = sc.kukly[0];
    sc.bomby.zrzuc(zrz.id, 'plazma', { okret: cel.id, lokalny: [120, 0, 20] });
    while (sc.bomby.lista.length && sc.bomby.lista[0].faza === 0) sc.krok();
    const b = sc.bomby.lista[0], c = new Float64Array(3);
    while (sc.bomby.lista.length && sc.czas < 20) sc.krok();
    // belki z oboma węzłami blisko punktu wybuchu (rama M z końca) — zerwane
    cel.model.doRamy(b.x, b.y, b.z, c);
    const X = cel.X, sz = cel.sz;
    let blisko = 0, cale = 0;
    for (let e = 0; e < sz.a.length; e++) {
      const a = sz.a[e] * 3, q = sz.b[e] * 3;
      if (!(X[a] === X[a]) || !(X[q] === X[q])) continue;
      const da = Math.hypot(X[a] - c[0], X[a + 1] - c[1], X[a + 2] - c[2]), db = Math.hypot(X[q] - c[0], X[q + 1] - c[1], X[q + 2] - c[2]);
      if (da < 150 && db < 150) { blisko++; if (!cel.zerw[e]) cale++; }
    }
    return { blisko, cale, zerw: cel.zerwLicz, licz: { ...sc.bomby.licz } };
  };
  const a = await bieg(), b = await bieg();
  assert.ok(a.blisko > 0, 'w kuli były belki');
  assert.equal(a.cale, 0, 'w kuli nie została żadna cała belka');
  assert.ok(a.licz.para > 0, 'płyty w kuli wyparowały');
  assert.deepEqual(a, b, 'ten sam wynik w dwóch biegach');
});

test('bomby: zablokowana w skoku i z okrętu zniszczonego; reset czyści', BEZ, async () => {
  const sc = await scenaAi('bellator', ['iron-skull']);
  const zrz = sc.gracz, cel = sc.kukly[0];
  sc.naped = { wyj: { duch: true } };
  assert.equal(sc.bomby.zrzuc(zrz.id, 'atom', { okret: cel.id, lokalny: [0, 0, 0] }), B.WYNIK_BOMBY.BLOKADA);
  sc.naped = null;
  zrz.zniszczony = true;
  assert.equal(sc.bomby.zrzuc(zrz.id, 'atom', { okret: cel.id, lokalny: [0, 0, 0] }), B.WYNIK_BOMBY.BLOKADA);
  zrz.zniszczony = false;
  assert.equal(sc.bomby.zrzuc(zrz.id, 'plazma', { okret: cel.id, lokalny: [0, 0, 0] }), B.WYNIK_BOMBY.POSZLA);
  assert.equal(sc.bomby.lista.length, 1);
  sc.reset();
  assert.equal(sc.bomby.lista.length, 0, 'reset — bez bomb');
  assert.equal(sc.bomby.zrzuc(sc.gracz.id, 'plazma', { okret: sc.kukly[0].id, lokalny: [0, 0, 0] }), B.WYNIK_BOMBY.POSZLA, 'nowe okręty — bez przeładowania');
});
