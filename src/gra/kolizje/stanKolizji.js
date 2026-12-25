// NOWA GRA — KOLIZJE W RINGU TERRA NOVY: przełącznik w grze i opisy dla narzędzi (moduł czysty: bez three, DOM i okna). Klej strony: `modul.js`,
// reguła `kolizje-ringu`, umowa: docs/nowa-gra/KONTRAKT-kolizje-ringu.md.
import { TYP_RINGU, ZD_RINGU } from '../../okrety-szkielet/ring/stan.js';

/**
 * TYMCZASOWY: czeka na ocenę użytkownika w grze (jak mocno okręt się rozbija, czy zwykły lot przy burcie nie jest za karą). Potem ściany i ruch
 * zostają twarde na stałe, a wpis, dawne pole Palma Nova (`bryly.bin`, mury w `lot.js`) i droga „wyłączone” znikają.
 */
export const PRZELACZNIK_KOLIZJI = Object.freeze({
  id: 'kolizjeRingu', nazwa: 'Kolizje w ringu', krotko: 'kolizje ringu', tryb: 'naZywo', domyslna: 'wlaczone',
  opis: 'Ściany ringu Terra Novy, dworce, tor, domy i statki w kanale są twarde: wolne otarcie ślizga się bez śladu, szybkie uderzenie gniecie kadłub. Pociski i rakiety giną na ścianach, okręty z AI je omijają, a małe statki ustępują z drogi. Wyłączone: przez wszystko można przelecieć, jak dotąd.',
  opcje: Object.freeze([Object.freeze({ wartosc: 'wlaczone', etykieta: 'włączone' }), Object.freeze({ wartosc: 'wylaczone', etykieta: 'wyłączone' })])
});
/** Rejestruje przełącznik przy pierwszym pytaniu: pyta o niego i ruch w ringu, i moduł ścian. Bez rejestru (testy, dema) kolizje są włączone. */
export function kolizjeWlaczone(R) {
  if (!R?.dodaj) return true; const id = PRZELACZNIK_KOLIZJI.id; return (R.ma?.(id) ? R.wartosc(id) : R.dodaj(PRZELACZNIK_KOLIZJI)) !== 'wylaczone';
}

const TYPY = Object.freeze(Object.fromEntries(Object.entries(TYP_RINGU).map(([k, v]) => [v, k.toLowerCase()])));

/** Zdarzenie `i` z `fiz.zdarzeniaRingu` → obiekt dla narzędzi. */
export function opisZdarzenia(Z, i, czas) {
  const o = i * ZD_RINGU, q = (k) => Math.round(Z[o + k] * 10) / 10;
  return { czas: Math.round(czas * 100) / 100, rodzaj: TYPY[Z[o + 1]] ?? Z[o + 1], okret: Z[o + 2], x: q(3), y: q(4), z: q(5), n: [Z[o + 6], Z[o + 7], Z[o + 8]].map((v) => Math.round(v * 100) / 100), zblizanie: q(12), poslizg: q(13) };
}
