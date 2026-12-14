// ============================================================
// NOWA GRA — MODUŁ SŁOŃCA (nowe Słońce i blask — reguła `planety`, § „Nowa gra: Słońce i blask”). Kontrakt haków:
// `src/gra/moduly.js`. Obraz liczy `DirectSun` / `SlonceNowe` (`src/3d/slonce/`) i Core3D — moduł to tylko klej:
// PRZEŁĄCZNIKI W GRZE (panel F2, rejestr `ctx.przelaczniki`): „Słońce” (dawne / nowe), „Blask Słońca” (słaby / średni /
// mocny), „Barwa Słońca” (dzisiejsza / cieplejsza / pomarańczowa) i „Smugi Słońca” (wyłączone / subtelne / mocne), wszystkie na żywo — wpisy `WPISY_PRZELACZNIKOW_SLONCA`; wartość startowa (zapis gracza) działa od pierwszej klatki.
// Bez rejestru — wartości domyślne `SLONCE_DOMYSLNE`.
// Hak narzędzi `window.__gra.slonce`: stan(), ustaw({ wariant, blask, barwa, smugi, bezBlasku }) — wariant, blask, barwa i smugi przez rejestr (jak
// z panelu), `bezBlasku` tylko dla pomiarów (nie wybór gracza).
// ============================================================
import { SLONCE_STAN, ustawSlonce } from '../../3d/slonce/slonceWybory.js';
import { WPISY_PRZELACZNIKOW_SLONCA } from './przelaczniki.js';

const ID = { wariant: 'slonce', blask: 'slonceBlask', barwa: 'slonceBarwa', smugi: 'slonceSmugi' };

export const modulSlonca = {
  nazwa: 'slonce',
  rejestr: null,

  async start(ctx) {
    const R = ctx.przelaczniki;
    this.rejestr = R && typeof R.dodaj === 'function' ? R : null;
    if (!this.rejestr) return;
    try {
      for (const w of WPISY_PRZELACZNIKOW_SLONCA) w.przyZmianie(R.ma?.(w.id) ? R.wartosc(w.id) : R.dodaj(w));
    } catch (e) { ctx.zglos?.(`słońce: przełączniki — ${e?.stack || e}`); }
  },

  hak() {
    const m = this;
    return {
      stan: () => ({ wariant: SLONCE_STAN.wariant, blask: SLONCE_STAN.blask, barwa: SLONCE_STAN.barwa, smugi: SLONCE_STAN.smugi, bezBlasku: SLONCE_STAN.bezBlasku, przelaczniki: !!m.rejestr }),
      ustaw(o = {}) {
        for (const k of ['wariant', 'blask', 'barwa', 'smugi']) {
          if (o[k] === undefined) continue;
          if (m.rejestr?.ma?.(ID[k])) m.rejestr.ustaw(ID[k], o[k]); else ustawSlonce({ [k]: o[k] });
        }
        if (typeof o.bezBlasku === 'boolean') ustawSlonce({ bezBlasku: o.bezBlasku });
        return { wariant: SLONCE_STAN.wariant, blask: SLONCE_STAN.blask, barwa: SLONCE_STAN.barwa, smugi: SLONCE_STAN.smugi, bezBlasku: SLONCE_STAN.bezBlasku };
      }
    };
  }
};
