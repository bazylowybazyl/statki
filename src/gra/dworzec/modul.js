// NOWA GRA — MODUŁ DWORCÓW RINGU (reguła `dworzec-ringu`). Kontrakt haków: `src/gra/moduly.js`.
//
// KLEJ STRONY: przełącznik F2 „Dworce na ringu” (`stanDworca.js`, pyta o niego też moduł stoczni, bo dokłada miejsca startu) → przęsła, które
// dworzec zastępuje, znikają z montażu ringu → obraz `src/3d/dworzec21/` (import dynamiczny: wyłączone dworce nic nie wczytują) w grupie
// sceny stoczni. Na liście `MODULY_GRY` stoi PO stoczni i torze, a przed propagandą, bo jej ekrany znikają razem z przęsłami z montażu.
// Ruch pociągów, zegary i ludzie to funkcje czasu gry (`fiz.czas`): pauza je zatrzymuje, a po przeładowaniu wracają w to samo miejsce.
// Hak narzędzi `window.__gra.dworzec`: stan(), dworce(), punkt(id dworca, nazwa).
import { DT } from '../../okrety-szkielet/stale.js';
import { dworce21, punktDworca21, zastepowane21 } from '../../game/dworzec21/miejsca21.js';
import DZIALKI from '../../game/dworzec21/dzialki21.json' with { type: 'json' };
import { dno21 } from '../../game/dworzec21/dno21.js';
import { punktOrbity21 } from '../../game/ringStocznia/orbita21.js';
import { modulStoczni } from '../stocznia/modul.js';
import { dworceWlaczone } from './stanDworca.js';

export const modulDworca = {
  nazwa: 'dworzec',
  obraz: null, dworce: null, gotowe: false,

  async start(ctx) {
    this.obraz = this.dworce = null; this.gotowe = false;
    const uklad = modulStoczni.uklad, orbita = uklad?.droga?.orbita, grupa = modulStoczni.obraz?.grupa;
    if (!orbita || !grupa || !dworceWlaczone(ctx.przelaczniki)) return;
    const [{ wczytajDworce21 }, { WARIANT_INSTANCJI }] = await Promise.all([import('../../3d/dworzec21/dworzec21.js'), import('../../3d/rozgrzewka.js')]), sun = ctx.uklad.SUN;
    const przesla = modulStoczni.obraz.przesla, montaz = uklad.droga.montaz, wzor = (n) => przesla?.siatki.find((q) => q.name === 'RingStocznia:21:' + n), dno = przesla && { zebra: ['Pylon', 'Pylon-M', 'Pylon-LOD'].map(wzor), miejsca: dworce21(orbita).flatMap((d) => dno21(d, orbita, montaz.pola)), sektor: () => przesla.stan.sektor };
    let obraz; try { obraz = await wczytajDworce21({ orbita, uklad, dno, slonce: modulStoczni.obraz.U.slonce, tarcza: { x: sun.x, y: -sun.y } }); } catch (e) { ctx.zglos?.('dworce ringu: ' + (e?.message ?? e)); return; }
    this.dworce = dworce21(orbita);
    for (const d of this.dworce) for (const { sektor, pole } of zastepowane21(d, montaz.pola)) montaz.ustaw(montaz.adres(sektor, pole), false);
    // dworzec miejski: domy z jego placu, dawny przystanek i estakada w hali
    for (const d of this.dworce) if (d.rodzaj === 'miejski') for (const i of DZIALKI.dzialki) { try { montaz.ustaw(montaz.dzialka(d.okres, i), false); } catch { /* miasto wczytało się bez działek */ } }
    for (const m of obraz.siatki) grupa.add(m);
    grupa.updateMatrixWorld(true); this.obraz = obraz; const gotowe = () => { this.gotowe = true; };
    ctx.Core3D.warmup.add({ name: 'dworce ringu', objects: () => obraz.siatki, ortho: false, variant: WARIANT_INSTANCJI }).promise.then(gotowe, gotowe);
    this.widok = { przod: null, fov: 50, aspect: 1, wiersze: 1080 };
  },

  poKamerze(ctx, t) {
    const O = this.obraz; if (!O) return; const c = t.cam, W = this.widok; W.przod = c.przod; W.fov = c.fov; W.aspect = c.aspect; W.wiersze = ctx.okno.H * (ctx.Core3D.pxScale || 1);
    O.pozycja(c.position, ctx.fiz.czas - (1 - t.alpha) * DT, this.gotowe && !ctx.tor?.podMiastem(), W);
  },

  hak() {
    const m = this;
    return { stan: () => (m.obraz ? { ...m.obraz.stan, gotowe: m.gotowe } : null), dworce: () => m.dworce?.map((d) => ({ id: d.id, nazwa: d.nazwa, od: d.od, do: d.do })) ?? null, wnetrze: () => m.obraz,
      /** Punkt dworca w scenie, np. punkt('TN-C', 'stanowisko:2'). */
      punkt: (id, nazwa) => { const d = m.dworce?.find((q) => q.id === id), p = d && punktDworca21(d, nazwa); return p ? { ...p, ...punktOrbity21(modulStoczni.uklad.srodekRingu, modulStoczni.uklad.droga.orbita, p.s, p.bok, p.z) } : null; } };
  }
};
