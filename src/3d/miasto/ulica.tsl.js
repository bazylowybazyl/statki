// ULICA MIASTA: jezdnia, krawężnik i chodnik na prawdziwych teksturach (użytkownik 2026-12-28 o ulicy: „slop. / mamy cos nie tak
// z materialami - drigo,chodzniki,latarnie - wszystko do poprawy”). Dokłada się do materiału gruntu (`gruntMiasta3D.js`, opcja `ulica`)
// i podmienia rodzaje jezdnia, kreska, zebra, farba, chodnik, sciezka, bruk, plyta, kraweznik, beton. Reszta gruntu zostaje dawna.
//
// Tekstury: `assets/miasto/ulica.bin` (`scripts/miasto/tekstury-ulicy.py`, zdjęcia ambientCG, licencja CC0), dwie tablice po dziewięć warstw:
// BC7 barwa i szorstkość albo wysokość, BC5 normalna, razem 24 MB na karcie i dwa próbniki. Położenie bierze się z metrów drogi (s wzdłuż,
// t w poprzek), więc koleiny, łaty, studzienki i kratki leżą tam, gdzie na drodze, bez nowej geometrii. Każda płyta losuje jeden z 36 kamieni
// ze zdjęcia, asfalt miesza dwa obroty.
//
// GŁĘBIA (`pom`): do 10 m od oka wzrok maszeruje w głąb fug, ziaren i kratki, do 20 m to gaśnie, dalej zostaje sama normalna i marsz się nie
// wykonuje. Kierunek liczy się z pochodnych metrów drogi, więc działa na łuku i zboczu. Fugi płyt mają głębokość ze wzoru, bez próbek.
//
// AGENT: próbki przez `grad` z pochodnych sprzed gałęzi. Normalna w teksturze ma y w górę zdjęcia, a współrzędna v rośnie w dół: stąd minus.
import * as THREE from 'three/webgpu';
import {
  Break, Fn, If, Loop, abs, clamp, cross, dFdx, dFdy, dot, exp, float, floor, fract, int, inverseSqrt, length, max, min, mix, normalView, normalViewGeometry, normalize, positionView, property,
  sign, smoothstep, step, texture, uniform, varying, attribute, vec2, vec3, vec4
} from 'three/tsl';

/** `wl` — 1 nowa ulica, 0 dawna (przełącznik do oceny). */
export const ULICA_U = Object.freeze({ wl: uniform(1), nierownosci: uniform(1), zuzycie: uniform(1), pom: uniform(1), slonce: uniform(new THREE.Vector3(0.5, -0.5, 0.7)), niebo: uniform(new THREE.Color(0, 0, 0)) });
/** `slonce` — kierunek do światła w metrach miasta, `niebo` — barwa · moc światła nieba dokładanego nawierzchni (strona wpisuje oba co klatkę). */
/** Warstwy tablicy i metry jednego kafla. */
export const WARSTWY_ULICY = Object.freeze({ asfalt: { nr: 0, m: 1.3 }, plamy: { nr: 1, m: 6 }, granit: { nr: 2, m: 1.1 }, beton: { nr: 3, m: 2 }, maski: { nr: 4, m: 4 }, zeliwo: { nr: 5, m: 1 }, plyty1: { nr: 6, m: 1.8 }, plyty2: { nr: 7, m: 1.8 }, kostka: { nr: 8, m: 2.8 } });
const W = WARSTWY_ULICY;
export const ULICA = Object.freeze({
  pas: 3.5, kolo: 0.85,                            // szerokość pasa, koła od osi pasa [m]
  lata: 15, wlaz: 41, kratka: 23, skrzynka: 19,    // co ile metrów drogi najwyżej jedna
  plyta: [0.6, 0.3], fuga: 0.0035, faza: 0.009, blok: 1.0,      // chodnik: płyta, półszerokość fugi, faza; długość kamienia krawężnika [m]
  glebia: { plyta: 0.014, kostka: 0.016, asfalt: 0.005, kratka: 0.036, blisko: 10, daleko: 20 }
});

/** Wczytuje tekstury. Zwraca { barwa, normalna } albo null, gdy karta nie zna BC. */
export async function wczytajUlice(renderer, baza = '/assets/miasto/') {
  if (renderer && !renderer.hasFeature('texture-compression-bc')) return null;
  const [opis, dane] = await Promise.all(['ulica.json', 'ulica.bin'].map(async (n, i) => { const r = await fetch(baza + n); if (!r.ok) throw Error(`${n}: ${r.status}`); return i ? r.arrayBuffer() : r.json(); }));
  return teksturyUlicy(opis, dane);
}
export function teksturyUlicy(opis, dane) {
  const zrob = (co, format) => {
    const mipy = opis.spis.filter((q) => q[0] === co).map(([, m, od, ile]) => ({ data: new Uint8Array(dane, od, ile), width: opis.bok >> m, height: opis.bok >> m }));
    const t = new THREE.CompressedArrayTexture(mipy, opis.bok, opis.bok, opis.warstwy.length, format, THREE.UnsignedByteType);
    return Object.assign(t, { name: `ulica miasta — ${co}`, colorSpace: THREE.NoColorSpace, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 8, needsUpdate: true });
  };
  return { barwa: zrob('barwa', THREE.RGBA_BPTC_Format), normalna: zrob('normalna', THREE.RED_GREEN_RGTC2_Format) };
}

const odw = (v) => float(1).sub(v);
/** Pokrycie piksela (`fw` m) linią o półszerokości `w`; z daleka jej średni udział w `okres`. */
const linia = (d, w, okres, fw) => mix(clamp(float(w).sub(d).div(max(fw, 1e-5)).add(0.5), 0, 1), clamp(float(w).mul(2).div(okres), 0, 1), smoothstep(float(w).mul(2), float(w).mul(8), fw));

/**
 * Węzły materiału: { barwa, szorstkosc, normalna }. `P` = pow (rodzaj, s, t, p), `NC` = noc, `kod` — numery rodzajów, `pozycja` — metry miasta,
 * `stara` i `staraSz` — węzły dawnego gruntu, `hasz21` i `szum` — funkcje gruntu.
 */
export function wezlyUlicy({ tekstury: T, P, NC, kod, pozycja, stara, staraSz, hasz21, szum }) {
  const U = ULICA_U, C = ULICA, nXY = property('vec2', 'ulNormalna'), mX = property('vec2', 'ulMx'), mY = property('vec2', 'ulMy'), rS = property('vec3', 'ulOsS'), rT = property('vec3', 'ulOsT'), wynik = property('vec4', 'ulWynik'), nieba = property('float', 'ulNiebo');
  const pion = varying(attribute('normal', 'vec3').z, 'vUlPion');
  const probka = (t, nr, uv, gx, gy) => texture(t, uv).depth(int(nr)).grad(gx, gy);
  const barwaT = (nr, uv, gx, gy) => probka(T.barwa, nr, uv, gx, gy), normT = (nr, uv, gx, gy) => probka(T.normalna, nr, uv, gx, gy).xy.mul(2).sub(1).mul(vec2(1, -1));

  const licz = () => {
    const w = wynik; w.assign(vec4(stara, staraSz)); nieba.assign(0);
    const k = P.x.toVar(), s = P.y.toVar(), t = P.z.toVar(), p = P.w.toVar(), xy = pozycja.xy.toVar();
    const jest = (...n) => n.reduce((a, q) => (kod[q] === undefined ? a : a.add(odw(step(0.5, abs(k.sub(kod[q])))))), float(0));
    const jJezdnia = jest('jezdnia', 'kreska', 'zebra', 'farba').toVar(), jBruk = jest('bruk', 'plyta', 'dzialka', 'plac_kamien').toVar(), jPlyty = jest('chodnik', 'sciezka').add(jBruk).toVar(), jKraw = jest('kraweznik').toVar(), jBeton = jest('beton').toVar();
    // Murki i lica stref (`sciana` bez metrów wzdłuż) mają s stałe, więc wzór rozciągał się w paski: biorą metry z położenia i kierunku ściany
    const gs = vec2(0).toVar(), gp = vec2(0).toVar(); gs.assign(vec2(dFdx(s), dFdy(s))); gp.assign(vec2(length(dFdx(xy)), length(dFdy(xy))));
    const bezMetrow = step(length(gs), length(gp).mul(0.03)).mul(jKraw.add(jBeton)).toVar(), nS = varying(attribute('normal', 'vec3'), 'vUlN'), wzdluz = xy.y.mul(nS.x).sub(xy.x.mul(nS.y));
    s.assign(mix(s, mix(wzdluz, xy.x, step(0.5, abs(pion))), bezMetrow)); t.assign(mix(t, mix(pozycja.z, xy.y, step(0.5, abs(pion))), bezMetrow));
    const m = vec2(0).toVar(); m.assign(mix(vec2(s, t), xy, jBruk));
    const mx = vec2(0).toVar(), my = vec2(0).toVar(); mx.assign(dFdx(m)); my.assign(dFdy(m)); mX.assign(mx); mY.assign(my); nXY.assign(vec2(0));
    // rama styczna z kierunku drogi, wzrok i Słońce w metrach na metr głębokości
    const n0 = vec3(0).toVar(), px = vec3(0).toVar(), py = vec3(0).toVar(), cx = vec2(0).toVar(), cy = vec2(0).toVar(), oko = vec3(0).toVar(); n0.assign(normalViewGeometry); px.assign(dFdx(positionView)); py.assign(dFdy(positionView)); cx.assign(dFdx(xy)); cy.assign(dFdy(xy)); oko.assign(positionView);
    const r1 = cross(py, n0).toVar(), r2 = cross(n0, px).toVar(), zn = sign(dot(px, r1)).toVar(), osS = r1.mul(mx.x).add(r2.mul(my.x)).mul(zn).toVar(), osT = r1.mul(mx.y).add(r2.mul(my.y)).mul(zn).toVar(); rS.assign(osS); rT.assign(osT);
    If(U.wl.mul(jJezdnia.add(jPlyty).add(jKraw).add(jBeton)).greaterThan(0.5), () => {
      const fw = max(max(length(mx), length(my)), 1e-5).toVar(), kol = vec3(0).toVar(), sz = float(0.8).toVar(), n = vec2(0).toVar(), zu = U.zuzycie;
      // krawędź jezdni: `p` to linia latarń, 1 m za krawężnikiem na drogach planu i 0,5 m na osiedlach; na łatach skrzyżowań p = 0
      const naDrodze = step(0.5, p).mul(step(0, NC.w)).toVar(), h = p.sub(mix(float(0.5), 1, step(6, p))).toVar(), jeden = step(p, 6);
      const komorka = (dl, nr) => { const i = floor(s.div(dl)).toVar(); return { i, h: (q) => hasz21(vec2(i.add(q * 1.7), sign(t).mul(nr).add(p.mul(3.1)).add(q))) }; };
      const jGladka = odw(jest('farba', 'kreska', 'zebra')).mul(naDrodze).toVar();
      // środki włazu (na środku pasa) i kratki (przy krawężniku) najbliższych temu miejscu; .z — czy są
      const cW = komorka(C.wlaz, 2), cK = komorka(C.kratka, 3);
      const wlaz = vec3(cW.i.add(0.2).add(cW.h(2).mul(0.6)).mul(C.wlaz), mix(h.sub(0.3 + C.pas * 0.5), h.mul(0.5), jeden), step(0.35, cW.h(1)).mul(jGladka).mul(jJezdnia)).toVar();
      const kratka = vec3(cK.i.add(0.5).mul(C.kratka), h.sub(0.235), jGladka.mul(jJezdnia.add(jBeton))).toVar();
      /** Płyta chodnika pod punktem: numer, położenie −0,5…0,5, metry do krawędzi. */
      const plytaPod = (v) => { const rz = floor(v.y.div(C.plyta[1])).toVar(), kx = v.x.div(C.plyta[0]).add(fract(rz.mul(0.5))).toVar(), q = vec2(fract(kx), fract(v.y.div(C.plyta[1]))).sub(0.5).toVar(); return { kaf: vec2(floor(kx), rz), q, d: vec2(0.5).sub(abs(q)).mul(vec2(...C.plyta)) }; };

      // — GŁĘBIA: marsz wzroku w dół do powierzchni, 8 kroków z góry i do 24 pod małym kątem
      const zanik = U.pom.mul(odw(smoothstep(C.glebia.blisko, C.glebia.daleko, length(oko)))).mul(step(0.5, pion)).mul(odw(jKraw)).toVar(), wDole = float(0).toVar();
      If(zanik.greaterThan(0.01), () => {
        const G_ = C.glebia, jPl = jPlyty.mul(odw(jBruk)).toVar(), nrH = jBruk.mul(W.kostka.nr), imH = mix(float(1 / W.asfalt.m), 1 / W.kostka.m, jBruk).toVar(), gx = mx.mul(imH).toVar(), gy = my.mul(imH).toVar();
        const zel = max(wlaz.z.mul(step(length(vec2(s, abs(t)).sub(wlaz.xy)), 0.42)), kratka.z.mul(step(max(abs(s.sub(kratka.x)), abs(abs(t).sub(kratka.y))), 0.4))).toVar();
        const skala = jPl.mul(G_.plyta).add(jBruk.mul(G_.kostka)).add(jJezdnia.add(jBeton).mul(G_.asfalt)).toVar(), dno = mix(skala, G_.kratka, zel).mul(zanik).toVar();
        /** Metry pod powierzchnią w punkcie `v`. */
        const dol = (v) => {
          const d = float(0).toVar();
          If(jPl.greaterThan(0.5), () => { const q = plytaPod(v).d; d.assign(odw(smoothstep(C.fuga, C.fuga + 0.007, min(q.x, q.y))).mul(G_.plyta)); }).Else(() => {
            d.assign(odw(barwaT(nrH, v.mul(imH), gx, gy).w).mul(skala));
            If(zel.greaterThan(0.5), () => {
              const qk = vec2(v.x, abs(v.y)).sub(kratka.xy).div(0.29), otw = step(abs(qk.x), 0.86).mul(step(abs(qk.y), 0.58)).mul(step(0.045, abs(qk.y))).mul(step(abs(fract(qk.x.div(0.86).mul(5.5).add(0.5)).sub(0.5)), 0.27)).mul(kratka.z);
              const rw = length(vec2(v.x, abs(v.y)).sub(wlaz.xy).div(0.37)), szcz = odw(smoothstep(0.010, 0.018, abs(rw.sub(0.875)))).mul(wlaz.z);
              d.assign(max(d, max(otw.mul(G_.kratka), szcz.mul(0.02))));
            });
          });
          return d.mul(zanik);
        };
        const eS = osS.mul(inverseSqrt(max(dot(osS, osS), 1e-20))), eT = osT.mul(inverseSqrt(max(dot(osT, osT), 1e-20))), wz = oko.negate().mul(inverseSqrt(max(dot(oko, oko), 1e-12))).toVar(), wn = max(dot(wz, n0), 0.12).toVar();
        const bieg = vec2(dot(wz, eS), dot(wz, eT)).div(wn).negate().toVar(), ile = floor(mix(float(24), 8, wn).mul(mix(float(0.6), 1, max(jPlyty, zel)))).toVar(), krok = dno.div(ile).toVar();
        const g0 = float(0).toVar(), g1 = float(0).toVar(), p0 = float(0).toVar(), p1 = float(0).toVar();      // głębokość promienia i powierzchni: poprzednia i obecna
        p1.assign(dol(m));
        Loop({ start: int(0), end: int(24), type: 'int', condition: '<' }, ({ i }) => {
          If(g1.greaterThanEqual(p1).or(float(i).greaterThanEqual(ile)), () => { Break(); });
          g0.assign(g1); p0.assign(p1); g1.addAssign(krok); p1.assign(dol(m.add(bieg.mul(g1))));
        });
        // jeden krok dokładny: przecięcie odcinków
        const a0 = max(p0.sub(g0), 0), a1 = max(g1.sub(p1), 0), gl = mix(g0, g1, clamp(a0.div(max(a0.add(a1), 1e-6)), 0, 1)).toVar();
        m.addAssign(bieg.mul(gl)); s.assign(mix(m.x, s, jBruk)); t.assign(mix(m.y, t, jBruk)); wDole.assign(clamp(gl.div(max(dno, 1e-5)), 0, 1).mul(mix(float(1), 0.55, jJezdnia.mul(odw(zel)))));
        // cień własny: cztery próbki w stronę Słońca
        const S = U.slonce, det = cx.x.mul(cy.y).sub(cx.y.mul(cy.x)).toVar(), dd = det.add(step(0, det).sub(0.5).mul(1e-12)), sl = mx.mul(S.x.mul(cy.y).sub(S.y.mul(cy.x)).div(dd)).add(my.mul(S.y.mul(cx.x).sub(S.x.mul(cx.y)).div(dd))).div(max(S.z, 0.12)).toVar();
        const cien = float(0).toVar();
        If(gl.greaterThan(dno.mul(0.08)), () => { for (const k of [0.25, 0.5, 0.75, 0.95]) cien.assign(max(cien, gl.mul(1 - k).sub(dol(m.add(sl.mul(gl.mul(k)))).add(dno.mul(0.04))).div(max(dno.mul(0.22), 1e-5)))); });
        wDole.assign(clamp(wDole.mul(0.42).add(clamp(cien, 0, 1).mul(smoothstep(0.02, 0.12, S.z)).mul(0.5)), 0, 0.8).mul(zanik));
      });
      const at = abs(t).toVar(), doKraw = mix(float(9), h.sub(at), naDrodze).toVar();                     // metry do krawężnika, za nim ujemne
      // plamy co kilka i kilkanaście metrów; wzdłuż drogi biegnie pion zdjęcia
      const pm = vec2(m.y, m.x).div(W.plamy.m), M = barwaT(W.plamy.nr, pm, vec2(mx.y, mx.x).div(W.plamy.m), vec2(my.y, my.x).div(W.plamy.m)).toVar();
      const D = barwaT(W.plamy.nr, vec2(xy.x.mul(0.8).add(xy.y.mul(0.6)), xy.y.mul(0.8).sub(xy.x.mul(0.6))).div(27), mx.div(27), my.div(27)).toVar();
      const G = barwaT(W.maski.nr, m.div(W.maski.m), mx.div(W.maski.m), my.div(W.maski.m)).toVar();
      /** Żeliwo z atlasu: `q` — położenie −1…1, `rog` — ćwiartka, `pol` — połowa boku [m]. */
      const zeliwo = (q, rog, pol) => {
        const jestTu = step(max(abs(q.x), abs(q.y)), 0.995).mul(odw(smoothstep(0.05, 0.14, fw)));
        If(jestTu.greaterThan(0.01), () => {
          const uv = q.mul(0.25).add(vec2(...rog)), g = float(0.25).div(pol), Z = barwaT(W.zeliwo.nr, uv, mx.mul(g), my.mul(g)).toVar(), kr = clamp(Z.w.mul(jestTu), 0, 1).toVar();
          const zb = Z.xyz.mul(Z.xyz).div(max(Z.w, 0.05));
          kol.assign(mix(kol, zb.mul(M.y.sub(0.5).mul(0.5).add(1)), kr)); sz.assign(mix(sz, float(0.62).sub(zb.x.mul(2)), kr)); n.assign(mix(n, normT(W.zeliwo.nr, uv, mx.mul(g), my.mul(g)).mul(1.2), kr));
        });
      };

      If(jJezdnia.add(jBeton).greaterThan(0.5), () => {
        // — JEZDNIA. Dwa obroty tego samego asfaltu zmieszane szumem, żeby kafel nie był widoczny
        const ob = (v) => vec2(v.x.mul(0.799).sub(v.y.mul(0.602)), v.x.mul(0.602).add(v.y.mul(0.799))), im = 1 / W.asfalt.m, im2 = im / 1.21, wB = smoothstep(0.47, 0.53, szum(m.mul(0.83))).toVar();
        const A = mix(barwaT(W.asfalt.nr, m.mul(im), mx.mul(im), my.mul(im)), barwaT(W.asfalt.nr, ob(m).mul(im2), ob(mx).mul(im2), ob(my).mul(im2)), wB).toVar();
        const nB = normT(W.asfalt.nr, ob(m).mul(im2), ob(mx).mul(im2), ob(my).mul(im2)).toVar();
        n.assign(mix(normT(W.asfalt.nr, m.mul(im), mx.mul(im), my.mul(im)), vec2(nB.x.mul(0.799).add(nB.y.mul(0.602)), nB.y.mul(0.799).sub(nB.x.mul(0.602))), wB));
        kol.assign(A.xyz.mul(A.xyz)); sz.assign(float(0.9).sub(A.w.mul(0.13)));
        kol.mulAssign(M.x.sub(0.5).mul(0.42).add(1).mul(D.x.sub(0.5).mul(0.34).add(1)).mul(D.y.sub(0.5).mul(-0.22).add(1)));
        sz.addAssign(M.y.sub(0.5).mul(-0.10));
        // koleiny: koła wycierają lepiszcze (jaśniej, gładziej), środek pasa ciemnieje od oleju
        const oPas = mix(fract(doKraw.sub(0.3).div(C.pas)).sub(0.5).mul(C.pas), at.sub(h.mul(0.5)), jeden).toVar(), dKolo = abs(oPas).sub(C.kolo).div(0.27);
        const slad = exp(dKolo.mul(dKolo).negate()).mul(naDrodze).mul(M.z.mul(0.7).add(0.65)).toVar(), olej = exp(oPas.mul(oPas).mul(-7)).mul(naDrodze).mul(D.z.add(0.35)).toVar();
        // Pod niskim Słońcem nawet mała różnica szorstkości świeci: arteria miała osiem ostrych pasów. Połysk kolein jest słaby i gaśnie pod małym kątem.
        const zGory = smoothstep(0.12, 0.45, dot(oko.negate(), n0).mul(inverseSqrt(max(dot(oko, oko), 1e-12)))).toVar();
        kol.mulAssign(slad.mul(0.10).sub(olej.mul(0.14)).mul(zu).mul(zGory.mul(0.6).add(0.4)).add(1)); sz.subAssign(slad.mul(0.045).add(olej.mul(0.02)).mul(zu).mul(zGory)); n.mulAssign(odw(slad.mul(0.2).mul(zGory)));
        // skrzyżowania są ciemniejsze od opon
        kol.mulAssign(odw(step(NC.w, -0.5).mul(0.15).mul(zu)));
        // łaty po naprawach: świeższy, ciemniejszy asfalt w prostokącie zalanym po brzegu smołą
        { const c = komorka(C.lata, 1), pol = vec2(c.h(2).mul(1.6).add(0.7), c.h(3).mul(0.55).add(0.45)), q = abs(vec2(s, at).sub(vec2(c.i.add(0.25).add(c.h(4).mul(0.5)).mul(C.lata), h.mul(c.h(5).mul(0.5).add(0.25))))).sub(pol).toVar();
          const d = max(q.x, q.y).add(szum(m.mul(9)).sub(0.5).mul(0.02)).toVar(), ma = step(0.58, c.h(1)).mul(naDrodze).mul(zu), srodek = ma.mul(clamp(d.negate().div(fw).add(0.5), 0, 1)), brzeg = ma.mul(linia(abs(d), 0.022, 1, fw)).mul(odw(smoothstep(0.03, 0.12, fw)));
          kol.assign(mix(kol, kol.mul(0.74).add(0.004), srodek)); kol.assign(mix(kol, vec3(0.018), brzeg.mul(0.85))); sz.assign(mix(sz, 0.5, brzeg)); n.mulAssign(odw(brzeg.mul(0.7))); }
        // spoina wzdłuż osi; pęknięcia rzadkie i pojedyncze, bo miasto jest nowe (użytkownik widział siatkę na całej jezdni i wyglądała sztucznie)
        { const os = abs(t.sub(0.27).sub(szum(vec2(s.mul(0.45), 3)).mul(0.05))), sp = linia(os, 0.011, 2, fw).mul(naDrodze).mul(odw(smoothstep(0.03, 0.1, fw)));
          const pk = G.x.mul(smoothstep(0.86, 0.95, szum(m.mul(0.11).add(vec2(7, 2))))).mul(zu).mul(0.7).toVar();
          kol.mulAssign(odw(sp.mul(0.6)).mul(odw(pk.mul(0.8)))); sz.assign(mix(sz, 0.55, sp.mul(0.7))); n.addAssign(normT(W.maski.nr, m.div(W.maski.m), mx.div(W.maski.m), my.div(W.maski.m)).mul(pk).mul(1.4)); }
        // ściek z betonu przy krawężniku (rodzaj `beton` na osiedlach) i piach, który się tam zbiera
        { const B = barwaT(W.beton.nr, m.div(W.beton.m), mx.div(W.beton.m), my.div(W.beton.m)).toVar(), fg = linia(abs(fract(s.div(0.5)).sub(0.5)).mul(-0.5).add(0.25), 0.004, 0.5, fw);
          kol.assign(mix(kol, B.xyz.mul(B.xyz).mul(mix(float(1.25), 0.72, naDrodze)).mul(M.x.sub(0.5).mul(0.7).add(1)).mul(odw(fg.mul(0.6))), jBeton)); sz.assign(mix(sz, B.w, jBeton)); n.assign(mix(n, normT(W.beton.nr, m.div(W.beton.m), mx.div(W.beton.m), my.div(W.beton.m)), jBeton));
          const piach = odw(smoothstep(0.02, M.y.mul(0.55).add(0.18), doKraw)).mul(step(-0.4, doKraw)).mul(naDrodze).mul(zu).toVar();
          kol.assign(mix(kol, vec3(0.115, 0.107, 0.094).mul(M.y.add(0.55)), piach.mul(0.45))); sz.assign(mix(sz, 0.92, piach.mul(0.7))); kol.mulAssign(odw(odw(smoothstep(0, 0.07, doKraw)).mul(step(-0.4, doKraw)).mul(naDrodze).mul(0.45))); }
        // — FARBA: starta na wystających ziarnach i w koleinach
        const jFarba = jest('farba', 'kreska', 'zebra').toVar(), fs = mix(odw(clamp(max(abs(fract(s.div(9)).mul(9).sub(2.025)).sub(2.025), -1).div(fw).add(0.5), 0, 1)), 1, odw(jest('kreska')));
        const fz = mix(clamp(float(0.25).sub(abs(fract(t).sub(0.25))).div(fw).add(0.5), 0, 1), 1, odw(jest('zebra')));
        const start = G.y.mul(0.55).add(A.x.mul(0.55)).add(slad.mul(0.22)).add(M.y.sub(0.5).mul(0.5)).toVar(), pokr = jFarba.mul(fs).mul(fz).mul(odw(smoothstep(0.38, 0.72, start).mul(0.85).mul(zu))).toVar();
        kol.assign(mix(kol, vec3(0.56, 0.55, 0.52).mul(M.y.sub(0.5).mul(-0.45).add(0.95)).mul(A.x.mul(0.5).add(0.86)), pokr)); sz.assign(mix(sz, 0.58, pokr)); n.mulAssign(odw(pokr.mul(0.45)));
        // — WŁAZ i KRATKA
        { const q = vec2(s, at).sub(wlaz.xy).div(0.37).toVar(), ma = wlaz.z; kol.mulAssign(odw(ma.mul(odw(smoothstep(1.0, 1.35, length(q)))).mul(0.35))); zeliwo(q.add(vec2(odw(ma).mul(9), 0)), [0.25, 0.25], 0.37); }
        zeliwo(vec2(s, at).sub(kratka.xy).div(0.29).add(vec2(odw(kratka.z).mul(9), 0)), [0.75, 0.25], 0.29);
      }).Else(() => {
        If(jKraw.greaterThan(0.5), () => {
          // — KRAWĘŻNIK: kamienie po metrze, każdy z innego kawałka granitu; lico brudzą opony, górna krawędź jest obła
          const i = floor(s.div(C.blok)).toVar(), h1 = hasz21(vec2(i, 4.3)).toVar(), uv = m.div(W.granit.m).add(vec2(h1.mul(7), hasz21(vec2(i, 9.1)).mul(5))), K = barwaT(W.granit.nr, uv, mx.div(W.granit.m), my.div(W.granit.m)).toVar();
          const lico = odw(step(0.5, abs(pion))).toVar(), fg = linia(min(fract(s.div(C.blok)), odw(fract(s.div(C.blok)))).mul(C.blok), 0.004, C.blok, fw).toVar(), odK = at.sub(h).toVar();
          kol.assign(K.xyz.mul(K.xyz).mul(vec3(0.94, 0.97, 1)).mul(h1.sub(0.5).mul(0.22).add(1)).mul(M.x.sub(0.5).mul(0.6).add(1))); sz.assign(K.w.sub(0.04)); n.assign(normT(W.granit.nr, uv, mx.div(W.granit.m), my.div(W.granit.m)));
          // na ścianie t to wysokość: lico drogi planu ma 0,02–0,15 m, osiedla 0,07–0,18 m (`WYS_OSIEDLA`)
          const zDol = mix(float(0.02), 0.07, jeden.mul(naDrodze)).toVar(), zGora = mix(float(0.15), 0.18, jeden.mul(naDrodze)).toVar();
          const dol = lico.mul(odw(smoothstep(zDol, zDol.add(0.05), t))).toVar(), opony = lico.mul(smoothstep(0.45, 0.75, M.z)).mul(0.4);
          kol.mulAssign(odw(fg.mul(0.7)).mul(odw(dol.mul(0.45))).mul(odw(opony.mul(zu))));
          const obloLico = lico.mul(smoothstep(zGora.sub(0.025), zGora, t)), obloGora = odw(lico).mul(naDrodze).mul(step(p, 6)).mul(odw(smoothstep(0, 0.022, abs(odK)))), widac = odw(smoothstep(0.01, 0.04, fw));
          n.addAssign(vec2(0, obloLico.sub(obloGora.mul(sign(t)))).mul(0.9).mul(widac)); kol.mulAssign(obloLico.add(obloGora).mul(0.12).mul(widac).add(1));
        }).Else(() => {
          If(jBruk.greaterThan(0.5), () => {
            // — PLAC: kostka ze zdjęcia, fugi z jej wysokości
            const im = 1 / W.kostka.m, K = barwaT(W.kostka.nr, m.mul(im), mx.mul(im), my.mul(im)).toVar();
            kol.assign(K.xyz.mul(K.xyz)); sz.assign(float(0.93).sub(K.w.mul(0.2))); n.assign(normT(W.kostka.nr, m.mul(im), mx.mul(im), my.mul(im)).mul(1.1));
            // okrągły plac z wypełnień: `p` to promień; ciemny medalion i obwódka jak dotąd, płyta strefy ma p = 0
            const rd = length(vec2(s, t)), plac = jest('plac_kamien').mul(step(1, p)); kol.mulAssign(odw(plac.mul(max(odw(smoothstep(2.3, 2.45, rd)), smoothstep(p.sub(0.62), p.sub(0.58), rd))).mul(0.55)));
          }).Else(() => {
            // — CHODNIK: płyty 0,6 × 0,3 m na mijankę wzdłuż drogi. Każda losuje kamień i jego odbicie
            const { kaf, q, d } = plytaPod(m), h1 = hasz21(kaf.add(1.7)).toVar(), h2 = hasz21(kaf.add(vec2(8.3, 3.1))).toVar(), h3 = hasz21(kaf.add(vec2(2.9, 17.7))).toVar();
            const nr = floor(h1.mul(35.99)).toVar(), wW = nr.mod(18).toVar(), odb = vec2(step(0.5, h2), step(0.5, h3)).mul(2).sub(1).toVar();
            const uv = vec2(wW.mod(3), floor(wW.div(3))).add(q.mul(odb).mul(0.985)).add(0.5).div(vec2(3, 6)), ux = mx.mul(odb).div(1.8), uy = my.mul(odb).div(1.8), war = step(18, nr).add(W.plyty1.nr);
            const K = barwaT(war, uv, ux, uy).toVar(), im = 1 / W.granit.m; kol.assign(K.xyz.mul(K.xyz)); sz.assign(K.w); n.assign(normT(war, uv, ux, uy).mul(odb).mul(1.15));
            // z bliska zdjęcie płyty jest za grube: drobne ziarno granitu
            const zb = odw(smoothstep(0.002, 0.008, fw)); If(zb.greaterThan(0.01), () => { const g = barwaT(W.granit.nr, m.mul(im), mx.mul(im), my.mul(im)); kol.mulAssign(mix(float(1), dot(g.xyz, g.xyz).div(0.895), zb.mul(0.5))); n.addAssign(normT(W.granit.nr, m.mul(im), mx.mul(im), my.mul(im)).mul(zb.mul(0.5))); });
            const zBliska = odw(smoothstep(0.08, 0.3, fw)).toVar(), blisko = min(d.x, d.y).add(szum(m.mul(23)).sub(0.5).mul(0.003)).toVar();
            kol.mulAssign(h3.sub(0.5).mul(0.12).mul(zBliska).add(1)); n.addAssign(vec2(h2, h1).sub(0.5).mul(0.02).mul(zBliska));
            // fuga z piaskiem, faza i brud, który przy niej siedzi
            const sp = max(linia(d.x, C.fuga, C.plyta[0], fw), linia(d.y, C.fuga, C.plyta[1], fw)).toVar(), widacF = odw(smoothstep(0.003, 0.014, fw)), fz = odw(smoothstep(vec2(C.fuga), vec2(C.faza), d)).mul(widacF);
            kol.mulAssign(odw(odw(smoothstep(0, 0.05, blisko)).mul(M.y).mul(0.3).mul(odw(smoothstep(0.03, 0.12, fw))).mul(zu)));
            kol.assign(mix(kol, vec3(0.085, 0.074, 0.06), sp.mul(0.85))); sz.assign(mix(sz, 0.95, sp)); n.addAssign(sign(q).mul(fz).mul(0.5).mul(odw(sp)));
          });
          // zabrudzenia: chmury, ciemne kropki, pas wzdłuż krawężnika
          kol.mulAssign(M.y.sub(0.5).mul(-0.6).add(1).mul(D.y.sub(0.5).mul(-0.75).add(1)).mul(D.x.sub(0.5).mul(0.4).add(1)).mul(odw(G.z.mul(0.4).mul(step(0.4, D.z)).mul(zu))));
          kol.mulAssign(odw(odw(smoothstep(0.1, 0.75, abs(doKraw))).mul(naDrodze).mul(0.2).mul(M.z.add(0.4)).mul(zu))); sz.addAssign(M.y.sub(0.5).mul(0.2));
          // skrzynka przyłącza w jednej z płyt drugiego rzędu
          { const c = komorka(C.skrzynka, 5), rz = floor(h.add(1.1).div(0.6)).add(0.5).mul(0.6), x0 = floor(c.i.add(0.2).add(c.h(2).mul(0.6)).mul(C.skrzynka).div(0.6)).mul(0.6), qs = vec2(s.sub(x0), at.sub(rz)).div(0.29).toVar(), ma = naDrodze.mul(step(0.45, c.h(1))).mul(odw(jBruk));
            zeliwo(qs.add(vec2(odw(ma).mul(9), 0)), [0.25, 0.75], 0.29); }
        });
      });
      kol.mulAssign(odw(wDole)); nXY.assign(n.mul(U.nierownosci)); nieba.assign(mix(float(0.45), 1, clamp(jJezdnia.add(jBeton), 0, 1))); w.assign(vec4(max(kol, vec3(0.002)), clamp(sz, 0.3, 1)));
    });
  };

  // Normalna w widoku: kierunki s i t z pochodnych (jak w `fakturaTn.js`). Tu liczy się wszystko naraz, bo three buduje normalną osobno i pierwszą.
  const normalna = Fn(() => {
    licz();
    const n = vec3(0).toVar(); n.assign(normalViewGeometry);
    const sk = inverseSqrt(max(max(dot(rS, rS), dot(rT, rT)), 1e-20));
    return normalize(n.add(rS.mul(nXY.x).add(rT.mul(nXY.y)).mul(sk)));
  })();
  // AGENT: barwa i szorstkość czytają zmienną policzoną przy normalnej. Materiał, który bierze stąd `colorNode`, musi wziąć też `normalNode`.
  const gotowy = Fn(() => { const kolej = vec3(0).toVar('ulKolejnosc'); kolej.assign(normalView); return wynik; })().toVar('ulGotowy');
  // W głębokim cieniu ciemny asfalt gubił fakturę. Stałe światło nieba podnosi go tam dwukrotnie, a w słońcu ginie w sile Słońca.
  return { barwa: gotowy.xyz, szorstkosc: gotowy.w, normalna, niebo: Fn(() => { const kolej = vec4(0).toVar('ulKolejnosc2'); kolej.assign(gotowy); return kolej.xyz.mul(vec3(U.niebo)).mul(nieba); })() };
}
