// ============================================================
// NOWA GRA — RADAR KOKPITU W 3D: klej strony (przełącznik w grze, kamera, własny okręt, podkład, cele fabuły).
//
// Prośba użytkownika 2026-12-21: „radar 3d na srodku zamiast tego starego 2d - proste a sktuteczne. […] bedzie mozna na
// nim wykryc smugglera i go namierzyc.” i „wybierzemy lepszy radar” — dwa warianty 3D do oceny (`src/ui/radar3d/a`, `b`)
// i dawna tarcza 2D pod przełącznikiem F2 „Radar kokpitu” (na żywo). PRZEŁĄCZNIK TYMCZASOWY — czeka na wybór użytkownika;
// potem zostaje jeden wariant, a wpis i pozostałe obrazy znikają z gry (reguła `interfejs-gry`, § „Radar 3D w kopule”).
//
// Dane (`radarFeed`, `radarTracker`) są te same w każdym wariancie; tu dochodzi to, czego tarcza 2D nie potrzebowała:
// kurs kamery klatki (`t.cam.prawo`), żywa poza okrętu z wysokością i podkład z ringiem stoczni (`terenRadaru.js`).
//
// CELE FABUŁY: `ctx.celeFabuly` — Map klucz → { okret: id okrętu świata | entity: encja interfejsu albo punkt { x, y, z }
// w układzie gry, label }. Misja dopisuje i usuwa wpisy; radar pokazuje je własnym znakiem (także poza zasięgiem), a okręt
// z listy śledzi stale. Encja z id okrętu szuka się sama (okręt może dojść później).
// ============================================================
import { RadarKokpitu } from '../../ui/radar3d/widok.js';
import { utworzPlotnoRadaru } from '../../ui/radar3d/plotno.js';
import { pochylenieKamery, thetaKamery } from '../../ui/radar3d/kontrakt.js';
import { utworzRadarA } from '../../ui/radar3d/a/radarA.js';
import { utworzRadarB } from '../../ui/radar3d/b/radarB.js';
import { odswiezTeren, utworzTeren } from './terenRadaru.js';

export const PRZELACZNIK_RADARU = Object.freeze({
  id: 'radarKokpitu', nazwa: 'Radar kokpitu', krotko: 'radar', tryb: 'naZywo', domyslna: '3d-a',
  opis: 'Radar w środku kokpitu. Klik w kontakt namierza, kółko nad radarem zmienia zasięg, przycisk KAMERA / H-UP / N-UP — orientację.',
  opcje: [
    { wartosc: '3d-a', etykieta: '3D · A', krotko: '3D A' },
    { wartosc: '3d-b', etykieta: '3D · B', krotko: '3D B' },
    { wartosc: '2d', etykieta: '2D dawny', krotko: '2D' }
  ]
});

const TEREN_MS = 1000;

/** ctx — kontekst modułów gry, kp — kokpit po `init()`, sw — świat interfejsu, env — wejście `radarFeed`. */
export function podlaczRadar3D(ctx, kp, sw, env) {
  const widok = new RadarKokpitu({ '3d-a': utworzRadarA, '3d-b': utworzRadarB });
  kp.radar = widok;
  kp.viewRange = widok.range;
  const plotno = utworzPlotnoRadaru(kp, widok);
  const teren = utworzTeren(), weTeren = { kule: null, halo: null, pas: null, ring: null };
  widok.ustawTeren(teren);
  const cele = ctx.celeFabuly || (ctx.celeFabuly = new Map());
  env.storyTargets = cele;
  widok.znakiFabuly = cele;
  let tTeren = -1e9, ukryty = false;

  const zastosuj = (v) => {
    const blad = widok.ustawWariant(v);
    if (blad) ctx.zglos?.(blad);
    plotno.pokaz(!!widok.obraz);
  };
  const R = ctx.przelaczniki;
  zastosuj(typeof R?.dodaj === 'function' ? R.dodaj({ ...PRZELACZNIK_RADARU, przyZmianie: zastosuj }) : PRZELACZNIK_RADARU.domyslna);

  /** Encje celów fabuły podanych numerem okrętu świata (okręt doszedł, reset okrętów). */
  function encjeCelow() {
    for (const m of cele.values()) {
      if (m.okret == null || (m.entity && !m.entity.dead)) continue;
      m.entity = null;
      for (let i = 0; i < sw.npcs.length; i++) if (sw.npcs[i]._ok?.id === m.okret) { m.entity = sw.npcs[i]; break; }
    }
  }

  const naEkranie = (x, y) => {
    const r = plotno.el.getBoundingClientRect(), k = widok.we.kadr;
    return { x: r.left + x * r.width / k.W, y: r.top + y * r.height / k.H };
  };

  return {
    widok, plotno,
    /** Co klatkę gry, po kokpicie (krok śledzenia tej klatki już był). t — obiekt klatki modułów. */
    klatka(t) {
      if (cele.size) encjeCelow();
      if (!widok.obraz) return;
      // H chowa interfejs: radar stoi, po powrocie rysuje od razu
      if (document.body.classList.contains('bez-hud')) { ukryty = true; return; }
      if (ukryty) { ukryty = false; widok.odswiez(); }
      if (t.teraz - tTeren > TEREN_MS) {
        tTeren = t.teraz;
        weTeren.kule = ctx.kule; weTeren.halo = ctx.sw?.haloWorld?.entries || null; weTeren.pas = ctx.sw?.beltWorld || null;
        weTeren.ring = ctx.kam?.ring?.u || null;
        odswiezTeren(teren, weTeren);
      }
      plotno.rozmiar();
      widok.encja = sw.gracz;
      widok.klatka(plotno.ctx, t.teraz, thetaKamery(t.cam.prawo), pochylenieKamery(t.cam.przod));
    },
    /** Hak narzędzi (`window.__gra.interfejs.radar3d`). */
    hak: {
      stan: () => ({
        wariant: widok.wariant, orientacja: widok.obraz ? widok.orientacja : widok.orient, theta: widok.we.theta, thetaKamery: widok.we.thetaKamery, pochylenieKamery: widok.we.pochylenieKamery,
        zasieg: widok.range, rysunki: widok.stats.rysunki, rysMs: widok.stats.drawMs, krokMs: widok.stats.stepMs, slady: widok.tracker.list.length,
        kadr: { W: widok.we.kadr.W, H: widok.we.kadr.H, czcionka: widok.we.kadr.czcionka }, cel: widok.we.cel ? widok.we.cel.name : null,
        teren: { kule: teren.kule.length, pierscienie: teren.pierscienie.map((r) => r.id), pasy: teren.pasy.map((r) => r.id) }
      }),
      /** Symbole ostatniego rysunku: nazwa, klucz encji, środek w px CSS okna. */
      wskazania: () => (widok.obraz ? widok.obraz.wskazania() : []).map((w) => ({
        nazwa: w.slad.name, klucz: w.slad.key?.klucz || null, id: w.slad.key?.id || null, aff: w.slad.aff, kind: w.slad.kind, locked: w.slad.locked,
        pingT: w.slad.pingT, r: w.r, ...naEkranie(w.x, w.y)
      })),
      orientacja: (o) => { widok.ustawOrientacje(o); return widok.orientacja; },
      odswiez: () => widok.odswiez(),
      widok: () => widok,
      plotno: () => plotno.el
    }
  };
}
