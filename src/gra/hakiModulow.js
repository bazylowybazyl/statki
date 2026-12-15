// ============================================================
// NOWA GRA — WYWOŁANIA HAKÓW MODUŁÓW (czyste: bez three, DOM i bez importu samych modułów — test `graModuly`).
// Kontrakt modułu i lista: `src/gra/moduly.js`.
// ============================================================

/** Start modułów po kolei (każdy może czekać na swoje zasoby); błąd modułu nie zatrzymuje gry. */
export async function startModulow(moduly, ctx) {
  for (const m of moduly) {
    if (typeof m.start !== 'function') continue;
    try { await m.start(ctx); } catch (e) { ctx.zglos?.(`Moduł ${m.nazwa}: start — ${e?.stack || e}`); }
  }
}

/**
 * Hak bez wyniku (`przedKrokiem`, `poKrokuFizyki`, `poKamerze`, `poRenderze`) — bez alokacji, błąd modułu zgłaszany.
 * `czasy` (Float64Array o długości listy, opcjonalnie): ms każdego modułu DOKŁADANE (nakładka wydajności — P; bez niej
 * null i zero wywołań zegara).
 */
export function hakModulow(moduly, nazwa, ctx, arg, czasy = null) {
  for (let i = 0; i < moduly.length; i++) {
    const f = moduly[i][nazwa];
    if (typeof f !== 'function') continue;
    const t0 = czasy !== null ? performance.now() : 0;
    try { f.call(moduly[i], ctx, arg); } catch (e) { ctx.zglos?.(`Moduł ${moduly[i].nazwa}: ${nazwa} — ${e?.stack || e}`); }
    if (czasy !== null) czasy[i] += performance.now() - t0;
  }
}

/** Akcja wejścia: pierwszy moduł, który ją obsłuży (true), kończy. */
export function akcjaModulow(moduly, id, ctx) {
  for (let i = 0; i < moduly.length; i++) {
    const m = moduly[i];
    if (typeof m.akcja !== 'function') continue;
    try { if (m.akcja(id, ctx) === true) return true; } catch (e) { ctx.zglos?.(`Moduł ${m.nazwa}: akcja ${id} — ${e?.stack || e}`); }
  }
  return false;
}

/** Zdarzenie myszy na kanwie: true, gdy któryś moduł je zużył. */
export function wskaznikModulow(moduly, typ, e, ctx) {
  for (let i = 0; i < moduly.length; i++) {
    const m = moduly[i];
    if (typeof m.wskaznik !== 'function') continue;
    try { if (m.wskaznik(typ, e, ctx) === true) return true; } catch (er) { ctx.zglos?.(`Moduł ${m.nazwa}: wskaźnik — ${er?.stack || er}`); }
  }
  return false;
}

/** Dopiski modułów do linii stanu HUD (wołane najwyżej tak często, jak odświeża się HUD). */
export function linieHudModulow(moduly, ctx) {
  let t = '';
  for (let i = 0; i < moduly.length; i++) {
    const m = moduly[i];
    if (typeof m.liniaHud !== 'function') continue;
    let s = '';
    try { s = m.liniaHud(ctx) || ''; } catch { s = ''; }
    if (s) t += (t ? ' · ' : '') + s;
  }
  return t;
}

/** Haki narzędzi modułów pod `hak.<nazwa>`. */
export function hakiNarzedziModulow(moduly, hak, ctx) {
  for (const m of moduly) {
    if (typeof m.hak !== 'function') continue;
    try { hak[m.nazwa] = m.hak(ctx); } catch (e) { ctx.zglos?.(`Moduł ${m.nazwa}: hak — ${e?.stack || e}`); }
  }
}
