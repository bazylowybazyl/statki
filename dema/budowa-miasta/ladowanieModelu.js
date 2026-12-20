// Budowa miasta — LĄDOWANIE CYTADELI Z MODELU, fazy 4–8 sceny kinowej (scena miasta wysoko nad terenem miejsca):
//  4. WEJŚCIE W ATMOSFERĘ (~41 km → 7,5 km): osłona się żarzy, płaszcz plazmy owija podstawę i ciągnie się płomieniami
//     wzdłuż kadłuba, iskry, rosnące drgania, niebo z czerni w granat (z wysokości kamery);
//  5. KLAPY: otwierają się po kolei, smugi z ich końców, poprawki kursu (przechył), zwolnienie; przebicie przez chmury;
//  6. HAMOWANIE nisko nad ziemią (silniki w dół, strugi biją w grunt, pył), 7. PRZYZIEMIENIE (uderzenie, FALA
//     uderzeniowa — refrakcja w poście, SPALONY krąg pod cytadelą — trwały ślad), klapy się składają, wrota otwierają,
//     dzwony chowają się w koronę, początki dróg; 8. FINAŁ: duże działo wyjeżdża z korony i chowa się do pozy POKÓJ.
// Montaż (decyzja użytkownika po etapie 1: „kamera od góry z ukosa, żeby zobaczyć, jak »wali« w ziemię”): w atmosferze
// ujęcia przy statku, przy ziemi krótkie przebitki z ziemi i z boku, GŁÓWNE ujęcie z góry z ukosa na hamowanie
// i uderzenie, na końcu korona z działem; potem kadr startowy budowy.
//
// Czysta reżyseria (bez three): `klatka(t)` → stan sceny w chwili t [s]. Deterministyczne (bez `Math.random`).

export const LADOWANIE_MODELU = Object.freeze({
  /** Hamowanie (faza 6): prędkość przed zapłonem [m/s], zapłon [s], przyziemienie [s], wykładnik hamowania. */
  V0: 230, tHam: 1.4, tDol: 10.5, p: 0.8,
  /** Wejście (faza 4): czas [s], prędkość na początku i końcu [m/s]. Klapy (faza 5): czas [s], prędkość na końcu = V0. */
  wejscie: Object.freeze({ czas: 9, v0: 6000, v1: 1500 }), klapyLot: Object.freeze({ czas: 7, start: 0.2, rozstep: 0.45, otwarcie: 1.1 }),
  /** Po przyziemieniu [s od przyziemienia]: silniki gasną, klapy (start, czas, rozstęp), wrota, korona, drogi, działo, koniec. */
  gasniecie: 0.7, klapy: [0.8, 2.4, 0.25], wrota: [1.6, 1.8], korona: [2.4, 4.0], drogi: [2.2, 1.4],
  dzialo: Object.freeze({ start: 6.6, wyjazd: 3.0, postoj: 2.5, zjazd: 2.5 }), koniec: 15.0,
  /** Stopy: wysuw poniżej wysokości [m] w czasie [s]. Pył: od wysokości [m], fala po przyziemieniu [s]. */
  stopy: [380, 1.6], pylOd: 720, pylFala: 3.6,
  /** Fala uderzeniowa (refrakcja): zasięg [m], czas [s], szerokość frontu [m], siła [px przy 2560]. Spalony krąg [m]. */
  fala: Object.freeze({ R: 1500, T: 2.4, szer: 70, sila: 26 }), spalony: 420,
  drogiR: [130, 240]
});

const klamra = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
const gladko = (x) => { const t = klamra(x); return t * t * (3 - 2 * t); };
const lerp = (a, b, s) => a + (b - a) * s;

/** Faza 6 (od zapłonu): wysokość [m] i prędkość [m/s] w chwili t6 od początku fazy 6 (przebieg etapu 1). */
export function wysokoscLotu(t, L = LADOWANIE_MODELU) {
  const D = L.tDol - L.tHam, hZap = L.V0 * D / (L.p + 1);
  if (t <= L.tHam) return { h: hZap + L.V0 * (L.tHam - t), v: -L.V0 };
  if (t >= L.tDol) return { h: 0, v: 0 };
  const s = (t - L.tHam) / D;
  return { h: hZap * Math.pow(1 - s, L.p + 1), v: -L.V0 * Math.pow(1 - s, L.p) };
}

/** Czas początku fazy 6 [s] od startu sceny (z atmosferą — po wejściu i klapach). */
export const startHamowania = (atmosfera, L = LADOWANIE_MODELU) => (atmosfera ? L.wejscie.czas + L.klapyLot.czas : 0);

/** Wysokość i prędkość w całym locie (z atmosferą): wejście (v liniowo v0 → v1), klapy (v1 → V0), dalej faza 6. */
export function wysokoscCala(t, atmosfera, L = LADOWANIE_MODELU) {
  const T6 = startHamowania(atmosfera, L);
  if (t >= T6) return wysokoscLotu(t - T6, L);
  const H6 = wysokoscLotu(0, L).h;
  const E = L.wejscie, K = L.klapyLot;
  const drogaK = (E.v1 + L.V0) / 2 * K.czas;
  if (t >= E.czas) {
    const u = t - E.czas, a = (E.v1 - L.V0) / K.czas;
    return { h: H6 + drogaK - (E.v1 * u - a * u * u / 2), v: -(E.v1 - a * u) };
  }
  const a = (E.v0 - E.v1) / E.czas, drogaE = (E.v0 + E.v1) / 2 * E.czas;
  return { h: H6 + drogaK + drogaE - (E.v0 * t - a * t * t / 2), v: -(E.v0 - a * t) };
}

// Wspólna reżyseria silników na ostatnim odcinku. z i tp to sekundy
// względem zapłonu i przyziemienia. h pochodzi z toru danego dema.
// Jasność dysz jest niezależna od jednostek siły w symulacji.
export function efektyPrzyziemienia(h, z, tp, L = LADOWANIE_MODELU, wynik = {}, front = {}) {
  // — silniki hamujące: błysk zapłonu, praca, dopalenie przy gruncie, wygaszenie po przyziemieniu
  let ham = 0;
  if (z >= 0 && tp < 0) {
    ham = 1.1 * gladko(z / 0.3) + 0.55 * Math.exp(-((z - 0.15) ** 2) / 0.012) + 0.3 * gladko((260 - h) / 220);
  } else if (tp >= 0) ham = 1.4 * Math.max(0, 1 - tp / L.gasniecie);
  // — pył: rośnie, gdy strugi sięgają gruntu; po przyziemieniu fala rozchodzi się i opada
  let pyl = 0, pylR = 0.12;
  if (tp < 0) { pyl = 0.9 * gladko((L.pylOd - h) / (L.pylOd - 60)); pylR = 0.1 + 0.28 * pyl; } else {
    const f = klamra(tp / L.pylFala);
    pylR = 0.34 + 0.21 * (1 - (1 - f) * (1 - f));
    pyl = 0.9 * (1 - f * f) + 0.35 * Math.max(0, 1 - tp * 2.5);
  }
  const ziemia = ham * gladko((520 - h) / 460);
  // — spalony krąg (trwały): osmalenie przy gruncie, pełny po przyziemieniu; fala uderzeniowa przy przyziemieniu
  const spalenie = tp < 0 ? 0.35 * gladko((300 - h) / 280) : 0.35 + 0.65 * gladko(tp / 1.5);
  let fala = null;
  if (tp >= 0 && tp < L.fala.T) {
    const u = tp / L.fala.T;
    front.r = L.fala.R * Math.pow(Math.max(u, 0.01), 0.6);
    front.szer = L.fala.szer * (1 + u);
    front.sila = L.fala.sila * Math.pow(1 - u, 1.5);
    fala = front;
  }
  wynik.ham = ham;
  wynik.pyl = pyl;
  wynik.pylR = pylR;
  wynik.ziemia = ziemia;
  wynik.spalenie = spalenie;
  wynik.fala = fala;
  return wynik;
}

// Obie kamery próbkują drgania według zegara pokazu. Pauza zatrzymuje
// również ruch oka, a przewinięcie odtwarza tę samą fazę impulsu.
export function drganiaSilnikow(t, h, z, tp, wynik, amp = 0) {
  if (z > 0 && tp < 0) amp = 2.2 + 7 * Math.exp(-z * 2.2) + 3.5 * gladko((300 - h) / 280);
  if (tp >= 0) amp = 14 * Math.exp(-tp * 3.0) + 1.2 * Math.max(0, 1 - tp / 1.5);
  for (let k = 0; k < 3; k++) wynik[k] = amp * (Math.sin(t * (37 + 11 * k) + k * 1.3) * 0.6 + Math.sin(t * (71 + 17 * k) + k * 2.1) * 0.4);
  return wynik;
}

/**
 * Reżyseria. `c` — środek cytadeli { x, y }, `atmosfera` — z fazami 4–5 (wejście z wysoka). Zwraca { L, klatka(t),
 * czas (całość [s]), tHamowania }. Stan klatki: { faza ('wejscie' | 'klapy' | 'spadek' | 'hamowanie' | 'przyziemienie' |
 * 'koniec'), h, v, przechyl [rx, ry], poza { klapy[4], stopy, wrota, korona, alarm }, ham, nap, oslona, plazma, iskry,
 * smugi, chmury, pyl, pylR, ziemia, spalenie, fala ({ r, szer, sila } albo null), drogi, ujecie, kamera { pos, cel,
 * fov, mgla? }, przyziemienie }.
 */
export function utworzLadowanieModelu({ c = { x: 0, y: 0 }, atmosfera = true, L = LADOWANIE_MODELU } = {}) {
  const T6 = startHamowania(atmosfera, L);
  const T = T6 + L.tDol + L.koniec;
  let byloPrzyziemienie = false;
  function klatka(t) {
    const { h, v } = wysokoscCala(t, atmosfera, L);
    const t6 = t - T6, tp = t6 - L.tDol;
    const E = L.wejscie, K = L.klapyLot;
    const faza = t < E.czas && atmosfera ? 'wejscie' : t6 < 0 ? 'klapy' : t6 < L.tHam ? 'spadek' : tp < 0 ? 'hamowanie' : tp < L.koniec ? 'przyziemienie' : 'koniec';
    // — wejście: plazma, iskry, żar osłony (gaśnie wolniej)
    const plazma = atmosfera ? 1.3 * gladko(t / 2.5) * (1 - gladko((t - 6.5) / 3.0)) : 0;
    const iskry = atmosfera ? 1.2 * gladko((t - 1.0) / 2.0) * (1 - gladko((t - 7.0) / 2.5)) : 0;
    const oslona = atmosfera ? 1.25 * gladko(t / 2.0) * (1 - gladko((t - 8.0) / 5.0)) : 0;
    const { ham, pyl, pylR, ziemia, spalenie, fala } = efektyPrzyziemienia(h, t6 - L.tHam, tp, L);
    // — klapy: złożone w wejściu, otwierane po kolei (faza 5), otwarte do przyziemienia, składane po kolei
    const klapy = [0, 1, 2, 3].map((i) => {
      if (tp >= 0) return 1 - gladko((tp - L.klapy[0] - i * L.klapy[2]) / L.klapy[1]);
      if (!atmosfera) return 1;
      return gladko((t - E.czas - K.start - i * K.rozstep) / K.otwarcie);
    });
    const smugi = atmosfera ? 1.2 * gladko((t - E.czas - K.start - 0.4) / 1.0) * (1 - gladko((t6 - 1.0) / 1.5)) : 0;
    const chmury = atmosfera ? gladko((t - 6.0) / 2.0) : 0;
    const tStop = h < L.stopy[0] ? (L.stopy[0] - h) / Math.max(1, -v) : 0;
    // — finał: działo z korony (ALARM) i z powrotem (POKÓJ)
    const D = L.dzialo, td = tp - D.start;
    const alarm = tp < 0 || td < 0 ? 0 : td < D.wyjazd ? gladko(td / D.wyjazd) : td < D.wyjazd + D.postoj ? 1 : 1 - gladko((td - D.wyjazd - D.postoj) / D.zjazd);
    const poza = {
      klapy, stopy: tp < 0 ? gladko(tStop / L.stopy[1]) : 1,
      wrota: gladko((tp - L.wrota[0]) / L.wrota[1]),
      korona: 1 - gladko((tp - L.korona[0]) / L.korona[1]),
      alarm
    };
    const drogi = tp < L.drogi[0] ? L.drogiR[0] : tp < L.drogi[0] + L.drogi[1] + 0.3 ? lerp(L.drogiR[0], L.drogiR[1], gladko((tp - L.drogi[0]) / L.drogi[1])) : null;
    // — przechył: w wejściu drżenie, w fazie klap poprawki kursu (większe), gaśnie do przyziemienia
    const ampP = tp >= 0 ? 0 : faza === 'wejscie' ? 0.015 : faza === 'klapy' ? 0.06 : 0.035 * (1 - gladko((t6 - L.tHam) / (L.tDol - L.tHam - 1.5)) * 0.85);
    const przechyl = [(Math.sin(t * 0.9) * 0.7 + Math.sin(t * 1.7 + 1) * 0.3) * ampP, (Math.sin(t * 0.7 + 2) * 0.7 + Math.sin(t * 2.1) * 0.3) * ampP];
    // — drgania kamery: plazma, zapłon, grunt, uderzenie
    const amp = faza === 'wejscie' || faza === 'klapy' ? 1.5 + 6 * plazma + 1.5 * smugi : 0;
    const dr = drganiaSilnikow(t, h, t6 - L.tHam, tp, [], amp);
    // — ujęcia (statek: podstawa na wysokości h nad środkiem cytadeli)
    const S = [c.x, c.y, h];
    let ujecie, pos, cel, fov, mgla = null;
    if (atmosfera && t < E.czas * 0.5) {
      ujecie = 1;   // pościg z góry: statek pod kamerą, ziemia daleko w dole
      pos = [S[0] - 430, S[1] - 780, S[2] + 560]; cel = [S[0], S[1], S[2] + 100]; fov = 40;
    } else if (atmosfera && t < E.czas) {
      ujecie = 2;   // nisko przy podstawie: plazma owija osłonę, płomienie wzdłuż kadłuba
      pos = [S[0] + 560, S[1] - 330, S[2] - 90]; cel = [S[0], S[1], S[2] + 140]; fov = 38;
    } else if (atmosfera && t < E.czas + 3.0) {
      ujecie = 3;   // klapy od spodu z boku: otwierają się po kolei, smugi z końców
      pos = [S[0] + 420, S[1] - 520, S[2] - 230]; cel = [S[0], S[1], S[2] + 150]; fov = 40;
    } else if (atmosfera && t6 < 0) {
      ujecie = 4;   // pościg nad statkiem przez warstwę chmur
      pos = [S[0] - 420, S[1] - 600, S[2] + 520]; cel = [S[0], S[1], S[2] + 60]; fov = 42;
    } else if (atmosfera && t6 < 2.2) {
      ujecie = 5;   // przebitka z ziemi: zapłon silników hamujących
      pos = [c.x - 900, c.y - 1500, 60]; cel = [c.x, c.y, h + 160]; fov = 24;
    } else if (atmosfera && t6 < 4.0) {
      ujecie = 6;   // przebitka z boku
      const u = (t6 - 2.2) / 1.8;
      pos = [c.x + 640 - 60 * u, c.y - 420 + 40 * u, h + 30]; cel = [c.x, c.y, h + 110]; fov = 33;
    } else if (tp < 4.5) {
      ujecie = 7;   // GŁÓWNE: z góry z ukosa — hamowanie, uderzenie, fala i pył po okolicy
      const t7 = atmosfera ? 4.0 : 0;   // (sama końcówka — ujęcie z góry od początku)
      const u = klamra((t6 - t7) / (L.tDol + 4.5 - t7));
      const k = 1 - 0.12 * u;
      pos = [c.x - 620 * k, c.y - 980 * k, 1050 * k]; cel = [c.x, c.y, Math.max(20, h * 0.45)]; fov = 42;
    } else {
      ujecie = 8;   // korona: dzwony się chowają, działo wyjeżdża i wraca
      const u = klamra((tp - 4.5) / (L.koniec - 4.5));
      const a = -0.75 + 0.55 * u;
      pos = [c.x + 760 * Math.cos(a), c.y + 760 * Math.sin(a), 470 - 40 * u]; cel = [c.x, c.y, 190]; fov = 38;
    }
    // mgła wysoko: od wysokości kamery (ziemia z kilkudziesięciu km za mgiełką, nie za ścianą mgły)
    // (koniec mgły przed brzegiem dalekiego gruntu — 60 km: za nim tylko barwa horyzontu)
    if (pos[2] > 2500) mgla = [pos[2] * 0.95, Math.min(56000, pos[2] * 2.2 + 14000)];
    pos = [pos[0] + dr[0], pos[1] + dr[1], pos[2] + dr[2] * 0.6];
    cel = [cel[0] + dr[0] * 0.3, cel[1] + dr[1] * 0.3, cel[2] + dr[2] * 0.3];
    const przyziemienie = tp >= 0 && !byloPrzyziemienie;
    if (przyziemienie) byloPrzyziemienie = true;
    return {
      faza, h, v, przechyl, poza, ham, nap: 0, oslona, plazma, iskry, smugi, chmury, pyl, pylR, ziemia, spalenie, fala, drogi,
      ujecie, kamera: { pos, cel, fov, mgla }, przyziemienie
    };
  }
  return { L, klatka, czas: T, tHamowania: T6, reset() { byloPrzyziemienie = false; } };
}
