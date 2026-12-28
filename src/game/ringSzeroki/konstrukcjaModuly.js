// SPIS MODUŁÓW KONSTRUKCJI (czysty): klucz → funkcja szczegółowości. Ta sama lista i kolejność służy obrazowi, wypiekowi światła i testom.
import { BRZEG_GRODZI, POLA_PLECOW, PRZESEL_KLAMRY } from './konstrukcja.js';
import { drobnica, komora, maszynyDal, naciagi, obrecz, ramaZyroskopu, reaktor, rurociagi, sterownia, suwnica, wymiennik, zyroskop } from './konstrukcjaMaszyny.js';
import { KAWALKOW_KLAMRY, generator, generatorDal, generatorWirnik, glowica, gzyms, grodz, koniecSciany, klamra, klamraSrodek, koryto, podpora, pole, prety, rogi, sciana, sklepienie, trzon, wrota, zebro } from './konstrukcjaSiatki.js';

/** Moduł pola na przęśle `k` rytmu klamry: przy samej klamrze pole jest węższe (L — klamra po lewej, P — po prawej), dok stoi środkiem i się mieści. */
export const nazwaPola = (uklad, k) => `pole${uklad[k]}${uklad[k] === 'd' ? '' : k === 0 ? 'L' : k === PRZESEL_KLAMRY - 1 ? 'P' : ''}`;
/** Szczegółowości modułu (0…3). */
export const POZIOMOW = 4;
/** `krok` — długość przęsła [km]. → [{ id, siatka(det) → siatka albo null, zasieg? }]; `zasieg`: 'blisko' — tylko poziomy 0 i 1, 'przy oku' — tylko pierwsze kilometry. */
export function modulyKonstrukcji(krok) {
  const w = []; for (let i = 0; i < KAWALKOW_KLAMRY; i++) w.push(['klamra' + i, (d) => klamra(i, d)]);
  w.push(['klamra-srodek', klamraSrodek], ['sciana', (d) => sciana(krok, d)], ['brama', (d) => sciana(krok, d, true)], ['sciana-generator', (d) => sciana(krok, d, false, true)], ['glowica', glowica], ['trzon', trzon], ['koniec', koniecSciany], ['grodz', (d) => grodz(krok, d)], ['grodz-od', (d) => grodz(krok, d, BRZEG_GRODZI.od / 1000)], ['grodz-do', (d) => grodz(krok, d, BRZEG_GRODZI.do / 1000)], ['prety', prety], ['zebro0', (d) => zebro(d, 0)], ['zebro1', (d) => zebro(d, 1)], ['zebro1-krotkie', (d) => zebro(d, 2)], ['rogi', rogi], ['wrota', wrota], ['podpora', podpora], ['koryto', (d) => koryto(krok, d)], ['sklepienie', (d) => sklepienie(krok, d)], ['gzyms', (d) => gzyms(krok, d)], ['zebro0-krotkie', (d) => zebro(d, 3)]);
  for (const id of [...new Set(POLA_PLECOW.flatMap((q) => [...q].map((_, k) => nazwaPola(q, k))))].sort()) w.push([id, (d) => pole(krok, id[4], d, id.slice(5))]);
  // maszynownia: z bliska osobne maszyny, dalej jedna bryła na odmianę arkady, tuż przy oku drobnica
  const M = [['komora', (d) => komora(krok, d)], ['obrecz', obrecz], ['zyroskop', zyroskop], ['zyroskop-rama', ramaZyroskopu], ['naciagi', (d) => naciagi(krok, d)], ['reaktor', reaktor], ['wymiennik', wymiennik], ['rurociagi', (d) => rurociagi(krok, d)], ['suwnica', suwnica], ['sterownia', sterownia], ['generator', generator], ['generator-wirnik', generatorWirnik]], b = (f) => f().siatka();
  return [...w.map(([id, f]) => ({ id, siatka: (d) => f(d).siatka() })), ...M.map(([id, f]) => ({ id, zasieg: 'blisko', siatka: (d) => (d < 2 ? f(d).siatka() : null) })), ...[...'ABCDK'].map((q) => ({ id: 'maszyny-' + q, siatka: (d) => (d > 1 ? maszynyDal(krok, q, d, generatorDal).siatka() : null) })), { id: 'drobnica', zasieg: 'przy oku', siatka: (d) => (d ? null : b(() => drobnica(krok))) }];
}
/** Wszystkie siatki naraz: [{ id, poziomy: [siatka × 4] }], w kolejności spisu. */
export const zbudujModuly = (krok) => modulyKonstrukcji(krok).map(({ id, siatka, zasieg }) => ({ id, zasieg, poziomy: Array.from({ length: POZIOMOW }, (_, d) => siatka(d)) }));
/** Skrót kształtu do sprawdzenia, czy wypiek światła pasuje do siatek. */
export function odciskModulow(M) {
  let h = 2166136261; for (const m of M) for (const g of m.poziomy) { if (!g) continue; h = Math.imul(h ^ g.n, 16777619); h = Math.imul(h ^ g.trojkaty, 16777619); for (let i = 0; i < g.pos.length; i += 7) h = Math.imul(h ^ Math.round(g.pos[i] / 50), 16777619); } return h >>> 0;
}
