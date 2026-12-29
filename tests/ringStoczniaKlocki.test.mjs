// Stocznia ringu z klocków (próba układu w nowej grze, 2026-12-14): czysty układ `src/game/ringStocznia/ukladStoczni.js`,
// wejście z ringu Ziemi (`src/gra/stocznia/stanStoczni.js`), dane instancji i WGSL obrazu (`src/3d/ringStocznia/`).
import './helpers/bezKarty.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ukladStoczni, wymiaryStoczni, lukBryly, planBryly, ATLAS, WARIANTY_STOCZNI } from '../src/game/ringStocznia/ukladStoczni.js';
import { wejscieStoczni, PRZELACZNIK_STOCZNI, PODEJSCIE_C, MARGINES_STOCZNI, wariantStoczni } from '../src/gra/stocznia/stanStoczni.js';
import { HaloRingWorld } from '../src/game/haloRingWorld.js';
import { buildHaloRoofPlan } from '../src/3d/haloRing/haloRingRoofPlan.js';
import { zbudujUklad, miejsceStartu } from '../src/gra/mapaUkladu.js';
import { haloTransitAngles, haloPortSites, HALO_TRANSIT } from '../src/3d/haloRing/haloRingConfig.js';
import { haloRingLayoutFor } from '../src/game/haloRingPlanets.js';
import { utworzRejestr } from '../src/gra/przelaczniki.js';

const TAU = Math.PI * 2;
const zawin = (a) => ((a % TAU) + TAU) % TAU;
const roznica = (a, b) => { let d = zawin(b - a); if (d > Math.PI) d -= TAU; return d; };

/** Odległość punktu od wypukłego wielokąta (0 w środku). */
function odlPunktu(P, q) {
  let plus = 0, minus = 0, best = Infinity;
  for (let i = 0; i < P.length; i++) {
    const a = P[i], b = P[(i + 1) % P.length], ex = b.x - a.x, ey = b.y - a.y, L2 = ex * ex + ey * ey;
    const t = Math.max(0, Math.min(1, ((q.x - a.x) * ex + (q.y - a.y) * ey) / L2));
    best = Math.min(best, Math.hypot(q.x - a.x - t * ex, q.y - a.y - t * ey));
    if (ex * (q.y - a.y) - ey * (q.x - a.x) >= 0) plus++; else minus++;
  }
  return plus === P.length || minus === P.length ? 0 : best;
}
/** Czy dwa wypukłe wielokąty się przecinają (osie rozdzielające). */
function przecinaja(P, Q) {
  for (const W of [P, Q]) for (let i = 0; i < W.length; i++) {
    const a = W[i], b = W[(i + 1) % W.length], nx = -(b.y - a.y), ny = b.x - a.x;
    let p0 = Infinity, p1 = -Infinity, q0 = Infinity, q1 = -Infinity;
    for (const v of P) { const d = v.x * nx + v.y * ny; p0 = Math.min(p0, d); p1 = Math.max(p1, d); }
    for (const v of Q) { const d = v.x * nx + v.y * ny; q0 = Math.min(q0, d); q1 = Math.max(q1, d); }
    if (p1 <= q0 || q1 <= p0) return false;
  }
  return true;
}
/** Prostokąt korytarza (od → do, szerokość) jako wielokąt. */
function prostokat(k) {
  const dx = k.do.x - k.od.x, dy = k.do.y - k.od.y, l = Math.hypot(dx, dy), nx = -dy / l * k.szer / 2, ny = dx / l * k.szer / 2;
  return [{ x: k.od.x + nx, y: k.od.y + ny }, { x: k.do.x + nx, y: k.do.y + ny }, { x: k.do.x - nx, y: k.do.y - ny }, { x: k.od.x - nx, y: k.od.y - ny }];
}
/** Pas wysokości Atlasa lecącego na z = 0 (płyty: z −123 … +253) z zapasem. */
const PAS_LOTU = [-190, 320];

/** Gracz i kukły jak na starcie gry (start `ODSTEP_OD_RINGU` = 2400 j. za ringiem na zachód; gracz ~1,5 tys. j. na południe). */
function wejscieTestowe(wariant = 'A', orbity = 1) {
  const mapa = zbudujUklad(undefined, { orbity });
  const st = miejsceStartu(mapa, 2400);
  const X = st.x, Y = -st.y;
  const omin = [{ x: X, y: Y - 1530, r: 1000 }, { x: X, y: Y, r: 1100 }, { x: X, y: Y + 1400, r: 900 }, { x: X, y: Y + 2700, r: 900 }];
  return { mapa, we: wejscieStoczni(mapa, omin, wariant), omin };
}

for (const W of WARIANTY_STOCZNI) test(`${W}: układ powtarzalny: te same liczby wejścia → ta sama lista brył; łuk zaczyna się tuż za graczem, na południe`, () => {
  const { we } = wejscieTestowe(W);
  const a = ukladStoczni(we), b = ukladStoczni(wejscieTestowe(W).we);
  assert.equal(a.wariant, W);
  assert.deepEqual(a, b);
  assert.ok(a.n >= 6, `komórek ${a.n}`);
  assert.ok(a.bryly.length > 300 && a.ruchome.length >= 24, `brył ${a.bryly.length}, ruchomych ${a.ruchome.length}`);
  for (const x of [...a.bryly, ...a.ruchome]) for (const k of Object.keys(x)) if (typeof x[k] === 'number') assert.ok(Number.isFinite(x[k]), `${x.rola}.${k}`);
  for (const x of a.bryly) assert.ok(x.sx > 0 && x.sy > 0 && x.sz > 0, `wymiary ${x.rola}`);
  // kierunek +1 — kąty rosną (na południe od startu na zachód od Ziemi); początek w kilku tys. j. od gracza
  const g = we.omin[0];
  const thG = Math.atan2(g.y - we.srodek.y, g.x - we.srodek.x);
  const dOd = roznica(thG, a.luk.od) * (we.rim + 2400);
  assert.ok(dOd > g.r && dOd < g.r + 3 * MARGINES_STOCZNI, `początek łuku ${dOd.toFixed(0)} j. od gracza`);
  assert.ok(a.poczatek.y < g.y, 'łuk leży na południe od gracza');
});

for (const W of WARIANTY_STOCZNI) test(`${W}: bryły nie wchodzą w hale K-7, zatoki ani tranzyty ringu; okręty na starcie poza klockami`, () => {
  const { we, omin } = wejscieTestowe(W);
  const u = ukladStoczni(we);
  const L = haloRingLayoutFor(we && zbudujUklad().planets.find((p) => p.id === 'earth'));
  const fm = L.radii.floorMid;
  const sites = haloPortSites(fm);
  const tranzyty = haloTransitAngles();
  for (const b of [...u.bryly]) {
    const l = lukBryly(b, we.srodek, we.obrot);
    assert.ok(l.rMin >= we.rim - 1, `${b.rola} wchodzi w ring (r ${l.rMin.toFixed(0)} < ${we.rim})`);
    for (const s of sites) {
      // łuk płyty (halfS na promieniu podłogi) + margines — obejmuje halę, zatoki, pylony i płytę przed bramą
      const pol = s.halfS / fm + MARGINES_STOCZNI / we.rim * 0.99;
      const d0 = roznica(s.theta, l.od), d1 = roznica(s.theta, l.do);
      const poza = (d0 >= pol && d1 >= pol && d1 >= d0) || (d0 <= -pol && d1 <= -pol && d1 >= d0);
      assert.ok(poza, `${b.rola} (komórka ${b.komorka}) w łuku ${s.kind} ${s.complex}/${s.index}`);
    }
    for (const t of tranzyty) {
      const pol = (HALO_TRANSIT.halfWidth + HALO_TRANSIT.wall + HALO_TRANSIT.frame) / fm;
      assert.ok(Math.abs(roznica(t, l.od)) > pol && Math.abs(roznica(t, l.do)) > pol && Math.sign(roznica(t, l.od)) === Math.sign(roznica(t, l.do)), `${b.rola} w tranzycie`);
    }
    // okręty na starcie: żadna bryła nie obejmuje ich koła (rzut na płaszczyznę, z pominięty — klocki są w całym pionie)
    for (const p of omin) {
      const odl = odlPunktu(planBryly(b), p);
      assert.ok(odl > p.r, `${b.rola} ${odl.toFixed(0)} j. od okrętu na starcie (r ${p.r})`);
    }
  }
});

test('wlot hali i dok mają zapas względem Atlasa; taras, wąwóz i dno w zadanych granicach', () => {
  const M = wymiaryStoczni();
  const A = ATLAS;
  assert.ok(M.wlotS >= 3 * A.W && M.wlotH >= 3 * A.H, `wlot ${M.wlotS} × ${M.wlotH}`);
  assert.equal(M.hala.dol + M.hala.gora, 0, 'środek wlotu na płaszczyźnie gry');
  assert.ok(M.hala.glebokosc >= 1.4 * A.L, `głębokość hali ${M.hala.glebokosc}`);
  assert.ok(Math.abs(M.dokL / (1.3 * A.L) - 1) < 0.1 && Math.abs(M.dokS / (3 * A.W) - 1) < 0.1, `dok ${M.dokL} × ${M.dokS}`);
  assert.ok(M.taras >= 2 * A.L && M.taras <= 2.5 * A.L, `taras ${M.taras}`);
  assert.ok(M.wawozS >= 2600 && M.wawozS >= 1.5 * A.L, `wąwóz ${M.wawozS}`);
  assert.ok(-M.dno >= 0.5 * A.L && -M.dno <= 0.7 * A.L, `dno ${M.dno}`);
  // okręt na z = 0 wisi nad pokładem z zapasem; pod belką portalu się mieści; okręt w doku nie wystaje nad pokład
  assert.ok(M.poklad < -A.H / 2 - 150, `pokład ${M.poklad}`);
  assert.ok(M.portal.dolBelki > A.H / 2 + 200, `belka portalu ${M.portal.dolBelki}`);
  assert.ok(M.okretSpod + A.H <= M.poklad, 'okręt w doku nie wystaje nad pokład');
  // Atlas w wąwozie (nad dnem, między pasami) cały pod pokładem tarasu
  assert.ok(M.dno + 60 + A.H < M.poklad, 'okręt w wąwozie mieści się pod pokładem');
  // w komórce mieści się wlot z filarami i dok z portalami
  assert.ok(M.komorka >= M.wlotS + 400 && M.komorka >= M.dokL + 200 && M.komorka >= M.dokS + 2 * (30 + M.portal.noga));
});

for (const W of ['A', 'A2']) test(`${W}: korytarz wąwozu wolny: nad dnem, poza kręgosłupem, do poziomu pokładu tylko mosty i znaczniki; wlot hali pusty`, () => {
  const { we } = wejscieTestowe(W);
  const u = ukladStoczni(we), M = u.wymiary, P = u.przekroj;
  const pasS = (M.wawozS - M.kregoslup) / 2;
  const tory = [P.vTarasu + pasS / 2, P.vWawozuK - pasS / 2];      // osie pasów po obu stronach kręgosłupa
  for (const b of u.bryly) {
    if (['znakPasa', 'most'].includes(b.rola)) continue;
    // środek bryły w (v, z) — promień od środka ringu
    const v = Math.hypot(b.x - we.srodek.x, b.y - we.srodek.y) - we.rim;
    const zTop = b.z + b.sz, zBot = b.z - b.sz;
    for (const vt of tory) {
      const w = (ATLAS.W / 2 + 80);
      const naPasie = Math.abs(v - vt) < b.sy + w;
      const wKorytarzu = zTop > M.dno + 20 && zBot < M.poklad;
      assert.ok(!(naPasie && wKorytarzu), `${b.rola} (komórka ${b.komorka}) w korytarzu pasa v=${vt.toFixed(0)}`);
    }
  }
  // wlot hali: w hali i na płycie podejścia nic nie stoi w prostokącie wlotu nad pokładem (poza polem i ramką)
  const H = M.hala;
  for (const b of u.bryly) {
    if (['pole', 'ramka', 'emiter', 'swiatloHali'].includes(b.rola)) continue;
    const v = Math.hypot(b.x - we.srodek.x, b.y - we.srodek.y) - we.rim;
    if (v < H.tyl + 50 || v > P.vHal + 300) continue;
    const kom = u.komorki[b.komorka];
    if (!kom) continue;
    const a = (b.x - we.srodek.x) * -Math.sin(kom.theta) + (b.y - we.srodek.y) * Math.cos(kom.theta);
    const wPoziomie = Math.abs(a) + b.sx > 0 && Math.abs(a) - b.sx < H.wlotS / 2 - 60;
    const wPionie = b.z + b.sz > Math.max(H.dol, M.poklad) + 60 && b.z - b.sz < H.gora - 30;   // korytarz lotu nad pokładem
    assert.ok(!(wPoziomie && wPionie), `${b.rola} zatyka wlot hali ${b.komorka}`);
  }
  // ruch: tory w pasach, nad dnem, pod pokładem
  for (const r of u.ruchome) {
    const v = r.R - we.rim;
    assert.ok(v > P.vTarasu && v < P.vWawozuK && Math.abs(v - P.vKreg) > M.kregoslup / 2 + r.sy, `tor ruchu v=${v}`);
    assert.ok(r.z - r.sz >= M.dno && r.z + r.sz < M.poklad);
    assert.ok(r.span > 0 && Math.abs(r.omega) > 0);
  }
});

for (const W of ['A2', 'B']) test(`${W}: przemysł obniżony — wierzchy ≥ ~150 j. pod Atlasem, ruch najniżej; korytarze lotu na z = 0 do każdego wlotu, przez bramy i do nabrzeży wolne`, () => {
  const { we } = wejscieTestowe(W);
  const u = ukladStoczni(we), M = u.wymiary, P = u.przekroj, A = ATLAS;
  assert.ok(M.poklad + 0 <= -340 - 300 && M.portal.goraBelki <= -340 && M.okretSpod + A.H + 90 <= -340, 'portal i okręt w doku pod płaszczyzną lotu');
  assert.ok(M.dno <= M.poklad - 500, 'pokład przemysłu wyraźnie nad dnem wąwozu');
  // wierzchy wszystkiego między halami / zakładami a ścianą zewnętrzną / bastionami ≤ limit (wloty i płyty podejścia mają z ≤ −628)
  const r0 = we.rim + P.vHal + 1, r1 = we.rim + (W === 'B' ? P.vB0 : P.vZew) - 1;
  for (const b of u.bryly) {
    const l = lukBryly(b, we.srodek, we.obrot);
    if (l.rMin < r0 || l.rMax > r1) continue;
    // nabrzeże dostaw (B): wierzch TUŻ pod płaszczyzną lotu z założenia — Atlas staje nad nim; i tak pod pasem lotu
    if (['pirs', 'pacholek', 'swiatloPirsu'].includes(b.rola)) { assert.ok(b.z + b.sz <= PAS_LOTU[0], b.rola); continue; }
    assert.ok(b.z + b.sz <= M.limitPrzemyslu, `${b.rola} (komórka ${b.komorka}) wystaje do z = ${(b.z + b.sz).toFixed(0)}`);
  }
  for (const r of u.ruchome) assert.ok(r.z + r.sz < M.poklad - 300, 'ruch pod pokładem przemysłu');
  if (W === 'A2') for (const b of u.bryly) if (['scianaZew', 'maszynownia', 'most'].includes(b.rola)) assert.ok(b.z + b.sz <= M.limitPrzemyslu, b.rola);
  // korytarze: prostokąt dolotu × pas wysokości Atlasa — żadna bryła (pole siłowe leży W wlocie, za początkiem korytarza)
  const korytarze = [...u.punkty.wloty, ...u.punkty.bramy, ...u.punkty.nabrzeza].map((q) => ({ nazwa: q.typ || 'brama', k: q.korytarz }));
  assert.ok(korytarze.length >= (W === 'B' ? 6 + 3 + 2 : u.n), `korytarzy ${korytarze.length}`);
  for (const { nazwa, k } of korytarze) {
    const R = prostokat(k);
    for (const b of u.bryly) {
      if (b.z + b.sz <= PAS_LOTU[0] || b.z - b.sz >= PAS_LOTU[1]) continue;
      assert.ok(!przecinaja(R, planBryly(b)), `${b.rola} (komórka ${b.komorka}) w korytarzu ${nazwa}`);
    }
  }
});

test('B: bastiony — rzut trapezu szerszy niż głęboki, wloty na ścianie zewnętrznej i bokach skośnych, bramy ≥ 4 × Atlas; pola siłowe tylko na bastionach, wieże na dachach lufami na zewnątrz', () => {
  const { we } = wejscieTestowe('B');
  const u = ukladStoczni(we), M = u.wymiary, Bs = M.bastion, A = ATLAS;
  assert.equal(u.punkty.bastiony.length, 2);
  assert.equal(u.punkty.bramy.length, 3);
  assert.ok(Bs.podstawaDluga > 1.8 * Bs.glebokosc, `bastion ${Bs.podstawaDluga.toFixed(0)} × ${Bs.glebokosc}`);
  assert.ok(Bs.podstawaKrotka >= Bs.wlotS + 2 * 200 && Bs.podstawaKrotka < Bs.podstawaDluga);
  assert.ok(Bs.kat >= 30 * Math.PI / 180 - 1e-9 && Bs.kat <= 40 * Math.PI / 180);
  assert.ok(M.brama.gardziel >= 4 * A.W && M.brama.gardziel >= 2400);
  assert.ok(Bs.dach >= 700 && Bs.dach <= 900);
  // trapezy: cokół i dach bastionu, zwężenie = krótka / długa podstawa; kształt zapisany w liście (dla kolizji)
  const trapezy = u.bryly.filter((b) => b.ksztalt === 'trapez');
  assert.ok(trapezy.length >= 2 * 2, 'cokół i dach każdego bastionu');
  const dachy = u.bryly.filter((b) => b.rola === 'dachBastionu');
  for (const d of dachy) {
    assert.equal(d.ksztalt, 'trapez');
    assert.ok(Math.abs(d.zwezenie - Bs.podstawaDluga / Bs.podstawaKrotka) < 1e-9, 'krawędź od wąwozu dłuższa');
    // rzut: dłuższa krawędź bliżej ringu
    const P = planBryly(d), r = (q) => Math.hypot(q.x - we.srodek.x, q.y - we.srodek.y);
    const kr = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
    const [p0, p1, p2, p3] = P;
    const dlugaBlizej = (r(p2) + r(p3)) / 2 < (r(p0) + r(p1)) / 2 ? kr(p2, p3) > kr(p0, p1) : kr(p0, p1) > kr(p2, p3);
    assert.ok(dlugaBlizej, 'długa podstawa od strony wąwozu');
  }
  // wloty: 1 zewnętrzny + 2 boczne na bastion; pola siłowe wyłącznie w bastionach (nie w pasie przemysłu)
  const typy = u.punkty.wloty.map((w) => w.typ).sort();
  assert.deepEqual(typy, ['bok', 'bok', 'bok', 'bok', 'zewnetrzny', 'zewnetrzny']);
  const rB0 = we.rim + u.przekroj.vB0;
  for (const b of u.bryly.filter((q) => q.rola === 'pole')) assert.ok(Math.hypot(b.x - we.srodek.x, b.y - we.srodek.y) > rB0, 'pole siłowe poza bastionem');
  assert.equal(u.bryly.filter((q) => q.rola === 'pole').length, 6);
  // wieże i radar: na dachu bastionu (środek w rzucie bastionu, spód na dachu); lufy nie celują ku ringowi
  const bastiony = u.punkty.bastiony;
  const naDachu = (b) => bastiony.some((B) => odlPunktu(B.naroza, b) === 0);
  for (const b of u.bryly.filter((q) => q.rola === 'dzialo' || q.rola === 'radar')) {
    assert.ok(naDachu(b), `${b.rola} poza bastionem`);
    assert.ok(b.z - b.sz >= Bs.dach - 1, `${b.rola} pod dachem`);
  }
  const dziala = u.bryly.filter((q) => q.rola === 'dzialo' && q.sx === 160);
  assert.equal(dziala.length, 12, 'po 6 wież na bastion');
  for (const l of u.bryly.filter((q) => q.rola === 'lufa')) {
    const d = dziala.reduce((m, q) => (Math.hypot(q.x - l.x, q.y - l.y) < Math.hypot(m.x - l.x, m.y - l.y) ? q : m));
    const rx = d.x - we.srodek.x, ry = d.y - we.srodek.y, rl = Math.hypot(rx, ry);
    assert.ok(((l.x - d.x) * rx + (l.y - d.y) * ry) / rl > 0, 'lufa celuje w kosmos albo w bramę, nie ku ringowi');
  }
  // nabrzeża dostaw: dwa, wierzch tuż pod płaszczyzną lotu (Atlas staje nad nim), z bursztynowymi światłami, bez pola
  assert.deepEqual(u.punkty.nabrzeza.map((q) => q.typ), ['skup surowców (huta)', 'przeładunek (magazyn)']);
  for (const nb of u.punkty.nabrzeza) assert.ok(nb.wierzch >= -400 && nb.wierzch <= -123 - 150);
  assert.ok(u.bryly.filter((q) => q.rola === 'swiatloPirsu').length >= 20);
  // zakłady przy ringu — jedyne nad płaszczyzną lotu w pasie przemysłu, najwyżej +400
  for (const b of u.bryly.filter((q) => ['fabryka', 'huta', 'magazyn'].includes(q.rola))) assert.ok(b.z + b.sz <= M.zaklady.maxGora);
});

test('C: przelot przez trzy bramy i wejścia do czterech wolnych doków są drożne dla Atlasa', () => {
  const u = ukladStoczni(wejscieTestowe('C').we);
  const { start: kosmos, startWzdluz: start, bramy, doki, srodek } = u.punkty;
  assert.deepEqual(bramy.map(p => p.id), ['C01', 'C02', 'C03']);
  assert.equal(u.bryly.filter(b => b.rola === 'pole').length, 3);
  assert.equal(doki.length, 6);
  assert.equal(doki.filter(d => !d.okret).length, 4);
  const c = Math.cos(start.kurs), s = Math.sin(start.kurs);
  const lokalnie = p => ({ x: (p.x - srodek.x) * c + (p.y - srodek.y) * s, y: (p.y - srodek.y) * c - (p.x - srodek.x) * s });
  const a = lokalnie(start), b = lokalnie(bramy[0]), d = lokalnie(bramy[1]);
  for (const p of [a, b, d]) assert.ok(Math.abs(p.y) < 1e-6);
  assert.ok(a.x < b.x - 2 * ATLAS.L);
  assert.ok(Math.abs(d.x - b.x - u.wymiary.gruboscBramy - 8 * ATLAS.L) < 1e-6);
  const tor = [{ x: a.x - ATLAS.L, y: 0 }, { x: -a.x + ATLAS.L, y: 0 }];
  const radialny = lokalnie(kosmos), prog = lokalnie(bramy[2]);
  assert.ok(Math.abs(radialny.x) < 1e-6 && Math.abs(prog.x) < 1e-6);
  assert.ok(radialny.y > prog.y + 2 * ATLAS.L && prog.y > 0);
  assert.ok(Math.abs(kosmos.kurs - start.kurs + Math.PI / 2) < 1e-9);
  const korytarze = [prostokat({ od: tor[0], do: tor[1], szer: 4000 }),
    prostokat({ od: radialny, do: { x: 0, y: -1020 }, szer: 4000 })];
  for (const dok of doki.filter(p => !p.okret)) {
    const p = lokalnie(dok);
    // Miejsce na obrót wokół środka masy (promień obrysu Atlasa ~999 j.) i podejście bokiem.
    korytarze.push(prostokat({ od: { x: p.x, y: 0 }, do: { x: p.x, y: p.y + Math.sign(p.y) * 1020 }, szer: 2040 }));
  }
  for (const q of u.bryly) {
    if (!q.kolizja || q.z - q.sz > PAS_LOTU[1] || q.z + q.sz < PAS_LOTU[0]) continue;
    for (const k of korytarze) assert.ok(!przecinaja(k, planBryly(q).map(lokalnie)), q.rola + ' blokuje przelot');
  }
  assert.ok(u.ruchome.every(q => q.z + q.sz < PAS_LOTU[0]));
  assert.deepEqual([...new Set(u.ruchome.map(q => Math.sign(q.omega)))].sort(), [-1, 1]);
  assert.equal(ukladStoczni({ ...wejscieTestowe('C').we, maxKomorek: 5 }).n, 0);
});

test('C: oś kanału jest jednym okręgiem przez środki C01 i C02. Oba pasy pozostają w prześwicie', () => {
  const { we } = wejscieTestowe('C');
  const u = ukladStoczni(we), { tor, dlugosc, przekroj: P } = u.droga;
  const { srodek, bramy } = u.punkty, c = Math.cos(srodek.kurs), s = Math.sin(srodek.kurs);
  const r = we.rim + P.os;
  assert.ok(Math.abs(dlugosc - TAU * r) < 1e-6);
  for (const k of ['x', 'y', 'z', 'ux', 'uy']) assert.ok(Math.abs(tor[0][k] - tor.at(-1)[k]) < 1e-6);
  for (const p of tor) {
    const x = p.x * c + p.y * s, y = p.y * c - p.x * s;
    const dx = u.poczatek.x + p.x - we.srodek.x, dy = u.poczatek.y + p.y - we.srodek.y;
    assert.ok(Math.abs(Math.hypot(dx, dy) - r) < 1e-6);
    assert.ok(Math.abs(dy * p.ux - dx * p.uy - r) < 1e-6);
    assert.equal(p.z, P.ruch);
    if (Math.abs(x) < 7450 && Math.abs(y) < 10000) {
      assert.ok(Math.abs(y) + P.polKanalu < u.wymiary.wlotS / 2);
    }
  }
  for (const b of bramy.slice(0, 2)) {
    assert.ok(Math.abs(Math.hypot(b.x - we.srodek.x, b.y - we.srodek.y) - r) < 1e-6);
    assert.ok(tor.some(p => Math.hypot(p.x + u.poczatek.x - b.x, p.y + u.poczatek.y - b.y) < 106));
  }
  assert.ok(u.ruchome.every(p => Math.abs(p.pas) + p.sy < P.polKanalu - 380 && p.z - p.sz > P.dno + 400));
});

test('C: widok miasta z Atlasa zaczyna nad kanałem i prowadzi przez C01', () => {
  const { we } = wejscieTestowe('C');
  const u = ukladStoczni(we), { podejscia: { MIASTO: a }, bramy: [b] } = u.punkty;
  const P = u.droga.przekroj, r = we.rim + P.os;
  const d = Math.hypot(b.x - a.x, b.y - a.y);
  assert.equal(b.id, 'C01');
  assert.ok(d > 3 * ATLAS.L && a.z - P.ruch > ATLAS.H);
  for (let i = 0; i <= 20; ++i) {
    const x = a.x + d * i / 20 * Math.cos(a.kurs), y = a.y + d * i / 20 * Math.sin(a.kurs);
    const odOsi = Math.abs(Math.hypot(x - we.srodek.x, y - we.srodek.y) - r);
    assert.ok(odOsi + ATLAS.W / 2 < P.polKanalu);
    if (!i) assert.ok(odOsi < 1e-6);
    if (i === 20) assert.ok(Math.hypot(x - b.x, y - b.y) < 1e-6);
  }
});

test('C: Aurelia w normalnym zakresie lotu, przelot wzdłuż bloków wolny od galerii i wież', () => {
  const { mapa, we } = wejscieTestowe('C');
  const u = ukladStoczni(we), p = u.punkty.podejscia.AURELIA;
  const L = haloRingLayoutFor(mapa.planets.find(q => q.id === 'earth'));
  const kat = Math.atan2(p.y - we.srodek.y, p.x - we.srodek.x);
  assert.equal(L.sectors[L.sectorIndexAt(kat - we.obrot)].name, 'AURELIA');
  assert.ok(p.z > 0 && p.z < 1000);
  const punkt = d => ({ x: p.x + d * Math.cos(p.kurs), y: p.y + d * Math.sin(p.kurs) });
  const pas = prostokat({ od: punkt(-1000), do: punkt(11000), szer: ATLAS.W + 200 });
  for (const b of u.droga.bryly) {
    if (b.z + b.sz < p.z + PAS_LOTU[0] || b.z - b.sz > p.z + PAS_LOTU[1]) continue;
    assert.ok(!przecinaja(pas, planBryly(b)), b.rola);
  }
});

test('C: korpus od ściany habitatu do pancerza, wklęsły kanał, tarasy zabudowy i otwarte tranzyty', () => {
  const { we } = wejscieTestowe('C');
  const u = ukladStoczni(we), { przekroj: P, korpus, bryly } = u.droga;
  const { n, profil, punkty, krawedz, strefy } = korpus;
  assert.equal(punkty.length, 3 * n * profil.length);
  assert.ok(P.wew > 4000 && P.zew - P.wew === 3080 && P.poklad - P.dno > ATLAS.L);
  assert.ok(P.ruch < P.poklad && P.spod < P.dno);
  assert.deepEqual([...new Set(strefy.map(p => p.strefa))].sort(),
    ['montaz', 'port', 'przeladunek', 'rezerwa', 'techniczna', 'tranzyt']);
  assert.ok(strefy.every(p => p.do - p.od > 4000 && p.od > P.zew));
  for (let i = 0; i < n; i++) {
    assert.ok(krawedz[i] >= P.brzeg);
    for (let j = 0; j < profil.length; j++) {
      const o = 3 * (i * profil.length + j);
      const r = Math.hypot(punkty[o] + u.poczatek.x - we.srodek.x, punkty[o + 1] + u.poczatek.y - we.srodek.y);
      const [v] = profil[j], z = punkty[o + 2];
      assert.ok(Math.abs(r - we.rim - (v < 0 ? krawedz[i] + v : v)) < 0.02);
      assert.ok(z < PAS_LOTU[0]);
      if (j === 0) assert.ok(Math.abs(r - we.rim) < 0.02);
      if (Math.abs(v - P.os) < P.polKanalu) assert.ok(z <= P.dno);
    }
  }
  for (const p of u.punkty.porty) {
    assert.ok(Math.abs(Math.hypot(p.x - we.srodek.x, p.y - we.srodek.y) - we.rim - P.port) < 1e-5);
    assert.ok(P.port > P.zew && P.port < P.brzeg);
  }
  const mosty = u.bryly.filter(b => b.rola === 'most');
  assert.ok(mosty.length >= 3 && mosty.every(b => lukBryly(b, we.srodek, we.obrot).rMin - we.rim < 8));
  assert.equal(we.tranzyty.length, 4);
  for (const b of bryly) {
    const l = lukBryly(b, we.srodek);
    assert.ok(b.sx > 0 && b.sy > 0 && b.sz > 0);
    assert.ok(l.rMin >= we.rim - 1, b.rola + ' wchodzi w habitat');
    const dz = b.sz + Math.abs(b.spadek || 0) * b.sx;
    if (b.z + dz >= P.ruch - 120 && b.z - dz <= P.ruch + 120) {
      assert.ok(l.rMax < we.rim + P.os - 990 || l.rMin > we.rim + P.os + 990, b.rola + ' w pasie ruchu');
    }
    if (b.z + dz < PAS_LOTU[0]) continue;
    if (b.z - dz > PAS_LOTU[1]) {
      assert.ok(l.rMax < we.rim + 2500, b.rola + ' nad kanałem');
      continue;
    }
    const plan = planBryly(b);
    for (const q of plan) {
      const od = (q.x - b.x) * Math.cos(b.yaw) + (q.y - b.y) * Math.sin(b.yaw);
      if (b.z - b.sz + od * (b.spadek || 0) <= PAS_LOTU[1]) {
        assert.ok(Math.hypot(q.x - we.srodek.x, q.y - we.srodek.y) < we.rim + 1550, b.rola + ' na podejściu do portu');
      }
    }
    for (const t of we.tranzyty) {
      const a = roznica(t, l.od);
      assert.ok(a > 0.032 || a + roznica(l.od, l.do) < -0.032, b.rola + ' w osi tranzytu');
    }
    for (const w of u.punkty.wloty) {
      assert.ok(!przecinaja(prostokat(w.korytarz), planBryly(b)), b.rola + ' zasłania bramę');
    }
  }
});

test('C: ruch w obu kierunkach przechodzi przez pola, skręca z torem i wraca bez skoku po pełnym obiegu', async () => {
  const { ustawRuchDrogi, daneInstancji } = await import('../src/3d/ringStocznia/klockiStoczni3D.js');
  const u = ukladStoczni(wejscieTestowe('C').we), { tor, dlugosc } = u.droga;
  for (const kierunek of [-1, 1]) {
    const pojazd = u.ruchome.find(p => p.rola === 'ruch' && Math.sign(p.omega) === kierunek);
    const lista = u.ruchome.filter(p => p.omega === pojazd.omega && p.faza === pojazd.faza);
    const { data } = daneInstancji([], lista, u.poczatek);
    for (const p of tor) {
      const czas = (p.d - pojazd.faza) / pojazd.omega + 2 * dlugosc / Math.abs(pojazd.omega);
      ustawRuchDrogi(data, lista, u.droga, czas);
      assert.ok(Math.hypot(data[0] - p.x + p.uy * pojazd.pas, data[1] - p.y - p.ux * pojazd.pas, data[2] - p.z) < 0.01);
      assert.ok(Math.cos(data[3]) * p.ux + Math.sin(data[3]) * p.uy > 0.99999);
      assert.ok(data.every(Number.isFinite));
    }
  }
});

test('C: Ziemia bez K-7, zatok, ich ścian i stanowisk. Tranzyty i inne ringi bez zmian', () => {
  const { mapa, we } = wejscieTestowe('C');
  const sw = new HaloRingWorld({ planets: mapa.planets, portK7Ziemi: false });
  const e = sw.entry('earth').collider;
  assert.equal(e.registry.owners.length, 0);
  assert.equal(e.registry.entries.length, 0);
  assert.ok(e.walls.items.length && e.walls.items.every(w => w.id.startsWith('T-')));
  const l = e.layout;
  const plan = buildHaloRoofPlan(l, { segCount: Math.round(l.circumference / l.floor.length) * 8 }, { zatoki: false });
  assert.equal(plan.docks.length, 0);
  assert.equal(plan.transits.length, 4);
  assert.ok(we.zajete.every(z => !/^(k7|dock)/.test(z.nazwa)));
  const stare = new HaloRingWorld({ planets: mapa.planets }).entry('earth');
  assert.equal(l.width, 3500);
  assert.equal(stare.collider.layout.width, 9000);
  assert.equal(l.radii.rim, stare.collider.layout.radii.rim);
  assert.equal(l.radii.rim, we.rim);
  for (const w of [stare, sw.entry('mars'), sw.entry('jupiter')]) {
    assert.equal(w.collider.registry.halls.length, 4);
    assert.equal(w.collider.registry.bays.length, 8);
  }
});

test('C: siatki z Blendera mają wolne podejścia z F2, obie pochylnie R01 i połączenia pod trasą', async () => {
  const { wczytajPortyC } = await import('../src/3d/ringStocznia/portyC.js');
  const u = ukladStoczni(wejscieTestowe('C').we);
  const { porty, podejscia, start } = u.punkty;
  assert.deepEqual(podejscia.C03, start);
  assert.deepEqual(podejscia[PODEJSCIE_C.domyslna], podejscia.TUNEL);
  assert.deepEqual(PODEJSCIE_C.opcje.map(o => o.wartosc).sort(), Object.keys(podejscia).sort());
  const glb = readFileSync(new URL('../assets/porty-c.glb', import.meta.url));
  const modele = await wczytajPortyC(porty, glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.length));
  assert.deepEqual(modele.map(m => m.p.id).sort(), ['H02', 'M03', 'P04', 'R01']);
  for (const { p, geo, kanal, tunel, spod } of modele) {
    tunel?.dispose();
    const c = Math.cos(p.kurs), s = Math.sin(p.kurs), a = podejscia[p.id];
    const x = (a.x - p.x) * c + (a.y - p.y) * s, y = (a.y - p.y) * c - (a.x - p.x) * s;
    assert.ok(y > 10500 + 2 * ATLAS.L && Math.abs(a.kurs - p.kurs + Math.PI / 2) < 1e-8);
    geo.rotateZ(-p.kurs);
    const v = geo.getAttribute('position'), ind = geo.index;
    assert.ok(v.count > 5000 && geo.getAttribute('color').count === v.count);
    // Połączenia z habitatem to osobna siatka: rysuje ją tylko dawny mały ring, na orbicie 21 idzie tamtędy tunel kolei.
    let doRingu = 0;
    spod.rotateZ(-p.kurs);
    const w = spod.getAttribute('position');
    for (let i = 0; i < w.count; i++) if (w.getY(i) < -5000) { assert.ok(w.getZ(i) < -2850); doRingu++; }
    spod.dispose();
    for (let i = 0; i < ind.count; i += 3) {
      const a = ind.getX(i), b = ind.getX(i + 1), d = ind.getX(i + 2);
      const dol = Math.min(v.getZ(a), v.getZ(b), v.getZ(d)), gora = Math.max(v.getZ(a), v.getZ(b), v.getZ(d));
      assert.ok(v.getY(a) > -5000, p.id + ' fundament w tunelu kolei');
      if (gora < PAS_LOTU[0] || dol > PAS_LOTU[1]) continue;
      const lewo = Math.min(v.getX(a), v.getX(b), v.getX(d)), prawo = Math.max(v.getX(a), v.getX(b), v.getX(d));
      const wolny = os => prawo < os - 1050 || lewo > os + 1050;
      assert.ok(wolny(x) && (p.id !== 'R01' || wolny(-x)), p.id + ' przeszkoda na torze');
    }
    assert.ok(doRingu > 0);
    assert.equal(Boolean(kanal), p.id === 'R01');
    if (kanal) {
      kanal.rotateZ(-p.kurs);
      const rc = u.rim + u.droga.przekroj.os, pos = kanal.getAttribute('position');
      const doX = a => (a.x-p.x)*c+(a.y-p.y)*s;
      const doY = a => (a.y-p.y)*c-(a.x-p.x)*s;
      const K = podejscia.KANAL;
      assert.equal(K.kurs,p.kurs);
      assert.ok(Math.abs(doX(podejscia.D01)-3110)<.01 && Math.abs(doY(podejscia.D01)-8250)<.01);
      for (let x=doX(K);x<=-doX(K);x+=40) {
        const d=Math.hypot(x,rc+2060+doY(K))-rc;
        assert.ok(Math.abs(d)+310<870, 'Atlas nie mieści się na cięciwie');
      }
      let wneki=0;
      const zt = [0,0,0], vt = [0,0,0];
      for (let j=0; j<kanal.index.count; j+=3) {
        let lewo=Infinity, prawo=-Infinity;
        for (let l=0; l<3; l++) {
          const idx=kanal.index.getX(j+l), x=pos.getX(idx), y=pos.getY(idx);
          zt[l]=pos.getZ(idx);
          vt[l]=Math.hypot(x,y+2060+rc)-rc;
          lewo=Math.min(lewo,x); prawo=Math.max(prawo,x);
        }
        const dol=Math.min(...zt), gora=Math.max(...zt);
        if (gora>=-1440 && dol<=-810) {
          wneki++;
          // Ukośne podpory u podstawy schodzą pod tor. Przycinamy krawędzie na obu
          // wysokościach toru przed pomiarem, z zapasem na cięciwę łuku przęsła.
          let lo=Infinity, hi=-Infinity;
          for (let l=0; l<3; l++) {
            const q=(l+1)%3, z=zt[l], v=vt[l];
            if (z>=-1440 && z<=-810) { lo=Math.min(lo,v); hi=Math.max(hi,v); }
            for (const h of [-1440,-810]) if ((h-z)*(h-zt[q])<0) {
              const w = v+(vt[q]-v)*(h-z)/(zt[q]-z);
              lo=Math.min(lo,w); hi=Math.max(hi,w);
            }
          }
          assert.ok(hi < -1190 || lo > 1190,'Zajęty tor promów');
        }
        // Lot prosty aż za drugi brzeg. Głębiej kończy się tor i zaczyna zabudowa.
        if (gora>=-175 && dol<=322 && Math.max(...vt)>-3280) {
          for (const os of [-3110,3110]) assert.ok(prawo<os-705 || lewo>os+705,'Zamknięte wyjście na kanał');
        }
      }
      assert.ok(wneki>500);
      kanal.dispose();
    }
    geo.dispose();
  }
});

test('skala układu ×10: ten sam układ względem ringu (bryły przesunięte jak Ziemia)', () => {
  for (const W of WARIANTY_STOCZNI) {
    const a = ukladStoczni(wejscieTestowe(W, 1).we), b = ukladStoczni(wejscieTestowe(W, 10).we);
    assert.equal(a.bryly.length, b.bryly.length);
    for (let i = 0; i < a.bryly.length; i += 37) {
      const p = a.bryly[i], q = b.bryly[i];
      assert.ok(Math.abs((p.x - a.srodekRingu.x) - (q.x - b.srodekRingu.x)) < 1e-3 && Math.abs((p.y - a.srodekRingu.y) - (q.y - b.srodekRingu.y)) < 1e-3, `${W} ${p.rola}`);
    }
  }
});

test('F2: nowy start R01 zachowuje stare pola, późniejsze wybory i nadpisania testowe', () => {
  let dane = { stoczniaKlocki: 'wylaczona', podejscieC: 'C03', orbity: 10 };
  const magazyn = { getItem: () => JSON.stringify(dane), setItem: (_, t) => { dane = JSON.parse(t); } };
  const start = (adres = '') => {
    const r = utworzRejestr({ magazyn, adres });
    r.dodaj(PRZELACZNIK_STOCZNI);
    r.dodaj(PODEJSCIE_C);
    return r;
  };
  const r = start();
  assert.equal(r.wartosc('stoczniaKlocki'), 'C');
  assert.equal(r.wartosc('podejscieC'), 'TUNEL');
  r.ustaw('podejscieC', 'R01');
  r.ustaw('stoczniaKlocki', 'wlaczona');
  assert.equal(r.wartosc('podejscieC'), 'R01');
  assert.equal(r.wartosc('stoczniaKlocki'), 'C');
  const ponownie = start();
  assert.equal(wariantStoczni(ponownie.wartosc('stoczniaKlocki')), 'A');
  assert.equal(ponownie.wartosc('podejscieC'), 'R01');
  const testowy = start('?stoczniaKlocki=C&podejscieC=C03');
  assert.equal(testowy.wartosc('stoczniaKlocki'), 'C');
  assert.equal(testowy.wartosc('podejscieC'), 'C03');
  assert.equal(dane.orbity, 10);
  assert.equal(dane.stoczniaKlocki, 'wylaczona');
  assert.equal(dane.podejscieC, 'C03');
});

test('przełącznik w grze: domyślnie C i TUNEL, przeładowanie; moduł obrazu tylko z importu dynamicznego', () => {
  const R = utworzRejestr({ magazyn: null, adres: '' });
  assert.equal(R.dodaj(PRZELACZNIK_STOCZNI), 'C');
  assert.equal(R.dodaj(PODEJSCIE_C), 'TUNEL');
  assert.equal(PRZELACZNIK_STOCZNI.tryb, 'przeladuj');
  // Pięć opcji, „włączona” = układ A.
  assert.deepEqual(PRZELACZNIK_STOCZNI.opcje.map((o) => o.wartosc), ['wylaczona', 'wlaczona', 'A2', 'B', 'C']);
  assert.deepEqual(PRZELACZNIK_STOCZNI.opcje.map((o) => wariantStoczni(o.wartosc)), [null, 'A', 'A2', 'B', 'C']);
  const src = readFileSync(new URL('../src/gra/stocznia/modul.js', import.meta.url), 'utf8');
  assert.ok(!/^import .*3d\/ringStocznia/m.test(src), 'obraz nie jest importowany statycznie');
  assert.match(src, /await import\('\.\.\/\.\.\/3d\/ringStocznia\/klockiStoczni3D\.js'\)/);
  const mod = readFileSync(new URL('../src/gra/moduly.js', import.meta.url), 'utf8');
  assert.match(mod, /modulStoczni/);
  // obraz nie czyta gry: bez importów src/game, src/gra i bez window / document
  const obraz = readFileSync(new URL('../src/3d/ringStocznia/klockiStoczni3D.js', import.meta.url), 'utf8');
  assert.ok(!/from '\.\.\/\.\.\/(game|gra)\//.test(obraz) && !/\bwindow\b|\bdocument\b/.test(obraz.replace(/\/\/.*$/gm, '')));
  // czysty układ: bez three
  const czysty = readFileSync(new URL('../src/game/ringStocznia/ukladStoczni.js', import.meta.url), 'utf8');
  assert.ok(!/from 'three/.test(czysty) && !/\bwindow\b|\bdocument\b/.test(czysty.replace(/\/\/.*$/gm, '')));
});

test('obraz: dwie partie (bryły, pola), dane instancji ze środka łuku, rozgrzewka przed odsłonięciem, WGSL w Node', async () => {
  globalThis.window = globalThis.window || {};
  globalThis.document = globalThis.document ?? { createElement: () => ({ width: 0, height: 0, getContext: () => null }) };
  const THREE = await import('three/webgpu');
  const { Core3D } = await import('../src/3d/core3d.js');
  const { KlockiStoczni3D, daneInstancji, STRIDE_STOCZNI } = await import('../src/3d/ringStocznia/klockiStoczni3D.js');
  const { we } = wejscieTestowe();
  const u = ukladStoczni(we);
  const d = daneInstancji(u.bryly, u.ruchome, u.poczatek);
  assert.equal(d.count, u.bryly.length + u.ruchome.length);
  let maks = 0;
  for (let i = 0; i < u.bryly.length; i++) maks = Math.max(maks, Math.abs(d.data[i * STRIDE_STOCZNI]), Math.abs(d.data[i * STRIDE_STOCZNI + 1]));
  assert.ok(maks < 30000, `dane względem początku łuku (max ${maks.toFixed(0)} j.) — bez milionów we float32`);
  Core3D.isInitialized = true;
  Core3D.scene = new THREE.Scene();
  const warm = [], kroki = [];
  let rozgrzane = null;
  Core3D.warmup = { add: (e) => { warm.push(e); return { promise: new Promise((ok) => { rozgrzane = ok; }) }; } };
  Core3D.addFxStep = (s) => { kroki.push(s); return s; };
  Core3D.frameNowMs = () => 12345;
  const obraz = new KlockiStoczni3D(u, { kierunekSlonca: new THREE.Vector3(0, 0, 1) });
  assert.equal(obraz.dodaj(), true);
  assert.equal(obraz.siatki.length, 2);
  assert.equal(warm.length, 1);
  assert.equal(warm[0].ortho, false);
  assert.ok(obraz.siatki.every((m) => !m.visible && m.layers.mask === 1 && !m.isInstancedMesh));
  assert.equal(obraz.grupa.position.x, u.poczatek.x);
  kroki[0].update();
  assert.ok(Math.abs(obraz.U.czas.value - 12.345) < 1e-9);
  rozgrzane(); await new Promise((ok) => setTimeout(ok, 0));
  assert.ok(obraz.siatki.every((m) => m.visible), 'odsłonięte po rozgrzewce');
  // WGSL obu materiałów (Node, bez GPU): ≤ 3 bufory wierzchołków, emisja HDR, mieszanie addytywne pól
  const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } };
  const renderer = new THREE.WebGPURenderer({ canvas });
  renderer.hasFeature = () => false;
  for (const siatka of obraz.siatki) {
    const b = renderer.backend.createNodeBuilder(siatka, renderer);
    b.material = siatka.material; b.scene = Core3D.scene; b.camera = new THREE.PerspectiveCamera(); b.context.material = siatka.material;
    b.build();
    assert.match(b.vertexShader, /fn main/);
    assert.match(b.fragmentShader, /fn main/);
    const wejscia = ((b.vertexShader.match(/fn main\s*\(([\s\S]*?)\)\s*->/) || ['', ''])[1].match(/@location\( ?\d+ ?\)/g) || []).length;
    assert.ok(wejscia <= 6, `${wejscia} atrybutów wierzchołka`);
  }
  assert.equal(obraz.siatki[1].material.depthWrite, false);
  assert.equal(obraz.siatki[1].material.blendSrc, THREE.OneFactor);
  obraz.dispose();
  const C = ukladStoczni(wejscieTestowe('C').we);
  const hala = new KlockiStoczni3D(C);
  hala.dodaj();
  assert.equal(hala.siatki.length, 5);
  const K = C.droga.korpus, kadlub = hala.siatki.find(m => m.name === 'RingStocznia:korpus');
  assert.equal(kadlub.geometry.index.count, K.n * K.profil.length * 6);
  assert.equal(kadlub.geometry.getAttribute('color').itemSize, 4);
  const norm = kadlub.geometry.getAttribute('normal');
  for (let i = 0; i < norm.count; i++) {
    assert.ok(Math.abs(Math.hypot(norm.getX(i), norm.getY(i), norm.getZ(i)) - 1) < 1e-5);
  }
  assert.ok(norm.getZ(4) > 0.99 && norm.getZ(K.profil.findIndex(p => p[1] === C.droga.przekroj.spod) * 4) < -0.99);
  assert.equal(hala.siatki[0].material, hala.dach.material);
  assert.equal(hala.stats.instancjeBryl + hala.stats.instancjePol + hala.stats.instancjeDachu, C.bryly.length + C.droga.bryly.length + C.ruchome.length);
  const { start, srodek, bramy } = C.punkty;
  hala.przekroj(start.x, start.y, 0, 6000);
  assert.ok(!hala.dach.visible, 'rozgrzewka');
  rozgrzane(); await Promise.resolve();
  hala.przekroj(start.x, start.y, 0, 6000);
  assert.ok(hala.dach.visible);
  hala.przekroj(bramy[2].x, bramy[2].y, 0, 6000);
  assert.ok(!hala.dach.visible, 'odsłonięty korytarz C03');
  hala.przekroj(srodek.x, srodek.y, 0, 6000);
  assert.ok(!hala.dach.visible, 'widok z góry');
  hala.przekroj(srodek.x, srodek.y, 0, 890);
  assert.ok(hala.dach.visible, 'widok zza rufy');
  hala.dispose();
});
