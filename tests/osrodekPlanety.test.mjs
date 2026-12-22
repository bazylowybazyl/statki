// Grunt i woda, które ustępują przed kadłubem (reguła `grunt-i-woda`): opór niejawny, pole gruntu, wbicie, zarycie, wodowanie, pakiet.
import test from 'node:test';
import assert from 'node:assert/strict';
import { daneModelu } from './helpers/aiScena.mjs';
import { ScenaSzkieletu } from '../src/okrety-szkielet/scena.js';
import { orientacjaStartu, resetLotu, strefaPlanety } from '../src/okrety-szkielet/lotPlanetarny.js';
import { przygotujPole } from '../src/game/planeta21/pole.js';
import { zbierzKrok } from '../src/okrety-szkielet/migawka.js';
import { Opor6 } from '../src/okrety-szkielet/osrodek/opor6.js';
import { N, OCZKO, PoleGruntu } from '../src/okrety-szkielet/osrodek/poleGruntu.js';
import { ZD_F } from '../src/okrety-szkielet/osrodek/osrodek.js';

const R = 5675000, SZER = 32, WYS = 16;
const plansza = h => przygotujPole({ width: SZER, height: WYS, data: new Uint8Array(SZER * WYS * 4), heightM: new Int16Array(SZER * WYS).fill(h),
  temp: new Uint8Array(SZER * WYS), moist: new Uint8Array(SZER * WYS) }, R, 21);
const LAD = plansza(210), MORZE = plansza(-900);
const modele = new Map();
const model = async k => { if (!modele.has(k)) modele.set(k, await daneModelu(k)); return modele.get(k); };

async function lot(okret, pole, h, spadek, poslizg, grunt = 'ustepuje') {
  const sc = new ScenaSzkieletu({ [okret]: await model(okret) }, { gracz: okret, kukly: [], szkielet: 'rzadki', masy: 'gra', zgniot: 'wgryzanie', trybKukiel: 'dzialajace', zderzenia: 'kruche', grunt });
  sc.zderzeniaOdlamkow = true; sc.ustawSprezystosc(true); sc.wnetrznosci.ustaw(true);
  const g = sc.gracz, p = sc.planeta21 = strefaPlanety({ x: 0, y: 0, R }, pole);
  g.ustawPoze(R + h, 0, 0, Math.PI / 2, 0, 0, 0, orientacjaStartu(p, R + h, 0, 0, Math.PI / 2));
  sc.krok();
  const b = g.model.bodies[0];
  b.vel.x = -spadek; b.vel.y = poslizg; p.stan.reczny = true;
  return { sc, g, p, a: p.stan, kroki(s, coKrok) { for (let i = 0; i < Math.round(s * 60); i++) { sc.krok(); coKrok?.(i); } } };
}
const zakres = G => { let min = 0, max = 0, lo = N, hi = 0; for (let c = 0; c < N * N; c++) { const h = G.dz[c]; if (h < min) min = h; if (h > max) max = h; if (h < -4) { lo = Math.min(lo, c % N); hi = Math.max(hi, c % N); } } return { min, max, dlugosc: (hi - lo) * OCZKO }; };

test('opór niejawny: nawet ogromny tłumik nie odwraca prędkości, a przyłożony z boku obraca ciało', () => {
  const D = { _invInertiaWorld(b, m, x, y, z, o) { o.x = x * 1e-4; o.y = y * 1e-4; o.z = z * 1e-4; return o; } };
  const op = new Opor6(), ciało = () => ({ vel: { x: 0, y: 0, z: -1000 }, angVel: { x: 0, y: 0, z: 0 }, invMass: 1 / 100 });
  for (const c of [1e2, 1e6, 1e12]) {
    const b = ciało();
    op.zeruj(); op.p.set([c, 0, 0, 1, 0, 0, 0]); op.tlumik(); op.rozwiaz(D, b, null, 1 / 60, 1);
    assert.ok(b.vel.z <= 0 && b.vel.z >= -1000, `c = ${c}: ${b.vel.z}`);
    assert.ok(Math.abs(b.vel.z + 1000 / (1 + c / 6000)) < 1e-6 * 1000);
  }
  const b = ciało();
  op.zeruj(); op.p.set([1e5, 0, 0, 1, 20, 0, 0]); op.tlumik(); op.rozwiaz(D, b, null, 1 / 60, 1);
  assert.ok(Math.abs(b.angVel.y) > 0.1, 'opór na dziobie obraca');
  const vDziob = b.vel.z - b.angVel.y * 20;
  assert.ok(vDziob <= 0 && vDziob > -1000, 'punkt podparcia nie odskakuje');
});

test('pole gruntu: wykop liczy objętość, usypanie ją oddaje, a osypywanie zachowuje i łagodzi ściany', () => {
  const G = new PoleGruntu({ R }, LAD);
  G.zakotwicz(R, 0, 0, 0, 1, 0, 0);
  const suma = () => G.dz.reduce((a, b) => a + b, 0) * OCZKO * OCZKO, H = G.probkaW(0, 0);
  const obj = G.wygniec(0, 0, 160, H - 120);
  assert.ok(obj > 1e6 && Math.abs(suma() + obj) < obj * 1e-4);
  G.usyp(320, 0, 80, obj * 0.4);
  assert.ok(Math.abs(suma() + obj * 0.6) < obj * 0.05, 'kopczyk ma zadaną objętość');
  const przed = suma(), stromo = () => { let m = 0; for (let i = 230; i < 282; i++) m = Math.max(m, Math.abs(G.wys(i, 256) - G.wys(i + 1, 256)) / OCZKO); return m; }, s0 = stromo();
  for (let i = 0; i < 240; i++) G.osyp();
  assert.ok(Math.abs(suma() - przed) < Math.abs(przed) * 1e-3, 'osypywanie nie tworzy materiału');
  assert.ok(stromo() < s0 * 0.8 && stromo() < 1.35, `ściana ${s0.toFixed(2)} → ${stromo().toFixed(2)}`);
});

test('nurkowanie: kadłub wbija się w ziemię, gniecie i łamie, a wrak zostaje na miejscu', async () => {
  const L = await lot('atlas', LAD, 1100, 900, 600);
  L.kroki(6);
  assert.ok(L.a.rozbity && L.g.zniszczony);
  const z = zakres(L.p.osrodek.grunt);
  assert.ok(z.min < -90 && z.min > -500, `głębokość ${z.min}`);
  assert.ok(z.max > 10 && z.max < 160, `wał ${z.max}`);
  assert.ok(L.p.osrodek.stepka.zlamania >= 1 && L.g.model.czesci().length > 2, 'stępka pęka');
  assert.ok(L.a.predkosc < 330, `wrak hamuje: ${L.a.predkosc}`);
  for (const b of L.g.model.bodies) if (!b.dead) assert.ok([b.pos.x, b.pos.y, b.pos.z, b.vel.x, b.angVel.x].every(Number.isFinite));
});

test('zarycie: okręt ryje bruzdę, przeżywa i startuje; w wariancie sztywnym jak dawniej ginie', async () => {
  const L = await lot('supercapital-mars', LAD, 400, 45, 190);
  let ryl = false;
  L.kroki(9, () => { ryl ||= L.a.wbity; });
  assert.ok(ryl && L.a.wbity && !L.a.rozbity && !L.g.zniszczony);
  const z = zakres(L.p.osrodek.grunt);
  assert.ok(z.min < -25 && z.dlugosc > 1000, `bruzda ${z.min} m × ${z.dlugosc} m`);
  assert.ok(L.a.predkosc < 60);
  L.sc.wejscie.gora = true;
  L.kroki(5);
  assert.ok(!L.a.wbity && !L.a.twardo && L.a.zapas > 150, 'R wyprowadza z bruzdy');
  assert.ok(zakres(L.p.osrodek.grunt).min < -25, 'bruzda zostaje po odlocie');

  const S = await lot('supercapital-mars', LAD, 400, 45, 190, 'sztywny');
  S.kroki(3);
  assert.ok(S.a.rozbity && !S.p.osrodek);
});

test('woda: wejście na pełnej prędkości łamie kadłub i otwiera lej, spokojniejsze kończy się unoszeniem na wodzie', async () => {
  const L = await lot('atlas', MORZE, 1000, 900, 600);
  let lej = 0;
  L.kroki(4, () => { if (L.p.osrodek?.jest) for (const v of [-160, 0, 160, 320]) lej = Math.min(lej, L.p.osrodek.woda.poziom(-2300 + v, 0)); });
  assert.ok(L.a.rozbity && L.g.zerwLicz > 600, `zerwane belki ${L.g.zerwLicz}`);
  assert.ok(L.p.osrodek.woda.czynne);
  assert.ok(L.a.predkosc < 420);

  const W = await lot('supercapital-tn', MORZE, 190, 35, 120);
  W.kroki(14);
  assert.ok(W.a.wbity && !W.g.zniszczony && Math.abs(W.a.vz) < 6 && W.a.predkosc < 12, `v ${W.a.predkosc}, vz ${W.a.vz}`);
  assert.ok(W.a.zanurzenie > 20 && W.a.h > -120, 'kadłub pływa');
});

test('pakiet: strona odtwarza pole z samych prostokątów, F9 je czyści', async () => {
  const L = await lot('pancernik-mars', LAD, 420, 45, 150);
  const dz = new Int16Array(N * N);
  let nr = 0, zdarzen = 0, najwiecej = 0;
  L.kroki(5, () => {
    const o = zbierzKrok(L.sc, 0).osrodek;
    if (!o) return;
    if (o.nr !== nr) { nr = o.nr; dz.fill(0); }
    assert.equal(o.zd.length, o.nZd * ZD_F);
    zdarzen += o.nZd; najwiecej = Math.max(najwiecej, o.nZd);
    for (let q = 0; q < o.nZd; q++) {
      const z = o.zd.subarray(q * ZD_F, (q + 1) * ZD_F);
      assert.ok(z.every(Number.isFinite));
      assert.ok(Math.abs(Math.hypot(z[0], z[1], z[2]) - R) < 3000 && Math.abs(Math.hypot(z[3], z[4], z[5]) - 1) < 0.01);
    }
    if (o.grunt) for (let j = 0; j < o.grunt.h; j++) dz.set(o.grunt.dz.subarray(j * o.grunt.w, (j + 1) * o.grunt.w), o.grunt.i0 + N * (o.grunt.j0 + j));
  });
  assert.ok(nr > 0 && zdarzen > 5 && najwiecej <= 12);
  const G = L.p.osrodek.grunt;
  let roznica = 0;
  for (let c = 0; c < N * N; c++) roznica = Math.max(roznica, Math.abs(dz[c] / 20 - G.dz[c]));
  assert.ok(roznica < 0.06, `różnica ${roznica}`);
  resetLotu(L.p);
  const pusty = zbierzKrok(L.sc, 0).osrodek;
  assert.ok(pusty && pusty.nr !== nr && !pusty.grunt && pusty.nZd === 0);
  assert.equal(zbierzKrok(L.sc, 0).osrodek, null);
});

test('zestrzelony nad planetą spada i dopiero wtedy ryje ziemię', async () => {
  const L = await lot('pancernik-mars', LAD, 900, 60, 120);
  L.sc.wnetrznosci.smierc(L.g, 'próba');
  L.kroki(12);
  assert.ok(L.a.rozbity && L.p.osrodek.jest && L.a.nad < 250, `nad gruntem ${L.a.nad}`);
  assert.ok(zakres(L.p.osrodek.grunt).min < -5);
});

test('okno pola jedzie za okrętem: ciąg w bruździe nie wyprowadza go poza grunt, rozpędzony ponad miarę się rozbija', async () => {
  const L = await lot('pancernik-mars', MORZE, 170, 45, 150);
  L.kroki(4);
  const O = L.p.osrodek, W = O.woda, nr = O.grunt.nr;
  assert.ok(W.czynne);
  const najw = () => { let m = 0; for (const e of W.eta) m = Math.max(m, Math.abs(e)); return m; }, przed = najw();
  O.grunt.przesun(64, 32); W.przesun(64, 32);
  assert.ok(W.czynne && Math.abs(najw() - przed) < 0.01 * przed, 'fale jadą razem z polem');
  O.grunt.pusty = false;
  const b = O.grunt.baza, u = 3500, P = [0, 1, 2].map(i => b[i] * u + b[6 + i] * R), l = Math.hypot(...P) / R;
  O.prowadz(P[0] / l, P[1] / l, P[2] / l, b[0] * 60, b[1] * 60, b[2] * 60, 400);
  assert.ok(O.jest && O.grunt.nr !== nr && O.wPolu(P[0] / l, P[1] / l, P[2] / l, 1500), 'okno przesunęło się, zanim okręt doszedł do brzegu');
  L.kroki(3);
  assert.ok(W.eta.every(Number.isFinite) && L.a.h > -160);

  const K = await lot('supercapital-mars', LAD, 400, 45, 190);
  K.kroki(5);
  K.sc.wejscie.naprzod = K.sc.wejscie.dopalacz = true;
  let ponad = 0;
  K.kroki(25, () => { if (K.a.wbity && K.a.predkosc > 300) ponad++; });
  assert.ok(ponad < 60 && K.a.nad > -400, `kroków ponad 300 m/s: ${ponad}, nad ${K.a.nad}`);
});

test('przesunięcie pola zachowuje wspólną część śladu i daje stronie nowy numer', () => {
  const G = new PoleGruntu({ R }, LAD);
  G.zakotwicz(R, 0, 0, 0, 1, 0, 0);
  G.wygniec(1000, -500, 200, G.probkaW(1000, -500) - 90);
  const miejsce = (u, v) => { const b = G.baza, x = [0, 1, 2].map(i => b[i] * u + b[3 + i] * v + b[6 + i] * R), l = Math.hypot(...x); return x.map(q => q / l * R); };
  const P = miejsce(1000, -500), nr = G.nr, bylo = G.zmiana(1000, -500);
  G.pakuj(); G.przesun(96, -64);
  const u = 1000 - 96 * OCZKO, v = -500 + 64 * OCZKO, Q = miejsce(u, v);
  assert.ok(Math.hypot(P[0] - Q[0], P[1] - Q[1], P[2] - Q[2]) < 0.5, 'to samo miejsce planety');
  assert.ok(Math.abs(G.zmiana(u, v) - bylo) < 0.05 && G.nr !== nr);
  assert.ok(G.pakuj().w < 60, 'pakiet niesie tylko zachowany ślad');
});

test('spoczynek nic nie kosztuje: wrak i zaryty okręt stają, a pakiety ustają', async () => {
  for (const [spadek, poslizg] of [[45, 170], [300, 150]]) {
    const L = await lot('pancernik-mars', LAD, 420, spadek, poslizg);
    L.kroki(45);
    const h = L.a.h;
    let pakiety = 0;
    L.kroki(8, () => { if (zbierzKrok(L.sc, 0).osrodek) pakiety++; });
    assert.ok(pakiety <= 2 && Math.abs(L.a.h - h) < 0.3 && !L.p.osrodek.grunt.czynne, `${spadek}/${poslizg}: pakietów ${pakiety}, h ${h} → ${L.a.h}`);
  }
});

test('F9: to samo zderzenie daje ten sam wynik, a wynik rozkazu nie zabiera pakietu pola', async () => {
  const wynik = [];
  const L = await lot('pancernik-mars', LAD, 420, 300, 200), g = L.sc;
  for (let n = 0; n < 2; n++) {
    if (n) {
      g.reset({ stezenia: true, siatka: 'pelna', masy: 'gra', szkielet: 'rzadki' });
      assert.equal(zbierzKrok(g, 0, false).osrodek, null);
      assert.ok(zbierzKrok(g, 0).osrodek, 'pusty pakiet czeka na krok');
      g.gracz.ustawPoze(R + 420, 0, 0, Math.PI / 2, 0, 0, 0, orientacjaStartu(L.p, R + 420, 0, 0, Math.PI / 2));
      g.krok();
      const b = g.gracz.model.bodies[0]; b.vel.x = -300; b.vel.y = 200; L.a.reczny = true;
    }
    L.kroki(3);
    wynik.push([g.gracz.zerwLicz, zakres(L.p.osrodek.grunt).min.toFixed(3), g.gracz.model.bodies[0].pos.y.toFixed(3)].join());
    if (!n) zbierzKrok(g, 0);
  }
  assert.equal(wynik[0], wynik[1]);
});
