// PALMA NOVA: KSZTAŁTY HOLOGRAMÓW — siatki jako liczby (moduł czysty: bez three i DOM). Wzór: `swiatla.py` projektu, tu z objętością i szczegółem z bliska.
//
// OSIE hologramu: X w prawo patrzącego, Y w głąb (przód to −Y), Z w górę; metry od środka. Ruch sztywny (obrót żetonu, kołysanie statku, lot ryby) daje ramka
// (`hologramyRuch.js`), a odkształcenia liczy wierzchołek w shaderze według RODZAJU. Wierzchołek ma pięć atrybutów:
//   position, normal, hoK (barwa liniowa, moc), hoD (rodzaj, ramka, hologram, u), hoE (cztery liczby rodzaju, opis przy każdej części).
import { BARWY, HOLOGRAMY_MIASTA, KARTY, POLA_TARCZY } from '../../data/reklamyMiastaB.js';
import { MARGINES } from './hologramyNapisy.js';

export const RODZAJ = Object.freeze({ GLADKI: 0, ZETON: 1, RANT: 2, TARCZA: 3, KARTA: 4, STATEK: 5, RYBA: 6, SKRZYDLO: 7, DZWON: 8, RAMIE: 9, WSTEGA: 10, SNOP: 11, SOCZEWKA: 12, LUNA: 13, STRZALKA: 14, PYL: 15, KROPLA: 16, NAPIS: 17 });
export const HOLO = Object.freeze(['rejs', 'golfsztrom', 'fortuna', 'zeton', 'meduza', 'ryba', 'rozdanie', 'dno', 'neony']);
/** Ramki: jedna na część, która porusza się sztywno. `n_*` — napisy, obracane ku oku. */
export const RAMKI = Object.freeze(['stala', 'statek', 'morze', 'prad', 'kapelusz', 'tarcza', 'wskazowka', 'biegnaca', 'zeton', 'kulka', 'meduza', 'ryba', 'skok', 'karta0', 'karta1', 'karta2', 'karta3', 'karta4', 'strzalki', ...Object.keys(HOLOGRAMY_MIASTA).map((n) => 'n_' + n)]);
export const nrRamki = (n) => { const i = RAMKI.indexOf(n); if (i < 0) throw new Error('hologramy: brak ramki ' + n); return i; }, nrHolo = (n) => HOLO.indexOf(n);
const R = RODZAJ, B = BARWY, TAU = Math.PI * 2, PI = Math.PI, zakres = (n) => Array.from({ length: n }, (_, i) => i), ob = (x, a, b) => Math.max(a, Math.min(b, x)), m2 = (a, b, x, y) => a.map((v, i) => v * x + b[i] * y);
const los = (i, z = 0) => { const q = Math.sin(i * 127.1 + z * 311.7) * 43758.5453; return q - Math.floor(q); };

/** Promień tarczy, żetonu, wymiary karty i ryby: czyta je też shader. */
export const WYMIARY = Object.freeze({ zeton: 220, zetonGrub: 28, tarcza: 566, tarczaPola: 478, tarczaOtwor: 190, kartaX: 95, kartaZ: 140, ryba: 460, meduza: 185, meduzaH: 172 });

/** Zbiór trójkątów z hologramem i ramką „w ręku”. */
export class Zbior {
  constructor() { this.P = []; this.N = []; this.K = []; this.D = []; this.E = []; this.I = []; this.holo = 0; this.ramka = 0; this.kawalki = []; }
  /** Nowy hologram: jego trójkąty stoją w jednym kawałku indeksów, bo rysują się od najdalszego. */
  zacznij(holo) { this.zamknij(); this.holo = nrHolo(holo); this.od = this.I.length; return this; }
  zamknij() { if (this.od !== undefined && this.I.length > this.od) this.kawalki.push({ holo: this.holo, od: this.od, ile: this.I.length - this.od }); this.od = undefined; return this; }
  na(ramka) { this.ramka = nrRamki(ramka); return this; }
  w(p, n, k, rodzaj, u = 0, e = [0, 0, 0, 0]) { const i = this.P.length / 3; this.P.push(...p); this.N.push(...n); this.K.push(k[0], k[1], k[2], k[3] ?? 1); this.D.push(rodzaj, this.ramka, this.holo, u); this.E.push(e[0] ?? 0, e[1] ?? 0, e[2] ?? 0, e[3] ?? 0); return i; }
  /** Trójkąt z przodem po stronie normalnych wierzchołków (`przod` — kierunek zamiast nich). */
  t(a, b, c, przod = null) {
    const P = this.P, N = this.N, v = (i, j) => [P[j * 3] - P[i * 3], P[j * 3 + 1] - P[i * 3 + 1], P[j * 3 + 2] - P[i * 3 + 2]], u = v(a, b), w = v(a, c), g = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], n = przod ?? [0, 1, 2].map((k) => N[a * 3 + k] + N[b * 3 + k] + N[c * 3 + k]);
    if (Math.abs(g[0]) + Math.abs(g[1]) + Math.abs(g[2]) < 1e-9 && !przod) return; if (g[0] * n[0] + g[1] * n[1] + g[2] * n[2] >= 0) this.I.push(a, b, c); else this.I.push(a, c, b);
  }
  /** Płat (na × nb kratek): `f(a, b)` → [p, n, k, u?, e?]. `przod` — stały kierunek przodu (odkształcane płaty). */
  plat(na, nb, rodzaj, f, przod = null) { const o = []; for (let i = 0; i <= na; i++) for (let j = 0; j <= nb; j++) { const [p, n, k, u, e] = f(i / na, j / nb); o.push(this.w(p, n, k, rodzaj, u, e)); } const q = (i, j) => o[i * (nb + 1) + j]; for (let i = 0; i < na; i++) for (let j = 0; j < nb; j++) { this.t(q(i, j), q(i + 1, j), q(i + 1, j + 1), przod); this.t(q(i, j), q(i + 1, j + 1), q(i, j + 1), przod); } return this; }
  kula(c, r, k, n = 14, e = undefined, rodzaj = R.GLADKI) { return this.plat(n, Math.ceil(n / 2), rodzaj, (a, b) => { const A = a * TAU, q = b * PI, v = [Math.sin(q) * Math.cos(A), Math.sin(q) * Math.sin(A), Math.cos(q)]; return [c.map((x, i) => x + v[i] * (Array.isArray(r) ? r[i] : r)), v, k, 0, e]; }); }
  /** Bryła obrotowa wokół Z: profil [promień, wysokość, barwa]. */
  tocz(c, profil, n = 28) { return this.plat(profil.length - 1, n, R.GLADKI, (a, b) => { const i = Math.round(a * (profil.length - 1)), [r, z, k] = profil[i], q = profil[Math.max(0, i - 1)], s = profil[Math.min(profil.length - 1, i + 1)], dr = s[0] - q[0], dz = s[1] - q[1], l = Math.hypot(dr, dz) || 1, A = b * TAU; return [[c[0] + r * Math.cos(A), c[1] + r * Math.sin(A), c[2] + z], [-dz / l * Math.cos(A), -dz / l * Math.sin(A), dr / l], k]; }); }
  pudlo(c, w, k, rodzaj = R.GLADKI, e = undefined) { for (const [o, s] of [[0, 1], [0, -1], [1, 1], [1, -1], [2, 1], [2, -1]]) { const n = [0, 0, 0]; n[o] = s; const a = (o + 1) % 3, b = (o + 2) % 3; this.plat(1, 1, rodzaj, (x, y) => { const p = [...c]; p[o] += s * w[o] / 2; p[a] += (x - .5) * w[a]; p[b] += (y - .5) * w[b]; return [p, n, k, 0, e]; }); } return this; }
  /** Pierścień walca wokół osi Y (rant żetonu, tarczy): `y0`, `y1`, promień; `e` — opis. */
  obrecz(r, y0, y1, k, rodzaj, n = 96, dosrodka = false, e = (a, b) => [a * TAU, b, 0, 0]) { return this.plat(n, 1, rodzaj, (a, b) => { const A = a * TAU, c = Math.cos(A), s = Math.sin(A), z = dosrodka ? -1 : 1; return [[r * c, y0 + (y1 - y0) * b, r * s], [c * z, 0, s * z], k, r, e(a, b)]; }); }
  /** Krąg w płaszczyźnie X–Z: promienie po kolei, przód ku −Y (`tyl` — ku +Y). */
  krag(y, promienie, k, rodzaj, n = 96, tyl = false, e = undefined) { const N = promienie.length - 1; return this.plat(n, N, rodzaj, (a, b) => { const A = a * TAU, r = promienie[Math.round(b * N)]; return [[r * Math.cos(A), y, r * Math.sin(A)], [0, tyl ? 1 : -1, 0], k, r, e]; }); }
  /**
   * Napis z atlasu: (x, z) — środek dolnej krawędzi liter, `wys` — wersalik [m]. `tryb` 0 — bryła z głębią, 1 — płaski znak na powierzchni, 2 — rurka neonu.
   * `osie` — [w prawo, w górę] w osiach hologramu (domyślnie X i Z), `zapas` — o ile kwadrat wystaje za okno atlasu [wersaliki].
   */
  napis(okno, [x, y, z], wys, k, tryb = 0, osie = [[1, 0, 0], [0, 0, 1]], zapas = tryb ? 0 : .5) {
    const [Rx, Up] = osie, w = okno.oknoSzer, h = okno.oknoWys, dol = MARGINES.dol, o = []; for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { const X = a ? w + zapas : -zapas, Z = b ? h + zapas * .4 : -zapas * .4, px = (X - w / 2) * wys, pz = (Z - dol) * wys; o.push(this.w([0, 1, 2].map((i) => [x, y, z][i] + Rx[i] * px + Up[i] * pz), [okno.u0, okno.u1, okno.v0], k, R.NAPIS, okno.v1, [X / w, Z / h, tryb, wys])); }
    this.I.push(o[0], o[1], o[2], o[0], o[2], o[3]); return this;
  }
}

/** Obrys zaokrąglonego prostokąta w planie X–Y: punkty i normalne po kolei. */
function obrysPokladu(x0, x1, w, r, n = 6) { const P = []; for (const [cx, cy, a0] of [[x1 - r, w - r, 0], [x0 + r, w - r, 90], [x0 + r, -w + r, 180], [x1 - r, -w + r, 270]]) for (let i = 0; i <= n; i++) { const a = (a0 + 90 * i / n) * PI / 180; P.push([cx + r * Math.cos(a), cy + r * Math.sin(a), Math.cos(a), Math.sin(a)]); } P.push(P[0]); return P; }

// ── Liniowiec nad „Mantą” ────────────────────────────────────────────────────────────────────────────────────────────────
function statek(Z, A) {
  const L = 300, gora = (u) => 62 + 30 * ob((u - .45) / .55, 0, 1) ** 2 + 8 * ob((-u - .6) / .4, 0, 1) ** 2, kil = (u) => Math.min(58 * ob((u - .62) / .38, 0, 1) ** 1.7 + 44 * ob((-u - .80) / .20, 0, 1) ** 2, gora(u) - 1), szer = (u) => 37 * (1 - ob((u - .30) / .70, 0, 1) ** 2.4 * .985) * (1 - .30 * ob((-u - .72) / .28, 0, 1) ** 2);
  const kad = m2(B.turkus, B.lod, .80, .22); Z.na('statek');
  for (const s of [-1, 1]) Z.plat(64, 7, R.STATEK, (a, b) => { const u = a * 2 - 1, g = gora(u), k = kil(u), w = szer(u) * (.50 + .50 * b ** .55), z = k + (g - k) * b, d = (szer(Math.min(1, u + .02)) - szer(Math.max(-1, u - .02))) / 12; return [[u * L, s * w, z], [-d, s, -.28 * (1 - b)], [...m2(kad, B.lod, .75 + .15 * b, .30 * b), .95], 0, [u * L, z, 0, g - z]]; });
  Z.plat(48, 2, R.GLADKI, (a, b) => { const u = a * 2 - 1; return [[u * L, (b * 2 - 1) * szer(u), gora(u) - .5], [0, 0, 1], [...m2(B.krem, B.zloto, .35, .15), .55]]; });
  // pięć pokładów z oknami, każdy krótszy i węższy
  for (let i = 0; i < 5; i++) { const x0 = (-.82 + .055 * i) * L, x1 = (.46 - .085 * i) * L, z0 = 62 + 17.5 * i, w = 32 - 2.6 * i, P = obrysPokladu(x0, x1, w, w * .92, 5); let s = 0; const S = P.map((p, j) => (s += j ? Math.hypot(p[0] - P[j - 1][0], p[1] - P[j - 1][1]) : 0)), N = P.length - 1, k = [...m2(m2(B.lod, B.turkus, .72, .24), B.krem, 1, .10), .88];      // lodowe pokłady: kremowe czytało się z kanału jak prawdziwy statek na wyspie
   
    Z.plat(N, 1, R.STATEK, (a, b) => { const j = Math.round(a * N), p = P[j]; return [[p[0], p[1], z0 + 16 * b], [p[2], p[3], 0], k, 0, [S[j], 16 * b, 1 + i, 16 - 16 * b]]; });
    Z.plat(N, 1, R.GLADKI, (a, b) => { const p = P[Math.round(a * N)], q = b ? 1.05 : .0; return [[p[0] * (q || 0) + (q ? 0 : (x0 + x1) / 2), p[1] * q, z0 + 16.4], [0, 0, 1], [...m2(B.lod, B.krem, .5, .14), .5]]; }); }
  // mostek ze skrzydłami, dwa kominy w barwach linii, maszt, basen i łodzie na żurawikach
  Z.pudlo([.17 * L, 0, 155], [26, 86, 9], [...B.krem, .8]); Z.pudlo([.18 * L, 0, 162], [16, 40, 6], [...B.lod, .9]);
  for (const c of [-.44, -.20]) Z.plat(9, 20, R.GLADKI, (a, b) => { const q = b * TAU, z = 146 + 52 * a, pas = a > .60 && a < .82; return [[c * L + 21 * Math.cos(q) - 15 * a, 11.5 * Math.sin(q), z], [Math.cos(q), Math.sin(q) * 1.6, .2], [...(pas ? B.krem : B.koral), pas ? 1.25 : 1.0]]; }).plat(1, 20, R.GLADKI, (a, b) => { const q = b * TAU; return [[c * L - 15 + 21 * a * Math.cos(q), 11.5 * a * Math.sin(q), 198], [0, 0, 1], [...m2(B.koral, B.krem, .25, .05), .5]]; });
  Z.pudlo([.06 * L, 0, 176], [3, 3, 52], [...B.krem, 1.1]).pudlo([.06 * L, 0, 190], [4, 34, 2.4], [...B.krem, 1.1]).kula([.06 * L, 0, 204], 5, [...B.koral, 3], 10);
  Z.plat(20, 1, R.GLADKI, (a, b) => { const q = a * TAU; return [[-.60 * L + 24 * b * Math.cos(q), 9 * b * Math.sin(q), 97.5], [0, 0, 1], [...B.turkus, 1.9]]; });
  for (const s of [-1, 1]) for (let i = 0; i < 11; i++) Z.kula([(-.68 + .096 * i) * L, s * 34.5, 72], [9.5, 3.4, 3.6], [...B.koral, .95], 8);
  for (const s of [-1, 1]) Z.napis(A.napisy.get('PALMA NOVA'), [.55 * L, s * 36, 40], 13, [...B.krem, 1.5], 1, [[-s * .9917, .1289, 0], [0, 0, 1]]);
  // morze ze światła: trzy wstęgi przed burtą, dwie za nią
  Z.na('morze'); for (const [y, h, dl, w, moc, i] of [[-58, -6, 390, 13, 1.25, 0], [-84, -30, 330, 8, .95, 1], [-104, -48, 250, 5, .7, 2], [58, 2, 380, 11, .8, 3], [84, -18, 310, 7, .6, 4]]) wstega(Z, { y, h, dl, w, moc, amp: 11, czest: 11 + i * .4, faza: i * 1.2, a: B.turkus, b: B.turkus });
}
/** Wstęga prądu albo fali: E = (połowa długości, połowa szerokości, amplituda, częstość), normalna niesie fazę i przebieg w głąb. Barwa płynie od `a` do `b`. */
function wstega(Z, { y, h, dl, w, moc, amp, czest, faza, a, b, glab = 26 }) { Z.plat(96, 2, R.WSTEGA, (s, v) => { const u = s * 2 - 1, q = ob((u + .5) / 1.3, 0, 1); return [[u, y, h], [faza, v * 2 - 1, glab], [...m2(a, b, 1 - q * q * (3 - 2 * q), q * q * (3 - 2 * q)), moc], v * 2 - 1, [dl, w, amp, czest]]; }, [0, -1, 0]); }

// ── Golfsztrom: wstęga prądu nad szczytem „Szpilki” i kapelusz, którego ktoś nie przytrzymał ─────────────────────────────
function prad(Z) {
  Z.na('prad'); for (const [i, h, w, moc, dl, y] of [[0, 1272, 16, 1.5, 340, 0], [1, 1246, 9, 1.05, 290, 30], [2, 1222, 5.5, .8, 240, -26], [3, 1290, 4.5, .9, 290, 44]]) wstega(Z, { y, h, dl, w, moc, amp: 19 * (1 - .22 * i), czest: 5.2 + .5 * i, faza: i * .7, a: B.turkus, b: m2(B.koral, B.krem, 1.15, .05), glab: 60 });
  const k = [...B.krem, .95], t = [1.15, .10, .05, 1.25], c = [...m2(B.krem, B.zloto, .55, .25), .7]; Z.na('kapelusz').tocz([0, 0, 0], [[84, -4, k], [86, 0, [...B.krem, 1.6]], [78, 1, k], [46, -2, k], [41, -1, t], [40, 13, t], [39.5, 14, k], [36, 34, k], [30, 41, k], [16, 38, k], [0, 34, k]], 36).tocz([0, 0, 0], [[0, 32, c], [35, 32, c], [40, -3, c], [84, -4, c]], 36);
}

// ── Tarcza loterii w osi Koła ─────────────────────────────────────────────────────────────────────────────────────────────
function tarcza(Z, A) {
  const g = 13; Z.na('tarcza'); for (const tyl of [false, true]) { const y = tyl ? g : -g; Z.krag(y, [190, 262, 330, 404, 478], [...B.krem, 1], R.TARCZA, 96, tyl).krag(y, [478, 519, 560, 566], [...B.krem, 1], R.TARCZA, 96, tyl); }
  Z.obrecz(566, -g, g, [...B.zloto, 1.7], R.GLADKI, 96).obrecz(190, -g, g, [...B.zloto, 1.2], R.TARCZA, 96, true, () => [0, 1, 0, 0]);
  for (let i = 0; i < 24; i++) { const a = (i + .5) * TAU / 24, c = Math.cos(a), s = Math.sin(a), t = POLA_TARCZY[i], w = [50, 38, 29, 23][t.length - 1]; for (const e of [-1, 1]) { Z.napis(A.napisy.get(t), [432 * c - w * .5 * c, e * (g + 2.5), 432 * s - w * .5 * s], w, [...(i % 2 ? [.10, .03, .01] : B.krem), i % 2 ? .8 : 1.5], 1, [[-s * e, 0, c * e], [c, 0, s]]); } Z.kula([560 * Math.cos(i * TAU / 24), 0, 560 * Math.sin(i * TAU / 24)], [8, g + 8, 8], [...B.krem, 1.9], 8); }
  Z.na('biegnaca').kula([0, 0, 0], 21, [...B.krem, 4.5], 16);
  Z.na('wskazowka'); for (const y of [-g - 14, g + 14]) { const n = [0, Math.sign(y), 0], a = Z.w([-30, y, 676], n, [...B.koral, 1.1], R.GLADKI), b = Z.w([30, y, 676], n, [...B.koral, 1.1], R.GLADKI), c = Z.w([0, y, 548], n, [...B.krem, 2.2], R.GLADKI), d = Z.w([0, y, 640], n, [...B.koral, 2], R.GLADKI); Z.t(a, d, c); Z.t(d, b, c); }
}

// ── Żeton „Wiru” ──────────────────────────────────────────────────────────────────────────────────────────────────────────
function zeton(Z) {
  const g = WYMIARY.zetonGrub, r = WYMIARY.zeton, k = [...B.krem, 1]; Z.na('zeton'); for (const tyl of [false, true]) { const s = tyl ? 1 : -1; Z.krag(s * g, [0, 104, 207], k, R.ZETON, 96, tyl); Z.plat(96, 1, R.ZETON, (a, b) => { const A = a * TAU, q = b ? r : 207, c = Math.cos(A), z = Math.sin(A); return [[q * c, s * (b ? 17 : g), q * z], [c * .62, s * .78, z * .62], k, q]; }); }
  Z.obrecz(r, -17, 17, k, R.RANT, 96); for (const tyl of [false, true]) Z.krag((tyl ? 1 : -1) * 46, [0, 78, 152], k, R.ZETON, 72, tyl, [1, 0, 0, 0]);      // spirala unosi się nad licem: przy obrocie widać głębię
  Z.obrecz(236, -2.2, 2.2, [...B.fiolet, 2.2], R.GLADKI, 96); Z.na('kulka').kula([0, 0, 0], 13, [...B.krem, 4.5], 14);
}

// ── Meduza ────────────────────────────────────────────────────────────────────────────────────────────────────────────────
function meduza(Z) {
  Z.na('meduza'); for (const [w, skala] of [[0, 1], [1, .47]]) Z.plat(w ? 36 : 96, w ? 10 : 22, R.DZWON, (a, b) => { const A = a * TAU, q = .02 + b * (w ? 1.55 : PI / 2 + .22); return [[Math.sin(q) * Math.cos(A), Math.sin(q) * Math.sin(A), Math.cos(q)], [Math.sin(q) * Math.cos(A), Math.sin(q) * Math.sin(A), Math.cos(q)], w ? [...B.koral, .8] : [...B.turkus, 1], b, [q, A, w, skala]]; });
  for (let i = 0; i < 14; i++) Z.plat(26, 2, R.RAMIE, (s, v) => { const A = i * TAU / 14 + .2, q = ob((s - .4) / .55, 0, 1), k = q * q * (3 - 2 * q); return [[s, v * 2 - 1, 0], [Math.cos(A), Math.sin(A), 0], [...m2(B.turkus, B.koral, 1 - k, k * 1.2), .95], v * 2 - 1, [A, i, 0, 250 + 130 * los(i, 4)]]; }, [Math.cos(i * TAU / 14 + .2), Math.sin(i * TAU / 14 + .2), 0]);
  for (let i = 0; i < 5; i++) Z.plat(30, 4, R.RAMIE, (s, v) => { const A = i * TAU / 5; return [[s, v * 2 - 1, 0], [Math.cos(A), Math.sin(A), 0], [...m2(B.koral, B.krem, .85, .30 * (1 - s)), .85], v * 2 - 1, [A, i, 1, 215]]; }, [Math.cos(i * TAU / 5), Math.sin(i * TAU / 5), 0]);
}

// ── Latająca ryba: E = (udział fali ciała, machnięcie, wychylenie w bok, faza) ───────────────────────────────────────────
function ryba(Z) {
  const D = WYMIARY.ryba, pr = (s) => 48 * Math.sin(PI * ob(s * .93 + .05, 0, 1)) ** .75 * (1 - .45 * s), gl = (a, b, x) => { const t = ob((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }; Z.na('ryba');
  Z.plat(40, 28, R.RYBA, (s, b) => { const q = b * TAU, r = pr(s), k = gl(-.2, .9, Math.sin(q)), n = [(pr(Math.max(0, s - .02)) - pr(Math.min(1, s + .02))) / (D * .04) * -1, -Math.cos(q) / .7, Math.sin(q)]; return [[(.45 - s) * D, -Math.cos(q) * r * .7, Math.sin(q) * r], n, [...m2(B.turkus, B.lod, 1 - k * .9, k * 1.25), .85], s, [s, 0, 0, 0]]; });
  for (const y of [-1, 1]) Z.kula([D * .365, y * 21, 12], [8, 5, 8], [...B.krem, 3.4], 12, [.08, 0, 0, 0]).kula([D * .372, y * 25.4, 12], [3.6, 2, 3.6], [.004, .02, .05, .4], 8, [.08, 0, 0, 0]);
  const pletwa = (x0, z0, k, gor, bok, y, n = 26) => Z.plat(n, 8, R.SKRZYDLO, (N, M) => { const ko = .30 + 1.05 * N, dl = 300 * k * Math.sin(PI * (.30 + .52 * N)) ** 1.2 * (1 - .035 * Math.abs(Math.sin(N * PI * 9))), p = [x0 - Math.cos(ko) * dl * M, y * (12 * k + Math.sin(ko) * dl * M * bok), z0 + Math.sin(ko) * dl * M * gor]; return [p, [0, -gor * y, bok].map((v) => v), [...m2(B.fiolet, B.turkus, .55, .60), .30 + .70 * M], N, [.28, M * y * k, 0, M]]; }, [0, -y * gor, bok]);
  for (const y of [-1, 1]) { pletwa(D * .17, 8, 1, .78, .60, y); pletwa(-D * .10, -14, .42, -.46, .62, y, 16); }
  Z.plat(14, 4, R.SKRZYDLO, (N, M) => { const x = -D * (.04 + .22 * N), h = 62 * Math.sin(PI * (.25 + .70 * N)) * M; return [[x - 34 * M, 0, 30 * (1 - N * .55) + h], [0, -1, 0], [...m2(B.fiolet, B.turkus, .45, .7), .35 + .5 * M], N, [.55 + .2 * N, 0, 0, M]]; }, [0, -1, 0]);
  for (const z of [1, -1]) { const o = z > 0 ? 158 : 132; Z.plat(14, 2, R.SKRZYDLO, (n, v) => { const w = 23 * Math.sin(PI * ob(n * .82 + .16, 0, 1)) ** .8 * (v * 2 - 1), k = gl(.25, 1, n); return [[-.55 * D - o * n ** 1.25 + w * .75, 0, z * o * .92 * n ** .8 + w * z * .5], [0, -1, 0], [...m2(B.turkus, B.koral, 1 - k, k * 1.15), .95], n * .5, [1, 0, 1, .55 + n * .4]]; }, [0, -1, 0]); }
}

// ── Pięć kart nad „Wachlarzem” ────────────────────────────────────────────────────────────────────────────────────────────
function karty(Z, A) {
  const X = WYMIARY.kartaX, H = WYMIARY.kartaZ; for (let i = 0; i < 5; i++) { Z.na('karta' + i); const kier = i % 2, k = kier ? [1.25, .16, .10] : [.42, .86, 1.25], O = obrysPokladu(-X, X, H, 16, 5), N = O.length - 1;
    Z.plat(1, 1, R.KARTA, (a, b) => [[(a * 2 - 1) * X, 0, (b * 2 - 1) * H], [0, -1, 0], [...k, 1], 0, [kier, i, 0, 0]]);
    Z.plat(N, 1, R.GLADKI, (a, b) => { const p = O[Math.round(a * N)]; return [[p[0], b * 7, p[1]], [p[2], 0, p[3]], [...m2(B.lod, B.krem, .8, .25), 1.35]]; });
    const w = 34, t = A.napisy.get(KARTY[i]); Z.napis(t, [-X + 28, -1.5, H - 24 - w], w * (KARTY[i].length > 1 ? .82 : 1), [...k, 1.8], 1).napis(t, [X - 28, -1.5, -H + 24 + w], w * (KARTY[i].length > 1 ? .82 : 1), [...k, 1.8], 1, [[-1, 0, 0], [0, 0, -1]]); }
}

/** Strzałki w dół nad Targiem Zero: E.x — faza rzędu. */
function strzalki(Z) {
  Z.na('strzalki'); for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) { const a = j * PI / 2, d = [Math.cos(a), Math.sin(a)], w = (q, z) => [d[0] * 120 - d[1] * q, d[1] * 120 + d[0] * q, z], o = [[-58, 36], [0, 0], [58, 36], [58, 15], [0, -21], [-58, 15]].map(([q, z], nr) => Z.w(w(q, z), [d[0], d[1], 0], [...B.magenta, 1], R.STRZALKA, nr < 3 ? 1 : 0, [i / 6, q / 58, 0, 0])); for (const [p, q, r] of [[0, 1, 4], [0, 4, 5], [1, 2, 3], [1, 3, 4]]) Z.t(o[p], o[q], o[r], [d[0], d[1], 0]); }
}

/**
 * SNOPY światła: od rzutnika na budowli (c0, promień) do spodu bryły. Miejsca w planie; `cel` — ramka, za którą snop idzie (ryba), inaczej punkt stały.
 * `pyl` — drobiny w świetle. LUNY — odblask hologramu na wodzie pod nim: [x, g, h, promień].
 */
export const SNOPY = Object.freeze([
  { holo: 'rejs', c0: ['manta', 95, 325, 640], r0: 24, c1: ['manta', 60, 40, 1030], r1: 230, barwa: B.turkus, pyl: 220 },
  { holo: 'zeton', c0: ['wir', 0, 0, 918], r0: 118, c1: ['wir', 0, 0, 1262], r1: 214, barwa: B.fiolet, pyl: 240 },
  { holo: 'meduza', c0: ['meduza', 0, 0, 352], r0: 56, c1: ['meduza', 0, 0, 660], r1: 172, barwa: B.turkus, pyl: 200 },
  { holo: 'rozdanie', c0: ['wachlarz', 0, 0, 1240], r0: 46, c1: ['wachlarz', 0, 0, 1700], r1: 250, barwa: B.lod, pyl: 200 },
  { holo: 'ryba', c0: ['park', 0, 0, 26], r0: 150, cel: 'ryba', r1: 90, barwa: B.turkus, pyl: 260 },
  { holo: 'golfsztrom', c0: ['szpilka', 0, 0, 1203], r0: 9, c1: ['szpilka', 60, -230, 1300], r1: 150, barwa: m2(B.koral, B.krem, .6, .3), pyl: 120 },
  { holo: 'dno', c0: ['targ', 0, 0, -2140], r0: 96, c1: ['targ', 0, 0, -1930], r1: 150, barwa: B.magenta, pyl: 160 },
  // tarczę trzyma w powietrzu sześć wiązek z wewnętrznego brzegu górnego łuku Koła
  ...[8, 41, 73, 107, 139, 172].map((kolo) => ({ holo: 'fortuna', kolo, r0: 7, r1: 34, barwa: B.zloto, pyl: 40 }))
]);
export const LUNY = Object.freeze([
  { holo: 'rejs', m: ['manta', 95, 700], h: 16, r: 900, barwa: B.turkus, moc: .8 }, { holo: 'golfsztrom', m: ['szpilka', 60, 120], h: 16, r: 620, barwa: m2(B.koral, B.krem, .8, .2), moc: .5 }, { holo: 'zeton', m: ['wir', 60, 420], h: 16, r: 980, barwa: B.fiolet, moc: 1 },
  { holo: 'meduza', m: ['meduza', 120, 300], h: 16, r: 700, barwa: B.turkus, moc: .9 }, { holo: 'ryba', m: ['park', 0, 0], h: 16, r: 720, barwa: m2(B.turkus, B.fiolet, .8, .3), moc: .8 }, { holo: 'rozdanie', m: ['wachlarz', 0, 420], h: 16, r: 980, barwa: B.lod, moc: .7 }, { holo: 'dno', m: ['targ', 0, 0], h: -2149, r: 460, barwa: B.magenta, moc: 1.1 }
]);
function swiatlo(Z, holo) {
  Z.na('stala'); LUNY.forEach((l, nr) => { if (l.holo === holo) Z.plat(40, 3, R.LUNA, (a, b) => [[Math.cos(a * TAU) * b, Math.sin(a * TAU) * b, 0], [0, 0, 1], [...l.barwa, l.moc], b, [nr, 0, 0, 0]], [0, 0, 1]); });
  SNOPY.forEach((s, nr) => { if (s.holo !== holo) return; const k = [...s.barwa, 1];
    Z.plat(48, 6, R.SNOP, (a, b) => [[Math.cos(a * TAU), Math.sin(a * TAU), b], [Math.cos(a * TAU), Math.sin(a * TAU), 0], k, b, [nr, a, 0, 0]], null); Z.plat(40, 2, R.SOCZEWKA, (a, b) => [[Math.cos(a * TAU) * b, Math.sin(a * TAU) * b, 0], [0, 0, 1], k, b, [nr, a, 0, 0]], [0, 0, 1]);
    for (let i = 0; i < s.pyl; i++) { const o = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => Z.w([x, y, 0], [los(i, nr + .3), los(i, nr + 5.1), los(i, nr + 9.7)], k, R.PYL, 0, [nr, los(i, nr + 2.2), los(i, nr + 7.9), los(i, nr + 3.3)])); Z.I.push(o[0], o[1], o[2], o[0], o[2], o[3]); } });
}

/** Neony: `szyldy` — [{ p, prawo, przod, t, barwa, pion, wys }] w ramie miasta. */
function neony(Z, A, szyldy) {
  Z.na('stala'); for (const q of szyldy) {
    const N = A.napisy.get(q.t), k = B[q.barwa], F = q.przod, up = [0, 0, 1], w = q.wys, n = N.znaki.length, dal = (d) => q.p.map((x, i) => x + F[i] * d), dl = q.pion ? w * (n * 1.22 + .5) : w * (N.szer + 1.1), sz = q.pion ? w * 1.75 : w * 1.75, X = q.pion ? sz : dl, H = q.pion ? dl : sz;
    const o = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => Z.w(dal(0).map((x, i) => x + q.prawo[i] * a * X / 2 + up[i] * b * H / 2), [X, H, 0], [...k, 1], R.NAPIS, 0, [a, b, 3, w])); Z.I.push(o[0], o[1], o[2], o[0], o[2], o[3]);
    if (!q.pion) { Z.napis(N, [q.p[0] + F[0] * .8, q.p[1] + F[1] * .8, q.p[2] - w / 2], w, [...k, 1], 2, [q.prawo, up]); continue; }
    // litery jedna pod drugą: każda to wycinek okna napisu
    N.znaki.forEach((z, i) => { const c = (N.lewy + z.x + z.w / 2) / N.oknoSzer, pol = (z.w / 2 + .17) / N.oknoSzer, y0 = H / 2 - w * (.30 + 1.22 * i + 1), o2 = [[-1, 0], [1, 0], [1, 1], [-1, 1]].map(([a, b]) => { const zc = b ? 1.38 : -.24, X2 = a * (z.w / 2 + .17) * w; return Z.w(dal(.8).map((x, j) => x + q.prawo[j] * X2 + up[j] * (y0 + zc * w)), [N.u0, N.u1, N.v0], [...k, 1], R.NAPIS, N.v1, [c + a * pol, (zc + MARGINES.dol) / N.oknoWys, 2, w]); }); Z.I.push(o2[0], o2[1], o2[2], o2[0], o2[2], o2[3]); });
  }
}

/** Wszystkie hologramy w jednej siatce. `A` — atlas napisów, `szyldy` — neony z miejscami. */
export function zbudujHologramy(A, szyldy = []) {
  const Z = new Zbior(), H = HOLOGRAMY_MIASTA, bryly = { rejs: statek, golfsztrom: prad, fortuna: tarcza, zeton, meduza, ryba, rozdanie: karty, dno: strzalki };
  for (const [n, h] of Object.entries(H)) {
    Z.zacznij(n); swiatlo(Z, n); bryly[n](Z, A);
    if (n === 'ryba') { Z.na('skok'); for (let i = 0; i < 260; i++) { const o = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => Z.w([x, y, 0], [los(i, 1.3) * 2 - 1, los(i, 6.1) * 2 - 1, los(i, 2.7) * 2 - 1], [...m2(B.turkus, B.krem, .6, .5), 1], R.KROPLA, 0, [los(i, 4.4), los(i, 8.8), 0, 0])); Z.I.push(o[0], o[1], o[2], o[0], o[2], o[3]); } }
    Z.na('n_' + n).napis(A.napisy.get(h.haslo[0]), [0, 0, 0], h.napis.wys, [...h.lico, 1], 0); if (h.haslo[1]) Z.napis(A.napisy.get(h.haslo[1]), [0, 0, -h.napis.wys * (h.podpis * 1.42)], h.napis.wys * h.podpis, [...m2(h.lico, B.krem, .55, .45), .9], 0);
  }
  Z.zacznij('neony'); neony(Z, A, szyldy); Z.zamknij();
  return { poz: Float32Array.from(Z.P), nor: Float32Array.from(Z.N), kol: Float32Array.from(Z.K), dane: Float32Array.from(Z.D), opis: Float32Array.from(Z.E), idx: Uint32Array.from(Z.I), kawalki: Z.kawalki };
}
