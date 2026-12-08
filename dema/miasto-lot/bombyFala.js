// Lot Bellatorem nad miastem — BOMBY: fizyka fali uderzeniowej i przewrotów bez solvera (czysty moduł: bez three i DOM).
//
// Zlecenie użytkownika (2026-12-06): „ogromny wybuch niszczący od środka z falą uderzeniową — coś jak wybuch atomowy”,
// „kompletnie nowa bomba nuklearna, a inna plazmowa”. Dwie bomby o innym przebiegu:
//  - ATOMOWA: wybuch w powietrzu nad celem; kula ognia wyparowuje to, co pod nią, fala idzie po mieście (front zwalnia
//    jak fala z wybuchu punktowego) i przewraca budynki NA ZEWNĄTRZ od epicentrum, w całości.
//  - PLAZMOWA: wybuch przy styku; kula plazmy WYCINA wszystko w swoim promieniu (czyste cięcie kulą — budynek na brzegu
//    zostaje z wyciętym kawałkiem), fala krótsza i szybsza.
// Tu: stałe obu bomb, front fali r(t), siła fali w budynku, wybór budynków do solvera (pula węzłów — reszta przewraca
// się tańszą drogą), dynamika PRZEWROTU SZTYWNEGO (dalszy pierścień: wieża jako pręt na zawiasie przy krawędzi rzutu,
// θ'' = 3g / (2L) · sin θ, lądowanie i zgniecenie) i tor bomby (zrzut spod kadłuba, łuk do celu). Jednostki: 1 j. = 1 m,
// czasy [s], kąty [rad]; g = 400 jak w grze i solverze.

export const G_MIASTA = 400;

/**
 * Stałe bomb. Front: r(t) = R · (t / T)^wyk dla t ≤ T, dalej z prędkością z chwili T do `R · 1,25`. Siła fali w budynku
 * w odległości d (środek rzutu od punktu na gruncie pod wybuchem): ((rPrzewrot − d) / (rPrzewrot − rPara))^wyk w [0, 1].
 * `om0` — ω startowe przewrotu bez solvera [rad/s] przy sile 0 … 1, `zapasSolver` — część puli węzłów, którą bomba może
 * zająć budynkami w solverze (reszta przewraca się bez niego).
 */
export const BOMBY = Object.freeze({
  atom: Object.freeze({
    id: 'atom',
    nazwa: 'Bomba atomowa',
    wysokosc: 170,                        // wybuch w powietrzu: tyle nad gruntem pod celem (wyżej, gdy cel wyżej)
    rPara: 240,                           // wyparowanie pod kulą ognia (środek rzutu bliżej)
    kula: 0,                              // kula wycinająca (plazma) — brak
    rPrzewrot: 1450,                      // zasięg przewrotów
    front: Object.freeze({ R: 1600, T: 2.4, wyk: 0.55 }),
    sila: Object.freeze({ wyk: 0.8 }),
    om0: Object.freeze([0.22, 1.0]),
    zapasSolver: 0.7,
    lot: Object.freeze({ zrzut: 46, opad: 60, czasMin: 1.7, czasMax: 3.4, predkosc: 720, nachylenie: 0.85 }),
  }),
  plazma: Object.freeze({
    id: 'plazma',
    nazwa: 'Bomba plazmowa',
    wysokosc: 0,                          // przy styku (dach albo grunt)
    rPara: 150,
    kula: 250,                            // kula plazmy wycina wszystko w tym promieniu (czyste cięcie)
    rPrzewrot: 950,
    front: Object.freeze({ R: 1050, T: 1.05, wyk: 0.7 }),
    sila: Object.freeze({ wyk: 0.9 }),
    om0: Object.freeze([0.3, 1.2]),
    zapasSolver: 0.7,
    lot: Object.freeze({ zrzut: 46, opad: 60, czasMin: 1.5, czasMax: 3.0, predkosc: 820, nachylenie: 1.0 }),
  }),
});

/** Promień frontu fali [m] w chwili t [s] po wybuchu. */
export function promienFrontu(t, F) {
  if (!(t > 0)) return 0;
  if (t <= F.T) return F.R * Math.pow(t / F.T, F.wyk);
  const v = (F.wyk * F.R) / F.T;          // prędkość frontu w chwili T
  return Math.min(F.R * 1.25, F.R + v * (t - F.T));
}

/** Chwila [s], w której front dochodzi do promienia r (odwrotność `promienFrontu`; poza zasięgiem — Infinity). */
export function czasFrontu(r, F) {
  if (!(r > 0)) return 0;
  if (r <= F.R) return F.T * Math.pow(r / F.R, 1 / F.wyk);
  if (r > F.R * 1.25) return Infinity;
  const v = (F.wyk * F.R) / F.T;
  return F.T + (r - F.R) / v;
}

/**
 * Czy kula (promień R, środek zc nad gruntem) zakrywa CAŁY pion budynku od gruntu do dachu h w odległości e od osi
 * kuli (e — dalszy brzeg rzutu budynku). Kula jest wypukła: wystarczą oba końce pionu.
 */
export function kulaZakrywa(e, h, R, zc) {
  const e2 = e * e, R2 = R * R;
  return e2 + zc * zc <= R2 && e2 + (h - zc) * (h - zc) <= R2;
}

/** Siła fali w budynku w odległości d (0…1): 1 przy brzegu wyparowania, 0 na granicy przewrotów. */
export function silaFali(d, B) {
  const u = (B.rPrzewrot - d) / Math.max(1, B.rPrzewrot - B.rPara);
  if (!(u > 0)) return 0;
  return Math.pow(Math.min(1, u), B.sila.wyk);
}

/**
 * Wybór budynków do solvera: kandydaci `{ id, d, n, wKadrze }` (n — węzłów szablonu, 0 — bez szablonu), tylko
 * w kadrze, od najbliższych epicentrum, póki suma węzłów mieści się w `budzet`. Zwraca Set id (czysta funkcja).
 */
export function wybierzDoSolvera(kandydaci, budzet, out = new Set()) {
  out.clear();
  const lista = kandydaci.filter((k) => k.wKadrze && k.n > 0).sort((a, b) => a.d - b.d || a.id - b.id);
  let suma = 0;
  for (const k of lista) {
    if (suma + k.n > budzet) continue;
    suma += k.n;
    out.add(k.id);
  }
  return out;
}

// ─────────────────────────────────────────────────────────────────────────────────────────── przewrót bez solvera

/** Najwięcej wież na budynek w przewrocie bez solvera (rekord instancji: kąty czterech wież). */
export const WIEZ_DALEKICH = 4;
/** Przewrót bez solvera: zgniecenie po lądowaniu [s], odbicie przy lądowaniu (ułamek ω), osiadanie bryły szerokiej [s]. */
export const PRZEWROT_DALEKI = Object.freeze({ zgniot: 0.85, odbicie: 0.14, osiadanie: [1.6, 1.0], przechylOsiadania: 0.12, smukla: 1.35, opoznienie: 0.06 });

/**
 * Zawias przewrotu: punkt na krawędzi prostokąta (x0, y0)–(x1, y1) w kierunku (lx, ly) od jego środka (jak `przewroc`
 * w `zniszczenia.js`: krawędź rzutu po stronie upadku). out = [x, y].
 */
export function zawiasProstokata(x0, y0, x1, y1, lx, ly, out) {
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  const hx = Math.max(1e-6, (x1 - x0) / 2), hy = Math.max(1e-6, (y1 - y0) / 2);
  const sk = 1 / Math.max(Math.abs(lx) / hx, Math.abs(ly) / hy, 1e-9);
  out[0] = cx + lx * sk; out[1] = cy + ly * sk;
  return out;
}

/**
 * Nowy przewrót budynku bez solvera. `wieze` — części do przewrotu: { L (wysokość nad cięciem), zc (wysokość cięcia),
 * szer (szerokość wzdłuż kierunku upadku) }; puste — budynek szeroki (osiada). `sila` 0…1, `B` — stałe bomby.
 * Wynik: stan (obiekt na budynek — alokacja raz, przy wybuchu).
 */
export function nowyPrzewrot(wieze, sila, B, ziarno = 0.5) {
  const P = PRZEWROT_DALEKI;
  const om = B.om0[0] + (B.om0[1] - B.om0[0]) * sila;
  const w = wieze.slice(0, WIEZ_DALEKICH).map((c, k) => {
    const L = Math.max(10, c.L);
    // lądowanie: wierzch wieży (L nad cięciem zc) sięga gruntu przy cos θ = −zc / L (wieża na podeście kładzie się
    // niżej niż poziom cięcia); najwyżej ~115°
    const thLad = Math.acos(Math.max(-0.42, Math.min(0, -c.zc / L)));
    return { L, zc: c.zc, th: 0, om: om * (0.85 + 0.3 * frac(ziarno * 7.13 + k * 0.37)), thLad, faza: 0, opoz: P.opoznienie * k };
  });
  return {
    wieze: w,
    // bryła szeroka (bez wież): osiada z przechyłem na zewnątrz; z wieżami — zgniecenie po lądowaniu ostatniej
    u: 0, uV: 0, osiada: w.length === 0, czas: 0,
    th: 0, thCel: w.length === 0 ? P.przechylOsiadania * (0.5 + 0.5 * sila) : 0,
    tOsiadania: P.osiadanie[0] - (P.osiadanie[0] - P.osiadanie[1]) * sila,
    ladowania: 0,
  };
}

const frac = (x) => x - Math.floor(x);

/**
 * Krok przewrotu bez solvera (bez alokacji). Zwraca liczbę wież, które w tym kroku uderzyły w grunt (pył, wstrząs).
 * Po lądowaniu ostatniej wieży (albo od razu — bryła szeroka) rośnie zgniecenie u → 1.
 */
export function krokPrzewrotu(s, dt, g = G_MIASTA) {
  const P = PRZEWROT_DALEKI;
  s.czas += dt;
  let uderzenia = 0, leza = 0;
  for (let k = 0; k < s.wieze.length; k++) {
    const w = s.wieze[k];
    if (s.czas < w.opoz) continue;
    if (w.faza === 0) {
      // pręt na zawiasie: θ'' = 3g / (2L) · sin θ (+ mały moment startowy, żeby θ = 0 nie stało w miejscu)
      const a = (1.5 * g / w.L) * Math.sin(Math.max(w.th, 0.02));
      w.om += a * dt;
      w.th += w.om * dt;
      if (w.th >= w.thLad) {
        w.th = w.thLad;
        w.om = -w.om * P.odbicie;
        w.faza = 1;
        uderzenia++;
        s.ladowania++;
      }
    } else if (w.faza === 1) {
      // odbicie i powrót na grunt
      w.om += (1.5 * g / w.L) * Math.sin(w.th) * dt;
      w.th += w.om * dt;
      if (w.th >= w.thLad) { w.th = w.thLad; w.om = 0; w.faza = 2; }
    }
    if (w.faza === 2) leza++;
  }
  if (s.osiada) {
    // bryła szeroka: przechył na zewnątrz i osiadanie w `tOsiadania`
    s.th += (s.thCel - s.th) * Math.min(1, dt * 3);
    s.u = Math.min(1, s.u + dt / s.tOsiadania);
  } else if (leza === s.wieze.length && s.wieze.length) {
    s.u = Math.min(1, s.u + dt / P.zgniot);
  }
  return uderzenia;
}

/** Przewrót skończony (wszystko leży i zgniecione). */
export const przewrotSkonczony = (s) => s.u >= 1 && (s.osiada || s.wieze.every((w) => w.faza === 2));

// ─────────────────────────────────────────────────────────────────────────────────────────── tor bomby

/**
 * Tor bomby: zrzut z luku pod kadłubem (`zrzut` m pod środkiem okrętu, prędkość okrętu + `opad` w dół), potem łuk
 * Hermite'a do punktu wybuchu (wektor końcowy: z góry, pod kątem `nachylenie` (tg) do poziomu w kierunku lotu),
 * czas lotu z odległości / `predkosc` w [czasMin, czasMax]. Czysta funkcja: tor = { p0, v0, p1, v1, T }.
 */
export function torBomby(start, vOkretu, cel, B) {
  const L = B.lot;
  const p0 = [start[0], start[1], start[2] - L.zrzut];
  const v0 = [vOkretu[0], vOkretu[1], vOkretu[2] - L.opad];
  const dx = cel[0] - p0[0], dy = cel[1] - p0[1], dz = cel[2] - p0[2];
  const dl = Math.sqrt(dx * dx + dy * dy + dz * dz);
  const T = Math.min(L.czasMax, Math.max(L.czasMin, dl / L.predkosc));
  const dh = Math.sqrt(dx * dx + dy * dy);
  const ex = dh > 1e-3 ? dx / dh : 0, ey = dh > 1e-3 ? dy / dh : 0;
  // prędkość końcowa: średnia prędkość toru × 1,3, z góry pod kątem nachylenia
  const vk = (dl / T) * 1.3;
  const n = Math.sqrt(1 + L.nachylenie * L.nachylenie);
  const v1 = [(ex / n) * vk, (ey / n) * vk, -(L.nachylenie / n) * vk];
  return { p0, v0, p1: cel.slice(0, 3), v1, T };
}

/** Pozycja i prędkość na torze w chwili t (0…T) — krzywa Hermite'a. out = [x, y, z, vx, vy, vz]. */
export function punktToru(tor, t, out) {
  const T = tor.T, s = Math.min(1, Math.max(0, t / T));
  const s2 = s * s, s3 = s2 * s;
  const h00 = 2 * s3 - 3 * s2 + 1, h10 = s3 - 2 * s2 + s, h01 = -2 * s3 + 3 * s2, h11 = s3 - s2;
  const d00 = 6 * s2 - 6 * s, d10 = 3 * s2 - 4 * s + 1, d01 = -6 * s2 + 6 * s, d11 = 3 * s2 - 2 * s;
  for (let i = 0; i < 3; i++) {
    out[i] = h00 * tor.p0[i] + h10 * T * tor.v0[i] + h01 * tor.p1[i] + h11 * T * tor.v1[i];
    out[3 + i] = (d00 * tor.p0[i] + d10 * T * tor.v0[i] + d01 * tor.p1[i] + d11 * T * tor.v1[i]) / T;
  }
  return out;
}
