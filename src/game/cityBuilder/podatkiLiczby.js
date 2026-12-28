// City builder — PODATKI, LICZBY: stawki, zarobki, siła reakcji ludzi i firm, ulgi, opłaty, pomoc przy bankructwie. Wszystko do
// strojenia w jednym miejscu; działanie — nagłówek `podatkiMiasta.js`. Czysty JS, bez three, DOM i Math.random.
const z = Object.freeze;

/**
 * Grupy podatników. Patrycjusze i roboty ŚPIĄ, dopóki nie ma ich w mieście: bez suwaka, wiersza i skutków. Stawka robotów to kredyty od
 * pracującego robota na miesiąc, pozostałych — procent. Rozbicie na poziomy zabudowy mają tylko firmy (`Z_POZIOMAMI`);
 * mieszkaniec zarabia według wartości miejsca, w którym mieszka.
 */
export const GRUPY = z(['mieszkancy', 'patrycjusze', 'handel', 'przemysl', 'roboty']);
export const NAZWY_GRUP = z({ mieszkancy: 'Mieszkańcy', patrycjusze: 'Patrycjusze', handel: 'Handel i biura', przemysl: 'Przemysł', roboty: 'Roboty' });
export const Z_POZIOMAMI = z(['handel', 'przemysl']);
/** Grupa firmy z typu strefy. */
export const GRUPA_TYPU = z({ handlowa: 'handel', biurowa: 'handel', przemyslowa: 'przemysl' });

export const PODATKI = z({
  wersja: 1, poziomy: 4,
  /** Stawka [%]: zakres, krok suwaka i zwykła, przy której nikt się nie cieszy ani nie złości. */
  stawka: z({ min: 0, max: 20, krok: 0.5, zwykla: 10 }),
  /** Podatek od robota [kr na miesiąc]; przy `max` firmy nie używają robotów wcale, przy 0 — ilu się da. */
  robot: z({ min: 0, max: 60, krok: 2, zwykla: 20 }),
  /** Ile etatów zajmuje robot (tyle co `GRUPY.roboty.naEtaty` w `gospodarkaGrupy.js`, pilnuje test); firma płaci od nich zwykły podatek. */
  etatyRobota: 2,
  /** Patrycjusz: majątek [kr na miesiąc] × (od `przyZerze` przy wartości miejsca 0 do `przyStu` przy 100); reaguje `mocniej` × niż człowiek. */
  patrycjusz: z({ majatek: 400, przyZerze: 0.6, przyStu: 1.4, mocniej: 1.5 }),
  /** Od czego liczy się procent [kr na miesiąc] według poziomu zabudowy 1–4: obrót na obsadzony etat. */
  podstawa: z({ handel: z([90, 120, 160, 210]), przemysl: z([120, 150, 190, 250]) }),
  /**
   * Zarobek pracującego [kr na miesiąc] z wartości miejsca domu (0–100): `zwykly` przy `wartosc` (średnia w płaskim mieście: 43 bez parków, 47 z parkiem i sklepami),
   * `zaPunkt` za każdy punkt różnicy. Dobrane tak, żeby oba płaskie miasta miały po ok. 26 minutach zysk bliski temu, jaki dawał zarobek z poziomu domu.
   */
  zarobek: z({ zwykly: 88, wartosc: 47, zaPunkt: 1.2 }),
  /** Bezrobotny płaci taką część tego, co pracujący z tego samego domu. Dzieci i starsi nie płacą. */
  bezPracy: 0.25,

  /** Jak szybko miasto przyzwyczaja się do nowej stawki, ulgi albo opłaty [s czasu gry]. */
  tau: 60,
  /** Zadowolenie: punkty za punkt procentowy poniżej zwykłej, powyżej do `prog`, powyżej `prog`. */
  zadowolenie: z({ nizej: 1, wyzej: 1.5, prog: 13, mocno: 3.5 }),
  /** Chętni na statek: mnożnik rośnie o `nizej` i spada o `wyzej` za punkt procentowy (najmniej `min`). */
  chetni: z({ nizej: 0.04, wyzej: 0.07, min: 0.2 }),
  /** Etaty: do stawki `od` firmy zatrudniają wszystkich, przy najwyższej tylko `przyMax` części; `naKrok` — zwolnień na sekundę w mieście. */
  etaty: z({ od: 12, przyMax: 0.5, naKrok: 12 }),
  /** Rozbudowa: strefa firm odkłada `czas` s na wyższy poziom; tempo ×: przy 0%, przy zwykłej, przy najwyższej stawce. */
  rozbudowa: z({ czas: 60, przyZerze: 2, przyMax: 0.1 }),

  /**
   * ULGI: `osadnicy` — przez `miesiecy` od przylotu bez podatku, więcej chętnych (`chetni` ×); `bezrobotni` — nie płacą
   * (`pkt` każdemu domowi, `pktBezPracy` domowi bez żadnej pracy); `zaklady` — nowe i przebudowane firmy bez podatku przez
   * `miesiecy`, resztę firm cieszy jak stawka niższa o `jakStawka`.
   */
  ulgi: z({
    osadnicy: z({ miesiecy: 3, chetni: 1.25 }),
    bezrobotni: z({ pkt: 1, pktBezPracy: 10 }),
    zaklady: z({ miesiecy: 4, jakStawka: 3 })
  }),
  /** Opłata za przelot: kr od osadnika, mnożnik chętnych. */
  przelot: z({ kr: 15, chetni: 0.8 }),
  /** Danina kryzysowa: kr od dorosłego mieszkańca domu, punkty zadowolenia zaraz po niej, zanik złości [s], przerwa do następnej [miesiące]. */
  danina: z({ kr: 40, pkt: -14, tau: 180, przerwa: 8 }),
  /** Renoma po pomocy Terra Novy (pierwsze bankructwo) spada o tyle punktów; kwoty — `BUDZET.pomoc`. */
  pomocRenoma: 25,
  /** Historia: ile miesięcy pamięta. */
  historia: 24
});

/** Decyzje włączane w panelu: ulgi i opłata za przelot. */
export const DECYZJE = z(['osadnicy', 'bezrobotni', 'zaklady', 'przelot']);
const m = (n) => `${n} ${n === 1 ? 'miesiąc' : n < 5 ? 'miesiące' : 'miesięcy'}`;
export const OPISY_DECYZJI = z({
  osadnicy: z({ nazwa: 'Ulga dla nowych osadników', opis: `Przez ${m(PODATKI.ulgi.osadnicy.miesiecy)} od przylotu nie płacą podatku.`, skutek: 'Więcej chętnych na statek.' }),
  bezrobotni: z({ nazwa: 'Ulga dla bezrobotnych', opis: 'Kto nie ma pracy, nie płaci.', skutek: 'Brak pracy mniej złości mieszkańców.' }),
  zaklady: z({ nazwa: 'Ulga dla nowych zakładów', opis: `Nowa albo przebudowana firma nie płaci przez ${m(PODATKI.ulgi.zaklady.miesiecy)}.`, skutek: 'Firmy szybciej się rozbudowują.' }),
  przelot: z({ nazwa: 'Opłata za przelot', opis: `Każdy osadnik płaci ${PODATKI.przelot.kr} kr za miejsce na statku.`, skutek: 'Mniej chętnych na statek.' })
});
