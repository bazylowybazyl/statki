// NOWA GRA — PRZEŁĄCZNIKI W GRZE WALKI (czyste: definicje wpisów rejestru `src/gra/przelaczniki.js`, panel F2).
//
// Zasięgi broni pod 3D (zadanie użytkownika 2026-12-14): mnożnik zasięgu dział (działa, bateria, wiązki), mnożnik zasięgu
// rakiet i tryb prędkości pocisków. Liczą się w RDZENIU (`walka/bronie.js`: `nastawyWalki`, `lotBroni`) — moduł walki
// wysyła rozkaz `nastawyWalki` (worker z najbliższym krokiem, lustro od razu). Tryb na żywo: zmiana nie kompiluje nic,
// pociski w locie lecą dalej z parametrami ze strzału.
import { NASTAWY_WALKI, OPCJE_ZASIEGU, PREDKOSC_POCISKOW, bronOkretu, lotBroni, nastawyWalki } from '../../okrety-szkielet/walka/bronie.js';

const etykietaMnoznika = (k) => `×${String(k).replace('.', ',')}`;
/** Zasięg broni po mnożniku, zaokrąglony (do opisu opcji). */
const zasiegPo = (id, k) => Math.round(bronOkretu(id).zasieg * k);

export const PRZELACZNIK_ZASIEGU_DZIAL = Object.freeze({
  id: 'zasiegDzial',
  nazwa: 'Zasięg dział',
  krotko: 'zasięg dział',
  opis: `Mnożnik zasięgu dział, baterii głównej i wiązek (liczby karty z gry 2D × k). ×1 — dawny (Tempest ${zasiegPo('railgun_mk2', 1)} j., Yamato ${zasiegPo('special_yamato_l', 1)} j.); ×2 — Tempest ${zasiegPo('railgun_mk2', 2)} j., Yamato ${zasiegPo('special_yamato_l', 2)} j. (górna krawędź kadru zablokowanego).`,
  opcje: Object.freeze(OPCJE_ZASIEGU.dziala.map((k) => Object.freeze({ wartosc: k, etykieta: k === 1 ? '×1 dawny' : etykietaMnoznika(k) }))),
  domyslna: NASTAWY_WALKI.zasiegDzial,
  tryb: 'naZywo'
});

export const PRZELACZNIK_ZASIEGU_RAKIET = Object.freeze({
  id: 'zasiegRakiet',
  nazwa: 'Zasięg rakiet',
  krotko: 'zasięg rakiet',
  opis: `Mnożnik zasięgu rakiet (karta × k; czas lotu rakiety rośnie z zasięgiem, prędkość zostaje). ×1 — ${zasiegPo('missile_rack', 1)} j., ×1,5 — ${zasiegPo('missile_rack', 1.5)} j., ×2 — ${zasiegPo('missile_rack', 2)} j.`,
  opcje: Object.freeze(OPCJE_ZASIEGU.rakiety.map((k) => Object.freeze({ wartosc: k, etykieta: k === 1 ? '×1 dawny' : etykietaMnoznika(k) }))),
  domyslna: NASTAWY_WALKI.zasiegRakiet,
  tryb: 'naZywo'
});

export const PRZELACZNIK_PREDKOSCI_POCISKOW = Object.freeze({
  id: 'predkoscPociskow',
  nazwa: 'Prędkość pocisków',
  krotko: 'pociski',
  opis: 'Przy większym zasięgu: „rośnie z zasięgiem” — prędkość × mnożnik, czas lotu do końca zasięgu jak dawniej (~0,3 s); „stała” — prędkość z karty, czas lotu rośnie z mnożnikiem (łatwiej uniknąć, trudniej trafić w ruchu).',
  opcje: Object.freeze([
    Object.freeze({ wartosc: PREDKOSC_POCISKOW.Z_ZASIEGIEM, etykieta: 'rośnie z zasięgiem' }),
    Object.freeze({ wartosc: PREDKOSC_POCISKOW.STALA, etykieta: 'stała' })
  ]),
  domyslna: NASTAWY_WALKI.predkosc,
  tryb: 'naZywo'
});

/** Przełączniki walki: pole nastaw rdzenia → wpis. */
export const PRZELACZNIKI_WALKI = Object.freeze([
  Object.freeze({ pole: 'zasiegDzial', wpis: PRZELACZNIK_ZASIEGU_DZIAL }),
  Object.freeze({ pole: 'zasiegRakiet', wpis: PRZELACZNIK_ZASIEGU_RAKIET }),
  Object.freeze({ pole: 'predkosc', wpis: PRZELACZNIK_PREDKOSCI_POCISKOW })
]);

/**
 * Rejestruje przełączniki walki (rejestr `ctx.przelaczniki` albo null) i zwraca nastawy startowe. `zastosuj(nastawy)` —
 * po każdej zmianie na żywo (pełne nastawy po zmianie jednego pola).
 */
export function zarejestrujPrzelacznikiWalki(R, zastosuj) {
  let n = NASTAWY_WALKI;
  if (!R || typeof R.dodaj !== 'function') return n;
  const zmiana = (pole) => (v) => { n = nastawyWalki({ ...n, [pole]: v }, n); zastosuj(n); };
  const start = {};
  for (const { pole, wpis } of PRZELACZNIKI_WALKI) {
    start[pole] = R.ma?.(wpis.id) ? R.wartosc(wpis.id) : R.dodaj({ ...wpis, przyZmianie: zmiana(pole) });
  }
  n = nastawyWalki(start);
  return n;
}

/** Lot broni po nastawach do odczytu strony (grupy broni, kokpit): { zasieg, predkosc, czasLotu } albo null. */
export function lotDoOdczytu(idBroni, nastawy) {
  const B = idBroni ? bronOkretu(idBroni) : null;
  const l = B ? lotBroni(B, nastawy) : null;
  return l ? { zasieg: Math.round(l.zasieg), predkosc: Math.round(l.predkosc), czasLotu: +l.czasLotu.toFixed(2) } : null;
}
