// Generator statków 3D — losowość z ziarna (czysty moduł: bez three, bez DOM, działa w Node).
//
// Generator NIE używa Math.random: three r183 bierze z niego uuid węzłów TSL, tekstur i świateł, więc zasiany albo
// podmieniony Math.random skleja węzły w shaderze bez błędu (reguła webgpu-tsl, pułapka 38). Każda decyzja „losowa”
// okrętu idzie stąd: ten sam spec (ziarno) = te same bajty geometrii.
//
// Dwa narzędzia:
//  - strumień (`stworzLos`) — kolejne liczby; kolejność wywołań ma znaczenie, więc każdy element okrętu bierze
//    WŁASNĄ gałąź (`los.galaz('plyty')`), żeby dołożenie detalu w jednym miejscu nie przestawiało reszty;
//  - hash (`hash01`) — wartość z samych współrzędnych / identyfikatorów, bez stanu (ton płyty z jej id itp.).

const U32 = 4294967296;

/** Mieszanie 32 bitów (finalizer murmur3) — dobra lawina, wynik bez znaku. */
export function hash32(n) {
  let h = n | 0;
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

/** Hash napisu (FNV-1a po jednostkach UTF-16 + mieszanie). */
export function hashNapis(napis) {
  const s = String(napis);
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return hash32(h);
}

/** Złożenie dwóch hashy w jeden (kolejność ma znaczenie). */
export function hashLacz(a, b) {
  return hash32((a >>> 0) ^ (Math.imul((b >>> 0) + 0x9e3779b9, 0x85ebca6b) + ((a << 6) | 0) + (a >>> 2)));
}

const _f64 = new Float64Array(1);
const _u32 = new Uint32Array(_f64.buffer);

/** Hash jednej liczby: całkowita w zakresie 32 bitów — wprost, każda inna — po bitach double. */
function hashLiczby(x) {
  if (Number.isInteger(x) && x >= -2147483648 && x <= 4294967295) return hash32(x);
  _f64[0] = x === 0 ? 0 : x;                 // −0 i 0 dają to samo
  return hashLacz(hash32(_u32[0]), _u32[1]);
}

/** Hash dowolnej listy liczb i napisów → liczba całkowita bez znaku (32 bity). */
export function hashWielu(...wartosci) {
  let h = 0x2545f491;
  for (let i = 0; i < wartosci.length; i++) {
    const w = wartosci[i];
    h = hashLacz(h, typeof w === 'number' ? hashLiczby(w) : hashNapis(w));
  }
  return h >>> 0;
}

/** Hash listy liczb i napisów → [0, 1). */
export function hash01(...wartosci) {
  return hashWielu(...wartosci) / U32;
}

/** Ziarno z liczby albo napisu → liczba całkowita bez znaku. */
export function ziarnoZ(wartosc) {
  if (typeof wartosc === 'number' && Number.isFinite(wartosc)) {
    return Number.isInteger(wartosc) ? (wartosc >>> 0) : hashLiczby(wartosc);
  }
  return hashNapis(wartosc == null ? '' : wartosc);
}

/** mulberry32: funkcja zwracająca kolejne liczby z [0, 1). */
export function mulberry32(ziarno) {
  let a = ziarno >>> 0;
  return function los() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / U32;
  };
}

/**
 * Strumień losowy z ziarna.
 * @param {number | string} ziarno
 * @returns {{
 *   ziarno: number,
 *   los: () => number,                         // [0, 1)
 *   zakres: (a: number, b: number) => number,  // [a, b)
 *   calk: (a: number, b: number) => number,    // całkowita z [a, b] (oba końce)
 *   szansa: (p: number) => boolean,
 *   znak: () => (1 | -1),
 *   wybor: <T>(lista: T[]) => T,
 *   wyborWazony: <T>(lista: T[], wagi: number[]) => T,
 *   tasuj: <T>(lista: T[]) => T[],             // nowa tablica
 *   galaz: (etykieta: number | string) => ReturnType<typeof stworzLos>,   // niezależny strumień
 * }}
 */
export function stworzLos(ziarno) {
  const z = ziarnoZ(ziarno);
  const nast = mulberry32(z);
  const los = {
    ziarno: z,
    los: nast,
    zakres(a, b) { return a + (b - a) * nast(); },
    calk(a, b) { return a + Math.floor(nast() * (b - a + 1)); },
    szansa(p) { return nast() < p; },
    znak() { return nast() < 0.5 ? -1 : 1; },
    wybor(lista) { return lista[Math.floor(nast() * lista.length)]; },
    wyborWazony(lista, wagi) {
      let suma = 0;
      for (let i = 0; i < wagi.length; i++) suma += wagi[i];
      let r = nast() * suma;
      for (let i = 0; i < lista.length; i++) {
        r -= wagi[i];
        if (r < 0) return lista[i];
      }
      return lista[lista.length - 1];
    },
    tasuj(lista) {
      const t = lista.slice();
      for (let i = t.length - 1; i > 0; i--) {
        const j = Math.floor(nast() * (i + 1));
        const x = t[i]; t[i] = t[j]; t[j] = x;
      }
      return t;
    },
    /** Gałąź nie zużywa liczb strumienia rodzica — zależy tylko od jego ziarna i etykiety. */
    galaz(etykieta) { return stworzLos(hashWielu(z, etykieta)); },
  };
  return los;
}
