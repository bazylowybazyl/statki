// ============================================================
// NOWA GRA — RADAR KOKPITU W 3D: klej strony (kamera, własny okręt, podkład, cele fabuły). Reguła `interfejs-gry`,
// § „Radar 3D w kopule”.
//
// Prośba użytkownika 2026-12-21: „radar 3d na srodku zamiast tego starego 2d - proste a sktuteczne. […] bedzie mozna na
// nim wykryc smugglera i go namierzyc.” Z dwóch wariantów użytkownik wybrał ten 2026-12-22 („Zostaje A”).
//
// Dane (`radarFeed`, `radarTracker`) są te same co dla tarczy 2D; tu dochodzi to, czego tarcza nie potrzebowała: kurs
// kamery klatki (`t.cam.prawo`), żywa poza okrętu z wysokością i podkład z ringiem stoczni (`terenRadaru.js`).
//
// CELE FABUŁY: `ctx.celeFabuly` — Map klucz → { okret: id okrętu świata | entity: encja interfejsu albo punkt { x, y, z }
// w układzie gry, label }. Misja dopisuje i usuwa wpisy; radar pokazuje je własnym znakiem (także poza zasięgiem), a okręt
// z listy śledzi stale. Encja z id okrętu szuka się sama (okręt może dojść później).
// ============================================================
import { utworzObraz } from '../../ui/radar3d/obraz.js';
import { utworzPlotnoRadaru } from '../../ui/radar3d/plotno.js';
import { thetaKamery } from '../../ui/radar3d/wejscie.js';
import { RadarKokpitu } from '../../ui/radar3d/widok.js';
import { moznaNamierzyc, zasiegNamiaru } from './namierzanie.js';
import { odswiezTeren, utworzTeren } from './terenRadaru.js';

const TEREN_MS = 1000;

/** ctx — kontekst modułów gry, kp — kokpit po `init()`, sw — świat interfejsu, env — wejście `radarFeed`. */
export function podlaczRadar3D(ctx, kp, sw, env) {
  const widok = new RadarKokpitu(utworzObraz());
  kp.radar = widok;
  kp.viewRange = widok.range;
  const plotno = utworzPlotnoRadaru(kp, widok);
  const teren = utworzTeren(), weTeren = { kule: null, halo: null, pas: null, ring: null };
  widok.ustawTeren(teren);
  const cele = ctx.celeFabuly || (ctx.celeFabuly = new Map());
  env.storyTargets = cele;
  widok.znakiFabuly = cele;
  let tTeren = -1e9, zasiegCelu = 0, ukryty = false;
  // klik w radar przyjmuje to samo co T i Tab: okręty (także wraki), nie maszyny i nie części. Zasięg namiaru odświeża się razem
  // z podkładem, bo `zasiegNamiaru` tworzy obiekt, a kontakt pod kursorem szuka się w każdym rysunku
  widok.we.doNamierzenia = (slad) => moznaNamierzyc(sw.gracz, slad.key, null, zasiegCelu);

  /** Encje celów fabuły podanych numerem okrętu świata (okręt doszedł, reset okrętów, misja podmieniła numer we wpisie). */
  function encjeCelow() {
    for (const m of cele.values()) {
      if (m.okret == null || (m.entity && !m.entity.dead && m.entity._ok?.id === m.okret)) continue;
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
      // H chowa interfejs: radar stoi, po powrocie rysuje od razu
      if (document.body.classList.contains('bez-hud') || document.body.classList.contains('w-doku')) { ukryty = true; return; }
      if (ukryty) { ukryty = false; widok.odswiez(); }
      if (t.teraz - tTeren > TEREN_MS) {
        tTeren = t.teraz;
        weTeren.kule = ctx.kule; weTeren.halo = ctx.sw?.haloWorld?.entries || null; weTeren.pas = ctx.sw?.beltWorld || null;
        weTeren.ring = ctx.kam?.ring?.u || null;
        odswiezTeren(teren, weTeren);
        // wieże lewego brzegu (`src/gra/wieze21/modul.js`): kropki Terra Novy na obrysie ringu, nie kontakty
        for (let i = 0; i < teren.pierscienie.length; i++) teren.pierscienie[i].wieze = teren.pierscienie[i].id === 'terra-nova' ? ctx.wiezeRadaru || null : null;
        zasiegCelu = zasiegNamiaru(sw.gracz);
      }
      plotno.rozmiar();
      widok.encja = sw.gracz;
      widok.klatka(plotno.ctx, t.teraz, thetaKamery(t.cam.prawo));
    },
    /** Hak narzędzi (`window.__gra.interfejs.radar3d`). */
    hak: {
      stan: () => ({
        orientacja: widok.orientacja, theta: widok.we.theta, thetaKamery: widok.we.thetaKamery, zasieg: widok.range,
        rysunki: widok.stats.rysunki, rysMs: widok.stats.drawMs, krokMs: widok.stats.stepMs, slady: widok.tracker.list.length,
        kadr: { W: widok.we.kadr.W, H: widok.we.kadr.H, czcionka: widok.we.kadr.czcionka },
        teren: { kule: teren.kule.length, pierscienie: teren.pierscienie.map((r) => r.id), pasy: teren.pasy.map((r) => r.id) }
      }),
      /** Symbole ostatniego rysunku: nazwa, klucz encji, środek w px CSS okna. */
      wskazania: () => widok.obraz.wskazania().map((w) => ({
        nazwa: w.slad.name, klucz: w.slad.key?.klucz || null, id: w.slad.key?.id || null, aff: w.slad.aff, kind: w.slad.kind, locked: w.slad.locked,
        pingT: w.slad.pingT, r: w.r, ...naEkranie(w.x, w.y)
      })),
      orientacja: (o) => widok.ustawOrientacje(o),
      odswiez: () => widok.odswiez(),
      widok: () => widok,
      plotno: () => plotno.el
    }
  };
}
