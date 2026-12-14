// ============================================================
// NOWA GRA — MODUŁ STOCZNI RINGU Z KLOCKÓW (próba układu stoczni orbitalnej przy ringu Ziemi, 2026-12-14). Kontrakt haków:
// `src/gra/moduly.js`.
//
// KLEJ STRONY: przełącznik w grze „Stocznia ringu — klocki (próba układu)” (`stanStoczni.js`, `przeladuj`, domyślnie
// wyłączony; opcje A / A2 / B — warianty układu, `wariantStoczni`). Wyłączony — moduł nic nie buduje i nie wczytuje obrazu (gra jak bez niego). Włączony — przy starcie:
// okręty na starcie z lustra fizyki (gracz i kukły — łuk zaczyna się za nimi) → czysty układ
// `src/game/ringStocznia/ukladStoczni.js` → obraz `src/3d/ringStocznia/klockiStoczni3D.js` (import dynamiczny; wpis
// rozgrzewki przed `Core3D.warmup.flush`). Bez kolizji (świadoma decyzja na etap makiety).
// Hak narzędzi `window.__gra.stocznia`: stan() — łuk, wymiary, punkty (wloty, doki, wąwóz), liczby obrazu; pokaz(wl).
// ============================================================
import { PRZELACZNIK_STOCZNI, wejscieStoczni, wariantStoczni } from './stanStoczni.js';
import { ukladStoczni } from '../../game/ringStocznia/ukladStoczni.js';

export const modulStoczni = {
  nazwa: 'stocznia',
  wlaczona: false,
  wariant: null,
  uklad: null,
  obraz: null,

  async start(ctx) {
    const R = ctx.przelaczniki;
    if (!R || typeof R.dodaj !== 'function') return;
    this.wariant = wariantStoczni(R.ma?.(PRZELACZNIK_STOCZNI.id) ? R.wartosc(PRZELACZNIK_STOCZNI.id) : R.dodaj(PRZELACZNIK_STOCZNI));
    this.wlaczona = !!this.wariant;
    if (!this.wlaczona) return;
    // okręty na starcie (scena = początek fizyki + fizyka); gracz pierwszy
    const omin = [];
    const fiz = ctx.fiz, u = ctx.u;
    for (const ok of [fiz?.gracz, ...(fiz?.kukly || [])]) {
      const b = ok?.model?.bodies?.[0];
      if (!b) continue;
      omin.push({ x: u.X + b.pos.x, y: u.Y + b.pos.y, r: ok.d?.promien || 1000 });
    }
    const we = wejscieStoczni(ctx.uklad, omin, this.wariant);
    if (!we) { ctx.zglos?.('stocznia: brak ringu Ziemi'); return; }
    this.uklad = ukladStoczni(we);
    if (!this.uklad.n) { ctx.zglos?.('stocznia: brak wolnego łuku przy starcie'); return; }
    const { KlockiStoczni3D } = await import('../../3d/ringStocznia/klockiStoczni3D.js');
    this.obraz = new KlockiStoczni3D(this.uklad, { kierunekSlonca: ctx.okr3d?.kierunekSlonca || null });
    if (!this.obraz.dodaj()) ctx.zglos?.('stocznia: obraz nie wstał (Core3D bez sceny)');
  },

  hak() {
    const m = this;
    return {
      stan: () => {
        const u = m.uklad;
        return {
          wlaczona: m.wlaczona, wariant: m.wariant, n: u ? u.n : 0, luk: u ? u.luk : null, okno: u ? u.okno : null, wymiary: u ? u.wymiary : null,
          przekroj: u ? u.przekroj : null, punkty: u ? u.punkty : null, komorki: u ? u.komorki : null,
          poczatek: u ? u.poczatek : null, srodekRingu: u ? u.srodekRingu : null, rim: u ? u.rim : null,
          obraz: m.obraz ? { ...m.obraz.stats } : null
        };
      },
      pokaz: (wl = true, ktora = null) => (m.obraz ? m.obraz.pokaz(wl, ktora) : false)
    };
  }
};
