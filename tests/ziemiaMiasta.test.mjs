// Ruiny metropolii i maszyny na powierzchni Ziemi: plan zgodny z tablicą shadera, bryły kwartałów, ruch Żniwiarzy, plik modeli.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { szum3D } from '../src/game/planeta21/pole.js';
import { ALEJA, DZIELNICA, FALE, OKNO, POKOS, REJON, RODZAJ, RZEKI, ULICA, los, nadOtworem, planMiast, zabudowany } from '../src/game/planeta21/ziemiaMiasta.js';
import { lotDrona, osie, petla, zespolPola, zespolZakladu } from '../src/game/planeta21/ziemiaMaszyny.js';
import { PACZKA, POZIOMOW, R as RUINA, SLOW, SPOD, katalogKwartalow } from '../src/3d/ziemiaLot/miasto/kwartaly.js';
import { PACZKA_T, PLIK_MASZYN, SLOW_W, rozlozMaszyny } from '../src/3d/ziemiaLot/zniwiarze/dane.js';

// Kula pokryta miastem: bez danych planety, z prawdziwym szumem silnika.
const R = 6371000, D = Math.PI / 180, w = 64, h = 32;
const pole = { R, w, h, noise: szum3D(21), zabudowa: new Uint8Array(w * h).fill(120) };
const plan = planMiast(pole), hasz = i => { const x = Math.sin(i * 127.1 + 3.7) * 43758.5453; return x - Math.floor(x); };

test('Plan jest powtarzalny, a wygięcie ulic odwracalne', () => {
  const drugi = planMiast(pole);
  for (let i = 0; i < 40; i++) { const j = Math.floor(hasz(i) * 5000 - 2500); assert.deepEqual(plan.dzielnica(i * 77, j), drugi.dzielnica(i * 77, j)); }
  for (let i = 0; i < 400; i++) {
    const lon = hasz(i) * 6.28, lat = (hasz(i + 1000) - 0.5) * 2.4, p = plan.naPlan(lon, lat), z = plan.naZiemie(p.lon, p.lat);
    assert.ok(Math.abs(z.lon - lon) * R < 0.5 && Math.abs(z.lat - lat) * R < 0.5);
  }
  for (const [, , a, n] of FALE) assert.ok(Number.isInteger(n) && a * n / R < 0.22, 'fala domyka się na kuli i nie zawija ulic');
});

test('Tablica shadera wskazuje tę samą dzielnicę, kwartał i pokos co plan', () => {
  const { szer: W, wys } = plan.wymiarOkna, t = new Float32Array(W * wys * 4), lon0 = 106 * D, lat0 = 40.7 * D;
  plan.oknoPlanu(lon0, lat0, t);
  const wez = (x, y) => t.subarray((y * W + x) * 4, (y * W + x) * 4 + 4), k0 = plan.naPlan(lon0, lat0), y0 = k0.lat * R / DZIELNICA, r0 = lat0 * R / DZIELNICA / REJON;
  let pokosy = 0;
  for (let i = 0; i < 4000; i++) {
    const lon = lon0 + (hasz(i) - 0.5) * 70000 / (R * Math.cos(lat0)), lat = lat0 + (hasz(i + 5000) - 0.5) * 70000 / R;
    const p = plan.naPlan(lon, lat), lm = (p.lon - k0.lon) * R, pm = (p.lat - k0.lat) * R;
    // Te same kroki co `dzielnica` w planTSL.js.
    let r = Math.floor(pm / DZIELNICA + y0 - Math.floor(y0) + OKNO.bok / 2);
    if (pm < wez(0, r)[2]) r--; else if (pm >= wez(0, r + 1)[2]) r++;
    const row = wez(0, r), x = lm * row[0] + row[1], kol = q => q * OKNO.naDzielnice + 1;
    let k = Math.floor(x);
    if (x < wez(kol(k), r)[0]) k--; else if (x >= wez(kol(k + 1), r)[0]) k++;
    const t0 = wez(kol(k), r), t1 = wez(kol(k) + 1, r), t2 = wez(kol(k) + 2, r), q = plan.zPunktu(lon, lat), d = plan.dzielnica(q.i, q.j);
    // Na samej granicy float32 może wskazać sąsiada.
    const brzeg = Math.min(d.he - Math.abs((x - t0[1]) * row[3]), d.hn - Math.abs(pm - t0[2]));
    if (brzeg < 1) continue;
    assert.equal(t2[3], d.ziarno, 'inna dzielnica w punkcie ' + i);
    assert.equal(Math.floor(t2[2]), d.rodzaj);
    const e = (x - t0[1]) * row[3], n = pm - t0[2], u = e * t1[2] + n * t1[3], v = n * t1[2] - e * t1[3];
    const eP = (p.lon - d.lonP) * R * Math.cos((d.j + 0.5) * DZIELNICA / R), nP = (p.lat - d.latP) * R;
    assert.ok(Math.abs(u - (eP * d.c + nP * d.s)) < 0.2 && Math.abs(v - (nP * d.c - eP * d.s)) < 0.2, 'metry wzdłuż ulic');
    // Pole żniwne: rejon z tablicy i wzór skoszenia.
    const lz = (lon - lon0) * R, pz = (lat - lat0) * R, rr = Math.floor(pz / DZIELNICA / REJON + r0 - Math.floor(r0) + OKNO.rejony / 2), rw = wez(0, OKNO.bok + rr);
    if (rr < 0 || rr >= OKNO.rejony) continue;
    const kr = Math.floor(lz * rw[0] + rw[1]);
    if (kr < 0 || kr >= OKNO.rejony) continue;
    const f0 = wez(kr * OKNO.naPole + 1, OKNO.bok + rr), f1 = wez(kr * OKNO.naPole + 2, OKNO.bok + rr), f2 = wez(kr * OKNO.naPole + 3, OKNO.bok + rr), rj = plan.rejon(lon, lat), f = plan.poleZniwne(rj.ri, rj.rj);
    assert.equal(f2[3] > 0.5, !!f);
    if (!f) continue;
    const ee = (lz - f0[0]) * f0[2], nn = pz - f0[1], s = ee * f1[0] + nn * f1[1] + f0[3] / 2, tt = nn * f1[0] - ee * f1[1] + f1[2] * POKOS.szer / 2, [s1, t1b] = plan.naPolu(f, lon, lat);
    assert.ok(Math.abs(s - s1) < 0.2 && Math.abs(tt - t1b) < 0.2);
    if (plan.skoszone(f, s1, t1b, 0)) pokosy++;
  }
  assert.ok(pokosy > 100, 'próba objęła skoszone pasy: ' + pokosy);
});

test('Koryto rzeki: shader z fazami w kotwicy daje tę samą odległość co plan', () => {
  const T2 = 2 * Math.PI, fr = x => x - Math.floor(x), k0 = plan.naPlan(106 * D, 40.7 * D), yr = k0.lat * R / RZEKI.co, m0 = Math.floor(yr), faza = RZEKI.fale.map(([, n]) => fr(n * k0.lon / T2) * T2);
  let blisko = 0;
  for (let i = 0; i < 2000; i++) {
    const x = (hasz(i) - 0.5) * 80000, y = (hasz(i + 3000) - 0.5) * 80000, yy = y / RZEKI.co + yr - m0, m1 = Math.floor(yy + 0.5);
    let d = 1e6;
    for (let k = -1; k <= 1; k++) d = Math.min(d, Math.abs(yy * RZEKI.co - RZEKI.fale.reduce((q, [a, n, f], j) => q + a * Math.sin(x * n / R + faza[j] + fr((m1 + k + m0) * f / T2) * T2), (m1 + k) * RZEKI.co)));
    const p = plan.odRzeki(k0.lon + x / R, k0.lat + y / R);
    assert.ok(Math.abs(p - d) < 0.5, `${p} i ${d}`);
    if (d < RZEKI.pol) blisko++;
  }
  assert.ok(blisko > 10 && blisko < 120, 'koryta zajmują niewielką część miasta: ' + blisko);
  for (const [a, n] of RZEKI.fale) assert.ok(Number.isInteger(n) && a < RZEKI.co / 3);
});

test('Kwartały mieszczą się między alejami, a pole żniwne w swoim rejonie', () => {
  let ile = 0;
  for (let i = 0; i < 60; i++) {
    const d = plan.dzielnica(i * 131, 1900 + i);
    assert.ok(d.he > ALEJA && d.hn > ALEJA && d.bu > ULICA * 3 && d.bv > ULICA * 3);
    for (let iu = -8; iu < 8; iu++) for (let iv = -8; iv < 8; iv++) {
      const u = (iu + 0.5) * d.bu, v = (iv + 0.5) * d.bv;
      if (!plan.miesci(d, u, v, d.bu / 2, d.bv / 2) || !zabudowany(iu, iv, d.ziarno, d.p)) continue;
      ile++;
      for (const [a, b] of [[-1, -1], [1, 1], [-1, 1], [1, -1]]) {
        const x = u + a * d.bu / 2, y = v + b * d.bv / 2;
        assert.ok(Math.abs(x * d.c - y * d.s) <= d.he - ALEJA / 2 + 1e-6 && Math.abs(x * d.s + y * d.c) <= d.hn - ALEJA / 2 + 1e-6);
      }
    }
  }
  assert.ok(ile > 2000);
  let pola = 0;
  for (let j = 200; j < 330; j += 3) for (let i = 0; i < 40; i++) {
    const f = plan.poleZniwne(i * 9, j), q = {};
    if (!f) continue;
    pola++;
    assert.ok(f.k0 >= 1 && f.k0 + f.maszyn <= f.pasow, 'maszyny pracują na pasach pola');
    for (const [s, t] of [[0, 0], [f.dl, 0], [0, f.pasow * POKOS.szer], [f.dl, f.pasow * POKOS.szer]]) { plan.zPola(f, s, t, q); assert.deepEqual(plan.rejon(q.lon, q.lat), { ri: f.ri, rj: f.rj }); }
    for (let m = 0; m < f.maszyn; m++) assert.ok(plan.czolo(f, m, 0) > 700 && plan.czolo(f, m, 1e6) === f.dl, 'maszyna mieści się za czołem i zatrzymuje na końcu');
  }
  assert.ok(pola > 200);
});

test('Nad otworem gryzu i na jego brzegu nic nie stoi, dalej zabudowa jest', () => {
  // Ta sama kula cała w odkrywkach i miastach: bez odcięcia zakłady wisiałyby nad dziurą (środek 10° N 15° E, promień ok. 9,2°).
  const b = 0.16, p2 = { ...pole, zabudowa: new Uint8Array(w * h).map((_, i) => i % 2 ? 120 : 250), gryz: b }, q = planMiast(p2);
  let wOtworze = 0, dalej = 0;
  for (let i = 0; i < 3000; i++) {
    const lon = (195 + (hasz(i) - 0.5) * 30) * D, lat = (10 + (hasz(i + 9000) - 0.5) * 30) * D, z = q.zPunktu(lon, lat), d = q.dzielnica(z.i, z.j), pusto = d.rodzaj === RODZAJ.PUSTO && d.p === 0;
    if (nadOtworem(p2.noise, b, R, d.lon, d.lat)) { wOtworze++; assert.ok(pusto, `zabudowa nad otworem: ${d.lon / D - 180}, ${d.lat / D}`); } else if (!pusto) dalej++;
    const r = q.rejon(lon, lat), f = q.poleZniwne(r.ri, r.rj), c = {};
    if (f) for (const s of [0, f.dl]) for (const t of [0, f.pasow * POKOS.szer]) { q.zPola(f, s, t, c); assert.ok(!nadOtworem(p2.noise, b, R, c.lon, c.lat), 'pole żniwne nad otworem'); }
  }
  assert.ok(wOtworze > 500 && dalej > 500, `${wOtworze} nad otworem, ${dalej} dalej`);
  assert.ok(!nadOtworem(p2.noise, 0, R, 195 * D, 10 * D), 'bez gryzu nie ma otworu');
});

const katalog = katalogKwartalow(), i16 = (a, g) => (g ? a : a << 16) >> 16;
test('Katalog ruin: pełne paczki, bryły w swoim kwartale, budżet poziomów', () => {
  assert.equal(katalog.slowa.length % (PACZKA * SLOW), 0);
  assert.deepEqual(katalogKwartalow().slowa, katalog.slowa, 'to samo ziarno daje te same bryły');
  const rodzaje = new Set();
  for (const wz of katalog.wzory) {
    assert.equal(wz.poziomy.length, POZIOMOW);
    wz.poziomy.forEach(([od, ile], lod) => {
      assert.ok(ile * PACZKA <= [32000, 6000, 512, 128][lod], `${wz.rodzaj} poziom ${lod}: ${ile * PACZKA}`);
      if (lod) assert.ok(ile <= wz.poziomy[lod - 1][1]);
      let gora = 0;
      for (let q = od * PACZKA; q < (od + ile) * PACZKA; q++) {
        const o = q * SLOW;
        if (!katalog.slowa[o + 8]) continue;                       // dopełnienie paczki
        rodzaje.add(katalog.slowa[o + 8] >>> 24);
        for (let v = 0; v < 4; v++) {
          const a = katalog.slowa[o + v * 2], x = i16(a, false) / 256, y = i16(a, true) / 256;
          gora = Math.max(gora, (katalog.slowa[o + v * 2 + 1] & 0xffff) / 64 - SPOD);
          // Zapas na pochylone budynki, pręty i płyty gruzu.
          assert.ok(Math.abs(x) < wz.a + 34 && Math.abs(y) < wz.b + 34, `${wz.rodzaj}: ${x}, ${y}`);
        }
      }
      if (wz.rodzaj !== 'fundamenty' && wz.rodzaj !== 'estakada' && !['zwal', 'rumowisko', 'hale'].includes(wz.rodzaj)) assert.ok(gora > wz.wys * 0.3, `${wz.rodzaj} poziom ${lod} trzyma wysokość: ${gora} z ${wz.wys}`);
    });
  }
  assert.equal(rodzaje.size, Object.keys(RUINA).length, 'każdy rodzaj powierzchni ma swoje miejsce');
});

test('Pętla robota jest ciągła, a dron wraca na płytę', () => {
  const a = [0, 0, 0], b = [0, 0, 0], obw = 2 * (500 + Math.PI * 15);
  for (let s = 0; s < obw; s += 0.5) {
    petla(s, 500, 15, a); petla(s + 0.5, 500, 15, b);
    assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.51, 'skok drogi przy ' + s);
    const dk = Math.abs(a[2] - b[2]) % (2 * Math.PI);
    assert.ok(Math.min(dk, 2 * Math.PI - dk) < 0.04, 'skok kursu przy ' + s);
  }
  for (let u = 0; u < 1; u += 0.002) assert.ok(Math.abs(lotDrona(u).gora - lotDrona((u + 0.002) % 1).gora) < 0.02);
  assert.equal(lotDrona(0).gora, 0); assert.ok(lotDrona(0.57).gora === 1);
});

// Prawdziwy teren wymaga danych planety (test długi), tutaj wystarczy pole z pliku gry.
test('Żniwiarz stoi na gruncie za czołem pasa, a roboty trzymają się pola', async () => {
  const { poleZiemi } = await import('../src/game/planeta21/ziemia.js'), b = gunzipSync(readFileSync('public/assets/planety/solar/earth/earth_lot.bin'));
  const p = poleZiemi(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), { gryz: 0.16 }), q = planMiast(p), r = q.rejon(106 * D, 40.7 * D);
  let f = null; for (let i = 0; !f; i++) f = q.poleZniwne(r.ri + i, r.rj);
  const z = zespolPola(q, p, f), [M] = z.maszyny;
  for (const czas of [0, 600, 601]) {
    z.krok(czas);
    for (const o of z.obiekty) {
      assert.ok([o.x, o.y, o.z, ...o.X, ...o.Y, ...o.Z].every(Number.isFinite));
      for (const [a, c] of [[o.X, o.Y], [o.Y, o.Z], [o.Z, o.X]]) assert.ok(Math.abs(a[0] * c[0] + a[1] * c[1] + a[2] * c[2]) < 1e-9, 'osie prostopadłe');
      assert.ok(o.Z[2] > 0.9 && Math.hypot(o.x, o.y) < f.dl + 2600);
    }
    const s = o => o.x * f.c + o.y * f.s + f.dl / 2, czolo = q.czolo(f, 0, czas);
    assert.ok(s(M.sekcje[0]) < czolo && s(M.sekcje[0]) > s(M.sekcje[1]) && s(M.sekcje[1]) > s(M.sekcje[2]), 'głowica, huta, rampa');
  }
  let d = null; for (let i = 0; !d; i++) { const x = q.dzielnica(q.zPunktu(106 * D, 40.7 * D).i + i % 40, q.zPunktu(106 * D, 40.7 * D).j + Math.floor(i / 40)); if (x.rodzaj === RODZAJ.ZAKLAD) d = x; }
  const zak = zespolZakladu(q, p, d); zak.krok(5);
  assert.ok(zak.obiekty.filter(o => o.siatka.startsWith('z_')).length >= 5);
  const o = osie({ X: [0, 0, 0], Y: [0, 0, 0], Z: [0, 0, 0] }, 1, 0.1, -0.05); assert.ok(o.Z[2] > 0.98);
});

test('Plik modeli: komplet siatek, poziomy w budżecie, części ruchome', () => {
  const b = gunzipSync(readFileSync('public/' + PLIK_MASZYN)), m = rozlozMaszyny(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
  const duze = ['glowica', 'huta', 'rampa', 'z_piec', 'z_silosy', 'z_kruszarnia', 'z_sklad', 'z_chlodnie'];
  for (const n of [...duze, 'woznica', 'koparka', 'sortownik', 'dron']) assert.ok(m.siatki[n], 'brak siatki ' + n);
  const suma = (l, ns) => ns.reduce((s, n) => s + m.siatki[n].poziomy[l][1] * PACZKA_T, 0);
  assert.ok(suma(0, duze.slice(0, 3)) < 185000 && suma(1, duze.slice(0, 3)) < 18000 && suma(2, duze.slice(0, 3)) < 1700, [0, 1, 2].map(l => suma(l, duze.slice(0, 3))).join(' / '));
  for (let i = 0; i < m.indeksy.length; i++) if (m.indeksy[i] >= m.wierzcholki.length / SLOW_W) assert.fail('indeks poza buforem');
  for (const c of m.opis.czesci) assert.ok(c.ogniwa.length >= 1 && c.ogniwa.length <= 4 && m.siatki[c.siatka], c.nazwa);
  // Zakres i16 · 1/128 m.
  for (const s of Object.values(m.siatki)) assert.ok(Math.max(...s.max.map(Math.abs), ...s.min.map(Math.abs)) < 255);
});
assert.ok(los(1, 2, 3) === los(1, 2, 3));
