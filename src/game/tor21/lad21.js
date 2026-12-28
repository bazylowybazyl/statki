// KOLEJ NA LĄDZIE TERRA NOVY. Jak w obwodzie, u oznacza tutaj prawdziwe metry szyny, nie metry rzutu na oś kanału.
// Układ współrzędnych: s po osi kanału od R01, b od kanału na zewnątrz (ląd po stronie ujemnej), z od poziomu doków.
import { lagodnie, lagodnie1 } from './obwod21.js';
import { DOL, LICO, POWROT, S_RONDA, Z_RONDA } from '../ringSzeroki/wymiary.js';
import { spadekToru, tunelToru, wysokoscToru } from './profilToru.js';
import { PROFIL } from './profilGlownego.js';

const POL_PI = Math.PI / 2;
// Tor główny biegnie na zmiennej wysokości (`profilToru.js`). `B` to jego poziom na nizinie: tam, i tylko tam, dochodzą do niego inne odcinki.
const B = LICO - PROFIL.nizina, Z = -75000, V = 90000;
// Zjazd z portu mija kadłub i pasy głęboko pod nimi, dopiero nad lądem opuszcza się na poziom toru głównego.
const B_ZJAZDU = -14800;
const B_RONDA = -10200, PROMIEN = 20000, V_RONDA = 12000;
const PRZEWROT = 13500, V_ODNOGI = 10000;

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

/**
 * Tor główny: zamknięte okrążenie na wysokości z profilu. Długość szyny liczy się raz przy budowie, z próbek co kilometr, a odczyt w obie strony
 * to jeden przedział i wielomian Hermite'a. `u` metry szyny, `s` metry osi kanału.
 */
function okrazenie(o) {
  const O = 2 * Math.PI * o.r, n = Math.round(O / 1000), dx = O / n, U = new Float64Array(n + 1), D = new Float64Array(n + 1);
  const skala = (x) => { const w = 1 + (LICO - wysokoscToru(x)) / o.r, y = spadekToru(x); return Math.sqrt(w * w + y * y); };
  for (let i = 0; i <= n; i++) D[i] = skala(i * dx);
  for (let i = 1; i <= n; i++) U[i] = U[i - 1] + dx / 6 * (D[i - 1] + 4 * skala((i - .5) * dx) + D[i]);
  const dl = U[n];
  function naRing(u) {
    const k = Math.floor(u / dl), v = u - k * dl; let i = Math.min(n - 1, Math.floor(v / dl * n));
    while (i > 0 && U[i] > v) i--; while (i < n - 1 && U[i + 1] <= v) i++;
    const du = U[i + 1] - U[i], t = (v - U[i]) / du;
    return k * O + (i + t * t * (3 - 2 * t)) * dx + du * t * (1 - t) * ((1 - t) / D[i] - t / D[i + 1]);
  }
  function zRingu(s) {
    const k = Math.floor(s / O), x = s - k * O, i = Math.min(n - 1, Math.floor(x / dx)), t = x / dx - i;
    let u = k * dl + U[i] + (U[i + 1] - U[i]) * t * t * (3 - 2 * t) + dx * t * (1 - t) * ((1 - t) * D[i] - t * D[i + 1]);
    // Dwa kroki Newtona: odwrotność jest dokładna, więc styki z innymi odcinkami nie mają szpary.
    for (let j = 0; j < 2; j++) u += (s - naRing(u)) * D[i];
    return u;
  }
  function poza(u, bok, nad, wy) {
    const s = naRing(u), b = LICO - wysokoscToru(s);
    return ustaw(o, s, b, Z, Math.atan2(-spadekToru(s), 1 + b / o.r), 0, POL_PI, bok, nad, wy);
  }
  return { dl, naRing, zRingu, poza, wTunelu: (u) => tunelToru(naRing(u)) !== null };
}
/** Co mija gracz na torze głównym, do napisu przejazdu. */
function nazwaGlownego(tor) {
  const mosty = PROFIL.mosty;
  return (u) => {
    const s = tor.naRing(u), t = tunelToru(s); if (t) return t[2] === 'miasto' ? 'TUNEL POD MIASTEM' : 'TUNEL POD GÓRAMI';
    let x = s % PROFIL.obwod; if (x < 0) x += PROFIL.obwod;
    for (let i = 0; i < mosty.length; i++) if (x > mosty[i][0] && x < mosty[i][1]) return 'MOST NAD MORZEM';
    return 'TOR GŁÓWNY';
  };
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
    if (zwrotnica && wyjscie === zwrotnica.id && bylo <= zwrotnica.u && u >= zwrotnica.u) return zwrotnica.na + (u - zwrotnica.u);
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
    limit, krok, dalej, zwrotnica, doKonca: () => Infinity, wKanale: () => false, wTunelu: tor.wTunelu ?? (() => false),
    nazwa: typeof nazwa === 'function' ? nazwa : () => nazwa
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

/**
 * Po pełnym kółku można zostać na szynie jeszcze ćwierć obrotu i jechać prosto w przełęcz.
 * Oba przewroty leżą w płaszczyznach promienia i Z. Na pionowym odcinku zmieniamy płaszczyznę
 * pochylenia: jednoczesny obrót kursu i przechyłu przy pionowym dziobie zostawia ramę bez ruchu.
 */
function przezPlecy(o, k) {
  const R = PROMIEN, P = PRZEWROT, wspolne = k.dl / 4, sA = k.naRing(wspolne);
  const b = B_RONDA + 2 * P, rb = 1 + b / o.r, przod = 1 + B_RONDA / o.r;
  const skraj = DOL - 2400, pion = Z_RONDA - skraj, luk = R * POL_PI;
  const przewrot = wspolne + pion, zaKrawedzia = przewrot + Math.PI * P;
  const zakret = zaKrawedzia + pion, plecy = zakret + luk;
  const koniecProstej = plecy + (POWROT - sA) * rb - 2 * R, doKrawedzi = koniecProstej + luk;
  const powrot = doKrawedzi + pion, naLadzie = powrot + Math.PI * P;
  const naGlowny = naLadzie + pion - 15000, most = naGlowny + luk;
  const laczenie = lacznik(o, POWROT + R / przod, 128000, B_RONDA, Z - 15000,
    [[B - B_RONDA, 0, 48000]], [[15000, 48000, 80000]], () => POL_PI);
  const dl = most + laczenie.dl;

  function naRing(u) {
    if (u < wspolne) return k.naRing(u);
    if (u < zakret) return sA;
    if (u < plecy) return sA + R * (1 - Math.cos((u - zakret) / R)) / rb;
    if (u < koniecProstej) return sA + (R + u - plecy) / rb;
    if (u < doKrawedzi) return POWROT - R * (1 - Math.sin((u - koniecProstej) / R)) / rb;
    if (u < naGlowny) return POWROT;
    if (u < most) return POWROT + R * (1 - Math.cos((u - naGlowny) / R)) / przod;
    return laczenie.naRing(u - most);
  }
  function poza(u, bok, nad, wy) {
    if (u < wspolne) return k.poza(u, bok, nad, wy);
    if (u < przewrot) {
      const a = POL_PI * lagodnie((u - wspolne) / pion);
      return ustaw(o, sA, B_RONDA, Z_RONDA - (u - wspolne), a, -POL_PI, POL_PI + a, bok, nad, wy);
    }
    if (u < zaKrawedzia) {
      const a = (u - przewrot) / P;
      return ustaw(o, sA, B_RONDA + P * (1 - Math.cos(a)), skraj - P * Math.sin(a), POL_PI, a - POL_PI, Math.PI, bok, nad, wy);
    }
    if (u < zakret) {
      const a = POL_PI * lagodnie((u - zaKrawedzia) / pion);
      return ustaw(o, sA, b, skraj + u - zaKrawedzia, POL_PI - a, POL_PI, Math.PI + a, bok, nad, wy);
    }
    if (u < plecy) {
      const a = (u - zakret) / R;
      return ustaw(o, naRing(u), b, Z_RONDA + R * Math.sin(a), 0, POL_PI - a, 3 * POL_PI, bok, nad, wy);
    }
    if (u < koniecProstej) return ustaw(o, naRing(u), b, Z, 0, 0, 3 * POL_PI, bok, nad, wy);
    if (u < doKrawedzi) {
      const a = (u - koniecProstej) / R;
      return ustaw(o, naRing(u), b, Z_RONDA + R * Math.cos(a), 0, -a, 3 * POL_PI, bok, nad, wy);
    }
    if (u < powrot) {
      const a = POL_PI * lagodnie((u - doKrawedzi) / pion);
      return ustaw(o, POWROT, b, Z_RONDA - (u - doKrawedzi), -a, -POL_PI, 3 * POL_PI - a, bok, nad, wy);
    }
    if (u < naLadzie) {
      const a = (u - powrot) / P;
      return ustaw(o, POWROT, b - P * (1 - Math.cos(a)), skraj - P * Math.sin(a), -POL_PI, a - POL_PI, Math.PI, bok, nad, wy);
    }
    if (u < naGlowny) {
      const a = POL_PI * lagodnie((u - naLadzie) / (naGlowny - naLadzie));
      return ustaw(o, POWROT, B_RONDA, skraj + u - naLadzie, a - POL_PI, POL_PI, Math.PI - a, bok, nad, wy);
    }
    if (u < most) {
      const a = (u - naGlowny) / R;
      return ustaw(o, naRing(u), B_RONDA, Z_RONDA - 15000 + R * Math.sin(a), 0, POL_PI - a, POL_PI, bok, nad, wy);
    }
    return laczenie.poza(u - most, bok, nad, wy);
  }
  // Przęsło obrazu nie przekracza styku prostej z łukiem.
  const wezly = [wspolne, przewrot, zaKrawedzia, zakret, plecy, koniecProstej, doKrawedzi, powrot, naLadzie, naGlowny, most, dl];
  function nazwa(u) {
    if (u < przewrot) return 'PRZEŁĘCZ';
    if (u < zaKrawedzia) return 'PRZEWRÓT NA PLECY';
    if (u < powrot) return 'PLECY RINGU';
    if (u < naLadzie) return 'POWRÓT PRZEZ KRAWĘDŹ';
    return 'POWRÓT NA LĄD';
  }
  return { dl, naRing, poza, wspolne, przewrot, promien: P, plecy, powrot, wezly, nazwa };
}

export function utworzTorLadu(o, pasmo, zSzyny, nr) {
  const s0 = nr.glowny * pasmo, tor = okrazenie(o);
  const doRonda = 174000, zRonda = 112000;
  const z = { id: 'rondo', u: tor.zRingu(S_RONDA - doRonda), na: nr.wjazdRonda * pasmo, v: V_RONDA };
  const rozjazdRonda = s0 + z.u, powrotZRonda = s0 + tor.zRingu(S_RONDA + zRonda);
  const glowny = odcinek(nr.glowny, 'lad-glowny', pasmo, tor, nazwaGlownego(tor), V, 12000, s0, z);

  // Pomiędzy kotwicami Struny, za łącznicą 217. Nad pasami i drogą powrotną idziemy jeszcze poziomo.
  // Dopiero po ich minięciu przechylamy platformę i schodzimy po stronie Ziemi, daleko przed łukiem obwodu.
  const zwrotnica = 273 * o.krok, dlS = 245000, wjazd = s0 + glowny.zRingu(zwrotnica + dlS);
  const L = lacznik(o, zwrotnica, dlS, 0, zSzyny, [[B_ZJAZDU, 32000, 69000], [B - B_ZJAZDU, 122000, 112000]],
    [[2500 - zSzyny, 0, 35000], [Z - 2500, 91000, dlS - 91000]], (x) => POL_PI * lagodnie((x - 40000) / 94000));
  const zjazd = odcinek(nr.zjazd, 'zjazd-na-lad', pasmo, L, 'ZJAZD NA LĄD', 16000, 5000, wjazd);
  // Najpierw w bok, dopiero potem 4,6 km w dół pod główny. Przy powrocie odwrotnie.
  const wejscie = lacznik(o, S_RONDA - doRonda, doRonda, B, Z, [[B_RONDA - B, 55000, 56000]],
    [[10000, 0, 62000], [-10000, doRonda - 62000, 62000]], () => POL_PI);
  const wyjscie = lacznik(o, S_RONDA, zRonda, B_RONDA, Z, [[B - B_RONDA, 38000, 36000]],
    [[10000, 0, 45000], [-10000, zRonda - 45000, 45000]], () => POL_PI);
  const wjazdRonda = odcinek(nr.wjazdRonda, 'wjazd-ronda', pasmo, wejscie, 'WJAZD NA RONDO', V_RONDA, 4000, nr.rondo * pasmo);
  const k = kolo(o), p = przezPlecy(o, k);
  const rozjazdOdnogi = nr.rondo * pasmo + k.dl, powrotZOdnogi = s0 + glowny.zRingu(p.naRing(p.dl));
  const skrzyzowanie = { id: 'odnoga', u: k.dl, na: nr.odnoga * pasmo, v: V_ODNOGI };
  const rondo = odcinek(nr.rondo, 'rondo', pasmo, k, 'RONDO', V_RONDA, 4000, nr.wyjazdRonda * pasmo, skrzyzowanie);
  const odnoga = odcinek(nr.odnoga, 'odnoga', pasmo, p, p.nazwa, V_ODNOGI, 4000, powrotZOdnogi);
  const wyjazdRonda = odcinek(nr.wyjazdRonda, 'wyjazd-ronda', pasmo, wyjscie, 'WYJAZD Z RONDA', V_RONDA, 4000, powrotZRonda);
  return Object.freeze({ glowny, zjazd, zwrotnica, wjazd, start: zjazd.s0 + 35000,
    wjazdRonda, rondo, wyjazdRonda, rozjazdRonda, powrotZRonda, odnoga, rozjazdOdnogi, powrotZOdnogi,
    odcinki: [zjazd, glowny, wjazdRonda, rondo, wyjazdRonda, odnoga] });
}
