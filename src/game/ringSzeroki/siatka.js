// Siatka rozwiniętej obręczy. 256 płatów domyka poziom orbitalny, każdy kolejny
// poziom zastępuje 4×4 całe płaty poprzedniego przez 8×8 dwukrotnie drobniejszych.
// Okno jedzie co dwa płaty. Zewnętrzny pas siada na trójkątach rodzica jeszcze
// przed przesunięciem okna. Przekroje skrajne mają również burtę i zamknięte dno.
import { BOK_KOSMOS } from './wymiary.js';

const N = 16, RZAD = N + 1, WIERZCH = RZAD * RZAD;
const PAS = RZAD * 2, KAFEL = WIERZCH + PAS * 3;
const BAZA = 256, OKNO = 8, POZIOMY = 10;
const KROK = 8192;
const modulo = (x, n) => x - Math.floor(x / n) * n;

// Krawędź okna leży 3–5 płatów od oka. Tam dziecko jest już złożone, rodzic (do 2,5) jeszcze nie.
export const SIEC = { baza: BAZA, krok: KROK, od: 2.54, do: 2.96, dal: .22, kafel: KAFEL };
export const POLA = { position: 3, lokalna: 3, doRodzica: 3, adresLadu: 4, gleba: 4, doGleby: 4, stok: 4 };

function poziom(l, poczatek) {
  const skala = 1 << l, nx = BAZA * skala, ny = skala;
  const w = l ? OKNO : nx, h = Math.min(OKNO, ny);
  const ile = w * h;
  return { l, skala, nx, ny, w, h, poczatek, ile, x: -1, y: -1,
    klucze: new Int32Array(ile).fill(-1) };
}

// Dane tej samej kolumny w double. Na kartę trafia gruby początek (wielokrotność
// 8192 m) i mała reszta. Węzeł najpierw odejmuje początek oka, dopiero dodaje resztę.
export function siatkaLadu(lad) {
  const doSrodka = lad.kierunek < 0;
  const poziomy = [];
  let ile = 0;
  for (let l = 0; l < POZIOMY; l++) {
    const p = poziom(l, ile);
    poziomy.push(p);
    ile += p.ile;
  }
  const dane = {};
  for (const [pole, n] of Object.entries(POLA)) dane[pole] = new Float32Array(ile * KAFEL * n);
  const { position, lokalna, doRodzica, adresLadu, gleba, doGleby, stok } = dane;
  const indeks = new Uint32Array(ile * 6 * (N * N + 3 * N));
  const surowe = new Float64Array(KAFEL * 3);
  const probka = { h: 0, woda: 0, las: 0 }, xyz = { x: 0, y: 0, z: 0 };
  const O = lad.obwod, W = lad.szerokosc, skalaDali = Math.min(W - lad.poczatek, O / BAZA);
  const stan = { u: 0, v: 0, vOka: 0, dal: 0, x: 0, y: 0, z: 0, ile: 0, liczba: 0, nowe: 0, zmiana: false,
    od: new Int32Array(POZIOMY), do: new Int32Array(POZIOMY) };

  function zapisz(k, j, u, v, skala, p, d, h, rodzaj) {
    lad.punkt(p, d, h, xyz);
    const a = (k + j) * 3, b = (k + j) * 4;
    surowe[3 * j] = xyz.x;
    surowe[3 * j + 1] = xyz.y;
    surowe[3 * j + 2] = xyz.z;
    for (let i = 0; i < 3; i++) {
      const t = surowe[j * 3 + i], grubo = Math.round(t / KROK) * KROK;
      position[a + i] = grubo;
      lokalna[a + i] = t - grubo;
    }
    adresLadu[b] = u;
    adresLadu[b + 1] = v;
    adresLadu[b + 2] = skala;
    adresLadu[b + 3] = rodzaj;
    gleba[b] = d;
    gleba[b + 1] = h;
    gleba[b + 2] = probka.woda;
    gleba[b + 3] = probka.las;
    stok[b + 2] = probka.rzeka;
    stok[b + 3] = probka.koryto;
  }

  // W siatce z przekątną (0,0)–(1,1) dodatkowy punkt jest środkiem odcinka
  // poziomego, pionowego albo tej przekątnej. Tę samą wagę dostaje pole wody.
  function zloz(k, j, delta) {
    const a = (k + j) * 3, b = (k + j) * 4, c = j * 3;
    for (let i = 0; i < 3; i++) doRodzica[a + i] =
      (surowe[c + i - delta * 3] + surowe[c + i + delta * 3]) * .5 - surowe[c + i];
    for (let i = 0; i < 4; i++) doGleby[b + i] =
      (gleba[b + i - delta * 4] + gleba[b + i + delta * 4]) * .5 - gleba[b + i];
  }

  function wypelnij(L, nr, tx, ty) {
    const k = nr * KAFEL, skala = L.l ? L.skala : 0;
    const od = ty / L.ny, doV = (ty + 1) / L.ny;
    const ds = O / (N * L.nx), dv = 1 / (N * L.ny);
    for (let i = 0; i <= N; i++) {
      const u = (tx * N + i) / (N * L.nx), p = lad.przekroj(u * O);
      for (let j = 0; j <= N; j++) {
        const v = od + j * dv, d = p.od + v * (W - p.od);
        lad.probka(p, d, probka);
        zapisz(k, i * RZAD + j, u, v, skala, p, d, probka.h, 0);
        if ((j === 0 && !ty) || (j === N && doV === 1)) {
          const a = WIERZCH + 2 * i + (j ? PAS : 0);
          zapisz(k, a, u, v, skala, p, d, probka.h, j ? 1 : -1);
          zapisz(k, a + 1, u, v, skala, p, d, p.spod, j ? 1 : -1);
        }
      }
      const a = WIERZCH + 2 * PAS + 2 * i;
      zapisz(k, a, u, od, skala, p, p.od + od * (W - p.od), p.spod, 2);
      zapisz(k, a + 1, u, doV, skala, p, p.od + doV * (W - p.od), p.spod, 2);
    }
    for (let i = 0; i <= N; i++) {
      for (let j = 0; j <= N; j++) {
        const a = i * RZAD + j, b = (k + a) * 4;
        if (L.l && (i & 1 || j & 1)) zloz(k, a, (i & 1) * RZAD + (j & 1));
        const l = b - (i ? RZAD * 4 : 0), r = b + (i < N ? RZAD * 4 : 0);
        const t = b - (j ? 4 : 0), f = b + (j < N ? 4 : 0);
        const dy = (gleba[f + 1] - gleba[t + 1]) / (gleba[f] - gleba[t]);
        stok[b] = (gleba[r + 1] - gleba[l + 1] - dy * (gleba[r] - gleba[l])) / (ds * (i && i < N ? 2 : 1));
        stok[b + 1] = dy;
      }
      if (!L.l || !(i & 1)) continue;
      for (let a = WIERZCH + 2 * i; a < KAFEL; a += PAS) {
        zloz(k, a, 2);
        zloz(k, a + 1, 2);
      }
    }
  }

  // Każda strona ma trójkąty zwrócone na zewnątrz. Z gruntu Ziemi precyzja głębi
  // nie wystarcza do rozdzielenia powierzchni i leżącego 2,5 km za nią dna.
  function pas(a, w, h, odwroc) {
    let n = stan.liczba;
    const lewy = odwroc ? h + 2 : h + 1, prawy = odwroc ? h + 1 : h + 2;
    const drugi = odwroc ? 1 : h + 2, trzeci = odwroc ? h + 2 : 1;
    for (let i = 0; i < w; i++) {
      for (let j = 0; j < h; j++) {
        const b = a + j;
        indeks[n++] = b; indeks[n++] = b + lewy; indeks[n++] = b + prawy;
        indeks[n++] = b; indeks[n++] = b + drugi; indeks[n++] = b + trzeci;
      }
      a += h + 1;
    }
    stan.liczba = n;
  }

  function indeksy(L, dziecko) {
    for (let x = L.x; x < L.x + L.w; x++) {
      const ix = modulo(x, L.nx);
      const pod = dziecko && modulo(ix - dziecko.x / 2, L.nx) < dziecko.w / 2;
      for (let y = L.y; y < L.y + L.h; y++) {
        if (pod && y >= dziecko.y / 2 && y < (dziecko.y + dziecko.h) / 2) continue;
        const k = (L.poczatek + (ix % L.w) * L.h + (y % L.h)) * KAFEL;
        pas(k, N, N, !doSrodka);
        if (!y) pas(k + WIERZCH, N, 1, doSrodka);
        if (y + 1 === L.ny) pas(k + WIERZCH + PAS, N, 1, !doSrodka);
        pas(k + WIERZCH + 2 * PAS, N, 1, doSrodka);
      }
    }
  }

  function ustaw(x, y, z) {
    const rho = Math.sqrt(x * x + y * y);
    const u = modulo((lad.kat - Math.atan2(y, x)) / (2 * Math.PI), 1);
    const d = lad.pion ? z + W / 2 : lad.r + BOK_KOSMOS - rho;
    const od = lad.przekroj(u * O).od;
    const h = lad.pion ? (rho - lad.r) * lad.kierunek : z;
    // W panoramie oba brzegi muszą mieć rozdzielczość wystarczającą do odczytania rzek.
    // Wysoko nad obręczą środek okna płynnie przesuwa się znad oka na środek pasa.
    stan.vOka = Math.max(0, Math.min(1, (d - od) / (W - od)));
    const v = .5 + (stan.vOka - .5) * Math.max(0, 1 - Math.max(0, Math.abs(h) - 15000) / (W - 15000));
    const dal = Math.max(0, Math.abs(h) - 8500, od - d, d - W) / skalaDali;
    stan.u = u; stan.v = v; stan.dal = dal;
    stan.x = Math.round(x / KROK) * KROK;
    stan.y = Math.round(y / KROK) * KROK;
    stan.z = Math.round(z / KROK) * KROK;
    stan.zmiana = false;
    stan.nowe = 0;
    let n = 0;
    for (const L of poziomy) {
      stan.od[n] = ile;
      stan.do[n] = 0;
      if (L.l && dal * SIEC.dal * L.skala >= SIEC.do) break;
      const px = L.l ? Math.round(u * L.nx / 2) * 2 - 4 : 0;
      const py = Math.min(L.ny - L.h, Math.max(0, Math.round(v * L.ny / 2) * 2 - 4));
      n++;
      if (L.x === px && L.y === py) continue;
      L.x = px; L.y = py;
      stan.zmiana = true;
      for (let a = px; a < px + L.w; a++) {
        const ix = modulo(a, L.nx);
        for (let b = py; b < py + L.h; b++) {
          const j = (ix % L.w) * L.h + (b % L.h), klucz = ix * L.ny + b;
          if (L.klucze[j] === klucz) continue;
          L.klucze[j] = klucz;
          const nr = L.poczatek + j;
          wypelnij(L, nr, ix, b);
          stan.nowe++;
          stan.od[L.l] = Math.min(stan.od[L.l], nr);
          stan.do[L.l] = Math.max(stan.do[L.l], nr + 1);
        }
      }
    }
    if (stan.zmiana || n !== stan.ile) {
      stan.zmiana = true;
      stan.liczba = 0;
      stan.ile = n;
      for (let i = 0; i < n; i++) indeksy(poziomy[i], i + 1 < n ? poziomy[i + 1] : null);
    }
    return stan;
  }
  return { dane, indeks, ustaw, stan };
}
