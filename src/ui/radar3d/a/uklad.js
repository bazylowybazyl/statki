// ============================================================
// RADAR 3D · WARIANT A — MIEJSCE W KOPULE (moduł czysty): jak wysoko i nisko może stać symbol przy danym x i gdzie stanie
// napis. Kopuła to koło ucięte cięciwą, a u góry środka leżą napisy kokpitu (wrogowie · zasięg · orientacja).
// ============================================================

/** Połowa szerokości napisów kokpitu nad dyskiem [jednostki projektu]. */
const POL_NAPISOW = 62;
const NAJWIECEJ = 24;

/** Najwyższy (out.gora) i najniższy (out.dol) środek symbolu o półrozmiarze `prom` przy danym x [px]. */
export function granice(K, x, prom, out) {
  const dx = Math.abs(x - K.kolo.x), r = K.kolo.r - prom - 1.5 * K.u;
  let g = r > dx ? K.kolo.y - Math.sqrt(r * r - dx * dx) : K.kolo.y;
  if (dx < POL_NAPISOW * K.u + prom && g < K.gora + prom) g = K.gora + prom;
  out.gora = g;
  out.dol = K.dol - 1 - prom;
  return out;
}

/** Szerokość napisu [px] z liczby znaków (Consolas ma stałą szerokość znaku) — bez `measureText`. */
export const szerNapisu = (K, tekst) => tekst.length * K.czcionka * 0.55 + 2;

/** Połowa szerokości kopuły na wysokości y (górna krawędź napisu) z marginesem [px]. */
function polowa(K, y) {
  const d = K.kolo.y - y;
  return (d > 0 ? Math.sqrt(Math.max(0, K.kolo.r * K.kolo.r - d * d)) : K.kolo.r) - 2 * K.u;
}

/** Osiem miejsc wokół symbolu: strona w poziomie i w pionie (−1, 0, 1). Najpierw boki, potem góra i dół, na końcu rogi. */
const MIEJSCA = Object.freeze([[1, 0], [-1, 0], [0, -1], [0, 1], [1, -1], [-1, -1], [1, 1], [-1, 1]]);

/**
 * Układ napisów jednej klatki: `zacznij(K)`, `zajmij(…)` — prostokąty, na których napis nie stanie, potem `znajdz(…)` na
 * każdy napis w kolejności ważności. Napis dostaje miejsce o najniższym koszcie (`koszt(x0, y0, x1, y1)` — ile zasłania);
 * gdy żadnego nie ma, nie rysuje się wcale. Wynik: `x`, `y` — lewy górny róg, `strona` — po której stronie symbolu.
 */
export function utworzUklad() {
  const z = new Float64Array(NAJWIECEJ * 4);
  let n = 0, K = null;
  const uk = {
    x: 0, y: 0, strona: 0,
    zacznij(kadr) {
      K = kadr;
      n = 0;
      uk.zajmij(K.kolo.x - POL_NAPISOW * K.u, 0, K.kolo.x + POL_NAPISOW * K.u, K.gora);
    },
    zajmij(x0, y0, x1, y1) {
      if (n >= NAJWIECEJ) return;
      const k = n * 4;
      z[k] = x0; z[k + 1] = y0; z[k + 2] = x1; z[k + 3] = y1;
      n++;
    },
    /** Czy prostokąt jest cały w kopule i nie nachodzi na zajęte? */
    wolny(x0, y0, x1, y1) {
      if (x0 < 2 || x1 > K.W - 2 || y1 > K.dol - 1) return false;
      const pol = polowa(K, y0);
      if (x0 < K.kolo.x - pol || x1 > K.kolo.x + pol) return false;
      for (let k = 0; k < n * 4; k += 4) if (x0 < z[k + 2] && x1 > z[k] && y0 < z[k + 3] && y1 > z[k + 1]) return false;
      return true;
    },
    /** Miejsce napisu szer × wys przy symbolu (x, y) o półrozmiarze prom; `pion` — wolna strona w pionie: −1 góra, 1 dół. */
    znajdz(x, y, prom, szer, wys, koszt = null, pion = 0) {
      const o = prom + 2 * K.u;
      let naj = Infinity, nx = 0, ny = 0, ns = 0;
      for (let i = 0; i < 8; i++) {
        const sx = MIEJSCA[i][0], sy = MIEJSCA[i][1];
        let x0 = sx > 0 ? x + o : sx < 0 ? x - o - szer : x - szer / 2;
        // obok symbolu przy dolnym skraju kopuły napis zsuwa się w górę, zamiast wypaść z kopuły
        const y0 = sy < 0 ? y - o - wys : sy > 0 ? y + o : Math.min(y - wys / 2, K.dol - 1.5 - wys);
        if (sy !== 0) {
          // przy ścianie kopuły napis nad albo pod symbolem przesuwa się do środka
          const pol = polowa(K, y0);
          x0 = Math.max(K.kolo.x - pol, Math.min(K.kolo.x + pol - szer, x0));
        }
        if (!uk.wolny(x0, y0, x0 + szer, y0 + wys)) continue;
        // kolejność miejsc rozstrzyga przy równym koszcie; `pion` wybiera górę albo dół zamiast boku
        const w = (koszt ? koszt(x0, y0, x0 + szer, y0 + wys) : 0) + 0.12 * i - (pion !== 0 && sx === 0 && sy === pion ? 0.5 : 0);
        if (w < naj) { naj = w; nx = x0; ny = y0; ns = sx; }
      }
      if (naj === Infinity) return false;
      uk.x = nx; uk.y = ny; uk.strona = ns;
      uk.zajmij(nx, ny, nx + szer, ny + wys);
      return true;
    }
  };
  return uk;
}
