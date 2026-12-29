// STOCZNIA WOJSKOWA W GRZE: wczytanie modelu pod kurtyną, rozgrzewka, oddanie kopii z pamięci strony i światło lamp gniazda na okręcie gracza. Stoi zawsze, gdy gra ma szeroki ring. Dok ma `src/gra/dok/`.
import { STOCZNIA_W } from '../../game/ringSzeroki/stocznia.js';
import { czytajStocznie } from '../../3d/ringSzeroki/stocznia/plik.js';
import { utworzStocznie } from '../../3d/ringSzeroki/stocznia/stocznia.js';
import { ustawSwiatloDoku } from '../../3d/okretySzkielet/swiatloKadluba.js';
import { zwolnijGeometrie } from '../../3d/tsl/kopiaCpu.js';

const PLIK = new URL('../../../assets/terra-nova/stocznia-w/stocznia.bin', import.meta.url);
async function pobierz() {
  const r = await fetch(PLIK); if (!r.ok) throw new Error('stocznia-w/stocznia.bin ' + r.status); const b = new Uint8Array(await r.arrayBuffer());
  return czytajStocznie(b[0] === 0x1f && b[1] === 0x8b ? new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()) : b);
}
/** Lampy gniazda świecą na okręt z galerii po obu stronach: pas [m od osi, nad poziomem gry], natężenie i do ilu metrów od stanowiska. */
export const LAMPY_GNIAZDA = Object.freeze({ bok: 118, wys: 108, moc: .62, pelne: 210, koniec: 520 });
/** Ile z tego światła dochodzi do okrętu w (x, b, z) stoczni. */
export function mocLamp(x, b, z) { const P = STOCZNIA_W.pirs, L = LAMPY_GNIAZDA, d = Math.sqrt(Math.max(0, x - P.postoj) ** 2 + Math.max(0, P.postoj - x) ** 2 + (Math.abs(b - P.b) * 1.8) ** 2 + (z * 1.6) ** 2), t = Math.max(0, Math.min(1, (L.koniec - d) / (L.koniec - L.pelne))); return L.moc * t * t * (3 - 2 * t); }

export async function wepnijStocznie(ctx, orbita, srodek) {
  const { Core3D } = ctx, O = utworzStocznie(await pobierz(), { orbita, srodek }), m = { x: 0, y: 0, z: 0 }, P = STOCZNIA_W.pirs, L = LAMPY_GNIAZDA; for (const s of O.siatki) Core3D.scene.add(s);
  Core3D.warmup.add({ name: 'Stocznia wojskowa', objects: () => O.siatki, phase: 'loading', ortho: false });      // wszystkie poziomy idą na kartę od razu, więc podlot niczego nie dosyła
  const srodekN = O.wScenie(P.postoj, P.b, L.wys, { x: 0, y: 0, z: 0 }), lewa = O.wScenie(P.postoj, P.b + L.bok, L.wys, { x: 0, y: 0, z: 0 }), dx = lewa.x - srodekN.x, dy = lewa.y - srodekN.y;
  let kopie = O.siatki.slice(), n = 0, swieci = false; const SL = ctx.uklad?.SUN, doSlonca = SL ? { x: SL.x - srodekN.x, y: -SL.y - srodekN.y, z: 0 } : null;
  return { obraz: O, dispose() { for (const s of O.siatki) Core3D.scene.remove(s); O.dispose(); },
    /** Raz na klatkę przed rysowaniem; po module stoczni ringu, który co klatkę ustawia te same dwa pasma lamp dla doku R01. */
    klatka(cam) {
      O.ustaw(cam, doSlonca, Core3D.height || 1080); const p = ctx.okr3d?.obrazGracza?.()?.rama?.pos;
      if (p && O.stan.widac) { const X = ctx.u.X + p[0] - srodekN.x, Y = ctx.u.Y + p[1] - srodekN.y, c = O.U.baza.value; m.x = P.postoj + X * c.x + Y * c.y; m.y = P.b - X * c.y + Y * c.x; m.z = p[2]; const moc = mocLamp(m.x, m.y, m.z); swieci = moc > .004; if (swieci) { const w = m.x - P.postoj; ustawSwiatloDoku(cam, srodekN.x + w * c.x, srodekN.y + w * c.y, L.wys, dx, dy, moc); } } else swieci = false;
      if (kopie.length && ++n % 240 === 0) kopie = kopie.filter((s) => !(zwolnijGeometrie(Core3D.renderer, s.geometry) > 0));      // dane są nieruchome i już na karcie: tablice strony (ok. 30 MB) można oddać
    },
    get swieci() { return swieci; }
  };
}
