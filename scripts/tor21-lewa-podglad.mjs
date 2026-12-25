#!/usr/bin/env node
// PODGLĄD TORU LEWEJ STRONY Z GOTOWYCH PLIKÓW GRY, bez karty i bez Chrome: części z `assets/terra-nova/tor21/` (pole `lewa`) stoją tam, gdzie stawia je `lewa21.js`,
// szyny i rury gną się po zjeździe wzorem z tego modułu, światło to łuna wypieczona w siatkach, Słońce z cieniem i świecące kody. Rysują się tylko przody ścian, jak w grze:
// dziura w obrazie jest dziurą w grze. Kolory są umowne (bez rysunku blachy i bez bloomu z posta gry).
//   node scripts/tor21-lewa-podglad.mjs odc=PORT kadr=gra s=-14100 [noc=1] [poziom=0|1|2|auto] [szer=960] [nazwa=proba] [ring=ziemia|planeta]
//   kadr=gra (za okrętem w kanale) | zjazd | tor (za okrętem na szynie) | glowny (tor główny) | z oko=s,bok,z cel=s,bok,z fov= | modul modul=<id> kat= pion= odl= cel=
//   zakres=przed,za [m], pod=1 (bez pokładu i kanału), wy=<katalog>
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ZESTAW, drzewo, gotowe, jasnosc } from './tor21-gry.mjs';
import { wczytajCzesc, zapiszPng } from './tor21-podglad.mjs';
import { POKLAD_LEWY, PROFILE_ZJAZDU, bokZjazdu, nachylenieZjazdu, utworzLewa21, zZjazdu, MODULY_LEWA } from '../src/game/ringStocznia/lewa21.js';

const KORZEN = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), LUNA = [1, .82, .58], Z_TORU = -3600;

/** Orbita ringu z kolejką: `ziemia` (świat domyślny) albo `planeta` (Planeta 21). */
export async function orbitaRingu(ring = 'ziemia') {
  const [{ zbudujDuzyUklad }, { zbudujUklad }, { dodajPlanete }, { describePlanet }, { wejscieStoczni }, { ustawPrzerwe21 }] = await Promise.all(['gra/duzyUklad.js', 'gra/mapaUkladu.js', 'gra/planeta21/modul.js', '3d/planetGen/planetGenSpec.js', 'gra/stocznia/stanStoczni.js', 'game/tor21/przerwa21.js'].map((f) => import(`../src/${f}`)));
  let m; if (ring === 'planeta') { m = zbudujUklad(undefined, { orbity: 10 }); dodajPlanete(m, describePlanet({ type: 'terran', seed: 21 }).rKm * 1000, 'ring'); } else m = zbudujDuzyUklad();
  return ustawPrzerwe21(wejscieStoczni(m, [], 'C').orbita);
}

/** Wszystko z zestawu toru, co układ stawia między przęsłami a i b: [{ id (nazwa części), modul, s, bok, zwrot, sk, szyna, odcinek, kolejka }]. */
export function rozstaw(L, lewa, a, b) {
  const W = [], dl = (id) => MODULY_LEWA[id]?.dl ?? 1892;
  for (let k = a; k <= b; k++) for (const skad of ['moduly', 'podPokladem']) L[skad](k, (id, s, odmiana, zwrot, bok, d) => {
    const m = MODULY_LEWA[id]; if (m?.zestaw !== 'tor') return; const o = lewa.odmiany[id], cz = o ? o[odmiana] ?? o[0] : id, kolejka = /kolejk/.test(cz), szyna = m.os === 'szyna';
    const q = szyna ? L.odcinki.find((w) => w.od - 100 < s && s < Math.max(w.bokDrogi.at(-1)[0], w.stopaKolejki) + 100) : null; W.push({ id: cz, modul: id, s, bok, zwrot, sk: (d ?? dl(id)) / dl(id) * zwrot, szyna: szyna && !!q && !(kolejka && bok !== POKLAD_LEWY.kolejka), odcinek: q, kolejka, prosto: szyna });
  });
  return W;
}

/** Pylony pod szynami, które schodzą przez komory, i wrota na końcu szyny kolejki (M1…M5): `h` — wysokość pylonu, trzon się rozciąga. */
export function podpory(L, lewa, krok) {
  const W = []; for (const q of L.odcinki) {
    const K = krok, a = q.komora[0] * K, b = (q.komora[1] + 1) * K;
    for (const [id, P, s0, bok] of [['podpora-szyny', PROFILE_ZJAZDU[q.profil], q.szczyt, (s) => bokZjazdu(q, s)], ['podpora-kolejki', PROFILE_ZJAZDU.kolejki, q.front, () => POKLAD_LEWY.kolejka]]) {
      const o = lewa.podpory[id], kon = id === 'podpora-kolejki' ? Math.min(b, q.stopaKolejki) : b; for (let s = a + o.pierwsza; s < kon; s += o.co) { const a_ = Math.atan(nachylenieZjazdu(P, s - s0)), h = zZjazdu(P, s - s0) - (o.spod + o.walek) / Math.cos(a_) + o.walek + 4 + 4290; if (h > o.najnizsza) W.push({ id, s, bok: bok(s), sk: 1, z: -4290, h, trzon: o.trzon, wysokosc: o.wysokosc }); }
    }
    if (!q.stacja) W.push({ id: 'wrota-kolejki', s: q.stopaKolejki, bok: POKLAD_LEWY.kolejka, sk: 1, z: Z_TORU });
  }
  return W;
}

/** Punkt części w układzie egzemplarza → [s, bok, z]; `n` obraca się razem. Ten sam wzór, którym ma giąć shader (`TRYB.rampa` z profilem zjazdu). */
export function punktCzesci(e, p, n, wy) {
  const s = e.s + p[0] * e.sk; let nx = n[0] * Math.sign(e.sk), nz = n[2];
  if (!e.szyna) { let h = p[2]; if (e.h) { const [t0, t1] = e.trzon, d = e.h - e.wysokosc; h += h > t1 - 1 ? d : h > t0 ? d * (h - t0) / (t1 - t0) : 0; } wy[0] = s; wy[1] = p[1] + (e.bok ?? 0); wy[2] = h + (e.prosto ? (e.kolejka ? POKLAD_LEWY.zKolejki : 0) : e.z ?? 0); wy[3] = nx; wy[4] = n[1]; wy[5] = nz; return wy; }
  const q = e.odcinek, P = e.kolejka ? PROFILE_ZJAZDU.kolejki : PROFILE_ZJAZDU[q.profil], x = s - (e.kolejka ? q.front : q.szczyt), a = Math.atan(nachylenieZjazdu(P, x)), c = Math.cos(a), t = Math.sin(a);
  wy[0] = s - p[2] * t; wy[1] = (e.kolejka ? POKLAD_LEWY.kolejka : bokZjazdu(q, s)) + p[1]; wy[2] = zZjazdu(P, x) + p[2] * c; wy[3] = nx * c - nz * t; wy[4] = n[1]; wy[5] = nx * t + nz * c; return wy;
}

/** Zbiera trójkąty sceny: pozycje w metrach od kadru (X po łuku, Y od osi kanału, Z), normalne, barwy z kodem, łuna. */
export class Scena {
  constructor(R, s0) { this.R = R; this.s0 = s0; this.czesci = []; this.n = 0; }
  dodaj(g, e, { luna = false, wnetrze = false } = {}) {
    const N = g.idx.length, p = new Float32Array(N * 3), nor = new Float32Array(N * 3), kol = new Float32Array(N * 4), l = new Float32Array(N), w = [0, 0, 0, 0, 0, 0], odwroc = e.sk < 0;
    for (let i = 0; i < N; i++) {
      const v = g.idx[odwroc ? i - i % 3 + 2 - i % 3 : i]; punktCzesci(e, [g.pos[v * 3], g.pos[v * 3 + 1], g.pos[v * 3 + 2]], [g.nor[v * 3], g.nor[v * 3 + 1], g.nor[v * 3 + 2]], w); const a = (w[0] - this.s0) / this.R, c = Math.cos(a), s = Math.sin(a);
      p[i * 3] = (this.R + w[1]) * s; p[i * 3 + 1] = w[1] * c - 2 * this.R * Math.sin(a / 2) ** 2; p[i * 3 + 2] = w[2]; nor[i * 3] = w[3] * c + w[4] * s; nor[i * 3 + 1] = w[4] * c - w[3] * s; nor[i * 3 + 2] = w[5];
      for (let k = 0; k < 4; k++) kol[i * 4 + k] = g.kol[v * 4 + k]; l[i] = luna && g.uv ? g.uv[v * 2] * 4 : -1 - (wnetrze ? 1 : 0);
    }
    this.czesci.push({ p, nor, kol, l, N, id: e.id }); this.n += N;
  }
  czworokat(P, kol) { const g = { pos: P.flat(), nor: [], kol: [], idx: [0, 1, 2, 0, 2, 3], uv: null }, e = [0, 1, 2].map((k) => P[1][k] - P[0][k]), f = [0, 1, 2].map((k) => P[3][k] - P[0][k]), n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]], d = Math.hypot(...n); for (let i = 0; i < 4; i++) { g.nor.push(...n.map((v) => v / d)); g.kol.push(...kol); } this.dodaj(g, { s: 0, sk: 1, bok: 0, id: 'otoczenie' }); }
  zloz() { const n = this.n, w = { n, p: new Float32Array(n * 3), nor: new Float32Array(n * 3), kol: new Float32Array(n * 4), l: new Float32Array(n), czyj: new Uint16Array(n / 3) }; let o = 0; this.czesci.forEach((c, nr) => { w.p.set(c.p, o * 3); w.nor.set(c.nor, o * 3); w.kol.set(c.kol, o * 4); w.l.set(c.l, o); w.czyj.fill(nr, o / 3, (o + c.N) / 3); o += c.N; }); return w; }
}

/** Promień na piksel: { barwa, maska, szer, wys } jak `rysuj` z tor21-podglad. */
export function rysujPromieniami(w, { oko, cel, fov }, { szer = 960, wys = Math.round(szer * 9 / 16), noc = false, ss = 1 } = {}) {
  const traf = drzewo(w), norm = (v) => { const d = Math.hypot(...v); return v.map((q) => q / d); }, il = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], f = norm(cel.map((v, k) => v - oko[k])), r = norm(il(f, [0, 0, 1])), u = il(r, f), t0 = Math.tan(fov * Math.PI / 360), S = norm([-.549, .357, .756]);
  const barwa = new Float32Array(szer * wys * 3), maska = new Float32Array(szer * wys), W = szer * ss, H = wys * ss;
  const swiatlo = (ox, oy, oz, dx, dy, dz, gleb, wy) => {
    const t = traf(ox, oy, oz, dx, dy, dz, 4e5); if (t < 0) { wy[0] = wy[1] = wy[2] = .002; wy[3] = 0; return; } const d = traf.d, px = ox + dx * d, py = oy + dy * d, pz = oz + dz * d, T = t * 9, P = w.p, e1 = [P[T + 3] - P[T], P[T + 4] - P[T + 1], P[T + 5] - P[T + 2]], e2 = [P[T + 6] - P[T], P[T + 7] - P[T + 1], P[T + 8] - P[T + 2]], q = [px - P[T], py - P[T + 1], pz - P[T + 2]];
    const a = e1[0] * e1[0] + e1[1] * e1[1] + e1[2] * e1[2], b = e1[0] * e2[0] + e1[1] * e2[1] + e1[2] * e2[2], c = e2[0] * e2[0] + e2[1] * e2[1] + e2[2] * e2[2], g = q[0] * e1[0] + q[1] * e1[1] + q[2] * e1[2], h = q[0] * e2[0] + q[1] * e2[1] + q[2] * e2[2], m = a * c - b * b || 1, l1 = (c * g - b * h) / m, l2 = (a * h - b * g) / m, l0 = 1 - l1 - l2;
    const v3 = (A, k, o) => l0 * A[t * 3 * k + o] + l1 * A[t * 3 * k + k + o] + l2 * A[t * 3 * k + 2 * k + o]; let nx = v3(w.nor, 3, 0), ny = v3(w.nor, 3, 1), nz = v3(w.nor, 3, 2); const dn = Math.hypot(nx, ny, nz) || 1; nx /= dn; ny /= dn; nz /= dn; const kod = w.kol[t * 12 + 3], luna = v3(w.l, 1, 0), R = v3(w.kol, 4, 0), G = v3(w.kol, 4, 1), B = v3(w.kol, 4, 2);
    if (kod > .55) { wy[0] = jasnosc(R, kod, nz, 0, 0); wy[1] = jasnosc(G, kod, nz, 0, 1); wy[2] = jasnosc(B, kod, nz, 0, 2); wy[3] = 1; return; }
    const nl = nx * S[0] + ny * S[1] + nz * S[2], o2 = [px + nx * 1.5, py + ny * 1.5, pz + nz * 1.5], wolne = traf(...o2, .05, .3, .95, 9000) < 0; let E = wolne ? (noc ? .012 : .10 + .05 * nz + .05 * Math.max(0, -ny)) : .006; if (!noc && nl > 0 && traf(...o2, ...S, 60000) < 0) E += nl * .8;
    const L = luna >= 0 ? luna : wolne ? 0 : .32;                                 // szyna i platforma nie mają łuny: w zamkniętym wnętrzu umowne światło
    const x = [E + L * LUNA[0], E + L * LUNA[1], E + L * LUNA[2]]; wy[0] = R * x[0]; wy[1] = G * x[1]; wy[2] = B * x[2]; wy[3] = 1;
    if (Math.abs(kod - .35) < .03 && nz > .5 && gleb < 1) { const dn2 = dx * nx + dy * ny + dz * nz, o = [0, 0, 0, 0]; swiatlo(...o2, dx - 2 * dn2 * nx, dy - 2 * dn2 * ny, dz - 2 * dn2 * nz, gleb + 1, o); const F = .06 + .9 * (1 + dn2) ** 5; for (let k = 0; k < 3; k++) wy[k] = [.03, .055, .065][k] * x[k] + o[k] * F; }
    if (kod > .46 && kod < .48) { wy[0] = .30; wy[1] = .21; wy[2] = .11; }
  }, wy = [0, 0, 0, 0];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const a = ((x + .5) / W * 2 - 1) * t0 * szer / wys, b = (1 - (y + .5) / H * 2) * t0, d = norm([f[0] + r[0] * a + u[0] * b, f[1] + r[1] * a + u[1] * b, f[2] + r[2] * a + u[2] * b]); swiatlo(oko[0], oko[1], oko[2], ...d, 0, wy); const m = Math.floor(y / ss) * szer + Math.floor(x / ss); for (let k = 0; k < 3; k++) barwa[m * 3 + k] += wy[k] / ss / ss; maska[m] += wy[3] / ss / ss; }
  return { barwa, maska, szer, wys };
}

/** Zastępczy pokład z otworami z układu i kanał: tylko do podglądu. */
function otoczenie(S, L, a, b) {
  const PL = [.40, .378, .333, .06], KA = [.46, .42, .34, 0], DN = [.05, .06, .075, .06], TU = [.10, .74, .86, .85], por = L.odcinki.map((q) => ({ od: q.portal[0], do: q.portal[1], b0: 2350, b1: 3450 })), D = [...L.otwory, ...por].filter((q) => q.do > a && q.od < b), xs = [...new Set([...Array.from({ length: Math.ceil((b - a) / 473) + 1 }, (_, i) => a + i * 473), ...D.flatMap((q) => [q.od, q.do])])].filter((x) => x >= a && x <= b).sort((p, q) => p - q), ys = [...new Set([1950, 10600, ...D.flatMap((q) => [q.b0, q.b1])])].sort((p, q) => p - q);
  for (let i = 0; i + 1 < xs.length; i++) {
    const [x0, x1] = [xs[i], xs[i + 1]]; for (let j = 0; j + 1 < ys.length; j++) { const m = [(x0 + x1) / 2, (ys[j] + ys[j + 1]) / 2]; if (!D.some((q) => q.od < m[0] && m[0] < q.do && q.b0 < m[1] && m[1] < q.b1)) S.czworokat([[x0, ys[j], -842], [x1, ys[j], -842], [x1, ys[j + 1], -842], [x0, ys[j + 1], -842]], PL); }
    S.czworokat([[x0, -9000, -842], [x1, -9000, -842], [x1, -1950, -842], [x0, -1950, -842]], PL); S.czworokat([[x0, -1200, -2631], [x1, -1200, -2631], [x1, 1200, -2631], [x0, 1200, -2631]], DN);
    for (const s of [1, -1]) for (const [y0, z0, y1, z1, k] of [[1950, -842, 1660, -672, KA], [1660, -672, 1200, -672, KA], [1200, -672, 1200, -2631, KA], [1212, -669, 1202, -669, TU]]) { const q = [[x0, s * y0, z0], [x1, s * y0, z0], [x1, s * y1, z1], [x0, s * y1, z1]]; S.czworokat(s > 0 ? q.reverse() : q, k); }
  }
}

/** Kamera gry nad kanałem: ta sama poza co `kamera_gry` z trasa.py (wysokość 1,6 km, okręt poniżej środka kadru). */
const kadrKanalu = () => ({ oko: [-3260, 0, 1640], cel: [2100, 0, -760], fov: 50 });

export async function main(par) {
  const A = Object.fromEntries(par.filter((a) => a.includes('=')).map((a) => { const i = a.indexOf('='); return [a.slice(0, i), a.slice(i + 1)]; })), Z = JSON.parse(fs.readFileSync(path.join(ZESTAW, 'tor21.json'), 'utf8')), lewa = Z.lewa, czesc = async (id) => ({ g: await wczytajCzesc(ZESTAW, id), o: lewa.czesci[id] ?? Z.czesci[id] }); await gotowe();
  const szer = Number(A.szer ?? 960), noc = A.noc === '1', num = (k, d) => (A[k] ?? d).split(',').map(Number), poziom = A.poziom ?? 'auto'; let S, kam;
  if (A.kadr === 'modul') {
    S = new Scena(1e9, 0); const { g, o } = await czesc(A.modul), l = poziom === 'auto' ? 0 : Number(poziom); S.dodaj(g[`poziom${l}`], { s: 0, sk: 1, id: A.modul }, { luna: o.luna, wnetrze: o.wnetrze }); if (g.szklo0) S.dodaj(g.szklo0, { s: 0, sk: 1, id: 'szklo' });
    const p = o.poziomy[0].prostokat, d = num('cel', '0,0,0'), sr = [0, 1, 2].map((k) => (p[k] + p[k + 3]) / 2 + d[k]), r = Math.hypot(p[3] - p[0], p[4] - p[1], p[5] - p[2]) / 2, ka = Number(A.kat ?? -35) * Math.PI / 180, pi = Number(A.pion ?? 28) * Math.PI / 180, odl = Number(A.odl ?? r * 3.2); kam = { oko: [sr[0] - Math.cos(ka) * Math.cos(pi) * odl, sr[1] - Math.sin(ka) * Math.cos(pi) * odl, sr[2] + Math.sin(pi) * odl], cel: sr, fov: 32 };
  } else {
    const o = await orbitaRingu(A.ring), L = utworzLewa21(o), K = o.krok, s = Number(A.s), q = L.odcinki.find((w) => w.id === (A.odc ?? 'PORT')), [przed, za] = num('zakres', '6000,30000'), R = o.r; S = new Scena(R, s); if (A.pod !== '1') otoczenie(S, L, s - przed, s + za);
    const naRing = ([x, y, z]) => { const a = (x - s) / R; return [(R + y) * Math.sin(a), y * Math.cos(a) - 2 * R * Math.sin(a / 2) ** 2, z]; }, l_ = (e) => (poziom === 'auto' ? (Math.abs(e.s - s) < 9000 ? 0 : Math.abs(e.s - s) < 45000 ? 1 : 2) : Number(poziom));
    const W = rozstaw(L, lewa, Math.floor((s - przed) / K), Math.floor((s + za) / K)).filter((e) => e.s > s - przed && e.s < s + za);
    if (A.pod === '1') for (let n = Math.floor((s - przed) / K); n <= (s + za) / K; n++) for (const id of lewa.przesla[n] ?? []) W.push({ id, s: (n + .5) * K, bok: 0, sk: K / 1892, z: Z_TORU });
    if (A.pod === '1') for (const [id, n, x] of lewa.dodatki) if ((n + .5) * K + x > s - przed && (n + .5) * K + x < s + za) W.push({ id, s: (n + .5) * K + x, bok: 0, sk: 1, z: Z_TORU });
    if (A.pod === '1') W.push(...podpory(L, lewa, K).filter((e) => e.s > s - przed && e.s < s + za));
    for (const e of W) { const { g, o: op } = await czesc(e.id); S.dodaj(g[`poziom${l_(e)}`], e, { luna: op.luna, wnetrze: op.wnetrze }); if (g.szklo0 && l_(e) === 0) S.dodaj(g.szklo0, e); for (const k of Object.keys(g)) if (k.startsWith('ekran-')) { const t = g[k], kol = t.kol.slice(); for (let i = 0; i < kol.length; i += 4) kol.set([.10, .30, .36, .85], i); S.dodaj({ ...t, kol, uv: null }, e); } }
    const P = PROFILE_ZJAZDU[q.profil], os = (x) => (A.kadr === 'glowny' ? { z: Z_TORU, a: 0, b: 0 } : { z: zZjazdu(P, x - q.szczyt), a: Math.atan(nachylenieZjazdu(P, x - q.szczyt)), b: bokZjazdu(q, x) }), nad = (x, h) => { const w = os(x); return naRing([x - h * Math.sin(w.a), w.b, w.z + h * Math.cos(w.a)]); };
    kam = A.kadr === 'z' ? { oko: naRing(num('oko')), cel: naRing(num('cel')), fov: Number(A.fov ?? 45) } : A.kadr === 'gra' ? kadrKanalu() : { oko: nad(s - Number(A.ramie ?? 3100), Number(A.strop ?? (A.kadr === 'zjazd' ? 480 : 560))), cel: nad(s + 300, 90), fov: 50 };
    const pl = A.platforma ?? (A.kadr === 'gra' || A.kadr === 'z' ? '' : 'atlas'); if (pl) { const { g } = await czesc(`platforma-${pl}`), w = os(s), p = Math.atan2(os(s + 800).z - os(s - 800).z, 1600), z = Math.max((os(s + 800).z + os(s - 800).z) / 2, w.z - 60), t = g.poziom0, kopia = { ...t, pos: t.pos.slice(), nor: t.nor.slice() }; for (let i = 0; i < t.pos.length; i += 3) { const [x, , h] = [t.pos[i], 0, t.pos[i + 2]], nx = t.nor[i], nh = t.nor[i + 2]; kopia.pos[i] = x * Math.cos(p) - h * Math.sin(p); kopia.pos[i + 2] = z + x * Math.sin(p) + h * Math.cos(p); kopia.nor[i] = nx * Math.cos(p) - nh * Math.sin(p); kopia.nor[i + 2] = nx * Math.sin(p) + nh * Math.cos(p); } S.dodaj(kopia, { s, sk: 1, bok: w.b, id: 'platforma' }); }
  }
  const w = S.zloz(), t = performance.now(), O = rysujPromieniami(w, kam, { szer, noc, ss: Number(A.ss ?? 1) }); console.log(`trójkątów ${(w.n / 3 / 1000).toFixed(0)} tys., ${((performance.now() - t) / 1000).toFixed(1)} s`); zapiszPng(path.join(path.resolve(KORZEN, A.wy ?? '.tmp/tor21-podglad'), `${A.nazwa ?? 'lewa'}.png`), [[O]]);
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main(process.argv.slice(2));
