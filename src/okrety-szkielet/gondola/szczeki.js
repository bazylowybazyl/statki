// SZEROKI SILNIK MARSA — RUCH MECHANIZMU (czysty moduł). Jeden płaski silnik w środku rufy Olimpu; decyzja użytkownika 2026-12-27:
// „Tak, oba układy” (gondole u Terra Novy, jeden szeroki silnik u Marsa). Zasada ta sama co w gondoli: każda ruchoma część jest
// widoczna zawsze. Tu nic nie jest delikatne: szczęki leżą nad i pod wylotem, przy hamowaniu obracają się za niego i zatrzaskują,
// a gaz uderza w nie i wychodzi górą i dołem do przodu.
// Pola stanu mają te same nazwy co w `mechanizm.js` (`drzwi` = szczęki, `iglica` = klin), więc obraz czyta oba silniki tak samo.
import { STREF, clamp, dazy, grzej, krokPlomienia, polaPlomienia, rusz } from './mechanizm.js';

export const SZCZEKI = Object.freeze({
  gazNarasta: 7, gazGasnie: 8,
  zamki: [6, 45], szczeki: [1.35, 3.4], klin: [1.6, 7],
  zamekPrzy: 0.5, szczekiPrzy: 0.35,      // rygle puszczają przy takim ciągu, szczęki ruszają przy takim
  wsteczPrzy: 0.999,                      // gaz wsteczny dopiero w zamknięte szczęki
  klinPostoj: 0, klinCiag: 0.45, klinDopalacz: 1, klinHamowanie: 0.2,
  jalowy: 0.12,                           // tyle gazu sączy się przez cały ruch szczęk
  rozruch: 2.1, wygaszenie: 1.2
});
/** Strefy żaru szerokiego silnika. */
export const STREFY_M = Object.freeze({ ZIMNA: 0, KOMORA: 1, GARDZIEL: 2, KLIN: 3, KANAL: 4, SZCZEKI: 5, WARGI: 6, ZEBRA: 7 });
const TEMPO = [[1, 1], [1.1, 0.34], [0.8, 0.17], [0.7, 0.15], [0.7, 0.28], [1.1, 0.24], [1.7, 0.36], [1.0, 0.26]];

export function utworzSzeroki() {
  return { wlaczony: true, gaz: 0, dopalacz: false, hamulec: false, komora: 0, czolo: 0, ciag: 0, moc: 0, wstecz: 0, zamki: 0, vZamki: 0, plaszcz: 0, vPlaszcz: 0, drzwi: 0, vDrzwi: 0, iglica: 0, vIglica: 0, platki: 0,
    drganie: 0, fazaDrgania: 0, para: 0, fazaCewek: 0, fazaGazu: 0, fazaWstecz: 0, wirnik: 0, sruba: 0, ...polaPlomienia(), zar: new Float64Array(STREF), czas: 0 };
}

export function krokSzerokiego(s, dt) {
  const T = SZCZEKI;
  if (!(dt > 0)) return s;
  dt = Math.min(dt, 0.05);
  s.czas += dt;
  const praca = s.wlaczony && s.czolo >= 1, chceWstecz = s.wlaczony && s.hamulec, gaz = clamp(s.gaz);
  s.czolo = clamp(s.czolo + (s.wlaczony ? dt / T.rozruch : -dt / T.wygaszenie));

  const maZamki = chceWstecz ? (s.ciag < T.zamekPrzy ? 1 : s.zamki) : (s.drzwi > 0.02 ? 1 : 0);
  [s.zamki, s.vZamki] = rusz(s.zamki, s.vZamki, maZamki, T.zamki[0], T.zamki[1], dt);
  s.para = dazy(s.para, chceWstecz && s.vZamki > 0.5 ? 1 : 0, s.vZamki > 0.5 ? 22 : 2.2, dt);
  const cel = chceWstecz ? (s.zamki > 0.9 && s.ciag < T.szczekiPrzy ? 1 : s.drzwi) : (s.wstecz < 0.25 ? 0 : s.drzwi), v0 = s.vDrzwi;
  if (cel === s.drzwi && cel > 0 && cel < 1) { s.vDrzwi = dazy(s.vDrzwi, 0, 9, dt); s.drzwi = clamp(s.drzwi + s.vDrzwi * dt); }
  else if (cel === 1) {
    // zamykanie: szczęki rozpędzają się do końca i uderzają o siebie, nie dojeżdżają miękko
    s.vDrzwi = Math.min(T.szczeki[0], s.vDrzwi + T.szczeki[1] * dt * (s.drzwi < 1 ? 1 : 0));
    s.drzwi += s.vDrzwi * dt;
    if (s.drzwi >= 1) { s.drzwi = 1; s.vDrzwi = 0; } else if (s.drzwi < 0) { s.drzwi = 0; s.vDrzwi = 0; }
  } else [s.drzwi, s.vDrzwi] = rusz(s.drzwi, s.vDrzwi, cel, T.szczeki[0] * 0.8, T.szczeki[1], dt);
  if (s.drzwi > 1) { s.drzwi = 1; s.vDrzwi = 0; }      // puszczony hamulec tuż przed zatrzaskiem: rozpęd i tak je dobije
  if (s.vDrzwi === 0 && Math.abs(v0) > 0.05) { s.drganie = Math.min(1.6, s.drganie + 0.3 + Math.abs(v0)); if (s.drzwi === 1) s.wstrzas = Math.max(s.wstrzas, 0.8); }

  // gaz: do tyłu tylko przy otwartych szczękach, w ruchu zostaje jałowy
  const doTylu = praca && !s.hamulec && s.drzwi < 0.06 ? gaz : 0, zamkniete = s.drzwi > T.wsteczPrzy, doPrzodu = praca && chceWstecz && zamkniete ? 1 : 0;
  s.ciag = dazy(s.ciag, doTylu, doTylu > s.ciag ? T.gazNarasta : T.gazGasnie, dt);
  s.wstecz = dazy(s.wstecz, doPrzodu, doPrzodu ? 9 : 10, dt);
  s.moc = dazy(s.moc, s.dopalacz && doTylu > 0.5 ? 1 : 0, s.dopalacz ? 7 : 3.5, dt);
  if (s.ciag < 1e-4) s.ciag = 0;
  if (s.wstecz < 1e-4) s.wstecz = 0;
  const komora = s.czolo > 0 ? 0.24 + 0.76 * Math.max(s.ciag, s.wstecz) + 0.4 * s.moc : 0;
  s.komora = dazy(s.komora, komora, komora > s.komora ? 4 : 2.6, dt);

  const c0 = Math.min(1, s.ciag * 1.3), klin = T.klinPostoj + (T.klinCiag - T.klinPostoj) * c0 + (T.klinDopalacz - T.klinCiag) * s.moc;
  [s.iglica, s.vIglica] = rusz(s.iglica, s.vIglica, klin + (T.klinHamowanie - klin) * s.drzwi, T.klin[0], T.klin[1], dt);

  const praca01 = Math.max(s.ciag + 0.6 * s.moc, s.wstecz);
  s.fazaCewek = (s.fazaCewek + dt * (s.czolo > 0 ? 0.4 + 3.6 * praca01 : 0)) % 1024;
  s.fazaGazu = (s.fazaGazu + dt * (0.8 + 14 * s.ciag + 7 * s.moc + 12 * s.wstecz)) % 1024;
  krokPlomienia(s, doTylu, doPrzodu > 0, dt);
  s.wirnik = (s.wirnik + dt * (s.czolo * 2.5 + 16 * s.komora)) % (2 * Math.PI);
  s.sruba += s.vDrzwi * dt * 9;           // koła zębate piast idą razem ze szczękami
  s.fazaDrgania += dt * 62;
  s.drganie = dazy(s.drganie, 0, 5, dt);

  const c = s.ciag, w = s.wstecz, m = s.moc, Z = s.zar, k = clamp(s.komora), g = (i, x) => grzej(Z, i, x, dt, TEMPO);
  g(1, 0.25 * k + 0.45 * k * k + 0.16 * m);
  g(2, clamp(0.2 * k + 0.62 * Math.max(c, w) + 0.2 * m));
  g(3, clamp(0.12 * k + 0.62 * Math.max(c, w) + 0.24 * m));
  g(4, 0.3 * c + 0.4 * w + 0.3 * m);
  g(5, 0.05 * c + 0.8 * w);
  g(6, 0.1 * c + 0.86 * w + 0.1 * m);
  g(7, 0.6 * Math.max(c, w) + 0.32 * m);
  return s;
}
/** Udział pełnej siły hamowania (jak `silaHamowania` gondoli). */
export const silaSzczek = (s) => (s.hamulec ? 0.25 + 0.3 * s.drzwi + 0.45 * s.wstecz : 0);
