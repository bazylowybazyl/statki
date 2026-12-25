// NOWA GRA — PALMA NOVA: przełącznik w grze, dane układu i miejsca startu (bez three i DOM). Klej: `modul.js`, układ:
// `src/game/miastoB/uklad.js`, umowa: docs/nowa-gra/KONTRAKT-miasto-rozrywki-w-grze.md.
import { odczytajBryly } from '../../game/miastoB/lot.js';
import { utworzUkladB } from '../../game/miastoB/uklad.js';
import { ustawMiastoB } from '../../game/miastoB/wyciecia21.js';

/**
 * Rejestruje go `start.js` PRZED budową świata: ring od razu powstaje z ujściem Zapadliska i bez domów, które miasto zastępuje.
 * TYMCZASOWY: czeka na ocenę użytkownika w grze, potem Palma Nova zostaje w ringu na stałe.
 */
export const PRZELACZNIK_MIASTA = Object.freeze({
  id: 'miastoRozrywki', nazwa: 'Miasto rozrywki', krotko: 'miasto rozrywki', tryb: 'przeladuj', domyslna: 'palma',
  opis: 'Drugie miasto ringu Terra Novy, za tunelem szybkiej kolei. Palma Nova: morze przy samym kanale, Zapadlisko z półświatkiem, Koło Fortuny, palma z tarasami wody, kasyna i wielka kolejka. Dawne miasto: te same domy co na reszcie ringu. Miejsca startu „Palma Nova” są na liście „Podejście do ringu”.',
  opcje: Object.freeze([{ wartosc: 'palma', etykieta: 'Palma Nova' }, { wartosc: 'dawne', etykieta: 'dawne miasto' }])
});
/** Czy ring ma miasto rozrywki. Bez wpisu w rejestrze (dema, testy ze skróconym rejestrem) — nie. */
export const miastoWlaczone = (R) => !!R?.ma?.(PRZELACZNIK_MIASTA.id) && R.wartosc(PRZELACZNIK_MIASTA.id) === 'palma';

const plik = (nazwa) => ({ 'uklad.json': new URL('../../../assets/terra-nova/miasto-b/uklad.json', import.meta.url), 'uklad-mapy.bin': new URL('../../../assets/terra-nova/miasto-b/uklad-mapy.bin', import.meta.url), 'osiedla.json': new URL('../../../assets/terra-nova/miasto-b/osiedla.json', import.meta.url), 'miasto-b.json': new URL('../../../assets/terra-nova/miasto-b/miasto-b.json', import.meta.url), 'bryly.bin': new URL('../../../assets/terra-nova/miasto-b/bryly.bin', import.meta.url) })[nazwa];
async function pobierz(nazwa, jak) {
  const w = await fetch(plik(nazwa));
  if (!w.ok) throw new Error(`Palma Nova: ${nazwa} ${w.status}`);
  return w[jak]();
}
/** Serwer potrafi rozpakować plik po drodze, więc gzip poznajemy po nagłówku. */
export async function rozpakuj(bufor) {
  const b = new Uint8Array(bufor);
  return b[0] === 0x1f && b[1] === 0x8b ? new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()) : b;
}
/** Dane układu z plików: { dane, mapy (rozpakowane bajty), osiedla, bastiony, bryly (pole odległości budowli albo null) }. */
export async function wczytajDaneMiasta() {
  const [dane, spakowane, osiedla, zestaw, pole] = await Promise.all([pobierz('uklad.json', 'json'), pobierz('uklad-mapy.bin', 'arrayBuffer'), pobierz('osiedla.json', 'json'), pobierz('miasto-b.json', 'json').catch(() => null), pobierz('bryly.bin', 'arrayBuffer').catch(() => null)]);
  const bryly = pole && odczytajBryly(await rozpakuj(pole)), odcisk = zestaw && Object.entries(zestaw.czesci).map(([k, c]) => `${k}:${c.odcisk}`).sort().join(' ');
  if (bryly && odcisk && bryly.odcisk !== odcisk) console.warn('Palma Nova: pole budowli do lotu jest ze starszego zestawu, puść scripts/miasto-b-bryly.mjs');
  return { dane, mapy: await rozpakuj(spakowane), osiedla, bastiony: maBastiony(zestaw), bryly };
}
/** Bastiony zastępują całe żebra przęseł 1007 i 1011, ale dopiero, gdy ich modele są w zestawie. */
export const maBastiony = (zestaw) => { const m = zestaw?.modele ?? zestaw?.czesci ?? {}; const ids = Array.isArray(m) ? m.map((q) => q.id) : Object.keys(m); return ['bastion_zach', 'bastion_wsch'].every((id) => ids.includes(id)); };

/** Wołać z wejściem układu stoczni PRZED `ukladStoczni`, po przerwie na tor. Zwraca układ miasta albo null. */
export function otworzMiasto(R, wejscie, D) {
  if (!wejscie?.orbita || !D || !miastoWlaczone(R)) return null;
  const uklad = utworzUkladB({ orbita: wejscie.orbita, dane: D.dane, mapy: D.mapy, osiedla: D.osiedla });
  uklad.bryly = D.bryly ?? null; uklad.osiedla = D.osiedla ?? null;      // osiedla: ta sama granica z dawnym miastem powstaje w rdzeniu (`ring/budowa.js`)
  ustawMiastoB(wejscie.orbita, uklad, { bastiony: D.bastiony });
  return uklad;
}

/** Miejsca startu [x, g, h] w planie: kanał za rampą (okręt na osi, dziób w kierunku lotu) i otwarta woda Redy Zachodniej. */
export const STARTY_MIASTA = Object.freeze({ PALMA: Object.freeze([0, -2160, 419]), LAGUNA: Object.freeze([1300, 1700, 520]) });
const ETYKIETY = { PALMA: ['Palma Nova: wyjazd z rampy', 'Palma Nova, rampa'], LAGUNA: ['Palma Nova: nad laguną', 'Palma Nova, laguna'] };
/** Dopisuje miejsca startu do listy podejść ringu i do punktów układu. Bez miasta lista wraca bez zmian. */
export function zPodejsciamiMiasta(lista, uklad) {
  const U = uklad?.droga?.orbita?.miastoB?.uklad, S = uklad?.srodekRingu;
  if (!U || !uklad.punkty?.podejscia) return lista;
  for (const [id, [x, g, h]] of Object.entries(STARTY_MIASTA)) { const p = U.naRing(x, g, h, {}); uklad.punkty.podejscia[id] = { x: S.x + p.x, y: S.y + p.y, z: p.z, kurs: p.kurs }; }
  return { ...lista, opcje: [...lista.opcje, ...Object.keys(STARTY_MIASTA).map((wartosc) => ({ wartosc, etykieta: ETYKIETY[wartosc][0], krotko: ETYKIETY[wartosc][1] }))] };
}
