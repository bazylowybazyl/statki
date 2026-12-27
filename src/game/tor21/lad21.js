// KOLEJ NA LĄDZIE TERRA NOVY. Jak w obwodzie, u oznacza tutaj prawdziwe metry szyny, nie metry rzutu na oś kanału.
// Układ współrzędnych: s po osi kanału od R01, b od kanału na zewnątrz (ląd po stronie ujemnej), z od poziomu doków.
import { lagodnie, lagodnie1 } from './obwod21.js';
import { S_RONDA, Z_RONDA } from '../ringSzeroki/wymiary.js';

const POL_PI = Math.PI / 2;
const B = -14800, Z = -75000, V = 90000;
const B_RONDA = -10200, PROMIEN = 20000, V_RONDA = 12000;

/** Ramka platformy taka jak na obwodzie: przód wzdłuż szyny, lewa burta i góra obracają się razem z nią. */
function ustaw(o, s, b, z, skret, kat, przechyl, bok, nad, wy) {
  const a = o.kat - s / o.r, r = o.r + b, kurs = a - POL_PI + skret;
  const c = Math.cos(kurs), t = Math.sin(kurs), sp = Math.sin(kat), cr = Math.cos(przechyl), sr = Math.sin(przechyl);
  const l = bok * cr - nad * sr, g = bok * sr + nad * cr;
  wy.x = r * Math.cos(a) - t * l - c * sp * g;
  wy.y = r * Math.sin(a) + c * l - t * sp * g;
  wy.z = z + Math.cos(kat) * g;
  wy.kurs = kurs; wy.kat = kat; wy.przechyl = przechyl;
  return wy;
}

/**
 * Łącznik o gładkich końcach. Każdy profil składa się z kroków [zmiana, początek, długość], pochodna po s.
 * Całkowanie tylko raz przy budowie. W jeździe s z długości szyny przez jeden odczyt przedziału i wielomian Hermite'a.
 */
function lacznik(o, od, dlS, b0, z0, ruchB, ruchZ, roll) {
  function profil(p, x, pochodna) {
    let suma = 0;
    for (let i = 0; i < p.length; i++) {
      const e = p[i], t = (x - e[1]) / e[2];
      suma += e[0] * (pochodna ? lagodnie1(t) / e[2] : lagodnie(t));
    }
    return suma;
  }
  function skala(x) {
    const w = 1 + (b0 + profil(ruchB, x, false)) / o.r, y = profil(ruchB, x, true), z = profil(ruchZ, x, true);
    return Math.sqrt(w * w + y * y + z * z);
  }
  const n = Math.ceil(dlS / 250), dx = dlS / n, U = new Float64Array(n + 1), D = new Float64Array(n + 1);
  D[0] = skala(0);
  for (let i = 1; i <= n; i++) {
    D[i] = skala(i * dx);
    U[i] = U[i - 1] + dx / 6 * (D[i - 1] + 4 * skala((i - .5) * dx) + D[i]);
  }
  const dl = U[n];
  function droga(u) {
    if (u <= 0) return u / D[0];
    if (u >= dl) return dlS + (u - dl) / D[n];
    let a = 0, b = n;
    while (b - a > 1) { const i = (a + b) >>> 1; if (U[i] <= u) a = i; else b = i; }
    const du = U[b] - U[a], t = (u - U[a]) / du;
    return (a + t * t * (3 - 2 * t)) * dx + du * t * (1 - t) * ((1 - t) / D[a] - t / D[b]);
  }
  function poza(u, bok, nad, wy) {
    const x = droga(u), b = b0 + profil(ruchB, x, false), w = 1 + b / o.r;
    const y1 = profil(ruchB, x, true), z1 = profil(ruchZ, x, true);
    return ustaw(o, od + x, b, z0 + profil(ruchZ, x, false), Math.atan2(y1, w), Math.atan2(z1, Math.sqrt(w * w + y1 * y1)), roll(x), bok, nad, wy);
  }
  return { dl, poza, naRing: (u) => od + droga(u) };
}

/** Pola wymagane przez tabelę trasy. Sieć na lądzie jest ciągła, puszczenie odbywa się na żądanie po zatrzymaniu. */
function odcinek(nr, id, pasmo, tor, nazwa, v, a, nastepny, zwrotnica = null) {
  const s0 = nr * pasmo, p = {}, { poza } = tor;
  const limit = (u, wyjscie) => {
    if (zwrotnica && wyjscie === zwrotnica.id) {
      const d = Math.max(0, zwrotnica.u - u);
      return Math.min(v, Math.sqrt(zwrotnica.v ** 2 + 36000 * d));
    }
    return u >= 0 ? v : Math.sqrt(v * v - 28000 * u);
  };
  const dalej = (bylo, u, wybor, wyjscie) => {
    if (zwrotnica && wyjscie === zwrotnica.id && bylo <= zwrotnica.u && u > zwrotnica.u) return zwrotnica.na + (u - zwrotnica.u);
    return u < tor.dl ? s0 + u : nastepny + (u - tor.dl);
  };
  function krok(st, dt) {
    const u = st.s - s0, v0 = st.v;
    st.v = Math.min(v0 + a * dt, limit(u + v0 * dt, st.wyjscie));
    st.s = dalej(u, u + (v0 + st.v) * .5 * dt, st.wybor, st.wyjscie);
    if (zwrotnica && st.s >= zwrotnica.na && st.wyjscie === zwrotnica.id) st.wyjscie = 'glowny';
    return false;
  }
  return Object.freeze({
    nr, id, s0, ...tor, lad: true, zwrot: 1, etapy: [], koniec: Infinity, konczy: null, pusta: null,
    os(u, wy) { poza(u, 0, 0, p); wy.z = p.z; wy.kat = p.kat; return wy; },
    pozaPustej: (u, nad, wy) => poza(u, 0, nad, wy),
    limit, krok, dalej, doKonca: () => Infinity, wKanale: () => false, wTunelu: () => false, nazwa: () => nazwa
  });
}

/** Koło na rozwinięciu walca, styczne do obu łącznic u góry. Przez pion przechodzimy pochyleniem
 * aż do pełnego obrotu. Kurs i przechył nie muszą w połowie zakrętu zmieniać się o 180°. */
function kolo(o) {
  const k = PROMIEN * o.r / (o.r + B_RONDA), dl = 2 * Math.PI * PROMIEN;
  const naRing = (u) => S_RONDA + k * Math.sin(u / PROMIEN);
  function poza(u, bok, nad, wy) {
    const kat = -u / PROMIEN;
    return ustaw(o, naRing(u), B_RONDA, Z_RONDA + PROMIEN * Math.cos(kat), 0, kat, POL_PI, bok, nad, wy);
  }
  return { dl, naRing, poza };
}

export function utworzTorLadu(o, pasmo, zSzyny, nr) {
  const r = (o.r + B) / o.r, dl = 2 * Math.PI * (o.r + B), s0 = nr.glowny * pasmo;
  const doRonda = 174000, zRonda = 112000;
  const z = { id: 'rondo', u: (S_RONDA - doRonda) * r, na: nr.wjazdRonda * pasmo, v: V_RONDA };
  const rozjazdRonda = s0 + z.u, powrotZRonda = s0 + (S_RONDA + zRonda) * r;
  const glowny = odcinek(nr.glowny, 'lad-glowny', pasmo, {
    dl, naRing: (u) => u / r, zRingu: (s) => s * r,
    poza: (u, bok, nad, wy) => ustaw(o, u / r, B, Z, 0, 0, POL_PI, bok, nad, wy)
  }, 'TOR GŁÓWNY', V, 12000, s0, z);

  // Pomiędzy kotwicami Struny, za łącznicą 217. Nad pasami i drogą powrotną idziemy jeszcze poziomo.
  // Dopiero po ich minięciu przechylamy platformę i schodzimy po stronie Ziemi, daleko przed łukiem obwodu.
  const zwrotnica = 273 * o.krok, dlS = 245000, wjazd = s0 + glowny.zRingu(zwrotnica + dlS);
  const L = lacznik(o, zwrotnica, dlS, 0, zSzyny, [[B, 32000, 69000]],
    [[2500 - zSzyny, 0, 35000], [Z - 2500, 91000, dlS - 91000]], (x) => POL_PI * lagodnie((x - 40000) / 94000));
  const zjazd = odcinek(nr.zjazd, 'zjazd-na-lad', pasmo, L, 'ZJAZD NA LĄD', 16000, 5000, wjazd);
  // Najpierw w bok, dopiero potem 4,6 km w dół pod główny. Przy powrocie odwrotnie.
  const wejscie = lacznik(o, S_RONDA - doRonda, doRonda, B, Z, [[B_RONDA - B, 55000, 56000]],
    [[10000, 0, 62000], [-10000, doRonda - 62000, 62000]], () => POL_PI);
  const wyjscie = lacznik(o, S_RONDA, zRonda, B_RONDA, Z, [[B - B_RONDA, 38000, 36000]],
    [[10000, 0, 45000], [-10000, zRonda - 45000, 45000]], () => POL_PI);
  const wjazdRonda = odcinek(nr.wjazdRonda, 'wjazd-ronda', pasmo, wejscie, 'WJAZD NA RONDO', V_RONDA, 4000, nr.rondo * pasmo);
  const rondo = odcinek(nr.rondo, 'rondo', pasmo, kolo(o), 'RONDO', V_RONDA, 4000, nr.wyjazdRonda * pasmo);
  const wyjazdRonda = odcinek(nr.wyjazdRonda, 'wyjazd-ronda', pasmo, wyjscie, 'WYJAZD Z RONDA', V_RONDA, 4000, powrotZRonda);
  return Object.freeze({ glowny, zjazd, zwrotnica, wjazd, start: zjazd.s0 + 35000,
    wjazdRonda, rondo, wyjazdRonda, rozjazdRonda, powrotZRonda, odcinki: [zjazd, glowny, wjazdRonda, rondo, wyjazdRonda] });
}
