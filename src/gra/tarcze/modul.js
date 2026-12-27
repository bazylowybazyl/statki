// ============================================================
// NOWA GRA — MODUŁ TARCZ (tarcze okrętów w 3D dookoła całego okrętu). Kontrakt haków: `src/gra/moduly.js`; reguła
// obszaru `.claude/rules/tarcze.md`, § „Nowa gra: tarcze 3D”.
//
// Rozkaz tarcze(wl, mocne) włącza wzmocnione pole. Klawisz V steruje postawą. Obraz pól z lustra
// (`ok.tarcza`, zdarzenia trafień pola z migawki walki) — `obraz.js`. Stan tarcz, blokowanie ostrzału, przebicie,
// odbudowę i postawę liczy RDZEŃ w workerze (`src/okrety-szkielet/tarcze/`, wpięcie w `walka/walka.js`).
// Hak narzędzi `window.__gra.tarcze`: stan(), ustaw(wl, mocne), postawa(wl), wyglad(v), strojenie / dawne (obraz, na żywo).
// ============================================================
import { ObrazTarcz, TARCZE_DAWNE } from './obraz.js';
import { TARCZE_GRY } from './przelaczniki.js';
import { TARCZE_3D_STROJENIE } from '../../3d/shield/shieldPool3D.js';

const S = { obraz: null, wl: true, postawa: false, wyglad: 'dawny' };

export const modulTarcz = {
  nazwa: 'tarcze',

  async start(ctx) {
    ctx.F.tarcze(true, TARCZE_GRY.wzmocnione);
    S.obraz = new ObrazTarcz(ctx);
    S.obraz.ustawWyglad(TARCZE_GRY.wyglad);
    S.obraz.start();
    ctx.F.naZmianeOkretow.push(() => S.obraz?.synchronizuj());
  },

  akcja(id, ctx) {
    if (id !== 'tarcze.postawa') return false;
    S.postawa = !S.postawa;
    ctx.F.postawaTarcz?.(S.postawa);
    return true;
  },

  poKrokuFizyki() { S.obraz?.poKroku(); },

  przedRenderem(ctx, t) { S.obraz?.klatka(t.dtGry, t.cam); },

  liniaHud(ctx) {
    // zamiar (V) z flagi sceny; pole pokazane i wolniejszy lot tylko z żywym polem poza skokiem (lustro: `T.pokaz`)
    const fiz = ctx.fiz;
    if (!fiz?.postawaTarcz) return '';
    return fiz.gracz?.tarcza?.pokaz ? 'TRYB TARCZE (V): pole twardsze i widoczne, lot × 0,4' : 'TRYB TARCZE — czeka na pole';
  },

  hak(ctx) {
    return {
      stan: () => S.obraz ? S.obraz.stan() : null,
      ustaw(wl, mocne = TARCZE_GRY.wzmocnione) {
        S.wl = !!wl; ctx.F.tarcze(S.wl, mocne);
        return S.wl;
      },
      /** Tryb TARCZE gracza wł. / wył. (jak klawisz V). */
      postawa(wl) { S.postawa = !!wl; ctx.F.postawaTarcz?.(S.postawa); return S.postawa; },
      wyglad(v) {
        S.wyglad = v; S.obraz?.ustawWyglad(v);
        return S.wyglad;
      },
      /** Rozbicie kadru (narzędzia): ukryj warstwy wyglądu dawnego `{ plytki, iskry, poswiata, czasza, dist }` (true — ukryta). */
      warstwy(o = {}) { if (S.obraz) Object.assign(S.obraz.ukryj, o); return S.obraz ? { ...S.obraz.ukryj } : null; },
      /** Obraz pól wł. / wył. (pomiar kosztu GPU na tej samej klatce; rdzeń i blokowanie bez zmian). */
      widoczne(wl) { if (S.obraz) S.obraz.pokaz = !!wl; return !!wl; },
      /** Stres obrazu (pomiar GPU przy pełnej puli): sztuczne trafienia tylko w obrazie w `n` okrętów z tarczą; 0 — wył. */
      stres(n = 12, naSek = 0, ciezkie = false) {
        if (S.obraz) { S.obraz.stres = Math.max(0, n | 0); S.obraz.stresNaSek = Math.max(0, +naSek || 0); S.obraz.stresCiezkie = !!ciezkie; }
        return S.obraz ? S.obraz.stres : 0;
      },
      /** Pęknięcie tylko w obrazie `n` tarcz naraz (pomiar GPU; rdzeń bez zmian). */
      pekniecieObrazu(n = 12) { return S.obraz ? S.obraz.pekniecieObrazu(n) : 0; },
      strojenie: TARCZE_3D_STROJENIE,
      dawne: TARCZE_DAWNE
    };
  }
};
