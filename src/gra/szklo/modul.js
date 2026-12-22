// ============================================================
// NOWA GRA — MODUŁ SZKŁA (klej strony, reguła `szklo`): przełącznik wyglądu szyb i obiekt próbny obok okrętu gracza.
// Sam przepis szkła — `src/3d/szklo/`, szyby okrętów — `src/3d/okretySzkielet/szybyOkretu.js`.
// ============================================================
import { WARIANT_INSTANCJI } from '../../3d/rozgrzewka.js';
import { ustawNastawySzkla } from '../../3d/szklo/szkloTSL.js';
import { modulStoczni } from '../stocznia/modul.js';
import { KLUCZ_PROBY, PRZELACZNIK_SZKLA, PRZELACZNIK_SZKLA_RINGU, WYGLADY_SZKLA, miejsceProby } from './przelaczniki.js';

const oranzerie = () => modulStoczni.obraz?.przesla?.miasto?.szklo ?? null;
const wyglad = (v) => ustawNastawySzkla(WYGLADY_SZKLA[v] || WYGLADY_SZKLA.czyste);

export const modulSzkla = {
  nazwa: 'szklo',
  _czeka: false,

  start(ctx) {
    wyglad(ctx.przelaczniki.dodaj({ ...PRZELACZNIK_SZKLA, przyZmianie: wyglad }));
    // oranżerie ringu: oba materiały rozgrzane na ekranie ładowania, przełącznik podmienia je na żywo
    const ring = (v) => { const o = oranzerie(); if (o) for (const s of o.siatki) s.material = o.materialy[v] || o.materialy.nowe; };
    this.ring = ctx.przelaczniki.dodaj({ ...PRZELACZNIK_SZKLA_RINGU, przyZmianie: ring });
    ctx.Core3D.warmup?.add?.({
      name: 'szkło: drugi wygląd oranżerii', phase: 'loading', ortho: false, objects: () => oranzerie()?.siatki ?? [],
      variant: { apply(s) {
        const o = oranzerie(), m = s.material, przywroc = WARIANT_INSTANCJI.apply(s);
        s.material = m === o.materialy.nowe ? o.materialy.dawne : o.materialy.nowe;
        return () => { s.material = m; przywroc?.(); };
      } }
    });
    this._ustawRing = ring;
    this.obok = ctx.przelaczniki.wartosc('probaSzkla') === 'obok' && !!ctx.fiz.modele[KLUCZ_PROBY];
  },

  /** Próbka stoi w scenie także po „okręty od nowa” (F9): brak na liście → rozkaz dodania. */
  przedKrokiem(ctx) {
    if (this._ustawRing && oranzerie()) { this._ustawRing(ctx.przelaczniki.wartosc('szkloRingu')); this._ustawRing = null; }
    if (!this.obok || this._czeka || !ctx.fiz.gracz) return;
    const L = ctx.fiz.okrety;
    for (let i = 0; i < L.length; i++) if (L[i].d.klucz === KLUCZ_PROBY) return;
    this._czeka = true;
    const g = ctx.fiz.gracz, p = g.model.bodies[0].pos, R = g.model.ramaM.R, o = g.d.obrys;
    Promise.resolve(ctx.F.dodajOkret(KLUCZ_PROBY, { ...miejsceProby(p.x, p.y, p.z, Math.atan2(R[3], R[0]), o.x1 - o.x0, o.y1 - o.y0), strona: 'neutralny' }))
      .catch((e) => { this.obok = false; ctx.zglos?.(`szkło: obiekt próbny — ${e?.message || e}`); })
      .finally(() => { this._czeka = false; });
  },

  hak(ctx) {
    return { ustaw: ustawNastawySzkla, wyglad, proba: () => ctx.fiz.okrety.find((o) => o.d.klucz === KLUCZ_PROBY)?.id ?? null };
  }
};
