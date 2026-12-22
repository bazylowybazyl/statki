// ============================================================
// NOWA GRA — MODUŁ PROPAGANDY: ekrany wbudowane w ring Planety 21 (reguła `propaganda`). Kontrakt haków: `src/gra/moduly.js`.
//
// KLEJ STRONY: przełącznik w grze „Ekrany na ringu” (`przeladuj`) → układ ciągów z orbity i montażu stoczni → obraz
// `src/3d/propaganda/propaganda3D.js` (import dynamiczny: wyłączone ekrany nic nie wczytują). Na liście `MODULY_GRY` stoi
// PO module stoczni, bo bierze z niego ring; bez ringu Planety 21 (każdy inny start) moduł nic nie robi. Wieże z telebimem i hologramy stawia dziś tylko demo (`dema/propaganda.js`).
// Hak narzędzi `window.__gra.propaganda`: stan(), reakcja({ typ, okret?, s? } | null), frakcja(id).
// ============================================================
import { modulStoczni } from '../stocznia/modul.js';
import { UkladCiagow } from '../../game/propaganda/ukladCiagow.js';
import { rozwiniecie21 } from '../../game/ringStocznia/dzielnice21.js';

export const PRZELACZNIK_PROPAGANDY = Object.freeze({
  id: 'ekranyRingu', nazwa: 'Ekrany na ringu', krotko: 'ekrany', opis: 'Hasła, widoki i flota na ścianach kanału, nawisie, pałacach, bramach i wieżowcach ringu Planety 21.',
  opcje: Object.freeze([{ wartosc: 'wl', etykieta: 'Włączone' }, { wartosc: 'wyl', etykieta: 'Wyłączone' }]), domyslna: 'wl', tryb: 'przeladuj'
});

export const modulPropagandy = {
  nazwa: 'propaganda',
  prop: null,

  async start(ctx) {
    this.prop = null; const orbita = modulStoczni.uklad?.droga?.orbita, wybor = ctx.przelaczniki?.dodaj?.(PRZELACZNIK_PROPAGANDY) ?? 'wyl'; if (!orbita || wybor !== 'wl') return;
    const [{ Propaganda3D }, { wczytajDzielnice21 }] = await Promise.all([import('../../3d/propaganda/propaganda3D.js'), import('../../3d/ringStocznia/daneDzielnic21.js')]);
    const { domy, mapa } = await wczytajDzielnice21(); mapa.dispose(); const montaz = modulStoczni.uklad.droga.montaz, uklad = new UkladCiagow({ orbita, plan: rozwiniecie21(orbita), montaz, domy });
    const p = new Propaganda3D({ core: ctx.Core3D, slonce: modulStoczni.obraz.U.slonce, nosniki: false }).dodajCiagi({ srodek: modulStoczni.uklad.srodekRingu, orbita, uklad, dach: () => modulStoczni.obraz?.tunel?.visible !== false });
    await p.wczytaj('/assets/propaganda/'); p.start(); p.gotowe.catch((e) => ctx.zglos?.(`Moduł propaganda: rozgrzewka — ${e?.stack || e}`)); this.prop = p;
  },
  hak() {
    const m = this;
    return { stan: () => (m.prop ? { ...m.prop.ciagi.stan } : null), reakcja: (r) => m.prop?.reakcja(r), frakcja: (id) => m.prop?.ustawFrakcjeCiagow(id) };
  }
};
