// GRUPY NA KARCIE: jedna pula dla wielu modeli. Procesor mówi tylko, gdzie co stoi; karta co klatkę wybiera z każdego egzemplarza grupy (≤ 128 trójkątów), które są
// w kadrze, patrzą na oko i mają błąd mniejszy niż piksel, a rysuje je jeden rozkaz pośredni na klasę wielkości. Modele: `scripts/grupy-modeli.mjs`.
//
// Moduł nie zna miasta. Dostaje:
//   `zrodla`  [{ klucz, wierzcholki, grupy, indeks, slowa(cel: Uint32Array, od) }]: grupy i indeks z pliku `.grp`, `slowa` pakuje wierzchołki po `wektory` × 4 słowa,
//   `bryla`   { kula(rek, srodek, r) → { p, r }, os(rek, os, srodek) → vec3, bezStozka(rek, r) → bool }: to samo przekształcenie, które robi wierzchołek materiału,
//   rekordy egzemplarzy po `rekord` × vec4 (`miejsce(nr)` daje je materiałowi).
// Kto patrzy, ten ma swój WIDOK (`widok()`): oko kamery i Słońce wybierają z tej samej puli własne grupy i mają własny rysunek.
// AGENT: `kula` musi obejmować grupę PO przekształceniu (gięcie, ruch), inaczej kawałki domu znikają na brzegu kadru.
import * as THREE from 'three/webgpu';
import {
  Fn, If, Loop, Return, atomicAdd, atomicMin, atomicStore, bitcast, dot, float, instanceIndex, invocationLocalIndex, length, max, min, storage, uint, uniform, uniformArray, uvec2, uvec4, vec3, vec4,
  vertexIndex, workgroupId
} from 'three/tsl';
import { oddajKopieCpu } from '../tsl/kopiaCpu.js';
import { LICZB_GRUPY } from './plikGrup.js';

/** Grup w bloku: blok to jedna grupa robocza drugiego kernela. */
export const BLOK = 64;
/** Klasy wielkości [najwięcej trójkątów, miejsc na liście]. Rysunek ma stałą liczbę wierzchołków, więc mała grupa w dużej klasie marnuje resztę. */
export const KLASY = Object.freeze([[128, 1 << 19], [72, 1 << 18], [28, 1 << 17]]);
const MAX_BLOKOW = 65535, BITY_OD = 25;
/** Najwięcej trójkątów w puli: tyle mieści wpis listy. */
export const MAX_TROJKATOW = 2 ** BITY_OD - 1;
// AGENT: grupy leżą we float32, a ten liczy dokładnie tylko do 2^24. Początek grupy jest więc w dwóch częściach: niska w słowie 10, wysoka w słowie 11 nad liczbą trójkątów (8 bitów) i znakiem ruchu (bit 8).
const OD_NISKO = 2 ** 20;
/** Zapas stożka normalnych na lekkie gięcie: ściana wygięta mniej, niż wynosi próg `bezStozka`, ma normalne rozchylone o tyle bardziej. */
const LUZ_STOZKA = 0.015;
const zm = (typ, w) => { const z = typ(0).toVar(); z.assign(w); return z; };
const suma = (k, i) => KLASY.slice(0, k).reduce((s, q) => s + q[i], 0);

/** Kule kul: środek ważony pudłem środków, promień do najdalszej. */
function obejmij(kule) {
  const lo = [1e30, 1e30, 1e30], hi = [-1e30, -1e30, -1e30]; for (const q of kule) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], q[k] - q[3]); hi[k] = Math.max(hi[k], q[k] + q[3]); }
  const s = lo.map((v, k) => (v + hi[k]) / 2); let r = 0; for (const q of kule) r = Math.max(r, Math.sqrt((q[0] - s[0]) ** 2 + (q[1] - s[1]) ** 2 + (q[2] - s[2]) ** 2) + q[3]);
  return [...s, r];
}

/**
 * Tablice puli z listy źródeł: wierzchołki i indeksy jedno za drugim, grupy wyrównane do bloków tak, żeby blok miał grupy jednego poziomu.
 * `wczesniej` (0…1) — bryła daleka wchodzi przy tylu razy mniejszym błędzie, niż ma. Przesuwa się tylko granica między ostatnim zwykłym poziomem a pierwszym dalekim:
 * zwykłe poziomy, które zaczynałyby się za nią, wypadają, a dalsze pudła zostają na swoim miejscu.
 */
export function zlozPule(zrodla, wektory, wczesniej = 1) {
  const SLOW = 4 * wektory;
  let nv = 0, nt = 0; const bloki = [], opis = new Map(), kulaGrupy = (g, i) => [g[i], g[i + 1], g[i + 2], g[i + 3]];
  for (const z of zrodla) {
    const n = z.grupy.length / LICZB_GRUPY, wg = new Map(), blok0 = bloki.length;
    // Bryła daleka ma własne wierzchołki, za wierzchołkami modelu.
    const daleka = (o) => z.indeks[3 * z.grupy[o + 10]] >= z.wierzcholki; let pierwsza = Infinity; if (wczesniej < 1 && z.dodatki) for (let o = 0; o < z.grupy.length; o += LICZB_GRUPY) if (daleka(o)) pierwsza = Math.min(pierwsza, z.grupy[o + 8]);
    const granica = pierwsza * wczesniej;
    for (let i = 0; i < n; i++) {
      const o = i * LICZB_GRUPY; let blad = z.grupy[o + 8], rodzic = z.grupy[o + 9];
      if (granica < Infinity && z.grupy[o + 11] < 256) { if (daleka(o)) { if (blad === pierwsza) blad = granica; } else if (blad >= granica) continue; else rodzic = Math.min(rodzic, granica); }
      const k = blad + '|' + rodzic; (wg.get(k) ?? wg.set(k, { blad, rodzic, l: [] }).get(k)).l.push(o);
    }
    for (const { blad, rodzic, l } of wg.values()) for (let i = 0; i < l.length; i += BLOK) { const c = l.slice(i, i + BLOK); bloki.push({ z, c, kula: obejmij(c.map((o) => kulaGrupy(z.grupy, o))), blad, rodzic, ruch: c.some((o) => z.grupy[o + 11] > 255), nv, nt }); }
    opis.set(z.klucz, { nr: opis.size, blok0, blokow: bloki.length - blok0, ruch: bloki.slice(blok0).some((b) => b.ruch), kula: obejmij(bloki.slice(blok0).map((b) => b.kula)), nv, nt });
    nv += z.wierzcholki + (z.dodatki?.ile ?? 0); nt += z.indeks.length / 3;
  }
  if (nt > MAX_TROJKATOW) throw new Error(`pula grup: ${nt} trójkątów, limit ${MAX_TROJKATOW}`);
  const slowa = new Uint32Array(nv * SLOW), indeks = new Uint32Array(nt * 3), grupy = new Float32Array(bloki.length * BLOK * 12), tab = new Float32Array(bloki.length * 8), zr = new Float32Array(Math.max(1, zrodla.length) * 8);
  for (const z of zrodla) { const q = opis.get(z.klucz); z.slowa(slowa, q.nv * SLOW); for (let i = 0, o = q.nt * 3; i < z.indeks.length; i++) indeks[o + i] = z.indeks[i] + q.nv; zr.set([...q.kula, q.blok0, q.blokow, +q.ruch, 0], q.nr * 8); }
  bloki.forEach((b, n) => {
    tab.set([...b.kula, b.blad, b.rodzic, b.c.length, +b.ruch], n * 8);
    b.c.forEach((o, i) => { const c = (n * BLOK + i) * 12; for (let k = 0; k < 8; k++) grupy[c + k] = b.z.grupy[o + k]; grupy[c + 8] = b.blad; grupy[c + 9] = b.rodzic; const od = b.z.grupy[o + 10] + b.nt; grupy[c + 10] = od % OD_NISKO; grupy[c + 11] = b.z.grupy[o + 11] + 512 * Math.floor(od / OD_NISKO); });
  });
  return { slowa, indeks, grupy, bloki: tab, zrodla: zr, opis, wierzcholkow: nv, trojkatow: nt, ileBlokow: bloki.length };
}

/** `prog` — dopuszczalny błąd [piksele obrazu], `progDalekiej` — osobny dla pierwszej bryły dalekiej (ściana ze średnią barwą okien): większy usuwa mruganie drobnych okien, a kształt domu zostaje dokładny. */
export function utworzGrupy({ nazwa, zrodla, bryla, wektory = 4, rekord = 3, maxMiejsc = 65536, prog = 1, progDalekiej = prog }) {
  const T = zlozPule(zrodla, wektory, Math.min(1, prog / progDalekiej)), bufory = [], buf = (t, k, n) => { const a = new THREE.StorageBufferAttribute(t, k); a.name = `${nazwa}: ${n}`; bufory.push(a); return a; };
  const bSlowa = buf(T.slowa, 4, 'wierzchołki'), bIndeks = buf(T.indeks, 1, 'indeksy'), bGrupy = buf(T.grupy, 4, 'grupy'), bBloki = buf(T.bloki, 4, 'bloki'), bZrodla = buf(T.zrodla, 4, 'źródła');
  const bRekordy = buf(new Float32Array(maxMiejsc * rekord * 4), 4, 'egzemplarze'), bStoi = buf(new Uint32Array(maxMiejsc * 2), 2, 'co stoi'), ile = uniform(0, 'uint');
  let doOddania = 5;
  const cz = (a, typ) => storage(a, typ, a.count).toReadOnly(), zap = (a, typ) => storage(a, typ, a.count);
  const stan = { stoi: 0, wierzcholkow: T.wierzcholkow, trojkatow: T.trojkatow, blokow: T.ileBlokow, mb: +((T.slowa.byteLength + T.indeks.byteLength + T.grupy.byteLength + T.bloki.byteLength + bRekordy.array.byteLength) / 1048576).toFixed(1) }, widoki = [];

  /** `tylne` — rysuje się tył ścian, jak w mapie cienia (three zamienia w niej strony): wypadają grupy zwrócone całe przodem. */
  function widok(jaki = 'oko', { tylne = false } = {}) {
    const nazwaW = `${nazwa} (${jaki})`, bLista = buf(new Uint32Array(MAX_BLOKOW * 4), 4, `bloki w kadrze, ${jaki}`), bPara = buf(new Uint32Array(2 * suma(KLASY.length, 1)), 2, `grupy w kadrze, ${jaki}`);
    const rozkazBlokow = new THREE.IndirectStorageBufferAttribute(new Uint32Array([0, 1, 1]), 1), rozkaz = new THREE.IndirectStorageBufferAttribute(new Uint32Array(KLASY.flatMap(([n], k) => [3 * n, 0, 3 * suma(k, 0), 0])), 1);
    bufory.push(rozkazBlokow, rozkaz);
    const licznikB = storage(rozkazBlokow, 'uint', 3).toAtomic(), liczniki = storage(rozkaz, 'uint', rozkaz.count).toAtomic(), ILE = (k) => liczniki.element(uint(4 * k + 1));
    const U = { ile, oko: uniform(new THREE.Vector3()), naMetr: uniform(0), stale: uniform(0), blisko: uniform(1), plany: uniformArray(Array.from({ length: 6 }, () => new THREE.Vector4()), 'vec4') };

    const wKadrze = (p, r) => { const w = zm(float, 1e9); for (let i = 0; i < 5; i++) { const q = U.plany.element(i); w.assign(min(w, dot(q.xyz, p).add(q.w))); } return w.greaterThan(r.negate()); };
    const rekordy = (nr) => { const R = cz(bRekordy, 'vec4'); return Array.from({ length: rekord }, (_, k) => zm(vec4, R.element(nr.mul(uint(rekord)).add(uint(k))))); };

    const zeruj = Fn(() => { atomicStore(licznikB.element(uint(0)), uint(0)); KLASY.forEach((_, k) => atomicStore(ILE(k), uint(0))); })().compute(1, [1]);
    zeruj.name = `${nazwaW}: zerowanie`;

    // Egzemplarz → bloki jego źródła, które mają poziom pasujący do odległości i są w kadrze.
    const wybierzBloki = Fn(() => {
      If(instanceIndex.greaterThanEqual(U.ile), () => { Return(); });
      const s = zm(uvec2, cz(bStoi, 'uvec2').element(instanceIndex)), Z = cz(bZrodla, 'vec4'), z0 = zm(vec4, Z.element(s.y.mul(uint(2)))), z1 = zm(vec4, Z.element(s.y.mul(uint(2)).add(uint(1)))), rek = rekordy(s.x), K = bryla.kula(rek, z0.xyz, z0.w);
      // Część ruchoma może wyjść poza kulę policzoną w spoczynku, więc jej źródła i bloku nie wolno odrzucić po kadrze.
      If(wKadrze(K.p, K.r).or(z1.z.greaterThan(0.5)), () => {
        const t = zm(float, U.stale.add(U.naMetr.mul(max(U.blisko, length(K.p.sub(U.oko)).sub(K.r))))), B = cz(bBloki, 'vec4'), lista = zap(bLista, 'uvec4');
        Loop({ start: uint(0), end: uint(z1.y), type: 'uint', condition: '<' }, ({ i }) => {
          const nr = zm(uint, uint(z1.x).add(i)), b1 = zm(vec4, B.element(nr.mul(uint(2)).add(uint(1))));
          If(b1.x.lessThanEqual(t).and(b1.y.greaterThan(t)), () => {
            const b0 = zm(vec4, B.element(nr.mul(uint(2)))), k = bryla.kula(rek, b0.xyz, b0.w);
            If(wKadrze(k.p, k.r).or(b1.w.greaterThan(0.5)), () => { const m = zm(uint, atomicAdd(licznikB.element(uint(0)), uint(1))); If(m.lessThan(uint(MAX_BLOKOW)), () => { lista.element(m).assign(uvec4(nr, s.x, bitcast(t, 'uint'), uint(0))); }); });
          });
        });
      });
    })().computeKernel([64]);
    wybierzBloki.name = `${nazwaW}: egzemplarze`; wybierzBloki.setCount([0, 1, 1]);
    const przytnijBloki = Fn(() => { atomicMin(licznikB.element(uint(0)), uint(MAX_BLOKOW)); })().compute(1, [1]);
    przytnijBloki.name = `${nazwaW}: granica bloków`;

    // Blok → grupy: poziom, kadr, strona ściany.
    const wybierzGrupy = Fn(() => {
      const w = zm(uvec4, cz(bLista, 'uvec4').element(workgroupId.x)), G = cz(bGrupy, 'vec4'), g = zm(uint, w.x.mul(uint(BLOK)).add(invocationLocalIndex).mul(uint(3))), g2 = zm(vec4, G.element(g.add(uint(2)))), t = zm(float, bitcast(w.z, 'float'));
      If(g2.w.greaterThan(0.5).and(g2.x.lessThanEqual(t)).and(g2.y.greaterThan(t)), () => {
        // Równoległe światło nie ma oka: `U.oko` niesie wtedy kierunek, w którym patrzy.
        const w11 = zm(uint, uint(g2.w)), ruch = zm(float, float(w11.shiftRight(uint(8)).bitAnd(uint(1)))), ile = zm(uint, w11.bitAnd(uint(255))), odG = zm(uint, uint(g2.z).add(w11.shiftRight(uint(9)).mul(uint(OD_NISKO)))), widac = zm(float, 1), rek = rekordy(w.y);
        If(ruch.lessThan(0.5), () => {
          const g0 = zm(vec4, G.element(g)), g1 = zm(vec4, G.element(g.add(uint(1)))), k = bryla.kula(rek, g0.xyz, g0.w), d = zm(vec3, U.stale.greaterThan(0).select(U.oko, k.p.sub(U.oko)).mul(tylne ? -1 : 1));
          If(wKadrze(k.p, k.r).not(), () => { widac.assign(0); }).ElseIf(g1.w.lessThan(0.999).and(bryla.bezStozka(rek, g0.w).not()), () => {
            If(dot(d, bryla.os(rek, g1.xyz, g0.xyz)).greaterThanEqual(g1.w.add(LUZ_STOZKA).mul(length(d)).add(U.stale.greaterThan(0).select(float(0), k.r))), () => { widac.assign(0); });
          });
        });
        If(widac.greaterThan(0.5), () => {
          const wpis = uvec2(odG.bitOr(ile.sub(uint(1)).shiftLeft(uint(BITY_OD))), w.y), para = zap(bPara, 'uvec2');
          const daj = (k) => { const m = zm(uint, atomicAdd(ILE(k), uint(1))); If(m.lessThan(uint(KLASY[k][1])), () => { para.element(m.add(uint(suma(k, 1)))).assign(wpis); }); };
          If(ile.greaterThan(uint(KLASY[1][0])), () => daj(0)).ElseIf(ile.greaterThan(uint(KLASY[2][0])), () => daj(1)).Else(() => daj(2));
        });
      });
    })().computeKernel([BLOK]);
    wybierzGrupy.name = `${nazwaW}: grupy`; wybierzGrupy.setCount(rozkazBlokow);
    const przytnijGrupy = Fn(() => { KLASY.forEach(([, n], k) => atomicMin(ILE(k), uint(n))); })().compute(1, [1]);
    przytnijGrupy.name = `${nazwaW}: granice list`;
    const kernele = [zeruj, wybierzBloki, przytnijBloki, wybierzGrupy, przytnijGrupy];

    // ── Wierzchołek: `slowo(k)` — k-ty uvec4 wierzchołka, `miejsce(k)` — k-ty vec4 rekordu egzemplarza ──
    // AGENT: każde wołanie buduje NOWE węzły. three zapisuje wspólny węzeł tam, gdzie pada pierwszy raz, więc użyty najpierw w `If` byłby zerem poza gałęzią.
    const nrKlasy = (daj) => { let w = uint(daj(0)); for (let k = 1; k < KLASY.length; k++) w = vertexIndex.greaterThanEqual(uint(3 * suma(k, 0))).select(uint(daj(k)), w); return w; };
    const W = { para: cz(bPara, 'uvec2'), indeks: cz(bIndeks, 'uint'), slowa: cz(bSlowa, 'uvec4'), rekordy: cz(bRekordy, 'vec4') };      // bufor raz na shader: karta ma ich osiem na etap
    const wpis = () => W.para.element(instanceIndex.add(nrKlasy((k) => suma(k, 1))));
    const nrW = () => {
      const w = wpis().x, od = w.bitAnd(uint(2 ** BITY_OD - 1)).mul(uint(3)), ostatni = w.shiftRight(uint(BITY_OD)).mul(uint(3)).add(uint(2));
      return W.indeks.element(od.add(min(vertexIndex.sub(nrKlasy((k) => 3 * suma(k, 0))), ostatni)));      // rogi ponad liczbę trójkątów grupy zwijają się w jeden punkt
    };
    const wierzcholek = { slowo: (k) => W.slowa.element(nrW().mul(uint(wektory)).add(uint(k))), miejsce: (k) => W.rekordy.element(wpis().y.mul(uint(rekord)).add(uint(k))) };

    const geometria = new THREE.InstancedBufferGeometry(), atrapa = new THREE.BufferAttribute(new Float32Array(9 * suma(KLASY.length, 0)), 3);
    geometria.setAttribute('position', atrapa); geometria.setAttribute('normal', atrapa); geometria.setDrawRange(0, 3 * suma(KLASY.length, 0)); geometria.instanceCount = 1; geometria.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9);
    geometria.setIndirect(rozkaz, KLASY.map((_, k) => 16 * k));

    const _m = new THREE.Matrix4(), _w = new THREE.Matrix4(), _o = new THREE.Matrix4(), rozmiarStoi = wybierzBloki.count;
    const w = {
      jaki, geometria, wierzcholek, kernele, rozkaz, rozkazBlokow, prog, ustawRozmiar() { rozmiarStoi[0] = Math.ceil(stan.stoi / 64); },
      /** Lista grup do rysunku [trójkąt | liczba − 1 << 25, miejsce] po klasach (`KLASY`): testy i narzędzia. */
      geometriaPary: () => bPara.array, plany: () => U.plany.array,
      /** Oko i kadr tej klatki. `wys` — wierszy obrazu (albo mapy cienia). `miejsce` — `matrixWorld` grupy, w której stoi pula (bez skali), gdy nie jest to początek świata. Macierze muszą być aktualne. */
      kamera(kam, wys, miejsce = null) {
        _m.multiplyMatrices(kam.projectionMatrix, kam.matrixWorldInverse); _w.copy(kam.matrixWorld); if (miejsce) { _m.multiply(miejsce); _w.premultiply(_o.copy(miejsce).invert()); } const e = _m.elements, P = U.plany.array, plan = (i, znak, r) => { const a = e[3] + znak * e[r], b = e[7] + znak * e[4 + r], c = e[11] + znak * e[8 + r], d = e[15] + znak * e[12 + r], l = Math.sqrt(a * a + b * b + c * c) || 1; P[i].set(a / l, b / l, c / l, d / l); };
        plan(0, 1, 0); plan(1, -1, 0); plan(2, 1, 1); plan(3, -1, 1);
        const m = _w.elements, piksel = this.prog * 2 / (kam.projectionMatrix.elements[5] * wys);      // [m] przy `prog` pikselach: w perspektywie na metr odległości, w rzucie równoległym wszędzie tyle samo
        if (kam.isPerspectiveCamera) { U.oko.value.set(m[12], m[13], m[14]); P[4].set(-m[8], -m[9], -m[10], m[8] * m[12] + m[9] * m[13] + m[10] * m[14]); U.blisko.value = kam.near || 0.5; U.naMetr.value = piksel; U.stale.value = 0; }
        else { U.oko.value.set(-m[8], -m[9], -m[10]); P[4].set(0, 0, 0, 1); U.naMetr.value = 0; U.stale.value = piksel; }      // przed światłem zostaje wszystko: dom za bliską płaszczyzną też rzuca cień
      },
      licz(renderer) { renderer.compute(kernele); },
      zwolnij() { geometria.dispose(); for (const k of kernele) k.dispose(); }
    };
  widoki.push(w); return w;
  }

  return {
    nazwa, stan, widok, widoki, rekordy: bRekordy, stoi: bStoi, opis: T.opis,
    /** Ile egzemplarzy stoi: `stoi.array` ma pary (miejsce rekordu, numer źródła). Zmienione zakresy zgłasza ten, kto pisze. */
    ustawIle(n) { stan.stoi = n; ile.value = n; for (const w of widoki) w.ustawRozmiar(); },
    /**
     * Oddaje pamięć strony: modele (setki MB) po wysłaniu czyta już tylko karta. Wołać co klatkę po rysunku, aż odda 0 (tyle buforów jeszcze czeka na wysłanie). Rekordy i lista „co stoi” zostają, bo pisze je procesor.
     */
    oddajKopie(renderer) { return doOddania > 0 ? (doOddania = oddajKopieCpu(renderer, [bSlowa, bIndeks, bGrupy, bBloki, bZrodla])) : 0; },
    /** Pula to kilkaset MB na karcie, a three samo zwalnia tylko atrybuty geometrii. Wołać po klatce, w której nikt już z niej nie rysuje. */
    zwolnij(renderer) { for (const w of widoki) w.zwolnij(); for (const a of bufory) renderer._attributes?.delete(a); bufory.length = 0; }
  };
}
