// OKNA MAPY I SIATKA WOKÓŁ OKA (czyste). Karta trzyma ląd w oknach o oczkach 5 m … 5 km. Każde jedzie za okiem, a po
// przesunięciu liczą się tylko odsłonięte kolumny i wiersze. Siatka to płaty 32 × 32 na zagnieżdżonych poziomach:
// brzeg poziomu przechodzi w kształt poziomu rzadszego, więc nie ma szpar ani skoków.
import { DOL, LICO } from './wymiary.js';
import { ILE_JEDN } from './mapa.js';

export const BOK = 1024, WARSTW = 8;
export const L_OD = 2, L_DO = 12, L_SIATKI_DO = 15;
/** Płat siatki: 32 oczka po dwa piksele okna. Obszar poziomu ma 12 × 12 płatów. */
export const PLAT = 64, OBSZAR = 12;
export const RODZAJ = { grunt: 0, dol: 1, gora: 2, spod: 3 };
export const MAKS_PLATOW = 3000, MAKS_PROSTOKATOW = 32;

const ceilParz = (x) => Math.ceil(x / 2) * 2;

/** Rozkład okien w tablicy tekstur: warstwa, pierwszy wiersz, długość wzdłuż obwodu, liczba wierszy w poprzek. */
export function rozkladOkien(lad) {
  const W = lad.szerokosc / lad.jednostka, out = [];
  for (let l = 0; l <= L_DO; l++) {
    const wierszy = ceilParz(Math.ceil(W / (1 << l)) + 1), dl = l < 8 ? BOK : l === 12 ? 8 * BOK : 2 * BOK;
    out.push({ l, warstwa: l - L_OD, wiersz: 0, dl, wierszy, wysokosc: Math.min(BOK, wierszy), oczko: lad.jednostka * (1 << l) });
  }
  const pakuj = (warstwa, lista) => { let y = 0; for (const l of lista) { const q = out[l]; q.warstwa = warstwa; q.wiersz = y; y += q.wierszy * q.dl / BOK; } if (y > BOK) throw new Error(`okna lądu nie mieszczą się w warstwie: ${y}`); };
  pakuj(6, [8, 11]);
  pakuj(7, [9, 10, 12]);
  return out;
}

export function oknaLadu(lad) {
  const R = rozkladOkien(lad), JED = lad.jednostka, W = lad.szerokosc / JED, TAU = Math.PI * 2;
  const okna = R.map((q) => ({ ...q, i0: 0, j0: 0, gotowe: false, czynne: false }));
  const S = {
    X: 0, D: 0, E0: new Int32Array(2), reszta: new Float64Array(2), wys: 0, odl: 0, kat: 0, rho: 0, lMin: L_DO, lCel: L_DO,
    // prostokąty do policzenia: [początek, poziom, i0, j0, szer, wys] × n; `punktow` razem
    prost: new Int32Array(MAKS_PROSTOKATOW * 6), n: 0, punktow: 0,
    platy: new Float32Array(MAKS_PLATOW * 4), nPlatow: 0,
    // granice obszaru siatki [jednostki względem E0], ±1e9 tam, gdzie obszar kończy się na krawędzi lądu
    granice: new Float32Array((L_SIATKI_DO + 1) * 4), siatkaOd: 0, wszystkie: false
  };
  const px0 = new Int32Array(L_SIATKI_DO + 1), py0 = new Int32Array(L_SIATKI_DO + 1);
  const wys = { h: 0 };

  function prostokat(l, i, j, w, h) {
    if (w <= 0 || h <= 0) return;
    const k = S.n++ * 6;
    S.prost[k] = S.punktow; S.prost[k + 1] = l; S.prost[k + 2] = i; S.prost[k + 3] = j; S.prost[k + 4] = w; S.prost[k + 5] = h;
    S.punktow += w * h;
  }

  function okno(q, wolne) {
    const sk = 1 << q.l, ileS = ILE_JEDN / sk, pelne = q.dl >= ileS;
    const i = pelne ? 0 : Math.floor(S.X / sk / 8) * 8 - q.dl / 2;
    const j = q.wierszy <= q.wysokosc ? 0 : Math.max(0, Math.min(Math.ceil((q.wierszy - q.wysokosc) / 8) * 8, Math.floor(S.D / sk / 8) * 8 - q.wysokosc / 2));
    const w = Math.min(q.dl, ileS);
    if (!q.gotowe) {
      if (!wolne) return false;
      q.i0 = i; q.j0 = j; q.gotowe = true;
      prostokat(q.l, i, j, w, q.wysokosc);
      return true;
    }
    if (pelne) return true;
    let di = i - q.i0; di -= Math.round(di / ileS) * ileS;
    const dj = j - q.j0;
    if (!di && !dj) return true;
    if (Math.abs(di) >= w || Math.abs(dj) >= q.wysokosc) { q.i0 = i; q.j0 = j; prostokat(q.l, i, j, w, q.wysokosc); return true; }
    if (di > 0) prostokat(q.l, i + w - di, j, di, q.wysokosc); else if (di < 0) prostokat(q.l, i, j, -di, q.wysokosc);
    if (dj > 0) prostokat(q.l, i, j + q.wysokosc - dj, w, dj); else if (dj < 0) prostokat(q.l, i, j, w, -dj);
    q.i0 = i; q.j0 = j;
    return true;
  }

  /** Oko względem środka obręczy [m]. `naraz` — ile całych okien wolno policzyć w tej klatce. */
  function ustaw(x, y, z, naraz = 2) {
    const rho = Math.sqrt(x * x + y * y), a = Math.atan2(y, x);
    let u = (lad.kat - a) / TAU; u -= Math.floor(u);
    S.kat = a; S.rho = rho;
    S.X = u * ILE_JEDN; S.D = (z - DOL) / JED;
    S.E0[0] = Math.floor(S.X); S.E0[1] = Math.floor(S.D);
    S.reszta[0] = S.X - S.E0[0]; S.reszta[1] = S.D - S.E0[1];
    S.wys = lad.r + LICO - rho;
    const p = lad.przekroj(u * lad.obwod), d = Math.max(0, Math.min(p.do, z - DOL));
    // Szczyt obok oka bywa bliżej niż grunt pod nim, stąd zapas na strome zbocze.
    const grunt = lad.probka(p, d, wys).h, nad = S.wys >= grunt ? (S.wys - grunt) * (S.wys < 9500 ? .62 : 1) : S.wys < -4000 ? -S.wys : 0, bok = Math.abs(z - DOL - d);
    S.odl = Math.sqrt(nad * nad + bok * bok);
    // Poziom, którego oczko widać z tej odległości. Zapas przy zmianie, żeby okna nie liczyły się na zmianę.
    const surowy = Math.log2(Math.max(1, S.odl) / (BOK * .43 * JED));
    if (surowy + 1 < S.lCel - .15 || surowy > S.lCel + .1) S.lCel = Math.max(L_OD, Math.min(L_DO, Math.ceil(surowy)));
    S.n = 0; S.punktow = 0;
    let wolne = naraz, lacznie = L_DO;
    for (let l = L_DO; l >= L_OD; l--) {
      const q = okna[l];
      if (l < S.lCel) { q.gotowe = q.czynne = false; continue; }
      const bylo = q.gotowe;
      q.czynne = okno(q, wolne > 0);
      if (!q.czynne) { for (let k = l - 1; k >= L_OD; k--) okna[k].czynne = okna[k].gotowe = false; break; }
      if (!bylo) wolne--;
      lacznie = l;
    }
    S.lMin = lacznie;
    obszary();
    return S;
  }

  // Obszary siatki poziomów. Początek zawsze parzysty: kończy się na linii poziomu rzadszego.
  function obszary() {
    S.siatkaOd = S.lMin;
    for (let l = S.siatkaOd; l <= L_SIATKI_DO; l++) {
      const bok = 2 ** l * PLAT, ileS = ILE_JEDN / bok, ileD = Math.ceil(W / bok), g = l * 4;
      const cx = Math.round(S.X / (2 * bok)) * 2, pelny = ileS <= OBSZAR + 4;
      px0[l] = pelny ? 0 : cx - OBSZAR / 2;
      const najw = Math.max(0, ceilParz(ileD - OBSZAR));
      py0[l] = Math.max(0, Math.min(najw, Math.round(S.D / (2 * bok)) * 2 - OBSZAR / 2));
      S.granice[g] = pelny ? -1e9 : px0[l] * bok - S.E0[0];
      S.granice[g + 1] = pelny ? 1e9 : (px0[l] + OBSZAR) * bok - S.E0[0];
      S.granice[g + 2] = py0[l] === 0 ? -1e9 : py0[l] * bok - S.E0[1];
      S.granice[g + 3] = py0[l] + OBSZAR >= ileD ? 1e9 : (py0[l] + OBSZAR) * bok - S.E0[1];
    }
  }

  /**
   * Lista płatów w stożku widoku. `kam`: przod [x, y, z] w scenie, `polowa` — kąt od osi do rogu kadru [rad].
   * Wynik w S.platy: [poziom, px, py, rodzaj].
   */
  function platy(kam) {
    const ca = Math.cos(S.kat), sa = Math.sin(S.kat), F = kam.przod;
    // Kierunek patrzenia w osiach: styczna (rosnące s), w głąb, pion ku Ziemi.
    const fs = F[0] * sa - F[1] * ca, fd = F[2], fh = -(F[0] * ca + F[1] * sa);
    const cp = Math.cos(kam.polowa), sp = Math.sin(kam.polowa);
    let n = 0;
    function widac(x0, x1, y0, y1, h0, h1) {
      // Kula wokół płata z krzywizną obręczy, w metrach względem oka.
      const x = (x0 + x1) / 2 * JED, y = (y0 + y1) / 2 * JED, a = x / lad.r, s = Math.sin(a / 2);
      const rho = lad.r, X = rho * Math.sin(a), H = 2 * rho * s * s + (h0 + h1) / 2 - S.wys;
      const px = (x1 - x0) / 2 * JED, py = (y1 - y0) / 2 * JED, ph = (h1 - h0) / 2 + px * px / (2 * lad.r);
      const r = Math.sqrt(px * px + py * py + ph * ph), d2 = X * X + y * y + H * H;
      if (d2 <= r * r) return true;
      const wzdluz = X * fs + y * fd + H * fh, bok = Math.sqrt(Math.max(0, d2 - wzdluz * wzdluz));
      return bok * cp - wzdluz * sp < r;
    }
    const dodaj = (l, px, py, rodzaj) => { if (n >= MAKS_PLATOW) return; const k = n++ * 4; S.platy[k] = l; S.platy[k + 1] = px; S.platy[k + 2] = py; S.platy[k + 3] = rodzaj; };
    const wszystkie = S.wszystkie;
    for (let l = S.siatkaOd; l <= L_SIATKI_DO; l++) {
      const bok = 2 ** l * PLAT, ileS = ILE_JEDN / bok, ileD = Math.ceil(W / bok), pelny = ileS <= OBSZAR + 4, ile = pelny ? ileS : OBSZAR;
      const dziecko = l > S.siatkaOd, cx0 = dziecko ? px0[l - 1] / 2 : 0, cy0 = dziecko ? py0[l - 1] / 2 : 0;
      const dzieckoPelne = dziecko && ILE_JEDN / (bok / 2) <= OBSZAR + 4;
      for (let a = 0; a < ile; a++) {
        const px = px0[l] + a, pw = px - Math.floor(px / ileS) * ileS;
        const x0 = roznica(px * bok), x1 = x0 + bok;
        let wDziecku = false;
        if (dziecko && !dzieckoPelne) { let q = px - cx0; q -= Math.floor(q / ileS) * ileS; wDziecku = q < OBSZAR / 2; }
        const p0 = lad.przekroj(pw * bok * JED), do0 = p0.do, do1 = lad.przekroj((pw + 1) * bok * JED).do, doMin = Math.min(do0, do1) / JED, doMax = Math.max(do0, do1) / JED;
        let sciana = false;
        for (let b = 0; b < OBSZAR; b++) {
          const py = py0[l] + b;
          if (py >= ileD) break;
          const gorna = !sciana && (py + 1) * bok >= doMin;
          sciana ||= gorna;
          if (wDziecku && py >= cy0 && py < cy0 + OBSZAR / 2) continue;
          const y0 = py * bok, y1 = y0 + bok;
          if (y0 >= doMax) break;
          if (wszystkie || widac(x0, x1, y0 - S.E0[1], Math.min(y1, W) - S.E0[1], -500, 8200)) dodaj(l, pw, py, RODZAJ.grunt);
          if (py === 0 && (wszystkie || widac(x0, x1, -S.E0[1], -S.E0[1], -10000, 8200))) dodaj(l, pw, py, RODZAJ.dol);
          if (gorna && (wszystkie || widac(x0, x1, doMin - S.E0[1], doMax - S.E0[1], -10000, 3500))) dodaj(l, pw, py, RODZAJ.gora);
        }
        // Spód jest płaski w poprzek, więc wystarczy jeden pas płatów od poziomu z oczkiem 640 m.
        if (l >= Math.max(8, S.siatkaOd) && !(wDziecku && l > Math.max(8, S.siatkaOd))) if (wszystkie || widac(x0, x1, -S.E0[1], W - S.E0[1], -10200, -9800)) dodaj(l, pw, 0, RODZAJ.spod);
      }
    }
    S.nPlatow = n;
    return n;
  }
  function roznica(x) { let d = x - S.E0[0]; d -= Math.round(d / ILE_JEDN) * ILE_JEDN; return d; }

  return { rozklad: R, okna, stan: S, ustaw, platy, px0, py0 };
}
