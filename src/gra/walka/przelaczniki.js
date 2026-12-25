// NOWA GRA — PRZEŁĄCZNIKI W GRZE WALKI (czyste: definicje wpisów rejestru `src/gra/przelaczniki.js`, panel F2).
//
// Zasięgi broni pod 3D (zadanie użytkownika 2026-12-14): mnożnik zasięgu dział (działa, bateria, wiązki), mnożnik zasięgu
// rakiet i tryb prędkości pocisków. Liczą się w RDZENIU (`walka/bronie.js`: `nastawyWalki`, `lotBroni`) — moduł walki
// wysyła rozkaz `nastawyWalki` (worker z najbliższym krokiem, lustro od razu). Tryb na żywo: zmiana nie kompiluje nic,
// pociski w locie lecą dalej z parametrami ze strzału. Domyślne przełączników = `NASTAWY_GRY` (rdzeń bez rozkazu — ×1).
import { NASTAWY_GRY, OPCJE_ZASIEGU, PREDKOSC_POCISKOW, bronOkretu, nastawyWalki } from '../../okrety-szkielet/walka/bronie.js';
import { ATLAS_GNIAZDA } from '../../okrety-szkielet/walka/gniazda.js';

const etykietaMnoznika = (k) => `×${String(k).replace('.', ',')}`;
/** Zasięg broni po mnożniku, zaokrąglony (do opisu opcji). */
const zasiegPo = (id, k) => Math.round(bronOkretu(id).zasieg * k);

export const PRZELACZNIK_ZASIEGU_DZIAL = Object.freeze({
  id: 'zasiegDzial',
  nazwa: 'Zasięg dział',
  krotko: 'zasięg dział',
  opis: `Mnożnik zasięgu dział, baterii głównej i wiązek. Przy ×1 Tempest ma ${zasiegPo(ATLAS_GNIAZDA.duze.bron, 1)} j., a Yamato Capital ${zasiegPo(ATLAS_GNIAZDA.bateria.bron, 1)} j. Przy domyślnym ×4 mają odpowiednio ${zasiegPo(ATLAS_GNIAZDA.duze.bron, 4)} i ${zasiegPo(ATLAS_GNIAZDA.bateria.bron, 4)} j.`,
  opcje: Object.freeze(OPCJE_ZASIEGU.dziala.map((k) => Object.freeze({ wartosc: k, etykieta: k === 1 ? '×1 dawny' : etykietaMnoznika(k) }))),
  domyslna: NASTAWY_GRY.zasiegDzial,
  tryb: 'naZywo'
});

export const PRZELACZNIK_ZASIEGU_RAKIET = Object.freeze({
  id: 'zasiegRakiet',
  nazwa: 'Zasięg rakiet',
  krotko: 'zasięg rakiet',
  opis: `Mnożnik zasięgu rakiet (karta × k; czas lotu rakiety rośnie z zasięgiem, prędkość zostaje). ×1 — ${zasiegPo('missile_rack', 1)} j., ×1,5 — ${zasiegPo('missile_rack', 1.5)} j., ×2 — ${zasiegPo('missile_rack', 2)} j., ×3 (domyślny) — ${zasiegPo('missile_rack', 3)} j.`,
  // ×1 rakiet to NIE dawny lot: czas lotu liczy się z zasięgu karty (6,6 s), dawny lot ucinał się po stałych 9 s
  opcje: Object.freeze(OPCJE_ZASIEGU.rakiety.map((k) => Object.freeze({ wartosc: k, etykieta: etykietaMnoznika(k) }))),
  domyslna: NASTAWY_GRY.zasiegRakiet,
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
  domyslna: NASTAWY_GRY.predkosc,
  tryb: 'naZywo'
});

/**
 * Obrona punktowa (CIWS na małych gniazdach — `walka/obronaPunktowa.js`): kto ma ją włączoną — porównanie walki z PD i bez
 * (prośba sesji prowadzącej 2026-12-15). Na żywo: rozkaz `obronaPunktowa` do rdzenia; przeżywa reset (F9).
 */
export const PRZELACZNIK_OBRONY_PUNKTOWEJ = Object.freeze({
  id: 'obronaPunktowa',
  nazwa: 'Obrona punktowa',
  krotko: 'PD',
  opis: 'CIWS okrętów same zestrzeliwują rakiety i myśliwce wroga w zasięgu. „Wszyscy” (domyślnie) — Atlas i pozostałe okręty; „tylko Atlas”, „bez Atlasa” (wrogowie i neutralni) albo wyłączona — do porównania walki.',
  opcje: Object.freeze([
    Object.freeze({ wartosc: 'wszyscy', etykieta: 'wszyscy' }),
    Object.freeze({ wartosc: 'gracz', etykieta: 'tylko Atlas' }),
    Object.freeze({ wartosc: 'wrogowie', etykieta: 'bez Atlasa' }),
    Object.freeze({ wartosc: 'wyl', etykieta: 'wyłączona' })
  ]),
  domyslna: 'wszyscy',
  tryb: 'naZywo'
});

/**
 * Wygląd CIWS (prośba użytkownika 2026-12-15: „ciws to taki minigun — trzeba to dopieścić”): odmiany smug i wylotu
 * (`WYGLAD_CIWS` w `src/3d/weapons/recipes.js`). Na żywo: barwa i smuga w konfiguracji pocisku WeaponFx (bez pipeline'u).
 */
export const PRZELACZNIK_WYGLADU_CIWS = Object.freeze({
  id: 'wygladCiws',
  nazwa: 'Wygląd CIWS',
  krotko: 'CIWS',
  opis: 'Smugi działek obrony punktowej: „złote smugi” (domyślnie) — złote kreski średniej długości; „strumień” — długie pomarańczowe smugi zlewające się w ciągły strumień; „białe iskry” — krótkie biało-gorące kreski i mocniejszy błysk u wylotu.',
  opcje: Object.freeze([
    Object.freeze({ wartosc: 'zloty', etykieta: 'złote smugi' }),
    Object.freeze({ wartosc: 'strumien', etykieta: 'strumień' }),
    Object.freeze({ wartosc: 'iskry', etykieta: 'białe iskry' })
  ]),
  domyslna: 'zloty',
  tryb: 'naZywo'
});

/**
 * Efekty dział ciężkich (prośba użytkownika 2026-12-22: pociski Yamato i Valkyrie „praktycznie niewidoczne”, efekty „zbyt
 * subtelne”, a wcześniejsze były „napackane”). Nastawy `NASTAWY_DZIAL` w `src/3d/weapons/dzialaCiezkie.js`, na żywo.
 */
export const PRZELACZNIK_DZIAL_CIEZKICH = Object.freeze({
  id: 'dzialaCiezkie',
  nazwa: 'Działa ciężkie',
  krotko: 'działa ciężkie',
  opis: 'Wystrzał, ślad po pocisku i rozbicie Yamato, Valkyrie, Deimosa, Grota i Rozpruwacza: „mocne” (domyślnie) — pełny rozmiar; „umiarkowane” — ta sama scena mniejsza i ciemniejsza; „dotychczasowe” — wygląd sprzed zmiany, bez śladu po pocisku.',
  opcje: Object.freeze([
    Object.freeze({ wartosc: 'mocne', etykieta: 'mocne' }),
    Object.freeze({ wartosc: 'umiarkowane', etykieta: 'umiarkowane' }),
    Object.freeze({ wartosc: 'dotychczasowe', etykieta: 'dotychczasowe' })
  ]),
  domyslna: 'mocne',
  tryb: 'naZywo'
});

/**
 * Energia i amunicja (użytkownik 2026-12-25: Terra Nova „będzie miała większe reaktory - po to, żeby używać broni energetycznej”,
 * a jej rakiety „nie mają limitu amunicji”). Porównanie walki z zasobami i bez; czeka na ocenę użytkownika.
 */
export const PRZELACZNIK_ZASOBOW = Object.freeze({
  id: 'energiaAmunicja',
  nazwa: 'Energia i amunicja',
  krotko: 'energia',
  opis: 'Lasery, plazma, rakiety energetyczne i superbronie biorą energię z reaktora, a zwykłe rakiety i torpedy mają policzone salwy (nowe daje dok). Działa balistyczne strzelają bez ograniczeń. „bez ograniczeń”: jak dawniej, wszystko strzela bez końca.',
  opcje: Object.freeze([
    Object.freeze({ wartosc: true, etykieta: 'z reaktora i magazynu' }),
    Object.freeze({ wartosc: false, etykieta: 'bez ograniczeń' })
  ]),
  domyslna: NASTAWY_GRY.zasoby,
  tryb: 'naZywo'
});

/** Przełączniki walki: pole nastaw rdzenia → wpis. */
export const PRZELACZNIKI_WALKI = Object.freeze([
  Object.freeze({ pole: 'zasiegDzial', wpis: PRZELACZNIK_ZASIEGU_DZIAL }),
  Object.freeze({ pole: 'zasiegRakiet', wpis: PRZELACZNIK_ZASIEGU_RAKIET }),
  Object.freeze({ pole: 'predkosc', wpis: PRZELACZNIK_PREDKOSCI_POCISKOW }),
  Object.freeze({ pole: 'zasoby', wpis: PRZELACZNIK_ZASOBOW })
]);

/**
 * Rejestruje przełączniki walki (rejestr `ctx.przelaczniki` albo null) i zwraca nastawy startowe. `zastosuj(nastawy)` —
 * po każdej zmianie na żywo (pełne nastawy po zmianie jednego pola).
 */
export function zarejestrujPrzelacznikiWalki(R, zastosuj) {
  let n = NASTAWY_GRY;
  if (!R || typeof R.dodaj !== 'function') return n;
  const zmiana = (pole) => (v) => { n = nastawyWalki({ ...n, [pole]: v }, n); zastosuj(n); };
  const start = {};
  for (const { pole, wpis } of PRZELACZNIKI_WALKI) {
    start[pole] = R.ma?.(wpis.id) ? R.wartosc(wpis.id) : R.dodaj({ ...wpis, przyZmianie: zmiana(pole) });
  }
  n = nastawyWalki(start, NASTAWY_GRY);
  return n;
}
