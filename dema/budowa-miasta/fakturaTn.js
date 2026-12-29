// FAKTURA BUDOWLI tn-1 (życzenie użytkownika 2026-12-28: „material - bardzo prosty wszystko jestr takie nie wiem - jednolite?”).
// `materialTn.js` liczy barwę i rolę z wierzchołków. Ten moduł dokłada to, czego tam nie ma: nierówności, fugi z fazą, różnice
// między płytami, kierunek szczotkowania metalu i ślady użytkowania. Barwa budynku z daleka zostaje: tekstury mają średnią równą jeden,
// a plamy na dachach i placach są wyrównane (`SREDNIA_PLAM`). Ciemniejsze są tylko miejsca zacieków, cokołu i załamań.
//
// Jedna tablica tekstur (`fakturaTnWypiek.js`, sześć warstw, jeden próbnik), współrzędne w metrach z `uv` modelu, więc działa też
// na kopule i na budynku giętym po łuku. Kafli nie widać, bo każda płyta bierze inny kawałek tekstury, a powierzchnie bez płyt
// mają drugą, większą skalę. Wszystko liczy się raz, przy normalnej, a barwa, szorstkość i metal biorą gotowe zmienne.
//
// AGENT: próbki idą przez `grad` z pochodnych policzonych przed gałęzią, bo WGSL nie pozwala na zwykłą próbkę w `If`.
import * as THREE from 'three/webgpu';
import {
  Fn, If, abs, attribute, cameraViewMatrix, clamp, cross, dFdx, dFdy, dot, float, floor, fract, int, inverseSqrt, length, max, min, mix, normalView, normalize, positionView, positionViewDirection, property, reflect, sign,
  smoothstep, step, texture, uniform, varying, vec2, vec3, vec4
} from 'three/tsl';
import { hasz31, szum3 } from '../budynki-miasta/material.js';
import { BOK, ILE_WARSTW, MIPY, SKALA_NORMALNEJ, WARSTWY } from './fakturaTnWypiek.js';

/** `wl` — 1 nowy materiał, 0 dawny (przełącznik do oceny). Reszta to strojenie: 1 — jak ustalone niżej. */
export const FAKTURA_U = Object.freeze({ wl: uniform(1), nierownosci: uniform(1), plyty: uniform(1), brud: uniform(1) });
/** Wymiary [m] i siły. Terra Nova jest zadbana: ślady mają być widoczne dopiero, gdy się ich szuka. */
export const FAKTURA_TN = Object.freeze({
  fuga: 0.005, faza: 0.022, pochylFazy: 0.6, cien: 0.05, dylatacja: 4, szerDylatacji: 0.012,
  odcienPlyty: 0.1, szorPlyty: 0.16, pochylPlyty: 0.012, nit: [0.09, 0.011],
  zacieki: 0.13, cokol: 0.15, zalamania: 0.2, plamy: 0.13, opony: 0.28, chmury: 0.16
});

let tablica = null, wypiek = null;
/** Tablica faktur. Do czasu wypieku jest obojętna: materiał wygląda jak dawny, tylko z fugami i płytami. */
export function teksturaFaktury() {
  if (tablica) return tablica;
  const d = new Uint8Array(BOK * BOK * 4 * ILE_WARSTW).fill(128); d.fill(0, WARSTWY.brud.nr * BOK * BOK * 4);
  tablica = new THREE.DataArrayTexture(d, BOK, BOK, ILE_WARSTW);
  Object.assign(tablica, { name: 'Miasto — faktura budowli', format: THREE.RGBAFormat, type: THREE.UnsignedByteType, colorSpace: THREE.NoColorSpace, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping,
    magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 4, generateMipmaps: false, needsUpdate: true });
  // three bierze stąd liczbę poziomów, ale dla tablicy wysyła tylko pierwszy; resztę wysyła `wgrajFakture`
  tablica.mipmaps = Array.from({ length: MIPY }, (_, m) => ({ width: BOK >> m, height: BOK >> m }));
  return tablica;
}
/** Wysyła mipmapy do istniejącej tekstury. Bez `needsUpdate`, bo three zrobiłby nową teksturę i nowe powiązania materiałów. */
export function wgrajFakture(renderer, mipy) {
  const t = teksturaFaktury(); renderer.initTexture(t);
  const { texture: gpu } = renderer.backend.get(t);
  mipy.forEach((dane, m) => { const b = BOK >> m; renderer.backend.device.queue.writeTexture({ texture: gpu, mipLevel: m }, dane, { bytesPerRow: b * 4, rowsPerImage: b }, { width: b, height: b, depthOrArrayLayers: ILE_WARSTW }); });
  t.image.data = null;
}
/** Liczy tablicę w wątku pobocznym i wysyła na kartę. Raz na stronę, przed rozgrzewką materiałów. */
export function przygotujFakture(renderer) {
  return (wypiek ??= new Promise((ok, zle) => {
    // Najpierw obojętna wersja z pełnymi mipmapami, żeby żaden poziom nie był pusty.
    const obojetne = Array.from({ length: MIPY }, (_, m) => { const n = (BOK >> m) ** 2 * 4; return new Uint8Array(n * ILE_WARSTW).fill(128).fill(0, WARSTWY.brud.nr * n); });
    wgrajFakture(renderer, obojetne);
    const w = new Worker(new URL('./fakturaTn.worker.js', import.meta.url), { type: 'module' });
    w.onmessage = ({ data }) => { w.terminate(); wgrajFakture(renderer, data); ok(true); };
    w.onerror = (e) => { w.terminate(); zle(Error('Faktura budowli: ' + (e.message || 'wątek nie wstał'))); };
  }));
}

/** Średnia maski plam w warstwie `brud` (najmniejsza mipmapa, pilnuje jej test). */
export const SREDNIA_PLAM = 0.263;
const odw = (v) => float(1).sub(v);
/** Pokrycie piksela linią o półszerokości `w`, gdy piksel ma `fw` metrów; z daleka średnia. */
const linia = (d, w, okres, fw) => mix(clamp(float(w).sub(d).div(max(fw, 1e-5)).add(0.5), 0, 1), clamp(float(w).mul(2).div(okres), 0, 1), smoothstep(w, float(w).mul(4), fw));

/**
 * Trzy miejsca w `materialTn`: `normalna(dawna)` do `normalNode`, `powierzchnia(dawna)` (barwa i szorstkość) i `metal(dawny)`.
 * `R` — numery ról, `rola` — surowa rola wierzchołka, `uv` — metry, `ao` — zacienienie z wierzchołka.
 */
export function fakturaTn({ R, rola: surowa, ziarno, par, pL, uv, ao, normalnaModelu = attribute('normal', 'vec3') }) {
  const F = FAKTURA_TN, U = FAKTURA_U, T = teksturaFaktury();
  const barwa = property('vec3', 'fkBarwa'), reszta = property('vec3', 'fkReszta');      // szorstkość +, metal +, czy liczone
  // Pion w układzie budynku: miasto na planecie jest obrócone, więc normalna świata się nie nadaje.
  const pionowa = varying(normalnaModelu.z, 'vFkPion');

  const normalna = (dawna) => Fn(() => {
    const n = vec3(0).toVar(); n.assign(dawna);
    barwa.assign(vec3(1)); reszta.assign(vec3(0));
    // AGENT: wspólny węzeł three zapisuje się w WGSL tam, gdzie pada pierwszy raz. Użyty najpierw w `If` zostaje zerem wszędzie poza
    // gałęzią, a model światła czyta go dla każdej roli: trawniki, woda i auta robiły się w słońcu białe. Pilnuje tego test.
    const doOka = vec3(0).toVar(); doOka.assign(positionViewDirection);
    const m = vec2(0).toVar(), mx = vec2(0).toVar(), my = vec2(0).toVar(), px = vec3(0).toVar(), py = vec3(0).toVar(), zx = float(0).toVar(), zy = float(0).toVar();
    m.assign(uv); mx.assign(dFdx(uv)); my.assign(dFdy(uv)); px.assign(dFdx(positionView)); py.assign(dFdy(positionView)); zx.assign(dFdx(pL.z)); zy.assign(dFdy(pL.z));
    If(U.wl.greaterThan(0), () => {
      const rola = surowa.sub(step(31.5, surowa).mul(32)).toVar(), jest = (k) => step(abs(rola.sub(R[k])), 0.5);
      const okl = jest('okladzina').toVar(), wn = jest('wneka').toVar(), gr = jest('grafit').toVar(), zl = jest('zloto').toVar(), dach = jest('dach').toVar(), urz = jest('urzadzenia').toVar();
      const naw = jest('nawierzchnia').add(jest('plama')).add(jest('pasy').mul(step(par.z, 1.5))).toVar(), metale = gr.add(zl).toVar();
      const drewno = jest('meble').mul(step(0.5, par.x)).mul(step(par.z, 0.5)).toVar();      // listwy mebli ulicy (`par` = 1, odcień, 0; zwykły lakier ma domyślne 1, 1, 1): słój to szczotkowanie metalu rozciągnięte wzdłuż listwy
      If(okl.add(wn).add(metale).add(dach).add(urz).add(naw).add(drewno).greaterThan(0.5), () => {
        const fw = max(max(length(mx), length(my)), 1e-5).toVar(), z = ziarno.mul(17).toVar();
        const probka = (nr, q, gx, gy) => texture(T, q).depth(int(nr)).grad(gx, gy);
        const nxy = vec2(0).toVar(), sz = float(0).toVar(), met = float(0).toVar(), b = float(1).toVar();

        // — płyty: okładzina 2,4 × 1,2 m na mijankę, dach 1,5 m, nawierzchnia 1 m (podział jak w `materialTn`)
        const zPlyt = okl.add(dach).add(naw).toVar(), pw = okl.mul(2.4).add(dach.mul(1.5)).add(odw(okl).mul(odw(dach))).toVar(), ph = okl.mul(1.2).add(dach.mul(1.5)).add(odw(okl).mul(odw(dach))).toVar();
        const rzad = floor(m.y.div(ph)).toVar(), kx = m.x.div(pw).add(rzad.mul(0.5).mul(okl)).toVar(), kol = floor(kx).toVar();
        const q = vec2(fract(kx), fract(m.y.div(ph))).sub(0.5).toVar(), d = vec2(0.5).sub(abs(q)).mul(vec2(pw, ph)).toVar();      // metry do fugi
        const los = (k) => hasz31(vec3(kol.add(k * 7.3), rzad.sub(k * 3.1), z)).mul(zPlyt).add(odw(zPlyt).mul(0.5));
        const h1 = los(1).toVar(), h2 = los(2).toVar(), h3 = los(3).toVar();
        const zBliska = odw(smoothstep(ph.mul(0.2), ph.mul(0.7), fw)).mul(U.plyty).mul(zPlyt).toVar();      // z daleka płyta jest mniejsza niż piksel
        b.mulAssign(h1.sub(0.5).mul(mix(float(F.odcienPlyty), 0.13, naw)).mul(zBliska).add(1));
        sz.addAssign(h2.sub(0.5).mul(F.szorPlyty).mul(zBliska));
        nxy.addAssign(vec2(h2, h3).sub(0.5).mul(F.pochylPlyty * 2).mul(okl).mul(zBliska));
        // fuga, jej cień i faza krawędzi
        const mocFugi = mix(float(1), 0.45, dach).mul(U.plyty).mul(zPlyt).toVar();
        const spoina = max(linia(d.x, F.fuga, pw, fw), linia(d.y, F.fuga, ph, fw)).toVar(), blisko = min(d.x, d.y).toVar();
        const faza = odw(smoothstep(vec2(F.fuga), vec2(F.faza), d)).mul(odw(smoothstep(F.faza * 0.35, F.faza * 1.6, fw)));
        nxy.addAssign(sign(q).mul(faza).mul(F.pochylFazy).mul(mocFugi).mul(odw(spoina)));
        b.mulAssign(odw(spoina.mul(0.55).mul(mocFugi)).mul(odw(odw(smoothstep(0, F.cien, blisko)).mul(0.13).mul(odw(smoothstep(0.02, 0.1, fw))).mul(mocFugi))));
        sz.addAssign(spoina.mul(0.3).mul(mocFugi));
        // nity w rogach okładziny
        const nit = length(d.sub(F.nit[0])).toVar(), naNicie = odw(smoothstep(F.nit[1] - 0.002, F.nit[1], nit)).mul(okl).mul(odw(smoothstep(0.002, 0.007, fw))).mul(U.plyty).toVar();
        b.mulAssign(odw(naNicie.mul(0.45))); nxy.addAssign(sign(q).mul(d.sub(F.nit[0])).mul(-22).mul(naNicie));
        // dylatacja nawierzchni co 4 m
        const f4 = abs(fract(m.div(F.dylatacja)).sub(0.5)), d4 = vec2(0.5).sub(f4).mul(F.dylatacja).toVar();
        const dyl = max(linia(d4.x, F.szerDylatacji, F.dylatacja, fw), linia(d4.y, F.szerDylatacji, F.dylatacja, fw)).mul(naw).mul(U.plyty);
        b.mulAssign(odw(dyl.mul(0.6)));

        // — faktura z bliska: każda płyta bierze inny kawałek, co druga okładzina obrócona o 90°
        const nr = wn.add(naw).mul(WARSTWY.beton.nr).add(metale.mul(WARSTWY.metal.nr)).add(dach.mul(WARSTWY.zwir.nr)).add(urz.mul(WARSTWY.blacha.nr)).add(drewno.mul(WARSTWY.metal.nr)).toVar();
        const kafel = okl.mul(WARSTWY.okladzina.metry).add(wn.add(naw).mul(WARSTWY.beton.metry)).add(metale.mul(WARSTWY.metal.metry)).add(dach.mul(WARSTWY.zwir.metry)).add(urz.mul(WARSTWY.blacha.metry)).add(drewno.mul(1.6)).toVar();
        const obrot = okl.mul(step(0.5, h3)).toVar(), obroc = (v) => mix(v, vec2(v.y, v.x.negate()), obrot);
        const A = probka(nr, obroc(m).div(kafel).add(vec2(h1, h2).mul(okl.add(naw)).mul(5)).add(vec2(par.y.mul(7.3), par.y.mul(3.1)).mul(drewno)), obroc(mx).div(kafel), obroc(my).div(kafel)).toVar();
        const a = A.xy.mul(255 / 127.5).sub(128 / 127.5).div(SKALA_NORMALNEJ).toVar(); a.assign(mix(a, vec2(a.y.negate(), a.x), obrot));
        // grafit jest prawie czarny: pełne szczotkowanie wygląda na nim jak słoje drewna
        const sila = odw(gr.mul(0.65)).toVar();
        nxy.addAssign(a.mul(U.nierownosci).mul(sila)); b.mulAssign(mix(float(1), A.z.mul(255 / 128), sila)); b.mulAssign(clamp(A.z.mul(255 / 128).sub(1).mul(drewno).mul(3.2).add(1), 0.55, 1.4)); sz.addAssign(A.w.sub(128 / 255).mul(sila));
        // chmury odcienia co kilka metrów: z tej odległości, z której płyty już nie mają szczegółu
        // AGENT: z warstwy `brud`, nie z betonu. Pory betonu powiększone do tej skali dawały równe kropki po 8 cm.
        const C = probka(float(WARSTWY.brud.nr), m.div(21).add(z), mx.div(21), my.div(21)).z;
        b.mulAssign(C.sub(0.5).mul(F.chmury).mul(mix(float(0.6), 1, naw.add(wn).add(dach))).mul(odw(metale.mul(0.7))).add(1));

        // — ślady użytkowania
        const B = probka(float(WARSTWY.brud.nr), m.div(WARSTWY.brud.metry).add(z.mul(0.37)), mx.div(WARSTWY.brud.metry), my.div(WARSTWY.brud.metry)).toVar();
        const sciana = odw(smoothstep(0.55, 0.85, abs(pionowa))).toVar(), wneka = clamp(odw(ao), 0, 1).toVar();
        // zacieki idą w dół ściany, także na kopule, i zaczynają się pod fugą albo gzymsem (ciemniejsze AO)
        const smuga = probka(float(WARSTWY.brud.nr), vec2(m.x.add(z.mul(3.1)), pL.z).div(WARSTWY.brud.metry), vec2(mx.x, zx).div(WARSTWY.brud.metry), vec2(my.x, zy).div(WARSTWY.brud.metry)).x;
        const zaciek = smuga.mul(sciana).mul(mix(float(1), mix(float(0.35), 1, q.y.add(0.5)), okl)).mul(wneka.mul(0.9).add(0.45)).mul(mix(float(1), 0.35, metale)).toVar();
        const cokol = odw(smoothstep(0.1, B.z.mul(0.9).add(0.7), pL.z)).mul(sciana);
        const kurz = wneka.mul(wneka).mul(B.z.mul(0.7).add(0.3)), poziom = naw.add(dach).toVar(), jezdza = smoothstep(0.5, 0.62, szum3(vec3(pL.xy.mul(0.05), z)));
        const slad = B.w.mul(naw).mul(jezdza).toVar();
        const brud = vec3(1).toVar(), ziemia = vec3(0.8, 0.86, 1);      // brud jest cieplejszy: niebieski znika pierwszy
        const doloz = (ile) => brud.mulAssign(vec3(1).sub(ziemia.mul(clamp(ile, 0, 0.8)).mul(U.brud)));
        doloz(zaciek.mul(F.zacieki)); doloz(cokol.mul(F.cokol)); doloz(kurz.mul(F.zalamania)); doloz(B.y.mul(poziom).mul(F.plamy)); b.mulAssign(poziom.mul(SREDNIA_PLAM * F.plamy * 0.87).mul(U.brud).add(1)); doloz(slad.mul(F.opony));
        sz.addAssign(zaciek.mul(0.12).add(cokol.mul(0.15)).add(kurz.mul(0.15)).sub(B.y.mul(dach).mul(0.16)).sub(slad.mul(0.1)).mul(U.brud));

        // — metal: złoto to prawdziwy metal, grafit półmat. Szorstkość dawna 0,34 i 0,42 jest punktem wyjścia
        met.addAssign(zl.mul(0.34).add(gr.mul(0.3)).mul(odw(zaciek.mul(0.5)))); sz.subAssign(zl.mul(0.05));

        // — nierówności do przestrzeni widoku (kierunki u i v z pochodnych; `dFdy` ma odwrócony znak, dlatego `sign(det)`)
        const r1 = cross(py, n).toVar(), r2 = cross(n, px).toVar(), znak = sign(dot(px, r1));
        const t = r1.mul(mx.x).add(r2.mul(my.x)).mul(znak).toVar(), bt = r1.mul(mx.y).add(r2.mul(my.y)).mul(znak).toVar();
        const skala = inverseSqrt(max(max(dot(t, t), dot(bt, bt)), 1e-20));
        n.assign(normalize(n.add(t.mul(nxy.x).add(bt.mul(nxy.y)).mul(skala))));
        // Mapa otoczenia jest rozmyta i ma sufit, więc złoto w cieniu brązowiało. Tu dostaje linię horyzontu: niebo jasne, grunt ciemniejszy.
        const wGore = dot(reflect(doOka.negate(), n), cameraViewMatrix.mul(vec4(0, 0, 1, 0)).xyz);
        b.mulAssign(mix(float(1), mix(float(1.12), 1.75, smoothstep(-0.25, 0.45, wGore)), zl));
        barwa.assign(mix(vec3(1), brud.mul(b), U.wl)); reszta.assign(vec3(sz, met, 1).mul(U.wl));
      });
    });
    return n;
  })();

  // Pierwsze użycie `normalView` liczy normalną razem z resztą, dlatego stoi przed odczytem zmiennych.
  const policz = () => { const n = vec3(0).toVar('fkKolejnosc'); n.assign(normalView); return n; };
  const powierzchnia = (dawna) => Fn(() => { const p = vec4(0).toVar(); policz(); p.assign(dawna); return vec4(p.rgb.mul(barwa), clamp(p.a.add(reszta.x.mul(odw(step(0.93, p.a)))), 0.04, 1)); })().toVar('tnPowierzchnia');
  const metal = (dawny) => clamp(float(dawny).add(reszta.y), 0, 1);
  return { normalna, powierzchnia, metal };
}
