// Światła okrętów, SNOP (`src/3d/swiatlaOkretow/snopy.js`): prawdziwy WGSL z budowy three liczony w Node obok gęstego marszu w double
// (tests/helpers/swiatlaWzorzec.mjs, bez wspólnego kodu). Widoki z boku, pod światło, z okiem w snopie i w samym szkle, z okrętem i ścianą
// w snopie, w dymie i w powietrzu; to samo przy zerze i 2100 km nad płaszczyzną, 7,8 mln j. od zera.
// node --test tests/swiatlaObrazSnop.test.mjs      z większą liczbą pikseli: HULLFALL_TESTY_DLUGIE=1
import test from 'node:test';
import assert from 'node:assert/strict';
globalThis.window ??= {};
globalThis.document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => null }) };
const THREE = await import('three/webgpu');
const { MaskiLamp } = await import('../src/3d/swiatlaOkretow/maski.js');
const { KAFLE } = await import('../src/3d/swiatlaOkretow/cienieBryl.js');
const { Snopy } = await import('../src/3d/swiatlaOkretow/snopy.js');
const { RekordySwiatel, utworzWejscie } = await import('../src/3d/swiatlaOkretow/styk.js');
const H = await import('./helpers/swiatlaProbne.mjs'), Wz = await import('./helpers/swiatlaWzorzec.mjs');
const { POLE } = H, W = 640, Hh = 360, GESTO = process.env.HULLFALL_TESTY_DLUGIE === '1' ? 5 : 19;

const M = new MaskiLamp(), rt = new THREE.RenderTarget(8, 8, { samples: 4 }); rt.depthTexture = new THREE.DepthTexture(8, 8);
const S = new Snopy(M, rt.depthTexture), wgsl = H.zbuduj(S.stozki), { SUFIT_PROZNI } = await import('../src/3d/swiatlaOkretow/snopy.js');
S.U.sufitProzni.value = 1e9; S.U.fala.value.w = 0;     // wzorzec liczy samą całkę w jednolitym ośrodku, sufit snopu i kłębienie mają własne testy
let glebia = null, mapa = null, K = H.kamera([0, 0, 0], [1, 0, 0]);
const kam = { get projectionMatrix() { return K.projectionMatrix; }, get matrixWorld() { return K.matrixWorld; }, get matrixWorldInverse() { return K.matrixWorldInverse; } };
const O = H.srodowisko(wgsl, kam, { 'swiatlaOkretow: głębia': (G, x, y) => { for (let q = 0; q < 4; q++) G[q] = glebia ? glebia(2 * x + (q & 1), 2 * y + (q >> 1)) : 0; }, 'swiatlaOkretow: mapy cienia': (G, x, y) => { G[0] = mapa ? mapa(x, y) : 0; } });
const piks = H.piksele(wgsl, O), miekko = (x) => 0.8 * x / (0.8 + x);

/** Jedno ujęcie: { naj — jasność, blad — największy błąd jasności na ekranie, sredni, swieci — pikseli ze światłem }. */
function ujecie({ L, lampa = {}, oko, cel, pudlo = null, osrodek = null, okno = 1 }) {
  const q0 = (d) => L.map((x, i) => x + d[i]), rek = new RekordySwiatel(2), o = H.lampa(rek, { x: L[0], y: L[1], z: L[2], ...(typeof lampa === 'function' ? lampa(L) : lampa) }), D = rek.dane, v = (k) => D[o + POLE[k]], Lx = [v('X'), v('Y'), v('Z')], wej = utworzWejscie();
  if (osrodek) { const Os = osrodek(L); wej.osrodek = { tlo: 0, powietrze: null, kule: [], ...Os, n: Os.kule?.length ?? 0 }; }
  K = H.kamera(q0(oko), q0(cel), { W, H: Hh });
  const e = K.matrixWorld.elements, E = [e[12], e[13], e[14]], maska = new Int16Array(2).fill(-1), tnie = pudlo ? Wz.pudlo(q0(pudlo.c), pudlo.h) : null;
  M.zacznij();
  if (tnie) {
    // mapa cienia ułożona tak, jak rysuje ją `cienieBryl.js` (test w swiatlaObraz): zapis z rzutu przez środek teksela
    maska[0] = M.zapisz(D, o, { ox: 0, oy: 0, moc: 1 }, KAFLE, 0); const a = [v('AX'), v('AY'), v('AZ')], g = [v('GX'), v('GY'), v('GZ')], b = H.krzyz(a, g);
    mapa = (x, y) => { const nx = (x + 0.5) / 256 - 1, ny = 1 - (y + 0.5) / 256, t = tnie(Lx, a.map((q, i) => q + b[i] * nx * v('TB') + g[i] * ny * v('TG'))); return Number.isFinite(t) ? 100 / (t + 2) : 0; };
    glebia = (x, y) => { const { D: d, l } = H.promien(K, x, y, W, Hh), t = tnie(E, d); return Number.isFinite(t) ? 1000 * l / t : 0; };
  } else mapa = glebia = null;
  assert.equal(S.przygotuj(rek, { maska, gracz: null, obrazy: null, wej, moc: 1 }, K, W, Hh), 1, 'snop w kadrze');
  const widac = tnie ? (X) => { const d = X.map((x, i) => x - Lx[i]), l = Math.hypot(...d); return tnie(Lx, d.map((q) => q / l)) < l ? 0 : 1; } : null, blok = tnie ? 4 : okno;
  const szklo = 0.9 * 4 * -[0, 1, 2].reduce((z, i) => z + (Lx[i] - E[i]) * e[8 + i], 0) / (K.projectionMatrix.elements[5] * Hh);
  let naj = 0, blad = 0, suma = 0, n = 0, swieci = 0;
  for (let y = 4; y < Hh / 2 - 4; y += GESTO) for (let x = 4; x < W / 2 - 4; x += GESTO) {
    // z cieniem i tuż przy lampie: średnia z kraty 4 × 4 teksele (tyle zbiera nakładka) wobec średniej wzorca z tych samych promieni
    let a = 0, b = 0;
    for (let j = 0; j < blok; j++) for (let i = 0; i < blok; i++) {
      const w = piks(x + i, y + j, { vSnopNr: 0 }); assert.ok(w && w.every(Number.isFinite) && w[0] >= 0, `piksel ${x}, ${y}: ${w}`); a += w[0] / blok ** 2;
      const { D: d, l } = H.promien(K, (x + i) * 2 + 0.5, (y + j) * 2 + 0.5, W, Hh); let tS = 1e7;
      if (glebia) { const px = [0, 1, 2, 3].map((q) => glebia(2 * (x + i) + (q & 1), 2 * (y + j) + (q >> 1))), g = (x + i + y + j) % 2 ? Math.min(...px) : Math.max(...px); if (g > 0) tS = 1000 / g * l; }
      b += Wz.wzorzecSnopu(D, o, E, d, tS, { osrodek: osrodek ? wej.osrodek : null, widac, probek: tnie ? 700 : 3000, szklo })[0] / blok ** 2;
    }
    a = miekko(a); b = miekko(b);     // miękki sufit idzie po zebraniu okna, jak w nakładce
    naj = Math.max(naj, b); if (b > 5e-4) swieci++; const er = Math.abs(a - b); blad = Math.max(blad, er); suma += er; n++;
  }
  return { naj, blad, sredni: suma / n, swieci };
}

const ZERO = [0, 0, 0], WYSOKO = [6e6 + 0.4, -5e6 - 0.3, 2.1e6 + 0.2];
const WIDOKI = {
  'z boku': { oko: [1800, -4200, 2600], cel: [1800, 0, 0] }, 'z góry 40° bliżej': { oko: [1500, -1500, 1300], cel: [1700, 0, 0] }, 'pod światło': { oko: [5200, -700, 500], cel: [0, 0, 0] }, 'na wprost w lampę': { oko: [3000, 0, 0], cel: [0, 0, 0] },
  'oko w snopie': { oko: [2600, 90, 60], cel: [1200, 0, 0] }, 'oko w snopie, w bok': { oko: [2600, 90, 60], cel: [2600, 1000, 60] }, 'zza lampy wzdłuż osi': { oko: [-600, 60, 220], cel: [3000, 0, 0] }, 'stroma oś': { lampa: { os: [0.1, 0.05, -1] }, oko: [1800, -4200, -600], cel: [0, 0, -1500] },
  'za myszą': { lampa: { pol: 5, R: 8500, J: 0.34 }, oko: [1500, -1500, 1300], cel: [1700, 0, 0] }
};
// w bok z wnętrza snopu jest prawie ciemno: światło tuż przed okiem się nie liczy
for (const [n, w] of Object.entries(WIDOKI)) test(`snop wobec wzorca: ${n}`, () => {
  for (const L of [ZERO, WYSOKO]) { const r = ujecie({ L, ...w }); assert.ok(r.swieci > 3 || n === 'oko w snopie, w bok', `świeci ${r.swieci}`); assert.ok(r.blad < 0.006, `błąd ${r.blad} przy jasności ${r.naj}`); assert.ok(r.sredni < 0.001); }
});
test('snop wobec wzorca: oko tuż przy lampie, przed szkłem i w samym szkle', () => {
  for (const L of [ZERO, WYSOKO]) for (const w of [{ oko: [3, 9, 2], cel: [40, 0, 0] }, { oko: [6, 1, 0.5], cel: [0, 0, 0] }, { oko: [0.5, 0, 0], cel: [100, 5, 0] }, { oko: [0, 0, 0], cel: [0, 50, 10] }, { oko: [-1, 0.4, 0], cel: [50, 0, 0] }]) { const r = ujecie({ L, ...w, okno: 4 }); assert.ok(r.blad < 0.025, `oko ${w.oko}: błąd ${r.blad}, jasność ${r.naj}`); }
});
test('snop wobec wzorca: okręt rzuca w nim cień i zasłania dalszą część, oko z boku i w snopie', () => {
  for (const L of [ZERO, WYSOKO]) for (const [w, prog] of [[{ oko: [1800, -4200, 2600], cel: [1800, 0, 0], pudlo: { c: [1500, 60, 0], h: [90, 312, 45] } }, 0.003], [{ oko: [1500, -1500, 1300], cel: [1700, 0, 0], pudlo: { c: [1500, 60, 0], h: [90, 312, 45] } }, 0.006], [{ oko: [3200, 90, 60], cel: [1200, 0, 0], pudlo: { c: [1500, 60, 0], h: [90, 112, 45] } }, 0.03]]) { const r = ujecie({ L, ...w }); assert.ok(r.blad < prog && r.sredni < 0.003, `błąd ${r.blad}, średni ${r.sredni}, jasność ${r.naj}`); }
});
test('snop wobec wzorca: ściana ucina światło, dym i powietrze je rozjaśniają', () => {
  for (const L of [ZERO, WYSOKO]) {
    const bok = { oko: [1400, -1600, 1000], cel: [1400, 0, 0] }, wolny = ujecie({ L, ...bok });
    const sc = ujecie({ L, ...bok, lampa: (Q) => ({ sciana: [-0.9, 0.3, 0.1, 0.9 * (Q[0] + 1500) - 0.3 * Q[1] - 0.1 * Q[2]] }) }); assert.ok(sc.blad < 0.002 && sc.swieci < wolny.swieci, `ściana: ${sc.swieci} z ${wolny.swieci}`);
    const dym = ujecie({ L, ...bok, osrodek: (Q) => ({ kule: [{ x: Q[0] + 1400, y: Q[1] + 50, z: Q[2], r: 420, gestosc: 0.8 }] }) }); assert.ok(dym.blad < 0.004 && dym.naj > 1.9 * wolny.naj, `dym ${dym.naj} wobec ${wolny.naj}, błąd ${dym.blad}`);
    const pow = ujecie({ L, ...bok, osrodek: (Q) => ({ powietrze: { x: Q[0], y: Q[1], z: Q[2] - 38700, R: 37800, h: 900, gestosc: 0.9 } }) }); assert.ok(pow.blad < 0.004 && pow.naj > wolny.naj, `powietrze ${pow.naj}, błąd ${pow.blad}`);
  }
});

test('jasność przy szkle z boku to J, niezależnie od wielkości lampy; tabela projektu', () => {
  for (const [szklo, pol, R] of [[3.7, 9, 5450], [0.8, 9, 840], [4, 5, 9000]]) {
    const r = new RekordySwiatel(1), o = H.lampa(r, { szklo, pol, R, J: 0.2 }), j = (x) => miekko(Wz.wzorzecSnopu(r.dane, o, [x, -40 * R, 0], [0, 1, 0], 1e9, { probek: 20000 })[0]);
    K = H.kamera([szklo * 0.02, -1.2 * R, 0], [szklo * 0.02, 0, 0], { W, H: Hh, fov: 200 * szklo / R, near: 0.1 }); mapa = glebia = null;
    S.przygotuj(r, { maska: new Int16Array(1).fill(-1), gracz: null, obrazy: null, wej: utworzWejscie(), moc: 1 }, K, W, Hh);
    const w = Math.max(...Array.from({ length: 12 }, (_, i) => piks(W / 4 + i, Hh / 4, { vSnopNr: 0 })[0])); assert.ok(w > 0.17 && w < 0.21, `szkło ${szklo}: ${w}`);
    if (szklo === 3.7) for (const [z, w2] of [[85, 0.0409], [426, 0.0103], [1704, 0.0026]]) assert.ok(Math.abs(j(z) - w2) < 0.001, `${z} j. od szkła: ${j(z)}`);
  }
});

test('sufit snopu: próżnia nie zalewa ekranu pod światło, gęsty ośrodek i widok z boku zostają bez zmian', () => {
  const r = new RekordySwiatel(1), wej = utworzWejscie(), licz = (oko, cel, tlo, sufit) => { r.zacznij(); H.lampa(r); wej.osrodek = { tlo, powietrze: null, kule: [], n: 0 }; mapa = glebia = null; K = H.kamera(oko, cel, { W, H: Hh }); S.U.sufitProzni.value = sufit; S.przygotuj(r, { maska: new Int16Array(1).fill(-1), gracz: null, obrazy: null, wej, moc: 1 }, K, W, Hh); return piks(W / 4, Hh / 4, { vSnopNr: 0 })[0]; };
  try {
    const wprost = [[3000, 60, 30], [0, 0, 0]], bok = [[600, -1500, 900], [600, 0, 0]];
    assert.ok(licz(...wprost, 0, 1e9) > 0.6); assert.ok(licz(...wprost, 0, SUFIT_PROZNI) <= SUFIT_PROZNI);
    for (const tlo of [0, 0.3]) { const a = licz(...bok, tlo, 1e9), b = licz(...bok, tlo, SUFIT_PROZNI); assert.ok(a > 0.01 && b > 0.9 * a && b <= a * 1.0001, `z boku ${b} wobec ${a}`); }
    const gesto = licz(...wprost, 0.5, SUFIT_PROZNI); assert.ok(gesto > 1.4 * licz(...wprost, 0, SUFIT_PROZNI) && gesto < 0.8, `w gęstym powietrzu pod światło jaśniej, ale bez białej plamy: ${gesto}`);
    // cały promień w cieniu: zero, a nie 0 / 0
    r.zacznij(); const o = H.lampa(r), maska = new Int16Array(1); M.zacznij(); maska[0] = M.zapisz(r.dane, o, { ox: 0, oy: 0, moc: 1 }, KAFLE, 0); mapa = () => 50; K = H.kamera(...bok, { W, H: Hh });
    S.przygotuj(r, { maska, gracz: null, obrazy: null, wej, moc: 1 }, K, W, Hh); assert.deepEqual(piks(W / 4, Hh / 4, { vSnopNr: 0 }), [0, 0, 0, 0]); mapa = null;
  } finally { S.U.sufitProzni.value = 1e9; }
});

test('kłębienie: średnio nic nie dodaje, nie schodzi poniżej zera, nie zależy od miejsca w świecie i płynie razem z czasem', () => {
  const r = new RekordySwiatel(1), wej = utworzWejscie(), P = { maska: new Int16Array(1).fill(-1), gracz: null, obrazy: null, wej, moc: 1, czas: 0 };
  wej.osrodek = { tlo: 0.05, powietrze: null, kule: [{ x: 0, y: 0, z: 0, r: 1700, gestosc: 0.5 }], n: 1 };
  const rzad = (dx, czas, w) => { r.zacznij(); H.lampa(r, { x: dx }); wej.osrodek.kule[0].x = dx + 2200; mapa = glebia = null; K = H.kamera([dx + 2200, -2600, 1500], [dx + 2200, 0, 0], { W, H: Hh }); P.czas = czas; S.U.fala.value.w = w; S.przygotuj(r, P, K, W, Hh); return Array.from({ length: 70 }, (_, i) => piks(6 + 4 * i, Hh / 4 + (i & 3), { vSnopNr: 0 })[0]); };
  try {
    const gladko = rzad(0, 0, 0), klebi = rzad(0, 0, 1), sr = (a) => a.reduce((x, y) => x + y, 0) / a.length, st = klebi.map((v, i) => v / Math.max(gladko[i], 1e-6)).filter((_, i) => gladko[i] > 0.004);
    assert.ok(st.length > 30 && Math.min(...st) > 0.1 && Math.max(...st) < 2.6 && Math.max(...st) - Math.min(...st) > 0.4, `kłęby ${Math.min(...st)}…${Math.max(...st)}`); assert.ok(Math.abs(sr(klebi) / sr(gladko) - 1) < 0.25, `średnia ${sr(klebi) / sr(gladko)}`);
    // okres fali 1400 j.: 7 mln j. dalej to samo miejsce w fali daje ten sam obraz, a po dwóch sekundach inny, ale podobny
    const dalej = rzad(1400 * 5000, 0, 1), potem = rzad(0, 2, 1); assert.ok(dalej.every((v, i) => Math.abs(v - klebi[i]) < 0.002 + 0.02 * klebi[i]), 'daleko od zera ten sam obraz'); const zm = potem.map((v, i) => Math.abs(v - klebi[i])); assert.ok(Math.max(...zm) > 1e-4 && Math.max(...zm) < 0.25 * Math.max(...klebi), 'dryf jest powolny');
  } finally { S.U.fala.value.w = 0; }
});

test('dym po drodze gasi snop: kłąb między snopem a okiem i kłąb przed miejscem, na które patrzy oko', () => {
  const bok = { L: ZERO, oko: [2600, -3000, 900], cel: [2600, 0, 0] }, wolny = ujecie(bok), przed = ujecie({ ...bok, osrodek: (Q) => ({ kule: [{ x: Q[0] + 2600, y: Q[1] - 1500, z: Q[2] + 450, r: 900, gestosc: 0.9 }] }) }), wczesniej = ujecie({ ...bok, osrodek: (Q) => ({ kule: [{ x: Q[0] + 500, y: Q[1], z: Q[2], r: 400, gestosc: 0.9 }] }) });
  assert.ok(przed.blad < 0.002 && przed.naj < 0.8 * wolny.naj, `za dymem ${przed.naj} wobec ${wolny.naj}, błąd ${przed.blad}`); assert.ok(wczesniej.blad < 0.004 && wczesniej.naj > 0, `błąd ${wczesniej.blad}`);
});

test('losowe lampy i promienie: ani jednego NaN, nieskończoności i liczby ujemnej', () => {
  S.U.fala.value.w = 1;
  let z = 11; const los = () => (z = (z * 16807) % 2147483647) / 2147483647, os = () => [los() - 0.5, los() - 0.5, los() - 0.5];
  for (let s = 0; s < 220; s++) {
    const L = s % 3 ? ZERO : WYSOKO, r = new RekordySwiatel(1), a = s % 7 === 0 ? [0, 0, -1] : s % 7 === 1 ? [1, 0, 0] : os(), R = 20 + 9000 * los() ** 2, szklo = 0.3 + 4 * los();
    H.lampa(r, { x: L[0], y: L[1], z: L[2], os: a, pol: 1 + 40 * los(), szklo, R, J: 0.4, ...(s % 5 === 0 ? { sciana: [0, 0, 1, -L[2] + 30 * los()] } : {}) });
    const odl = 10 ** (4.5 * los() - 1), oko = os().map((x, i) => L[i] + x * odl), wej = utworzWejscie(); wej.osrodek = { tlo: los() * 0.3, powietrze: s % 4 ? null : { x: L[0], y: L[1], z: L[2] - 30000, R: 30000, h: 500, gestosc: 1 }, kule: [{ x: L[0], y: L[1], z: L[2], r: 1 + 500 * los(), gestosc: 1 }], n: 1 };
    K = H.kamera(oko, s % 2 ? L.map((x, i) => x + a[i] * R * los()) : oko.map((x, i) => x + (i === 0 ? 1 : 0) + 1e-3 * los()), { W, H: Hh, near: 0.1 }); if (!K.matrixWorld.elements.every(Number.isFinite)) continue;
    glebia = s % 2 ? (x, y) => ((x * 7 + y * 13) % 5 === 0 ? 1e4 : (x + y) % 3 ? 0 : 0.3) : null; M.zacznij(); const maska = new Int16Array(1).fill(-1); if (s % 2) { maska[0] = M.zapisz(r.dane, 0, { ox: L[0], oy: L[1], moc: 1 }, KAFLE, 5); mapa = (x, y) => ((x ^ y) & 7 ? 0 : 0.5); } else mapa = null;
    if (!S.przygotuj(r, { maska, gracz: null, obrazy: null, wej, moc: 1 }, K, W, Hh)) continue;
    assert.ok(S.dane.array.subarray(0, 36).every(Number.isFinite), `dane snopu ${s}`);
    for (let q = 0; q < 24; q++) { const x = Math.floor(los() * W / 2), y = Math.floor(los() * Hh / 2), w = piks(x, y, { vSnopNr: 0 }); assert.ok(w.every((u, k) => Number.isFinite(u) && u >= 0 && (k > 2 || u <= 1000)), `snop ${s}, piksel ${x}, ${y}: ${w}`); }
  }
});
