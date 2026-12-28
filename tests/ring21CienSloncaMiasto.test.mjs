// Cienie Słońca na ringu 21: cień rzuca dokładnie to, co stoi w mieście. Lista `rzucajacy21.js` powtarza warunki z `metropolia21.js`,
// więc test buduje prawdziwe miasto i porównuje adresy, miejsca, obrót, skalę i model każdego budynku wokół oka.
import { test } from 'node:test';
import { DLUGI } from './helpers/dlugie.mjs';
import assert from 'node:assert/strict';
import { ustawElewacjeSwiatla } from '../src/data/kierunekSwiatlaSlonca.js';
import { OKNA, oknaMapy, ramaSlonca } from '../src/game/slonce/oknaMapy.js';
import { bibliotekaCienia21, blokiZSiatek, rzucajacy21 } from '../src/3d/ringStocznia/rzucajacy21.js';
import { CIEN_NOWE, cienSlonca21 } from '../src/3d/ringStocznia/cienSlonca21.js';
import { ramaMiasta21 } from '../src/3d/ringStocznia/daneDzielnic21.js';
import { punktOrbity21 } from '../src/game/ringStocznia/orbita21.js';
import { daneMiasta, miastoGry, rendererAtrapy, ring } from './helpers/cienSlonca21.mjs';
import { allocatedBytes, untilSteady } from './helpers/alokacje.mjs';

const dane = await daneMiasta(), MIEJSCA = 0x80000, PROMIEN = 3900;   // bliżej niż najkrótszy zasięg domu (4,2 km)

/** Budynki z list miasta nie dalej niż `PROMIEN` od oka: adres → { x, y, z (od środka ringu), X, Z, model, sx, sy }. */
function zMiasta(R, P, oko) {
  const wyn = new Map(), pula = R.uklad.droga.pula, c = R.uklad.srodekRingu, n = dane.domy.length / 8;
  for (const m of P.miasto.siatki) {
    const r = /21:(TN2-\d|(Wieza|Arkadia|Pierzeja|Skwer|Pawilon)-\d+(-LOD)?|Daleka zabudowa)(-P)?$/.exec(m.name);
    if (!r) continue;
    const g = m.geometry, a = g.attributes.miejsceTN.data, d = a.array, st = a.stride, domy = r[1].startsWith('TN2'), bryla = r[1].startsWith('Daleka');
    for (let i = 0; i < g.instanceCount; i++) {
      const id = m.userData.adresyMiasta[i], k = i * st;
      if (id % MIEJSCA >= n) continue;   // dom na dachu tarasu ma osobny adres
      const x = d[k] + m.position.x - pula.cx, y = d[k + 1] + m.position.y - pula.cy, z = d[k + 2];
      if (Math.hypot(x - oko.x + c.x, y - oko.y + c.y, z - oko.z) > PROMIEN) continue;
      const w = wyn.get(id) ?? wyn.set(id, { x, y, z, X: [d[k + 4], d[k + 5], d[k + 6]], Z: [d[k + 8], d[k + 9], d[k + 10]], model: null }).get(id);
      if (domy) w.model = 'TN2-' + Math.floor(d[k + 3]);
      else if (!bryla) { w.model = r[1].replace('-LOD', ''); w.sx = d[k + 7]; w.sy = d[k + 11]; }
    }
  }
  return wyn;
}
const NAZWY = (t) => t < 256 ? 'TN2-' + t : t < 270 ? 'Wieza-' + (t - 256) : t < 280 ? 'Arkadia-' + (t - 270) : t < 290 ? 'Pierzeja-' + (t - 280) : t < 300 ? 'Skwer-' + (t - 290) : 'Pawilon-' + (t - 300);
/** To samo z listy rzucających: wielki kawałek mapy wokół oka, kierunek pochylony ku ścianie tarasu. */
function zMapy(R, C, oko) {
  const c = R.uklad.srodekRingu, x = oko.x - c.x, y = oko.y - c.y, r = Math.hypot(x, y), L = [.6 * x / r, .6 * y / r, .8], o = ramaSlonca(...L, new Float64Array(9)), B = PROMIEN + 700;
  const ile = C.wypisz({ A: o.slice(0, 3), B: o.slice(3, 6), L: o.slice(6), a0: -B, a1: B, b0: -B, b1: B, poziom: 3, zapas: 0, x, y, z: oko.z }), wyn = new Map(), K = C.rek.array, m = R.uklad.droga.montaz;
  for (const { k, j, typ, i } of C.lista(ile)) {
    const z = 8 * i, S = C.start[k & 3], p = [K[z] + S.x, K[z + 1] + S.y, K[z + 2] + S.z];
    if (Math.hypot(...p) > PROMIEN) continue;
    const [a, b, d, w] = K.subarray(z + 4, z + 8);
    wyn.set(m.dzialka(k, j / 8), { x: p[0] + x, y: p[1] + y, z: p[2] + oko.z, X: [1 - 2 * (b * b + d * d), 2 * (a * b + w * d), 2 * (a * d - w * b)], Z: [2 * (a * d + w * b), 2 * (b * d - w * a), 1 - 2 * (a * a + b * b)], model: NAZWY(typ), sx: Math.floor(K[z + 3]) / 1000, sy: (K[z + 3] % 1) * 4 });
  }
  return wyn;
}
function porownaj(R, P, C, luk, { bok = -9000, z = -200 } = {}) {
  const p = punktOrbity21(R.uklad.srodekRingu, R.orbita, luk, bok, z), oko = { x: p.x, y: p.y, z };
  R.uklad.droga.pula.luk = luk;
  P.pozycja(oko.x, oko.y, oko.z, 1, true);
  const A = zMiasta(R, P, oko), B = zMapy(R, C, oko), brak = [...A.keys()].filter((id) => !B.has(id)), nadmiar = [...B.keys()].filter((id) => !A.has(id));
  // na samej granicy promienia rozstrzyga zaokrąglenie float32
  const naGranicy = (q) => Math.abs(Math.hypot(q.x - oko.x + R.uklad.srodekRingu.x, q.y - oko.y + R.uklad.srodekRingu.y, q.z - oko.z) - PROMIEN) < 1;
  assert.deepEqual([brak.filter((id) => !naGranicy(A.get(id))).length, nadmiar.filter((id) => !naGranicy(B.get(id))).length], [0, 0], `km ${luk / 1000}: w mieście bez cienia ${brak.length}, cień bez budynku ${nadmiar.length} (z ${A.size})`);
  let modeli = 0;
  for (const [id, a] of A) {
    const b = B.get(id);
    if (!b) continue;
    assert.ok(Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) < .05, `miejsce działki ${id}: ${[a.x - b.x, a.y - b.y, a.z - b.z]}`);
    for (const os of ['X', 'Z']) assert.ok(Math.hypot(...a[os].map((q, i) => q - b[os][i])) < 2e-3, `oś ${os} działki ${id}`);
    if (!a.model) continue;
    modeli++;
    assert.equal(b.model, a.model, `model działki ${id}`);
    if (a.sx !== undefined) assert.ok(Math.abs(a.sx - b.sx) < 1.1e-3 && Math.abs(a.sy - b.sy) < 1.1e-3, `skala działki ${id}: ${[a.sx, b.sx, a.sy, b.sy]}`);
  }
  return { ile: A.size, modeli };
}

test('Cienie Słońca ringu: lista rzucających to budynki miasta — płasko, przy portach, na tarasie, w przerwie na tor', async (t) => {
  for (const przerwa of [false, { od: 160, do: 858 }]) {
    const R = ring(), P = await miastoGry(R, przerwa), C = rzucajacy21({ domy: dane.domy, orbita: R.orbita, u: R.u, montaz: R.uklad.droga.montaz, biblioteka: bibliotekaCienia21(dane.tn2, blokiZSiatek(P.siatki)) }), k = R.orbita.krok;
    t.after(() => { for (const m of P.siatki) m.geometry.dispose(); });
    const miejsca = przerwa ? [[160 * k], [858 * k], [159.4 * k, { bok: -14000, z: 1500 }]] : [[32930], [32930, { bok: -5000 }], [1500, { bok: -3500 }], [27000], [2000, { bok: -13000, z: 1200 }], [500, { bok: -13500, z: 4000 }], [-41000, { bok: -16000 }]];
    let ile = 0, modeli = 0;
    for (const [luk, o] of miejsca) { const w = porownaj(R, P, C, luk, o); ile += w.ile; modeli += w.modeli; }
    assert.ok(ile > 1500 * miejsca.length && modeli > .5 * ile, `sprawdzonych budynków ${ile}, z modelem ${modeli}`);
    if (przerwa) { const p = punktOrbity21(R.uklad.srodekRingu, R.orbita, 500 * k, -9000, 0); assert.equal(zMapy(R, C, { x: p.x, y: p.y, z: 0 }).size, 0, 'w przerwie nic nie rzuca cienia'); continue; }
    // odłączony budynek znika z listy, przyłączony wraca
    const p = punktOrbity21(R.uklad.srodekRingu, R.orbita, 32930, -9000, 0), oko = { x: p.x, y: p.y, z: 0 }, przed = zMapy(R, C, oko), [id] = przed.keys(), m = R.uklad.droga.montaz;
    m.ustaw(id, false);
    const bez = zMapy(R, C, oko);
    assert.ok(!bez.has(id) && bez.size === przed.size - 1);
    m.ustaw(id, true);
    assert.equal(zMapy(R, C, oko).size, przed.size);
  }
});

test('Cienie Słońca ringu: długi pasek kolumn przy niskim Słońcu ma wszystkie budynki, także z trzeciego okresu planu', DLUGI, () => {
  // Pasek 27,6 km na mapie to na ziemi 36 km przy Słońcu 49° i 55 km przy 30°, a okres planu ma 36,9 km. Wzorzec: ten sam pasek z krótkich odcinków.
  const R = ring(), rama = ramaMiasta21(R.orbita, R.u), { BOK: N, PAS, MARGINES: M } = OKNA, e = 13.5;
  const lista = () => rzucajacy21({ domy: dane.domy, orbita: R.orbita, u: R.u, montaz: null, biblioteka: bibliotekaCienia21(dane.tn2, new Map()) }), A = lista(), B = lista();
  const zb = (Q, W) => new Set(Q.lista(Q.wypisz(W)).map((q) => q.k + ':' + q.j));
  let trzyOkresy = 0;
  try {
    for (const elewacja of ['49', '30']) {
      ustawElewacjeSwiatla(elewacja);
      for (let i = 0; i < 24; i++) for (const strona of [0, 1, -1]) {
        const s = R.orbita.obwod * i / 24 + 7000 * i, p = rama.punkt(s, 6760, 900, {}, 0), S = R.slonce(s), O = oknaMapy({ alfa: .1175 });
        O.krok({ x: p.x, y: p.y, z: p.z }, S, 0, { wolno: true, wysokosc: 900, x: 14000 * strona * p.ax, y: 14000 * strona * p.ay, z: -900, naraz: true });
        const o = O.stan[3].okno, U = o.osie;
        for (const kol of [2, 13, 24]) {
          const W = { A: U.slice(3, 6), B: U.slice(0, 3), L: U.slice(6), poziom: 3, zapas: 105, x: p.x, y: p.y, z: p.z, a0: (o.cel[1] - M) * e - o.v, b0: (o.cel[0] + kol * PAS - M) * e - o.u };
          W.a1 = W.a0 + (N + 2 * M) * e; W.b1 = W.b0 + (PAS + 2 * M) * e;
          const cala = zb(A, W), czesci = new Set();
          for (let k = 0; k < N + 2 * M; k += 259) for (const q of zb(B, { ...W, a0: W.a0 + k * e, a1: Math.min(W.a1, W.a0 + (k + 259) * e) })) czesci.add(q);
          assert.equal(cala.size, czesci.size, `Słońce ${elewacja}°, km ${Math.round(s / 1000)}, wzrok ${strona}, kolumna ${kol}: ${cala.size} budynków z ${czesci.size}`);
          for (const q of czesci) assert.ok(cala.has(q));
          if (new Set([...cala].map((q) => q.split(':')[0])).size > 2) trzyOkresy++;
        }
      }
    }
  } finally { ustawElewacjeSwiatla('49'); }
  assert.ok(trzyOkresy > 5, `pasków z trzema okresami ${trzyOkresy}`);
  assert.deepEqual([A.licz.poza, A.licz.obciete, B.licz.poza], [0, 0, 0]);
});

test('Cienie Słońca ringu: klatka lotu wysyła na kartę kilkadziesiąt kilobajtów i nie liczy całej kolumny miasta naraz', async () => {
  for (const [v, fps] of [[1000, 240], [3000, 240], [1000, 60]]) {
    const R = ring(), rama = ramaMiasta21(R.orbita, R.u), G = await rendererAtrapy(), C = cienSlonca21({ orbita: R.orbita, alfa: .1175 }), q = G.A.device.queue, zapis = q.writeBuffer;
    let bajty = 0, zapisow = 0, najBajty = 0, najZapisow = 0, najKomorek = 0, razem = 0, s = 32930;
    q.writeBuffer = (b, o, d, x, n) => { bajty += ArrayBuffer.isView(d) && n !== undefined ? n * d.BYTES_PER_ELEMENT : n ?? d.byteLength; zapisow++; return zapis?.call(q, b, o, d, x, n); };
    C.ustawMiasto({ domy: dane.domy, montaz: null, tn2: dane.tn2, bloki: new Map() });
    const oko = () => { const p = rama.punkt(s, 6760, 150, {}, 0); C.ustawOko(p.x, p.y, p.z, R.slonce(s), { przod: [p.ax * .9, p.ay * .9, -.43] }); };
    oko(); await C.wypiecz(G.renderer);
    const L = C.rzucajace.licz;
    for (let k = 0; k < 12 * fps; k++) {
      s += v / fps; bajty = zapisow = 0;
      const n = L.komorki;
      oko(); C.krok.update({ renderer: G.renderer, dt: 1 / fps });
      if (k < fps) continue;
      najBajty = Math.max(najBajty, bajty); najZapisow = Math.max(najZapisow, zapisow); najKomorek = Math.max(najKomorek, L.komorki - n); razem += L.komorki - n;
    }
    assert.ok(razem > 100, 'lot nie doszedł do nowych komórek planu');
    assert.ok(najBajty < 400000 && najZapisow < 90, `${v} m/s, ${fps} kl./s: ${Math.round(najBajty / 1000)} kB i ${najZapisow} zapisów w jednej klatce`);
    assert.ok(najKomorek <= (fps < 100 ? 26 : 18), `${v} m/s, ${fps} kl./s: ${najKomorek} komórek miasta w jednej klatce`);
    C.dispose();
  }
});

test('Cienie Słońca ringu: wyjątek w kawałku oddaje renderer w stanie sprzed niego, a miasto zostaje przy dawnym cieniu', async () => {
  const R = ring(), rama = ramaMiasta21(R.orbita, R.u), G = await rendererAtrapy(), r = G.renderer, C = cienSlonca21({ orbita: R.orbita, alfa: .1175 }), render = r.render, p = rama.punkt(32930, 6760, 150, {}, 0), L = R.slonce(32930);
  const zepsuj = (nr) => { let n = 0; r.render = function (...a) { if (++n === nr) throw new Error('próba'); return render.apply(this, a); }; };
  C.ustawMiasto({ domy: dane.domy, montaz: null, tn2: dane.tn2, bloki: new Map() }); C.ustawOko(p.x, p.y, p.z, L, {});
  r.autoClear = false;
  const stan = () => [r.getRenderTarget(), r.autoClear, C.mapa.okna.stan.every((s) => s.okno === null), [0, 1, 2, 3].map((l) => C.mapa.moc(l)).join()];
  zepsuj(2);
  await assert.rejects(C.wypiecz(r), /próba/);
  assert.deepEqual(stan(), [null, false, true, '0,0,0,0'], 'po nieudanym wypieku');
  assert.ok(!C.gotowe && !C.krok.czynny);
  r.render = render; await C.wypiecz(r);
  assert.equal(stan()[3], '1,1,1,1');
  // w locie: wyjątek wychodzi raz, następne klatki idą z dawnym cieniem
  zepsuj(2);
  let x = 0; const klatka = () => { x += 4; C.ustawOko(p.x + x, p.y, p.z, L, {}); C.krok.update({ renderer: r, dt: 1 / 240 }); };
  assert.throws(() => { for (let k = 0; k < 200; k++) klatka(); }, /próba/);
  assert.deepEqual(stan(), [null, false, true, '0,0,0,0'], 'po wyjątku w locie');
  for (let k = 0; k < 50; k++) klatka();
  assert.deepEqual(stan(), [null, false, true, '0,0,0,0']);
  assert.ok(!C.gotowe && !C.krok.czynny && CIEN_NOWE.value === 0);
  C.dispose();
});

test('Cienie Słońca ringu: po rozgrzewce żaden kierunek lotu, skok, obrót Słońca ani przełącznik nie tworzy pipeline’u', async () => {
  const R = ring(), P = await miastoGry(R), G = await rendererAtrapy(), rama = ramaMiasta21(R.orbita, R.u), C = cienSlonca21({ orbita: R.orbita, alfa: .1175 });
  C.ustawMiasto({ domy: dane.domy, montaz: R.uklad.droga.montaz, tn2: dane.tn2, siatki: P.siatki });
  const p = rama.punkt(32930, 6760, 150, {}, 0), oko = [p.x, p.y, p.z], L = R.slonce(32930), przod = [.5, .2, -.8];
  C.ustawOko(...oko, L, { przod, piksel: 6.5e-4 });
  C.krok.update({ renderer: G.renderer, dt: 1 / 240 });
  assert.equal(G.potoki.length, 0, 'przed wypiekiem krok stoi');
  await C.wypiecz(G.renderer);
  const { okna, licz, kernele } = C.mapa, ile = G.potoki.length;
  assert.ok(okna.gotowe && C.gotowe && ile === 1 + 1 + 3 * kernele.poziomy.length + 4, `pipeline’ów ${ile}: ${G.potoki}`);
  const lot = (vx, vy, klatek, S = L) => { for (let k = 0; k < klatek; k++) { oko[0] += vx / 240; oko[1] += vy / 240; C.ustawOko(...oko, S, { przod }); C.krok.update({ renderer: G.renderer, dt: 1 / 240 }); } };
  // osie z zadań wykonanych w locie: obraz paska wierszy ma poziomą oś U, paska kolumn oś V
  const osie = new Set(), { wypisz } = C.rzucajace;
  C.rzucajace.wypisz = function (W) { osie.add(W.A[2] === 0 ? 'wiersze' : 'kolumny'); return wypisz.call(this, W); };
  for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const n = licz.kawalki; lot(300 * x, 300 * y, 260); assert.ok(licz.kawalki > n + 10); }
  assert.equal(osie.size, 2, 'lot ruszył paski obu osi');
  lot(1000, 700, 400);
  const dalej = rama.punkt(92930, 6100, 150, {}, 0);
  oko[0] = dalej.x; oko[1] = dalej.y; lot(0, 0, 700);   // skok o 60 km wzdłuż ringu
  lot(0, 0, 700, { x: L.x + .004, y: L.y, z: L.z }); lot(0, 0, 700, { x: L.x, y: L.y, z: .4 });   // epoka i przełącznik elewacji
  C.ustawNowe(false); const n = licz.kawalki; lot(500, 0, 50);
  assert.equal(licz.kawalki, n, '„dawne” zatrzymuje pracę');
  assert.ok([0, 1, 2, 3].every((l) => C.mapa.moc(l) === 0), '„dawne” oddaje materiały dawnemu cieniowi');
  C.ustawNowe(true); lot(100, 0, 700);
  assert.ok(okna.stan.every((s) => s.moc === 1));
  assert.deepEqual(G.potoki.slice(ile), [], 'pipeline w klatce gry');
  assert.deepEqual(G.A.zle, []);
  // stojąca kamera: ani rozkazu, ani rysunku, ani wysyłki
  const spokoj = licz.kawalki, r = G.renderer, praca = [];
  for (const [o, f] of [[r, 'compute'], [r, 'render'], [G.A.device.queue, 'writeBuffer'], [G.A.device.queue, 'submit']]) { const stara = o[f]; o[f] = function (...a) { praca.push(f); return stara?.apply(this, a); }; }
  lot(0, 0, 300);
  assert.equal(licz.kawalki, spokoj); assert.deepEqual(praca, [], 'praca karty na postoju');
  C.dispose();
});

test('Cienie Słońca ringu: lista paska nie alokuje w locie', async () => {
  const R = ring(), C = rzucajacy21({ domy: dane.domy, orbita: R.orbita, u: R.u, montaz: R.uklad.droga.montaz, biblioteka: bibliotekaCienia21(dane.tn2, new Map()) }), rama = ramaMiasta21(R.orbita, R.u);
  const p = rama.punkt(32930, 6760, 150, {}, 0), S = R.slonce(32930), o = ramaSlonca(S.x, S.y, S.z, new Float64Array(9)), W = { A: o.slice(0, 3), B: o.slice(3, 6), L: o.slice(6), a0: -400, a1: 400, b0: 0, b1: 130, poziom: 1, zapas: 105, x: p.x, y: p.y, z: p.z };
  const krok = (i) => { W.b0 = (i % 40) * 96 - 1900; W.b1 = W.b0 + 130; C.wypisz(W); };
  for (let i = 0; i < 1500; i++) krok(i);
  const n = 400, b = await untilSteady(() => allocatedBytes(krok, n), (x) => x < 200 * n, { warm: () => { for (let i = 0; i < 400; i++) krok(i); } });
  assert.ok(b < 200 * n, `${(b / n).toFixed(0)} B na pasek`);
});
