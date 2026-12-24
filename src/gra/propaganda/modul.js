// ============================================================
// NOWA GRA — MODUŁ PROPAGANDY: ekrany wbudowane w ring Planety 21 (reguła `propaganda`). Kontrakt haków: `src/gra/moduly.js`.
//
// KLEJ STRONY: przełącznik w grze „Ekrany na ringu” (`przeladuj`) → układ ciągów z orbity i montażu stoczni → obraz
// `src/3d/propaganda/propaganda3D.js` (import dynamiczny: wyłączone ekrany nic nie wczytują). Na liście `MODULY_GRY` stoi
// PO module stoczni, bo bierze z niego ring, i po module toru, z którego bierze arkusze ekranów; bez ringu (każdy inny start) moduł nic nie robi. Wieże z telebimem i hologramy stawia dziś tylko demo (`dema/propaganda.js`).
// TOR SZYBKIEGO RUCHU: arkusze z zestawu toru dostają ten sam obraz haseł (`ukladToru.js`, `ekranyToru.js`, wczytywane tylko z torem). Co klatkę
// klej podaje drogę okrętu na platformie z TEJ klatki obrazu, a rozmyciu ruchu pudła pasów z jadącą treścią.
// CZOŁA MIAST toru (Brama, Klif): `ukladCzol.js`, `ekranyCzol.js`; napisy stoją z miastem, klej podaje tylko, kiedy je widać.
// Hak narzędzi `window.__gra.propaganda`: stan(), reakcja({ typ, okret?, s? } | null), frakcja(id), tor().
// ============================================================
import { modulStoczni } from '../stocznia/modul.js';
import { UkladCiagow } from '../../game/propaganda/ukladCiagow.js';
import { rozwiniecie21 } from '../../game/ringStocznia/dzielnice21.js';
import { MODELE_SZKIELETU } from '../../okrety-szkielet/modele.js';

export const PRZELACZNIK_PROPAGANDY = Object.freeze({
  id: 'ekranyRingu', nazwa: 'Ekrany na ringu', krotko: 'ekrany', opis: 'Hasła, widoki i flota na ścianach kanału, nawisie, pałacach, bramach i wieżowcach ringu Terra Novy, a z włączonym torem także na Bramie, zejściu, Akwedukcie, Klifie i w tunelu.',
  opcje: Object.freeze([{ wartosc: 'wl', etykieta: 'Włączone' }, { wartosc: 'wyl', etykieta: 'Wyłączone' }]), domyslna: 'wl', tryb: 'przeladuj'
});

/** Arkusz ekranu z zestawu toru (`tor21.js`, pole `ekrany`) jako same liczby: brzegi wzdłuż czytania, dół i góra w osiach części toru. */
export function arkuszToru({ id, strona, u, siatka, przesla }) {
  const p = siatka.pos, y = [0, 0], z = [Infinity, -Infinity];
  for (let i = 0; i < p.length; i += 3) { if (p[i + 2] < z[0]) { z[0] = p[i + 2]; y[0] = p[i + 1]; } if (p[i + 2] > z[1]) { z[1] = p[i + 2]; y[1] = p[i + 1]; } }
  return { id, strona, u, y, z, przesla };
}

/** Arkusz na czole miasta: cała siatka, bo łuk Bramy i belka Klifu są wygięte. */
export const arkuszCzola = ({ czolo, nazwa, przesloCzola, siatka }) => ({ czolo, nazwa, przeslo: przesloCzola, pos: siatka.pos, uv: siatka.uv, idx: siatka.idx });

export const modulPropagandy = {
  nazwa: 'propaganda',
  prop: null, tor: null, czola: null,

  async start(ctx) {
    this.prop = this.tor = this.czola = null; const orbita = modulStoczni.uklad?.droga?.orbita, wybor = ctx.przelaczniki?.dodaj?.(PRZELACZNIK_PROPAGANDY) ?? 'wyl'; if (!orbita || wybor !== 'wl') return;
    const [{ Propaganda3D }, { wczytajDzielnice21 }] = await Promise.all([import('../../3d/propaganda/propaganda3D.js'), import('../../3d/ringStocznia/daneDzielnic21.js')]);
    const { domy, mapa } = await wczytajDzielnice21(); mapa.dispose(); const montaz = modulStoczni.uklad.droga.montaz, tor = await this._ekranyToru(ctx), uklad = new UkladCiagow({ orbita, plan: rozwiniecie21(orbita), montaz, domy });
    const p = new Propaganda3D({ core: ctx.Core3D, slonce: modulStoczni.obraz.U.slonce, nosniki: false }).dodajCiagi({ srodek: modulStoczni.uklad.srodekRingu, orbita, uklad, dach: () => modulStoczni.obraz?.tunel?.visible !== false,
      ...(tor && { toru: tor.pasy, czola: tor.czola, ukryte: () => ctx.tor.podMiastem(), okret: MODELE_SZKIELETU[ctx.fiz?.gracz?.d?.klucz]?.nazwa ?? '' }) });
    await p.wczytaj('/assets/propaganda/'); p.start(); p.gotowe.catch((e) => ctx.zglos?.(`Moduł propaganda: rozgrzewka — ${e?.stack || e}`)); this.prop = p;
    if (tor) { this.tor = tor.pasy; this.czola = tor.czola; this.pudla = false; p.gotowe.then(() => ctx.tor.obraz.pokazEkrany(false), () => { /* zostają zgaszone arkusze toru */ }); }
  },
  async _ekranyToru(ctx) {
    const O = ctx.tor?.obraz; if (!O?.ekrany.length) return null;
    const [{ UkladToru }, { EkranyToru }, { UkladCzol }, { EkranyCzol }, { TASMA }] = await Promise.all([import('../../game/propaganda/ukladToru.js'), import('../../3d/propaganda/ekranyToru.js'), import('../../game/propaganda/ukladCzol.js'), import('../../3d/propaganda/ekranyCzol.js'), import('../../3d/propaganda/tasma.js')]);
    this.widok = { odkryty: false, tunel: 0, zasieg: 0 };
    const { trasa } = ctx.tor, srodek = modulStoczni.uklad.srodekRingu, czola = new UkladCzol({ o: trasa.o, arkusze: O.ekrany.filter((e) => e.czolo).map(arkuszCzola), tasma: TASMA });
    return { pasy: new EkranyToru({ uklad: new UkladToru({ trasa, arkusze: O.ekrany.filter((e) => !e.czolo).map(arkuszToru) }), srodek }), czola: czola.czola.length ? new EkranyCzol({ uklad: czola, srodek }) : null };
  },
  poKamerze(ctx, t) {
    const E = this.tor, O = ctx.tor?.obraz; if (!E?.grupa || !O) return;
    if (!this.pudla && ctx.rozmycieRuchu) { this.pudla = true; ctx.rozmycieRuchu.bryly.add((R, _, q) => { if (E.widac) E.uklad.pudla(R, E.srodek, q.cam); }); }
    const { o } = ctx.tor.trasa, S = E.srodek, st = ctx.fiz.torStan, p = st?.trzyma ? ctx.okr3d.obrazGracza()?.rama.pos : null, oko = O.rozklad.oko, W = this.widok; let s = null;
    if (p) { s = (o.kat - Math.atan2(ctx.u.Y + p[1] - S.y, ctx.u.X + p[0] - S.x)) * o.r; s += o.obwod * Math.round((ctx.tor.trasa.sRingu(st.s) - s) / o.obwod); }
    E.uklad.ruch(s, p ? st.v : 0, t.dtGry);
    // te same warunki, co przęsła w `rozklad21.js`: tunel widać z wnętrza i przez portal, z rampy tylko blisko, a z głębi tunelu nie widać odkrytego toru
    W.tunel = oko.wTunelu || oko.portal ? Infinity : oko.naRampie ? 16000 : 0; W.odkryty = !oko.naRampie && !(oko.wTunelu && oko.s > ctx.tor.trasa.sB + 90000); W.zasieg = O.rozklad.progi.b * .95;
    const jest = O.stan.widoczny && this.prop.rozgrzane; E.klatka(oko.s, jest ? W : null); this.czola?.klatka(ctx.Core3D.cameraPersp.position, jest && !oko.wTunelu && !oko.naRampie);
  },
  hak() {
    const m = this;
    return { stan: () => (m.prop ? { ...m.prop.ciagi.stan } : null), reakcja: (r) => m.prop?.reakcja(r), frakcja: (id) => m.prop?.ustawFrakcjeCiagow(id), tor: () => m.tor };
  }
};
