// HUTA — BATERIA TRZECH PIECÓW: ROZKŁAD KROKU 1/60 s NA KLATKI (etap 8 „wydajność 240 Hz”; czysty JS, bez three i DOM).
//
// Krok baterii to SIEDEM JEDNOSTEK (`bateria.js` `stepUnit(u)`): u = 2·i — pierwsza połowa kroku komory i (rozkazy,
// przesyp, początek kroku komory i jej pierwszy podkrok 1/120 s), u = 2·i + 1 — druga połowa (drugi podkrok, żar kupy,
// widok komory, zawór, dok żużla, gaz, komin, sterownik wsadu), u = 6 — linia z całością (gałęzie, dzielenie, magazyn,
// zbiorniki, sterownik baterii, arbiter pasa). Wynik nie zależy od kolejności jednostek (bufory parzystości kroku —
// `bateria.js`), byle połowa „a” komory szła przed jej połową „b”.
//
// HARMONOGRAM (`createStepSpreader`): klatka dokłada czas symulacji do `acc`; obraz przenika parę stanów (krok n − 1, krok n)
// ułamkiem `alpha = acc / DT`. Gdy `acc` dochodzi do DT, krok n + 1 KOŃCZY SIĘ w tej klatce (reszta jednostek, LINIA na końcu,
// potem `finish` — rozkazy dla stanowisk rudy, wizualia kroku, księga) i para stanów obrazu zmienia się dla wszystkich
// podsystemów naraz. W klatkach PRZED końcem kroku liczą się jego jednostki komór — tyle, ile wypada z postępu `acc`
// (`spread` jednostek na DT: przy 240 Hz dwie połowy komór na klatkę, linia w czwartej klatce). Obraz komór nie wyprzedza
// reszty: montaż przenika widok komory zamrożony na końcu kroku (`afterStep`), nie widok liczony w biegu.
//   • klatek więcej niż kroków (120–240 Hz): jednostki komór w klatkach przed końcem kroku, linia w klatce końca;
//   • klatek mniej (≤ 60 Hz): pełne kroki w klatce, jak bez rozkładu (najwyżej `maxSteps` na klatkę);
//   • w klatce, w której krok się skończył, następny krok nie zaczyna się (jego jednostki zmieniałyby widoki przed
//     wysyłką buforów obrazu tej klatki).
// `spread = 0` — bez rozkładu (A/B: same pełne kroki).
// (K2-P) LINIA PRZED KLATKĄ KOŃCA KROKU (`lineEarly`, A/B w biegu przez pole `lineEarly`): w klatkach przed końcem kroku
// liczą się WSZYSTKIE jednostki, także linia (po połowach „b” komór — ta sama kolejność jednostek i rozkazów), w tempie
// `spreadLine` jednostek na DT (12: przy 240 Hz trzy połowy „a”, trzy połowy „b”, linia — po jednej klatce na grupę);
// krok baterii jest wtedy policzony przed klatką końca kroku, a w klatce końca zostaje `finish` (rozkazy, wizualia,
// księga, zamiana pary stanów obrazu). Obraz linii, dzielenia, magazynu i separatora czyta wtedy kopię z końca kroku
// (montaż — `freezeLine`), nie model liczony w biegu.

/** Liczba jednostek kroku: trzy komory × dwie połowy + linia. */
export const JEDNOSTKI = 7;
/** Jednostka linii (zawsze ostatnia — jej widok przenika obraz w biegu). */
export const JEDNOSTKA_LINII = 6;
/**
 * Kolejność jednostek w rozkładzie: najpierw pierwsze połowy trzech komór, potem drugie, linia na końcu — dwie jednostki
 * w klatce to zawsze połowy RÓŻNYCH komór (komora w ciężkiej fazie nie liczy się cała w jednej klatce).
 */
export const KOLEJNOSC_JEDNOSTEK = Object.freeze([0, 2, 4, 1, 3, 5, 6]);

/**
 * Harmonogram rozkładu kroku. `dt` — krok symulacji [s]; `maxSteps` — najwięcej kroków na klatkę (zaległość ponad to
 * przepada, jak dawniej w `advance`); `spread` — jednostek komór na DT postępu (0 — bez rozkładu); `order` — kolejność
 * jednostek. Wynik: { frame(simDt, api), flush(api), acc, alpha, done, steps, stalls, unitsFrame, stepsFrame }.
 * `api`: { canStep() — są przyjścia stanowisk na następny krok; begin() — początek kroku (przyjścia); unit(u); finish() }.
 */
export function createStepSpreader({ dt = 1 / 60, maxSteps = 8, spread = 8, order = KOLEJNOSC_JEDNOSTEK, lineEarly = false, spreadLine = 12 } = {}) {
  const N = order.length;
  const S = {
    acc: 0, alpha: 1, done: 0, steps: 0, stalls: 0, unitsFrame: 0, stepsFrame: 0, lineEarly: !!lineEarly,
    /** Klatka: `simDt` s symulacji; zwraca liczbę kroków skończonych w tej klatce (para stanów obrazu zmieniona, gdy > 0). */
    frame(simDt, api) {
      S.acc += simDt;
      S.unitsFrame = 0;
      S.stepsFrame = 0;
      while (S.acc >= dt && S.stepsFrame < maxSteps) {
        if (S.done === 0 && !api.canStep()) { S.stalls++; break; }
        units(api, N);
        api.finish();
        S.done = 0;
        S.acc -= dt;
        S.stepsFrame++;
        S.steps++;
      }
      if (S.acc > maxSteps * dt) S.acc = maxSteps * dt;
      // rozkład: jednostki komór następnego kroku tylko w klatce bez końca kroku
      if (spread > 0 && S.stepsFrame === 0 && S.acc < dt) {
        const early = S.lineEarly;
        let want = Math.floor((S.acc / dt) * (early ? spreadLine : spread));
        if (want > (early ? N : N - 1)) want = early ? N : N - 1;
        if (want > S.done && (S.done > 0 || api.canStep())) units(api, want);
      }
      S.alpha = S.acc / dt < 1 ? S.acc / dt : 1;
      return S.stepsFrame;
    },
    /** Dokończenie zaczętego kroku poza klatką (kroki API bez zegara): reszta jednostek i `finish`; czas kroku zdjęty z `acc`. */
    flush(api) {
      if (S.done === 0) return 0;
      units(api, N);
      api.finish();
      S.done = 0;
      S.acc = S.acc > dt ? S.acc - dt : 0;
      S.steps++;
      return 1;
    }
  };
  function units(api, upTo) {
    while (S.done < upTo) {
      if (S.done === 0) api.begin();
      api.unit(order[S.done]);
      S.done++;
      S.unitsFrame++;
    }
  }
  return S;
}
