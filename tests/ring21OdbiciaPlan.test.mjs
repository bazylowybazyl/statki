// Światło odbite ringu 21, rachunek procesora (`odbiciaPlanu21.js`): piramida maksimów, tabela zawiniętego tarasu,
// harmonogram okna odbicia Słońca i Słońce w osiach planu. Bez GPU; kernele: `ring21OdbiciaKernele.test.mjs`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { G, daneOkaPlanu, kolumnaSlonca, oknoSlonca, piramidaWysokosci, przekrojTarasu, sloncePlanu, tabelaTarasu } from '../src/game/ringStocznia/odbiciaPlanu21.js';
import { PLAN_TN as P, przekrojMiasta21, rozwiniecie21 } from '../src/game/ringStocznia/dzielnice21.js';
import { ramaMiasta21 } from '../src/3d/ringStocznia/daneDzielnic21.js';
import { GI } from '../src/3d/ringStocznia/odbiciaRingu.js';
import { modulStoczni } from '../src/gra/stocznia/modul.js';

const r = 6025000, o = { r, kat: 1.234, obwod: 2 * Math.PI * r, krok: 1892 }, u = rozwiniecie21(o);
const losowa = (z) => () => (z = (z * 16807) % 2147483647) / 2147483647;
const KOLUMNA = G.T * u.skala;

test('Odbicia ringu 21: piramida trzyma najwyższą z czterech komórek, korony parków nie zasłaniają', () => {
  const X = 128, Y = 64, los = losowa(5), mapa = new Uint8Array(4 * X * Y);
  for (let i = 0; i < X * Y; i++) mapa.set([75, los() < .2 ? 200 : 0, 0, los() < .5 ? 0 : Math.floor(los() * 256)], 4 * i);
  const p = piramidaWysokosci(mapa, X, Y);
  assert.deepEqual(p.map((q) => [q.width, q.height]), [[128, 64], [64, 32], [32, 16], [16, 8], [8, 4], [4, 2], [2, 1]]);
  let korony = 0;
  for (let i = 0; i < X * Y; i++) {
    const kod = mapa[4 * i + 3], korona = mapa[4 * i + 1] > 89 && kod < 21;
    if (korona && kod) korony++;
    assert.equal(p[0].data[i], korona ? 0 : kod);
  }
  assert.ok(korony > 5);
  for (let l = 1; l < p.length; l++) for (let y = 0; y < p[l].height; y++) for (let x = 0; x < p[l].width; x++) {
    const z = p[l - 1], c = [0, 1, 2, 3].map((q) => z.data[(2 * y + (q >> 1)) * z.width + 2 * x + (q & 1)]);
    assert.equal(p[l].data[y * p[l].width + x], Math.max(...c));
  }
});

// Promienie po przekroju 2D (niezależnie od tabeli, która bierze skrajne kąty punktów łamanej).
function niebo2D({ p }, f, t, N = 720) {
  const q = przekrojMiasta21({}, f, t), n = [q.s, q.c], T = [-q.c, q.s], x0 = q.y + n[0], z0 = q.z + n[1];
  let V = 0;
  for (let i = 0; i < N; i++) {
    const a = (i + .5) / N * Math.PI, d = [T[0] * Math.cos(a) + n[0] * Math.sin(a), T[1] * Math.cos(a) + n[1] * Math.sin(a)];
    let wolny = 1;
    for (let j = 1; j < p.length && wolny; j++) {
      const ax = p[j - 1][0] - x0, az = p[j - 1][1] - z0, ex = p[j][0] - p[j - 1][0], ez = p[j][1] - p[j - 1][1], k = d[0] * ez - d[1] * ex;
      if (Math.abs(k) < 1e-12) continue;
      const g = (ax * ez - az * ex) / k, m = (ax * d[1] - az * d[0]) / k;
      if (g > 20 && m >= 0 && m <= 1) wolny = 0;
    }
    V += wolny * Math.sin(a) / 2 * Math.PI / N;
  }
  return V;
}

test('Odbicia ringu 21: tabela tarasu daje niebo gruntu jak promienie po przekroju, płaskie miasto ma pełne', () => {
  const tab = tabelaTarasu(u), { TARAS_T: nt, TARAS_F: nf } = G, los = losowa(7);
  const czytaj = (t, f) => {   // filtr liniowy karty: środki teksli w (i + .5) / 33 i (j + .5) / 9
    const x = Math.min(nt - 1, Math.max(0, t / P.W * nt - .5)), y = f * (nf - 1), i = Math.min(nt - 2, Math.floor(x)), j = Math.min(nf - 2, Math.floor(y));
    return [0, 1].map((k) => { const w = (b) => tab[2 * (nt * (j + b) + i) + k] * (1 - x + i) + tab[2 * (nt * (j + b) + i + 1) + k] * (x - i); return w(0) * (1 - y + j) + w(1) * (y - j); });
  };
  for (let i = 0; i < nt; i++) assert.deepEqual([tab[2 * i], tab[2 * i + 1]], [0, Math.fround(Math.PI)]);
  let naj = 0, suma = 0;
  for (let q = 0; q < 60; q++) {
    const f = los(), t = 100 + los() * (P.W - 200), [a, b] = czytaj(t, f), e = Math.abs((Math.cos(a) - Math.cos(b)) / 2 - niebo2D(przekrojTarasu(u, f), f, t));
    naj = Math.max(naj, e); suma += e;
  }
  assert.ok(naj <= .015, `największy błąd ${naj.toFixed(4)}`);
  assert.ok(suma / 60 <= .003, `średni błąd ${(suma / 60).toFixed(4)}`);
  const [a, b] = czytaj(8800, 1);
  assert.ok((Math.cos(a) - Math.cos(b)) / 2 < .55, 'pełne zgięcie zabiera gruntowi pod ścianą połowę nieba');
});

// Lustro karty: kolumna tekstury okna (numer mod 1024) → numer kolumny, którą policzono ostatnio.
function lot(okno, L = { x: 0, y: 0, z: 1 }) {
  const tekstura = new Map(), zaw = (c) => ((c % G.OKNO) + G.OKNO) % G.OKNO;
  return {
    klatka(s, dt, kier = L) {
      const n = okno.krok(s, dt, kier);
      assert.ok(n <= G.KOLUMN, 'kolumny mieszczą się w liście');
      for (let i = 0; i < n; i++) tekstura.set(zaw(okno.lista[i]), okno.lista[i]);
      return n;
    },
    sprawdz() {
      assert.ok(okno.B - okno.A <= G.OKNO && okno.B > okno.A, `zakres [${okno.A}, ${okno.B}) wokół ${okno.e}`);
      for (let c = okno.A; c < okno.B; c++) assert.equal(tekstura.get(zaw(c)), c, 'teksele należą do kolumny z zakresu');
    }
  };
}

test('Odbicia ringu 21: okno po skoku zbiera 240 kolumn na sekundę przy każdej liczbie klatek, pełne stoi', () => {
  for (const klatki of [240, 60, 97]) {
    const okno = oknoSlonca(u), l = lot(okno), s = 1234567;
    let moc = 0, najwiecej = 0;
    for (let k = 1; k <= 5 * klatki; k++) {
      najwiecej = Math.max(najwiecej, l.klatka(s, 1 / klatki));
      if (k % 50 === 0) l.sprawdz();
      if (!moc && okno.moc === 1) moc = k / klatki;
      if (k === klatki) assert.ok(Math.abs(okno.B - okno.A - 240) <= 1, `po sekundzie ${okno.B - okno.A} kolumn`);
    }
    assert.deepEqual([okno.B - okno.A, okno.e - okno.A, okno.resety], [G.OKNO, G.OKNO / 2, 1]);
    assert.ok(najwiecej <= Math.ceil(240 / klatki), `w klatce ${najwiecej} kolumn`);
    assert.ok(moc > 200 / 240 + .38 && moc < 200 / 240 + .45, `pełna moc .4 s po zebraniu 1,8 km z obu stron: ${moc} s`);
    assert.equal(l.klatka(s, 1 / klatki), 0, 'stojąca kamera nie daje pracy');
  }
});

test('Odbicia ringu 21: w locie okno nadąża, a praca rozkłada się na klatki', () => {
  for (const [klatki, v, kolumn] of [[240, 1000, 1], [240, 3000, 1], [60, 3000, 3], [240, -3000, 1], [60, 1000, 1]]) {
    const okno = oknoSlonca(u), l = lot(okno);
    let s = 5e6, suma = 0, najwiecej = 0;
    for (let k = 0; k < 6 * klatki; k++) l.klatka(s, 1 / klatki);
    for (let k = 0; k < 8 * klatki; k++) {
      s += v / klatki;
      const n = l.klatka(s, 1 / klatki);
      suma += n; najwiecej = Math.max(najwiecej, n);
      if (k % 97 === 0) {
        l.sprawdz();
        assert.ok(Math.min(okno.B - okno.e, okno.e - okno.A) * G.T >= 8900, `zapas ${Math.min(okno.B - okno.e, okno.e - okno.A) * G.T} m`);
      }
    }
    assert.equal(okno.resety, 1); assert.equal(okno.moc, 1);
    assert.ok(najwiecej <= kolumn, `${v} m/s przy ${klatki} kl/s: ${najwiecej} kolumn w klatce`);
    assert.ok(Math.abs(suma - Math.abs(v) * 8 / KOLUMNA) <= 20, `policzono ${suma} kolumn`);
  }
});

test('Odbicia ringu 21: okno zaczęte w szybkim locie dogania oko', () => {
  for (const [klatki, v] of [[60, 3500], [60, -3500], [144, 3500], [240, 2000]]) {
    const okno = oknoSlonca(u), l = lot(okno);
    let s = 7e6, pelne = 0;
    for (let k = 1; k <= 60 * klatki && !pelne; k++) { s += v / klatki; l.klatka(s, 1 / klatki); if (okno.moc === 1) pelne = k / klatki; }
    l.sprawdz();
    assert.equal(okno.resety, 1, `${v} m/s przy ${klatki} kl/s`);
    assert.ok(pelne > 0 && pelne < 6, `pełna moc po ${pelne} s`);
  }
});

test('Odbicia ringu 21: w locie, za którym rachunek nie nadąży, karta nie liczy kolumn', () => {
  const okno = oknoSlonca(u), l = lot(okno);
  let s = 3e6, suma = 0;
  for (let k = 0; k < 6 * 60; k++) l.klatka(s, 1 / 60);
  assert.equal(okno.moc, 1);
  for (let k = 0; k < 10 * 60; k++) { s += 8000 / 60; suma += l.klatka(s, 1 / 60); }
  assert.equal(suma, 0); assert.equal(okno.moc, 0);
  for (let k = 0; k < 3 * 60; k++) { s += 1000 / 60; l.klatka(s, 1 / 60); }
  l.sprawdz();
  assert.equal(okno.moc, 1, 'po zwolnieniu okno wraca');
});

test('Odbicia ringu 21: przy małej liczbie klatek limit tempa bierze się z klatki, a jedna długa klatka okna nie gasi', () => {
  const lec = (klatek, kolumn) => {
    const okno = oknoSlonca(u), l = lot(okno);
    let s = 3e6, suma = 0;
    for (let k = 0; k < 400; k++) l.klatka(s, 1 / klatek);
    assert.equal(okno.moc, 1);
    for (let k = 0; k < 20 * klatek; k++) { s += kolumn * KOLUMNA; suma += l.klatka(s, 1 / klatek); }
    return { okno, l, s, suma };
  };
  // Klatka liczy najwyżej cztery kolumny, więc sześć na klatkę to lot nie do dogonienia, choć na sekundę wychodzi ich tylko 180.
  const szybki = lec(30, 6);
  assert.equal(szybki.okno.moc, 0); assert.ok(szybki.suma <= 40, `${szybki.suma} kolumn na darmo`);
  const wolny = lec(30, 3);
  assert.equal(wolny.okno.moc, 1); assert.equal(wolny.okno.resety, 1);
  wolny.l.klatka(wolny.s + 15 * KOLUMNA, .1);
  assert.equal(wolny.okno.moc, 1, 'przycięcie na 100 ms');
});

test('Odbicia ringu 21: szew obwodu nie przerywa okna, skok kamery i obrót Słońca liczą je od nowa', () => {
  const okno = oknoSlonca(u), l = lot(okno);
  let s = o.obwod - 4000;
  for (let k = 0; k < 1200; k++) l.klatka(s, 1 / 240);
  for (let k = 0; k < 240 * 4; k++) { s += 2000 / 240; l.klatka(s % o.obwod, 1 / 240); }
  l.sprawdz();
  assert.equal(okno.resety, 1); assert.equal(okno.moc, 1);
  // Kolumna za szwem ma ten sam teksel okna, co ta sama kolumna liczona od początku obwodu.
  const N = u.powtorzenia * G.NX;
  assert.equal(N % G.OKNO, 0);
  assert.ok(Math.abs(N * KOLUMNA - o.obwod) < 1e-3);
  assert.ok(okno.e >= N);

  l.klatka(s + 40000, 1 / 240);
  assert.equal(okno.resety, 2); assert.equal(okno.moc, 0); assert.ok(okno.B - okno.A <= 1);
  for (let k = 0; k < 400; k++) l.klatka(s + 40000, 1 / 240);
  assert.equal(okno.moc, 1);
  const kat = (g) => ({ x: Math.sin(g * Math.PI / 180), y: 0, z: Math.cos(g * Math.PI / 180) });
  for (let g = 0; g < 5; g += .1) l.klatka(s + 40000, 1 / 240, kat(g));
  assert.equal(okno.resety, 2, 'powolny obrót nie zeruje okna');
  l.klatka(s + 40000, 1 / 240, kat(6));
  assert.equal(okno.resety, 3); assert.equal(okno.moc, 0);
});

test('Odbicia ringu 21: lot szybszy niż rachunek gasi okno przed utratą zapasu', () => {
  const okno = oknoSlonca(u), l = lot(okno);
  let s = 2e6, moc = 1;
  for (let k = 0; k < 1200; k++) l.klatka(s, 1 / 240);
  assert.equal(okno.moc, 1);
  for (let k = 0; k < 240 * 12 && okno.resety === 1; k++) { moc = okno.moc; s += 6000 / 240; l.klatka(s, 1 / 240); }
  assert.equal(okno.resety, 2);
  assert.ok(moc < .01, `moc przed zerowaniem ${moc}`);
});

test('Odbicia ringu 21: Słońce kolumny zgadza się z osiami, którymi stoi miasto', () => {
  const rama = ramaMiasta21(o, u), los = losowa(11), k = new Float64Array(8), S = [0, 0, 0];
  const punkt = (s, t, h) => { const q = rama.punkt(s, t, h, {}); return [q.x, q.y, q.z]; };
  const os = (a, b) => { const d = a.map((x, i) => x - b[i]), l = Math.hypot(...d); return d.map((x) => x / l); };
  const blad = { plasko: 0, zmiana: 0 }, prob = { plasko: 0, zmiana: 0 };
  let nachylenie = 0;
  for (let q = 0; q < 1500; q++) {
    const cAbs = Math.floor(los() * u.powtorzenia * G.NX), j = Math.floor(los() * G.NY), t = (j + .5) * G.T, s = (cAbs + .5) * KOLUMNA;
    const a = los() * 6.2832, e = los() * 1.4, L = { x: Math.cos(e) * Math.cos(a), y: Math.cos(e) * Math.sin(a), z: Math.sin(e) };
    kolumnaSlonca(o, u, cAbs, L, k);
    assert.deepEqual([k[0], k[1]], [cAbs % G.NX, cAbs % G.OKNO]);
    sloncePlanu(k, t, S);
    assert.ok(Math.abs(Math.hypot(...S) - 1) < 1e-9);
    // Osie z różnic położeń: w poprzek i normalna wprost, wzdłuż s — prostopadła do obu.
    const O = punkt(s, t, 0), n = os(punkt(s, t, 10), O), et = os(punkt(s, t + 5, 0), punkt(s, t - 5, 0));
    const es = [n[1] * et[2] - n[2] * et[1], n[2] * et[0] - n[0] * et[2], n[0] * et[1] - n[1] * et[0]], w = [L.x, L.y, L.z];
    const strefa = t > P.zalom && k[3] !== 0 ? 'zmiana' : 'plasko';
    [es, et, n].forEach((x, i) => { blad[strefa] = Math.max(blad[strefa], Math.abs(S[i] - x[0] * w[0] - x[1] * w[1] - x[2] * w[2])); });
    prob[strefa]++;
    if (strefa === 'zmiana') { k[3] = 0; const p = S[2]; sloncePlanu(k, t, S); nachylenie = Math.max(nachylenie, Math.abs(S[2] - p)); }
  }
  assert.ok(blad.plasko <= .001, `płasko ${blad.plasko}`);
  assert.ok(prob.zmiana > 200 && blad.zmiana <= .03, `pas zmiany zgięcia ${blad.zmiana} (${prob.zmiana} prób)`);
  assert.ok(nachylenie > .3, 'bez członu nachylenia błąd byłby kilkadziesiąt razy większy');
});

test('Odbicia ringu 21: miejsce oka to łuk i odległość od przekroju miasta', () => {
  const rama = ramaMiasta21(o, u), d = {}, los = losowa(17);
  for (let q = 0; q < 200; q++) {
    const s = los() * o.obwod, t = los() * P.W, p = rama.punkt(s, t, 30, {});
    daneOkaPlanu(p.x, p.y, p.z, o, d);
    const ds = d.s - s;
    assert.ok(Math.abs(ds - o.obwod * Math.round(ds / o.obwod)) < 30, `łuk ${d.s} ≠ ${s}`);
    assert.equal(d.odl, 0, 'oko nad ulicą jest w mieście');
  }
  daneOkaPlanu((r + 3000) * Math.cos(o.kat), (r + 3000) * Math.sin(o.kat), 0, o, d);
  assert.ok(Math.abs(d.odl - 3000 + P.brzeg) < 1e-6 && Math.min(d.s, o.obwod - d.s) < 1e-3);
  daneOkaPlanu((r - 10000) * Math.cos(o.kat), (r - 10000) * Math.sin(o.kat), 60000, o, d);
  assert.ok(d.odl > 50000 && d.odl < 51000);
});

test('Odbicia ringu 21: klej gry podaje oko względem środka ringu, niewidoczny ring zatrzymuje okno', async () => {
  const oko = [], plan = [], S = { x: 2e7 + .25, y: -3e7 }, kierunekSlonca = { x: 0, y: .6, z: .8 };
  let padnij = false, zmien = null;
  const zgloszenia = [], swiatlo = { ustawOko: (...a) => { oko.push(a); }, wypiecz: async (r) => { oko.push(r); if (padnij) throw new Error('kernel'); } };
  const m = { ...modulStoczni, dok: null, kanal: null, wlaczona: true, wariant: 'C', obraz: { grupa: { visible: true }, przesla: { miasto: { odbicia: swiatlo } } }, uklad: { srodekRingu: S, droga: { orbita: o }, punkty: { podejscia: { ULICE: { x: S.x + r, y: S.y, z: 40 } } } },
    odbicia: null };
  const elements = new Array(16).fill(0); elements[12] = S.x + 100.125; elements[13] = S.y + r; elements[14] = 55;
  const ctx = { Core3D: { cameraPersp: { matrixWorld: { elements } }, renderer: 'karta' }, okr3d: { kierunekSlonca, obrazGracza: () => null }, uklad: { SUN: { x: S.x, y: -S.y } }, przelaczniki: { wartosc: () => 'ULICE' }, zglos: (t) => { zgloszenia.push(t); } };
  await m.dodajOdbicia({ dodaj: (w) => { zmien = w.przyZmianie; return 'nowe'; } });
  assert.equal(GI.gi.value, 0, 'przed wypiekiem tekstury są puste');
  assert.equal(m.odbicia.u.okres, u.okres);
  m.odbicia.ustawPlanOka = (...a) => { plan.push(a); }; m.odbicia.u = u;
  m.przedRenderem(ctx);
  assert.deepEqual(oko.pop(), [100.125, r, 55, kierunekSlonca]); assert.deepEqual(plan.pop(), [100.125, r, 55, o, u]);
  m.obraz.grupa.visible = false; m.przedRenderem(ctx);
  assert.deepEqual(oko.pop(), []); assert.equal(plan.length, 0);
  padnij = true;
  await m.wypieczOdbicia(ctx);
  zmien('dawne'); zmien('nowe');
  assert.equal(GI.gi.value, 0, 'po nieudanym wypieku zostaje dawne światło'); assert.match(zgloszenia.join(), /światło odbite ringu: kernel/);
  padnij = false;
  await m.wypieczOdbicia(ctx);   // na starcie: miejsce okrętu, Słońce od środka ringu
  assert.equal(GI.gi.value, 1); zmien('dawne'); assert.equal(GI.gi.value, 0); zmien('nowe'); assert.equal(GI.gi.value, 1);
  assert.equal(oko.pop(), 'karta');
  const [x, y, z, L] = oko.pop();
  assert.deepEqual([x, y, z], [r, 0, 40]); assert.ok(L.x < 0 && Math.abs(L.y) < 1e-6 && L.z > 0);
});
