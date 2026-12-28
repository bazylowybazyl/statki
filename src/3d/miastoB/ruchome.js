// PALMA NOVA: EGZEMPLARZE RUCHOME ZESTAWU — atrakcje parku, gondole Koła, wirniki źródła Welonu i statki z rozkładu. Miejsca liczą czyste moduły z czasu
// (`src/game/miastoB/park.js`, `ruch.js`), rysują je te same bufory i materiały co całe miasto (`zestaw.js`), tylko z własną listą.
//
//   const zr = await wczytajZrodla(uklad), spis = spiszRuchome(modele, zr);      przed `ustawEgzemplarze`: ile wierszy zostawić, które modele pominąć
//   const R = utworzRuchome({ modele, spis, uklad, dane: E.dane, od: E.n, listy: L });   R.klatka(oko, czas, widok, skala);
//
// Lista ruchomych powstaje CO KLATKĘ (ok. 300 sztuk, 0,1–0,2 ms): poziom, próg i brzeg kadru są wtedy zawsze z tej samej chwili co miejsce, więc
// wagon nie wskakuje do obrazu ani nie zmienia poziomu z opóźnieniem, jak przy liście przebudowywanej co 6 s.
import { nowaPoza, utworzPark } from '../../game/miastoB/park.js';
import { utworzRameToru } from '../../game/miastoB/kolejka.js';
import { KONIEC_LINII, POZA, pozaDoTablicy, STATKI, utworzRuch } from '../../game/miastoB/ruch.js';
import { maZrodloWelonu, utworzWirniki } from '../../game/miastoB/welon.js';
import { utworzListy } from './zestawListy.js';

// AGENT: adres jako szablon z `import.meta.url` w jednym wyrażeniu: tak rozpoznaje go Vite i pakuje katalog do wydania.
const adres = (nazwa) => new URL(`../../../assets/terra-nova/miasto-b/${nazwa}`, import.meta.url);

/** → { park, welon, statki, braki }: moduły ruchu gotowe do użycia. Brak pliku albo błąd rozkładu wyłącza tylko swoją część. */
export async function wczytajZrodla(uklad) {
  const wy = { park: null, welon: null, statki: null, braki: [] };
  try { const r = await fetch(adres('park-tory.json')); if (!r.ok) throw new Error('park-tory.json ' + r.status); wy.park = utworzPark(await r.json()); } catch (e) { wy.braki.push('ruch parku: ' + (e?.message ?? e)); }
  if (maZrodloWelonu(uklad.orbita)) try { const r = await fetch(adres('welon.json')); if (!r.ok) throw new Error('welon.json ' + r.status); wy.welon = utworzWirniki((await r.json()).wirniki); } catch (e) { wy.braki.push('wirniki Welonu: ' + (e?.message ?? e)); }
  try { wy.statki = utworzRuch(uklad); } catch (e) { wy.braki.push('statki: ' + (e?.message ?? e)); }
  return wy;
}

/** Które egzemplarze się ruszają: [{ zrodlo, id, nr, model }] w kolejności modeli; `pomin` — modele, których miejsc z zestawu już nie trzeba. */
export function spiszRuchome(modele, zrodla) {
  const lista = [], pomin = new Set(), ma = new Map(modele.map((m, i) => [m.id, i]));
  for (const zrodlo of [zrodla.park, zrodla.welon, zrodla.statki]) if (zrodlo) for (const id of zrodlo.idy) {
    const model = ma.get(id); if (model === undefined) continue; if (modele[model].ruch && modele[model].ruch.rodzaj !== 'rejs') pomin.add(id);
    for (let nr = 0; nr < zrodlo.ile(id); nr++) lista.push({ zrodlo, id, nr, model });
  }
  return { lista, pomin, n: lista.length };
}

/**
 * `dane` — tablica egzemplarzy zestawu, `od` — pierwszy wiersz ruchomych, `listy` — wynik `utworzListy` zestawu ({ lista, szkloLista, od, odSzkla } jego
 * tablic, w których ruchome mają swój kawałek na końcu).
 */
export function utworzRuchome({ modele, spis, uklad, dane, od, wspolne }) {
  const n = spis.n, uzyte = [...new Set(spis.lista.map((q) => q.model))], lokalny = new Map(uzyte.map((m, i) => [m, i])), D = dane.subarray(od * 16, (od + n) * 16);
  const E = { n, poz: new Float64Array(n * 3), r: new Float64Array(n), skala: new Float32Array(n), model: new Uint16Array(n), ruch: new Uint8Array(n), start: new Float64Array(0), sr: new Float32Array(0), dane: D };
  /** Statki do efektów (`ruch.js`): na sztukę 16 liczb — miejsce w ramie miasta, oś w przód, ku lewej burcie, w górę, prędkość, moc napędu, wysokość h w planie, widać. */
  const statki = [], S = new Float64Array(spis.lista.filter((q) => q.zrodlo.rodzaj).length * 16), SR = new Float64Array(n * 4), doRamy = utworzRameToru(uklad), CH = new Float64Array(1);
  spis.lista.forEach((q, i) => {
    const m = modele[q.model]; E.model[i] = lokalny.get(q.model); D[i * 16 + 3] = q.model; SR.set([...m.srodek, m.r], i * 4);
    if (q.zrodlo.rodzaj) { const st = q.zrodlo.statek(q.id, q.nr); statki.push({ id: q.id, nr: q.nr, rodzaj: q.zrodlo.rodzaj(q.id), S: st.S, faza: st.faza, i }); }
  });
  const rzeczy = spis.lista.map((q, i) => ({ ...q, i })).filter((q) => !q.zrodlo.rodzaj), zrodlaRzeczy = [...new Set(rzeczy.map((q) => q.zrodlo))], fazy = Float64Array.from(statki, (q) => q.faza);
  // łodzie z zestawu mają krótki kilwater w szkle: na rozkładzie ciągnie go `ruch.js`, prawdziwym torem
  const modeleR = uzyte.map((i) => (modele[i].ruch?.rodzaj === 'rejs' ? { ...modele[i], szklo: null } : modele[i])), { L, przebuduj } = utworzListy(modeleR, E, { ...wspolne, numer: od });
  const wyP = nowaPoza(), SK = new Float64Array(1), q = new Float64Array(POZA.ILE);

  /** Kula egzemplarza `i` z jego wiersza: środek modelu po obrocie, promień ze skalą. */
  function kula(i) {
    const o = i * 16, a = i * 4, sk = D[o + 8], x = SR[a] * sk, y = SR[a + 1] * sk, z = SR[a + 2] * sk, qx = D[o + 4], qy = D[o + 5], qz = D[o + 6], qw = D[o + 7], tx = 2 * (qy * z - qz * y), ty = 2 * (qz * x - qx * z), tz = 2 * (qx * y - qy * x);
    E.poz[i * 3] = D[o] + x + qw * tx + qy * tz - qz * ty; E.poz[i * 3 + 1] = D[o + 1] + y + qw * ty + qz * tx - qx * tz; E.poz[i * 3 + 2] = D[o + 2] + z + qw * tz + qx * ty - qy * tx; E.skala[i] = sk; E.r[i] = SR[a + 3] * sk;
  }
  /** Wiersz egzemplarza `i` z osi w `q` (plan) i skali `SK[0]`: rama miasta, kwaternion, kula. Zostawia w `q` osie w ramie; druga oś (`q[6…8]`) patrzy ku prawej burcie. */
  function wiersz(i) {
    doRamy(q); const o = i * 16, a0 = q[3], a1 = q[4], a2 = q[5], b0 = -q[6], b1 = -q[7], b2 = -q[8], c0 = q[9], c1 = q[10], c2 = q[11], t = a0 + b1 + c2; let x, y, z, w;
    if (t > 0) { const v = Math.sqrt(t + 1) * 2; w = v / 4; x = (b2 - c1) / v; y = (c0 - a2) / v; z = (a1 - b0) / v; }
    else if (a0 > b1 && a0 > c2) { const v = Math.sqrt(1 + a0 - b1 - c2) * 2; w = (b2 - c1) / v; x = v / 4; y = (b0 + a1) / v; z = (c0 + a2) / v; }
    else if (b1 > c2) { const v = Math.sqrt(1 + b1 - a0 - c2) * 2; w = (c0 - a2) / v; x = (b0 + a1) / v; y = v / 4; z = (c1 + b2) / v; }
    else { const v = Math.sqrt(1 + c2 - a0 - b1) * 2; w = (a1 - b0) / v; x = (c0 + a2) / v; y = (c1 + b2) / v; z = v / 4; }
    D[o] = q[0]; D[o + 1] = q[1]; D[o + 2] = q[2]; D[o + 4] = x; D[o + 5] = y; D[o + 6] = z; D[o + 7] = w; D[o + 8] = D[o + 9] = D[o + 10] = SK[0]; kula(i);
  }
  function parkWRuchu() {
    for (let k = 0; k < zrodlaRzeczy.length; k++) zrodlaRzeczy[k].chwila(CH[0]);
    for (let k = 0; k < rzeczy.length; k++) { const p = rzeczy[k], wy = p.zrodlo.pozaTeraz(p.id, p.nr, wyP); q[0] = wy.x; q[1] = wy.g; q[2] = wy.h; q[3] = wy.xx; q[4] = wy.xg; q[5] = wy.xh; q[6] = wy.yx; q[7] = wy.yg; q[8] = wy.yh; q[9] = wy.zx; q[10] = wy.zg; q[11] = wy.zh; SK[0] = wy.widac ? wy.skala : 0; wiersz(p.i); }
  }
  function statkiWRuchu() {
    for (let k = 0; k < statki.length; k++) {
      const st = statki[k], s = k * 16; q[0] = CH[0] + fazy[k]; pozaDoTablicy(st.S, q); const widac = q[0] < KONIEC_LINII ? 1 : 0; S[s + 14] = q[2]; SK[0] = widac; wiersz(st.i);
      // osie modelu w ramie miasta: przód, lewa burta (+Y plików zestawu patrzy ku kosmosowi), góra
      S[s] = q[0]; S[s + 1] = q[1]; S[s + 2] = q[2]; S[s + 3] = q[3]; S[s + 4] = q[4]; S[s + 5] = q[5]; S[s + 6] = -q[6]; S[s + 7] = -q[7]; S[s + 8] = -q[8]; S[s + 9] = q[9]; S[s + 10] = q[10]; S[s + 11] = q[11]; S[s + 12] = q[12]; S[s + 13] = q[13]; S[s + 15] = widac;
    }
  }
  function ustaw(czas) { CH[0] = czas; parkWRuchu(); statkiWRuchu(); }
  ustaw(0);
  return { L, E, statki, pozy: S, n, od,
    /** Model każdego egzemplarza w tabeli zestawu i modele w kolejności rekordów tej listy. */
    modele: spis.lista.map((q) => q.model), wzory: modeleR,
    /** `skala` — mnożnik progów z zestawu. */
    klatka(oko, czas, widok, skala) { ustaw(czas); przebuduj(oko, czas, widok, skala); },
    ustaw
  };
}
