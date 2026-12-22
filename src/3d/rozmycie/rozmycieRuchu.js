// src/3d/rozmycie/rozmycieRuchu.js
//
// ROZMYCIE RUCHU przy ogromnych prędkościach (nowa gra; słowa użytkownika 2026-12-22: „chyba brakuje nam motion blur do
// ogromnych predkosci”). Reguła `rozmycie-ruchu`; kernele — `rozmycieRuchuTSL.js`; klej gry i F2 — `src/gra/rozmycie/`.
//
// METODA. Kamera gry jedzie z okrętem gracza, więc droga punktu na ekranie w czasie otwarcia migawki wynika wprost z:
// głębi piksela, prędkości gracza i — dla ruchomych brył (statki, platformy) — ich własnej prędkości. Rozmycie NIE zna
// poprzedniej klatki:
//  - długość smugi = prędkość × migawka, taka sama przy 60 i 240 kl./s,
//  - teleport, przestawienie początku buforów, skok, zmiana kamery, pauza i pierwsza klatka nie mają czego pomylić,
//  - obrót i zoom kamery nic nie smużą (rozmywa pęd okrętu, nie mysz).
// Nie VelocityNode + MRT z three: drugi cel kolorów z MSAA w każdym passie sceny, nowy klucz KAŻDEGO pipeline'u gry i
// wektory liczone we wszystkich materiałach, partiach i siatkach instancjonowanych — koszt także w bezruchu.
//
// KOLEJNOŚĆ W KLATCE (`Core3D.render`, tylko gdy `przygotujKlatke` zwróci true): bryły nieprzezroczyste i przezroczyste
// ŚWIATA → rozwiązanie MSAA → kernele → nakładka do celu sceny → reszta przezroczystych (strugi, broń, iskry, pył),
// tarcze, FG → bloom i post. Rzeczy przy graczu rysują się PO rozmyciu, więc zostają ostre bez poświaty.
//
// KONTRAKT DLA GRY (co klatkę, przed `Core3D.render`; układ SCENY, double):
//   zacznij()                             — czysta lista klatki
//   gracz(vx, vy, vz)                     — prędkość układu odniesienia (okręt gracza) [j./s]
//   bryla(x, y, z, R, hx, hy, hz, vx, vy, vz, ostra) — ruchome pudło: środek, macierz obrotu 3 × 3 (wierszami, lokalny →
//     scena), półosie, prędkość [j./s]; `ostra` — należy do gracza (okręt, jego platforma): nigdy się nie smuży
//   cialo(x, y, z, R)                     — ciało niebieskie, którego tarcza zostaje ostra (nie: grunt pod niskim lotem)
import { Vector4 } from 'three/webgpu';
import { BRYLA_VEC4, BRYL_MAX, CIAL_MAX, KAFEL, KAFLI_MAX, zbudujRozmycie } from './rozmycieRuchuTSL.js';

export const ROZMYCIE = {
  /** Migawka przy sile 1 [s] — wzór z Blendera: 1/120 s, 250 m drogi przy 30 km/s. */
  migawka: 1 / 120,
  /** Prędkość WZGLĘDEM GRACZA, od której efekt zaczyna narastać, i od której działa cały [j./s]; poniżej — obraz bez zmian
   *  i bez kosztu. Dopalacz to 1440 j./s, dwa okręty lecące na siebie na dopalaczu — 2880: zwykła walka jest cała pod progiem. */
  od: 3000, pelne: 12000,
  /** Lot nisko nad gruntem planety (zwykły limit 507, dopalacz 1137): przy samej ziemi dopalacz to już pęd. */
  gruntOd: 600, gruntPelne: 1100,
  /** Najdłuższa smuga: ułamek wysokości kadru (miękki sufit). */
  sufit: 0.3
};

/** Ułamek migawki dla prędkości względnej v [j./s]: 0 poniżej `od`, płynnie do 1 przy `pelne`. */
export function udzialPredkosci(v, od = ROZMYCIE.od, pelne = ROZMYCIE.pelne) {
  const x = (v - od) / (pelne - od);
  return x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x);
}

/** Droga [px bufora] punktu o tangensach (tx, ty) i odległości Z po przesunięciu D (osie widoku) — lustro kernela „wektory”. */
export function drogaPx(tx, ty, Z, dx, dy, dz, pxNaTg, sufitPx, out = [0, 0]) {
  let x = (dx + tx * dz) / Z * pxNaTg, y = -(dy + ty * dz) / Z * pxNaTg;
  const k = Math.sqrt(x * x + y * y) / sufitPx, m = 1 / Math.sqrt(1 + k * k);
  out[0] = x * m; out[1] = y * m;
  return out;
}

const F = 19;   // pola bryły: środek 3, R 9, półosie 3, prędkość 3, ostra 1

export class RozmycieRuchu {
  constructor({ scena, glebia }) {
    this.k = zbudujRozmycie({ scena, glebia });
    /** Siła z przełącznika i presetu grafiki: 0 — wyłączone, 1 — migawka wzoru, 2 — dwa razy dłuższa. */
    this.sila = 0;
    /** Lot nisko nad gruntem: progi `gruntOd` / `gruntPelne` dla świata (bryły zostają przy zwykłych). */
    this.nisko = false;
    /** Zgaszone przez grę w tej klatce (skok warpa ma własne efekty prędkości). */
    this.zgaszone = false;
    this.v = new Float64Array(3);
    this.dane = new Float64Array(BRYL_MAX * F);
    this.n = 0;
    this.daneCial = new Float64Array(CIAL_MAX * 4);
    this.nCial = 0;
    this.W = this.H = 0;
    this.stat = { klatki: 0, aktywne: false, udzial: 0, sufitPx: 0, bryly: 0, pominiete: 0 };
  }

  zacznij() { this.n = this.nCial = 0; this.stat.pominiete = 0; this.v[0] = this.v[1] = this.v[2] = 0; }
  gracz(vx, vy, vz) { this.v[0] = vx; this.v[1] = vy; this.v[2] = vz; }
  bryla(x, y, z, R, hx, hy, hz, vx, vy, vz, ostra = false) {
    if (this.n >= BRYL_MAX) { this.stat.pominiete++; return false; }
    const d = this.dane, o = this.n++ * F;
    d[o] = x; d[o + 1] = y; d[o + 2] = z;
    for (let i = 0; i < 9; i++) d[o + 3 + i] = R[i];
    d[o + 12] = hx; d[o + 13] = hy; d[o + 14] = hz;
    d[o + 15] = vx; d[o + 16] = vy; d[o + 17] = vz; d[o + 18] = ostra ? 1 : 0;
    return true;
  }

  /** Ciała od największego na niebie: nadmiarowe odpadają (daleka tarcza i tak przesuwa się o ułamek piksela). */
  cialo(x, y, z, R) {
    if (this.nCial >= CIAL_MAX) return false;
    const d = this.daneCial, o = this.nCial++ * 4;
    d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = R;
    return true;
  }

  /** Czy w tej klatce coś się smuży (świat albo któraś bryła szybsza od progu względem gracza). */
  czynne() {
    const st = this.stat;
    st.aktywne = false;
    if (!(this.sila > 0) || this.zgaszone) return false;
    const v = this.v, d = this.dane;
    let naj = this._udzialSwiata(Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]));
    for (let i = 0; i < this.n; i++) {
      const o = i * F;
      if (d[o + 18] > 0.5) continue;
      const x = d[o + 15] - v[0], y = d[o + 16] - v[1], z = d[o + 17] - v[2];
      const u = udzialPredkosci(Math.sqrt(x * x + y * y + z * z));
      if (u > naj) naj = u;
    }
    st.udzial = naj;
    st.aktywne = naj > 0;
    return st.aktywne;
  }

  _rozmiar(W, H) {
    if (W === this.W && H === this.H) return;
    this.W = W; this.H = H;
    const k = this.k, tx = Math.ceil(W / KAFEL), ty = Math.ceil(H / KAFEL);
    if (tx * ty > KAFLI_MAX) throw new Error(`rozmycie ruchu: ${tx} × ${ty} kafli ponad ${KAFLI_MAX}`);
    // `StorageTexture.setSize` three r183 zwalnia GPUTexture bez zmiany `version` (tu 0) — wiązanie z rozgrzewki 1 × 1
    // zostałoby przy zniszczonej teksturze („Destroyed texture used in a submit”), więc wersja idzie w górę jawnie
    for (const t of [k.wektory, k.smuga]) { t.setSize(W, H); t.needsUpdate = true; }
    k.U.rozm.value.set(W, H, tx, ty);
    const kafle = [Math.ceil(tx / 8), Math.ceil(ty / 8), 1], piksele = [Math.ceil(W / 8), Math.ceil(H / 8), 1];
    const [maska, wektory, kaf, rozsianie, zasieg, smuga] = k.kernele;
    maska.setCount(kafle); kaf.setCount(kafle); rozsianie.setCount(kafle); zasieg.setCount(kafle);
    wektory.setCount(piksele); smuga.setCount(piksele);
  }

  _udzialSwiata(v) { return this.nisko ? udzialPredkosci(v, ROZMYCIE.gruntOd, ROZMYCIE.gruntPelne) : udzialPredkosci(v); }

  /** Droga w migawce [j., osie widoku] dla prędkości względnej (scena) i jej udziału. */
  _droga(e, x, y, z, udzial, out) {
    const t = ROZMYCIE.migawka * this.sila * udzial;
    out.x = (x * e[0] + y * e[1] + z * e[2]) * t;
    out.y = (x * e[4] + y * e[5] + z * e[6]) * t;
    out.z = (x * e[8] + y * e[9] + z * e[10]) * t;
  }

  /** Uniformy z kamery TEGO renderu (po `syncCamera`) i rozmiaru bufora sceny. */
  ustaw(kamera, W, H) {
    this._rozmiar(W, H);
    const U = this.k.U, e = kamera.matrixWorld.elements, v = this.v, d = this.dane;
    const ty = Math.tan(kamera.fov * Math.PI / 360), tx = ty * kamera.aspect, px = H / 2 / ty;
    const sufit = ROZMYCIE.sufit * H * Math.min(1.5, Math.max(1, this.sila));
    this.stat.sufitPx = sufit;
    U.rzut.value.set(tx, ty, 1 / kamera.near, 1 / kamera.far);
    this._droga(e, -v[0], -v[1], -v[2], this._udzialSwiata(Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2])), U.droga.value);
    U.droga.value.w = kamera.near;
    U.par.value.set(px, sufit, 0, 0);
    const B = this.k.bryly.array, P = this.k.prost.array, c = _c, D = _d;
    let n = 0;
    for (let i = 0; i < this.n; i++) {
      const o = i * F, x = d[o] - e[12], y = d[o + 1] - e[13], z = d[o + 2] - e[14];
      const s = B[n * BRYLA_VEC4];
      s.set(x * e[0] + y * e[1] + z * e[2], x * e[4] + y * e[5] + z * e[6], x * e[8] + y * e[9] + z * e[10], d[o + 18]);
      for (let k = 0; k < 3; k++) {
        // oś k bryły w scenie = kolumna k macierzy R; w osiach widoku, przez półoś (iloczyn w [−1, 1] = wewnątrz)
        const a = d[o + 3 + k], b = d[o + 6 + k], g = d[o + 9 + k], h = d[o + 12 + k];
        c[k * 3] = (a * e[0] + b * e[1] + g * e[2]); c[k * 3 + 1] = (a * e[4] + b * e[5] + g * e[6]); c[k * 3 + 2] = (a * e[8] + b * e[9] + g * e[10]);
        B[n * BRYLA_VEC4 + 1 + k].set(c[k * 3] / h, c[k * 3 + 1] / h, c[k * 3 + 2] / h, 0);
        c[k * 3] *= h; c[k * 3 + 1] *= h; c[k * 3 + 2] *= h;
      }
      const vx = d[o + 15] - v[0], vy = d[o + 16] - v[1], vz = d[o + 17] - v[2];
      if (d[o + 18] > 0.5) D.set(0, 0, 0, 0); else this._droga(e, vx, vy, vz, udzialPredkosci(Math.sqrt(vx * vx + vy * vy + vz * vz)), D);
      B[n * BRYLA_VEC4 + 4].set(D.x, D.y, D.z, 0);
      if (prostokat(s, c, tx, ty, kamera.near, W, H, P[n])) n++;
    }
    U.liczba.value = n;
    U.cial.value = this.nCial;
    for (let i = 0; i < this.nCial; i++) {
      const o = i * 4, q = this.daneCial, x = q[o] - e[12], y = q[o + 1] - e[13], z = q[o + 2] - e[14];
      this.k.ciala.array[i].set(x * e[0] + y * e[1] + z * e[2], x * e[4] + y * e[5] + z * e[6], x * e[8] + y * e[9] + z * e[10], q[o + 3] * q[o + 3]);
    }
    // three odświeża uniformArray raz na numer renderu, a kernele idą między renderami — przepisanie jawnie
    if (this.k.bryly.value?.length) { this.k.bryly.update(); this.k.prost.update(); this.k.ciala.update(); }
    this.stat.bryly = n;
    this.stat.klatki++;
  }

  /** Kernele tej klatki: jeden pass compute, obraz i głębia świata po rozwiązaniu MSAA. */
  policz(renderer, kamera, W, H) {
    this.ustaw(kamera, W, H);
    renderer.compute(this.k.kernele);
  }

  /** Nakładka do bieżącego celu (cel sceny). */
  naloz(renderer) { this.k.quad.render(renderer); }

  /** Pipeline'y compute pod kurtyną (powstają synchronicznie przy pierwszym dispatchu): przebieg na 1 × 1 px. */
  rozgrzej(renderer, kamera) { this.policz(renderer, kamera, 1, 1); }

  dispose() {
    this.k.wektory.dispose(); this.k.smuga.dispose(); this.k.mat.dispose();
    for (const w of this.k.kernele) w.dispose?.();
  }
}

const _c = new Float64Array(9), _d = new Vector4();

/**
 * Prostokąt rzutu pudła na bufor [px, y w dół] → `out` (x0, y0, x1, y1); false — pudło poza kadrem. `s` — środek w widoku,
 * `c` — trzy półosie w widoku. Narożnik przed płaszczyzną near → cały kadr (pudło obejmuje kamerę albo mija ją tuż obok).
 */
export function prostokat(s, c, tx, ty, near, W, H, out) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, blisko = 0;
  for (let i = 0; i < 8; i++) {
    const a = i & 1 ? 1 : -1, b = i & 2 ? 1 : -1, g = i & 4 ? 1 : -1;
    const Z = -(s.z + a * c[2] + b * c[5] + g * c[8]);
    if (Z < near) { blisko++; continue; }
    const x = ((s.x + a * c[0] + b * c[3] + g * c[6]) / (Z * tx) * 0.5 + 0.5) * W, y = (0.5 - (s.y + a * c[1] + b * c[4] + g * c[7]) / (Z * ty) * 0.5) * H;
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
  }
  if (blisko === 8) return false;
  if (blisko) { out.set(0, 0, W, H); return true; }
  if (x1 < 0 || y1 < 0 || x0 > W || y0 > H) return false;
  out.set(x0 - 2, y0 - 2, x1 + 2, y1 + 2);
  return true;
}
