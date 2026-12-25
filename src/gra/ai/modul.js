// ============================================================
// NOWA GRA — MODUŁ AI (krok 5 planu `docs/PLAN-nowa-gra-3d.md`: przeciwnik lata i strzela). Kontrakt haków:
// `src/gra/moduly.js`; reguła obszaru `.claude/rules/ai-gry.md`.
//
// KLEJ STRONY: rozkazy AI do rdzenia (`ctx.F.ai(nazwa, …)` — bez wyniku, z najbliższym krokiem) i odczyt stanu AI
// z lustra (`ok.strona`, `ok.aiStan` z migawki). Pilot, mózg, wybór celu, wykrywanie i ogień NPC liczy rdzeń w workerze
// (`src/okrety-szkielet/ai/`) — tu nic z tego.
// KLAWISZE deweloperskie: F3 — wrogi Bellator z AI przed dziobem (kolejne na zmianę w lewo i w prawo), F1 — AI okrętów
// bojowych strony wroga wł. / wył., G — panel flot obu stron. PRZEŁĄCZNIKI W GRZE (panel F2): „Kukły przy starcie: bierne / z AI”, „Przeciwnik: celność”,
// „Przeciwnik: agresja” — na żywo.
// Hak narzędzi `window.__gra.ai`: stan(), dodaj(model, o), wlacz(id, wl), wszystkie(wl), kukly(wl), ustaw({ celnosc,
// agresja }), strona(id, s), ustawienia(), stats().
// ============================================================
import { PRZELACZNIK_KUKIEL, PRZELACZNIK_CELNOSCI, PRZELACZNIK_AGRESJI, miejscePrzedDziobem, stanOkretowAi, liniaAi } from './stanAi.js';
import { AI_DOMYSLNE } from '../../data/aiOkretow.js';
import { bojowyWrog } from '../../okrety-szkielet/ai/ai.js';
import { panelFlot } from './panelFlot.js';

const S = { ust: { ...AI_DOMYSLNE }, kukly: false, nrWroga: 0, gotowy: false, bazaStrzalow: new Map() };

function wyslijUstawienia(ctx) { ctx.F.ai('ustawienia', { ...S.ust }); }

/** Okręt z AI przed dziobem gracza: odl [j.], bok [j.] (null — na zmianę w lewo i w prawo), dz [j.], strona, ai. */
function dodaj(ctx, model = 'bellator', o = {}) {
  const fiz = ctx.fiz, g = fiz.gracz;
  if (!g || !fiz.modele[model]) return Promise.resolve(null);
  const n = S.nrWroga++;
  const bok = o.bok ?? (n % 2 ? -1 : 1) * Math.ceil(n / 2) * 900;
  const m = miejscePrzedDziobem(g.model.ramaM.R, g.model.ramaM.o, g.d.promien, o.odl ?? 5000, bok, o.dz ?? 0);
  return ctx.F.dodajOkret(model, { ...m, strona: o.strona || 'piraci', ai: o.ai !== false });
}

export const modulAi = {
  nazwa: 'ai',

  async start(ctx) {
    const R = ctx.przelaczniki;
    if (R && typeof R.dodaj === 'function') {
      try {
        const kk = (v) => { S.kukly = v === 'ai'; if (S.gotowy) ctx.F.ai('kukly', S.kukly); };
        const ce = (v) => { S.ust.celnosc = v; if (S.gotowy) wyslijUstawienia(ctx); };
        const ag = (v) => { S.ust.agresja = v; if (S.gotowy) wyslijUstawienia(ctx); };
        kk(R.dodaj({ ...PRZELACZNIK_KUKIEL, przyZmianie: kk }));
        ce(R.dodaj({ ...PRZELACZNIK_CELNOSCI, przyZmianie: ce }));
        ag(R.dodaj({ ...PRZELACZNIK_AGRESJI, przyZmianie: ag }));
      } catch (e) { ctx.zglos?.(`ai: przełączniki — ${e?.stack || e}`); }
    }
    // stan rdzenia (ustawienia i przełącznik kukieł przeżywają reset sceny w workerze)
    wyslijUstawienia(ctx);
    ctx.F.ai('kukly', S.kukly);
    S.gotowy = true;
    if (typeof document !== 'undefined') this.panel = panelFlot(ctx);
  },

  akcja(id, ctx) {
    if (id === 'ai.floty') { this.panel?.przelacz(); return true; }
    if (id === 'interfejs.zamknij' && this.panel?.otwarty) { this.panel.przelacz(false); return true; }
    if (id === 'ai.dodajWroga') { dodaj(ctx, 'bellator'); return true; }
    if (id === 'ai.przelacz') {
      const fiz = ctx.fiz;
      const jest = fiz.okrety.some((ok) => bojowyWrog(ok) && ok.aiStan && ok.aiStan.wl);
      ctx.F.ai('wszystkie', !jest);
      return true;
    }
    return false;
  },

  liniaHud(ctx) {
    if (this.panel?.otwarty) this.panel.liczniki();
    return ctx.fiz ? liniaAi(ctx.fiz) : '';
  },

  hak(ctx) {
    return {
      panel: (wl) => this.panel?.przelacz(wl),
      /** Okręty lustra: id, model, strona, AI, tryb mózgu, id celu, odległość do celu, działający, pozycja (fizyka). */
      stan: () => stanOkretowAi(ctx.fiz),
      /** Okręt przed dziobem gracza: model, { odl, bok, dz, strona ('piraci' | 'tn' | 'neutralny'), ai } → Promise id. */
      dodaj: (model = 'bellator', o = {}) => dodaj(ctx, model, o),
      /** Okręt w miejscu (układ fizyki): { x, y, z, kurs, strona, ai } → Promise id. */
      dodajW: (model, miejsce) => ctx.F.dodajOkret(model, { strona: 'piraci', ai: true, ...miejsce }),
      wlacz: (id, wl = true) => { ctx.F.ai('wlacz', id, !!wl); return true; },
      wszystkie: (wl = true) => { ctx.F.ai('wszystkie', !!wl); return true; },
      kukly: (wl = true) => { S.kukly = !!wl; ctx.F.ai('kukly', S.kukly); return S.kukly; },
      strona: (id, s) => { ctx.F.ai('strona', id, s); return true; },
      /** Ustawienia przeciwnika (narzędzia; panel F2 ma te same przełączniki): { celnosc, agresja }. */
      ustaw: (o = {}) => { if (o.celnosc) S.ust.celnosc = o.celnosc; if (o.agresja) S.ust.agresja = o.agresja; wyslijUstawienia(ctx); return { ...S.ust }; },
      ustawienia: () => ({ ...S.ust, kukly: S.kukly }),
      /** Wystrzały okrętów od `zerujStrzaly()` (id → liczba wylotów; licznik okrętu z migawki AI — `ok.strzalyLicz`). */
      strzaly: () => Object.fromEntries(ctx.fiz.okrety.map((ok) => [ok.id, (ok.strzalyLicz || 0) - (S.bazaStrzalow.get(ok.id) || 0)])),
      zerujStrzaly: () => { S.bazaStrzalow.clear(); for (const ok of ctx.fiz.okrety) S.bazaStrzalow.set(ok.id, ok.strzalyLicz || 0); return true; },
      /** Narzędzia: spust kilku grup broni gracza naraz (cel — z modułu walki: kursor albo `walka.celuj`). */
      ogienGracza: (grupy = [1, 2, 3], trzymaj = true) => { const g = ctx.fiz.gracz; if (!g) return false; for (const gr of grupy) ctx.F.ogien(g.id, gr, !!trzymaj); return true; },
      /** Koszt kroku fizyki (rdzeń, ostatni krok): AI [ms], cały krok [ms], najdłuższy krok. */
      stats: () => { const st = ctx.fiz.stat; return { aiMs: +(st.aiMs || 0).toFixed(3), fizMs: +(st.fizMs || 0).toFixed(3), fizMax: +(st.fizMax || 0).toFixed(2), kroki: st.kroki }; }
    };
  }
};
