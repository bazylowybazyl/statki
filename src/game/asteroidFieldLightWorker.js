// src/game/asteroidFieldLightWorker.js
//
// Worker: cień pól pasa (FieldSunOcclusion, asteroidFieldLight.js) poza wątkiem gry — przy skali układu ×10 to ~20 mln
// próbek pola, ~11 s procesora. Kolumny pisze WPROST w sektorach strony (SharedArrayBuffer), tymi samymi wzorami co
// strona, od kąta gracza. Przed nimi, na prośbę strony, lista szczytów pól (AsteroidBeltField.familyPeaks, ~3 s).
// Uruchamia go i kończy BeltWorld.cienWTle (beltWorld.js).
//
// Strona → worker: { start: { fieldArgs, lightConfig, sektory } }, { szczyty: true } — prośba o listę,
//   { wyrwy, wersja } — nowa gęstość pola, { gracz: [x, y] } — świat gry, { kolumny } — te jeszcze raz (policzone sprzed
//   ostatnich wyrw).
// Worker → strona: { szczyty } — położenia [x0, y0, x1, y1, …], { wersja, kolumny } — gotowe, policzone z wyrwami tej wersji.

import { AsteroidBeltField } from './asteroidBeltField.js';
import { FieldSunOcclusion } from './asteroidFieldLight.js';

const PORCJA_MS = 10;
let occ = null;
let wersja = 0;
let gx = NaN;
let gy = NaN;
let liczy = false;

// Następna porcja to nowe zadanie, więc między porcjami dochodzą wiadomości strony (setTimeout czekałby 4 ms).
const { port1, port2 } = new MessageChannel();

self.onmessage = ({ data: d }) => {
  if (d.start) {
    occ = new FieldSunOcclusion(new AsteroidBeltField(d.start.fieldArgs), d.start.lightConfig || {});
    occ.adoptSectors(d.start.sektory).odloz();
  }
  if (d.szczyty) { const szczyty = occ.field.familyPeakPositions(); self.postMessage({ szczyty }, [szczyty.buffer]); }
  if (d.wyrwy) {
    occ.field.setHoles(d.wyrwy);
    wersja = d.wersja;
    occ.odloz([]);
  }
  if (d.kolumny) occ.odloz(d.kolumny);
  if (d.gracz) [gx, gy] = d.gracz;
  if (!liczy) { liczy = true; port2.postMessage(0); }
};

port1.onmessage = () => {
  liczy = !occ.krokOdlozonych(PORCJA_MS, undefined, gx, gy);
  const kolumny = occ.odbierzGotowe();
  if (kolumny.length) self.postMessage({ wersja, kolumny });
  if (liczy) port2.postMessage(0);
};
