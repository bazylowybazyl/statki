// POLE BRYŁ MIASTA ROZRYWKI PALMA NOVA (czyste: bez three, DOM i okna; liczy je worker fizyki). Umowa: docs/nowa-gra/KONTRAKT-kolizje-ringu.md.
//
// Co tu stoi: grunt miasta z rastra układu (`woda.js`) aż do granicy z dawnym miastem, mury i półki Zapadliska, dno pod wodą i nieruchome modele zestawu
// od 20 m promienia. Woda nie jest bryłą: twarde jest dopiero dno `GLEBOKOSC` metrów pod lustrem, więc okręt może usiąść na wodzie. Łodzie, gondole,
// składy kolejki, belka jej toru i drzewa nie są w polu. Źródło Welonu (`welon_*`) stoi tylko nad dużą Ziemią i nie ma go w siatce `DAL_B`, wspólnej dla obu planet. Kadłub z wyciętym ujściem, nabrzeże i próg portu należą do pola kanału.
//
//   const pole = utworzRozrywke21({ uklad: orbita.miastoB.uklad, dane: odczytajRozrywke21(bajty) });      // jak w `miasto21.js`: zbierz, odstep, wPoblizu
import { X0 } from '../../miastoB/uklad.js';
import { BULWAR_GRANICY, H_BULWARU_GRANICY, POD_PLYTA, SKARPA } from '../../miastoB/morzeDane.js';
import { maZrodloWelonu, modelZrodla } from '../../miastoB/welon.js';
import { PLAN_TN } from '../dzielnice21.js';
import { PYT, odPudla, odczytajCegly, pytajCegly } from './cegly21.js';
import { PEWNE_MIASTA, RODZAJ_MIASTA21 as R } from './miasto21.js';

const { sin, cos, sqrt, abs, floor, round } = Math;
/** Twarde dno pod lustrem wody [m]. */
export const GLEBOKOSC = 25;
/** Odległość od modeli z daleka: węzły co `krata` × `pietro` metrów planu od `od`, bajt = 2 m. `zapas` — pół przekątnej oczka. */
export const DAL_B = Object.freeze({ od: [-1536, -1536, -2624], krata: 128, pietro: 64, n: [314, 103, 86], krok: 2, zapas: 96 });
const DALEKO = 140, SZUKA = 200, KOMORKA = 128, OX = -2560, OG = -2560, NX = 326, NG = 134;
/** Podkład kadłuba za murami i pod półkami Zapadliska (`kadlubUjscia.js`), wierzch nabrzeża i sala za Bramą Drugiego Dna [° elipsy]. */
/** Lico podkładu Zapadliska od strony kanału [m planu]: tu się zaczyna, tuż za przodem bastionów. */
const LICO_PODKLADU = -974;
const ZA_MUREM = 14, POD_POLKA = 8, H_NABRZEZA = 19, BRAMA_DNA = [28, 86];

/** Rozpakowany `rozrywka21.bin`: linia JSON { n, modele: [[id, środek x, y, z, promień]], odcisk }, 10 × n liczb Float32 (numer modelu, x, g, h, obrót, pochylenie, przechył [rad], skala × 3), siatka `DAL_B`, worek cegieł. */
export function odczytajRozrywke21(bajty) {
  const k = bajty.indexOf(10), opis = JSON.parse(new TextDecoder().decode(bajty.subarray(0, k))), n = opis.n, nd = DAL_B.n[0] * DAL_B.n[1] * DAL_B.n[2]; let o = k + 1;
  const miejsca = new Float32Array(bajty.slice(o, o + 40 * n).buffer); o += 40 * n; const dal = bajty.slice(o, o + nd); for (let i = 1; i < nd; i++) dal[i] = dal[i] + dal[i - 1] & 255; o += nd;
  return { opis, n, miejsca, dal, pola: odczytajCegly(bajty.subarray(o)).pola };
}

/** Kwaternion egzemplarza jak w `zestawListy.js`: obrót wokół Z, potem pochylenie i przechył w osiach modelu → macierz 3 × 3 (kolumny: osie modelu). */
export function osieEgzemplarza(z, y, x, M, o) {
  const cz = cos(z / 2), sz = sin(z / 2), cy = cos(y / 2), sy = sin(y / 2), cx = cos(x / 2), sx = sin(x / 2), a = sx * cy * cz - cx * sy * sz, b = cx * sy * cz + sx * cy * sz, c = cx * cy * sz - sx * sy * cz, w = cx * cy * cz + sx * sy * sz;
  M[o] = 1 - 2 * (b * b + c * c); M[o + 1] = 2 * (a * b + c * w); M[o + 2] = 2 * (a * c - b * w); M[o + 3] = 2 * (a * b - c * w); M[o + 4] = 1 - 2 * (a * a + c * c); M[o + 5] = 2 * (b * c + a * w); M[o + 6] = 2 * (a * c + b * w); M[o + 7] = 2 * (b * c - a * w); M[o + 8] = 1 - 2 * (a * a + b * b);
}

export function utworzRozrywke21({ uklad: U, dane }) {
  const o = U.orbita, r = U.r, { n, miejsca: E, dal } = dane, Z = U.dane.zapadlisko, P = Z.pietra, W = U.woda, G_ = U.granica, KO = U.dane.kolo, os = U.dane.os * Math.PI / 180, cO = cos(os), sO = sin(os), modele = dane.opis.modele.map(([id]) => dane.pola[id] ?? null), kule = dane.opis.modele, zrodlo = kule.map(([id]) => modelZrodla(id)), jest = (i) => maZrodloWelonu(o) || !zrodlo[E[10 * i]];
  // ── Egzemplarze w ramie miasta (styczna w X0): miejsce, osie, odwrotność skali ──
  const M = new Float64Array(17 * n), KU = new Float64Array(4 * n), wy = { x: 0, y: 0, z: 0, kat: 0 }, pole = [], kosze = Array.from({ length: NX * NG }, () => []);
  for (let i = 0; i < n; i++) {
    const q = 10 * i, w = 17 * i, F = modele[E[q]]; pole.push(F); if (!jest(i)) continue; U.rama(E[q + 1], E[q + 2], E[q + 3], wy); M[w] = wy.x; M[w + 1] = wy.y; M[w + 2] = wy.z; osieEgzemplarza(wy.kat - E[q + 4], -E[q + 5], -E[q + 6], M, w + 3); M[w + 12] = 1 / E[q + 7]; M[w + 13] = 1 / E[q + 8]; M[w + 14] = 1 / E[q + 9]; M[w + 15] = Math.min(E[q + 7], E[q + 8], E[q + 9]);
    { const [, a, b, c, R_] = kule[E[q]], x = a * E[q + 7], y = b * E[q + 8], z = c * E[q + 9]; for (let k = 0; k < 3; k++) KU[4 * i + k] = M[w + k] + M[w + 3 + k] * x + M[w + 6 + k] * y + M[w + 9 + k] * z; KU[4 * i + 3] = R_ * Math.max(E[q + 7], E[q + 8], E[q + 9]) + 14; }
    // komórki planu, których dotyka rzut pudła
    let x0 = 1e9, x1 = -1e9, g0 = 1e9, g1 = -1e9; for (let c = 0; c < 8; c++) { const x = (c & 1 ? F.x1 : F.x0) * E[q + 7], y = (c & 2 ? F.y1 : F.y0) * E[q + 8], z = (c & 4 ? F.z1 : F.z0) * E[q + 9]; U.zRamy(M[w] + M[w + 3] * x + M[w + 6] * y + M[w + 9] * z, M[w + 1] + M[w + 4] * x + M[w + 7] * y + M[w + 10] * z, 0, wy); x0 = Math.min(x0, wy.x); x1 = Math.max(x1, wy.x); g0 = Math.min(g0, wy.g); g1 = Math.max(g1, wy.g); }
    for (let b = Math.max(0, floor((g0 - OG) / KOMORKA)); b <= Math.min(NG - 1, floor((g1 - OG) / KOMORKA)); b++) for (let a = Math.max(0, floor((x0 - OX) / KOMORKA)); a <= Math.min(NX - 1, floor((x1 - OX) / KOMORKA)); a++) kosze[a + NX * b].push(i);
  }
  // Zasięg całego miasta: tarasy z budynkami na ścianie zawiniętego miasta (`polka_*`) sięgają 13,7 km w głąb i 5,6 km w górę, dalej niż siatka `DAL_B`.
  // Modele, które z niej wystają, mają własną listę kul, więc nad resztą miasta pole dalej wie, że jest pusto.
  let gMax = 11400, hMax = 2800; const W2 = DAL_B.od[1] + (DAL_B.n[1] - 2) * DAL_B.krata, H2 = DAL_B.od[2] + (DAL_B.n[2] - 2) * DAL_B.pietro, wystaja = [];
  for (let i = 0; i < n; i++) { if (!jest(i)) continue; const R_ = KU[4 * i + 3]; U.zRamy(KU[4 * i], KU[4 * i + 1], KU[4 * i + 2], wy); if (wy.g + R_ <= W2 && wy.h + R_ <= H2) continue; wystaja.push(i); gMax = Math.max(gMax, wy.g + R_); hMax = Math.max(hMax, wy.h + R_); }
  const ZRODLO = Int32Array.from({ length: n }, (_, i) => i).filter((i) => zrodlo[E[10 * i]] && jest(i)), WYS = Int32Array.from(wystaja), G_DO = gMax + PEWNE_MIASTA, H_DO = hMax + PEWNE_MIASTA;
  const od = new Uint32Array(NX * NG + 1); kosze.forEach((w, g) => { od[g + 1] = od[g] + w.length; }); const spis = Uint16Array.from(kosze.flat());
  const Mp = U.mapy;
  const G = new Float64Array(4), V = new Float64Array(8), GR = new Float64Array(3);
  /** Twardy grunt miasta w (GR[0], GR[1]) [m nad tarasem]; −1e4 — nie ma go (kanał, Zapadlisko, dawna płyta). Skarpa przy granicy jak w `przytnijGrunt`. */
  function grunt() {
    const x = GR[0], g = GR[1]; if (g < 0 || W.promienZapadu(x, g) < 1 || !W.wObszarze(x, g)) return -1e4; let h = W.grunt(x, g); const woda = W.poziom(x, g) !== null; if (woda) h -= GLEBOKOSC;
    if (G_) { const d = G_.odleglosc(x, g < PLAN_TN.zalom - 40 ? g : PLAN_TN.zalom - 40); if (d > 0) return -1e4; if (woda && d > -BULWAR_GRANICY) h = Math.max(h, H_BULWARU_GRANICY - .12 * (d + BULWAR_GRANICY) - 5); if (d > -SKARPA) { const t = -d / SKARPA; h = POD_PLYTA + (h - POD_PLYTA) * t * t * (3 - 2 * t); } }
    return h;
  }
  // ── Twardy grunt w węzłach rastra i najwyższy w kratkach 4 i 16 oczek ──
  const nx_ = Mp.nx, ny_ = Mp.ny, KR = Mp.krok, H = new Float32Array(nx_ * ny_), h4x = Math.ceil(nx_ / 4), h4g = Math.ceil(ny_ / 4), h16x = Math.ceil(nx_ / 16), h16g = Math.ceil(ny_ / 16), H4 = new Float32Array(h4x * h4g).fill(-1e4), H16 = new Float32Array(h16x * h16g).fill(-1e4), DZIURA = -9e3;
  for (let j = 0; j < ny_; j++) for (let i = 0; i < nx_; i++) { GR[0] = Mp.x0 + i * KR; GR[1] = Mp.g0 + j * KR; const v = H[j * nx_ + i] = grunt(), a = (i >> 2) + h4x * (j >> 2), b = (i >> 4) + h16x * (j >> 4); if (v > H4[a]) H4[a] = v; if (v > H16[b]) H16[b] = v; }
  /** Grunt w (GR[0], GR[1]) → GR[2], z rastra; przy wodzie, na stromiźnie i na skraju miasta, gdzie rogi oczka się różnią, liczony wprost. */
  function gruntR() {
    const u = (GR[0] - Mp.x0) / KR, v = (GR[1] - Mp.g0) / KR; if (!(u >= 0 && v >= 0 && u < nx_ - 1 && v < ny_ - 1)) { GR[2] = -1e4; return; } const i = u | 0, j = v | 0, k = j * nx_ + i, a = u - i, b = v - j, p = H[k], q = H[k + 1], r_ = H[k + nx_], s = H[k + nx_ + 1];
    const lo = Math.min(p, q, r_, s); if (lo > DZIURA && Math.max(p, q, r_, s) - lo < 8) { GR[2] = (p * (1 - a) + q * a) * (1 - b) + (r_ * (1 - a) + s * a) * b; return; }
    GR[2] = p < DZIURA && q < DZIURA && r_ < DZIURA && s < DZIURA ? -1e4 : grunt();
  }
  /** Miejsce w planie V[0…2] (x, g, h). Styk zapisuje (x, g, h) normalnej jako wzdłuż, −bok, góra. */
  function wpisz(Q, d, x, g, h, rodzaj) { const l = sqrt(x * x + g * g + h * h), q = l > 1e-9 ? 1 / l : 0; Q[3] = d; Q[4] = x * q; Q[5] = -g * q; Q[6] = h * q; Q[7] = rodzaj; }
  function teren(Q) {
    const x = V[0], g = V[1], h = V[2]; if (g < -PEWNE_MIASTA) return; GR[0] = x; GR[1] = g; gruntR(); const H0 = GR[2]; let d = 1e9, nx = 0, ng = 0, nh = 1;
    if (H0 > DZIURA) {
      const o_ = h - H0, K = 30; if (o_ < -PEWNE_MIASTA) { wpisz(Q, -PEWNE_MIASTA, 0, 0, 1, R.rozrywka); return; }
      GR[0] = x + K; gruntR(); const hp = GR[2]; GR[0] = x - K; gruntR(); const hm = GR[2]; GR[0] = x; GR[1] = g + K; gruntR(); const gp = GR[2]; GR[1] = g - K; gruntR(); const gm = GR[2];
      if (hp > DZIURA && hm > DZIURA) nx = (hm - hp) / (2 * K); if (gp > DZIURA && gm > DZIURA) ng = (gm - gp) / (2 * K); nh = 1 / sqrt(1 + nx * nx + ng * ng); nx *= nh; ng *= nh; d = o_ * nh;
    }
    // Zbocze z boku bywa bliżej niż grunt pod spodem. Kratki, których najwyższy punkt nie może być bliżej, odpadają całe; w reszcie liczą się węzły rastra.
    if (d > 20) {
      let z = d < Q[3] ? d : Q[3], z2 = z * z; const i0 = Math.max(0, floor((x - z - Mp.x0) / KR)), i1 = Math.min(nx_ - 1, Math.ceil((x + z - Mp.x0) / KR)), j0 = Math.max(0, floor((g - z - Mp.g0) / KR)), j1 = Math.min(ny_ - 1, Math.ceil((g + z - Mp.g0) / KR));
      for (let b = j0 >> 4; b <= j1 >> 4; b++) for (let a = i0 >> 4; a <= i1 >> 4; a++) {
        if (poza(a, b, 16, H16[a + h16x * b]) >= z2) continue;
        for (let q = Math.max(b * 4, j0 >> 2); q <= Math.min(b * 4 + 3, j1 >> 2); q++) for (let p = Math.max(a * 4, i0 >> 2); p <= Math.min(a * 4 + 3, i1 >> 2); p++) {
          if (poza(p, q, 4, H4[p + h4x * q]) >= z2) continue;
          for (let j = q * 4; j < Math.min(ny_, q * 4 + 4); j++) for (let i = p * 4; i < Math.min(nx_, p * 4 + 4); i++) { const v = H[j * nx_ + i]; if (v < DZIURA) continue; const dx = x - Mp.x0 - i * KR, dg = g - Mp.g0 - j * KR, dh = h > v ? h - v : 0, w = dx * dx + dg * dg + dh * dh; if (w < z2) { z2 = w; nx = dx; ng = dg; nh = dh; d = -1; } }
        }
      }
      if (d === -1) d = Math.max(1, sqrt(z2) - 4); else if (d >= Q[3]) return;      // węzeł leży do 14 m obok najbliższego miejsca zbocza
    }
    if (d < Q[3]) wpisz(Q, d, nx, ng, nh, R.rozrywka);
  }
  /** Kwadrat najmniejszej możliwej odległości do gruntu w kratce `k` × `k` oczek, której najwyższy punkt ma wysokość `top`. */
  function poza(a, b, k, top) {
    if (top < DZIURA) return 1e18; const s = k * KR, x = V[0] - Mp.x0 - a * s, y = V[1] - Mp.g0 - b * s, dx = x < 0 ? -x : x > s ? x - s : 0, dy = y < 0 ? -y : y > s ? y - s : 0, dz = V[2] > top ? V[2] - top : 0; return dx * dx + dy * dy + dz * dz;
  }
  /** Laguna między groblą a brzegiem dawnego tarasu (g < 0): raster gruntu tam nie sięga, a pod wodą jest pusto aż do pokładu. Twarde jest jej dno, tak samo głęboko jak dalej. */
  const DB = U.dane.grobla, LX = (U.pas[0] + DB.x[1]) / 2, LP = (DB.x[1] - U.pas[0]) / 2, LG = (DB.g + 6) / 2, LS = (2 - DB.g) / 2, LH = U.dane.woda - GLEBOKOSC, LD = -426;
  function laguna(Q) {
    const u = V[0] - LX, v = V[1] - LG, w = V[2] - (LH + LD) / 2, a = abs(u) - LP, b = abs(v) - LS, c = abs(w) - (LH - LD) / 2; if (a >= Q[3] || b >= Q[3] || c >= Q[3]) return;
    const A = a > 0 ? a : 0, B = b > 0 ? b : 0, C = c > 0 ? c : 0, r2 = A * A + B * B + C * C;
    if (r2 === 0) { const d = Math.max(a, c); if (d < Q[3]) { if (a > c) wpisz(Q, d, u > 0 ? 1 : -1, 0, 0, R.rozrywka); else wpisz(Q, d, 0, 0, 1, R.rozrywka); } return; }      // w środku wychodzi się w górę: z boków stoi grobla i grunt miasta
    const d = sqrt(r2); if (d < Q[3]) wpisz(Q, d, u > 0 ? A : -A, v > 0 ? B : -B, w > 0 ? C : -C, R.rozrywka);
  }
  /**
   * Podkład kadłuba w Zapadlisku: pierścienie za murami, każdy do spodu półki nad nim, dno pod wodą. Rów pod Kołem i sala za Bramą Drugiego Dna są puste.
   * Od strony kanału podkład kończy się płaskim licem (`LICO_PODKLADU`): kto wejdzie w niego przez bastion, jest wypychany z powrotem do kanału, nie w górę.
   */
  function zapadlisko(Q) {
    const x = V[0], g = V[1], h = V[2], dx = x - Z.x, dg = g > Z.g ? g - Z.g : 0; if (abs(dx) > Z.a + PEWNE_MIASTA || g > Z.g + Z.b + PEWNE_MIASTA || g < LICO_PODKLADU - PEWNE_MIASTA || h > H_NABRZEZA + PEWNE_MIASTA) return;
    const q = sqrt(dx * dx / (Z.a * Z.a) + dg * dg / (Z.b * Z.b)) + 1e-9, ax = dx / (q * Z.a * Z.a), ag = dg / (q * Z.b * Z.b), gr = sqrt(ax * ax + ag * ag) + 1e-12; if (q > 1 + 30 * gr) return;      // dalej za murem rządzi kadłub
    let d = 1e9, nx = 0, ng = 0, nh = 0;
    for (let k = 0; k < P.length; k++) {
      const mur = (P[k][0] - q) / gr + ZA_MUREM, wierzch = k ? P[k - 1][1] - POD_POLKA : H_NABRZEZA, nad = h - wierzch; if (k === 3 && nad < 0) { const kat = Math.atan2(dg / Z.b, dx / Z.a) * 180 / Math.PI; if (kat > BRAMA_DNA[0] && kat < BRAMA_DNA[1]) continue; }
      const e = mur > 0 ? (nad > 0 ? sqrt(mur * mur + nad * nad) : mur) : nad > 0 ? nad : Math.max(mur, nad); if (e >= d) continue; d = e; if (mur > 0 || (nad <= 0 && mur > nad)) { const m = mur > 0 ? mur : 1; nx = -ax / gr * m; ng = -ag / gr * m; nh = nad > 0 ? nad : 0; } else { nx = ng = 0; nh = 1; }
    }
    if (q < P[3][0]) { const e = h - (U.dane.lustroDna - GLEBOKOSC); if (e < d) { d = e; nx = ng = 0; nh = 1; } }
    if (d < 0) {      // rów w półkach pod dolnym łukiem Koła
      const a = x - KO.s[0], b = g - KO.s[1], u = a * cO + b * sO, v = b * cO - a * sO, Rk = KO.r + 240, bok = 190 - abs(u), kon = KO.r + 220 - abs(v); if (bok > 0 && kon > 0) { const e = h - Math.max(KO.h - sqrt(Rk * Rk - v * v), P[3][1]); if (e > 0) { const w = Math.min(bok, kon, e); if (w > 0) { d = w; const s = u > 0 ? -1 : 1; if (w === bok) { nx = s * cO; ng = s * sO; nh = 0; } else { nx = ng = 0; nh = 1; } } } }
    }
    const lico = LICO_PODKLADU - g;      // + przed licem, − za nim
    if (lico > 0) { if (d > 0) { const l = sqrt(nx * nx + ng * ng + nh * nh) || 1, e = sqrt(d * d + lico * lico); nx *= d / l; ng = ng * d / l - lico; nh *= d / l; d = e; } else { d = lico; nx = nh = 0; ng = -1; } } else if (lico > d) { d = lico; nx = nh = 0; ng = -1; }
    if (d < -PEWNE_MIASTA) d = -PEWNE_MIASTA; if (d < Q[3]) wpisz(Q, d, nx, ng, nh, R.rozrywka);
  }

  /** Metry do modeli z siatki `DAL_B`, na pewno nie za dużo, w G[3]; nachylenie w G[0…2]. */
  function zDaleka() {
    const D = DAL_B, [n0, n1, n2] = D.n; let a = (V[0] - D.od[0]) / D.krata, b = (V[1] - D.od[1]) / D.krata, c = (V[2] - D.od[2]) / D.pietro; if (!(a >= 0 && b >= 0 && c >= 0 && a < n0 - 1 && b < n1 - 1 && c < n2 - 1)) {      // poza siatką: tylko to, co z niej wystaje
      G[0] = G[1] = 0; G[2] = 1; G[3] = 1e9; rama_();
      for (let m = 0; m < WYS.length; m++) { const i = 4 * WYS[m], x = V[3] - KU[i], y = V[4] - KU[i + 1], z = V[5] - KU[i + 2], l = sqrt(x * x + y * y + z * z), e = l - KU[i + 3]; if (e < G[3]) { G[3] = e > 0 ? e : 0; const q = l > 1 ? 1 / l : 0; G[0] = (x * V[6] - y * V[7]) * q; G[1] = -(x * V[7] + y * V[6]) * q; G[2] = z * q; } }
      return;
    }
    const i = a | 0, j = b | 0, k = c | 0; a -= i; b -= j; c -= k; const g = i + n0 * (j + n1 * k), g1 = g + n0, g2 = g + n0 * n1, g3 = g2 + n0, v0 = dal[g], v1 = dal[g + 1], v2 = dal[g1], v3 = dal[g1 + 1], v4 = dal[g2], v5 = dal[g2 + 1], v6 = dal[g3], v7 = dal[g3 + 1];
    const p0 = v0 + (v1 - v0) * a, p1 = v2 + (v3 - v2) * a, p2 = v4 + (v5 - v4) * a, p3 = v6 + (v7 - v6) * a, q0 = p0 + (p1 - p0) * b, q1 = p2 + (p3 - p2) * b; G[0] = (((v1 - v0) * (1 - b) + (v3 - v2) * b) * (1 - c) + ((v5 - v4) * (1 - b) + (v7 - v6) * b) * c) / D.krata; G[1] = ((p1 - p0) * (1 - c) + (p3 - p2) * c) / D.krata; G[2] = (q1 - q0) / D.pietro;
    const v = (q0 + (q1 - q0) * c) * D.krok, w = v * v - D.zapas * D.zapas; G[3] = w > 0 ? sqrt(w) : 0; if (ZRODLO.length > 0 && V[1] > 8000) doZrodla();
  }
  /** Źródło Welonu, którego siatka `DAL_B` nie zna: metry do pudeł jego modeli, nie za dużo; nachylenie od środka pudła. */
  function doZrodla() {
    rama_();
    for (let m = 0; m < ZRODLO.length; m++) {
      const i = ZRODLO[m], w = 17 * i, F = pole[i], dx = V[3] - M[w], dy = V[4] - M[w + 1], dz = V[5] - M[w + 2], e = odPudla(F, (dx * M[w + 3] + dy * M[w + 4] + dz * M[w + 5]) * M[w + 12], (dx * M[w + 6] + dy * M[w + 7] + dz * M[w + 8]) * M[w + 13], (dx * M[w + 9] + dy * M[w + 10] + dz * M[w + 11]) * M[w + 14]) * M[w + 15]; if (e >= G[3]) continue;
      const x = V[3] - KU[4 * i], y = V[4] - KU[4 * i + 1], z = V[5] - KU[4 * i + 2], l = sqrt(x * x + y * y + z * z), q = l > 1 ? 1 / l : 0; G[3] = e > 0 ? e : 0; G[0] = (x * V[6] - y * V[7]) * q; G[1] = -(x * V[7] + y * V[6]) * q; G[2] = z * q;
    }
  }
  /** Miejsce V[0…2] w ramie miasta → V[3…5], cosinus i sinus kąta → V[6], V[7]: jak `uklad.rama`, bez obiektu. */
  function rama_() { const kat = (V[0] - X0) / r, RR = r + PLAN_TN.brzeg - V[1], p = sin(kat / 2); V[3] = RR * sin(kat); V[4] = PLAN_TN.brzeg - V[1] - 2 * RR * p * p; V[5] = PLAN_TN.poziom + V[2]; V[6] = cos(kat); V[7] = sin(kat); }
  function modeleObok(Q) {
    zDaleka(); const dd = G[3]; if (dd >= Q[3]) return; if (dd > DALEKO) { wpisz(Q, dd, G[0], G[1], G[2], R.rozrywka); return; }
    rama_();
    const cx = floor((V[0] - OX) / KOMORKA), cg = floor((V[1] - OG) / KOMORKA); komorka(Q, cx, cg); const z = Math.max(1, Math.min(Q[3], SZUKA)), a0 = Math.max(0, floor((V[0] - z - OX) / KOMORKA)), a1 = Math.min(NX - 1, floor((V[0] + z - OX) / KOMORKA)), b0 = Math.max(0, floor((V[1] - z - OG) / KOMORKA)), b1 = Math.min(NG - 1, floor((V[1] + z - OG) / KOMORKA));
    for (let b = b0; b <= b1; b++) for (let a = a0; a <= a1; a++) if (a !== cx || b !== cg) komorka(Q, a, b);
    if (Q[3] > SZUKA) wpisz(Q, SZUKA, 0, 0, 1, R.rozrywka);
  }
  function komorka(Q, a, b) {
    if (a < 0 || b < 0 || a >= NX || b >= NG) return; const g = a + NX * b;
    for (let m = od[g], e = od[g + 1]; m < e; m++) {
      const i = spis[m], u = V[3] - KU[4 * i], v = V[4] - KU[4 * i + 1], t = V[5] - KU[4 * i + 2], rr = KU[4 * i + 3] + (Q[3] > 0 ? Q[3] : 0); if (u * u + v * v + t * t >= rr * rr) continue;
      const w = 17 * i, F = pole[i], dx = V[3] - M[w], dy = V[4] - M[w + 1], dz = V[5] - M[w + 2], x = (dx * M[w + 3] + dy * M[w + 4] + dz * M[w + 5]) * M[w + 12], y = (dx * M[w + 6] + dy * M[w + 7] + dz * M[w + 8]) * M[w + 13], z = (dx * M[w + 9] + dy * M[w + 10] + dz * M[w + 11]) * M[w + 14], sk = M[w + 15];
      if (odPudla(F, x, y, z) * sk >= Q[3]) continue; PYT[0] = x; PYT[1] = y; PYT[2] = z; pytajCegly(F, G); const d = PYT[3] * sk; if (d >= Q[3]) continue;
      const gx = G[0] * M[w + 12], gy = G[1] * M[w + 13], gz = G[2] * M[w + 14], X = M[w + 3] * gx + M[w + 6] * gy + M[w + 9] * gz, Y = M[w + 4] * gx + M[w + 7] * gy + M[w + 10] * gz, Zz = M[w + 5] * gx + M[w + 8] * gy + M[w + 11] * gz;
      // rama jest styczna w X0: w miejscu pytania lot = (cos, −sin), w głąb = −(sin, cos)
      wpisz(Q, d, X * V[6] - Y * V[7], -(X * V[7] + Y * V[6]), Zz, R.rozrywka);
    }
  }

  const [xA, xB] = U.dane.x, B21 = {
    pas: Object.freeze({ bokOd: PLAN_TN.brzeg - gMax, bokDo: PLAN_TN.brzeg + 2200, zOd: PLAN_TN.poziom - 2600, zDo: PLAN_TN.poziom + hMax }),
    zbierz(Q) {
      const x = Q[0] - U.s0 - o.obwod * round((Q[0] - U.s0 - X0) / o.obwod); if (x < xA - 1100 || x > xB + 1100) return; const g = PLAN_TN.brzeg - Q[1], h = Q[2] - PLAN_TN.poziom; if (g < -2600 || g > G_DO || h < -2700 || h > H_DO) return;
      V[0] = x; V[1] = g; V[2] = h; teren(Q); laguna(Q); zapadlisko(Q); modeleObok(Q);
    },
    wPoblizu(luk, bok, z) { const x = luk - U.s0 - o.obwod * round((luk - U.s0 - X0) / o.obwod), g = PLAN_TN.brzeg - bok, h = z - PLAN_TN.poziom; return x > xA - 1100 && x < xB + 1100 && g > -2600 && g < G_DO && h > -2700 && h < H_DO; }
  };
  const Q0 = new Float64Array(8);
  B21.odstep = (luk, bok, z, out) => { Q0[0] = luk; Q0[1] = bok; Q0[2] = z; Q0[3] = PEWNE_MIASTA; Q0[4] = Q0[5] = Q0[6] = Q0[7] = 0; B21.zbierz(Q0); if (out) { out.n[0] = Q0[4]; out.n[1] = Q0[5]; out.n[2] = Q0[6]; out.rodzaj = Q0[7]; } return Q0[3]; };
  return B21;
}
