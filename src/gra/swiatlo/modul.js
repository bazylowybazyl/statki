// ============================================================
// NOWA GRA — MODUŁ ŚWIATŁA OKRĘTÓW (cień ciał niebieskich na okrętach i wygląd kadłuba; zadanie 2026-12-14).
// Kontrakt haków: `src/gra/moduly.js`; obraz: `src/3d/slonce/cienCial.js` (cień kul, poświata planety — liczy go
// Core3D co render przy `jedenSwiat`) i `src/3d/okretySzkielet/swiatloKadluba.js` (hak modelu światła płyt, wież, belek).
// Moduł to klej: dane ciał z mapy układu (atmosfera → barwa zachodu i grubość powietrza, albedo poświaty) i przełączniki.
// PRZEŁĄCZNIKI W GRZE (panel F2, na żywo): „Cień planet” (włączony / wyłączony), „Kadłub” (nowy / dawny wygląd),
// „Światło Słońca” (prawdziwy kierunek 3D / 30° / 49°), „Światło tylko ze źródeł” (nowe / dawne — ring i okręty, `ZRODLA.nowe`).
// Hak narzędzi `window.__gra.swiatlo`: stan(), ustaw({ cien, kadlub, nastawy, pole }), widocznosc(x, y, z) (scena),
// widocznoscFizyki(x, y, z) (układ fizyki).
// ============================================================
import { CIEN_CIAL, STAN_CIENIA, barwaZachodu, luminancjaCpu, ustawCienCial, ustawDaneCial, widocznoscSloncaCpu } from '../../3d/slonce/cienCial.js';
import { ustawSwiatloKadluba } from '../../3d/okretySzkielet/swiatloKadluba.js';
import { statSwiatelWlasnych, SWIATLA_WLASNE } from '../../3d/okretySzkielet/swiatlaWlasne.js';
import { PLYTY_WYGLAD } from '../../3d/okretySzkielet/partia.js';
import { atmosferaPlanetyDane } from '../../data/atmosferyPlanet.js';
import { albedoCiala } from '../../data/swiatloCial.js';
import { ustawSwiatloZrodel, ZRODLA } from '../../3d/swiatloZrodel.js';
import { POLE_RINGU, stanPola } from '../../3d/ringStocznia/poleSwiatla21.js';
import { PRZELACZNIK_CIENIA_PLANET, PRZELACZNIK_KADLUBA, PRZELACZNIK_KIERUNKU_SLONCA, PRZELACZNIK_ZRODEL, SWIATLO_DOMYSLNE } from './przelaczniki.js';
import { zasiegiCienia } from './zasiegCienia.js';
import { ustawElewacjeSwiatla, SWIATLO_SLONCA } from '../../data/kierunekSwiatlaSlonca.js';

/** Dane ciał dla cienia (scena: y = −y gry): grubość pierścienia powietrza, barwa zachodu, albedo. Czyste — test. */
export function daneCialZKul(kule, planety = []) {
  const out = [], zasiegi = zasiegiCienia(kule || [], planety);
  for (const k of kule || []) {
    if (k.id === 'sun') continue;
    const atm = atmosferaPlanetyDane(k.id);
    const R = Number(k.R) || 0;
    const gr = atm ? Math.min(atm.grubosc, CIEN_CIAL.warstwHs * atm.hs) * R : 0;
    out.push({ id: k.id, x: k.x, y: -k.y, R, atm: gr, tint: barwaZachodu(atm), albedo: albedoCiala(k.id), zasieg: zasiegi.get(k.id) });
  }
  return out;
}

export const modulSwiatla = {
  nazwa: 'swiatlo',
  rejestr: null,
  cien: SWIATLO_DOMYSLNE.cien,
  kadlub: SWIATLO_DOMYSLNE.kadlub,
  kierunek: SWIATLO_DOMYSLNE.kierunek,

  async start(ctx) {
    this.ctx = ctx;
    ustawDaneCial(daneCialZKul(ctx.kule, ctx.uklad?.planets));
    const R = ctx.przelaczniki;
    this.rejestr = R && typeof R.dodaj === 'function' ? R : null;
    const cien = (v) => { this.cien = v; ustawCienCial(v !== 'wylaczony'); };
    const kadlub = (v) => { this.kadlub = v; ctx.okr3d?.ustawWyglad(v !== 'dawny'); };
    const kierunek = (v) => {
      this.kierunek = String(v);
      ustawSwiatloKadluba({ kierunek3D: ustawElewacjeSwiatla(v) === 0 ? 1 : 0 });
    };
    if (this.rejestr) {
      try {
        cien(R.ma?.(PRZELACZNIK_CIENIA_PLANET.id) ? R.wartosc(PRZELACZNIK_CIENIA_PLANET.id) : R.dodaj({ ...PRZELACZNIK_CIENIA_PLANET, przyZmianie: cien }));
        kadlub(R.ma?.(PRZELACZNIK_KADLUBA.id) ? R.wartosc(PRZELACZNIK_KADLUBA.id) : R.dodaj({ ...PRZELACZNIK_KADLUBA, przyZmianie: kadlub }));
        kierunek(R.ma?.(PRZELACZNIK_KIERUNKU_SLONCA.id) ? R.wartosc(PRZELACZNIK_KIERUNKU_SLONCA.id) : R.dodaj({ ...PRZELACZNIK_KIERUNKU_SLONCA, przyZmianie: kierunek }));
        ustawSwiatloZrodel(R.ma?.(PRZELACZNIK_ZRODEL.id) ? R.wartosc(PRZELACZNIK_ZRODEL.id) : R.dodaj({ ...PRZELACZNIK_ZRODEL, przyZmianie: ustawSwiatloZrodel }));
      } catch (e) { ctx.zglos?.(`światło: przełączniki — ${e?.stack || e}`); }
    } else { cien(this.cien); kadlub(this.kadlub); kierunek(this.kierunek); }
    this._cien = cien; this._kadlubF = kadlub; this._kierunek = kierunek;
  },

  hak(ctx) {
    const m = this;
    const _v = [1, 1, 1];
    const widocznosc = (x, y, z) => { const v = widocznoscSloncaCpu(x, y, z, STAN_CIENIA, _v); return { rgb: [v[0], v[1], v[2]], lum: luminancjaCpu(v) }; };
    return {
      stan: () => ({ zrodla: ZRODLA.nowe.value === 1 ? 'nowe' : 'dawne', pole: { jest: stanPola.jest, plan: stanPola.plan, czynne: POLE_RINGU.miejsce.value.w > 0 }, cien: m.cien, kadlub: m.kadlub, kierunek: m.kierunek, elewacja: SWIATLO_SLONCA.elewacja, aktywny: STAN_CIENIA.aktywny, n: STAN_CIENIA.n,
        ciala: STAN_CIENIA.ciala.slice(0, STAN_CIENIA.n).map((c) => ({ id: c.id, R: c.R, atm: c.atm, tint: c.tint.slice() })),
        slonce: { ...STAN_CIENIA.slonce }, przelaczniki: !!m.rejestr }),
      ustaw(o = {}) {
        if (o.cien !== undefined) { if (m.rejestr?.ma?.(PRZELACZNIK_CIENIA_PLANET.id)) m.rejestr.ustaw(PRZELACZNIK_CIENIA_PLANET.id, o.cien); else m._cien(o.cien); }
        if (o.kierunek !== undefined) { if (m.rejestr?.ma?.(PRZELACZNIK_KIERUNKU_SLONCA.id)) m.rejestr.ustaw(PRZELACZNIK_KIERUNKU_SLONCA.id, String(o.kierunek)); else m._kierunek(o.kierunek); }
        if (o.kadlub !== undefined) { if (m.rejestr?.ma?.(PRZELACZNIK_KADLUBA.id)) m.rejestr.ustaw(PRZELACZNIK_KADLUBA.id, o.kadlub); else m._kadlubF(o.kadlub); }
        const nastawy = o.nastawy ? ustawSwiatloKadluba(o.nastawy) : ustawSwiatloKadluba({});
        // płyty (faza krawędzi, zróżnicowanie) i światła własne — narzędzia A/B
        if (o.plyty) for (const [k, v] of Object.entries(o.plyty)) if (PLYTY_WYGLAD[k] && Number.isFinite(Number(v))) PLYTY_WYGLAD[k].value = Number(v);
        if (o.swiatlaWlasne) Object.assign(SWIATLA_WLASNE, o.swiatlaWlasne);
        // światło ringu na okrętach: moc lamp, miasta i Słońca odbitego od brył
        if (o.pole) for (const k of ['mocOpraw', 'mocMiasta', 'odbite', 'nasycenie']) if (Number.isFinite(Number(o.pole[k]))) POLE_RINGU[k].value = Number(o.pole[k]);
        return { cien: m.cien, kadlub: m.kadlub, nastawy };
      },
      widocznosc,
      swiatlaWlasne: () => ({ ...statSwiatelWlasnych }),
      widocznoscFizyki: (x, y, z) => widocznosc(ctx.u.X + x, ctx.u.Y + y, z)
    };
  }
};
