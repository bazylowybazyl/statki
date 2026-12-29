// MIASTO WOJSKOWE W GRZE: wczytanie modeli, budowa pod kurtyną, worker z domami, rozgrzewka i oddanie kopii z pamięci strony. Stoi zawsze, gdy gra ma szeroki ring.
import { S_WOJSKA } from '../../game/ringSzeroki/doki.js';
import { czytajPlik } from '../../game/ringSzeroki/miastoModele.js';
import { doPracy, objetosci } from '../../game/ringSzeroki/miastoPraca.js';
import { miastoNaLadzie } from '../../game/ringSzeroki/miastoStale.js';
import { utworzMiasto } from '../../3d/ringSzeroki/miasto/miasto.js';
import { WARIANT_INSTANCJI } from '../../3d/rozgrzewka.js';
import { oddajKopieCpu, zwolnijGeometrie } from '../../3d/tsl/kopiaCpu.js';

const PLIK = new URL('../../../assets/terra-nova/miasto-w/domy.bin', import.meta.url);
async function pobierzDomy() {
  const r = await fetch(PLIK); if (!r.ok) throw new Error('miasto-w/domy.bin ' + r.status); const b = new Uint8Array(await r.arrayBuffer());
  return czytajPlik(b[0] === 0x1f && b[1] === 0x8b ? new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()) : b);
}

/** `lad` — generator z wczytaną mapą, `srodek` — oś obręczy w scenie, `obraz` — obraz lądu, który odda miejsce posadzce. */
export async function wepnijMiasto(ctx, lad, srodek, obraz, dziura = null) {
  const { Core3D } = ctx, domy = await pobierzDomy(), M = miastoNaLadzie(lad, S_WOJSKA), O = utworzMiasto({ lad, s0: S_WOJSKA, srodek, M, domy, dziura });
  const w = new Worker(new URL('./miastoWorker.js', import.meta.url), { type: 'module', name: 'miasto-wojskowe' });
  w.onmessage = ({ data: m }) => { if (m.wysokie) O.przyjmijWysokie(m.wysokie); else O.przyjmij(m.id, m.w); }; w.onerror = (e) => ctx.zglos?.('miasto wojskowe: ' + (e?.message ?? e));
  w.postMessage({ start: { kwartaly: M.kwartaly.map(doPracy), front: O.front, drzewa: O.drzewa, objetosc: objetosci(O.modele.lista) } }); w.postMessage({ wysokie: true }); O.naZadanie((id) => w.postMessage({ licz: id }));
  for (const s of O.siatki) Core3D.scene.add(s); obraz?.zMiastem(true);
  Core3D.warmup.add({ name: 'Miasto wojskowe: ulice i tarasy', objects: () => [O.siatki[3]], phase: 'loading', ortho: false });
  Core3D.warmup.add({ name: 'Miasto wojskowe: domy', objects: () => O.siatki.slice(0, 3), phase: 'loading', ortho: false, variant: WARIANT_INSTANCJI });
  let kopie = true, n = 0;
  return { obraz: O, dispose() { w.terminate(); O.dispose(); },
    /** Raz na klatkę przed rysowaniem. */
    klatka(cam, czas) {
      O.ustaw(cam.position, cam, czas); if (!kopie || ++n % 240) return;
      // Nieruchome dane są już na karcie: tablice strony (ok. 45 MB) można oddać. Miejsca domów zostają, bo czytają je listy.
      const { v, idx, tab, pudla, kwartaly, osie } = O.A, g = O.siatki[3].geometry; if (oddajKopieCpu(Core3D.renderer, [v, idx, tab, pudla, kwartaly, osie]) === 0 && zwolnijGeometrie(Core3D.renderer, g)) { O.modele.lista.length = 0; kopie = false; }
    }
  };
}
