// Skan orbitalny X. Czas gry w sekundach, współrzędne okrętu i środka w układzie gry, kierunki na globie w scenie.
// Przód impulsu to równoleżnik. Tej samej szerokości używają odkrycie, fala w świecie i oba rzuty półkul.
import { MIEJSCA_PLANET } from '../../data/miejscaPlanet.js';
import { KRES, osieGlobu } from '../../game/planeta21/uklad.js';
import { kierunekMapy } from '../../game/olbrzymy/doba.js';
import { ZYCIE_WYNIKU } from './skaner.js';

export const CZAS_SKANU = 4;
export const CZAS_ODCZYTU = 1.6;
const CZAS_SIATKI = 1, PASY = 12;
const D = Math.PI / 180;
const TYP = {
  ruiny: 'Ruiny', przemysl: 'Przemysł', surowiec: 'Surowiec', miasto: 'Miasto', handel: 'Stacja handlowa', burza: 'Wir atmosferyczny',
  wrak: 'Wrak okrętu', sos: 'Sygnał SOS', baza: 'Baza wojskowa', bateria: 'Bateria obrony planetarnej',
  badania: 'Opuszczona placówka badawcza', schron: 'Podziemny schron', przekaznik: 'Ukryty przekaźnik', sonda: 'Sonda atmosferyczna'
};

// Ta sama orientacja co na mapie układu. Olbrzymy mają własne osie i fazę doby w k.bazaMapy.
const osie = new Float64Array(9);
osieGlobu(0, 0, osie);
const ZWYKLA = { bazaMapy: [-osie[6], -osie[7], -osie[8], osie[3], osie[4], osie[5], osie[0], osie[1], osie[2]] };

/** Od granicy lotu planetarnego do granicy bliskości z wymiany terenu (dwa promienie nad powierzchnią). */
export function naOrbicie(k, g) {
  if (!k || !g || g.dead || g.isWreck) return false;
  const x = g.x - k.x, y = g.y - k.y, z = g.z || 0, d2 = x * x + y * y + z * z;
  return d2 >= (k.R + k.atm) ** 2 && d2 < 9 * k.R * k.R;
}

function niskaOrbita(k, g) {
  return (g.x - k.x) ** 2 + (g.y - k.y) ** 2 + (g.z || 0) ** 2 <= (k.R + KRES) ** 2;
}

function ujawnij(p, k) {
  p.typ = p.zrodlo.typ;
  p.nazwa = p.zrodlo.nazwa;
  p.opis = p.typ === 'ruiny' && k.wyglad !== 'dawne' ? 'Ruiny · Żniwiarze' : TYP[p.typ];
  p.podpis = p.opis + ' · ' + p.nazwa;
}

export function rozpocznijSkanPlanety(k, g, czas, poprzedni = null) {
  if (!naOrbicie(k, g) || !MIEJSCA_PLANET[k.id]) return null;
  const mapa = k.bazaMapy ? k : ZWYKLA, wiersze = [0, 0];
  const zakres = 'Niska orbita ' + k.atm / 1000 + '–' + KRES / 1000 + ' km';
  const punkty = MIEJSCA_PLANET[k.id].map(zrodlo => {
    const { E, N } = zrodlo;
    const lat = N * D, lon = (E + 180) * D, polkula = E < 0 ? 0 : 1;
    const p = {
      zrodlo, typ: 'sygnal', nazwa: 'Nieznany sygnał', opis: zakres, podpis: 'Nieznany sygnał', polkula,
      gx: 0, gy: 0, naEkranie: false, dx: 0, dy: 0, odl: 0,
      kierunek: kierunekMapy(mapa, lon, lat),
      // Rzut ortograficzny, środki widoków na 90° W i 90° E.
      x: Math.sin((E + (polkula ? -90 : 90)) * D) * Math.cos(lat), y: -Math.sin(lat),
      od: (90 - N) / 180 * CZAS_SKANU, pam: { k: 0 }
    };
    if (!zrodlo.tajny || (poprzedni?.k === k && poprzedni.punkty.some(q => q.zrodlo === zrodlo && q.typ !== 'sygnal'))) ujawnij(p, k);
    return p;
  }).sort((a, b) => a.od - b.od);
  for (let i = 0; i < punkty.length; i++) {
    const p = punkty[i];
    p.nr = String(i + 1).padStart(2, '0');
    p.wiersz = wiersze[p.polkula]++;
  }
  return { k, R: k.glob || k.R, baza: mapa.bazaMapy, punkty, wiersze: Math.max(...wiersze),
    t0: czas, wiek: 0, postep: 0, odkryte: 0, alfa: 0, tytul: k.nazwa.toUpperCase(),
    slad: Array.from({ length: PASY }, () => ({ od: 0, do: 0, alfa: 0 })), pasy: 0,
    cel: null, nad: null, wskazany: null, czujka: false, odPPM: 0, odczyt: 0, nisko: niskaOrbita(k, g),
    cx: 0, cy: 0, az: 0, gora: false };
}

// Na globie i obu półkulach ten sam ślad. Po dojściu fali do bieguna tył śladu nadal się przesuwa.
function sladFali(s, t) {
  s.pasy = 0;
  if (t >= CZAS_SKANU + CZAS_SIATKI) return;
  let koniec = s.postep * Math.PI;
  for (let i = 0; i < PASY && koniec > 0; i++) {
    const poczatek = Math.PI * Math.max(0, Math.min(1, (t - (i + 1) * CZAS_SIATKI / PASY) / CZAS_SKANU));
    if (poczatek >= koniec) continue;
    const pas = s.slad[s.pasy++];
    pas.od = poczatek; pas.do = koniec;
    const wiek = (i + 0.5) / PASY;
    pas.alfa = 1 - wiek * wiek * (3 - 2 * wiek);
    koniec = poczatek;
  }
}

/** PPM przypina jedno odkryte miejsce. Ponowny wybór zwalnia namiar. */
export function namierzMiejsce(s, p) {
  const i = s.punkty.indexOf(p);
  if (i >= 0 && i < s.odkryte) {
    s.cel = s.cel === p ? null : p;
    s.odczyt = 0;
  }
}

/** Po zgaśnięciu podglądu PPM może przywołać wynik aż do odlotu. Namiar rozpoznaje sygnał bez nowego X. */
export function krokSkanuPlanety(s, g, czas) {
  const t = czas - s.t0, zostalo = CZAS_SKANU + ZYCIE_WYNIKU - t;
  if (t < 0 || !naOrbicie(s.k, g)) return null;
  s.nisko = niskaOrbita(s.k, g);
  if (s.cel?.typ === 'sygnal') {
    s.odczyt = s.nisko ? Math.min(1, s.odczyt + Math.max(0, t - s.wiek) / CZAS_ODCZYTU) : 0;
    if (s.odczyt >= 1) ujawnij(s.cel, s.k);
  }
  s.wiek = t;
  s.alfa = s.czujka ? 1 : Math.max(0, Math.min(1, t * 5, zostalo * 1.5));
  s.postep = Math.min(1, t / CZAS_SKANU);
  sladFali(s, t);
  while (s.odkryte < s.punkty.length && t >= s.punkty[s.odkryte].od) s.odkryte++;
  return s;
}

/** Oko i punkt muszą leżeć po tej samej stronie płaszczyzny stycznej. Tył globu widać tylko w podglądzie. */
export function przedHoryzontem(s, oko, n) {
  return (oko.x - s.k.x) * n[0] + (oko.y + s.k.y) * n[1] + oko.z * n[2] >= s.R;
}
