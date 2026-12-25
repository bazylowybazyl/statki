// NOWA GRA — MODUŁ REŻYSERA KADRU W RINGU (klej strony; reżyser: czysty `rezyserRingu.js`). Kontrakt haków: `src/gra/moduly.js`, reguła `kamera`.
//
// Na liście `MODULY_GRY` stoi po stoczni (bierze z niej ring), po torze i dworcach (przełączniki, od których zależy spis miejsc) i zaraz po kadrze bitwy, bo
// czyta jego cele z tej samej klatki. Sam ruch liczy `krokKamery`: tutaj jest tylko przełącznik F2, wejście z gry i hak narzędzi.
// Hak `window.__gra.rezyser`: stan(), nastawy(o), ujecie(q), miejsca().
import { modulStoczni } from './modul.js';
import { PRZELACZNIK_REZYSERA, stanRezysera, ustawTrybRezysera, utworzRezysera, wejscieRezysera, wymusUjecie, zerujRezysera } from './rezyserRingu.js';
import { NASTAWY } from './rezyserUjecia.js';
import { utworzPunktyWidokowe } from './punktyWidokowe.js';
import { dworceWlaczone } from '../dworzec/stanDworca.js';
import { torWlaczony } from '../tor/stanToru.js';
import { rozjazdyWlaczone } from '../tor/rozjazd.js';

export const modulRezysera = {
  nazwa: 'rezyser', D: null,

  start(ctx) {
    this.D = null; const R = ctx.przelaczniki, ring = ctx.kam?.ring; if (!ring || !R?.dodaj) return;
    const ustaw = (v) => ustawTrybRezysera(this.D, v), tryb = R.ma?.(PRZELACZNIK_REZYSERA.id) ? R.wartosc(PRZELACZNIK_REZYSERA.id) : R.dodaj({ ...PRZELACZNIK_REZYSERA, przyZmianie: ustaw });
    // Spis miejsc i ich widoczność liczą się raz, pod kurtyną ładowania (ułamek sekundy).
    const widoki = utworzPunktyWidokowe(modulStoczni.uklad ?? ring.u, { dworce: dworceWlaczone(R), rozjazdy: torWlaczony(R) && rozjazdyWlaczone(R) });
    this.D = ring.rezyser = utworzRezysera(ring.u, tryb, { widoki });
  },

  przedKrokiem(ctx, t) { if (this.D && ctx.kam.ring?.rezyser) wejscieRezysera(this.D, ctx, t); },

  hak(ctx) {
    const m = this;
    return {
      /** Co reżyser robi w tej chwili: ujęcie, oglądane miejsce, wychylenie, ile kadru się mieści. */
      stan: () => (m.D ? stanRezysera(m.D) : null),
      /** Tryb jak z przełącznika (`tryb`) albo liczby ujęć (`NASTAWY`): zmienione pola → kopia. */
      nastawy(o = {}) {
        if (o.tryb !== undefined) ctx.przelaczniki.ustaw(PRZELACZNIK_REZYSERA.id, o.tryb);
        for (const k of Object.keys(o)) if (k in NASTAWY) { if (typeof NASTAWY[k] === 'object') Object.assign(NASTAWY[k], o[k]); else NASTAWY[k] = o[k]; }
        return JSON.parse(JSON.stringify({ tryb: m.D?.tryb ?? null, ...NASTAWY }));
      },
      /** Wymuszone ujęcie do zdjęć: { miejsce: 'KOLO' } albo { look, kat, y, razy }; bez argumentu wraca wybór reżysera. */
      ujecie: (q = null) => (m.D ? wymusUjecie(m.D, q) : null),
      zeruj: () => zerujRezysera(m.D),
      /** Spis miejsc w pobliżu okrętu, od najbliższego. */
      miejsca() { const D = m.D; if (!D) return []; const wy = D.wy; D.V.najblizsze(D.M.luk, D.M.bok, 0, wy); return Array.from({ length: wy.ile }, (_, i) => ({ id: D.V.miejsca[wy.nr[i]].id, odleglosc: Math.round(wy.odl[i]) })); }
    };
  }
};
