// Stocznia ringu z klocków (próba układu w nowej grze, 2026-12-14): czysty układ `src/game/ringStocznia/ukladStoczni.js`,
// wejście z ringu Ziemi (`src/gra/stocznia/stanStoczni.js`), dane instancji i WGSL obrazu (`src/3d/ringStocznia/`).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ukladStoczni, wymiaryStoczni, lukBryly, planBryly, ATLAS, WARIANTY_STOCZNI } from '../src/game/ringStocznia/ukladStoczni.js';
import { wejscieStoczni, PRZELACZNIK_STOCZNI, MARGINES_STOCZNI, wariantStoczni } from '../src/gra/stocznia/stanStoczni.js';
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

test('przełącznik w grze: domyślnie wyłączony, przeładowanie; moduł obrazu tylko z importu dynamicznego', () => {
  const R = utworzRejestr({ magazyn: null, adres: '' });
  assert.equal(R.dodaj(PRZELACZNIK_STOCZNI), 'wylaczona');
  assert.equal(PRZELACZNIK_STOCZNI.tryb, 'przeladuj');
  // cztery opcje; zapamiętana dotąd „włączona” = układ A
  assert.deepEqual(PRZELACZNIK_STOCZNI.opcje.map((o) => o.wartosc), ['wylaczona', 'wlaczona', 'A2', 'B']);
  assert.deepEqual(PRZELACZNIK_STOCZNI.opcje.map((o) => wariantStoczni(o.wartosc)), [null, 'A', 'A2', 'B']);
  const zapis = { getItem: () => JSON.stringify({ stoczniaKlocki: 'wlaczona' }), setItem() {} };
  assert.equal(wariantStoczni(utworzRejestr({ magazyn: zapis }).dodaj(PRZELACZNIK_STOCZNI)), 'A');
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
});
