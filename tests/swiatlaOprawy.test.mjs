// Miejsca lamp na prawdziwych modelach okrętów nowej gry (tabela `src/data/oprawyOkretow.js`). Pilnuje zgłoszenia użytkownika z 24 grudnia:
// stare reflektory świeciły stałe parę stopni w dół ze stałej wysokości, jakby gra była płaska. Tu dla KAŻDEGO modelu i kilku póz w 3D
// (kurs, pochylenie, przechył, wysokość) oś reflektora ma się zgadzać z osią dziobu do 0,5°, a lampa ma stać na kadłubie.
// node --test tests/swiatlaOprawy.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { daneModelu, saDaneOkretow } from './helpers/aiScena.mjs';

globalThis.window = globalThis.window || {};
globalThis.document = globalThis.document ?? { createElement: () => ({ width: 0, height: 0, getContext: () => null }) };
const { OPRAWY_OKRETOW } = await import('../src/data/oprawyOkretow.js');
const { MODELE_SZKIELETU } = await import('../src/okrety-szkielet/modele.js');
const { podpisModelu } = await import('../src/3d/okretySzkielet/lod.js');
const { dlugoscModelu, odczytOpraw, ukryteCzesci } = await import('../src/3d/swiatlaOkretow/oprawyModelu.js');
const { DOBOR, osModelu, przeszkodyWiez, wolnyStozek } = await import('../src/3d/swiatlaOkretow/miejsca.js');
const { Promienie } = await import('../src/3d/swiatlaOkretow/promienie.js');
const { lampyKierunkowe } = await import('../src/3d/swiatlaOkretow/lampyKadluba.js');
const { PARY_FLOTY } = await import('../src/data/lampyKadlubaFloty.js');
const { PODSWIETLENIE, komplet, probaSwiatla, stoiWolno } = await import('../src/3d/swiatlaOkretow/podswietlenie.js');
const { POZA_FLOAT, LOT_FLOAT } = await import('../src/okrety-szkielet/plyty/plyty.js');
const { macierzPozy } = await import('../dema/swiatla-okretow/sceny.js');
const { wiezeModelu } = await import('../src/okrety-szkielet/walka/gniazda.js');

const MODELE = Object.keys(MODELE_SZKIELETU).filter((k) => !MODELE_SZKIELETU[k].probny), D = 180 / Math.PI;
/** Kurs, pochylenie, przechył [°] i położenie w SCENIE; ostatnia poza to lot 2100 km nad płaszczyzną. */
const POZY = [[0, 0, 0, 0], [90, 0, 0, 750], [37, 25, 40, 900], [-140, -60, 130, -3200], [200, 88, -170, 2.1e6]].map(([kurs, pochyl, przechyl, z]) => ({ kurs, pochyl, przechyl, z }));
const X = 6.3e6, Y = -5.1e6;

/** Odległość punktu od trójkątów jednej części modelu. */
function odCzesci(d, o, x, y, z) {
  const { pos, tri, triStart } = d.glb.trafienia, V = (i) => [pos[tri[i] * 3], pos[tri[i] * 3 + 1], pos[tri[i] * 3 + 2]], il = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], r = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  let naj = Infinity;
  for (let t = triStart[o]; t < triStart[o + 1]; t += 3) {
    // najbliższy punkt trójkąta (Ericson, rozdz. 5.1.5)
    const a = V(t), b = V(t + 1), c = V(t + 2), p = [x, y, z], ab = r(b, a), ac = r(c, a), ap = r(p, a), d1 = il(ab, ap), d2 = il(ac, ap);
    let q;
    const bp = r(p, b), d3 = il(ab, bp), d4 = il(ac, bp), cp = r(p, c), d5 = il(ab, cp), d6 = il(ac, cp), vc = d1 * d4 - d3 * d2, vb = d5 * d2 - d1 * d6, va = d3 * d6 - d5 * d4;
    const na = (s, u, w) => s.map((v, i) => v + u[i] * w);
    if (d1 <= 0 && d2 <= 0) q = a; else if (d3 >= 0 && d4 <= d3) q = b; else if (d6 >= 0 && d5 <= d6) q = c;
    else if (vc <= 0 && d1 >= 0 && d3 <= 0) q = na(a, ab, d1 / (d1 - d3)); else if (vb <= 0 && d2 >= 0 && d6 <= 0) q = na(a, ac, d2 / (d2 - d6));
    else if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) q = na(b, r(c, b), (d4 - d3) / (d4 - d3 + d5 - d6));
    else { const s = 1 / (va + vb + vc); q = na(na(a, ab, vb * s), ac, vc * s); }
    const k = r(p, q), w = il(k, k); if (w < naj) naj = w;     // zdegenerowany trójkąt daje NaN i odpada
  }
  return Math.sqrt(naj);
}

test('każdy okręt gry ma miejsca lamp w tabeli', () => {
  assert.deepEqual(MODELE.filter((k) => !OPRAWY_OKRETOW[k]), []);
  assert.deepEqual(Object.keys(OPRAWY_OKRETOW).filter((k) => !MODELE.includes(k)), []);
});

for (const k of ['atlas', 'supercapital-tn', ...Object.keys(PARY_FLOTY)]) test(`${k}: oprawy kierunkowe stoją na płytach i celują w kadłub`, { skip: !saDaneOkretow }, async () => {
  const d = await daneModelu(k), B = new Promienie(d, ukryteCzesci(d));
  const bazowe = odczytOpraw(OPRAWY_OKRETOW[k], dlugoscModelu(d)).podswietlenie;
  const lampy = lampyKierunkowe(k, podpisModelu(d), bazowe);
  assert.ok(lampy !== bazowe, 'po eksporcie sprawdź miejsca lamp');
  assert.equal(lampy.length, bazowe.length);
  assert.equal(lampyKierunkowe(k, -1, bazowe), bazowe);
  const reczne = lampy.filter((q) => q.barwa);
  assert.equal(reczne.length, 2 * (PARY_FLOTY[k]?.pary.length ?? 12));
  assert.ok(reczne.length >= 4);
  assert.ok(lampy.slice(reczne.length).every((l) => bazowe.some((b) => b.obj === l.obj && b.x === l.x && b.y === l.y)));
  for (const l of reczne) {
    const nazwa = `${k} / ${l.obj} / ${l.x.toFixed(1)}`;
    assert.ok(odCzesci(d, l.obj, l.x - l.wys * l.gx, l.y - l.wys * l.gy, l.z - l.wys * l.gz) < 0.2, nazwa);
    assert.ok(Math.abs(l.ax * l.gx + l.ay * l.gy + l.az * l.gz) < 1e-6);
    assert.ok(stoiWolno(B, l), nazwa);
    assert.ok(B.traf(l.x, l.y, l.z, l.ax, l.ay, l.az, l.r), `${nazwa} świeci w pustkę`);
    assert.ok(B.t > 2 * l.szklo, `${nazwa} zasłonięta po ${B.t} j.`);
    const p = probaSwiatla(B, { ...l }, [], dlugoscModelu(d));
    assert.ok(p.kadlub > 0.5, `${nazwa} większość wiązki omija poszycie`);
    assert.ok(p.zaSciana <= 0.15, `${nazwa} przeciek za płytą`);
  }
  if (k === 'supercapital-tn') {
    // Próbki poszycia na wysokości liter TERRA NOVA, na obu burtach.
    const { oswietlenie } = await import('../src/3d/swiatlaOkretow/poklad.js');
    const { SUFIT_LAMPEK } = await import('../src/3d/swiatlaOkretow/maski.js');
    for (const s of [-1, 1]) for (const x of [-365, -340, -310, -280, -255, -240]) {
      assert.ok(B.traf(x, s * 400, 15, 0, -s, 0));
      const y = s * (400 - B.t);
      const moc = lampy.reduce((a, l) => a + oswietlenie(l, x, y, 15, B.nx, B.ny, B.nz, l.moc, l.sufit ?? SUFIT_LAMPEK), 0);
      assert.ok(moc > 0.12, `napis w cieniu przy x=${x}, burta ${s}`);
    }
  }
});

for (const k of MODELE) test(`${k}: reflektory świecą w osi dziobu w każdej pozie, lampy stoją na kadłubie`, { skip: !saDaneOkretow }, async () => {
  const THREE = await import('three/webgpu');
  const { LAMPY, OprawyOkretow } = await import('../src/3d/swiatlaOkretow/oprawyOkretow.js');
  const { KROK_REKORDU, POLE, RODZAJ, RekordySwiatel, utworzWejscie } = await import('../src/3d/swiatlaOkretow/styk.js');
  const { Core3D } = await import('../src/3d/core3d.js');
  Core3D.frameNowMs = () => 0;
  const d = await daneModelu(k), dl = dlugoscModelu(d), os = osModelu(d);
  assert.equal(OPRAWY_OKRETOW[k].podpis, podpisModelu(d), `model się zmienił: node scripts/oprawy-okretow.mjs --zapisz --modele ${k}`);
  const O = odczytOpraw(OPRAWY_OKRETOW[k], dl);

  // --- miejsca na modelu
  assert.equal(O.reflektory.length, 2, 'para reflektorów');
  const [L, P] = O.reflektory;
  assert.ok(L.y > os && P.y < os && Math.abs(L.y + P.y - 2 * os) < 0.1 && Math.abs(L.x - P.x) < 0.1, 'naprzeciw siebie po obu burtach');
  assert.ok(L.x > d.obrys.x1 - DOBOR.dziob * dl, 'na dziobie');
  assert.ok(O.szukacz && O.szukacz.dol.length === 13, 'reflektor za kursorem');
  assert.equal(O.nawigacyjne.length, 6);
  for (const l of [...O.reflektory, O.szukacz]) {
    const stopa = odCzesci(d, l.obj, l.x, l.y, l.z - l.wys);
    assert.ok(stopa < 1 + 0.004 * dl, `noga lampy ${stopa.toFixed(2)} j. od blachy ${d.M.nazwa[l.obj]}`);
    assert.ok(l.wys >= 1.6 * l.szklo - 0.01 && l.wys <= 6.5 * l.szklo, `szkło ${(l.wys / l.szklo).toFixed(1)} promieni nad blachą`);
  }
  for (const l of O.nawigacyjne) {
    assert.ok((l.y - os) * l.burta > 0, 'lampa nawigacyjna po swojej burcie');
    assert.ok(Math.abs(Math.hypot(l.gx, l.gy, l.gz) - 1) < 1e-6 && Math.abs(l.gx * l.ax + l.gy * l.ay + l.gz * l.az) < 1e-6, 'obudowa lampy nawigacyjnej ma swoją „górę” także na pionowej burcie');
    assert.ok(odCzesci(d, l.obj, l.x, l.y, l.z) < 3 * l.szklo + 1, `lampa nawigacyjna ${odCzesci(d, l.obj, l.x, l.y, l.z).toFixed(1)} j. od kadłuba`);
  }
  for (const l of O.podswietlenie) assert.ok(Math.abs(Math.hypot(l.gx, l.gy, l.gz) - 1) < 1e-6);
  for (const l of O.podswietlenie) {
    const w = odCzesci(d, l.obj, l.x - l.nx * l.wys, l.y - l.ny * l.wys, l.z - l.nz * l.wys);
    assert.ok(w < 0.5, `wspornik ${w.toFixed(2)} j. od ściany ${d.M.nazwa[l.obj]}`);
    assert.ok(l.ax * l.nx + l.ay * l.ny + l.az * l.nz < (l.klasa === 'poklad' ? -0.02 : -0.2), 'świeci ku ścianie, nie od niej');     // pokładowa świeci prawie płasko
  }

  // --- cała droga do rekordu, w kilku pozach 3D
  const grupa = new THREE.Group(), poza = new Float32Array(d.M.n * POZA_FLOAT), swiat = { obrazy: [], obrazGracza: () => swiat.obrazy[0] };
  for (let o = 0; o < d.M.n; o++) poza[o * POZA_FLOAT] = poza[o * POZA_FLOAT + 5] = poza[o * POZA_FLOAT + 10] = 1;
  swiat.obrazy.push({ d, okret: { id: 3, d, dzialajacy: true, zniszczony: false }, partie: { poza, lot: new Float32Array(d.M.n * LOT_FLOAT), grupa, zasilanie: null } });
  grupa.matrixAutoUpdate = false;
  const rek = new RekordySwiatel(), wej = utworzWejscie(), M = new OprawyOkretow(swiat, rek, wej);
  let teraz = 0;
  Core3D.frameNowMs = () => teraz;
  for (const Q of POZY) {
    const R = macierzPozy(Q);
    grupa.matrix.set(R[0], R[1], R[2], X, R[3], R[4], R[5], Y, R[6], R[7], R[8], Q.z, 0, 0, 0, 1);
    grupa.updateMatrixWorld(true);
    const oko = new Float64Array(16); oko[12] = X; oko[13] = Y - 3 * dl; oko[14] = Q.z + 2 * dl;
    for (let i = 0; i < 90; i++) { teraz += 50; M.klatka(null, oko, 1500); }
    const lampy = [];
    for (let i = 0; i < rek.n; i++) { const o = i * KROK_REKORDU, D0 = rek.dane; if (D0[o + POLE.RODZAJ] === RODZAJ.REFLEKTOR) lampy.push(D0.slice(o, o + KROK_REKORDU)); }
    assert.equal(lampy.length, 2);
    for (const [i, l] of lampy.entries()) {
      assert.ok(l[POLE.I] > 0.25 * LAMPY.reflektor.I && l[POLE.J] > 0 && l[POLE.S] > 0, 'świeci');
      const dziob = [R[0], R[3], R[6]], kat = Math.acos(Math.min(1, l[POLE.AX] * dziob[0] + l[POLE.AY] * dziob[1] + l[POLE.AZ] * dziob[2])) * D;
      assert.ok(kat < 0.5, `kurs ${Q.kurs}, pochylenie ${Q.pochyl}, przechył ${Q.przechyl}: oś lampy ${kat.toFixed(3)}° od osi dziobu`);
      // położenie z powrotem w ramie okrętu: ta sama blacha, bez stałej wysokości
      const w = [l[POLE.X] - X, l[POLE.Y] - Y, l[POLE.Z] - Q.z], p = [0, 1, 2].map((q) => R[q] * w[0] + R[3 + q] * w[1] + R[6 + q] * w[2]), wz = O.reflektory[i];
      assert.ok(Math.hypot(p[0] - wz.x, p[1] - wz.y, p[2] - wz.z) < 0.02, 'lampa jedzie z kadłubem');
      const g = Math.hypot(l[POLE.GX], l[POLE.GY], l[POLE.GZ]), prost = l[POLE.GX] * l[POLE.AX] + l[POLE.GY] * l[POLE.AY] + l[POLE.GZ] * l[POLE.AZ];
      assert.ok(Math.abs(g - 1) < 1e-6 && Math.abs(prost) < 1e-6, '„góra” prostopadła do osi');
      const pion = [R[2], R[5], R[8]];
      assert.ok(l[POLE.GX] * pion[0] + l[POLE.GY] * pion[1] + l[POLE.GZ] * pion[2] > 0.999, 'noga stoi na pokładzie także w przechyle');
    }
  }
});

// Próba światła promieniami na prawdziwej siatce, tą samą miarą, którą narzędzie dobierało miejsca.
for (const k of MODELE) test(`${k}: światło kadłuba pada na kadłub, nie w próżnię i nie na pokład; przed reflektorem pusto`, { skip: !saDaneOkretow }, async () => {
  const { lampyWlasneModelu } = await import('../src/3d/swiatlaOkretow/lampyWlasne.js');
  const d = await daneModelu(k), dl = dlugoscModelu(d), O = odczytOpraw(OPRAWY_OKRETOW[k], dl), B = new Promienie(d, ukryteCzesci(d)), W = przeszkodyWiez(wiezeModelu(d)), T = PODSWIETLENIE, wlasne = lampyWlasneModelu(d);
  for (const l of O.reflektory) assert.ok(wolnyStozek(B, W, l.x, l.y, l.z, 9, 2 * dl), 'wiązka zahacza o własny kadłub');
  for (const l of O.nawigacyjne) assert.ok(!B.zaslania(l.x, l.y, l.z, l.ax, l.ay, l.az, 5 * l.szklo), `szkło lampy nawigacyjnej (${l.miejsce}) schowane w kadłubie`);
  const { POKLAD, kompletPokladu, oswietlenie, probkiKadluba } = await import('../src/3d/swiatlaOkretow/poklad.js');
  const sciany = O.podswietlenie.filter((l) => l.klasa !== 'poklad'), poklad = O.podswietlenie.filter((l) => l.klasa === 'poklad');
  assert.ok(sciany.length >= 0.7 * komplet(dl), `${sciany.length} lamp zamiast ${komplet(dl)}`);
  assert.ok(poklad.length >= 4 && poklad.length <= kompletPokladu(dl) && poklad.length % 2 === 0, `${poklad.length} lamp pokładowych`);
  assert.equal(O.podswietlenie[0].klasa, 'poklad', 'z daleka świeci najpierw lampa pokładowa');
  // lampy pokładowe: z kamery gry widać bryłę okrętu, a pokład nie jest zalany
  const S = probkiKadluba(d, B, 60); let przed = 0, po = 0, jasne = 0;
  for (const q of S) { let a = 0, b = 0; for (const l of wlasne) { const x = l.x - q[0], y = l.y - q[1], z = l.z - q[2], r = Math.sqrt(x * x + y * y + z * z) || 1, u = r / l.r; if (u < 1) a += l.moc * (1 - u * u) ** 2 / (1 + 4 * u * u) * Math.max(0, (x * q[3] + y * q[4] + z * q[5]) / r); }
    for (const l of O.podswietlenie) { const e = oswietlenie(l, q[0], q[1], q[2], q[3], q[4], q[5], l.moc, POKLAD.sufit); if (l.klasa === 'poklad') b += e; else a += e; } if (a > 0.12) przed++; if (a + b > 0.12) po++; if (b > POKLAD.najwiecej) jasne++; }
  assert.ok(po > 0.4 * S.length && po > przed + 0.12 * S.length, `czytelne ${(po / S.length).toFixed(2)} kadłuba, bez lamp pokładowych ${(przed / S.length).toFixed(2)}`);
  assert.ok(jasne < 0.02 * S.length, `lampy pokładowe prześwietlają ${(jasne / S.length).toFixed(3)} kadłuba`);
  for (const [i, l] of sciany.entries()) {
    assert.ok(stoiWolno(B, l), `lampa ${i} (${l.klasa}) tkwi w kadłubie przy ${d.M.nazwa[l.obj]}`);
    const p = probaSwiatla(B, { ...l }, wlasne, dl), opis = `lampa ${i} (${l.klasa}) na ${d.M.nazwa[l.obj]}: ${JSON.stringify(p)}`;
    assert.ok(p.kadlub > T.wKadlub - 0.03, `w próżnię — ${opis}`);
    assert.ok(p.poklad < T.wPoklad + 0.02, `zalewa pokład — ${opis}`);
    assert.ok(p.zaSciana < T.zaSciane + 0.02, `świeci za ścianą — ${opis}`);
    assert.ok(p.widac > T.widac - 0.05, `oświetla niewidoczne miejsce — ${opis}`);
  }
});
