// ============================================================
// NOWA GRA — MODUŁ TARCZ (tarcze okrętów w 3D dookoła całego okrętu). Kontrakt haków: `src/gra/moduly.js`; reguła
// obszaru `.claude/rules/tarcze.md`, § „Nowa gra: tarcze 3D”.
//
// KLEJ STRONY: rozkaz `tarcze(wl)` do rdzenia (przełącznik w grze „Tarcze”, panel F2) i obraz pól z lustra (`ok.tarcza`,
// zdarzenia trafień pola z migawki walki) — `obraz.js` (pula `ShieldPool3D` w Core3D). Stan tarcz, blokowanie
// ostrzału, przebicie i odbudowę liczy RDZEŃ w workerze (`src/okrety-szkielet/tarcze/`, wpięcie w `walka/walka.js`).
// Hak narzędzi `window.__gra.tarcze`: stan(), ustaw(wl) (przez rejestr przełączników), strojenie (obraz, na żywo).
// ============================================================
import { ObrazTarcz } from './obraz.js';
import { PRZELACZNIK_TARCZ } from './przelaczniki.js';
import { TARCZE_3D_STROJENIE } from '../../3d/shield/shieldPool3D.js';

const S = { obraz: null, wl: true };

export const modulTarcz = {
  nazwa: 'tarcze',

  async start(ctx) {
    const zastosuj = (v) => { S.wl = v !== 'wyl'; ctx.F.tarcze(S.wl); };
    const R = ctx.przelaczniki;
    try { zastosuj(R && typeof R.dodaj === 'function' ? R.dodaj({ ...PRZELACZNIK_TARCZ, przyZmianie: zastosuj }) : PRZELACZNIK_TARCZ.domyslna); }
    catch (e) { ctx.zglos?.(`tarcze: przełącznik — ${e?.stack || e}`); zastosuj(PRZELACZNIK_TARCZ.domyslna); }
    S.obraz = new ObrazTarcz(ctx);
    S.obraz.start();
    ctx.F.naZmianeOkretow.push(() => S.obraz?.synchronizuj());
  },

  poKrokuFizyki() { S.obraz?.poKroku(); },

  przedRenderem(ctx, t) { S.obraz?.klatka(t.dtGry); },

  hak(ctx) {
    return {
      stan: () => S.obraz ? S.obraz.stan() : null,
      /** Tarcze wł. / wył. jak z panelu przełączników (zapis i panel); bez rejestru — rozkazem. */
      ustaw(wl) {
        const R = ctx.przelaczniki, v = wl ? 'wl' : 'wyl';
        if (R?.ma?.(PRZELACZNIK_TARCZ.id)) R.ustaw(PRZELACZNIK_TARCZ.id, v); else { S.wl = !!wl; ctx.F.tarcze(S.wl); }
        return S.wl;
      },
      /** Obraz pól wł. / wył. (pomiar kosztu GPU na tej samej klatce; rdzeń i blokowanie bez zmian). */
      widoczne(wl) { if (S.obraz) S.obraz.pokaz = !!wl; return !!wl; },
      /** Stres obrazu (pomiar GPU przy pełnej puli): sztuczne trafienia tylko w obrazie w `n` okrętów z tarczą; 0 — wył. */
      stres(n = 12) { if (S.obraz) S.obraz.stres = Math.max(0, n | 0); return S.obraz ? S.obraz.stres : 0; },
      strojenie: TARCZE_3D_STROJENIE
    };
  }
};
