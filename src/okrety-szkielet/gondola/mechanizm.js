// ============================================================
// GONDOLA SILNIKA — RUCH MECHANIZMU (czysty moduł: bez three i DOM).
//
// Słowa użytkownika (2026-12-27): „Silnik — gondola — to powinien być cały mechanizm — widoczne w środku elementy, żar, cały
// proces to powinna być sztuka. Tak samo hamowanie i ciąg wsteczny — obecnie coś się »spawnuje«, zamyka silniki, bach”.
// Zasada: każda część, która się rusza, jest w gondoli zawsze widoczna. Tu są tylko liczby 0…1 i kąty; bryły — `bryly.js`.
//
// Kolejność hamowania nie jest nagranym filmem, tylko łańcuchem zależności (każdy ruch czeka na poprzedni), więc przerwane
// hamowanie po prostu cofa się z miejsca, w którym jest:
//   gaz przygasa → zamki puszczają → płaszcz zjeżdża i odsłania łopatki → przesłony zamykają kanał, iglica dosuwa się do nich
//   → gaz idzie przez łopatki do przodu. Puszczenie hamulca: to samo od końca.
// ============================================================

export const GONDOLA = Object.freeze({
  // ciąg
  gazNarasta: 9, gazGasnie: 9,            // [1/s] odpalenie to uderzenie, nie rozgrzewanie
  // części: największa prędkość [1/s] i przyspieszenie [1/s²] (udział pełnego ruchu)
  zamki: [7, 60], plaszcz: [1.75, 7], drzwi: [2.6, 16], iglica: [2.4, 14], platki: [2.2, 12],
  zamekPrzy: 0.45,                        // zamki puszczają, gdy ciąg spadnie poniżej tego
  plaszczPrzy: 0.3,                       // płaszcz rusza przy takim ciągu
  drzwiPrzy: 0.5,                         // przesłony zaczynają w połowie drogi płaszcza, w ruchu
  wsteczPrzy: 0.93,                       // gaz wsteczny dopiero przez zamknięty kanał
  // płatki dyszy [rad]: postój, ciąg roboczy, dopalacz, hamowanie
  katPostoj: 0.36, katCiag: 0.13, katDopalacz: -0.07, katHamowanie: 0.3,
  // iglica [udział skoku]: postój i dopalacz cofnięta, hamowanie wysunięta do przesłon
  iglicaPostoj: 0.1, iglicaCiag: 0.35, iglicaDopalacz: 0, iglicaHamowanie: 1,
  rozruch: 1.5, wygaszenie: 0.9           // [s] czoło plazmy od wtryskiwaczy do gardzieli i z powrotem
});

/** Strefy żaru (indeks w `s.zar`): każda grzeje się i stygnie w swoim tempie. */
export const STREFY = Object.freeze({ ZIMNA: 0, KOMORA: 1, GARDZIEL: 2, IGLICA: 3, KANAL: 4, DRZWI: 5, LOPATKI: 6, PLATKI: 7 });
export const STREF = 8;
// [grzanie 1/s, stygnięcie 1/s]: cienkie płatki i łopatki szybko, gruba gardziel i iglica długo trzymają żar
const TEMPO = [[1, 1], [1.4, 0.42], [0.95, 0.2], [0.8, 0.17], [0.9, 0.34], [1.6, 0.36], [2.1, 0.5], [0.9, 0.4]];

/**
 * PŁOMIEŃ (uwaga użytkownika 2026-12-27: „słaby feel prędkości, tak powoli leci jakiś gaz. Musi mieć kopa”). Gaz leci kilkanaście długości
 * silnika na sekundę, a struga nie rozjaśnia się w miejscu: jej czoło wylatuje z dyszy, po zgaszeniu ogon odrywa się i odlatuje.
 * `droga` to przebyta droga gazu; obraz przesuwa o nią wzór. Zawija się co `OKRES`, a szum powtarza się dokładnie w tym okresie.
 */
export const PLOMIEN = Object.freeze({
  OKRES: 2000, vJalowy: 500, vCiag: 1900, vDopalacz: 1500, vWstecz: 1150,      // [j./s]
  zasieg: 900,                             // dalej niż najdłuższa struga: tyle leci czoło i ogon
  kopTau: 0.3, kopWsteczTau: 0.34          // [s] gaśnięcie impulsu
});
/** Pola płomienia w stanie silnika. */
export const polaPlomienia = () => ({ droga: 0, drogaWstecz: 0, czoloStrugi: 0, ogonStrugi: 0, plomien: 0, pali: false, kop: 0, kopWstecz: 0, migot: 0, wstrzas: 0, mocPoprz: false });

/** Krok płomienia: `gaz` — ciąg do tyłu jest teraz podany, `wstecz` — gaz do przodu. Wspólny dla gondoli i szerokiego silnika. */
export function krokPlomienia(s, gaz, wstecz, dt) {
  const P = PLOMIEN, v = P.vJalowy + P.vCiag * s.ciag + P.vDopalacz * s.moc;
  s.droga = (s.droga + v * dt) % P.OKRES;
  s.drogaWstecz = (s.drogaWstecz + P.vWstecz * (0.35 + 0.65 * s.wstecz) * dt) % P.OKRES;
  const uderz = (k) => { s.kop = Math.max(s.kop, k); s.wstrzas = Math.max(s.wstrzas, k); };
  if (gaz > 0.02) {
    if (!s.pali) { s.pali = true; s.czoloStrugi = s.ogonStrugi = 0; uderz(0.35 + 0.65 * gaz); }      // odpalenie
    s.ogonStrugi = 0;
    s.czoloStrugi = Math.min(P.zasieg, s.czoloStrugi + v * 1.25 * dt);
    s.plomien = s.ciag;
  } else {
    s.pali = false;
    if (s.plomien > 0) {
      // odcięty gaz odlatuje z pełną prędkością i dopiero w locie rzednie
      s.ogonStrugi += (P.vJalowy + P.vCiag) * dt;
      s.czoloStrugi = Math.min(P.zasieg, s.czoloStrugi + (P.vJalowy + P.vCiag) * dt);
      s.plomien *= Math.exp(-2.2 * dt);
      if (s.ogonStrugi >= P.zasieg || s.plomien < 0.01) s.plomien = 0;
    }
  }
  if (s.dopalacz && gaz > 0.5 && !s.mocPoprz) uderz(1.25);
  s.mocPoprz = s.dopalacz && gaz > 0.5;
  if (wstecz && s.wstecz < 0.15 && s.kopWstecz < 0.2) { s.kopWstecz = 1; s.wstrzas = Math.max(s.wstrzas, 1); }
  s.kop *= Math.exp(-dt / P.kopTau); s.kopWstecz *= Math.exp(-dt / P.kopWsteczTau); s.wstrzas *= Math.exp(-dt / 0.26);
  if (s.kop < 1e-3) s.kop = 0;
  if (s.kopWstecz < 1e-3) s.kopWstecz = 0;
  // drżenie jasności: kilka niewspółmiernych tonów, przy dopalaczu mocniejsze
  const t = s.czas * 6.28318;
  s.migot = (0.45 * Math.sin(t * 17.3) + 0.33 * Math.sin(t * 28.9 + 1.7) + 0.22 * Math.sin(t * 41.7 + 0.6)) * (0.5 + 0.5 * s.moc);
}

export function utworzGondole() {
  return {
    // rozkazy
    wlaczony: true, gaz: 0, dopalacz: false, hamulec: false,
    // gaz: komora (0…1,4), czoło rozruchu (0…1), ciąg do tyłu, dopalacz, ciąg do przodu
    komora: 0, czolo: 0, ciag: 0, moc: 0, wstecz: 0,
    // części 0…1 i ich prędkości
    zamki: 0, vZamki: 0, plaszcz: 0, vPlaszcz: 0, drzwi: 0, vDrzwi: 0, iglica: 0.1, vIglica: 0, platki: 0.36, vPlatki: 0,
    // krótkie drżenie po dojściu płaszcza do zderzaka
    drganie: 0, fazaDrgania: 0, para: 0,
    // fazy wzorów (całkowane, więc zmiana prędkości nie przeskakuje)
    fazaCewek: 0, fazaGazu: 0, fazaWstecz: 0, wirnik: 0, sruba: 0,
    ...polaPlomienia(),
    zar: new Float64Array(STREF),
    czas: 0
  };
}

export const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);

/** Ruch jednej części do `cel` z ograniczoną prędkością i przyspieszeniem: rusza miękko i miękko dojeżdża. */
export function rusz(x, v, cel, vMax, a, dt) {
  const d = cel - x, droga = Math.abs(d);
  if (droga < 1e-5 && Math.abs(v) < 1e-3) return [cel, 0];
  // prędkość, z której da się jeszcze wyhamować przed celem
  const chce = Math.sign(d) * Math.min(vMax, Math.sqrt(2 * a * droga) * 0.92), dv = clamp(chce - v, -a * dt, a * dt);
  v += dv;
  let n = x + v * dt;
  if ((cel - x) * (cel - n) <= 0) { n = cel; v = 0; }
  return [n, v];
}
export const dazy = (x, cel, k, dt) => x + (cel - x) * (1 - Math.exp(-k * dt));

/** Jeden krok (dowolny dt ≤ 0,05 s). Rozkazy: `wlaczony`, `gaz` 0…1, `dopalacz`, `hamulec`. */
export function krokGondoli(s, dt) {
  const T = GONDOLA;
  if (!(dt > 0)) return s;
  dt = Math.min(dt, 0.05);
  s.czas += dt;
  const praca = s.wlaczony && s.czolo >= 1, chceWstecz = s.wlaczony && s.hamulec, gaz = clamp(s.gaz);
  s.czolo = clamp(s.czolo + (s.wlaczony ? dt / T.rozruch : -dt / T.wygaszenie));

  // --- części: każda czeka na poprzednią
  const maZamki = chceWstecz ? (s.ciag < T.zamekPrzy ? 1 : s.zamki) : (s.plaszcz > 0.02 ? 1 : 0);
  [s.zamki, s.vZamki] = rusz(s.zamki, s.vZamki, maZamki, T.zamki[0], T.zamki[1], dt);
  const maPlaszcz = chceWstecz ? (s.zamki > 0.9 && s.ciag < T.plaszczPrzy ? 1 : s.plaszcz) : (s.drzwi < 0.45 ? 0 : s.plaszcz);
  // para uchodzi, gdy zamki właśnie puszczają
  s.para = dazy(s.para, chceWstecz && s.vZamki > 0.5 ? 1 : 0, s.vZamki > 0.5 ? 22 : 2.6, dt);
  const vPrzed = s.vPlaszcz;
  if (maPlaszcz === s.plaszcz && maPlaszcz > 0 && maPlaszcz < 1) s.vPlaszcz = dazy(s.vPlaszcz, 0, 12, dt);
  else [s.plaszcz, s.vPlaszcz] = rusz(s.plaszcz, s.vPlaszcz, maPlaszcz, T.plaszcz[0], T.plaszcz[1], dt);
  if (s.vPlaszcz === 0 && Math.abs(vPrzed) > 0.02) s.drganie = Math.min(1, s.drganie + 0.35 + Math.abs(vPrzed));
  const maDrzwi = chceWstecz ? (s.plaszcz > T.drzwiPrzy ? 1 : 0) : (s.wstecz < 0.2 ? 0 : s.drzwi);
  [s.drzwi, s.vDrzwi] = rusz(s.drzwi, s.vDrzwi, maDrzwi, T.drzwi[0], T.drzwi[1], dt);
  // przesłony nie mieszczą się w kanale, dopóki płaszcz ich nie wyniesie za iglicę
  const wolnoDrzwi = clamp((s.plaszcz - 0.35) / 0.55);
  if (s.drzwi > wolnoDrzwi) { s.drzwi = wolnoDrzwi; s.vDrzwi = Math.min(0, s.vDrzwi); }

  // --- gaz
  const doTylu = praca && !s.hamulec && s.drzwi < 0.05 && s.plaszcz < 0.08 ? gaz : 0;
  const zamkniete = s.drzwi > T.wsteczPrzy && s.plaszcz > T.wsteczPrzy;
  const doPrzodu = praca && chceWstecz && zamkniete ? 1 : 0;
  s.ciag = dazy(s.ciag, doTylu, doTylu > s.ciag ? T.gazNarasta : T.gazGasnie, dt);
  s.wstecz = dazy(s.wstecz, doPrzodu, doPrzodu ? 9 : 12, dt);
  s.moc = dazy(s.moc, s.dopalacz && doTylu > 0.5 ? 1 : 0, s.dopalacz ? 8 : 4, dt);
  if (s.ciag < 1e-4) s.ciag = 0;
  if (s.wstecz < 1e-4) s.wstecz = 0;
  // komora nie gaśnie na czas przestawiania: czeka na jałowym i znów się rozpala
  const komora = s.czolo > 0 ? 0.2 + 0.8 * Math.max(s.ciag, s.wstecz * 0.95) + 0.4 * s.moc : 0;
  s.komora = dazy(s.komora, komora, komora > s.komora ? 5 : 3.2, dt);

  // --- dysza i iglica
  const kat = zMieszaj(T.katPostoj, T.katCiag, T.katDopalacz, s.ciag, s.moc), igla = zMieszaj(T.iglicaPostoj, T.iglicaCiag, T.iglicaDopalacz, s.ciag, s.moc);
  const h = clamp(s.plaszcz * 1.4);
  [s.platki, s.vPlatki] = rusz(s.platki, s.vPlatki, kat + (T.katHamowanie - kat) * h, T.platki[0] * 0.4, T.platki[1] * 0.4, dt);
  const zaDrzwiami = clamp((s.drzwi - 0.25) / 0.75);
  [s.iglica, s.vIglica] = rusz(s.iglica, s.vIglica, igla + (T.iglicaHamowanie - igla) * zaDrzwiami, T.iglica[0], T.iglica[1], dt);

  // --- fazy
  const praca01 = Math.max(s.ciag + 0.6 * s.moc, s.wstecz);
  s.fazaCewek = (s.fazaCewek + dt * (s.czolo > 0 ? 0.5 + 4.2 * praca01 : 0)) % 1024;
  s.fazaGazu = (s.fazaGazu + dt * (0.8 + 15 * s.ciag + 7 * s.moc + 12 * s.wstecz)) % 1024;
  krokPlomienia(s, doTylu, doPrzodu > 0, dt);
  s.wirnik = (s.wirnik + dt * (s.czolo * 3 + 22 * s.komora)) % (2 * Math.PI);
  s.sruba += s.vPlaszcz * dt * 40;
  s.fazaDrgania += dt * 95;
  s.drganie = dazy(s.drganie, 0, 7, dt);

  // --- żar: każda strefa dąży do swojej temperatury, stygnie wolniej, niż się grzeje
  const c = s.ciag, w = s.wstecz, m = s.moc, Z = s.zar, k = clamp(s.komora);
  grzej(Z, 1, 0.25 * k + 0.45 * k * k + 0.18 * m, dt);
  grzej(Z, 2, clamp(0.2 * k + 0.62 * Math.max(c, w) + 0.2 * m), dt);
  grzej(Z, 3, clamp(0.12 * k + 0.66 * Math.max(c, w) + 0.22 * m), dt);
  grzej(Z, 4, 0.2 * c + 0.12 * w + 0.32 * m, dt);
  grzej(Z, 5, 0.22 * c + 0.7 * w + 0.1 * m, dt);
  grzej(Z, 6, 0.84 * w, dt);
  grzej(Z, 7, 0.56 * c + 0.34 * m, dt);
  return s;
}
const zMieszaj = (a, b, d, ciag, moc) => { const x = a + (b - a) * Math.min(1, ciag * 1.3); return x + (d - x) * moc; };
/** Strefa `i` dąży do temperatury `cel` w swoim tempie. */
export function grzej(Z, i, cel, dt, tempo = TEMPO) { const t = tempo[i]; Z[i] = dazy(Z[i], cel, cel > Z[i] ? t[0] : t[1], dt); }

/** Udział pełnej siły hamowania: opór rusza razem z częściami, całość dopiero z gazem wstecznym. */
export const silaHamowania = (s) => (s.hamulec ? 0.25 + 0.2 * s.plaszcz + 0.1 * s.drzwi + 0.45 * s.wstecz : 0);
