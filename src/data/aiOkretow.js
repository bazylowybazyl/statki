// NOWA GRA (krok 5 planu `docs/PLAN-nowa-gra-3d.md`) — TABELA AI OKRĘTÓW: liczby pilota i mózgu NPC w rdzeniu
// (`src/okrety-szkielet/ai/`). Moduł czysty (dane). Prędkości i przyspieszenia lotu NPC NIE są tutaj — pilot jedzie modelem
// lotu gracza (`lot.js`, tabela lotu kadłuba `createDriveTransmission`); tu tylko progi decyzji, wykrywania i ognia.

export const AI_OKRETOW = Object.freeze({
  /** Takt decyzji mózgu w krokach 120 Hz (12 → 10 Hz; `ticksAt120` — liczba kroków fizyki). */
  taktDecyzji120: 12,
  /**
   * WYKRYWANIE (prosty zasięg w rdzeniu, na pozach kroku fizyki): okręt widzi okręt wrogiej strony bliżej niż `wykrycie`
   * [j.] (3D). Gracz w skoku / hipercruise'ie (duch) jest niewidoczny. Docelowo: `SensorSystem` (reguła `ai-gry`).
   */
  wykrycie: 12000,
  /** Wzrok dalej niż broń: wykrycie okrętu = większe z (`wykrycie`, `wzrokNadBronia` × największy zasięg jego żywej broni). */
  wzrokNadBronia: 1.3,
  /** Cel poza wykryciem: mózg pamięta go `pamiec` s (leci na ostatnie miejsce), potem odpuszcza i staje. */
  pamiec: 3,
  /** Ponowny wybór celu co `zmianaCelu[0]` + los × `zmianaCelu[1]` s (najbliższy wrogi w wykryciu). */
  zmianaCelu: Object.freeze([1.5, 0.5]),
  /** Wysokość: środek okrętu `nadCelem` j. nad środkiem celu (wieże pokładowe schodzą lufą najwyżej ~8° pod poziom). */
  nadCelem: 60,
  /** Zygzak na kotwiczonym namiarze (capitalAI: `WEAVE_DIST_BY_CLASS.battleship`, okres 8–14 s, kotwica 6 s). */
  zygzak: Object.freeze({ amp: 220, okres: Object.freeze([8, 6]), kotwicaS: 6 }),
  /**
   * Odstęp od innych okrętów (unik taranu): strefa = promienie obu × `strefaK` + `zapas` [j.], siła — ułamek limitu bojowego,
   * `obejscie` — składowa styczna (× siła) w stronę punktu zamiaru: okręt obchodzi przeszkodę zamiast stanąć przed nią.
   */
  separacja: Object.freeze({ strefaK: 0.75, zapas: 400, sila: 0.8, obejscie: 1 }),
  /**
   * Zasłona namiaru: inny okręt bliżej linii okręt → cel niż jego promień × `zaslonaK` (działa i baterie milkną) albo w
   * strefie wokół punktu trzymania — kotwica namiaru obraca się wokół celu `obrotNamiaru` [rad/s] od przeszkody.
   */
  zaslonaK: 0.8,
  obrotNamiaru: 0.35,
  /**
   * Kule ciał niebieskich (kule automatu napędu, `sc.naped.kule`): strefa = większe z (R + atmosfera, zewnętrzna krawędź płyty
   * ringu `ring`) + `zapas` [j.] (~2 promienie okrętu; bez zapasu tras `rOmin` — start gry stoi 400 j. za `rOmin` Ziemi);
   * okręt w strefie — odpychanie ułamkiem limitu bojowego, punkt zamiaru na brzeg strefy; zamiar ZA kulą — punkt objazdu
   * `objazd` j. za brzegiem strefy (stały zapas: przy Ziemi strefa ma ~57 tys. j. promienia).
   */
  // odpychanie: min(`maksGlebia`, głębokość / `zapas`) × siła × limit bojowy; głębokość liczona z drogą hamowania przy
  // ruchu ku kuli; `bezPamieci` — najbliższy punkt odcinka bliżej środka niż ten ułamek strefy: strona objazdu z pamięci
  kule: Object.freeze({ zapas: 700, sila: 1, objazd: 400, maksGlebia: 2, bezPamieci: 0.2, przekroj: 1000 }),      // `przekroj` [j.]: od takiej wysokości strefa zwęża się jak kula
  /**
   * PRZY RINGU TERRA NOVY (`ai/ring.js`, tylko z kolizjami w ringu): jak daleko przed dziób patrzy okręt [m], luz między kadłubem a ścianą [m],
   * odsuwanie z bliska [m/s], kąt skrętu sprawdzany naprzód [rad]. `miasto` — przekrój, w który AI nie wlatuje: bok od osi kanału (ujemny ku
   * planecie) i wysokość; `przedMiastem` — tyle od niego trzyma się punkt pogoni.
   */
  ring: Object.freeze({ zasieg: 2600, luz: 70, odsuwa: 40, obrot: 0.16, przedMiastem: 260, miasto: Object.freeze({ bokOd: -22100, bokDo: -1540, zOd: -5600, zDo: 5200 }) }),
  /**
   * PILOT (stery jak klawisze gracza): martwa strefa prędkości [j/s], ułamek hamulca tabeli w dolocie, prędkość, od której
   * dziób idzie w kierunku lotu zamiast kursu bojowego [j/s], próg „cofanie dziobem do wroga” [rad], tolerancja kursu dla
   * ciągu głównego [rad], martwa strefa pionu [j/s].
   */
  pilot: Object.freeze({ martwa: 8, hamowanie: 0.5, szybko: 260, cofanie: 2.6, kursCiagu: 0.6, pion: 6 }),
  /**
   * BEZ TARCZY OKRĘT WALCZY DALEJ (decyzja użytkownika 2026-12-17: „uciekanie statków, jak nie mają tarczy, jest nużące”,
   * „wszyscy tylko uciekają, jak im tarcza padnie”): odwrót ma tylko agresja z `odwrot: true` w `AI_AGRESJA` (ostrożny).
   * ODWRÓT NA ODBUDOWĘ TARCZY u ostrożnego: capitalAI
   * `updateCombatPressure` z tarczą okrętu (`ok.tarcza` — tylko przy włączonych tarczach sceny): poniżej `backoffShield`
   * osobowości okręt odchodzi, wraca od `recoverShield` (histereza: zwykły 30% → 70%, agresywny 15% → 50%, ostrożny
   * 45% → 85%). `odwrotKadlub` false — próg KADŁUBA wyłączony: kadłub się nie odbudowuje, więc odwrót z kadłuba nie miałby
   * powrotu (okręt uciekałby i milkł — dawny powód wyłączenia). Bez tarczy (frachtowiec, przełącznik „Tarcze” wył.)
   * odwrotu nie ma — okręt walczy do wraku. Dystans odwrotu: większe z (dystans bojowy × `backoffRangeMul` osobowości,
   * (zasięg dział i baterii celu + promienie) × `odwrotZapas`); w odwrocie okręt widzi cel do dystansu ÷ `odwrotWzrok`
   * (nie gubi go i wraca po odbudowie — przy ×4 zasięg dział Atlasa przekracza zwykły wzrok).
   */
  odwrot: true,
  odwrotKadlub: false,
  odwrotZapas: 1.15,
  odwrotWzrok: 0.85,
  /** Dopalacz w dolocie: cel dalej niż `dopalaczK` × dystans bojowy. */
  dopalaczK: 3,
  /** Ruch wraku AI (okręt przestał działać): brak wygaszania ruchu poligonu — dryfuje z pędem. */
  wrakDryfuje: true,
  /** Rakiety tylko na cel dalej niż [j.] (salwa z bliska trafia własny kadłub). */
  rakietyOd: 1200
});

/**
 * CELNOŚĆ przeciwnika (przełącznik w grze): punkt celowania na kadłubie celu odsunięty o los × `blad` × odległość (w ramie
 * celu, nowy co serię) — cała seria idzie z tą samą poprawką. Wyprzedzenie liczy wieża (`walka.js`).
 */
export const AI_CELNOSC = Object.freeze({
  niska: Object.freeze({ blad: 0.12, etykieta: 'niska' }),
  srednia: Object.freeze({ blad: 0.05, etykieta: 'średnia' }),
  wysoka: Object.freeze({ blad: 0.012, etykieta: 'wysoka' })
});

/**
 * AGRESJA przeciwnika (przełącznik w grze): osobowość mózgu (`AI_PERSONALITIES` z `src/ai/capitalAiTuning.js` — dystans
 * bojowy i pasmo trzymania), odwrót na odbudowę tarczy (`odwrot` — tylko ostrożny; reszta walczy do końca), dyscyplina ognia (seria / przerwa [s]) i rakiety.
 */
export const AI_AGRESJA = Object.freeze({
  niska: Object.freeze({ osobowosc: 'cautious', odwrot: true, seria: 2.5, przerwa: 2.5, rakiety: false, etykieta: 'ostrożny' }),
  srednia: Object.freeze({ osobowosc: 'steady', seria: 3.5, przerwa: 1.5, rakiety: true, etykieta: 'zwykły' }),
  wysoka: Object.freeze({ osobowosc: 'aggressive', seria: 5, przerwa: 0.6, rakiety: true, etykieta: 'agresywny' })
});

export const AI_DOMYSLNE = Object.freeze({ celnosc: 'srednia', agresja: 'srednia' });
