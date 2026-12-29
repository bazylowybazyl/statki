// KAMERA WEDŁUG CZYNNOŚCI (`src/gra/kadr/czynnosci.js`): za rufą w locie, skośna w walce, a Alt daje drugą z nich. Bez karty i bez okna: prawdziwe `krokKamery`
// i kamera czynności na torze okrętu policzonym w teście.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { glebiaKursora, krokKamery, kolko, obroc, promienEkranu, rzutNaEkran, ustawZblizenie, utworzKamere, zoomStartu } from '../src/gra/kamera.js';
import { GRA, KAMERY, KameraCzynnosci, LOT, SKOS, WOLNA } from '../src/gra/kadr/czynnosci.js';
import { dodajPunktKadru, utworzWejscieKadru } from '../src/gra/kadrBitwy.js';
import { modulKadru } from '../src/gra/kadr/modul.js';
import { ustawKamerePlanety } from '../src/gra/planeta21/modul.js';
import { utworzUklad } from '../src/gra/uklad.js';

const DEG = Math.PI / 180;

/** Lot okrętu `g` { x, y, z, kurs, kat, v } i wrogowie `W` [{ x, y, z, r }]: `krok(n)` liczy n klatek i zapisuje ślad kamery. */
function lot({ hz = 60, W = 1600, H = 900, wrogowie = [], planeta = null } = {}) {
  const k = utworzKamere(W, H), u = utworzUklad(1e6, -2e6), cz = k.czyn = new KameraCzynnosci(), we = utworzWejscieKadru(16, 16), rama = { pos: [0, 0, 0], R: new Float64Array(9) };
  ustawZblizenie(k, 1704, 190); k.zoom = k.zoomCel = zoomStartu(k); cz.we.wymiary.set([1704, 600, 376]); cz.we.zasieg = 9000; cz.we.planeta = planeta ? 1 : 0;
  const S = { k, cz, u, rama, wrogowie, slad: [], hiper: null, g: { x: 0, y: 0, z: 0, kurs: Math.PI / 2, kat: 0, v: 0 }, m: new Float64Array(9), o: [0, 0, 0],
    krok(n = 1) {
      for (let i = 0; i < n; i++) {
        const g = S.g, dt = 1 / hz, cp = Math.cos(g.kat), sp = Math.sin(g.kat), c = Math.cos(g.kurs), s = Math.sin(g.kurs), R = rama.R, p = rama.pos, Q = cz.we;
        g.x += c * cp * g.v * dt; g.y += s * cp * g.v * dt; g.z += sp * g.v * dt; S.ruch?.(dt);
        p[0] = g.x; p[1] = g.y; p[2] = g.z; R[0] = c * cp; R[3] = s * cp; R[6] = sp; R[1] = -s; R[4] = c; R[7] = 0; R[2] = -c * sp; R[5] = -s * sp; R[8] = cp;
        if (S.osie) for (let q = 0; q < 9; q++) R[q] = S.osie[q];
        we.n = 0; dodajPunktKadru(we, 0, 0, 0, 1000); Q.odl = Infinity;
        for (const w of S.wrogowie) { const x = w.x - g.x, y = w.y - g.y, z = w.z - g.z; dodajPunktKadru(we, x, y, z, w.r ?? 359); Q.odl = Math.min(Q.odl, Math.hypot(x, y, z)); }
        Q.cele = we.n > 1 ? we : null; Q.v = g.v; Q.strzal += dt; Q.trafienie += dt;
        cz.decyzja(dt); const cam = krokKamery(k, { dt, u, poza: p, R, v: [c * g.v, s * g.v] });
        if (planeta) ustawKamerePlanety(cam, planeta, null, S.m, S.o, p, u, false, 1);
        cz.klatka(k, cam, rama, u, null, dt, S.hiper);
        S.slad.push([...cam.przod, cam.odleglosc, cam.fov, cam.position.x - u.X - p[0], cam.position.y - u.Y - p[1], cam.position.z - p[2]]);
      }
      return S;
    },
    px(o) { return rzutNaEkran(k.cam, u.X + o.x, u.Y + o.y, o.z); } };
  return S;
}
/** Największa zmiana prędkości między sąsiednimi klatkami: obrotu [°/s] i drogi oka [°/s widziane z odległości okrętu]. Skok obrazu widać jako pik. */
function szarpniecie(L, hz = 60) {
  let obrot = 0, oko = 0, a0 = null, b0 = null;
  for (let i = 1; i < L.length; i++) {
    const a = [0, 1, 2].map((q) => (L[i][q] - L[i - 1][q]) * hz / DEG), b = [5, 6, 7].map((q) => (L[i][q] - L[i - 1][q]) / L[i][3] * hz / DEG);
    if (a0) { obrot = Math.max(obrot, Math.hypot(a[0] - a0[0], a[1] - a0[1], a[2] - a0[2])); oko = Math.max(oko, Math.hypot(b[0] - b0[0], b[1] - b0[1], b[2] - b0[2])); }
    a0 = a; b0 = b;
  }
  return { obrot, oko };
}

test('lot: kamera stoi za rufą, horyzont poziomo, okręt nad pasem walki, a po skręcie znowu za rufą', () => {
  const S = lot(); S.g.v = 300; S.krok(60);
  const c = S.k.cam; assert.equal(S.cz.zrodlo, LOT); assert.ok(c.przod[1] > 0.95 && c.position.y - S.u.Y < S.g.y - 2500 && c.position.z > 500, 'oko za rufą i nad okrętem');
  const p = S.px(S.g); assert.ok(Math.abs(p.x - 800) < 1 && p.y > 530 && p.y < 620); assert.ok(Math.abs(c.prawo[2]) < 1e-12, 'horyzont się nie przechyla');
  S.ruch = (dt) => { S.g.kurs -= 0.35 * dt; }; S.slad.length = 0; S.krok(240); const q = szarpniecie(S.slad); assert.ok(q.obrot < 3 && q.oko < 3, `skręt: ${q.obrot.toFixed(2)}, ${q.oko.toFixed(2)}`);
  S.ruch = null; S.krok(120); assert.ok(Math.cos(S.g.kurs) * c.przod[0] + Math.sin(S.g.kurs) * c.przod[1] > 0.96);
});

test('walka: samo pojawienie się wroga nie zmienia kamery, strzał, trafienie albo namiar daje widok skośny, a po walce wraca za rufę', () => {
  for (const znak of ['strzal', 'trafienie', 'namiar']) {
    const S = lot({ wrogowie: [{ x: 0, y: 6300, z: 0 }] }); S.g.v = 100; S.krok(240); assert.equal(S.cz.zrodlo, LOT, 'wróg w zasięgu, ale nikt nie strzela');
    if (znak === 'namiar') S.cz.we.namiar = true; else S.cz.we[znak] = 0;
    S.slad.length = 0; S.krok(180); assert.equal(S.cz.zrodlo, SKOS, znak); assert.equal(S.cz.t, 1); assert.equal(S.k.az, 0, 'północ u góry'); assert.equal(S.k.kat, 40, 'skośnie, 40° od pionu'); assert.equal(S.cz.napis(S.k), '', 'to zwykła kamera walki, bez napisu');
    let q = szarpniecie(S.slad); assert.ok(q.obrot < 6 && q.oko < 6, `wejście: ${q.obrot.toFixed(2)}, ${q.oko.toFixed(2)}`);
    S.cz.we.namiar = false; S.wrogowie = []; S.slad.length = 0; S.krok(60 * 3); assert.equal(S.cz.zrodlo, SKOS, 'kadr zostaje na wraku'); S.krok(60 * 4); assert.equal(S.cz.zrodlo, LOT);
    q = szarpniecie(S.slad); assert.ok(q.obrot < 6 && q.oko < 6, `powrót: ${q.obrot.toFixed(2)}, ${q.oko.toFixed(2)}`);
  }
});

test('walka zaczyna się dopiero w zasięgu, trwa z zapasem i kończy się, gdy okręty się rozejdą', () => {
  const S = lot({ wrogowie: [{ x: 0, y: 30000, z: 0 }] }), w = S.wrogowie[0]; S.cz.we.namiar = true; S.krok(120); assert.equal(S.cz.zrodlo, LOT, 'namiar z 30 km jeszcze nie zmienia kamery');
  w.y = 14000; S.krok(180); assert.equal(S.cz.zrodlo, SKOS); w.y = 19000; S.krok(60 * 6); assert.equal(S.cz.zrodlo, SKOS, 'zapas: kadr nie miga na granicy'); w.y = 27000; S.krok(60 * 7); assert.equal(S.cz.zrodlo, LOT);
});

test('Alt daje drugi widok: w locie skośny i z powrotem, w walce za rufę i z powrotem, a po walce wszystko wraca', () => {
  const S = lot({ wrogowie: [{ x: 0, y: 6300, z: 0 }] }), w = S.wrogowie; S.g.v = 100; S.krok(60); S.slad.length = 0; S.cz.alt(S.k); S.krok(180);
  assert.equal(S.cz.zrodlo, SKOS); assert.ok(S.cz.dowodzenie); assert.equal(S.k.az, 0); assert.equal(S.k.kat, 40); assert.equal(S.cz.napis(S.k), 'dowodzenie'); S.cz.alt(S.k); S.krok(180); assert.equal(S.cz.zrodlo, LOT);
  S.cz.we.strzal = 0; S.krok(180); assert.equal(S.cz.zrodlo, SKOS, 'walka sama patrzy skośnie'); S.cz.alt(S.k); S.krok(180); assert.equal(S.cz.zrodlo, LOT, 'Alt w walce: za rufę'); S.cz.alt(S.k); S.krok(180); assert.equal(S.cz.zrodlo, SKOS);
  const q = szarpniecie(S.slad); assert.ok(q.obrot < 7 && q.oko < 7, `${q.obrot.toFixed(2)}, ${q.oko.toFixed(2)}`);
  S.cz.alt(S.k); S.wrogowie = []; S.krok(60 * 7); assert.equal(S.cz.zrodlo, LOT); S.wrogowie = w; S.cz.we.strzal = 0; S.krok(180); assert.equal(S.cz.zrodlo, SKOS, 'wybór zza rufy dotyczył tamtej walki');
  // widok wybrany Altem w locie zostaje także po walce
  S.wrogowie = []; S.krok(60 * 7); S.cz.alt(S.k); S.krok(60); S.wrogowie = w; S.cz.we.strzal = 0; S.krok(120); S.wrogowie = []; S.krok(60 * 7); assert.equal(S.cz.zrodlo, SKOS); S.cz.alt(S.k); S.krok(180); assert.equal(S.cz.zrodlo, LOT);
  // przełączone w połowie przejścia: obraz rusza z miejsca, w którym jest
  S.slad.length = 0; for (let i = 0; i < 6; i++) { S.cz.alt(S.k); S.krok(25); } let skok = 0; for (let i = 1; i < S.slad.length; i++) skok = Math.max(skok, Math.hypot(...[0, 1, 2].map((q2) => S.slad[i][q2] - S.slad[i - 1][q2]))); assert.ok(skok < 0.06, `skok ${skok}`);
  S.cz.we.dowodzenie = true; if (S.cz.dowodzi) S.cz.alt(S.k); S.krok(200); assert.equal(S.cz.zrodlo, SKOS, 'otwarte wezwania też patrzą skośnie');
});

test('prawy przycisk: w locie i w walce rozgląda się do puszczenia, w widoku spod Altu obrót zostaje do następnego Alt', () => {
  for (const walka of [false, true]) {
    const S = lot({ wrogowie: [{ x: 0, y: 6300, z: 0 }] }); S.krok(30); if (walka) S.cz.we.namiar = true; S.krok(200); const kier = S.k.cam.przod.slice(), D = S.k.cam.odleglosc, fov = S.k.cam.fov;
    S.cz.zacznijObrot(S.k); S.krok(); assert.equal(S.cz.zrodlo, WOLNA); assert.ok(S.k.cam.przod.every((v, i) => Math.abs(v - kier[i]) < 2e-3) && Math.abs(S.k.cam.odleglosc - D) < 1 && Math.abs(S.k.cam.fov - fov) < 1e-6, 'rusza dokładnie z obrazu na ekranie');
    assert.equal(S.cz.napis(S.k), '', 'przytrzymanie nie zapala napisu'); for (let i = 0; i < 30; i++) { obroc(S.k, 8, 2); S.krok(); } assert.ok(S.k.cam.przod.reduce((s, v, i) => s + v * kier[i], 0) < 0.9, 'obrócona');
    S.cz.koniecObrotu(S.k); S.slad.length = 0; S.krok(150); assert.equal(S.cz.zrodlo, walka ? SKOS : LOT); assert.ok(S.k.cam.przod.every((v, i) => Math.abs(v - kier[i]) < 0.02)); const q = szarpniecie(S.slad); assert.ok(q.obrot < 14, `powrót ${q.obrot.toFixed(1)}`);
  }
  const S = lot(); S.cz.alt(S.k); S.krok(150); S.cz.zacznijObrot(S.k); obroc(S.k, 200, 0); S.cz.koniecObrotu(S.k); S.krok(60); assert.equal(S.k.tryb, 'wolna'); assert.equal(S.cz.napis(S.k), 'dowodzenie'); S.cz.alt(S.k); S.krok(150); assert.equal(S.cz.zrodlo, LOT); assert.equal(S.k.tryb, 'zablokowana');
});

test('kółko zmienia tylko tę kamerę, na którą się patrzy', () => {
  const S = lot({ wrogowie: [{ x: 0, y: 6300, z: 0 }] }); S.krok(60); const lotu = S.k.cam.odleglosc, zoom = S.k.zoomCel; kolko(S.k, 400); S.krok(90); assert.ok(S.k.cam.odleglosc > 1.4 * lotu); assert.equal(S.k.zoomCel, zoom);
  S.cz.we.namiar = true; S.krok(200); const skos = S.k.cam.odleglosc; kolko(S.k, -200); S.krok(90); assert.ok(S.k.cam.odleglosc < 0.85 * skos && S.k.zoomCel > zoom); S.cz.we.namiar = false; S.wrogowie = []; S.krok(60 * 8); assert.ok(S.k.cam.odleglosc > 1.4 * lotu, 'wybór z lotu wraca');
});

test('60 i 240 klatek na sekundę dają ten sam ruch, a 5 klatek na sekundę nie rozwala kadru', () => {
  const bieg = (hz) => { const S = lot({ hz, wrogowie: [{ x: 3000, y: 6300, z: 300 }] }); S.g.v = 200; S.krok(2 * hz); S.cz.we.strzal = 0; S.krok(hz); const a = S.slad.at(-1); S.krok(2 * hz); S.cz.alt(S.k); S.krok(hz); return [...a, ...S.slad.at(-1)]; };
  const A = bieg(60), B = bieg(240); for (let i = 0; i < A.length; i++) assert.ok(Math.abs(A[i] - B[i]) < 0.02 * Math.max(1, Math.abs(A[i])), `${i}: ${A[i]} i ${B[i]}`); assert.ok(bieg(5).every(Number.isFinite));
});

test('przy planecie kamera trzyma się lokalnego horyzontu, a oko nie wchodzi w grunt', () => {
  // okręt nad równikiem: pion lokalny +X, dziób ku biegunowi (+Z)
  const u = utworzUklad(1e6, -2e6), P = { id: 'earth', R: 6371000, x: u.X, y: -u.Y }, S = lot({ planeta: P }); let h = 200000, stok = 0; S.osie = [0, 0, 1, 0, -1, 0, 1, 0, 0];
  S.ruch = () => { S.g.x = P.R + h; }; S.cz.we.h = h; S.krok(120); const c = S.k.cam, s0 = S.slad; assert.ok(c.gora[0] > 0.8 && c.przod[2] > 0.8 && Math.abs(c.prawo[0]) < 1e-9);
  const r = P.R + h, dx = P.R * P.R / r, dz = Math.sqrt(P.R * P.R - dx * dx), brzeg = rzutNaEkran(c, u.X + dx, u.Y, dz); assert.ok(brzeg.y > 0.2 * 900 && brzeg.y < 0.36 * 900, `horyzont na ${brzeg.y.toFixed(0)} px`);
  // nisko i wolno: kamera wyżej nad okrętem; za rufą wyrasta stok wyższy niż okręt
  const nad = (x, y, z) => Math.hypot(x - u.X, y - u.Y, z) - P.R - (z < -1500 ? stok : 0); h = 1200; S.cz.we.h = S.cz.we.nad = h; S.cz.we.grunt = nad; S.krok(400); assert.ok(S.k.kat < 62, `zawis z góry: ${S.k.kat.toFixed(1)}°`);
  stok = 4000; S.krok(120); s0.length = 0; S.krok(120); assert.ok(nad(c.position.x, c.position.y, c.position.z) > 40, 'oko nad stokiem'); assert.ok(szarpniecie(s0).obrot < 0.5, 'tuż nad ziemią kadr nie drga'); stok = 0; S.krok(600); assert.ok(S.cz.podnies < 0.5, 'potem wraca');
});

test('odlot od planety: na granicy strefy lotu kamera nie szarpie, choć wysokość znika z odczytu', () => {
  const u = utworzUklad(1e6, -2e6), P = { id: 'earth', R: 6371000, x: u.X, y: -u.Y }, S = lot({ planeta: P }); let h = 309000; S.osie = [0, 0, 1, 0, -1, 0, 1, 0, 0]; S.ruch = (dt) => { h += 1000 * dt; S.g.x = P.R + h; S.cz.we.h = h < 310000 ? h : NaN; S.cz.we.planeta = Math.max(0, Math.min(1, (314000 - h) / 4000)); };
  S.krok(30); S.slad.length = 0; S.krok(240); const q = szarpniecie(S.slad); assert.ok(q.obrot < 3 && q.oko < 3, `${q.obrot.toFixed(2)}, ${q.oko.toFixed(2)}`);
});

test('celowanie: zza rufy punkt obok wroga leży na jego odległości, w widoku skośnym na poziomie okrętu', () => {
  const S = lot({ wrogowie: [{ x: 1500, y: 6300, z: 500 }] }), w = S.wrogowie[0], odl = Math.hypot(w.x, w.y, w.z);
  const punkt = (px, py) => { const r = promienEkranu(S.k, px, py), o = [r.o[0] - S.u.X, r.o[1] - S.u.Y, r.o[2]], t = glebiaKursora(S.k, o, r.d, S.rama.pos); return o.map((v, i) => v + r.d[i] * t); };
  const obok = (n) => { const p = S.px(w), q = punkt(p.x + 60, p.y - 25), d = Math.hypot(q[0] - w.x, q[1] - w.y, q[2] - w.z), kat = Math.acos((q[0] * w.x + q[1] * w.y + q[2] * w.z) / Math.hypot(...q) / odl) / DEG; assert.ok(d < 900 && kat < 8, `${n}: ${d.toFixed(0)} m od wroga, ${kat.toFixed(1)}° od linii strzału`); };
  const przy = (dx, dy) => { const p = S.px(w), r = promienEkranu(S.k, p.x + dx, p.y + dy); return S.cz.przyWrogu([r.o[0] - S.u.X, r.o[1] - S.u.Y, r.o[2]], r.d, S.rama.pos); };
  S.krok(60); obok('zza rufy'); assert.ok(przy(40, 20) && !przy(400, 0), 'nad planetą tylko tuż przy wrogu'); S.wrogowie = []; S.krok(60);
  assert.ok(Math.hypot(...punkt(800, 60)) > 9000, 'nad horyzontem punkt leży daleko, nie przy własnym okręcie'); S.cz.alt(S.k); S.krok(200); assert.ok(Math.abs(punkt(500, 300)[2]) < 1e-6, 'skośnie: poziom okrętu');
});

test('kop strzału i wstrząs trafienia działają zza rufy i skośnie, a kursor celuje, jakby kadr stał', () => {
  const S = lot({ wrogowie: [{ x: 0, y: 6300, z: 0 }] }); for (const zr of [LOT, SKOS]) {
    if (zr === SKOS) S.cz.we.namiar = true; S.krok(200); assert.equal(S.cz.zrodlo, zr); const c = S.k.cam, a = promienEkranu(S.k, 700, 300), krok = S.k.strzaly.krok; S.k.strzaly.krok = () => ({ x: 9, y: -4 }); S.krok();
    const px = [0, 1].map((q) => c.wstrzas.reduce((s, v, i) => s + v * (q ? c.gora : c.prawo)[i], 0) * c.pxNaJednostke); assert.ok(Math.abs(px[0] - 9) < 1e-6 && Math.abs(px[1] + 4) < 1e-6, `obraz odskoczył o ${px}`);
    const p = S.px(S.g), b = promienEkranu(S.k, 700, 300); S.k.strzaly.krok = krok; S.krok(); assert.ok(Math.abs(p.x - S.px(S.g).x + 9) < 0.3, 'okręt na ekranie'); for (let i = 0; i < 3; i++) assert.ok(Math.abs(a.d[i] - b.d[i]) < 1e-3 && Math.abs(a.o[i] - b.o[i]) < 2);
  }
});

test('klej gry: widok skośny obejmuje walczące okręty obu stron, a bierna makieta daleko go nie rozciąga; ogień automatu nie zaczyna walki', async () => {
  const { ZD_STRZAL, ID_BRONI } = await import('../src/okrety-szkielet/walka/walka.js'), { PD_BRONI } = await import('../src/okrety-szkielet/walka/obronaPunktowa.js'), { grupaBroni } = await import('../src/okrety-szkielet/walka/bronie.js');
  const u = utworzUklad(1e6, -2e6), kam = utworzKamere(1600, 900), rama = { pos: [0, 0, 0], R: new Float64Array([0, -1, 0, 1, 0, 0, 0, 0, 1]) }; ustawZblizenie(kam, 1704, 190); kam.zoom = kam.zoomCel = zoomStartu(kam);
  const okret = (id, klucz, strona, x, y, wl) => ({ id, strona, dzialajacy: true, aiStan: { wl, tryb: 0 }, d: { klucz, promien: 400, obrys: { x0: -350, x1: 350, y0: -200, y1: 200 }, glb: null }, model: { bodies: [{ pos: { x, y, z: 0 }, vel: { x: 0, y: 0, z: 0 } }], ramaM: { o: [x, y, 0] } } });
  const gracz = okret(1, 'atlas', 'gracz', 0, 0, false), wrog = okret(2, 'bellator', 'piraci', 0, 9000, true), swoj = okret(3, 'bellator', 'tn', -7000, 0, true), makieta = okret(4, 'bellator', 'piraci', 21000, 9000, false); Object.assign(gracz.d.obrys, { x0: -852, x1: 852, y0: -300, y1: 300 });
  const fiz = { gracz, okrety: [gracz, wrog, swoj, makieta], napedStan: null, czas: 0, atmosfera: null, walka: { zd: null, nastawy: null } }, ctx = { kam, u, uklad: { SUN: { x: 0, y: 0 } }, okno: { W: 1600, H: 900 }, fiz, celeWalki: null, okr3d: { obrazGracza: () => ({ rama }), obrazOkretu: () => null }, hak: { walka: { grupy: () => [{ zywe: 1, zasieg: 14000 }] } }, zglos() {} };
  await modulKadru.start(ctx); const cz = kam.czyn, t = { teraz: 0, dtK: 1 / 60, dtGry: 1 / 60 };
  const klatki = (n) => { for (let i = 0; i < n; i++) { fiz.czas += t.dtGry; t.teraz += 1000 / 60; modulKadru.poKrokuFizyki(ctx); modulKadru.przedKrokiem(ctx, t); const c = krokKamery(kam, { dt: t.dtK, u, poza: rama.pos, R: rama.R, v: [0, 0] }); cz.klatka(kam, c, rama, u, null, t.dtK, null); } }, px = (o) => rzutNaEkran(kam.cam, u.X + o.model.bodies[0].pos.x, u.Y + o.model.bodies[0].pos.y, 0);
  klatki(30); assert.equal(cz.zrodlo, LOT); cz.alt(kam); klatki(400); assert.equal(cz.zrodlo, SKOS); for (const o of [gracz, wrog, swoj]) { const p = px(o); assert.ok(p.x > 60 && p.x < 1540 && p.y > 40 && p.y < 860, `${o.id}: ${p.x.toFixed(0)}, ${p.y.toFixed(0)}`); }
  const D = kam.cam.odleglosc, g = px(gracz); fiz.okrety = [gracz, wrog, swoj]; klatki(300); assert.ok(Math.abs(kam.cam.odleglosc - D) < 1, 'makieta niczego nie zmienia'); assert.ok(g.x > 400 && g.x < 1400, 'gracz nie jest zepchnięty w róg'); cz.alt(kam); klatki(200); assert.equal(cz.zrodlo, LOT);
  // strzał automatu i strzał z ręki: ta sama broń, inny tryb grupy
  const b = ID_BRONI.findIndex((id, i) => !PD_BRONI[i] && grupaBroni(id) === 1), salwa = () => { const S = new Float64Array(ZD_STRZAL); S[9] = b; S[10] = 1; fiz.walka.zd = { strzaly: S, nStrzalow: 1, trafienia: new Float64Array(0), nTrafien: 0, tarcze: new Float64Array(0), nTarcz: 0 }; };
  gracz.walka = { auto: [false, true, false, false] }; salwa(); klatki(20); assert.equal(cz.walka, false, 'automat strzela sam'); gracz.walka.auto[1] = false; salwa(); klatki(20); assert.equal(cz.walka, true, 'strzał z ręki');
});

test('kamera czynności nie tworzy obiektów w klatce: te same bufory, wyłączona oddaje obraz kamerze gry', () => {
  const S = lot({ wrogowie: [{ x: 0, y: 6300, z: 0 }] }); S.cz.we.namiar = true; S.krok(120); const c = S.k.cam, B = [c.przod, c.prawo, c.gora, c.cel, c.quaternion, S.cz.poza, S.k.ofs]; S.krok(30); assert.ok(B.every((b, i) => b === [c.przod, c.prawo, c.gora, c.cel, c.quaternion, S.cz.poza, S.k.ofs][i]));
  S.cz.wl = false; S.krok(); assert.equal(S.k.az, 0); assert.equal(S.k.kat, 40); assert.equal(c.fov, 50); const p = krokKamery(S.k, { dt: 0, u: S.u, poza: S.rama.pos, v: [0, 0] }); assert.equal(p, c);
});

/** Prawdziwy klej kadru (`modulKadru`) z graczem o długości `dl` i jednym wrogiem w `w` { x, y, z } względem niego, już w walce. `g` — miejsce gracza, `planeta` — nad nią obowiązuje jej poziom. */
async function walka(dl, w, W = 1600, H = 900, g = { x: 0, y: 0, z: 0 }, planeta = null) {
  w = { x: g.x + w.x, y: g.y + w.y, z: g.z + w.z }; const u = utworzUklad(1e6, -2e6), m9 = new Float64Array(9), o3 = [0, 0, 0], kam = utworzKamere(W, H), rama = { pos: [g.x, g.y, g.z], R: new Float64Array([0, -1, 0, 1, 0, 0, 0, 0, 1]) }; ustawZblizenie(kam, dl, 0.1 * dl); kam.zoom = kam.zoomCel = zoomStartu(kam);
  const okret = (id, L, strona, p, wl) => ({ id, strona, dzialajacy: true, aiStan: { wl, tryb: 0 }, d: { klucz: id === 1 ? 'atlas' : 'bellator', promien: L / 2, obrys: { x0: -L / 2, x1: L / 2, y0: -L / 6, y1: L / 6 }, glb: null }, model: { bodies: [{ pos: { ...p }, vel: { x: 0, y: 0, z: 0 } }], ramaM: { o: [p.x, p.y, p.z] } } });
  const gracz = okret(1, dl, 'gracz', g, false), wrog = okret(2, 624, 'piraci', w, true), fiz = { gracz, okrety: [gracz, wrog], napedStan: null, czas: 0, atmosfera: null, walka: { zd: null, nastawy: null } };
  const ctx = { kam, u, uklad: { SUN: { x: 0, y: 0 } }, okno: { W, H }, fiz, celeWalki: { ids: [2], n: 1, namiar: 2 }, okr3d: { obrazGracza: () => ({ rama }), obrazOkretu: () => null }, hak: { walka: { grupy: () => [{ zywe: 1, zasieg: 14000 }] } }, zglos() {} }, t = { teraz: 0, dtK: 1 / 60, dtGry: 1 / 60 };
  await modulKadru.start(ctx);
  for (let i = 0; i < 400; i++) { fiz.czas += 1 / 60; t.teraz += 1000 / 60; modulKadru.poKrokuFizyki(ctx); modulKadru.przedKrokiem(ctx, t); const c = krokKamery(kam, { dt: 1 / 60, u, poza: rama.pos, R: rama.R, v: [0, 0] }); if (planeta) ustawKamerePlanety(c, planeta, null, m9, o3, rama.pos, u, false, 1); kam.czyn.klatka(kam, c, rama, u, null, 1 / 60, null); }
  return { kam, cz: kam.czyn, px: (p) => rzutNaEkran(kam.cam, u.X + p.x, u.Y + p.y, p.z) };
}

test('walka: gracz i wróg w kadrze z każdej strony, od fregaty po superkapitał, także na szerokim ekranie', async () => {
  for (const [W, H] of [[1600, 900], [5120, 1440]]) for (const dl of [172, 332, 716, 1704, 5328]) for (const w of [{ x: 6000, y: 0, z: 0 }, { x: -8000, y: 1500, z: 300 }, { x: 0, y: -6300, z: 0 }, { x: 2500, y: 9000, z: -800 }]) {
    const S = await walka(dl, w, W, H), a = S.px({ x: 0, y: 0, z: 0 }), b = S.px(w); assert.equal(S.cz.zrodlo, SKOS);
    for (const p of [a, b]) assert.ok(p.przed && p.x > 0.02 * W && p.x < 0.98 * W && p.y > 0.03 * H && p.y < 0.97 * H, `${dl} m, wróg ${w.x}, ${w.y} na ${W}×${H}: ${p.x.toFixed(0)}, ${p.y.toFixed(0)}`);
    assert.ok(dl * S.kam.cam.pxNaJednostke > 0.01 * H, `okręt ${dl} m ma ${(dl * S.kam.cam.pxNaJednostke).toFixed(0)} px`);
  }
  // nad równikiem pion to +X, a poziom leży w osiach Y i Z: kadr ma być taki sam jak w kosmosie przy tym samym ustawieniu okrętów
  const u = utworzUklad(1e6, -2e6), P = { id: 'earth', R: 6371000, x: u.X, y: -u.Y }, g = { x: P.R + 60000, y: 0, z: 0 };
  for (const [e, n, h] of [[7000, 1000, 0], [-3000, -7000, 1500], [500, 9000, -1000]]) {
    const A = await walka(1704, { x: e, y: n, z: h }), a = [A.px({ x: 0, y: 0, z: 0 }), A.px({ x: e, y: n, z: h })].map((p) => [p.x, p.y]), w = { x: h, y: n, z: -e }, B = await walka(1704, w, 1600, 900, g, P), b = [B.px(g), B.px({ x: g.x + w.x, y: w.y, z: w.z })].map((p) => [p.x, p.y]);
    for (let i = 0; i < 2; i++) assert.ok(Math.hypot(a[i][0] - b[i][0], a[i][1] - b[i][1]) < 25, `${e}, ${n}, ${h}: w kosmosie ${a[i].map(Math.round)}, nad planetą ${b[i].map(Math.round)}`);
  }
});

test('superkapitał ma oko dalej, a kamera portu go nie prowadzi, za krawędzią portu nie prowadzi nikogo', () => {
  const S = lot(); S.krok(60); const D = S.k.cam.odleglosc / 1704; S.cz.we.wymiary.set([5328, 2424, 1440]); S.krok(60); assert.ok(S.k.cam.odleglosc / 5328 > D + 0.3);
  const port = () => ({ start: null, tryb: 'auto', rezyser: null, sila: 1, tor: null, obsluga: null }), c = S.k.cam; S.k.ring = port(); assert.equal(S.cz._ring(S.k, c), false, 'ramię pod strop bramy jest krótsze od Olimpa');
  S.cz.we.wymiary.set([1704, 600, 376]); assert.equal(S.cz._ring(S.k, c), true); S.cz.we.zaMiastem = true; assert.equal(S.cz._ring(S.k, c), false); S.k.ring = null;
});

test('zejście z szyny: przejście rusza dokładnie z obrazu na ekranie, także przechylonego', () => {
  const S = lot(); S.g.v = 200; S.krok(120); const c = S.k.cam, E = S.cz.ekran, a = 0.4, p = c.prawo.slice(), g = c.gora.slice();
  for (let i = 0; i < 3; i++) { E.g[i] = g[i] * Math.cos(a) + p[i] * Math.sin(a); E.f[i] = c.przod[i]; } S.cz.zrodlo = GRA; S.cz.t = 0.5; const f = c.przod.slice(); S.krok();
  assert.equal(S.cz.zrodlo, LOT); assert.ok(S.cz.t < 0.1); for (let i = 0; i < 3; i++) { assert.ok(Math.abs(c.przod[i] - f[i]) < 0.01); assert.ok(Math.abs(c.gora[i] - (g[i] * Math.cos(a) + p[i] * Math.sin(a))) < 0.01, 'przechył z ekranu'); }
  S.krok(150); assert.ok(Math.abs(c.prawo[2]) < 1e-9, 'potem horyzont znowu poziomo');
});

test('okręt przestawiony gdzie indziej: nowa kamera staje od razu, bez przelotu', () => {
  const S = lot({ wrogowie: [{ x: 0, y: 6300, z: 0 }] }); S.krok(60); S.cz.alt(S.k); S.krok(5); assert.ok(S.cz.t < 1); S.g.x += 900000; S.wrogowie = []; S.krok(2); assert.equal(S.cz.t, 1); assert.equal(S.cz.zrodlo, SKOS);
});
