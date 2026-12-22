// ============================================================
// RADAR 3D · WARIANT B — „HOLOGRAM KAMERY” (kontrakt: `../kontrakt.js`).
//
// Mały hologram przestrzeni wokół okrętu, oglądany z tej samej strony co gra: obrót 1:1 z kamerą (`we.theta`), pochylenie
// idzie za kamerą w zakresie, w którym tarcza mieści się w kopule (`rzut.js`). Kontakt to GROT lecący w swoją stronę
// (`ksztalty.js`): barwa — czyj, wielkość — klasa, sam obrys — nierozpoznany. Setka neutralnych daje strumień rysowany
// spokojniej, a statek lecący w poprzek albo wyraźnie szybciej — jaśniejszy i większy (`strumien.js`): tak przemytnik
// wypada z tłumu, zanim misja go oznaczy. Wysokość: kontakt wisi nad swoim cieniem na tarczy, a pod tarczą jest
// ciemniejszy, za szkłem, i ma na niej jasny ślad; łącznik z tarczą mają tylko ważne. Namiar i cel misji — własne znaki,
// także na skraju, gdy są poza zasięgiem.
//
// KOLEJNOŚĆ RYSUNKU: tło i szkło → podkład → kontakty pod tarczą → okręgi i podziałka → fala skanu → cienie i łączniki →
// kontakty nad tarczą (dalsze pierwsze, własny okręt w swoim miejscu) → wyróżnione → podpisy.
//
// Bez alokacji w stanie ustalonym: symbole w tablicach typowanych (`utworzSymbole`), trwałe rekordy, napisy ze stempli.
// ============================================================
import { RADAR_RGB } from '../../radar/radarConfig.js';
import { radarAffRgb, radarColor } from '../../radar/radarSymbols.js';
import { blyskSkanu, ustalony } from '../kontrakt.js';
import { opisSladu, utworzOpis } from '../napisy.js';
import { RAMPY, drobnica, grot, osmioscian, rampaSladu, wielkoscGrotu } from './ksztalty.js';
import { POCHYLENIE, pochylenieHologramu, rzutujSymbole, ustawRzut, utworzRzut, utworzSymbole } from './rzut.js';
import { utworzPodklad } from './podklad.js';
import { utworzPodpis, utworzUkladPodpisow } from './podpisy.js';
import { utworzStrumien } from './strumien.js';
import { utworzTarcze } from './tarcza.js';

const TAU = Math.PI * 2;
/** Najwięcej kontaktów na tarczy (tracker trzyma do 240 śladów) i wyróżnionych (namiar + cele misji). */
const MAX = 260, MAX_WYR = 8;
/** Miejsca w zestawie symboli poza kontaktami: własny okręt, znaki misji bez kontaktu na tarczy, pióro (rysunek od razu po rzucie). */
const WLASNY = MAX, ZNAKI = MAX + 1, PIORO = ZNAKI + MAX_WYR, ILE = PIORO + 1;
/** Półdługość grotu własnego okrętu i najmniejsza grotu celu misji [u]. */
const Q_WLASNY = 8.4, Q_CELU = 6.8;
/** Prędkość [j/s], przy której o kierunku grotu decyduje już lot, a nie kadłub (stojący okręt pokazuje dziób). */
const V_DZIOBU = 10;
/** Przejście pochylenia po zmianie orientacji [s], błysk kontaktu po dotarciu fali skanu [s]. */
const TAU_POCHYLENIA = 0.11, BLYSK = 0.8;
/** Promień wskazania kursorem [u] — jak klik (`../plotno.js`). */
const PROMIEN_KURSORA = 6.5;
/** Promień symbolu dla myszy w półdługościach grotu (grot jest węższy niż dłuższy). */
const R_SYMBOLU = 0.65;
/** Od tej wysokości [u] kontakt ma cień albo ślad na tarczy. */
const H_CIENIA = 1.6;
/** Pas przy skraju zasięgu [ułamek promienia], w którym kontakt rośnie od zera — wchodzi na tarczę, a nie wyskakuje. */
const PAS_SKRAJU = 0.03;
/** Warstwy rysunku: pod tarczą, nad tarczą, wyróżnione. */
const POD = 0, NAD = 1, WYROZNIONY = 2;

export function utworzRadarB() {
  const rz = utworzRzut(), tarcza = utworzTarcze(), podklad = utworzPodklad(), napisy = utworzUkladPodpisow(), strumien = utworzStrumien();
  const S = utworzSymbole(ILE), { slad, x, y, fx, fy, m, h } = S;
  S.ob = 1;
  const warstwa = new Uint8Array(ILE), wazny = new Uint8Array(ILE), ruch = new Uint8Array(ILE), waga = new Float64Array(ILE), kolej = new Int32Array(ILE), klucz = new Float64Array(ILE);
  let nKolej = 0, nZwykle = 0, tlok = 0;

  // --- wskazania dla myszy i narzędzi ---
  const wsk = [], pulaWsk = [];

  // --- wyróżnione: namiar i cele misji ---
  const wyr = [];
  for (let j = 0; j < MAX_WYR; j++) wyr.push({ slad: null, i: 0, etykieta: '', namiar: false, fabula: false, poza: false, daszek: 0, opis: utworzOpis(), podpis: utworzPodpis(), punkt: { sx: 0, sy: 0, sz: 0, classified: true, name: '', cls: '', no: 0 } });
  let nWyr = 0;
  const opisKursora = utworzOpis(), podpisKursora = utworzPodpis();

  let kat = POCHYLENIE.stale, odchylka = 0, orientacja = '', K = null, u = 1, c = 1, s = 0;

  // ---------------------------------------------------------------- miejsca symboli

  /** Symbol `i` w kopule: pod napisami kokpitu, w kole i nad cięciwą. */
  function zmiesc(i) {
    const k = K.kolo, q = m[i], R = k.r - 2.5 * u - q;
    let dx = x[i] - k.x;
    if (dx > R) dx = R; else if (dx < -R) dx = -R;
    let gora = k.y - Math.sqrt(R * R - dx * dx);
    // pas napisów u góry: pełny do 50 u od osi, potem schodzi do brzegu kopuły
    const b = Math.abs(dx) / u, g = K.gora + q;
    if (b < 66 && g > gora) gora = b < 50 ? g : g + (gora - g) * (b - 50) / 16;
    const dol = K.dol - 1.5 * u - q;
    x[i] = k.x + dx;
    if (y[i] < gora) y[i] = gora; else if (y[i] > dol) y[i] = dol;
  }

  /** Kontakty w zasięgu → zestaw symboli. */
  function zbierz(we) {
    const L = we.slady, O = we.okret, Z = we.zasieg;
    let n = 0;
    nZwykle = 0;
    for (let k = 0; k < L.length && n < MAX; k++) {
      const t = L[k], dx = t.sx - O.x, dy = t.sy - O.y;
      if (!(dx * dx + dy * dy <= Z * Z)) continue;
      const okret = t.kind === 'ship' || t.kind === 'station', strona = t.aff === 'hostile' || t.aff === 'friendly';
      slad[n] = t;
      S.dx[n] = dx; S.dy[n] = dy; S.dz[n] = t.sz - O.z;
      S.vx[n] = t.svx; S.vy[n] = t.svy;
      wazny[n] = okret && strona ? 1 : 0;
      ruch[n] = t.kind === 'ship' && !strona && t.aff !== 'derelict' ? 1 : 0;
      nZwykle += ruch[n];
      n++;
    }
    for (let i = n; i < MAX && slad[i]; i++) slad[i] = null;
    S.n = n;
    tlok = nZwykle < 30 ? 0 : nZwykle > 110 ? 1 : (nZwykle - 30) / 80;
    strumien.policz(n, S.dx, S.dy, S.vx, S.vy, ruch, Z, S.inny);
    // stojący okręt celuje dziobem, lecący — lotem
    for (let i = 0; i < n; i++) { const a = slad[i].angle; S.vx[i] += V_DZIOBU * Math.cos(a); S.vy[i] += V_DZIOBU * Math.sin(a); }
    rzutujSymbole(rz, S, 0, n, Z, c, s);
    for (let i = 0; i < n; i++) {
      const t = slad[i], inny = S.inny[i], pod = h[i] < -0.8;
      const drobny = t.kind === 'missile' || t.kind === 'wreck' || t.kind === 'loot' || t.kind === 'pod';
      let q = wielkoscGrotu(t) * S.s[i];
      // strumień: w tłoku mniejszy i spokojniejszy, dalej od okrętu drobniejszy; kto odstaje — większy i jasny
      let j = pod ? Math.max(0.74, 0.86 + 0.012 * h[i]) : Math.min(1.12, 1 + 0.01 * h[i]);
      if (ruch[i]) {
        q *= (1 - 0.3 * tlok * (1 - inny)) * (1 - 0.16 * tlok * (S.X[i] * S.X[i] + S.Y[i] * S.Y[i])) * (1 + 0.2 * inny);
        j = j * (1 - 0.16 * tlok * (1 - inny)) + 0.3 * inny;
      }
      m[i] = Math.max(q * u, (drobny ? 1.6 : 3.4) * K.dpr) * Math.max(0.15, Math.min(1, (1 - Math.sqrt(S.X[i] * S.X[i] + S.Y[i] * S.Y[i])) / PAS_SKRAJU));
      S.jas[i] = j;
      S.blysk[i] = blyskSkanu(t, we.czas, BLYSK);
      warstwa[i] = pod ? POD : NAD;
      waga[i] = t.objective ? 0.35 : drobny ? 1.7 : t.aff === 'hostile' ? 0.65 : t.aff === 'friendly' ? 0.85 : 1 - 0.2 * inny;
      zmiesc(i);
    }
    // własny okręt — miejsce stałe: środek tarczy, dziób z kursu
    const w = WLASNY;
    S.dx[w] = S.dy[w] = S.dz[w] = 0;
    S.vx[w] = Math.cos(O.kurs); S.vy[w] = Math.sin(O.kurs);
    rzutujSymbole(rz, S, w, w + 1, Z, c, s);
    m[w] = Q_WLASNY * u; S.jas[w] = 1.22; S.blysk[w] = 0;
  }

  /** Kolejność od najdalszych, ważne po zwykłych. Trwała — między klatkami prawie posortowana. */
  function uporzadkuj() {
    const n = S.n;
    if (nKolej !== n) { for (let i = 0; i < n; i++) kolej[i] = i; nKolej = n; }
    for (let i = 0; i < n; i++) klucz[i] = S.Y[i] - 10 * wazny[i] - 5 * S.inny[i];
    for (let i = 1; i < n; i++) {
      const a = kolej[i], w = klucz[a];
      let j = i - 1;
      while (j >= 0 && klucz[kolej[j]] < w) { kolej[j + 1] = kolej[j]; j--; }
      kolej[j + 1] = a;
    }
  }

  /** Wyróżniony (namiar, cel misji): jego symbol na tarczy albo własne miejsce — na skraju, gdy jest poza zasięgiem. */
  function wyroznij(we, t, etykieta, wx, wy, wz, fabula) {
    for (let j = 0; j < nWyr; j++) {
      if (!t || wyr[j].slad !== t) continue;
      if (fabula) { wyr[j].fabula = true; wyr[j].etykieta = etykieta; m[wyr[j].i] = Math.max(m[wyr[j].i], Q_CELU * u); } else wyr[j].namiar = true;
      return;
    }
    if (nWyr >= MAX_WYR) return;
    const w = wyr[nWyr], O = we.okret, i0 = ZNAKI + nWyr;
    nWyr++;
    w.slad = t; w.etykieta = etykieta; w.namiar = !fabula; w.fabula = fabula; w.poza = false; w.i = -1;
    if (t) for (let i = 0; i < S.n; i++) if (slad[i] === t) { w.i = i; break; }
    if (w.i < 0) {
      w.i = i0;
      S.dx[i0] = wx - O.x; S.dy[i0] = wy - O.y; S.dz[i0] = wz - O.z;
      w.poza = S.dx[i0] * S.dx[i0] + S.dy[i0] * S.dy[i0] > we.zasieg * we.zasieg;
      if (w.poza) S.dz[i0] = 0;
      // na skraju strzałka celuje na zewnątrz, punkt misji w zasięgu — w dół
      S.vx[i0] = S.dx[i0]; S.vy[i0] = S.dy[i0];
      rzutujSymbole(rz, S, i0, i0 + 1, we.zasieg, c, s);
      if (w.poza) { S.kx[i0] = fx[i0] - rz.cx; S.ky[i0] = fy[i0] - rz.cy; }
      m[i0] = 4.6 * u; S.jas[i0] = 1.05; S.blysk[i0] = 0;
      w.punkt.sx = wx; w.punkt.sy = wy; w.punkt.sz = wz;
      zmiesc(i0);
    }
    if (fabula) m[w.i] = Math.max(m[w.i], Q_CELU * u);
    warstwa[w.i] = WYROZNIONY;
  }

  // ---------------------------------------------------------------- wskazywanie

  function wpiszWskazania() {
    let k = 0;
    for (let i = 0; i < S.n; i++) k = wpis(k, slad[i], i);
    for (let j = 0; j < nWyr; j++) if (wyr[j].i >= ZNAKI && wyr[j].slad) { waga[wyr[j].i] = 0.4; k = wpis(k, wyr[j].slad, wyr[j].i); }
    if (wsk.length > k) wsk.length = k;
  }
  function wpis(k, t, i) {
    const o = pulaWsk[k] || (pulaWsk[k] = { slad: null, x: 0, y: 0, r: 1, waga: 1 });
    o.slad = t; o.x = x[i]; o.y = y[i]; o.r = R_SYMBOLU * m[i]; o.waga = waga[i];
    if (k < wsk.length) wsk[k] = o; else wsk.push(o);
    return k + 1;
  }
  /** Najbliższy symbol w promieniu; w ścisku cel misji i wróg wygrywają z neutralnym, a drobnica przegrywa. */
  function wskaz(px, py, promien) {
    let naj = null, d0 = Infinity;
    for (let i = 0; i < wsk.length; i++) {
      const o = wsk[i], dx = o.x - px, dy = o.y - py, d2 = dx * dx + dy * dy, R = Math.max(promien, o.r);
      if (d2 > R * R) continue;
      const d = Math.sqrt(d2) * o.waga;
      if (d < d0) { d0 = d; naj = o.slad; }
    }
    return naj;
  }

  // ---------------------------------------------------------------- rysunek

  /** Jeden kontakt: grot, ośmiościan stacji albo drobnica; pierścień skanu i nowego wroga. */
  function kontakt(ctx, we, i) {
    const t = slad[i], ramp = S.inny[i] > 0.4 ? RAMPY.inny : rampaSladu(t), b = S.blysk[i];
    if (b > 0) m[i] *= 1 + 0.4 * b;
    if (!ustalony(t) && t.kind !== 'missile') {
      ctx.fillStyle = radarColor(ramp.rgb, 0.5 + 0.5 * b);
      ctx.beginPath();
      ctx.arc(x[i], y[i], Math.max(1.2 * K.dpr, 1.2 * u), 0, TAU);
      ctx.fill();
    } else if (t.kind === 'ship' || t.kind === 'fighter') grot(ctx, S, i, ramp, !t.classified);
    else if (t.kind === 'station') osmioscian(ctx, S, i, ramp);
    else drobnica(ctx, S, i, t.kind, ramp);
    if (b > 0) pierscien(ctx, i, (1 - b) * 7 * u, RADAR_RGB.ping, 0.85 * b, 0.9);
    const wiek = we.czas - t.newT, nowy = we.tune.newContactSec;
    if (wiek >= 0 && wiek < nowy) pierscien(ctx, i, (1 - wiek / nowy) * 12 * u, ramp.rgb, 1 - 0.8 * wiek / nowy, 1);
  }

  /** Kreska albo okrąg z ciemną obwódką (ścieżka już zbudowana). grubosc [u]. */
  function obwiedz(ctx, rgb, alfa, grubosc) {
    const lw = Math.max(1, grubosc * u);
    ctx.strokeStyle = radarColor(RADAR_RGB.outline, 0.75 * alfa);
    ctx.lineWidth = lw + 1.6 * K.dpr;
    ctx.stroke();
    ctx.strokeStyle = radarColor(rgb, alfa);
    ctx.lineWidth = lw;
    ctx.stroke();
  }
  /** Okrąg wokół symbolu `i`, `dalej` px od niego. */
  function pierscien(ctx, i, dalej, rgb, alfa, grubosc) {
    ctx.beginPath();
    ctx.arc(x[i], y[i], m[i] + dalej, 0, TAU);
    obwiedz(ctx, rgb, alfa, grubosc);
  }

  /** Łącznik kontaktu `i` z tarczą i jego punkt na niej. */
  function lacznik(ctx, i, rgb, alfa) {
    if (Math.abs(h[i]) < H_CIENIA) return;
    ctx.beginPath();
    ctx.moveTo(fx[i], fy[i]);
    ctx.lineTo(x[i], y[i]);
    obwiedz(ctx, rgb, alfa, 0.8);
    ctx.fillStyle = radarColor(rgb, alfa);
    ctx.beginPath();
    ctx.ellipse(fx[i], fy[i], 1.8 * u, 1.8 * u * rz.cos, 0, 0, TAU);
    ctx.fill();
  }

  /** Wysokość na tarczy: cienie kontaktów nad nią, jasne ślady tych pod nią i łączniki ważnych. */
  function wysokosci(ctx) {
    const n = S.n;
    let ile = 0, wazne = 0;
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      if (wazny[i] && warstwa[i] !== WYROZNIONY) wazne++;
      if (h[i] < H_CIENIA || slad[i].kind === 'missile') continue;
      const a = 0.66 * m[i];
      ctx.moveTo(fx[i] + a, fy[i]);
      ctx.ellipse(fx[i], fy[i], a, a * rz.cos, 0, 0, TAU);
      ile++;
    }
    if (ile) { ctx.fillStyle = 'rgba(0, 3, 8, 0.55)'; ctx.fill(); }
    ile = 0;
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      if (h[i] > -H_CIENIA || !ruch[i]) continue;
      const a = 0.34 * m[i];
      ctx.moveTo(fx[i] + a, fy[i]);
      ctx.ellipse(fx[i], fy[i], a, a * rz.cos, 0, 0, TAU);
      ile++;
    }
    if (ile) { ctx.fillStyle = radarColor(RADAR_RGB.neutral, 0.55); ctx.fill(); }
    // łączniki: ważne zawsze (w dużej bitwie bledną), zwykłe tylko, gdy jest ich garstka — w ruchu przy ringu byłby las kresek
    const wa = wazne <= 16 ? 1 : 16 / wazne, zw = nZwykle <= 8 ? 1 : nZwykle >= 16 ? 0 : (16 - nZwykle) / 8;
    for (let i = 0; i < n; i++) {
      if (warstwa[i] === WYROZNIONY || !(wazny[i] || ruch[i])) continue;
      const a = wazny[i] ? wa : 0.6 * zw;
      if (a > 0.05) lacznik(ctx, i, radarAffRgb(slad[i].aff, slad[i].kind), (h[i] < 0 ? 0.65 : 0.85) * a);
    }
  }

  /** Punkt trwającej podróży: w zasięgu — romb na tarczy, dalej — strzałka na jej brzegu. */
  function podroz(ctx, we) {
    const p = we.podroz, i = PIORO;
    if (!p) return;
    S.dx[i] = p.x - we.okret.x; S.dy[i] = p.y - we.okret.y; S.dz[i] = 0; S.vx[i] = S.vy[i] = 0;
    rzutujSymbole(rz, S, i, i + 1, we.zasieg, c, s);
    if (S.dx[i] * S.dx[i] + S.dy[i] * S.dy[i] > we.zasieg * we.zasieg) {
      S.kx[i] = fx[i] - rz.cx; S.ky[i] = fy[i] - rz.cy;
      m[i] = 4.4 * u; S.jas[i] = 1; S.blysk[i] = 0;
      zmiesc(i);
      grot(ctx, S, i, RAMPY.nav, true);
      return;
    }
    const q = 3.6 * u, b = q * rz.cos;
    ctx.beginPath();
    ctx.moveTo(fx[i], fy[i] - b); ctx.lineTo(fx[i] + q, fy[i]); ctx.lineTo(fx[i], fy[i] + b); ctx.lineTo(fx[i] - q, fy[i]);
    ctx.closePath();
    obwiedz(ctx, RADAR_RGB.nav, 0.95, 1);
  }

  /** Miejsca zniszczonych: gasnące ✕ na tarczy. */
  function zestrzelone(ctx, we) {
    const Z = we.zestrzelone, O = we.okret, i = PIORO;
    for (let k = 0; k < Z.length; k++) {
      const z = Z[k], a = 1 - (we.czas - z.t) / we.tune.killFade;
      S.dx[i] = z.x - O.x; S.dy[i] = z.y - O.y; S.dz[i] = 0; S.vx[i] = S.vy[i] = 0;
      if (!(a > 0) || !(S.dx[i] * S.dx[i] + S.dy[i] * S.dy[i] <= we.zasieg * we.zasieg)) continue;
      rzutujSymbole(rz, S, i, i + 1, we.zasieg, c, s);
      const q = (z.capital ? 5 : 3.4) * u, b = 0.72 * q;
      ctx.beginPath();
      ctx.moveTo(fx[i] - q, fy[i] - b); ctx.lineTo(fx[i] + q, fy[i] + b);
      ctx.moveTo(fx[i] + q, fy[i] - b); ctx.lineTo(fx[i] - q, fy[i] + b);
      obwiedz(ctx, radarAffRgb(z.aff, z.kind), a, 1.2);
    }
  }

  /** Namiar i cele misji: znaki nad całą resztą. */
  function wyroznione(ctx, we) {
    for (let j = nWyr - 1; j >= 0; j--) {
      const w = wyr[j], i = w.i, rgb = w.fabula ? RADAR_RGB.objective : RADAR_RGB.locked;
      if (w.namiar) {
        ctx.beginPath();
        ctx.moveTo(rz.cx, rz.cy);
        ctx.lineTo(x[i], y[i]);
        obwiedz(ctx, RADAR_RGB.locked, w.poza ? 0.5 : 0.8, 0.9);
      }
      if (w.fabula) {
        // krąg rozchodzący się po tarczy w miejscu celu
        const f = (we.czas % 1.5) / 1.5, R = (3 + 10 * f) * u;
        ctx.beginPath();
        ctx.ellipse(fx[i], fy[i], R, R * rz.cos, 0, 0, TAU);
        obwiedz(ctx, rgb, 1 - f, 1.1);
      }
      if (!w.poza) lacznik(ctx, i, rgb, 0.95);
      if (w.fabula) grot(ctx, S, i, RAMPY.objective, false, OBWODKA_CELU);
      else if (w.poza) grot(ctx, S, i, rampaSladu(w.slad), false);
      else kontakt(ctx, we, i);
      if (w.namiar) pierscien(ctx, i, 3.4 * u, RADAR_RGB.locked, 1, 1.1);
      if (w.fabula) w.daszek = daszek(ctx, i, rgb, w.namiar ? 5 : 1.5);
    }
  }
  /** Znak ▼ nad celem misji (nad symbolem albo — gdy cel jest pod tarczą — nad jego miejscem na niej). Zwraca y ostrza. */
  function daszek(ctx, i, rgb, odstep) {
    const a = 3.8 * u, b = 4.2 * u, px = x[i], py = Math.max(Math.min(y[i] - m[i], fy[i] - 2 * u) - odstep * u, b + 2 * u);
    ctx.beginPath();
    ctx.moveTo(px - a, py - b); ctx.lineTo(px, py - 0.62 * b); ctx.lineTo(px + a, py - b); ctx.lineTo(px, py);
    ctx.closePath();
    ctx.strokeStyle = radarColor(RADAR_RGB.outline, 0.9);
    ctx.lineWidth = 2.4 * K.dpr;
    ctx.stroke();
    ctx.fillStyle = radarColor(rgb, 1);
    ctx.fill();
    return py;
  }

  /** Podpisy: namiar i cele misji stale (nazwa, odległość), kontakt pod kursorem z różnicą wysokości. */
  function podpisy(ctx, we, kursor) {
    if (!nWyr && !kursor) return;
    napisy.zacznij(K, S);
    napisy.zajmij(rz.cx - 7 * u, rz.cy - 6 * u, rz.cx + 7 * u, rz.cy + 6 * u, 2);
    for (let j = 0; j < nWyr; j++) {
      const i = wyr[j].i, q = m[i] + 2 * u;
      napisy.zajmij(x[i] - q, y[i] - q, x[i] + q, y[i] + q, 2);
      if (wyr[j].fabula) napisy.zajmij(x[i] - 5 * u, wyr[j].daszek - 5 * u, x[i] + 5 * u, wyr[j].daszek + u, 6);
    }
    const O = tarcza.miejsca;
    for (let k = 0; k < O.n; k++) napisy.zajmij(O.x[k] - O.pol[k], O.y[k] - 0.4 * K.czcionka, O.x[k] + O.pol[k], O.y[k] + 0.4 * K.czcionka, 1.5);
    let podKursorem = kursor;
    for (let j = 0; j < nWyr; j++) {
      const w = wyr[j], i = w.i, t = w.slad || w.punkt, o = opisSladu(w.opis, t, we.okret);
      if (w.slad === kursor) podKursorem = null;
      napisy.podpis(ctx, w.podpis, t, x[i], y[i], m[i] + (w.namiar ? 4.5 * u : 0), w.fabula ? w.etykieta : o.nazwa, o.dist, w.slad && w.slad === kursor ? o.dz : '',
        w.fabula ? RADAR_RGB.objective : RADAR_RGB.locked, RADAR_RGB.label);
    }
    if (!podKursorem) return;
    for (let i = 0; i < S.n; i++) {
      if (slad[i] !== kursor) continue;
      const o = opisSladu(opisKursora, kursor, we.okret);
      napisy.podpis(ctx, podpisKursora, kursor, x[i], y[i], m[i] + 3 * u, o.nazwa, o.dist, o.dz, radarAffRgb(kursor.aff, kursor.kind), RADAR_RGB.label);
      return;
    }
  }

  return {
    nazwa: 'B · hologram kamery',
    zPochyleniem: true,
    zmianaKadru() { tarcza.zmianaKadru(); },

    rysuj(ctx, we) {
      K = we.kadr; u = K.u; c = Math.cos(we.theta); s = Math.sin(we.theta);
      S.ob = Math.max(0.9 * K.dpr, 0.75 * u);
      // pochylenie: w KAMERZE za kamerą gry bez opóźnienia, H-UP / N-UP stałe, między nimi przejście
      const cel = we.orientacja === 'kamera' ? pochylenieHologramu(we.pochylenieKamery) : POCHYLENIE.stale;
      if (we.orientacja !== orientacja) { if (orientacja) odchylka = kat - cel; orientacja = we.orientacja; }
      odchylka *= Math.exp(-we.dt / TAU_POCHYLENIA);
      if (Math.abs(odchylka) < 0.001) odchylka = 0;
      kat = cel + odchylka;
      ustawRzut(rz, K, kat);

      zbierz(we);
      nWyr = 0;
      if (we.cel) wyroznij(we, we.cel, '', we.cel.sx, we.cel.sy, we.cel.sz, false);
      for (let j = 0; j < we.celeFabuly.length; j++) { const o = we.celeFabuly[j]; wyroznij(we, o.slad, o.etykieta, o.x, o.y, o.z, true); }
      uporzadkuj();
      wpiszWskazania();
      const kursor = we.kursor ? wskaz(we.kursor.x, we.kursor.y, PROMIEN_KURSORA * u) : null;

      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = 1;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'butt';
      const n = S.n;
      tarcza.plyta(ctx, K, rz);
      podklad.rysuj(ctx, we, rz, c, s);
      for (let k = 0; k < n; k++) if (warstwa[kolej[k]] === POD) kontakt(ctx, we, kolej[k]);
      tarcza.siatka(ctx, we, rz, c, s);
      tarcza.fala(ctx, we, rz, c, s);
      wysokosci(ctx);
      podroz(ctx, we);
      zestrzelone(ctx, we);
      tarcza.opisy(ctx, we, rz);
      let wlasny = false;
      for (let k = 0; k < n; k++) {
        const i = kolej[k];
        if (warstwa[i] !== NAD) continue;
        if (!wlasny && klucz[i] < 0) { wlasny = true; grot(ctx, S, WLASNY, RAMPY.own, false); }
        kontakt(ctx, we, i);
      }
      if (!wlasny) grot(ctx, S, WLASNY, RAMPY.own, false);
      wyroznione(ctx, we);
      if (kursor) for (let i = 0; i < n; i++) if (slad[i] === kursor) {
        if (!wazny[i] && warstwa[i] !== WYROZNIONY) lacznik(ctx, i, radarAffRgb(kursor.aff, kursor.kind), 0.95);
        pierscien(ctx, i, 2.6 * u, RADAR_RGB.label, 1, 1);
        break;
      }
      podpisy(ctx, we, kursor);
      K = null;
    },

    wskaz,
    wskazania: () => wsk
  };
}
/** Obwódka celu misji — jasna, żeby nie zginął w tłumie. */
const OBWODKA_CELU = 'rgba(255, 226, 234, 0.95)';
