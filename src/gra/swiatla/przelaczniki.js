// ============================================================
// NOWA GRA — PRZEŁĄCZNIKI ŚWIATEŁ OKRĘTÓW (moduł czysty; rejestr `src/gra/przelaczniki.js`, panel F2).
// ============================================================

/** Przełącznik modułu światła, pod którym stoją te światła, i jego wartość „jak dawniej”. */
export const PRZELACZNIK_ZASADY = Object.freeze({ id: 'swiatloZrodla', dawne: 'dawne' });
/** Czy światła okrętów świecą przy tym stanie rejestru (bez wpisu — tak). */
export const wlaczoneWRejestrze = (R) => !(R?.ma?.(PRZELACZNIK_ZASADY.id) && String(R.wartosc(PRZELACZNIK_ZASADY.id)) === PRZELACZNIK_ZASADY.dawne);

/** Czeka na wybór użytkownika: jak mocno widać snop w pustej przestrzeni. Po decyzji wartość staje się stałą, wpis znika. */
export const PRZELACZNIK_SNOPOW = Object.freeze({
  id: 'snopySwiatel', nazwa: 'Snopy reflektorów', krotko: 'snopy',
  opis: 'Jak mocno widać światło reflektorów w pustej przestrzeni. Delikatne: ledwie zarysowany snop, mocniejszy w dymie, w powietrzu i w kanale ringu. Wyraźne: snop widać z daleka także w próżni.',
  opcje: [{ wartosc: 'delikatne', etykieta: 'delikatne' }, { wartosc: 'wyrazne', etykieta: 'wyraźne' }],
  domyslna: 'delikatne', tryb: 'naZywo'
});
export const SILA_SNOPOW = Object.freeze({ delikatne: 1, wyrazne: 1.8 });

export const PRZELACZNIK_KADLUBA = Object.freeze({
  id: 'lampyKadluba', nazwa: 'Oświetlenie kadłuba', krotko: 'lampy',
  opis: 'Lampy kierunkowe oświetlają skrzydła Terra Novy, pokłady Marsa i nadbudówkę Atlasa. W cieniu planety słabiej świecą okna i białe świetlówki.',
  opcje: [{ wartosc: 'obecne', etykieta: 'obecne' }, { wartosc: 'kierunkowe', etykieta: 'kierunkowe' }],
  domyslna: 'obecne', tryb: 'naZywo'
});
