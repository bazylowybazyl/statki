// Wymiary nośników [m], wspólne z modelami z Blendera (scripts/blender/propaganda/nosniki.py) — moduł czysty.
export const EKRAN = Object.freeze({ szer: 800, wys: 450, dol: 440, promien: 1700, lico: 0, raster: 800 / 1024, wysokosc: 1120 });
export const PROJEKTOR = Object.freeze({ soczewka: 76, promienSoczewki: 52, srodekHologramu: 660, promienObreczy: 640, wysokosc: 170 });
/** Progi szczegółu: wysokość nośnika na ekranie [px CSS] dla poziomu 0 i 1. */
export const PROGI = Object.freeze({ blisko: 210, srednio: 62, histereza: .1 });
