// MIARA KADRU: przepuszcza okręt po torze lotu przez PRAWDZIWE `krokKamery` i mówi liczbami, jaki jest kadr. Bez karty, bez Chrome, bez zegara ściany.
//
// Klatka idzie w tej kolejności co w grze (`start.js`): kadr bitwy (`modulKadru.przedKrokiem`), stan toru i doku, `krokKamery`, na końcu kadr doku.
import { krokKamery, rzutNaEkran, ustawZblizenie, utworzKamere } from '../../src/gra/kamera.js';
import { utworzKadrRingu } from '../../src/gra/stocznia/kadrRingu.js';
import { modulKadru } from '../../src/gra/kadr/modul.js';
import { kadrStartuToru, utworzKadrToru } from '../../src/gra/tor/kadrToru.js';
import { krokPedu, utworzPed } from '../../src/gra/tor/pedToru.js';
import { kadrDoku, krokKadruDoku, utworzKadrDoku } from '../../src/gra/dok/stanDoku.js';
import { macierzToru } from '../../src/okrety-szkielet/naped/torPrzechyl.js';
import { SKRAJNIA_TORU } from '../../src/game/tor21/trasa21.js';
import { HZ, KOL, OKRETY, SCENY, TOR, naObwodzieToru, torSceny } from './sceny.mjs';
import { POWODY, obok, ustawWroga, wKadrze, wrogJakoMiejsce } from './miejsca.mjs';
import { PROGI } from './progi.mjs';

const DEG = 180 / Math.PI, zawin = (a) => Math.atan2(Math.sin(a), Math.cos(a)), { min, max, abs, sqrt, hypot } = Math;
/** Kolumny zapisu klatki. */
export const Z = Object.freeze(Object.fromEntries(['t', 's', 'bok', 'z', 'kurs', 'v', 'okoX', 'okoY', 'okoZ', 'px', 'py', 'pz', 'gx', 'gy', 'gz', 'fov', 'odl', 'x', 'y', 'x0', 'y0', 'x1', 'y1', 'droga', 'drogaPx', 'zakryta', 'wyjscie', 'lot', 'oko', 'blisko', 'koD', 'wej', 'okoGry', 'bliskoGry', 'statek'].map((n, i) => [n, i])));
export const KOLUMN = Object.keys(Z).length;
export const POMIARY_NA_S = 5;      // miejsca i linie wzroku tyle razy na sekundę

/** Okręt innego modelu w świecie walki: tyle, ile czyta kadr bitwy. */
const okretWalki = (id, klucz, strona, dl, promien) => ({ id, strona, dzialajacy: true, aiStan: { wl: true, tryb: 0 }, d: { klucz, promien, obrys: { x0: -dl / 2, x1: dl / 2, y0: -dl * .18, y1: dl * .18, z0: -120, z1: 200 } }, model: { bodies: [{ pos: { x: 0, y: 0, z: 0 }, vel: { x: 0, y: 0, z: 0 } }] }, walka: { def: [] } });

/** Wypukła otoczka punktów ekranu → wielokąt [x, y, …]. */
function otoczka(P) {
  P.sort((a, b) => a[0] - b[0] || a[1] - b[1]); const kr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), w = [];
  for (const p of P) { while (w.length > 1 && kr(w[w.length - 2], w[w.length - 1], p) <= 0) w.pop(); w.push(p); }
  const n = w.length + 1; for (let i = P.length - 2; i >= 0; i--) { while (w.length >= n && kr(w[w.length - 2], w[w.length - 1], P[i]) <= 0) w.pop(); w.push(P[i]); }
  w.pop(); return w;
}
const wWielokacie = (W, x, y) => { let w = false; for (let i = 0, j = W.length - 1; i < W.length; j = i++) if ((W[i][1] > y) !== (W[j][1] > y) && x < (W[j][0] - W[i][0]) * (y - W[i][1]) / (W[j][1] - W[i][1]) + W[i][0]) w = !w; return w; };

/**
 * Jeden przebieg sceny. `mury`, `miejsca` — z `mury.mjs` i `miejsca.mjs`; `sterownik` — z `warianty.mjs`; `lekko` — bez miejsc i linii wzroku (drugi przebieg
 * do porównania liczby klatek). → { Z: tablica, n, fps, miejsca: [...], kadry: [...] }
 */
export function przebieg(R, id, { fps = 60, W = 1920, H = 1080, mury, miejsca = [], sterownik = null, wariant = 'wylaczony', lekko = false, klatki = 6, przeswitGry = null } = {}) {
  const S = SCENY[id], tor = torSceny(R, id), naTorze = !!tor.tor, O = OKRETY[S.okret ?? 'atlas'], dt = 1 / fps, n = Math.floor(tor.czas * fps) + 1, w = new Float64Array(n * KOLUMN), u = R.u, k = utworzKamere(W, H), r = k.ring = utworzKadrRingu(R.uklad, 'auto');
  ustawZblizenie(k, O.dl, O.wierzch); const K = r.tor = utworzKadrToru(R.trasa, { dl: O.dl, nad: 0 }), D = r.obsluga = utworzKadrDoku(), P = utworzPed(); K.ped = P; if (naTorze) k.zoom = k.zoomCel = H / kadrStartuToru(O.dl);
  const gracz = okretWalki(1, 'atlas', 'gracz', O.dl, O.dl / 2), wrog = S.walka ? okretWalki(2, 'bellator', 'wrog', 1550, 780) : null, Mw = wrog ? wrogJakoMiejsce(1550) : null, rama = { pos: [0, 0, 0], R: new Float64Array(9) }, ramaW = { pos: [0, 0, 0], R: new Float64Array(9) };
  const okrety = wrog ? [gracz, wrog] : [gracz], namiar = wrog ? { id: 'okret-2', x: 0, y: 0, z: 0, radius: 780, dlugosc: 1550, _ok: wrog } : null, grupy = [{ zywe: 1, zasieg: 14000 }];
  const ctx = { kam: k, u, uklad: R.mapa, S: { mysz: { x: W / 2, y: H / 2, lewy: false, prawy: false, srodek: false }, pauza: false }, okno: { W, H }, fiz: { gracz, okrety, napedStan: null, czas: 0, torStan: null, dokStan: null }, celeWalki: null, przelaczniki: { ma: () => false, wartosc: () => null, dodaj: (p) => p.domyslna },
    okr3d: { obrazGracza: () => ({ rama }), obrazOkretu: () => ({ rama: ramaW }) }, hak: { interfejs: { celNamiaru: () => namiar, strefyUi: () => null }, walka: { grupy: () => grupy } }, zglos() {} };
  const t = { teraz: 0, dtK: dt, dtGry: dt, alpha: 1, cam: null, wej: {} }, we = { dt, u, poza: rama.pos, R: rama.R, v: [0, 0], kule: null }, p = {}, q = {}, l = {}, E = { x: 0, y: 0, glebia: 0, przed: false }, G = {}, ILE = naTorze ? TOR.ILE : KOL.ILE, T = tor.T;
  sterownik?.wlacz(k, ctx, wariant); let zoomDoku = null, faza = null, kosztNs = 0;
  const co = max(1, Math.round(fps / POMIARY_NA_S)), wyniki = miejsca.concat(Mw ? [Mw] : []).map((m) => ({ m, klatki: [] })), kadry = [], naKadr = new Set(Array.from({ length: klatki }, (_, i) => Math.round((i + .5) / klatki * (n - 1) / co) * co)), stanToru = { s: 0, v: 0, a: 0, trzyma: true, hamuje: false }, spis = [];

  for (let i = 0; i < n; i++) {
    const f = i / fps * HZ, a = min(tor.n - 1, Math.floor(f)), b = min(tor.n - 1, a + 1), e = f - a, j = a * ILE, jj = b * ILE, z = i * KOLUMN, L = (c) => T[j + c] + (T[jj + c] - T[j + c]) * e;
    let s, bok, psi, v, bity = 1;
    if (naTorze) {
      p.x = L(TOR.x) + R.S.x; p.y = L(TOR.y) + R.S.y; p.z = L(TOR.z); p.kurs = T[j + TOR.kurs] + zawin(T[jj + TOR.kurs] - T[j + TOR.kurs]) * e; p.kat = L(TOR.kat); p.przechyl = L(TOR.przechyl); rama.R.set(macierzToru(p)); v = L(TOR.v);
      const trzyma = T[j + TOR.trzyma] === 1; stanToru.s = T[j]; stanToru.v = v; stanToru.a = T[j + TOR.a]; stanToru.trzyma = trzyma; stanToru.hamuje = stanToru.a < -6000; K.trzyma = trzyma; K.uchwyt = L(TOR.uchwyt); K.droga = trzyma ? T[j] : NaN; ctx.fiz.torStan = stanToru; krokPedu(P, stanToru, R.trasa, dt);
      R.naLuk(p.x, p.y, l); s = l.s; bok = l.bok; psi = p.kurs; we.v[0] = v * Math.cos(p.kurs); we.v[1] = v * Math.sin(p.kurs);
    } else {
      s = L(KOL.s); bok = L(KOL.bok); psi = L(KOL.psi); R.naScene(s, bok, L(KOL.z), p); const lotu = p.kurs; p.kurs += psi; p.kat = p.przechyl = 0; const c = Math.cos(p.kurs), d = Math.sin(p.kurs); rama.R.set([c, -d, 0, d, c, 0, 0, 0, 1]);
      const cl = Math.cos(lotu), sl = Math.sin(lotu), vs = L(KOL.vs), vb = L(KOL.vb); we.v[0] = vs * cl - vb * sl; we.v[1] = vs * sl + vb * cl; v = hypot(vs, vb, L(KOL.vz)); bity = T[j + KOL.wej];
    }
    rama.pos[0] = p.x - u.X; rama.pos[1] = p.y - u.Y; rama.pos[2] = p.z; const b0 = gracz.model.bodies[0]; b0.pos.x = rama.pos[0]; b0.pos.y = rama.pos[1]; b0.pos.z = p.z; b0.vel.x = we.v[0]; b0.vel.y = we.v[1];
    if (wrog) { const zz = L(KOL.wz); R.naScene(L(KOL.ws), L(KOL.wb), zz, q); ramaW.pos[0] = q.x - u.X; ramaW.pos[1] = q.y - u.Y; ramaW.pos[2] = zz; wrog.model.bodies[0].pos = { x: ramaW.pos[0], y: ramaW.pos[1], z: zz }; namiar.x = q.x; namiar.y = -q.y; namiar.z = zz; ustawWroga(Mw, q.x, q.y, zz, q.kurs + L(KOL.wpsi)); }
    if (i === 0) { r.start = { x: p.x, y: p.y }; k.powrotT = -1; }      // pierwsza klatka od razu w kadrze, jak po F9
    t.teraz = i * dt * 1000; ctx.fiz.czas = i * dt; const wej = t.wej; wej.naprzod = !!(bity & 1); wej.wstecz = !!(bity & 2); wej.lewo = !!(bity & 4); wej.prawo = !!(bity & 8); wej.bokL = !!(bity & 16); wej.bokP = false; ctx.S.mysz.lewy = !!(bity & 32); if (wrog) { ctx.S.mysz.x = W / 2; ctx.S.mysz.y = H * .45; }
    if (wrog || S.walka) modulKadru.przedKrokiem(ctx, t); sterownik?.przed(ctx, t);
    const t0 = process.hrtime.bigint(), c = krokKamery(k, we); kosztNs += Number(process.hrtime.bigint() - t0); t.cam = c; sterownik?.po(ctx, t);
    if (tor.dok) {
      const fz = tor.dok(a), st = fz ? { faza: fz, strona: 1 } : null; ctx.fiz.dokStan = st;
      if (fz !== faza) { faza = fz; if (fz === 'osiada') { zoomDoku = k.zoomCel; k.zoomCel = H / (kadrDoku(O.dl) / .71); } if (!fz && zoomDoku) k.zoomCel = zoomDoku; }
      krokKadruDoku(D, st, R.doki[0].kat, O.dl, dt);
    }
    // ── zapis klatki ──
    const F = c.przod, U = c.gora, A = c.position, okoS = R.naLuk(A.x, A.y, l);
    w[z + Z.t] = i * dt; w[z + Z.s] = s; w[z + Z.bok] = bok; w[z + Z.z] = p.z; w[z + Z.kurs] = p.kurs; w[z + Z.v] = v; w[z + Z.okoX] = A.x - p.x; w[z + Z.okoY] = A.y - p.y; w[z + Z.okoZ] = A.z - p.z; w[z + Z.px] = F[0]; w[z + Z.py] = F[1]; w[z + Z.pz] = F[2]; w[z + Z.gx] = U[0]; w[z + Z.gy] = U[1]; w[z + Z.gz] = U[2];
    w[z + Z.fov] = c.fov; w[z + Z.odl] = c.odleglosc; w[z + Z.wej] = bity; rzutNaEkran(c, p.x, p.y, p.z, E); w[z + Z.x] = E.x / W; w[z + Z.y] = E.y / H;
    if (lekko) continue;
    // sylwetka na ekranie
    const RR = rama.R, pkt = [], krok = O.dl / 12; let x0 = 9, x1 = -9, y0 = 9, y1 = -9;
    for (let m = 0; m < 12; m++) { const [sz, dol, gora] = O.sylwetka[m]; for (let h = 0; h < 6; h++) { const ax = O.tyl + (m + (m === 0 ? 0 : m === 11 ? 1 : .5)) * krok, ay = (h < 2 ? 1 : .45) * (h % 2 ? -sz : sz), az = h < 2 ? 0 : h < 4 ? gora : dol; rzutNaEkran(c, p.x + RR[0] * ax + RR[1] * ay + RR[2] * az, p.y + RR[3] * ax + RR[4] * ay + RR[5] * az, p.z + RR[6] * ax + RR[7] * ay + RR[8] * az, E); if (!E.przed) continue; const X = E.x / W, Y = E.y / H; pkt.push([X, Y]); x0 = min(x0, X); x1 = max(x1, X); y0 = min(y0, Y); y1 = max(y1, Y); } }
    w[z + Z.x0] = x0; w[z + Z.x1] = x1; w[z + Z.y0] = y0; w[z + Z.y1] = y1; const Wk = pkt.length > 2 ? otoczka(pkt) : [];
    // odstęp oka i rogów bliskiej płaszczyzny
    let ok, bl; const ty = Math.tan(c.fov / 2 / DEG) * c.near, tx = ty * c.aspect, szyna = naTorze && K.trzyma && (naObwodzieToru(T[j]) || T[j] > R.trasa.sA + 4500);
    const rogi = [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([e1, e2]) => [0, 1, 2].map((m) => [A.x, A.y, A.z][m] + F[m] * c.near + c.prawo[m] * tx * e1 + U[m] * ty * e2));
    if (szyna) { const rog = T[j] > R.trasa.sB && !naObwodzieToru(T[j]) ? ROGI_W_TUNELU : ROGI_NA_TORZE; ok = bl = wSkrajni(R, T[j], A.x - R.S.x, A.y - R.S.y, A.z, G, SKRAJNIA_TORU.gora); for (const [x, y, zz] of rogi) bl = min(bl, wSkrajni(R, T[j], x - R.S.x, y - R.S.y, zz, G, rog)); w[z + Z.koD] = dopisz(spis, 'skrajnia toru'); }
    else { ok = mury.odstep(A.x, A.y, A.z); let nazwa = mury.co; bl = ok; for (const [x, y, zz] of rogi) { const d = mury.odstep(x, y, zz); if (d < bl) { bl = d; nazwa = mury.co; } } w[z + Z.koD] = dopisz(spis, nazwa); }
    w[z + Z.oko] = ok; w[z + Z.blisko] = bl; w[z + Z.okoGry] = w[z + Z.bliskoGry] = NaN;
    if (przeswitGry && !szyna) { R.naLuk(A.x, A.y, l); let d = w[z + Z.okoGry] = przeswitGry.oka(l.s, l.bok, A.z); for (const [x, y, zz] of rogi) { R.naLuk(x, y, l); d = min(d, przeswitGry.oka(l.s, l.bok, zz)); } w[z + Z.bliskoGry] = d; }
    w[z + Z.statek] = i % co ? w[z - KOLUMN + Z.statek] : szyna || mury.widac(A.x, A.y, A.z, p.x, p.y, p.z + O.wierzch * .6, O.dl * .3) ? 1 : 0;
    // droga: dokąd widać lot wzdłuż dziobu i wzdłuż prawdziwego toru
    const vd = max(150, naTorze ? 500 : v), dx = RR[0], dy = RR[3], dz = RR[6], nos = O.przod, linia = i % co === 0 && !(naTorze && K.trzyma); let drS = 0, drPx = 0, zak = 0, ileZ = 0, wyjscie = NaN; rzutNaEkran(c, p.x + dx * nos, p.y + dy * nos, p.z + dz * nos, E); const nx = E.x, ny = E.y; let mur = false;
    for (let m = 1; m <= 24; m++) {
      const tt = m * .5, dd = nos + vd * tt; let X, Y, Zz; if (naTorze) { const jt = min(tor.n - 1, a + Math.round(tt * HZ)) * ILE; X = T[jt + TOR.x] + R.S.x; Y = T[jt + TOR.y] + R.S.y; Zz = T[jt + TOR.z]; } else { X = p.x + dx * dd; Y = p.y + dy * dd; Zz = p.z; }
      if (mur || (linia && mury.odstep(X, Y, Zz, true) < 0)) { mur = true; if (m === 1) drS = 12; break; }      // dalej jest ściana: droga się tu kończy, a nie ginie z kadru
      rzutNaEkran(c, X, Y, Zz, E); if (!E.przed || E.x < 0 || E.x > W || E.y < 0 || E.y > H) break;
      if (linia && !mury.widac(A.x, A.y, A.z, X, Y, Zz, 60)) break;
      const kryje = E.glebia > c.odleglosc * .9 && wWielokacie(Wk, E.x / W, E.y / H); if (tt <= 6) { ileZ++; if (kryje) zak++; } if (!kryje && Number.isNaN(wyjscie)) wyjscie = tt; drS = tt; drPx = max(drPx, hypot(E.x - nx, E.y - ny));
    }
    if (mur) drS = 12; if (naTorze && a > tor.n - 6.5 * HZ) drS = drPx = NaN; w[z + Z.droga] = drS; w[z + Z.drogaPx] = drPx * 1080 / H; w[z + Z.zakryta] = ileZ && Number.isFinite(drS) ? zak / ileZ : 0; w[z + Z.wyjscie] = wyjscie;
    // prawdziwy tor lotu: gdzie okręt będzie za 1…6 s
    let lt = 0; for (let m = 1; m <= 6; m++) { const jt = min(tor.n - 1, a + m * HZ) * ILE; let X, Y, Zz; if (naTorze) { X = T[jt + TOR.x] + R.S.x; Y = T[jt + TOR.y] + R.S.y; Zz = T[jt + TOR.z]; } else { R.naScene(T[jt], T[jt + 1], T[jt + 2], q); X = q.x; Y = q.y; Zz = T[jt + 2]; } rzutNaEkran(c, X, Y, Zz, E); if (E.przed && E.x >= 0 && E.x <= W && E.y >= 0 && E.y <= H) lt = m; else break; } w[z + Z.lot] = lt;
    if (i % co) continue;
    // ── miejsca ──
    const naTej = []; for (const o of wyniki) {
      const od = obok(o.m, p.x, p.y, p.z, RR[0], RR[3]); if (!Number.isFinite(od)) continue;
      const g = wKadrze(c, o.m, mury, {}), ile = { t: i * dt, d: od, ...g, obrot: 0 };
      if (!g.jest) ile.obrot = dalobySie(c, p, o.m, mury);
      o.klatki.push(ile); naTej.push({ id: o.m.id, nazwa: o.m.nazwa, waga: o.m.waga, ...g });
    }
    if (naKadr.has(i)) kadry.push(szkicKadru(R, c, p, s, Wk, i * dt, wyniki, naTej, mury, naTorze && K.trzyma ? stanToru.s : null));
  }
  return { id, fps, W, H, Z: w, n, spis, miejsca: wyniki.filter((o) => o.klatki.length), kadry, kosztUs: kosztNs / 1000 / n, O, naTorze };
}
const dopisz = (spis, n) => { let i = spis.indexOf(n); if (i < 0) i = spis.push(n) - 1; return i; };

/** Górne rogi bliskiej płaszczyzny mogą wystawać ponad skrajnię oka: strop tunelu z lampami jest na 735 m, łuki otwartego toru stoją wyżej (`KAMERA_TORU`). */
const ROGI_W_TUNELU = 745, ROGI_NA_TORZE = 860;
/** [m] odstęp od skrajni toru w jej własnym miejscu i ramie (na obwodzie położonej na burtę). */
function wSkrajni(R, s0, x, y, z, G, gora) {
  let s = s0 - 3000; if (naObwodzieToru(s0)) s = max(s, 1e8);
  for (let i = 0; i < 4; i++) { R.trasa.poza(s, 0, 0, G); const c = Math.cos(G.kat); s += (x - G.x) * Math.cos(G.kurs) * c + (y - G.y) * Math.sin(G.kurs) * c + (z - G.z) * Math.sin(G.kat); if (naObwodzieToru(s0)) s = max(s, 1e8); }
  R.trasa.poza(s, 0, 0, G); const M = macierzToru(G), dx = x - G.x, dy = y - G.y, dz = z - G.z, b = dx * M[1] + dy * M[4] + dz * M[7], g = dx * M[2] + dy * M[5] + dz * M[8]; return min(SKRAJNIA_TORU.bok - abs(b), g - SKRAJNIA_TORU.dol, gora - g);
}

/** Najmniejszy obrót kamery wokół okrętu [°], który wprowadziłby miejsce w kadr; 0 — do 25° nic nie pomaga. */
const K2 = { position: { x: 0, y: 0, z: 0 }, przod: [0, 0, 0], prawo: [0, 0, 0], gora: [0, 0, 0] };
function dalobySie(c, p, m, mury) {
  const w = {};
  for (let a = 5; a <= PROGI.wychylenie; a += 5) for (const e of [1, -1]) {
    const k = Math.cos(a * e / DEG), s = Math.sin(a * e / DEG), ob = (v, o) => { o[0] = v[0] * k - v[1] * s; o[1] = v[0] * s + v[1] * k; o[2] = v[2]; }; const dx = c.position.x - p.x, dy = c.position.y - p.y;
    Object.assign(K2, { fov: c.fov, aspect: c.aspect, viewW: c.viewW, viewH: c.viewH, near: c.near }); K2.position.x = p.x + dx * k - dy * s; K2.position.y = p.y + dx * s + dy * k; K2.position.z = c.position.z; ob(c.przod, K2.przod); ob(c.prawo, K2.prawo); ob(c.gora, K2.gora);
    if (!wKadrze(K2, m, null, w).jest) continue; if (mury.odstep(K2.position.x, K2.position.y, K2.position.z) < 0) continue; if (wKadrze(K2, m, mury, w).jest) return a * e;
  }
  return 0;
}

/** Rysunek tego, co widzi gracz: linie kanału i tarasu, obrys okrętu, obrysy miejsc. Ułamki kadru. */
function szkicKadru(R, c, p, s0, sylwetka, t, wyniki, naTej, mury, sToru) {
  const E = { x: 0, y: 0, glebia: 0, przed: false }, q = {}, linie = [], W = c.viewW, H = c.viewH;
  const linia = (rodzaj, f) => { let w = []; for (let i = -10; i <= 80; i++) { f(i, q); rzutNaEkran(c, q.x, q.y, q.z, E); const jest = E.przed && abs(E.x - W / 2) < 3 * W && abs(E.y - H / 2) < 3 * H; if (jest) w.push([+(E.x / W).toFixed(4), +(E.y / H).toFixed(4)]); if (!jest || i === 80) { if (w.length > 1) linie.push({ rodzaj, p: w }); w = []; } } };
  if (sToru !== null) for (const [b, z] of [[-1000, -450], [1000, -450], [1000, 700], [-1000, 700]]) linia('tor', (i, q) => { const G = R.trasa.poza(sToru + i * 500, b, z, {}); q.x = G.x + R.S.x; q.y = G.y + R.S.y; q.z = G.z; });
  else if (!(R.o.przerwa && s0 > R.trasa.sA && s0 < R.trasa.sB)) for (const [rodzaj, b, z] of [['kanal', -1540, -712], ['kanal', 1540, -712], ['kanal', -1180, -2700], ['kanal', 1180, -2700], ['taras', -2160, -419], ['taras', -10900, -419], ['nabrzeze', 1540, 800], ['nabrzeze', 8230, 800]]) linia(rodzaj, (i, q) => R.naScene(s0 + i * 500, b, z, q));
  const miejsca = []; for (const g of naTej) { const m = wyniki.find((o) => o.m.id === g.id).m, P = []; for (let i = 0; i < m.n; i++) { rzutNaEkran(c, m.P[3 * i], m.P[3 * i + 1], m.P[3 * i + 2], E); if (E.przed && abs(E.x - W / 2) < 2 * W && abs(E.y - H / 2) < 2 * H) P.push([+(E.x / W).toFixed(4), +(E.y / H).toFixed(4)]); } if (P.length) miejsca.push({ id: g.id, nazwa: g.nazwa, waga: g.waga, jest: g.jest, wys: +g.wys.toFixed(3), powod: g.jest ? '' : POWODY[g.powod], p: P.length > 2 ? otoczka(P) : P }); }
  return { t: +t.toFixed(2), linie, okret: sylwetka.map((v) => v.map((x) => +x.toFixed(4))), miejsca };
}

// ─────────────────────────────────────────────────────────────────────────────────────────────── liczby
const kol = (B, c, i) => B.Z[i * KOLUMN + c], procent = (L, p) => { const s = [...L].filter(Number.isFinite).sort((a, b) => a - b); return s.length ? s[min(s.length - 1, Math.floor(p * s.length))] : NaN; }, r1 = (x, d = 1) => (Number.isFinite(x) ? +x.toFixed(d) : null);

/** Tempo obrotu kamery i okrętu co klatkę: { az, wAz, wKat, wOdl, kurs, wKurs, skret } [°, °/s, 1/s]; `wAz` na obwodzie to obrót całej kamery. */
export function tempa(B) {
  const n = B.n, f = B.fps, az = new Float64Array(n), wAz = new Float64Array(n), wKat = new Float64Array(n), wOdl = new Float64Array(n), wKurs = new Float64Array(n), skret = new Float64Array(n), okno = Math.round(PROGI.oknoSkretu * f);
  for (let i = 0; i < n; i++) {
    const a = Math.atan2(kol(B, Z.py, i), kol(B, Z.px, i)); az[i] = i ? az[i - 1] + zawin(a - az[i - 1] / DEG) * DEG : a * DEG; if (!i) continue;
    wAz[i] = (az[i] - az[i - 1]) * f; wKat[i] = (Math.asin(max(-1, min(1, kol(B, Z.pz, i)))) - Math.asin(max(-1, min(1, kol(B, Z.pz, i - 1))))) * DEG * f; wOdl[i] = Math.log(kol(B, Z.odl, i) / kol(B, Z.odl, i - 1)) * f; wKurs[i] = zawin(kol(B, Z.kurs, i) - kol(B, Z.kurs, i - 1)) * DEG * f;
  }
  if (n > 1) wKurs[0] = wKurs[1];
  for (let i = 0; i < n; i++) { let m = 0; for (let j = max(0, i - okno); j <= i; j++) m = max(m, abs(wKurs[j])); skret[i] = m; }
  return { az, wAz, wKat, wOdl, wKurs, skret };
}

/** Zmiany kierunku obrotu: przejścia między „wyraźnie w lewo” a „wyraźnie w prawo”. */
export function zmianyKierunku(w, prog = PROGI.progZmiany) { let k = 0, ile = 0; for (const v of w) { const s = v > prog ? 1 : v < -prog ? -1 : 0; if (!s) continue; if (k && s !== k) ile++; k = s; } return ile; }

/**
 * Liczby sceny. `B` — przebieg 60 kl./s, `B240` — ten sam wariant przy 240, `baza` — przebieg bez reżysera na tym samym torze (null: to on sam).
 * `od` [s] — początek pomiaru.
 */
export function podsumuj(B, { B240 = null, baza = null, od = .5 } = {}) {
  const n = B.n, f = B.fps, i0 = Math.ceil(od * f), czas = (n - i0) / f, Q = tempa(B), w = [], P = PROGI, okr = [], zak = [], dr = [], dpx = [], lot = [], wys = [], odch = [], ps = PROGI.pole;
  let poza = 0, wystaje = 0, bezDrogi = 0, ponad = 0, ponadT = 0, wMaks = 0, wT = 0, przys = 0, przysT = 0, kat = 0, odl = 0, skok = 0, skokT = 0, oko = Infinity, blisko = Infinity, gdzie = null, wSciana = 0, malo = 0, tylem = 0, katT = 0, odlT = 0, zaslon = 0, okoGry = Infinity, bliskoGry = Infinity, gdzieGry = null, spor = 0, sporT = 0, wzm = 0;
  const wGladkie = new Float64Array(n), okno = max(1, Math.round(f / 20)), skok15 = Math.round(f * .15);      // przyspieszenie z 0,15 s: zmiana tempa o 2°/s z klatki na klatkę to jeszcze nie szarpnięcie
  for (let i = 0; i < n; i++) { let s = 0, m = 0; for (let j = max(1, i - okno + 1); j <= i; j++) { s += Q.wAz[j]; m++; } wGladkie[i] = m ? s / m : 0; }
  for (let i = i0; i < n; i++) {
    const x = kol(B, Z.x, i), y = kol(B, Z.y, i); okr.push([x, y]); wys.push(kol(B, Z.y1, i) - kol(B, Z.y0, i));
    if (x < ps.x0 || x > ps.x1 || y < ps.y0 || y > ps.y1) poza++; if (kol(B, Z.x0, i) < P.margines || kol(B, Z.x1, i) > 1 - P.margines || kol(B, Z.y0, i) < P.margines || kol(B, Z.y1, i) > 1 - P.margines) wystaje++;
    dr.push(kol(B, Z.droga, i)); dpx.push(kol(B, Z.drogaPx, i)); zak.push(kol(B, Z.zakryta, i)); lot.push(kol(B, Z.lot, i)); if (kol(B, Z.droga, i) < min(P.droga, P.drogaDo / max(150, kol(B, Z.v, i)))) bezDrogi++; if (kol(B, Z.statek, i) === 0) zaslon++; if (Q.skret[i] > 4) wzm = max(wzm, abs(Q.wAz[i]) / Q.skret[i]);
    const dod = abs(Q.wAz[i]) - Q.skret[i]; if (dod > ponad) { ponad = dod; ponadT = i / f; } if (abs(Q.wAz[i]) > wMaks) { wMaks = abs(Q.wAz[i]); wT = i / f; }
    const ac = i > i0 + skok15 ? abs(wGladkie[i] - wGladkie[i - skok15]) * f / skok15 : 0, as = i > i0 + skok15 ? abs(Q.wKurs[i] - Q.wKurs[i - skok15]) * f / skok15 : 0; if (ac - as > przys) { przys = ac - as; przysT = i / f; }
    if (abs(Q.wKat[i]) > kat) { kat = abs(Q.wKat[i]); katT = i / f; } if (abs(Q.wOdl[i]) > odl) { odl = abs(Q.wOdl[i]); odlT = i / f; } if (i > i0) { const s = hypot(x - kol(B, Z.x, i - 1), (y - kol(B, Z.y, i - 1)) / B.W * B.H) * B.W * 1080 / B.H; if (s > skok) { skok = s; skokT = i / f; } }
    odch.push(abs(zawin(Q.az[i] / DEG - kol(B, Z.kurs, i))) * DEG); if (odch[odch.length - 1] > 90) tylem++;
    const o = kol(B, Z.oko, i), b = kol(B, Z.blisko, i); oko = min(oko, o); if (b < blisko) { blisko = b; gdzie = { t: r1(i / f), co: B.spis[kol(B, Z.koD, i)], s: Math.round(kol(B, Z.s, i)), bok: Math.round(kol(B, Z.bok, i)), z: Math.round(kol(B, Z.z, i)) }; } if (b < 0) wSciana++; else if (b < P.przeswitZapas) malo++;
    const og = kol(B, Z.okoGry, i), bg = kol(B, Z.bliskoGry, i); if (Number.isFinite(og)) { okoGry = min(okoGry, og); if (bg < bliskoGry) { bliskoGry = bg; gdzieGry = { t: r1(i / f), s: Math.round(kol(B, Z.s, i)), z: Math.round(kol(B, Z.z, i)) }; } const r = abs(min(o, 700) - min(og, 700)); if (r > spor) { spor = r; sporT = i / f; } }
  }
  const zmian = zmianyKierunku(wGladkie.subarray(i0)), zmianOkretu = zmianyKierunku(Q.wKurs.subarray(i0)), zwrotow = max(0, zmian - zmianOkretu);
  const q = (L) => L.length ? L.reduce((a, b) => a + b, 0) / L.length : 0, X = okr.map((v) => v[0]), Y = okr.map((v) => v[1]), pc = (x) => r1(100 * x / (n - i0));
  const W = { czas: r1(czas), okret: { x: [r1(min(...X), 3), r1(max(...X), 3)], y: [r1(min(...Y), 3), r1(max(...Y), 3)], srX: r1(q(X), 3), srY: r1(q(Y), 3), wys: r1(procent(wys, .5), 3), wysZakres: [r1(procent(wys, 0), 3), r1(procent(wys, 1), 3)], pozaPolem: pc(poza), wystaje: pc(wystaje), zasloniety: pc(zaslon) },
    droga: { sek: r1(procent(dr, .5)), najmniej: r1(procent(dr, 0)), px: r1(procent(dpx, .5), 0), pxNajmniej: r1(procent(dpx, .02), 0), zakryta: r1(procent(zak, .5), 2), zakrytaMaks: r1(procent(zak, .98), 2), zakrytaCzas: pc(zak.filter((v) => v > P.zakryta).length), bezDrogi: pc(bezDrogi), torLotu: r1(procent(lot, .5), 0), torLotuNajmniej: r1(procent(lot, 0), 0) },
    kamera: { obrot: r1(wMaks), obrotT: r1(wT), ponad: r1(ponad), ponadT: r1(ponadT), przysp: r1(przys, 0), przyspT: r1(przysT), wzmocnienie: r1(wzm, 2), pochylenie: r1(kat), pochylenieT: r1(katT), odleglosc: r1(100 * odl), odlegloscT: r1(odlT), odDziobu: r1(procent(odch, .5)), odDziobuMaks: r1(max(...odch)), tylem: pc(tylem), zmianNaMinute: r1(zwrotow * 60 / czas), zmianKamery: r1(zmian * 60 / czas), zmianOkretu: r1(zmianOkretu * 60 / czas), odlOka: [Math.round(procent(rzad(B, Z.odl, i0), 0)), Math.round(procent(rzad(B, Z.odl, i0), 1))] },
    przeswit: { oko: Math.round(oko), blisko: Math.round(blisko), gdzie, wScianie: pc(wSciana), maloMiejsca: pc(malo), gra: Number.isFinite(okoGry) ? { oko: Math.round(okoGry), blisko: Math.round(bliskoGry), gdzie: gdzieGry, roznica: Math.round(spor), roznicaT: r1(sporT) } : null }, plynnosc: { skokPx: r1(skok * 60 / f / 1), skokT: r1(skokT) }, kosztUs: r1(B.kosztUs, 2) };
  if (B240) W.fps = porownajFps(B, B240, i0); if (baza) W.dodane = dodane(B, baza, i0); W.miejsca = opisMiejsc(B, od); W.ocena = ocen(W, SCENY[B.id]?.rodzaj); return W;
}
const rzad = (B, c, i0) => { const w = []; for (let i = i0; i < B.n; i++) w.push(kol(B, c, i)); return w; };

/** Ta sama chwila przy 60 i 240 kl./s. */
export function porownajFps(A, B, i0 = 0) {
  const m = B.fps / A.fps; let kat = 0, px = 0, odl = 0, t = 0;
  for (let i = i0; i < A.n && i * m < B.n; i++) { const j = i * m, d = max(-1, min(1, kol(A, Z.px, i) * kol(B, Z.px, j) + kol(A, Z.py, i) * kol(B, Z.py, j) + kol(A, Z.pz, i) * kol(B, Z.pz, j))), a = Math.acos(d) * DEG; if (a > kat) { kat = a; t = i / A.fps; } px = max(px, hypot((kol(A, Z.x, i) - kol(B, Z.x, j)) * A.W, (kol(A, Z.y, i) - kol(B, Z.y, j)) * A.H) * 1080 / A.H); odl = max(odl, abs(kol(A, Z.odl, i) / kol(B, Z.odl, j) - 1)); }
  return { kat: r1(kat, 2), t: r1(t), px: r1(px), odl: r1(odl, 4) };
}
/**
 * Co reżyser dołożył do dzisiejszej kamery na tym samym torze. Umowa liczy wychylenie od kursu, a dzisiejsza kamera miejscami sama od niego ucieka (za Bramą
 * miasta A o 125°, przed bramą G o 148°) i kręci do 160°/s. Naprawienie takiego miejsca to nie wychylenie, więc liczy się mniejsza z dwóch różnic: od tamtej kamery i od kursu.
 */
export function dodane(B, baza, i0 = 0) {
  const a = tempa(B), b = tempa(baza); let wych = 0, tempo = 0, t = 0, inny = 0; for (let i = i0; i < min(B.n, baza.n); i++) { const d = abs(zawin((a.az[i] - b.az[i]) / DEG)) * DEG, kurs = abs(zawin(a.az[i] / DEG - kol(B, Z.kurs, i))) * DEG; wych = max(wych, min(d, kurs)); const v = min(abs(a.wAz[i] - b.wAz[i]), max(0, abs(a.wAz[i]) - a.skret[i])); if (v > tempo) { tempo = v; t = i / B.fps; } if (d > 1) inny++; }
  return { wychylenie: r1(wych), tempo: r1(tempo), t: r1(t), czynny: r1(100 * inny / (B.n - i0)) };
}
/** Miejsca: jak długo były obok, ile z tego w kadrze, jak duże, czemu nie i czy wystarczyłby obrót do 25°. */
function opisMiejsc(B, od) {
  const wy = [], chwile = new Map();
  for (const { m, klatki } of B.miejsca) {
    const L = klatki.filter((g) => g.t >= od), wid = L.filter((g) => g.jest), nie = L.filter((g) => !g.jest), pow = [0, 0, 0, 0, 0]; if (!L.length) continue; for (const g of nie) pow[g.powod]++;
    const dz = nie.filter((g) => g.obrot), nad = nie.filter((g) => g.powod === 2); for (const g of L) { const c = chwile.get(g.t) ?? { obok: 0, widac: 0, dalobySie: 0 }; c.obok = max(c.obok, m.waga); if (g.jest) c.widac = max(c.widac, m.waga); if (g.obrot) c.dalobySie = max(c.dalobySie, m.waga); chwile.set(g.t, c); }
    wy.push({ id: m.id, nazwa: m.nazwa, waga: m.waga, obokS: r1(L.length / POMIARY_NA_S), wKadrzeS: r1(wid.length / POMIARY_NA_S), najwieksze: r1(max(0, ...wid.map((g) => g.wys)), 3), czesc: r1(100 * (wid.length ? wid.reduce((a, g) => a + g.widac, 0) / wid.length : 0), 0), srednie: r1(wid.length ? wid.reduce((a, g) => a + g.wys, 0) / wid.length : 0, 3), naj: Math.round(min(...L.map((g) => g.d))), powod: nie.length ? POWODY[pow.indexOf(max(...pow))] : '', dalobySieS: r1(dz.length / POMIARY_NA_S), obrot: dz.length ? r1(procent(dz.map((g) => abs(g.obrot)), .5), 0) : 0, brakW: nad.length ? r1(procent(nad.map((g) => g.brak), .5), 0) : 0 });
  }
  let ob = 0, wi = 0, da = 0, wazneOb = 0, wazneWi = 0, sO = 0, sW = 0; for (const m of wy) { sO += m.waga * m.obokS; sW += m.waga * m.wKadrzeS; } for (const c of chwile.values()) { ob++; if (c.widac) wi++; else if (c.dalobySie) da++; if (c.obok === 3) { wazneOb++; if (c.widac === 3) wazneWi++; } }
  return { lista: wy.sort((a, b) => b.waga - a.waga || b.obokS - a.obokS), obokS: r1(ob / POMIARY_NA_S), pokazaneS: r1(wi / POMIARY_NA_S), cokolwiek: ob ? r1(100 * wi / ob, 0) : null, pokazane: sO ? r1(100 * sW / sO, 0) : null, straconeS: r1(da / POMIARY_NA_S), wazneObokS: r1(wazneOb / POMIARY_NA_S), waznePokazane: wazneOb ? r1(100 * wazneWi / wazneOb, 0) : null };
}

/** Lista przekroczonych progów: { prog, jest, ma, slowo }. Wartości wychylenia i tempa reżysera sprawdza się tylko, gdy jest z czym porównać. */
export function ocen(W, rodzaj = 'ring') {
  const w = [], P = PROGI, nie = (prog, jest, ma, slowo) => w.push({ prog, jest, ma, slowo }), K = W.kamera;
  if (W.okret.pozaPolem > 0) nie('pole', W.okret.pozaPolem, 0, `okręt poza bezpiecznym polem przez ${W.okret.pozaPolem}% czasu`);
  if (W.okret.wystaje > 0 && rodzaj !== 'dok') nie('margines', W.okret.wystaje, 0, `kadłub dotyka krawędzi kadru przez ${W.okret.wystaje}% czasu`);
  if (W.okret.zasloniety > P.zasloniety) nie('zasloniety', W.okret.zasloniety, P.zasloniety, `okręt schowany za ścianą albo dachem przez ${W.okret.zasloniety}% czasu`);
  if (W.droga.bezDrogi > 0) nie('droga', W.droga.najmniej, P.droga, `droga przed dziobem poza kadrem albo zasłonięta przez ${W.droga.bezDrogi}% czasu (najmniej ${W.droga.najmniej} s lotu)`);
  if (W.droga.pxNajmniej < P.drogaPx) nie('drogaPx', W.droga.pxNajmniej, P.drogaPx, `droga na ekranie ma tylko ${W.droga.pxNajmniej} px`);
  if (W.droga.zakrytaCzas > P.zakrytaCzas) nie('zakryta', W.droga.zakrytaCzas, P.zakrytaCzas, `własny kadłub zasłania drogę przed dziobem przez ${W.droga.zakrytaCzas}% czasu`);
  if (K.ponad > P.obrotPonad) nie('obrotPonad', K.ponad, P.obrotPonad, `kamera kręci ${K.ponad}°/s szybciej, niż wynika ze skrętu okrętu (${K.ponadT} s)`);
  if (K.przysp > P.przyspObrotu) nie('przyspObrotu', K.przysp, P.przyspObrotu, `szarpnięcie obrotu ${K.przysp}°/s² (${K.przyspT} s)`);
  if (K.pochylenie > P.pochylenie) nie('pochylenie', K.pochylenie, P.pochylenie, `kamera pochyla się ${K.pochylenie}°/s (${K.pochylenieT} s)`);
  if (K.odleglosc > P.odleglosc) nie('odleglosc', K.odleglosc, P.odleglosc, `oko zmienia odległość o ${K.odleglosc}% na sekundę (${K.odlegloscT} s)`);
  if (K.zmianNaMinute > P.zmianNaMinute) nie('zmianNaMinute', K.zmianNaMinute, P.zmianNaMinute, `kamera zmienia kierunek obrotu ${K.zmianNaMinute} razy na minutę`);
  if (W.przeswit.blisko <= P.przeswit) nie('przeswit', W.przeswit.blisko, P.przeswit, `oko w bryle: ${W.przeswit.blisko} m, ${W.przeswit.gdzie?.co} (${W.przeswit.gdzie?.t} s)`);
  if (W.przeswit.gra && W.przeswit.gra.blisko <= P.przeswit) nie('przeswitGry', W.przeswit.gra.blisko, P.przeswit, `oko w bryle według prześwitu z gry: ${W.przeswit.gra.blisko} m (${W.przeswit.gra.gdzie?.t} s)`);
  if (W.plynnosc.skokPx > P.skokOkretuPx) nie('skokOkretuPx', W.plynnosc.skokPx, P.skokOkretuPx, `okręt przeskakuje po ekranie o ${W.plynnosc.skokPx} px na klatkę (${W.plynnosc.skokT} s)`);
  if (W.fps && (W.fps.kat > P.roznicaFps.kat || W.fps.px > P.roznicaFps.px || W.fps.odl > P.roznicaFps.odl)) nie('roznicaFps', W.fps.kat, P.roznicaFps.kat, `60 i 240 kl./s dają inny kadr: ${W.fps.kat}°, ${W.fps.px} px, ${r1(100 * W.fps.odl)}% odległości`);
  if (W.dodane) { if (W.dodane.wychylenie > P.wychylenie) nie('wychylenie', W.dodane.wychylenie, P.wychylenie, `wychylenie ${W.dodane.wychylenie}° od zwykłej kamery`); if (W.dodane.tempo > P.obrotPonad) nie('tempoRezysera', W.dodane.tempo, P.obrotPonad, `reżyser obraca kadr ${W.dodane.tempo}°/s (${W.dodane.t} s)`); }
  const wrog = W.miejsca.lista.find((m) => m.id === 'wrog'); if (wrog && wrog.wKadrzeS < P.wrog * wrog.obokS) nie('wrog', r1(100 * wrog.wKadrzeS / wrog.obokS, 0), 100 * P.wrog, `wróg w zasięgu przez ${wrog.obokS} s, w kadrze przez ${wrog.wKadrzeS} s (${wrog.powod})`);
  if (W.miejsca.pokazane !== null && W.miejsca.obokS >= 3 && W.miejsca.pokazane < 100 * P.pokazane) nie('pokazane', W.miejsca.pokazane, 100 * P.pokazane, `z ważnych miejsc obok kadr pokazuje ${W.miejsca.pokazane}% czasu` + (W.miejsca.waznePokazane !== null ? `, a z najważniejszych choć jedno przez ${W.miejsca.waznePokazane}%` : ''));
  return w;
}
export const kolumna = kol;
