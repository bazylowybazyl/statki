// POŻAR LASU PO LĄDOWANIU CYTADELI — liczby i zegar (czysta logika, bez karty). Obraz: `pozarLasu.js` (las, grunt), `ogienLasu.js` (płomienie, dym).
//
// Pod strugami silników las spala się w chwili, dalej zajmuje się od podmuchu i fala ognia idzie na zewnątrz, a za jej końcem palą się
// już tylko pojedyncze drzewa. Stan każdego drzewa wynika z odległości, czasu i jego ziarna, więc pauza i przewijanie działają same.
import { smooth } from '../planeta-seamless/pole.js';

export const POZAR = Object.freeze({
  /** Promienie od środka lądowiska [m]: pod strugami, koniec fali ognia, ostatnie pojedyncze drzewa, dokąd sięga blask. */
  strugi: 235, front: 452, skraj: 625, blask: 980,
  /** Fala: `tempo` [s] i `luz` [m]. Rusza ok. 40 m/s i zwalnia, do `front` dochodzi po ok. 11 s. */
  tempo: 6.6, luz: 262,
  /** Zapłon tuż przed przyziemieniem na brzegu strug [s] i wysokość podstawy [m], przy której strugi dosięgają koron. */
  brzeg: -0.3, dosiega: 330,
  /** Postrzępienie brzegu: dwie skale szumu [1/m] i ile przesuwają brzeg [m]. */
  szumy: Object.freeze([[0.0108, 31.7, 96], [0.043, 7.3, 30]]),
  /** Korona płonie `korona[0]` … suma [s], pod strugami `chwila`. Żar pnia gaśnie w `zar[0]` … suma [s]. */
  korona: Object.freeze([3.2, 2.6]), chwila: 0.6, zar: Object.freeze([9, 17]),
  /** „Pomiń lot” pokazuje las tyle sekund po przyziemieniu: fala przeszła, a brzeg jeszcze się pali. */
  poPominieciu: 34,
  /** Od tej chwili nic już się nie pali, zostaje popiół i kikuty [s]. */
  koniec: 330
});

/** Los drzewa. `wChwili` — spalone pod strugami, `popiol` — dopala się do ziemi, `pniak`, `upada`, `stoi` — osmalony pień, `zyje` — tylko osmalone liście. */
export const LOS = Object.freeze({ wChwili: 1, popiol: 2, pniak: 3, upada: 4, stoi: 5, zyje: 6 });
/** Los i wiek ognia w jednej liczbie: LOS · KOD + sekundy od zapłonu (0 — jeszcze zielone). */
export const KOD = 512;

/** Chwila zapłonu [s od przyziemienia] w odległości `r` po postrzępieniu brzegu. `start` — kiedy strugi dosięgły koron (ujemne). */
export function zaplonFali(r, start) {
  const { strugi, brzeg, luz, tempo } = POZAR;
  if (r < strugi) return start + (brzeg - start) * Math.pow(Math.max(r, 1) / strugi, 1.5);
  return brzeg - tempo * Math.log(Math.max(1 - (r - strugi) / luz, 0.02));
}

/** Jak daleko doszła fala ognia w chwili `t` [s od przyziemienia]. */
export function zasiegFali(t) {
  const { strugi, front, brzeg, luz, tempo } = POZAR;
  return t <= brzeg ? strugi : Math.min(front, strugi + luz * (1 - Math.exp(-(t - brzeg) / tempo)));
}

/**
 * Pierścień blasku na lesie, gruncie i kadłubie: { r, szer, moc } w chwili `t`. Ogień stoi między czołem fali a miejscem, gdzie
 * korony już się dopaliły, dlatego blask idzie za falą, a potem słabnie razem z nią.
 */
export function pierscienBlasku(t, start, w = { r: 0, szer: 1, moc: 0 }) {
  const czolo = zasiegFali(t), tyl = zasiegFali(t - 8.5);
  w.r = t < 0 ? POZAR.strugi * (0.45 + 0.4 * smooth(start, 0, t)) : 0.5 * (czolo + tyl);
  w.szer = 78 + 0.62 * (czolo - tyl);
  const naras = smooth(start, start + 1.4, t), po = Math.max(0, t - 15);
  w.moc = naras * (t < 0 ? 0.55 : 0.55 + 0.45 * smooth(0, 3, t)) * (0.86 * Math.exp(-po / 13) + 0.14 * Math.exp(-po / 62));
  if (t > POZAR.koniec || t < start) w.moc = 0;
  return w;
}

/** Ile dymi las w odległości `r` w chwili `t`: narasta z ogniem, a po nim snuje się jeszcze kilka minut. */
export function dymLasu(r, t, start) {
  const wiek = t - zaplonFali(Math.min(r, POZAR.front), start) - (r > POZAR.front ? 10 : 0);
  if (wiek <= 0) return 0;
  const swiezy = smooth(0, 5, wiek) * (0.7 * Math.exp(-Math.max(0, wiek - 14) / 24) + 0.3 * Math.exp(-Math.max(0, wiek - 14) / 150));
  return swiezy * (1 - smooth(POZAR.koniec - 80, POZAR.koniec, t));
}

const los = i => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
/** Jasność dymu 0…1 z jego wieku `u01` i siły ognia `S`, z której powstał: u dołu ciemny od sadzy, wyżej jaśnieje. Smużki to już prawie sama para. */
const jasnyDym = (u01, S) => 0.02 + 0.42 * u01 + 0.2 * (1 - S) * (1 - S) * (1 - u01), jasnaSmuzka = u01 => 0.34 + 0.3 * u01;
/**
 * Słupy dymu nad lądowiskiem. Tam, dokąd wieje, kilka wysokich słupów schodzi się wyżej w jeden pochylony pióropusz, więc cytadela i plac budowy zostają
 * odsłonięte. Z pozostałych stron dymi się nisko i krótko, a na skraju lasu najdłużej snują się cienkie smużki. Po ok. dwóch i pół minuty nie ma już nic.
 *
 * `wiatr` — { x, y } [m/s]. Zwraca listę { x, y, r, nr, rodzaj, od, doKiedy, r0, wzlot, zycie, wznosi, rosnie, gestosc, jasny, zbiega }: `od`, `doKiedy` — kiedy źródło
 * dymi [s od przyziemienia], `zbiega` — { x, y, ile } dokąd ciągnie słup ku górze, reszta jak w `ogienDym.js`.
 */
export function slupyLasu(wiatr) {
  const W = Math.max(0.1, Math.sqrt(wiatr.x * wiatr.x + wiatr.y * wiatr.y)), kx = wiatr.x / W, ky = wiatr.y / W, kat = Math.atan2(ky, kx), L = [];
  const dodaj = (rodzaj, ile, od, szer, r1, r2, zrob) => { for (let i = 0; i < ile; i++) {
    const nr = 71 * (L.length + 1) + 13, a = kat + od + szer * ((i + 0.15 + 0.7 * los(nr)) / ile), r = r1 + (r2 - r1) * los(nr + 1);
    L.push({ x: r * Math.cos(a), y: r * Math.sin(a), r, nr, rodzaj, zbiega: null, od: -99, ...zrob(los(nr + 3), los(nr + 5), i) });
  } };
  // Pióropusz: osiem źródeł po zawietrznej, każde innej wysokości i gęstości. Wspólna oś leży nad brzegiem pogorzeliska.
  const os = { x: kx * 395, y: ky * 395, ile: 0.82 };
  dodaj('pioropusz', 8, -1.3, 2.6, 285, 430, (l, m) => ({ r0: 10 + 9 * l, wzlot: 210 + 230 * m, zycie: 38, wznosi: 14, rosnie: 0.2, gestosc: 0.55 + 0.45 * l, zbiega: os, rzednieOd: 0.16, jasny: jasnyDym, doKiedy: 20 + 17 * m }));
  dodaj('niski', 9, 1.45, 2 * Math.PI - 2.9, 300, 445, (l, m) => ({ r0: 6 + 5 * l, wzlot: 55 + 65 * m, zycie: 15, wznosi: 7, rosnie: 0.17, gestosc: 0.28 + 0.3 * l, jasny: jasnyDym, doKiedy: 17 + 13 * m }));
  dodaj('smuzka', 9, 0, 2 * Math.PI, 405, 600, (l, m) => ({ r0: 3.5 + 2.5 * l, wzlot: 45 + 55 * m, zycie: 17, wznosi: 8, rosnie: 0.13, gestosc: 0.15 + 0.12 * l, jasny: jasnaSmuzka, od: 16 + 12 * l, doKiedy: 58 + 80 * m * m }));
  return L;
}
/** Siła źródła słupa `q` w chwili `t`: narasta z ogniem w tym miejscu i gaśnie łagodnie. */
export const silaSlupa = (q, t, start) => dymLasu(q.r, t, start) ** 0.75 * smooth(q.od, q.od + 8, t) * (1 - smooth(q.doKiedy, q.doKiedy + 15, t));

/** Kiedy strugi dosięgają koron [s od przyziemienia, ujemne]: pierwsza chwila na torze `lot`, w której podstawa jest niżej niż `POZAR.dosiega`. */
export function chwilaStrug(lot) {
  const s = {};
  let a = lot.przyziemienie - 40, b = lot.przyziemienie;
  for (let i = 0; i < 24; i++) {
    const t = (a + b) / 2;
    if (lot.stan(t, s).h > POZAR.dosiega) a = t; else b = t;
  }
  return b - lot.przyziemienie;
}

/**
 * Zegar pożaru: w locie idzie z toru, a po nim dalej: na postoju z zegara strony, w budowie z czasu miasta (pauza stoi, 3× przyspiesza).
 * `pomin()` przeskakuje do chwili, w której fala już przeszła.
 */
export function zegarPozaru() {
  let start = -4, po = 0, przeskok = 0, lot = null, bezGranicy = -1e4;
  const z = {
    czas: -1e4,
    get start() { return start; },
    zacznij(tor) { lot = tor; start = tor ? chwilaStrug(tor) : -4; po = przeskok = 0; z.czas = -1e4; },
    /** `tp` — sekundy od przyziemienia na torze (stoi na jego końcu), `poTorze` — ile minęło od końca toru, `dtMiasta` — krok czasu miasta albo null poza budową. */
    klatka(tp, poTorze, dtMiasta = null) {
      if (!lot) return z.czas = -1e4;
      po = dtMiasta === null ? Math.max(0, poTorze) : po + dtMiasta;
      bezGranicy = tp + po + przeskok;
      return z.czas = Math.min(bezGranicy, POZAR.koniec + 60);
    },
    pomin() { przeskok = Math.max(0, POZAR.poPominieciu - (lot ? lot.czas - lot.przyziemienie : 0)); },
    /** Miasto wczytane z mapy: las dawno się dopalił. */
    dopalony() { przeskok = POZAR.koniec + 60; },
    /** Do narzędzi: ustawia chwilę wprost, dalej zegar idzie od niej. */
    ustaw(t) { przeskok += t - (lot ? bezGranicy : z.czas); z.czas = bezGranicy = t; }
  };
  return z;
}
