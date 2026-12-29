// HUTA TERRA NOVY — RUDA W PRZECHYLANYM KONTENERZE (czysty moduł: bez three i DOM, bez alokacji w biegu).
//
// Ziarna są kulami liczonymi w układzie SKRZYNI: x — wzdłuż kontenera, b — w poprzek (na zewnątrz nabrzeża), h — nad dnem.
// Skrzynia obraca się wokół osi równoległej do x, więc w jej układzie działają: obrócona grawitacja, siła odśrodkowa,
// Coriolisa i Eulera (obrót nie jest „udawany” — szybki przechył naprawdę wyrzuca rudę dalej), a pionowy ruch tacy
// zmienia ciężar. Metoda: krok pozycji z więzami (rozsunięcie nachodzących kul, tarcie Coulomba z przesunięcia stycznego,
// prędkość z różnicy położeń) — stos stoi, dopóki nachylenie nie przekroczy tarcia, potem rusza lawiną.
// Ziarno, którego środek minie krawędź ściany, opuszcza skrzynię: `wylot` oddaje je dalej (fizyka kopca `ciala.js`)
// z położeniem i prędkością w układzie nabrzeża; gdy odbiorca nie ma miejsca, ziarno zostaje w skrzyni.
//
// Ładunek leżący nie jest liczony: rusza dopiero, gdy przechył przekroczy `PROG`. Stan początkowy to WZÓR — ładunek raz
// usypany i uspokojony tą samą fizyką (`wzorLadunku`), wspólny dla wszystkich kontenerów (obraz rysuje ten sam wzór).
import { OS, SKRZYNIA } from './uklad.js';

export const PROG = 24 * Math.PI / 180;
export const SK = Object.freeze({
  g: 400, D: 5.7, promien: 2.85, tarcie: 0.62, tarcieScian: 0.34, sztywnosc: 0.92, tlumienie: 0.35, vMax: 620, podkroki: 4
});

/** Promień bryłki w rysunku przy skali cech 1 [j.r.] (× `grainScale` rudy). */
export const PROMIEN_OBRAZU = 3.95;
/**
 * Miejsce bryłki w rysunku przy ściance: fizyka trzyma środek ziarna o `SK.promien` od ściany, a duża bryła jest większa —
 * przebijałaby blachę. Środek rysunku odsuwa się od ściany o brakującą część promienia; przy krawędzi skrzyni odsunięcie
 * znika (ziarno w locie jest tam, gdzie liczy je fizyka — bez skoku). `x` — współrzędna, `lim` — połowa wnętrza, `r` — promień bryłki.
 */
export function wSciankach(x, lim, r, h, H = SKRZYNIA.H) {
  const m = lim - r;
  if (x <= m && x >= -m) return x;
  const k = h > H - 9 ? Math.max(0, (H - h) / 9) : 1;
  return x + ((x > 0 ? m : -m) - x) * k;
}

/** Kratka sąsiedztwa: bok trochę większy od średnicy ziarna. */
const BOK = 5.9;

/**
 * Jedna pula skrzyń. `n` — ziaren w skrzyni.
 * @param {object} o  { n, hx, hb, H } — wymiary wnętrza [j.r.]
 */
export function utworzSkrzynie({ n, hx = SKRZYNIA.hx, hb = SKRZYNIA.hb, H = SKRZYNIA.H } = {}) {
  const R = SK.promien;
  const GX = Math.ceil(2 * hx / BOK) + 1, GB = Math.ceil(2 * hb / BOK) + 1, GH = Math.ceil((H + 3 * R) / BOK) + 1;
  const glowa = new Int32Array(GX * GB * GH).fill(-1);
  const nast = new Int32Array(n), kom = new Int32Array(n);
  const px = new Float32Array(n), pb = new Float32Array(n), ph = new Float32Array(n);
  const sx = new Float32Array(n), sb = new Float32Array(n), sh = new Float32Array(n);      // początek podkroku
  const vx = new Float32Array(n), vb = new Float32Array(n), vh = new Float32Array(n);
  const q = new Float32Array(n * 4);
  const nr = new Uint16Array(n);                 // numer ziarna we wzorze (cechy, kształt)
  // 13 komórek „w przód” (każda para raz) + własna
  const SAS = [];
  for (let c = -1; c <= 1; c++) for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if (c > 0 || (c === 0 && (b > 0 || (b === 0 && a > 0)))) SAS.push(a, b, c);
  const SA = Int8Array.from(SAS);
  let ile = 0;
  // ruch skrzyni w chwili kroku: kat, omega, alfa, przyspieszenie pionowe tacy
  const ruch = new Float64Array(4);

  function wczytaj(wzor) {
    ile = wzor.n;
    for (let i = 0; i < ile; i++) {
      px[i] = wzor.p[i * 3]; pb[i] = wzor.p[i * 3 + 1]; ph[i] = wzor.p[i * 3 + 2];
      vx[i] = 0; vb[i] = 0; vh[i] = 0; nr[i] = i;
      for (let k = 0; k < 4; k++) q[i * 4 + k] = wzor.q[i * 4 + k];
    }
  }
  function usun(i) {
    const l = --ile;
    if (i === l) return;
    px[i] = px[l]; pb[i] = pb[l]; ph[i] = ph[l]; sx[i] = sx[l]; sb[i] = sb[l]; sh[i] = sh[l];
    vx[i] = vx[l]; vb[i] = vb[l]; vh[i] = vh[l]; nr[i] = nr[l];
    for (let k = 0; k < 4; k++) q[i * 4 + k] = q[l * 4 + k];
  }

  let mu0 = SK.tarcie;
  /** Krok `dt` (1/60 s) z ruchem skrzyni w `ruch`; `wylot(i)` → true, gdy odbiorca przejął ziarno i (null — skrzynia szczelna). */
  function krok(dt, wylot) {
    if (ile === 0) return;
    const h = dt / SK.podkroki, ih = 1 / h;
    const D = SK.D, D2 = D * D, mu = mu0, muS = SK.tarcieScian, st = SK.sztywnosc * 0.5;
    const alfa = ruch[2], gz = SK.g + ruch[3], tl = Math.max(0, 1 - SK.tlumienie * h), vm2 = SK.vMax * SK.vMax;
    const xm = hx - R, bm = hb - R, iB = 1 / BOK;
    for (let pod = 0; pod < SK.podkroki; pod++) {
      const w = ruch[1] + alfa * (pod * h - dt), kat = ruch[0] - (ruch[1] - 0.5 * alfa * (dt - pod * h)) * (dt - pod * h);
      const gb = gz * Math.sin(kat), gh = -gz * Math.cos(kat), w2 = w * w;
      // przewidywanie położeń i komórki
      for (let i = 0; i < ile; i++) {
        const rb = pb[i] - OS.b, rh = ph[i] - OS.h;
        let ux = vx[i] * tl, ub = vb[i] * tl, uh = vh[i] * tl;
        const ab = gb - 2 * w * uh - alfa * rh + w2 * rb, ah = gh + 2 * w * ub + alfa * rb + w2 * rh;
        ub += ab * h; uh += ah * h;
        const s2 = ux * ux + ub * ub + uh * uh;
        if (s2 > vm2) { const k = SK.vMax / Math.sqrt(s2); ux *= k; ub *= k; uh *= k; }
        sx[i] = px[i]; sb[i] = pb[i]; sh[i] = ph[i];
        px[i] += ux * h; pb[i] += ub * h; ph[i] += uh * h;
        let a = ((px[i] + hx) * iB) | 0, b = ((pb[i] + hb) * iB) | 0, c = (ph[i] * iB) | 0;
        if (a < 0) a = 0; else if (a >= GX) a = GX - 1;
        if (b < 0) b = 0; else if (b >= GB) b = GB - 1;
        if (c < 0) c = 0; else if (c >= GH) c = GH - 1;
        const k = (c * GB + b) * GX + a;
        kom[i] = k; nast[i] = glowa[k]; glowa[k] = i;
      }
      // styki kula – kula (każda para raz)
      for (let i = 0; i < ile; i++) {
        const k0 = kom[i], a = k0 % GX, r1 = (k0 - a) / GX, b = r1 % GB, c = (r1 - b) / GB;
        for (let s = -3; s < SA.length; s += 3) {
          let j;
          if (s < 0) j = nast[i];
          else {
            const aa = a + SA[s], bb = b + SA[s + 1], cc = c + SA[s + 2];
            if (aa < 0 || bb < 0 || aa >= GX || bb >= GB || cc >= GH) continue;
            j = glowa[(cc * GB + bb) * GX + aa];
          }
          while (j >= 0) {
            const dx = px[i] - px[j], db = pb[i] - pb[j], dh = ph[i] - ph[j];
            const d2 = dx * dx + db * db + dh * dh;
            if (d2 < D2 && d2 > 1e-6) {
              const d = Math.sqrt(d2), nx = dx / d, nb = db / d, nh = dh / d, gl = (D - d) * st;
              // tarcie: styczna część przesunięcia względnego w podkroku, najwyżej μ × rozsunięcie
              const tx = (px[i] - sx[i]) - (px[j] - sx[j]), tb = (pb[i] - sb[i]) - (pb[j] - sb[j]), th = (ph[i] - sh[i]) - (ph[j] - sh[j]);
              const tn = tx * nx + tb * nb + th * nh;
              const ox = tx - tn * nx, ob = tb - tn * nb, oh = th - tn * nh;
              const ol = Math.sqrt(ox * ox + ob * ob + oh * oh);
              const f = ol > 1e-9 ? Math.min(0.5, mu * gl / ol) : 0;
              const cx = nx * gl - ox * f, cb = nb * gl - ob * f, ch = nh * gl - oh * f;
              px[i] += cx; pb[i] += cb; ph[i] += ch;
              px[j] -= cx; pb[j] -= cb; ph[j] -= ch;
            }
            j = nast[j];
          }
        }
      }
      // ściany i dno; nad krawędzią ścian nie ma
      for (let i = 0; i < ile; i++) {
        glowa[kom[i]] = -1;
        let gl = 0, os = -1;
        if (ph[i] < R) { gl = R - ph[i]; ph[i] = R; os = 2; }
        if (ph[i] < H) {
          if (px[i] > xm) { const g = px[i] - xm; px[i] = xm; if (g > gl) { gl = g; os = 0; } } else if (px[i] < -xm) { const g = -xm - px[i]; px[i] = -xm; if (g > gl) { gl = g; os = 0; } }
          if (pb[i] > bm) { const g = pb[i] - bm; pb[i] = bm; if (g > gl) { gl = g; os = 1; } } else if (pb[i] < -bm) { const g = -bm - pb[i]; pb[i] = -bm; if (g > gl) { gl = g; os = 1; } }
        }
        if (os >= 0) {
          const tx = os === 0 ? 0 : px[i] - sx[i], tb = os === 1 ? 0 : pb[i] - sb[i], th = os === 2 ? 0 : ph[i] - sh[i];
          const l = Math.sqrt(tx * tx + tb * tb + th * th);
          const f = l > 1e-9 ? Math.min(1, muS * gl / l) : 0;
          px[i] -= tx * f; pb[i] -= tb * f; ph[i] -= th * f;
        }
        vx[i] = (px[i] - sx[i]) * ih; vb[i] = (pb[i] - sb[i]) * ih; vh[i] = (ph[i] - sh[i]) * ih;
      }
      if (wylot === null) {
        for (let i = 0; i < ile; i++) if (ph[i] > H + 2 * R) { ph[i] = H + 2 * R; if (vh[i] > 0) vh[i] = 0; }
      } else {
        for (let i = 0; i < ile;) {
          if (ph[i] > H) {
            if (wylot(i)) { usun(i); continue; }
            ph[i] = H - 0.5; vh[i] = 0;
          }
          i++;
        }
      }
    }
    // toczenie do obrazu: obrót wokół osi prostopadłej do prędkości i kierunku ciężaru
    const s = Math.sin(ruch[0]), c = Math.cos(ruch[0]);
    for (let i = 0; i < ile; i++) {
      const wx0 = (-c * vb[i] - s * vh[i]) / R * 0.6 * dt, wb0 = c * vx[i] / R * 0.6 * dt, wh0 = s * vx[i] / R * 0.6 * dt;
      if (wx0 * wx0 + wb0 * wb0 + wh0 * wh0 < 1e-6) continue;
      const o = i * 4, x = q[o], y = q[o + 1], z = q[o + 2], ww = q[o + 3];
      const a = x + 0.5 * (wx0 * ww + wb0 * z - wh0 * y), b = y + 0.5 * (wb0 * ww + wh0 * x - wx0 * z);
      const d = z + 0.5 * (wh0 * ww + wx0 * y - wb0 * x), e = ww - 0.5 * (wx0 * x + wb0 * y + wh0 * z);
      const l = 1 / Math.sqrt(a * a + b * b + d * d + e * e);
      q[o] = a * l; q[o + 1] = b * l; q[o + 2] = d * l; q[o + 3] = e * l;
    }
  }

  return {
    n, hx, hb, H, px, pb, ph, vx, vb, vh, q, nr, ruch, wczytaj, krok,
    get ile() { return ile; },
    tarcie(m) { mu0 = m; },
    zdejmij: usun
  };
}

function los(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Wzór ładunku: `n` ziaren wsypanych do stojącej skrzyni i uspokojonych. { n, p: Float32Array (x, b, h), q, szczyt }. */
export function wzorLadunku(n, seed = 21) {
  const b = utworzSkrzynie({ n }), r = los(seed);
  const p = new Float32Array(n * 3), q = new Float32Array(n * 4);
  // warstwy na przemian przesunięte o pół oczka (każda siada w dołkach poprzedniej), z rozrzutem
  const kx = Math.floor((2 * b.hx - 3) / 6.1), kb = Math.floor((2 * b.hb - 3) / 6.1);
  for (let i = 0; i < n; i++) {
    const w = Math.floor(i / (kx * kb)), a = i % kx, c = Math.floor(i / kx) % kb, pol = w & 1 ? 1.4 : -1.4;
    p[i * 3] = (a - (kx - 1) / 2) * 6.1 + pol + (r() - 0.5) * 1.2; p[i * 3 + 1] = (c - (kb - 1) / 2) * 6.1 + pol + (r() - 0.5) * 1.2; p[i * 3 + 2] = 3 + w * 4.75 + r() * 0.4;
    const u1 = r(), u2 = r() * 6.28318, u3 = r() * 6.28318, a1 = Math.sqrt(1 - u1), a2 = Math.sqrt(u1);
    q[i * 4] = a1 * Math.sin(u2); q[i * 4 + 1] = a1 * Math.cos(u2); q[i * 4 + 2] = a2 * Math.sin(u3); q[i * 4 + 3] = a2 * Math.cos(u3);
  }
  b.wczytaj({ n, p, q });
  // najpierw bez tarcia (ziarna wchodzą w szczeliny), potem z pełnym — stos stoi sam
  b.tarcie(0); for (let k = 0; k < 75; k++) b.krok(1 / 60, null);
  b.tarcie(SK.tarcie); for (let k = 0; k < 40; k++) b.krok(1 / 60, null);
  let szczyt = 0;
  for (let i = 0; i < n; i++) {
    p[i * 3] = b.px[i]; p[i * 3 + 1] = b.pb[i]; p[i * 3 + 2] = b.ph[i];
    for (let k = 0; k < 4; k++) q[i * 4 + k] = b.q[i * 4 + k];
    if (b.ph[i] > szczyt) szczyt = b.ph[i];
  }
  return { n, p, q, szczyt };
}
