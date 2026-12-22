// ============================================================
// RADAR 3D · B — TARCZA HOLOGRAMU: tło kopuły, szklana płyta płaszczyzny lotu, okręgi zasięgu z opisem w km, podziałka
// kursów na brzegu i fala skanu X. Czyste rysowanie na podanym `ctx`, bez DOM i bez alokacji w stanie ustalonym
// (gradienty raz na płótno, w układzie koła jednostkowego — pochylenie i rozmiar daje transformacja).
// ============================================================
import { RADAR_RGB } from '../../radar/radarConfig.js';
import { radarColor, stampRadarText } from '../../radar/radarSymbols.js';
import { czoloFali } from '../kontrakt.js';
import { okragTarczy, rzutuj, ulamekOdleglosci, wysokoscU } from './rzut.js';
import { POZA, WSZYSTKO, lukKola, utworzLuk } from './podklad.js';

const TAU = Math.PI * 2;
/** Okręgi zasięgu [km] i ich opisy. */
const KM = [0.5, 1, 2, 5, 10, 20, 40];
export const OPIS_KM = ['0,5', '1', '2', '5', '10', '20', '40'];
/** Kierunek opisów okręgów na tarczy (od prawej, w głąb dodatnio) — przednia prawa ćwiartka. */
const KAT_OPISU = -0.36, OX = Math.cos(KAT_OPISU), OY = Math.sin(KAT_OPISU);
/** Litera północy: ułamek promienia, tuż za jasną kreską podziałki. */
const RO_N = 0.82;
/** Pół szerokości znaku i najmniejszy odstęp sąsiednich opisów w wysokościach czcionki (przy ODSTEP opis znika, od ODSTEP + 0,08 pełny). */
export const POL_ZNAKU = 0.28, ODSTEP = 0.12;

/**
 * Pamięć miejsc opisów (jedna na obraz). AGENT: punkt rzutu `q` musi leżeć tutaj, nie na poziomie modułu — stały obiekt modułu
 * podany do wspólnego `rzutuj` zmienia jego kompilację w V8 i cały podkład zaczyna pakować liczby (+12 kB na klatkę).
 */
export function utworzMiejscaOpisow() {
  return { x: new Float64Array(KM.length), y: new Float64Array(KM.length), alfa: new Float64Array(KM.length), q: { x: 0, y: 0, s: 1 } };
}
/**
 * Miejsca opisów okręgów [px] i ich widoczność (0 — bez opisu), `rozmiar` — czcionka [px]. Od skraju do środka: opis
 * stykający się z dalszym znika — „0,5” tuż przy „1” czyta się jak „0,51”.
 */
export function miejscaOpisow(rz, zasieg, rozmiar, M) {
  const q = M.q;
  let dalszy = 1e9;
  for (let i = KM.length - 1; i >= 0; i--) {
    const ro = ulamekOdleglosci(KM[i] * 1000, zasieg), pol = POL_ZNAKU * rozmiar * OPIS_KM[i].length;
    rzutuj(rz, ro * OX, ro * OY, 0, q);
    const a = Math.min(1, (ro - 0.212) / 0.018, (0.9 - ro) / 0.05, ((dalszy - q.x - pol) / rozmiar - ODSTEP) / 0.08);
    M.x[i] = q.x; M.y[i] = q.y; M.alfa[i] = a > 0 ? a : 0;
    if (a > 0) dalszy = q.x - pol;
  }
  return M;
}

export function utworzTarcze() {
  const e = { y: 0, a: 0, b: 0 }, q = { x: 0, y: 0, s: 1 }, F = { r: 0, alfa: 0 }, luk = utworzLuk(), stemple = new Array(KM.length).fill(null), M = utworzMiejscaOpisow();
  let pamiec = null, tlo = null, szklo = null, font = '', rozmiar = 0, stempelN = null;

  function gradienty(ctx) {
    if (pamiec === ctx) return;
    pamiec = ctx;
    tlo = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    tlo.addColorStop(0, 'rgb(11, 19, 28)');
    tlo.addColorStop(0.72, 'rgb(6, 11, 17)');
    tlo.addColorStop(1, 'rgb(3, 6, 10)');
    szklo = ctx.createRadialGradient(0, -0.15, 0, 0, 0, 1);
    szklo.addColorStop(0, 'rgb(27, 40, 53)');
    szklo.addColorStop(0.5, 'rgb(19, 30, 41)');
    szklo.addColorStop(1, 'rgb(12, 20, 29)');
  }
  /** Koło jednostkowe w (x, y) o półosiach a, b wypełnione gradientem. */
  function kolo(ctx, x, y, a, b, wyp) {
    ctx.setTransform(a, 0, 0, b, x, y);
    ctx.fillStyle = wyp;
    ctx.beginPath();
    ctx.arc(0, 0, 1, 0, TAU);
    ctx.fill();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  return {
    zmianaKadru() { pamiec = null; stemple.fill(null); stempelN = null; },

    /** Całe płótno i szklana płyta (z grubością brzegu). */
    plyta(ctx, K, rz) {
      gradienty(ctx);
      ctx.fillStyle = 'rgb(3, 6, 10)';
      ctx.fillRect(0, 0, K.W, K.H);
      kolo(ctx, K.kolo.x, K.kolo.y, K.kolo.r, K.kolo.r, tlo);
      okragTarczy(rz, 1, e);
      const g = 2.1 * rz.u * rz.sin;
      ctx.fillStyle = 'rgb(38, 60, 80)';
      ctx.beginPath();
      ctx.ellipse(rz.cx, e.y + g, e.a, e.b, 0, 0, TAU);
      ctx.fill();
      kolo(ctx, rz.cx, e.y, e.a, e.b, szklo);
    },

    /** Okręgi zasięgu, brzeg i podziałka kursów co 30° (północ jaśniejsza). */
    siatka(ctx, we, rz, c, s) {
      const u = rz.u, lw = Math.max(1, 0.75 * u);
      ctx.lineWidth = lw;
      for (let i = 0; i < KM.length; i++) {
        const ro = ulamekOdleglosci(KM[i] * 1000, we.zasieg);
        const alfa = Math.min(1, (ro - 0.17) / 0.05, (0.93 - ro) / 0.05);
        if (!(alfa > 0)) continue;
        okragTarczy(rz, ro, e);
        ctx.strokeStyle = radarColor(RADAR_RGB.grid, 0.2 * alfa);
        ctx.beginPath();
        ctx.ellipse(rz.cx, e.y, e.a, e.b, 0, 0, TAU);
        ctx.stroke();
      }
      okragTarczy(rz, 1, e);
      ctx.strokeStyle = radarColor(RADAR_RGB.grid, 0.5);
      ctx.beginPath();
      ctx.ellipse(rz.cx, e.y, e.a, e.b, 0, 0, TAU);
      ctx.stroke();
      ctx.beginPath();
      for (let k = 1; k < 12; k++) kreska(ctx, rz, c, s, k * Math.PI / 6, k % 3 ? 0.965 : 0.93);
      ctx.stroke();
      ctx.strokeStyle = radarColor(RADAR_RGB.label, 0.95);
      ctx.lineWidth = 1.7 * lw;
      ctx.beginPath();
      kreska(ctx, rz, c, s, 0, 0.9);
      ctx.stroke();
    },

    /** Opisy okręgów w km (po stronie patrzącego, przy linii okręgu) i litera N; pod podpisem kontaktu (`napisy`) opisu nie ma. */
    opisy(ctx, we, rz, c, s, napisy) {
      const K = we.kadr;
      if (rozmiar !== K.czcionka) { rozmiar = K.czcionka; font = `${rozmiar}px Consolas, "Courier New", monospace`; }
      miejscaOpisow(rz, we.zasieg, rozmiar, M);
      for (let i = 0; i < KM.length; i++) {
        if (!(M.alfa[i] > 0) || napisy.zaslania(M.x[i], M.y[i], POL_ZNAKU * rozmiar * OPIS_KM[i].length, 0.45 * rozmiar)) continue;
        stemple[i] = stampRadarText(ctx, stemple[i], OPIS_KM[i], font, M.x[i], M.y[i], RADAR_RGB.label, 0.5 * M.alfa[i], 'center', 'middle', Math.max(3, 0.3 * rozmiar));
      }
      rzutuj(rz, RO_N * s, RO_N * c, 0, q);
      if (!napisy.zaslania(q.x, q.y, 0.3 * rozmiar, 0.45 * rozmiar)) stempelN = stampRadarText(ctx, stempelN, 'N', font, q.x, q.y, RADAR_RGB.label, 0.62, 'center', 'middle', Math.max(3, 0.3 * rozmiar));
    },

    /** Fala skanu X: przecięcie kuli z płaszczyzną lotu (jasna linia, pas za nią) i obrys kopuły kuli nad tarczą. */
    fala(ctx, we, rz, c, s) {
      czoloFali(we.fala, F);
      if (!(F.alfa > 0.01) || !(F.r > 1)) return;
      const u = rz.u, dx = we.fala.x - we.okret.x, dy = we.fala.y - we.okret.y, ro = ulamekOdleglosci(F.r, we.zasieg);
      // kopuła: przekrój kuli w skalach tarczy — półoś pozioma jak okrąg, pionowa z wysokości
      const H = wysokoscU(F.r) * u, a = rz.A * ro, b = Math.sqrt(a * a * rz.cos * rz.cos + H * H * rz.sin * rz.sin);
      const d = Math.sqrt(dx * dx + dy * dy), k = d > 1 ? (Math.min(1.6, ulamekOdleglosci(F.r + d, we.zasieg)) - Math.min(1.6, ulamekOdleglosci(Math.abs(F.r - d), we.zasieg))) / (2 * d) : 0;
      rzutuj(rz, (dx * c - dy * s) * k, -(dx * s + dy * c) * k, 0, q);
      if (ro < 1.6) {
        const g = F.alfa * Math.min(1, (1.6 - ro) / 0.4);
        ctx.fillStyle = radarColor(RADAR_RGB.ping, 0.05 * g);
        ctx.strokeStyle = radarColor(RADAR_RGB.ping, 0.34 * g);
        ctx.lineWidth = Math.max(1, 0.8 * u);
        ctx.beginPath();
        ctx.ellipse(q.x, q.y, a, b, 0, Math.PI, TAU);
        ctx.fill();
        ctx.stroke();
      }
      lukKola(luk, dx, dy, F.r, we.zasieg);
      if (luk.rodzaj === POZA || luk.rodzaj === WSZYSTKO) return;
      ctx.beginPath();
      for (let i = 0; i < luk.n; i++) {
        const wx = luk.p[2 * i], wy = luk.p[2 * i + 1];
        rzutuj(rz, wx * c - wy * s, -(wx * s + wy * c), 0, q);
        if (i) ctx.lineTo(q.x, q.y); else ctx.moveTo(q.x, q.y);
      }
      ctx.strokeStyle = radarColor(RADAR_RGB.ping, 0.2 * F.alfa);
      ctx.lineWidth = 6 * u;
      ctx.stroke();
      ctx.strokeStyle = radarColor(RADAR_RGB.ping, 0.95 * F.alfa);
      ctx.lineWidth = Math.max(1.2, 1.3 * u);
      ctx.stroke();
    }
  };

  /** Kreska podziałki na brzegu tarczy: kurs `kat` od północy (świat gry: północ = −y), od promienia `od` do brzegu. */
  function kreska(ctx, rz, c, s, kat, od) {
    const wx = Math.sin(kat), wy = -Math.cos(kat), X = wx * c - wy * s, Y = -(wx * s + wy * c);
    rzutuj(rz, X * od, Y * od, 0, q);
    ctx.moveTo(q.x, q.y);
    rzutuj(rz, X, Y, 0, q);
    ctx.lineTo(q.x, q.y);
  }
}
