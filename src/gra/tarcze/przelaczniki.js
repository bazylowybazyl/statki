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

// „Wygląd tarcz”: jak w starej grze (symulacja płytek dawnej puli na polu 3D) / uproszczony (stan płytki ze wzoru) — na żywo,
// obie pule są rozgrzane (decyzja użytkownika 2026-12-15: „tak przenieś” — dawny wygląd domyślnie, uproszczony do porównania).
export const PRZELACZNIK_WYGLADU_TARCZ = Object.freeze({
  id: 'tarczeWyglad',
  nazwa: 'Wygląd tarcz',
  krotko: 'wygląd tarcz',
  opis: 'Jak w starej grze: płytki uginają się, żarzą i falują, pęknięcie kruszy pole, iskry ślizgają się po polu, pancerz pod trafieniem świeci. Uproszczony: lżejszy wygląd z poprzedniej wersji.',
  opcje: Object.freeze([
    Object.freeze({ wartosc: 'dawny', etykieta: 'jak w starej grze' }),
    Object.freeze({ wartosc: 'uproszczony', etykieta: 'uproszczony' })
  ]),
  domyslna: 'dawny',
  tryb: 'naZywo'
});
