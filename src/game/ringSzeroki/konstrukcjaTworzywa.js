// TWORZYWA KONSTRUKCJI RINGU (czyste): numer → barwa liniowa i kod powierzchni, wspólne dla siatek, wypieku światła i materiału gry.
/** Numery 0…30; 31 zajmują części wież z portu z własną barwą (`konstrukcjaPula.js`). */
export const T = Object.freeze({ PORC: 0, PORC_G: 1, PORC_C: 2, GRANAT: 3, GRAFIT: 4, ZLOTO: 5, RURA: 6, CHLODNICA: 7, BATERIA: 8, GALERIA: 9, POKLAD: 10, STAL: 11, LAMPA: 12, CIEPLA: 13, CICHA: 14, TECH: 15, MIEDZ: 16, WIRNIK: 17, METAL: 18, DROBNA: 19, ROBOCZA: 20, STRUMIEN: 21, IMPULS: 22, ISKRA: 23 });
/** Kody: 1 porcelana, 2 granat i stal, 3 złoto i miedź, 4 rury, 5 chłodnice, 6 ogniwa, 7 okna sterowni, 8 pokład, 9 ściana maszynowni, 13 metal maszyn, od 10 światła. */
export const TWORZYWA = Object.freeze([[[.655, .595, .505], 1], [[.735, .685, .6], 1], [[.47, .425, .36], 1], [[.06, .095, .165], 2], [[.052, .061, .078], 2], [[.80, .56, .25], 3], [[.185, .15, .115], 4], [[.05, .062, .082], 5], [[.015, .043, .125], 6], [[.05, .068, .1], 7], [[.3, .275, .235], 8], [[.2, .215, .235], 2],
  [[1, .62, .28], 10], [[1, .56, .2], 11], [[1, .6, .26], 12], [[.15, .158, .172], 9], [[.66, .33, .175], 3], [[.4, .335, .265], 13], [[.335, .345, .36], 13], [[1, .84, .6], 11], [[1, .8, .56], 11], [[.1, .62, .8], 11], [[.16, .8, 1], 11], [[.5, .85, 1], 11]]);
/** Wartość dla szczegółowości: ostatnia powtarza się dalej. */
export const wyb = (det, ...w) => w[Math.min(det, w.length - 1)];
