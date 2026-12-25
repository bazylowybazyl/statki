// NOWA GRA — MODUŁ WIEŻ RINGU TERRA NOVY: baszty z kulami laserowymi u góry i u dołu lewego brzegu, przy mieście startowym. Kontrakt haków: `src/gra/moduly.js`.
//
// KLEJ STRONY: układ (`src/game/ringStocznia/wieze21.js`) i stan w czasie (`src/game/wieze21/stan.js`) to czyste moduły gry, obraz to `src/3d/wieze21/` w grupie
// sceny stoczni. Raz na krok fizyki moduł podaje stanowi wrogie okręty z lustra i oddaje kąty kul obrazowi, raz na klatkę podaje obrazowi oko i ułamek kroku.
// Wieże patrolują i celują, nie strzelają. Pauza zatrzymuje je razem z czasem gry, a F9 zaczyna patrol od nowa (robi to sam moduł stanu, gdy czas gry się cofnie).
// Na liście `MODULY_GRY` stoi za stocznią i kolizjami. Hak narzędzi `window.__gra.wieze21`: stan(), wieze(), kula(id), cel({ s, bok, z }), pokaz(wl).
import { DT } from '../../okrety-szkielet/stale.js';
import { punktOrbity21 } from '../../game/ringStocznia/orbita21.js';
import { wiezeOrbity21 } from '../../game/ringStocznia/wieze21.js';
import { utworzStanWiez21 } from '../../game/wieze21/stan.js';
import { modulStoczni } from '../stocznia/modul.js';
import { buforCelow, drogaOka, zbierzCele } from './cele.js';

/** Kierunków maski liczonych pod kurtyną: ok. 40 najbliższych kul, więc wieże przy starcie patrolują od pierwszej klatki. Reszta dochodzi po kilka na krok gry. */
const MASKI_NA_START = 40 * 72;

export const modulWiez = {
  nazwa: 'wieze21',
  /** Skąd bierze obraz (test podstawia własny). */
  wczytaj: () => import('../../3d/wieze21/wieze3D.js'),
  obraz: null, uklad: null, stan: null, gotowe: false, okoS: 0, cele: null, ileCelow: 0, celProby: null,

  async start(ctx) {
    this.obraz = this.uklad = this.stan = this.celProby = null; this.gotowe = false; this.ileCelow = 0;
    const S = modulStoczni.uklad, o = S?.droga?.orbita, grupa = modulStoczni.obraz?.grupa; if (!o || !grupa) return;
    const W = wiezeOrbity21(o); if (!W.wieze.length) return;      // dawny ring bez toru i miasta przy starcie
    const [{ wczytajWieze }, { blachaTN }, { mapaTechnikiTN }, { WARIANT_INSTANCJI }] = await Promise.all([this.wczytaj(), import('../../3d/ringStocznia/mapyStoczni.js'), import('../../3d/ringStocznia/technikaTN.js'), import('../../3d/rozgrzewka.js')]);
    let obraz; try { obraz = await wczytajWieze({ orbita: o, wieze: W, uklad: S, slonce: modulStoczni.obraz.U.slonce, alfa: S.alfaSlonca, arkusz: blachaTN(), technika: mapaTechnikiTN() }); } catch (e) { ctx.zglos?.('wieże ringu: ' + (e?.message ?? e)); return; }
    if (obraz.stan.braki.length) ctx.zglos?.('wieże ringu, brak modeli: ' + obraz.stan.braki.join(', '));
    for (const m of obraz.siatki) grupa.add(m); grupa.updateMatrixWorld(true);
    this.obraz = obraz; this.uklad = W; this.stan = utworzStanWiez21(W, { dt: DT }); this.cele = buforCelow(); this.widok = { przod: null, fov: 50, aspect: 1, viewH: 1080 };
    const gotowe = () => { this.gotowe = true; };
    ctx.Core3D.warmup.add({ name: 'wieże ringu', objects: () => obraz.siatki, ortho: false, variant: WARIANT_INSTANCJI }).promise.then(gotowe, gotowe);
    // Radar kokpitu: miejsca wież w układzie gry (y w dół) i ich wielkość; rysuje je razem z ringiem, bez osobnych kontaktów.
    ctx.wiezeRadaru = Float64Array.from(W.wieze.filter((w) => w.rodzaj !== 'molo').flatMap((w) => { const p = punktOrbity21(S.srodekRingu, o, w.s, w.bok); return [p.x, -p.y, w.rodzaj === 'rog' ? 1 : 0]; }));
    const p = ctx.fiz?.gracz?.model?.bodies?.[0]?.pos; if (p) this.okoS = drogaOka(o, S.srodekRingu, ctx.u.X + p.x, ctx.u.Y + p.y);
    W.liczMaski(this.okoS, MASKI_NA_START); this.krokStanu(ctx);
  },

  /** Jeden krok gry: wrogowie z lustra → stan wież → kąty na kartę. */
  krokStanu(ctx) {
    const S = modulStoczni.uklad, o = S.droga.orbita, fiz = ctx.fiz, czas = fiz?.czas ?? 0;
    let n = zbierzCele(fiz?.okrety ?? [], fiz?.gracz, o, S.srodekRingu, ctx.u, this.cele);
    if (this.celProby) { this.cele.set(this.celProby, 0); n = 1; }
    this.ileCelow = n; this.uklad.liczMaski(this.okoS); this.stan.krok(czas, this.cele, n, this.okoS); this.obraz.krok(this.stan, czas);
  },
  poKrokuFizyki(ctx) { if (this.obraz) this.krokStanu(ctx); },

  poKamerze(ctx, t) {
    const O = this.obraz; if (!O) return; const c = t.cam, V = this.widok, S = modulStoczni.uklad; V.przod = c.przod; V.fov = c.fov; V.aspect = c.aspect; V.viewH = ctx.okno.H * (ctx.Core3D.pxScale || 1);
    this.okoS = drogaOka(S.droga.orbita, S.srodekRingu, c.position.x, c.position.y);
    const ulamek = t.dtGry > 0 ? t.alpha : 1; O.pozycja(c.position, ulamek, ctx.fiz.czas - (1 - ulamek) * DT, this.gotowe && !ctx.tor?.podMiastem?.(), V);
  },
  przedRenderem(ctx) { if (this.gotowe && !this.obraz.stan.odDanych) this.obraz.oddajKopie(ctx.Core3D.renderer); },

  hak(ctx) {
    const m = this, stopnie = (v) => +(v * 180 / Math.PI).toFixed(2);
    return {
      stan: () => (m.obraz ? { ...m.obraz.stan, gotowe: m.gotowe, cele: m.ileCelow, tryby: [0, 1, 2, 3].map((q) => m.stan.TRYB.reduce((s, v) => s + (v === q), 0)) } : null),
      wieze: () => m.uklad?.wieze.map((w) => ({ id: w.id, rodzaj: w.rodzaj, s: w.s, bok: w.bok, kurs: w.kurs })) ?? null,
      /** Kula po stałym numerze, np. kula('G0004b:G'): miejsce w scenie, kąty [°], tryb i cel. */
      kula(id) { const k = m.uklad?.kule.find((q) => q.id === id); if (!k) return null; const S = modulStoczni.uklad; return { ...k, ...punktOrbity21(S.srodekRingu, S.droga.orbita, k.s, k.bok, k.z), kat: stopnie(m.stan.KAT[k.nr]), pochyl: stopnie(m.stan.POCHYL[k.nr]), tryb: m.stan.TRYB[k.nr], cel: m.stan.CEL[k.nr] }; },
      /** Cel na próbę w osiach ringu [m]: wieże w zasięgu obracają się ku niemu, bez okrętu. Bez argumentu wracają prawdziwi wrogowie. */
      cel(q = null) { m.celProby = q ? Float64Array.of(1e6, q.s, q.bok, q.z, q.vs ?? 0, q.vbok ?? 0, q.vz ?? 0, 1) : null; return !!q; },
      pokaz(wl = true) { if (m.obraz) for (const q of m.obraz.siatki) q.layers.mask = wl ? 1 : 0; return !!m.obraz; }, wnetrze: () => m.obraz
    };
  }
};
