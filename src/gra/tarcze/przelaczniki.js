// NOWA GRA — PRZEŁĄCZNIK W GRZE TARCZ (czysty: definicja wpisu rejestru `src/gra/przelaczniki.js`, panel F2).
// „Tarcze”: włączone / wyłączone, na żywo (rozkaz `tarcze` rdzenia — pola gasną z animacją gaszenia i wstają rozruchem),
// domyślnie włączone — użytkownik porównuje walkę z tarczami i bez.
export const PRZELACZNIK_TARCZ = Object.freeze({
  id: 'tarcze',
  nazwa: 'Tarcze',
  krotko: 'tarcze',
  opis: 'Pola siłowe okrętów (Atlas, Bellator, Iron Skull): zatrzymują pociski, rakiety i wiązki; kadłuby przez nie przechodzą. Wyłączone — trafienia od razu niszczą płyty.',
  opcje: Object.freeze([
    Object.freeze({ wartosc: 'wl', etykieta: 'włączone' }),
    Object.freeze({ wartosc: 'wyl', etykieta: 'wyłączone' })
  ]),
  domyslna: 'wl',
  tryb: 'naZywo'
});
