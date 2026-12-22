// Radar 3D, wariant B (`src/ui/radar3d/b/`): kontrakt wspólny z wariantem A, potem czyste części — miejsce tarczy w kopule,
// skale odległości i wysokości, rzut całego zestawu, odstający od strumienia, podkład, wskazywanie, znaki na skraju, płynny
// ruch kontaktów, podpisy.
import test from 'node:test';
import assert from 'node:assert/strict';
import { utworzRadarB } from '../src/ui/radar3d/b/radarB.js';
import { POCHYLENIE, WYKLADNIK, kierunekNaTarczy, okragTarczy, pochylenieHologramu, rzutuj, rzutujSymbole, ulamekOdleglosci, ustawRzut, utworzRzut, utworzSymbole, wysokoscU } from '../src/ui/radar3d/b/rzut.js';
import { V_RUCHU, utworzStrumien } from '../src/ui/radar3d/b/strumien.js';
import { CALE_KOLO, LUK, POZA, WSZYSTKO, lukKola, utworzLuk } from '../src/ui/radar3d/b/podklad.js';
import { utworzPodpis, utworzUkladPodpisow } from '../src/ui/radar3d/b/podpisy.js';
import { ODSTEP, OPIS_KM, POL_ZNAKU, miejscaOpisow, utworzMiejscaOpisow } from '../src/ui/radar3d/b/tarcza.js';
import { ustawKadr, utworzWejscie, zRadaru } from '../src/ui/radar3d/kontrakt.js';
import { RADAR_RANGES, RADAR_TUNE } from '../src/ui/radar/radarConfig.js';
import { PlotnoTestowe, sprawdzKontrakt, widokSceny } from './helpers/radar3dKontrakt.mjs';

// pierwszy — w nim test alokacji, który chce widzieć jedno płótno
sprawdzKontrakt('B', utworzRadarB);

const DEG = Math.PI / 180;
const SKALE = [0.833, 4 / 3, 2.5];
const kadrKopuly = (skala) => ustawKadr({ kolo: {} }, Math.round(236 * skala), Math.round(130 * skala), 1);
/** Liczby pseudolosowe 0–1 (stałe ziarno — test zawsze taki sam). */
function losowe(ziarno) {
  let a = ziarno >>> 0;
  return () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; };
}

// ---------------------------------------------------------------- rzut i skale

test('B: cała tarcza mieści się w kopule pod napisami przy każdym pochyleniu kamery i każdej skali', () => {
  const rz = utworzRzut(), e = {};
  for (const skala of SKALE) {
    const K = kadrKopuly(skala);
    for (let k = 0; k <= 90; k += 3) {
      ustawRzut(rz, K, pochylenieHologramu(k * DEG));
      okragTarczy(rz, 1, e);
      for (let t = 0; t < 360; t += 5) {
        const x = rz.cx + e.a * Math.cos(t * DEG), y = e.y + e.b * Math.sin(t * DEG);
        assert.ok(y >= K.gora + 3 * K.u && y <= K.dol - 3 * K.u, `kamera ${k}°, skala ${skala}: brzeg w pionie ${(y / K.u).toFixed(1)} u`);
        if (y < K.kolo.y) assert.ok(Math.sqrt((x - K.kolo.x) ** 2 + (y - K.kolo.y) ** 2) <= K.kolo.r - 2 * K.u, `kamera ${k}°, skala ${skala}: brzeg w kole kopuły`);
        assert.ok(Math.abs(x - K.kolo.x) <= K.kolo.r - 2 * K.u);
      }
      assert.ok(e.a > 70 * K.u, `kamera ${k}°: tarcza szeroka na ${(2 * e.a / K.u).toFixed(0)} z 236 u`);
    }
  }
});

test('B: pochylenie hologramu idzie za kamerą gry i zostaje w czytelnym zakresie', () => {
  let przed = 0;
  for (let k = 0; k <= 90; k += 5) {
    const h = pochylenieHologramu(k * DEG) / DEG;
    assert.ok(h > przed, 'niższa kamera — bardziej z boku');
    assert.ok(h >= 50 && h <= 75, `${k}° → ${h.toFixed(1)}°`);
    przed = h;
  }
  assert.equal(pochylenieHologramu(-1), POCHYLENIE.min);
  assert.equal(pochylenieHologramu(4), pochylenieHologramu(90 * DEG));
});

test('B: okrąg zasięgu to elipsa z `okragTarczy`', () => {
  const rz = ustawRzut(utworzRzut(), kadrKopuly(4 / 3), 62 * DEG), e = {}, q = {};
  for (const ro of [0.2, 0.6, 1]) {
    okragTarczy(rz, ro, e);
    for (let t = 0; t < 360; t += 15) {
      rzutuj(rz, ro * Math.cos(t * DEG), ro * Math.sin(t * DEG), 0, q);
      assert.ok(Math.abs(((q.x - rz.cx) / e.a) ** 2 + ((q.y - e.y) / e.b) ** 2 - 1) < 1e-9);
    }
  }
});

test('B: skala odległości — bliskie kilometry dostają więcej miejsca, porządek i skraj zostają', () => {
  assert.equal(ulamekOdleglosci(0, 20000), 0);
  assert.equal(ulamekOdleglosci(20000, 20000), 1);
  let przed = 0, krok = Infinity;
  for (let d = 1000; d <= 20000; d += 1000) {
    const r = ulamekOdleglosci(d, 20000);
    assert.ok(r > przed && r - przed < krok, 'dalej — dalej, ale coraz gęściej');
    krok = r - przed;
    przed = r;
  }
  assert.ok(ulamekOdleglosci(1000, 20000) > 0.12, 'pierwszy kilometr z dwudziestu ma ponad 12% promienia, nie 5%');
});

test('B: opisy okręgów się nie stykają, a każdy zasięg ma co najmniej dwa', () => {
  const rz = utworzRzut(), M = utworzMiejscaOpisow();
  for (const skala of SKALE) for (const kamera of [0, 40, 84]) for (const zasieg of RADAR_RANGES) {
    const K = kadrKopuly(skala), opis = `skala ${skala}, kamera ${kamera}°, zasięg ${zasieg / 1000} km`;
    miejscaOpisow(ustawRzut(rz, K, pochylenieHologramu(kamera * DEG)), zasieg, K.czcionka, M);
    const L = OPIS_KM.map((o, i) => ({ o, x: M.x[i], pol: POL_ZNAKU * K.czcionka * o.length, a: M.alfa[i] })).filter((w) => w.a > 0);
    assert.ok(L.filter((w) => w.a > 0.6).length >= 2, `${opis}: ${L.map((w) => `${w.o} ${w.a.toFixed(2)}`).join(', ')}`);
    for (let i = 1; i < L.length; i++) assert.ok(L[i].x - L[i].pol - L[i - 1].x - L[i - 1].pol >= ODSTEP * K.czcionka, `${opis}: „${L[i - 1].o}” i „${L[i].o}”`);
  }
});

test('B: skala wysokości — ±60 m widać, ±1000 m czytelne, ±10 km się mieści', () => {
  let przed = 0;
  for (const dz of [60, 200, 600, 1000, 3000, 10000]) {
    const h = wysokoscU(dz);
    assert.equal(wysokoscU(-dz), -h);
    assert.ok(h - przed > 1.5, `Δz ${dz}: ${h.toFixed(1)} u — odróżnia się od poprzedniej wysokości`);
    przed = h;
  }
  assert.equal(wysokoscU(0) === 0, true);
  assert.ok(wysokoscU(60) >= 2.5 && wysokoscU(1000) < 16 && wysokoscU(10000) < 45);
});

test('B: rzut całego zestawu = rzut pojedynczego punktu w osiach radaru, grot celuje tam, dokąd kontakt jedzie', () => {
  const los = losowe(7), n = 60, S = utworzSymbole(n), T = utworzSymbole(n), R = {}, q = {}, k = {}, zasieg = 20000, dt = 0.05;
  for (const [skala, kat, theta] of [[4 / 3, 62 * DEG, 0.4], [0.833, 54 * DEG, -2.1], [2.5, 71 * DEG, 3]]) {
    const rz = ustawRzut(utworzRzut(), kadrKopuly(skala), kat), c = Math.cos(theta), s = Math.sin(theta);
    for (let i = 0; i < n; i++) {
      const d = 300 + 19000 * los(), a = 2 * Math.PI * los(), v = 60 + 600 * los(), b = 2 * Math.PI * los();
      S.dx[i] = d * Math.cos(a); S.dy[i] = d * Math.sin(a); S.dz[i] = 4000 * (los() - 0.5); S.vx[i] = v * Math.cos(b); S.vy[i] = v * Math.sin(b);
      T.dx[i] = S.dx[i] + S.vx[i] * dt; T.dy[i] = S.dy[i] + S.vy[i] * dt; T.dz[i] = S.dz[i];
    }
    rzutujSymbole(rz, S, 0, n, zasieg, c, s);
    rzutujSymbole(rz, T, 0, n, zasieg, c, s);
    for (let i = 0; i < n; i++) {
      zRadaru(S.dx[i], S.dy[i], S.dz[i], c, s, R);
      const d = Math.sqrt(R.X * R.X + R.Y * R.Y), f = ulamekOdleglosci(d, zasieg) / d;
      assert.ok(Math.abs(S.X[i] - R.X * f) < 1e-9 && Math.abs(S.Y[i] - R.Y * f) < 1e-9, 'skala radialna: kierunek na kontakt bez zmian');
      rzutuj(rz, S.X[i], S.Y[i], 0, q);
      assert.ok(Math.abs(q.x - S.fx[i]) < 1e-6 && Math.abs(q.y - S.fy[i]) < 1e-6, 'punkt na tarczy');
      rzutuj(rz, S.X[i], S.Y[i], wysokoscU(S.dz[i]), q);
      assert.ok(Math.abs(q.x - S.x[i]) < 1e-6 && Math.abs(q.y - S.y[i]) < 1e-6 && Math.abs(q.s - S.s[i]) < 1e-9, 'symbol na swojej wysokości');
      zRadaru(S.vx[i], S.vy[i], 0, c, s, R);
      kierunekNaTarczy(rz, S.X[i], S.Y[i], R.X, R.Y, k);
      assert.ok(Math.abs(k.x - S.kx[i]) < 1e-6 && Math.abs(k.y - S.ky[i]) < 1e-6, 'kierunek');
      const mx = T.fx[i] - S.fx[i], my = T.fy[i] - S.fy[i];
      assert.ok((mx * k.x + my * k.y) / Math.sqrt((mx * mx + my * my) * (k.x * k.x + k.y * k.y)) > 0.9995, 'grot = ruch po tarczy');
      assert.equal(Math.sign(S.fy[i] - S.y[i]), Math.sign(S.dz[i]), 'wyżej w świecie — wyżej nad tarczą');
    }
  }
});

test('B: KAMERA — pochylenie kamery zmienia hologram, H-UP i N-UP mają stałe', () => {
  for (const [orientacja, zmienia] of [['kamera', true], ['head', false], ['north', false]]) {
    const { widok, zegar, obraz } = widokSceny(utworzRadarB, 'wysokosci');
    widok.orientacja = orientacja;
    const ctx = new PlotnoTestowe(), y = [];
    for (const kat of [20, 80]) {
      for (let i = 0; i < 90; i++) { zegar.t += 16; widok.odswiez(); widok.klatka(ctx, zegar.t, 0, kat * DEG); }
      y.push(obraz.wskazania().map((w) => w.y));
    }
    assert.equal(y[0].some((v, i) => Math.abs(v - y[1][i]) > 2), zmienia, orientacja);
  }
});

// ---------------------------------------------------------------- strumień

/** Zestaw statków dla strumienia: [x, y, vx, vy] na statek. */
function strumien(L, zasieg = 20000) {
  const n = L.length, k = (j) => Float64Array.from(L, (q) => q[j]);
  return utworzStrumien().policz(n, k(0), k(1), k(2), k(3), new Uint8Array(n).fill(1), zasieg, new Float64Array(n));
}
/** Dwa pasy ruchu wzdłuż x, każdy w swoją stronę. */
const PASY = Array.from({ length: 40 }, (_, i) => [-15000 + 750 * i, i & 1 ? 900 : -900, i & 1 ? 200 : -190, i & 1 ? 6 : -4]);

test('B: w tłoku odstaje przemytnik i nikt inny', () => {
  for (const zasieg of [10000, 20000]) {
    const { we } = widokSceny(utworzRadarB, 'tlok');
    const L = we.slady.filter((t) => { const x = t.sx - we.okret.x, y = t.sy - we.okret.y; return x * x + y * y <= zasieg * zasieg; });
    const out = strumien(L.map((t) => [t.sx - we.okret.x, t.sy - we.okret.y, t.svx, t.svy]), zasieg);
    L.forEach((t, i) => { if (t.name === 'KOBOLD') assert.ok(out[i] > 0.9, `${zasieg}: przemytnik ${out[i].toFixed(2)}`); else assert.ok(out[i] < 0.15, `${zasieg}: ${t.name} ${out[i].toFixed(2)}`); });
    assert.ok(L.some((t) => t.name === 'KOBOLD') && L.length > 40);
  }
});

test('B: strumień — oba kierunki pasów to ten sam ruch, w poprzek i dużo szybciej odstaje', () => {
  assert.ok(strumien(PASY).every((v) => v < 0.05), 'pasy w przeciwne strony nie odstają');
  const wPoprzek = strumien([...PASY, [1200, 300, 15, 180]]);
  assert.ok(wPoprzek[40] > 0.9, `w poprzek: ${wPoprzek[40].toFixed(2)}`);
  assert.ok(wPoprzek.subarray(0, 40).every((v) => v < 0.1), 'jeden odstający nie zmienia oceny reszty');
  const szybki = strumien([...PASY, [1200, 900, 480, 0]]);
  assert.ok(szybki[40] > 0.9, `szybciej: ${szybki[40].toFixed(2)}`);
});

test('B: strumień — garstka statków i stojące nie dają ocen', () => {
  const kilka = [[0, 0, 100, 0], [500, 0, 0, 100], [900, 0, 70, 70], [0, 900, -100, 20], [0, -900, 30, 100]];
  assert.ok(strumien(kilka).every((v) => v === 0), 'pięć statków to jeszcze nie ruch');
  const stoi = strumien([...PASY, [1000, 100, 0, V_RUCHU - 1], [1300, -100, 0, 0]]);
  assert.equal(stoi[40], 0);
  assert.equal(stoi[41], 0);
});

// ---------------------------------------------------------------- podkład

test('B: brzeg koła podkładu — rodzaj, punkty w zasięgu, końce łuku na skraju', () => {
  const l = utworzLuk(), Z = 60000, r = (i) => Math.sqrt(l.p[2 * i] ** 2 + l.p[2 * i + 1] ** 2);
  assert.equal(lukKola(l, 200000, 0, 100000, Z).rodzaj, POZA);
  assert.equal(lukKola(l, 100000, 0, 200000, Z).rodzaj, WSZYSTKO);
  assert.equal(lukKola(l, 20000, 5000, 15000, Z).rodzaj, CALE_KOLO);
  assert.ok(Math.abs(l.p[0] - l.p[2 * l.n - 2]) < 1e-9 && Math.abs(l.p[1] - l.p[2 * l.n - 1]) < 1e-9, 'koło domknięte');
  assert.equal(lukKola(l, 90000, -30000, 70000, Z).rodzaj, LUK);
  assert.ok(Math.abs(r(0) - 1) < 1e-6 && Math.abs(r(l.n - 1) - 1) < 1e-6, 'łuk od skraju do skraju');
  for (let i = 0; i < l.n; i++) {
    assert.ok(r(i) <= 1 + 1e-9);
    // punkt z powrotem w świecie leży na brzegu koła
    const d = Z * Math.pow(r(i), 1 / WYKLADNIK), k = d / r(i);
    assert.ok(Math.abs(Math.sqrt((l.p[2 * i] * k - 90000) ** 2 + (l.p[2 * i + 1] * k + 30000) ** 2) - 70000) < 1, `punkt ${i} na brzegu`);
  }
});

// ---------------------------------------------------------------- wskazywanie i znaki na skraju

const slad = (o) => ({ sx: 0, sy: 0, sz: 0, svx: 100, svy: 0, angle: 0, kind: 'ship', aff: 'neutral', cls: 'TR', name: 'STATEK', capital: false, classified: true, continuous: true, no: 1,
  dist: 0, locked: false, selected: false, objective: false, pingT: -99, newT: -99, bornT: 0, key: {}, ...o });
/** Jeden rysunek B na ręcznie złożonym wejściu (okręt w (0, 0), zasięg 20 km). */
function rysunek(slady, o = {}) {
  const we = utworzWejscie(), obraz = utworzRadarB(), ctx = new PlotnoTestowe();
  Object.assign(we, { czas: 10, dt: 0.016, tune: RADAR_TUNE, fala: { active: false }, slady, ...o });
  ustawKadr(we.kadr, 315, 173, 1);
  obraz.rysuj(ctx, we);
  assert.deepEqual(ctx.zle, []);
  return { we, obraz, u: we.kadr.u, miejsce: (t) => obraz.wskazania().find((w) => w.slad === t) };
}

test('B: w ścisku cel misji wygrywa z wrogiem, wróg z neutralnym, statek z rakietą', () => {
  const a = { sx: 5000, sy: 0 }, b = { sx: 5000, sy: 500 };
  for (const [wazny, zwykly, znak] of [
    [slad({ ...a, objective: true }), slad({ ...b, aff: 'hostile' }), true],
    [slad({ ...a, aff: 'hostile' }), slad(b), false],
    [slad(a), slad({ ...b, kind: 'missile', aff: 'hostile' }), false]]) {
    const celeFabuly = znak ? [{ encja: wazny.key, slad: wazny, etykieta: 'CEL', x: wazny.sx, y: wazny.sy, z: 0 }] : [];
    const { obraz, u, miejsce } = rysunek([wazny, zwykly], { celeFabuly });
    const p = miejsce(wazny), q = miejsce(zwykly);
    assert.equal(obraz.wskaz((p.x + q.x) / 2, (p.y + q.y) / 2, 6.5 * u), wazny, 'w połowie drogi — ważniejszy');
    assert.equal(obraz.wskaz(q.x, q.y, 6.5 * u), zwykly, 'wprost na symbolu — ten symbol');
    assert.equal(obraz.wskaz(p.x + 60 * u, p.y, 6.5 * u), null);
  }
});

test('B: namierzony i cel misji poza zasięgiem stoją na brzegu tarczy w swoim kierunku', () => {
  for (const [dx, dy] of [[40000, 0], [-26000, 9000], [3000, 70000], [-5000, -33000]]) {
    const t = slad({ sx: dx, sy: dy, sz: 900, aff: 'hostile', locked: true });
    const { we, miejsce } = rysunek([t], { cel: t, podroz: { x: -dx, y: dy, label: 'MARS' } });
    const w = miejsce(t), rz = ustawRzut(utworzRzut(), we.kadr, pochylenieHologramu(we.pochylenieKamery)), q = {}, d = Math.sqrt(dx * dx + dy * dy);
    rzutuj(rz, dx / d, -dy / d, 0, q);
    assert.ok(Math.abs(w.x - q.x) + Math.abs(w.y - q.y) < 9 * we.kadr.u, `(${dx}, ${dy}): ${((w.x - q.x) / we.kadr.u).toFixed(1)}, ${((w.y - q.y) / we.kadr.u).toFixed(1)} u od brzegu`);
  }
});

test('B: kontakt przy skraju zasięgu rośnie od zera, a w środku ma pełną wielkość', () => {
  const r = (d) => { const t = slad({ sx: d }); return rysunek([t]).miejsce(t).r; };
  assert.ok(r(19990) < 0.4 * r(18000) && r(19990) > 0);
  assert.ok(r(19700) < r(18000));
});

// ---------------------------------------------------------------- płynny ruch kontaktów

/** Kolejne klatki jednego obrazu B na tych samych śladach: `rysuj(dt)` przesuwa czas i oddaje wskazania. */
function klatki(slady) {
  const we = utworzWejscie(), obraz = utworzRadarB(), ctx = new PlotnoTestowe();
  Object.assign(we, { czas: 10, tune: RADAR_TUNE, fala: { active: false }, slady });
  ustawKadr(we.kadr, 315, 173, 1);
  return { u: we.kadr.u, rysuj(dt) { we.czas += dt; we.dt = dt; obraz.rysuj(ctx, we); assert.deepEqual(ctx.zle, []); return obraz.wskazania(); } };
}

test('B: po zwrocie kontakt dojeżdża na nowe miejsce zamiast przeskoczyć, a w stałym locie nie zostaje w tyle', () => {
  const t = slad({ sx: 4000, sy: -3000, svx: 250 }), { u, rysuj } = klatki([t]), dt = 1 / 240;
  const lec = () => { t.sx += t.svx * dt; t.sy += t.svy * dt; const w = rysuj(dt)[0]; return [w.x, w.y]; };
  const odchylka = (p) => { const w = rysunek([{ ...t }]).obraz.wskazania()[0]; return Math.sqrt((w.x - p[0]) ** 2 + (w.y - p[1]) ** 2) / u; };
  let p = null;
  for (let i = 0; i < 240; i++) p = lec();
  assert.ok(odchylka(p) < 0.05, `stały lot: ${odchylka(p).toFixed(3)} u od prawdziwego miejsca`);
  // wiązka zastaje go po zwrocie: 780 m dalej i z innym kursem
  Object.assign(t, { sx: t.sx + 600, sy: t.sy + 500, svx: 0, svy: 250 });
  assert.ok(odchylka(p) > 3, 'różnica, którą widać na tarczy');
  let naj = 0;
  for (let i = 0; i < 150; i++) { const n = lec(); naj = Math.max(naj, Math.sqrt((n[0] - p[0]) ** 2 + (n[1] - p[1]) ** 2) / u); p = n; }
  assert.ok(naj < 0.6, `największy ruch w klatce: ${naj.toFixed(2)} u`);
  assert.ok(odchylka(p) < 0.1, `po 0,6 s: ${odchylka(p).toFixed(3)} u od nowego miejsca`);
  // ten sam ślad dla nowego bytu (pula rakiet) — od razu na swoim miejscu
  Object.assign(t, { sx: -7000, sy: 5000, bornT: 13 });
  assert.ok(odchylka(lec()) < 0.05);
});

test('B: świeże echo rośnie do mniejszego grotu, po drugim obejściu wiązki do pełnego', () => {
  const t = slad({ sx: 6000, no: 0, continuous: false, bornT: 10 }), { rysuj } = klatki([t]), r = (n) => { let w = null; for (let i = 0; i < n; i++) w = rysuj(1 / 240)[0]; return w.r; };
  const pelny = rysunek([slad({ sx: 6000 })]).obraz.wskazania()[0].r, start = r(1), swieze = r(240);
  t.no = 7;
  const ustalone = r(240);
  assert.ok(start < 0.4 * pelny, `pierwsza klatka: ${(start / pelny).toFixed(2)} pełnego`);
  assert.ok(Math.abs(swieze / pelny - 0.75) < 0.03 && Math.abs(ustalone / pelny - 1) < 0.02, `${(swieze / pelny).toFixed(2)}, potem ${(ustalone / pelny).toFixed(2)}`);
});

// ---------------------------------------------------------------- podpisy

test('B: podpisy mieszczą się w kopule, nie zasłaniają siebie, swojego symbolu ani napisów u góry', () => {
  for (const skala of SKALE) {
    const K = kadrKopuly(skala), u = K.u, S = utworzSymbole(4);
    for (let i = 0; i < 24; i++) {
      const a = i * 15 * DEG, x = K.kolo.x + 78 * u * Math.cos(a), y = 80 * u + 34 * u * Math.sin(a), r = 7 * u;
      const N = utworzUkladPodpisow(), p = utworzPodpis(), q = utworzPodpis();
      N.zacznij(K, S, 0.016);
      N.uloz(p, p, x, y, r, 'PRZEMYTNIK', '7,45 km', 'Δz −570', 'x', 'y');
      N.uloz(q, q, x + 12 * u, y + 6 * u, r, 'BELLATOR', '12,4 km', '', 'x', 'y');
      for (const [b, bx, by] of [[p, x, y], [q, x + 12 * u, y + 6 * u]]) {
        for (const [ex, ey] of [[b.x, b.y], [b.x + b.w, b.y], [b.x, b.y + b.h], [b.x + b.w, b.y + b.h]]) {
          assert.ok(ey <= K.dol && ey >= 0 && Math.abs(ex - K.kolo.x) <= K.kolo.r, `skala ${skala}, kąt ${i * 15}°: w płótnie`);
          if (ey < K.kolo.y) assert.ok(Math.sqrt((ex - K.kolo.x) ** 2 + (ey - K.kolo.y) ** 2) <= K.kolo.r + 0.5, `skala ${skala}, kąt ${i * 15}°: róg w kole kopuły`);
        }
        assert.ok(b.y >= K.gora - 0.5 || b.x > K.kolo.x + 50 * u || b.x + b.w < K.kolo.x - 50 * u, 'napisy kokpitu wolne');
        assert.ok(!(bx > b.x && bx < b.x + b.w && by > b.y && by < b.y + b.h), `skala ${skala}, kąt ${i * 15}°: środek symbolu odsłonięty`);
      }
      const nx = Math.min(p.x + p.w, q.x + q.w) - Math.max(p.x, q.x), ny = Math.min(p.y + p.h, q.y + q.h) - Math.max(p.y, q.y);
      assert.ok(nx <= 0.5 || ny <= 0.5, `skala ${skala}, kąt ${i * 15}°: podpisy rozłączne (${nx.toFixed(1)} × ${ny.toFixed(1)} px)`);
      assert.ok(N.zaslania(p.x + 2, p.y + 2, 0, 0) && !N.zaslania(-50, -50, 5, 5));
    }
  }
});

test('B: podpis trzyma stronę przy drobnym ruchu, a na nowe miejsce jedzie, nie skacze', () => {
  const K = kadrKopuly(4 / 3), u = K.u, S = utworzSymbole(4), N = utworzUkladPodpisow(), p = utworzPodpis();
  let zmian = 0, strona = -1, przed = null;
  for (let i = 0; i < 960; i++) {
    const a = i * 0.375 * DEG, x = K.kolo.x + 82 * u * Math.cos(a), y = 78 * u + 36 * u * Math.sin(a) + 0.4 * u * (i & 1);
    N.zacznij(K, S, 1 / 240);
    N.uloz(p, S, x, y, 6 * u, 'BELLATOR', '7,05 km', '', 'x', 'y');
    if (strona >= 0 && p.strona !== strona) zmian++;
    strona = p.strona;
    const m = [p.x + p.ox, p.y + p.oy];
    if (przed) assert.ok(Math.abs(m[0] - przed[0]) + Math.abs(m[1] - przed[1]) < 9 * u, `klatka ${i}: ruch napisu ${((Math.abs(m[0] - przed[0]) + Math.abs(m[1] - przed[1])) / u).toFixed(1)} u`);
    przed = m;
  }
  assert.ok(zmian <= 6, `zmian strony na pełny obrót: ${zmian}`);
});
