import test from 'node:test';
import assert from 'node:assert/strict';
import './helpers/ladRingu.mjs';
import { zbudujDuzyUklad } from '../src/gra/duzyUklad.js';
import { celePodrozy, kuleFizyki } from '../src/gra/naped/kule.js';
import { krokKamery, utworzKamere } from '../src/gra/kamera.js';
import { ustawKamerePlanety } from '../src/gra/planeta21/modul.js';
import { DOL, GORA, LICO, PLECY } from '../src/game/ringSzeroki/wymiary.js';
import { utworzLad } from '../src/game/ringSzeroki/teren.js';
import { KORONA, filary, promienTrzonu } from '../src/game/ringSzeroki/podpory.js';
import { bazaLotuPrzyCiele, roznicaPionu, zawinPion } from '../src/game/ringSzeroki/horyzont.js';
import { ScenaSzkieletu } from '../src/okrety-szkielet/scena.js';
import { strefaPlanety, orientacjaStartu } from '../src/okrety-szkielet/lotPlanetarny.js';
import { krokHoryzontu, nowyHoryzont, HORYZONT } from '../src/okrety-szkielet/horyzont.js';
import { punktPowrotu, trasaPodrozy, trasaWolna } from '../src/okrety-szkielet/naped/trasa.js';
import { przecinaLadRingu } from '../src/okrety-szkielet/naped/trasaRingu.js';
import { utworzNapedSceny } from '../src/okrety-szkielet/naped/wpiecie.js';
import { NAPED, NapedGracza } from '../src/okrety-szkielet/naped/automat.js';
import { nowyRingAi, ogladajRing, ograniczPredkosc } from '../src/okrety-szkielet/ai/ring.js';
import { planDolotu } from '../src/okrety-szkielet/wezwania/dolot.js';
import { DT } from '../src/okrety-szkielet/stale.js';
import { daneModelu } from './helpers/aiScena.mjs';

const blisko = (x, y) => assert.ok(Math.abs(x - y) < 1e-6, `${x} ≠ ${y}`);
function swiat(seed = 20261213) {
  const uklad = zbudujDuzyUklad(seed), e = uklad.planets.find(p => p.ringTN);
  const u = { X: e.x, Y: -e.y }, kule = kuleFizyki(uklad, u), k = kule.find(q => q.id === 'earth');
  const cel = celePodrozy(uklad, u).find(c => c.id === 'start').punkt;
  return { uklad, u, kule, k, cel, r: e.ringTN.plan.orbita.r, port: e.ringTN.port };
}

test('TRAVEL TO i Home mają wspólny cel przed G0001, z dziobem w stronę bramy', () => {
  for (const seed of [0, 7, 20261213]) {
    const { r, k, u, kule, port, cel } = swiat(seed);
    assert.ok(k.ladRingu && k.plyta);
    blisko(cel.x, port.x - u.X); blisko(cel.y, -port.y - u.Y);
    blisko(Math.hypot(cel.x, cel.y), r + 18000);
    blisko(Math.cos(cel.kurs - Math.atan2(cel.y, cel.x)), -1);
    assert.equal(cel.z, 0);
    for (const bok of [LICO - 6000, PLECY + 6000]) {
      const powrot = punktPowrotu({ x: r + bok, y: 0, z: -75000 }, kule, cel);
      assert.deepEqual(powrot, { ...cel, port: true });
    }
  }
});

test('pion w locie i kamera zachowują kurs i ciągłość przy obu krawędziach w obie strony', () => {
  const { k, r } = swiat(), m = new Float64Array(9);
  const srodek = (LICO + PLECY)/2;
  for (const kierunek of [1, -1]) {
    const H = nowyHoryzont();
    let t0;
    function krok(bok, z) {
      const x = r + bok;
      krokHoryzontu(H, k, { x, y: 0, z }, false, false, DT);
      const t = H.t;
      bazaLotuPrzyCiele(k, x, 0, z, m, t);
      blisko(m[3], 0); blisko(m[4], 1); blisko(m[5], 0); // kierunek styczny nie obraca się
      if (t0 !== undefined) {
        const a = m[6], b = m[8];
        for (const alfa of [0, .5]) {
          const u = zawinPion(t0 + roznicaPionu(t0, t)*alfa);
          bazaLotuPrzyCiele(k, x, 0, z, m, u);
          assert.ok(a*m[6] + b*m[8] >= Math.cos(HORYZONT.tempo*DT) - 1e-9, `skok ${t0} → ${t}`);
        }
      }
      t0 = t;
    }
    const a = srodek - kierunek * 24000, b = srodek + kierunek * 24000;
    for (let z = 0; z >= DOL + 2000; z -= 10) krok(a, z);
    blisko(H.t, -kierunek);
    for (let i = 0; i <= 3600; i++) {
      const kat = i*Math.PI/3600;
      krok(srodek - kierunek*24000*Math.cos(kat), DOL + 2000 - 24000*Math.sin(kat));
      if (i === 1800) blisko(Math.abs(H.t), 2);
    }
    // Krążenie przy dolnej krawędzi, wielokrotnie przez szew ±π.
    for (let i = 0; i < 7200; i++) krok(srodek + kierunek*24000*Math.cos(i*Math.PI/1800), DOL - 24000);
    for (let z = DOL - 24000; z <= 0; z += 10) krok(b, z);
    blisko(H.t, 0);
  }
});

async function scena(S, p) {
  const { k, kule, uklad } = S;
  const sc = new ScenaSzkieletu({ atlas: await daneModelu('atlas') }, { gracz: 'atlas', kukly: [], szkielet: 'rzadki', masy: 'gra' });
  sc.planeta21 = strefaPlanety(k, { R: k.R, w: 2, h: 2, profil: { regolit: false } });
  sc.naped = utworzNapedSceny(sc);
  sc.naped.rozkaz('kule', kule, null, { skala: uklad.skalaOrbit });
  sc.gracz.ustawPoze(p.x, p.y, p.z, p.kurs, 0, 0, 0, orientacjaStartu(sc.planeta21, p.x, p.y, p.z, p.kurs));
  return sc;
}

test('wąska grań między przekrojami Atlasa zatrzymuje kadłub już w pierwszym kroku', async () => {
  const S = swiat(20261213), { k, r } = S, sc = await scena(S, { x: r - 30000, y: 0, z: -75000, kurs: 0 });
  const g = sc.gracz, grunt = sc.naped.gruntLadu, { rest, n } = g.d.probki, p = new Float64Array(3);
  // Prześwit mierzymy niezależnie, próbkami powierzchni okrętu do zderzeń.
  function przeswit() {
    g.model.liczRame();
    let min = Infinity;
    for (let i = 0; i < n; i++) {
      g.model.zRamyT(rest, 3*i, p);
      const s = r * (k.ladRingu.kat - Math.atan2(p[1], p[0]));
      min = Math.min(min, grunt.odstep(s, Math.hypot(p[0], p[1]) - r, p[2]));
    }
    return min;
  }
  // Szukamy w masywie miejsc, w których grań wchodzi w kadłub, choć jego środek jest jeszcze nad zboczem.
  let znalezione = 0;
  for (let i = 0; i < 400 && znalezione < 4; i++) {
    const s = 4650000 + i*417, z = DOL + 4000 + (i*1931) % 34000;
    let bok = LICO; while (grunt.odstep(s, bok, z) < 130) bok -= 25;
    const a = k.ladRingu.kat - s / r, x = (r + bok)*Math.cos(a), y = (r + bok)*Math.sin(a);
    g.ustawPoze(x, y, z, a - Math.PI/2, 0, 0, 0, orientacjaStartu(sc.planeta21, x, y, z, a - Math.PI/2));
    const przed = przeswit();
    if (przed > -70 || przed < -260) continue;
    znalezione++;
    for (let q = 0; q < 3 && grunt.kontakt(g); q++);
    assert.ok(przeswit() >= -6, `s ${s}, z ${z}: ${przed} → ${przeswit()}`);
  }
  assert.ok(znalezione >= 3);
});

test('port, ląd, plecy i dolna krawędź mają ten sam pion w sterach R, kadłubie i kamerze', async () => {
  const S = swiat(), { k, r } = S;
  for (const [bok, z, nx, nz] of [[18000, 0, 0, 1], [LICO-6000, -75000, -1, 0], [PLECY+6000, -75000, 1, 0],
    [(LICO + PLECY)/2, DOL - 16000, 0, -1]]) {
    const x = r + bok, sc = await scena(S, { x, y: 0, z, kurs: -Math.PI/2 });
    const b = sc.gracz.model.bodies[0], R = sc.gracz.model.D._refreshRot(b);
    blisko(R[2], nx); blisko(R[5], 0); blisko(R[8], nz);
    const poz = [x, 0, z], u = { X: 0, Y: 0 }, kam = utworzKamere(1600, 900);
    const c = krokKamery(kam, { dt: DT, u, poza: poz, kule: [] });
    ustawKamerePlanety(c, k, [], new Float64Array(9), [0, 0, 0], poz, u);
    blisko(-(nx*c.przod[0] + nz*c.przod[2]), Math.cos(40*Math.PI/180));
    sc.wejscie.gora = true;
    for (let i = 0; i < 60; i++) sc.krok();
    assert.ok(nx*b.vel.x + nz*b.vel.z > 60 && Math.abs(b.vel.y) < 1);
  }
  const H = nowyHoryzont();
  krokHoryzontu(H, k, { x: r, y: 0, z: 0 }, false, false, DT);
  krokHoryzontu(H, k, { x: r-15200, y: 0, z: -75000 }, false, true, DT, true);
  assert.equal(H.t, -1, 'zejście z platformy od razu z pionem nad lądem');
});

test('trasy z obu stron Ziemi omijają port i całą obręcz, również spod dolnej krawędzi', () => {
  const { k, kule, cel, r } = swiat();
  for (const z of [-500000, DOL - 8000, -75000, 0, 500000]) for (const d of [k.R + 138000, r - 35000, r + 3000000]) {
    for (let i = 0; i < 16; i++) {
      const start = { x: d * Math.cos(i*Math.PI/8), y: d * Math.sin(i*Math.PI/8), z };
      for (const [a, b] of [[start, cel], [cel, start]]) {
        const trasa = trasaPodrozy(a, b, kule);
        assert.ok(trasaWolna(a, trasa, kule), JSON.stringify({ a, b, trasa }));
        let od = a;
        for (const p of trasa) {
          assert.ok(!przecinaLadRingu(od, p, k), JSON.stringify({ od, p }));
          od = p;
        }
        blisko(od.x, b.x); blisko(od.y, b.y); blisko(od.z, b.z);
      }
    }
  }
});

for (const [nazwa, bok, z] of [['z orbity', -203000, -35000], ['znad lądu', LICO - 11000, -75000], ['z doliny', LICO - 6000, -75000], ['z pleców', PLECY + 6000, -75000],
  ['spod dolnej krawędzi', -1000, DOL - 15000]]) test(`Home ${nazwa} kończy podróż przed bramą G0001`, async () => {
  const S = swiat(), { cel, k, kule, r } = S, a = Math.atan2(cel.y, cel.x);
  const p = { x: (r+bok)*Math.cos(a), y: (r+bok)*Math.sin(a), z, kurs: a - Math.PI/2 };
  const sc = await scena(S, p), b = sc.gracz.model.bodies[0];
  assert.ok(sc.powrotDoPlaszczyzny().podroz);
  sc.naped.rozkaz('lec', { id: 'poziom', nazwa: 'Ring', ...punktPowrotu(p, kule, cel) });
  const wDolinie = nazwa === 'z doliny'; let poprzedni = { ...b.pos }, wolny = false;
  for (let i = 0; i < 180 / DT && !sc.naped.ostatniaPodroz; i++) {
    sc.krok();
    // Start w dolinie leży w obwiedni gór: najpierw trzeba z niej wylecieć w górę, potem już do niej nie wracać.
    const wLadzie = przecinaLadRingu(poprzedni, b.pos, k);
    if (!wLadzie) wolny = true;
    assert.ok(!wolny && wDolinie || !wLadzie, `${sc.naped.podroz?.etap}, ${JSON.stringify(b.pos)}`);
    if (wDolinie && !wolny) assert.ok(r + LICO - Math.hypot(b.pos.x, b.pos.y) > 3500, 'okręt zszedł ku ziemi');
    poprzedni = { ...b.pos };
  }
  assert.ok(wolny);
  assert.equal(sc.naped.ostatniaPodroz?.id, 'poziom', sc.naped.podroz?.etap);
  assert.ok(Math.hypot(b.pos.x - cel.x, b.pos.y - cel.y) < NAPED.przylot);
  assert.ok(Math.abs(b.pos.z) < NAPED.przylotZ + 10);
  assert.ok(Math.cos(sc.gracz.kurs() - cel.kurs) > .99);
});

test('ręczny hipercruise pod O przerywa lot przed lądem, plecami i spodem także przy wyłączonych ścianach portu', () => {
  const { k, r } = swiat();
  for (const [bok, z, yaw, kat] of [[-90000, -75000, 0, 0], [90000, -75000, Math.PI, 0], [0, DOL - 90000, 0, Math.PI/2]]) {
    const n = new NapedGracza(), H = nowyHoryzont();
    n.ustawKule([k], null, { skala: 600 });
    const s = { x: r + bok, y: 0, z, yaw, kat, vx: 0, vy: 0, vz: 0, omega: 0, horyzont: H };
    n.przelaczHiper();
    let v = 0;
    for (let i = 0; i < 30 / DT; i++) {
      krokHoryzontu(H, k, s, false, false, DT);
      const o = n.krok(s, { naprzod: true }, DT);
      const p = { x: s.x, y: s.y, z: s.z };
      s.x += o.vx*DT; s.y += o.vy*DT; s.z += o.vz*DT;
      s.vx = o.vx; s.vy = o.vy; s.vz = o.vz; s.yaw += o.omega*DT; s.kat = o.kat;
      assert.ok(!przecinaLadRingu(p, s, k));
      v = Math.max(v, n.hc.speed);
      if (!n.zajety()) break;
    }
    assert.ok(v > 2000 && !n.zajety(), `v=${v}, bok=${s.x-r}, z=${s.z}`);
  }
});

test('pilot NPC hamuje przed obiema ścianami i spodem, a wezwanie nie stawia kadłuba w lądzie', () => {
  const { k, r, kule } = swiat();
  const sc = { naped: { kule } }, A = { ring: nowyRingAi() };
  const b = { pos: { x: r, y: 0, z: -75000 } };
  const ok = { model: { bodies: [b] }, d: { obrys: { x0: -800, x1: 800, y0: -100, y1: 100, z0: -100, z1: 100 } } };
  assert.ok(planDolotu({ klucz: 'atlas', m: 1700, szer: 200 }, { ...b.pos, kurs: 0 }, { kule }).blad);
  for (const [bok, z, vx, vz] of [[LICO-4000, -75000, 500, 0], [PLECY+1000, -75000, -500, 0], [0, DOL-300, 0, 500]]) {
    b.pos.x = r + bok; b.pos.z = z;
    ogladajRing(sc, ok, A);
    const V = [vx, 150, vz];
    ograniczPredkosc(A.ring, V);
    assert.ok(Math.hypot(V[0], V[2]) < 250);
    assert.equal(V[1], 150);
  }
});

test('filary toru na lądzie zatrzymują kadłub, a obok i pod niskim wiaduktem jest wolna droga', async () => {
  const S = swiat(20261213), { k, r } = S, sc = await scena(S, { x: r - 30000, y: 0, z: -75000, kurs: 0 }), g = sc.gracz, b = g.model.bodies[0], filar = sc.naped.gruntLadu.filar;
  const F = filary(utworzLad({ ladRingu: { r, kat: k.ladRingu.kat, seed: k.ladRingu.seed } })), W = F.find((q) => q?.wysoki && q.lustro > 0), N = F.find((q) => q && !q.wysoki);
  // Ustawia okręt [ds, dd] od środka filara z prędkością vs po obwodzie i vd w głąb, kurs liczony od kierunku jazdy.
  const ustaw = (P, ds, dd, wys, kurs, vs, vd) => {
    const a = k.ladRingu.kat - (P.s + ds) / r, rho = r + LICO - wys, x = rho * Math.cos(a), y = rho * Math.sin(a), z = DOL + P.d + dd, kat = a - Math.PI / 2 + kurs;
    g.ustawPoze(x, y, z, kat, 0, 0, 0, orientacjaStartu(sc.planeta21, x, y, z, kat));
    b.vel.x = Math.sin(a) * vs; b.vel.y = -Math.cos(a) * vs; b.vel.z = vd;
  };
  const gdzie = (P) => { const a = Math.atan2(b.pos.y - k.y, b.pos.x - k.x); let ds = r * (k.ladRingu.kat - a) - P.s; ds -= 2 * Math.PI * r * Math.round(ds / (2 * Math.PI * r)); return { ds, dd: b.pos.z - DOL - P.d, a }; };
  const dlugosc = g.d.obrys.x1 - g.d.obrys.x0, h = W.grunt + .45 * (W.kil - KORONA - W.grunt), trzon = promienTrzonu(.45);
  // Czołem w trzon, wzdłuż obwodu.
  ustaw(W, -trzon - dlugosc / 2 + 60, 0, h, 0, 900, 0);
  assert.ok(filar(g)); for (let q = 0; q < 3 && filar(g); q++);
  const p = gdzie(W);
  assert.ok(p.ds < -trzon * .9 - dlugosc / 2 + 12, `dziób w trzonie: ${p.ds}`);
  assert.ok(b.vel.x * Math.sin(p.a) - b.vel.y * Math.cos(p.a) < 60, 'prędkość w stronę filara znika');
  // Burtą w trzon.
  ustaw(W, 0, 800, h, 0, 0, -400); let dotknal = false;
  for (let q = 0; q < 200; q++) { b.pos.z -= 5; if (filar(g)) dotknal = true; }
  assert.ok(dotknal && gdzie(W).dd > trzon * .9, `burta przeszła przez trzon: ${gdzie(W).dd}`);
  // Między filarami i pod równinnym wiaduktem przelatuje się swobodnie.
  ustaw(W, 8000, 0, h, 0, 300, 0); assert.equal(filar(g), false);
  ustaw(N, 2838, 0, N.kil - 420, Math.PI / 2, 0, 300); assert.equal(filar(g), false);
  // Kwiat pod torem też jest twardy.
  ustaw(W, 0, 0, W.kil - 200, 0, 0, 0); assert.ok(filar(g));
});
