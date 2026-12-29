// TEMPERATURA POSZYCIA przy wejściu w atmosferę (czysty moduł): blacha nagrzewa się w sekundę, a stygnie ok. 6 s, więc żarzy się
// jeszcze, gdy ognia już nie ma. Ten sam przebieg dla płyt kadłuba (`ogien.js`) i dla dorobionych klap hamulcowych.
export const GRZEJE = 1.1, STYGNIE = 0.17;      // [1/s]

/** Ogień z migawki lotu 0…1. Bramka `zar` jest w `aerodynamika.js`, w prawie pustym powietrzu gaśnie do zera. */
export const ogienZLotu = s => s.zar * Math.min(1, Math.max(0, s.q / 600));

/** Następna temperatura 0…1 po `dt` [s], gdy ogień ma siłę `cel`. Wynik nie zależy od długości kroku. */
export const krokZaru = (temp, cel, dt) => temp + (cel - temp) * (1 - Math.exp(-dt * (cel > temp ? GRZEJE : STYGNIE)));
