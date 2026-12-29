// City builder — AGENCI, DOSTAWY: sklep ma zapas towaru, który uzupełniają prawdziwe ciężarówki. Czysty JS, bez three, DOM i Math.random.
//
// Zapas wystarcza na dwie doby. Sklep zamawia, gdy zostaje mu mniej niż na dobę: zwykle w nocy i rano, a gdy jest prawie pusty, o każdej porze. Towar wiezie
// ciężarówka z jednej z najbliższych fabryk albo z magazynu, a w kolonii bez fabryk auto z portu cytadeli. Ciężarówka, która nie dojechała,
// niczego nie przywiozła. Nowy sklep i sklep po wczytaniu zapisu zaczyna z towarem na dobę do dwóch, nigdy z pustymi półkami.
//
// CO WRACA DO GOSPODARKI (`G.dostawy`, tylko do odczytu): { zapas — Map(id sklepu → 0…1), puste — Set(id), wersja, srednio, wDrodze }.
// Sklep trafia do `puste` przy zerze, a wraca od `otwiera`, żeby nie otwierał się i nie zamykał co chwilę. `wersja` rośnie po zmianie `puste`, najwyżej co
// `coWersja` s, bo gospodarka liczy po niej otoczenie całego miasta. Tutaj pusty sklep nikogo nie zwalnia i niczego nie zamyka, skutki ustala gospodarka.
import { AGENCI, PO_CO, NR_POJAZDU, los01 } from './agenciLiczby.js';

const C = AGENCI.dostawy, CO = 8;

export const utworzDostawy = () => ({ id: [], jedzie: new Map(), zmiana: false, wersjaOd: -1e9, stan: { zapas: new Map(), puste: new Set(), wersja: 0, srednio: 1, wDrodze: 0 } });

/** Sekunda `s` (pora doby `t` 0…1): sprzedaż i zamówienia. `skad(nr)` — numer fabryki albo magazynu dla sklepu, −1 — nie ma. Dopisuje wyjazdy do `out`. */
export function dostawy(Q, G, s, t, out, skad) {
  const { B, kot } = G, { zapas, puste } = Q.stan, noc = t >= C.okno[0] && t < C.okno[1];
  G.dostawy = Q.stan;
  for (let i = s % CO; i < Math.max(B.length, Q.id.length); i += CO) {
    const b = B[i], sklep = b && !b.plac && b.typ === 'handlowa', id = sklep ? b.id : null;
    if (Q.id[i] && Q.id[i] !== id) { zapas.delete(Q.id[i]); Q.jedzie.delete(Q.id[i]); if (puste.delete(Q.id[i])) Q.zmiana = true; Q.id[i] = null; }
    if (!sklep || !(b.pracuje > 0) || !kot[i]) continue;                       // bez załogi albo drogi nikt nie sprzedaje i nie zamawia, towar zostaje na półkach
    if (!Q.id[i]) { Q.id[i] = id; zapas.set(id, 0.5 + 0.45 * los01(i, 3, 141)); Q.jedzie.set(id, 0); }
    const z = Math.max(0, zapas.get(id) - CO / (C.dob * AGENCI.doba)), jedzie = Q.jedzie.get(id);
    zapas.set(id, z);
    if (z <= 0 && !puste.has(id)) { puste.add(id); Q.zmiana = true; }
    // zamówienia rozchodzą się po całym oknie, żeby ciężarówki nie wyjechały naraz
    if (z + jedzie * C.ile >= C.zamawia || !(noc || z < C.pilne) || los01(i, s, 61) > (z < C.pilne ? 0.5 : 0.06)) continue;
    const f = Math.max(0, skad(i));
    if (!kot[f] || !B[f]) continue;
    Q.jedzie.set(id, jedzie + 1);
    out.push({ skad: f, dokad: i, kiedy: s, osob: 1, poCo: PO_CO.DOSTAWA, grupa: 'ludzie', pieszo: false, wraca: C.pobyt, nr: s & 63, sklep: id, typ: b.p > 60 ? NR_POJAZDU.ciezarowka : NR_POJAZDU.dostawczy });
  }
  if (Q.zmiana && s - Q.wersjaOd >= C.coWersja) { Q.zmiana = false; Q.wersjaOd = s; Q.stan.wersja++; }
  if (s % CO === 0) { const S = Q.stan; let suma = 0; S.wDrodze = 0; for (const z of zapas.values()) suma += z; for (const n of Q.jedzie.values()) S.wDrodze += n; S.srednio = zapas.size ? suma / zapas.size : 1; }
}
/** Ciężarówka skończyła drogę do sklepu; `udana` — naprawdę dojechała. */
export function dostarczono(Q, d, udana) {
  const { zapas, puste } = Q.stan, id = d.sklep;
  if (!zapas.has(id)) return;                                                  // sklepu już nie ma
  Q.jedzie.set(id, Math.max(0, Q.jedzie.get(id) - 1));
  if (!udana) return;
  const z = Math.min(1, zapas.get(id) + C.ile);
  zapas.set(id, z);
  if (z >= C.otwiera && puste.delete(id)) Q.zmiana = true;
}
