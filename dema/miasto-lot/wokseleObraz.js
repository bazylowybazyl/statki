// Lot Bellatorem nad miastem — OBRAZ WOKSELI MIASTA (etap 2: strzelanie i zniszczenia; własny renderer dema, nie Core3D).
//
// Rysuje stan puli solvera wokseli (`src/3d/woksele/solver.js`, pula budynków dopisywanych w biegu) w scenie miasta,
// w jej świetle (słońce z mapą cienia, wypełnienie, otoczenie PMREM) i jej poście (bloom, ACES):
//  - BRYŁY: sześcian na węzeł (rama z żywych wiązań osiowych — kernel kObraz z `obraz.js`, uszkodzony kurczy się
//    z d), ściana przy żywym wiązaniu z nieuszkodzonym sąsiadem zwija się (nie rysuje się wnętrza). Ściany na brzegu
//    pryzmatu budynku węzła, który ma kawałek siatki modelu, nie rysują się wcale (ani w cieniu): tę stronę rysuje
//    fasada GLB w ramie węzła (`kawalkiBudynkow.js`). Zostaje WNĘTRZE (ściany do pomieszczeń między stropami)
//    i PRZEŁOM (zerwane wiązanie) — beton; skórę z atlasu (`skoraBudynkow.js`, rzut pudełkowy po pozycji w spoczynku
//    w układzie modelu) bierze tylko brzeg węzła bez kawałka siatki; żar po krateże.
//    Dane węzła w buforach obrazu `obraz.js` (układ dla miasta): dane[2i] = (pozycja w spoczynku w układzie modelu,
//    slot modelu w atlasie), dane[2i + 1] = (bity ścian: 0–5 brzeg pryzmatu, 6 — kawałek siatki; odcień, 0, flagi wypieku).
//  - GRUZ: drobiny z puli kGruz (`obraz.js`), kostki z obrotem z drogi.
//  - PYŁ I OGIEŃ: kwady z puli pyłu (`pyl.js`: emisja z węzłów i kłąb przy kraterze) i rekordów błysku solvera — te
//    same wzory co w demie zawaleń, ale w passie sceny miasta z testem głębi (bryły miasta zasłaniają pył) i w jej
//    świetle (pył jasny w dzień, ciemny w nocy; ogień addytywny ponad progiem bloomu).
// Grafy budowane raz; liczba instancji = zakres puli (`ustawZakres`). Bez alokacji w klatce.
// ZAMROŻONY GRUZ (`zniszczenia.js`): bryły rysują też węzły magazynu zamrożonego gruzu — instancje [z, z + zz) za
// zakresem puli z (uniform `uWokMiastoZywe`) czytają magazyn (ZAM_VEC4 vec4 na węzeł, `kawalkiBudynkow.js`): te same
// wielkości, prędkość 0, bez symulacji.
import * as THREE from 'three/webgpu';
import {
  Fn, If, instanceIndex, storage, uniform, uint, float, vec2, vec3, vec4, positionGeometry, normalGeometry, varyingProperty,
  cameraViewMatrix, cameraProjectionMatrix, cameraWorldMatrix, positionViewDirection, texture, max, min, mix, step, smoothstep, abs,
  clamp, dot, normalize, exp, sqrt, select, sin, cos, cross, atan, reflect,
} from 'three/tsl';
import { NIEBO } from '../budynki-miasta/material.js';
import { SZKLO_CCG, GLADKOSC } from '../budynki-miasta/ccg.js';
import { EMISJA_MAX, VEC4_NA_MODEL } from './skoraBudynkow.js';
import { ZAM_VEC4 } from './kawalkiBudynkow.js';

/** Barwy betonu przełomu wg rodzaju węzła (strop, słup, fasada). */
const BETON = Object.freeze([[0.34, 0.325, 0.30], [0.29, 0.28, 0.26], [0.31, 0.30, 0.285]]);
/** Gruz: barwa betonu × ten mnożnik (gruz ciemnych wież nie może świecić bielą). */
const GRUZ_JASN = 0.5;
/** Żar węzła po kraterze: czas zaniku [s] i barwa HDR. */
const ZAR = Object.freeze({ tau: 1.1, barwa: [4.0, 1.25, 0.32] });
const ZAKLADKA = 1.02;          // pół boku sześcianu × 1,02: sąsiednie bryły zachodzą, bez szpar
const SKURCZ = 0.45;            // uszkodzony (d = 1) kurczy się o tyle

const KD_FASADA = 2;

/**
 * o: { solver, obraz, atlas ({ tekstura, dane }), U (uniformy materiałów miasta: uNoc, uZasilanie), dx, modeleMax,
 * zamrozone (magazyn zamrożonego gruzu, `kawalkiBudynkow.js`) }. Wynik: { bryly, gruz, pyl (siatki do sceny),
 * ustawZakres(z, zz) — zakres puli i magazynu, klatka(tau), rozgrzewka(wl) — instancje ≥ 2 na czas kompilacji pod
 * kurtyną, uniformy }.
 */
export function utworzObrazWokseli({ solver, obraz, atlas, U, dx, modeleMax = 32, zamrozone }) {
  const MAX = solver.maxNodes;
  const A = solver.atrybuty;
  const AO = obraz.atrybuty;
  const wWezR = storage(A.wez, 'vec4', 3 * MAX).setName('wokWez').toReadOnly();
  const wMaskaR = storage(A.maska, 'uint', 2 * MAX).setName('wokMaska').toReadOnly();
  const wZarR = storage(A.zar, 'float', MAX).setName('wokZar').toReadOnly();
  const wRamaR = storage(AO.rama, 'vec4', 3 * MAX).setName('wokRama').toReadOnly();
  const wDaneR = storage(AO.dane, 'vec4', AO.dane.count).setName('wokDane').toReadOnly();
  const wZamR = storage(zamrozone, 'vec4', zamrozone.count).setName('wokZamrozone').toReadOnly();
  const uZywe = uniform(0, 'uint').setName('uWokMiastoZywe');
  const aModele = new THREE.StorageInstancedBufferAttribute(new Float32Array(4 * VEC4_NA_MODEL * modeleMax), 4);
  aModele.array.set(atlas.dane.subarray(0, Math.min(atlas.dane.length, aModele.array.length)));
  const wModeleR = storage(aModele, 'vec4', VEC4_NA_MODEL * modeleMax).setName('wokModeleMiasta').toReadOnly();
  const { uTau, uKlatka } = obraz.uniformy;
  const uDxM = uniform(dx).setName('uWokMiastoDx');
  const uDzien = float(1).sub(U.uNoc);

  const fv = (e) => { const v = float(0).toVar(); v.assign(e); return v; };
  const uv_ = (e) => { const v = uint(0).toVar(); v.assign(e); return v; };
  const v3 = (e) => { const v = vec3(0).toVar(); v.assign(e); return v; };
  const v4 = (e) => { const v = vec4(0).toVar(); v.assign(e); return v; };
  const haszT = (a) => {
    const h = uv_(a.bitXor(uint(0x9E3779B1)).mul(uint(0x85EBCA77)));
    h.assign(h.bitXor(h.shiftRight(uint(13))).mul(uint(0xC2B2AE3D)));
    return uv_(h.bitXor(h.shiftRight(uint(16))));
  };
  const czesc = (h, s, maska) => float(h.shiftRight(uint(s)).bitAnd(uint(maska))).div(maska);
  const u1 = (h, s) => float(h.shiftRight(uint(s)).bitAnd(uint(1023))).div(511.5).sub(1);

  // ── BRYŁY ──
  const vP = varyingProperty('vec3', 'vMwP');       // pozycja w spoczynku punktu ściany, układ modelu (skóra)
  const vN = varyingProperty('vec3', 'vMwN');       // normalna w układzie widoku
  const vS = varyingProperty('vec4', 'vMwS');       // ściana: numer kierunku (0–5), zewnętrzna w spoczynku, najbardziej zewnętrzna, d
  const vM = varyingProperty('vec4', 'vMwM');       // slot modelu, odcień, żar, rodzaj węzła
  const vNw = varyingProperty('vec3', 'vMwNw');     // normalna w świecie (światło i odbicie nieba)

  const budujPozycje = (varyingi) => Fn(() => {
    const i = uv_(instanceIndex);
    const C = v3(positionGeometry);
    const nf = v3(normalGeometry);
    // instancja za zakresem puli (uZywe) — węzeł magazynu zamrożonego gruzu (ZAM_VEC4 vec4: pozycja, rama ×3, dane ×2,
    // (maska, żar, 0, 0)); prędkość 0. Odczyt w dwóch krokach jak dla puli: najpierw to, co decyduje o ścianie.
    const zam = i.greaterThanEqual(uZywe);
    const i3 = uv_(uint(3).mul(i));
    const zb = uv_(select(zam, i.sub(uZywe).mul(uint(ZAM_VEC4)), uint(0)));
    const pw = v4(vec4(0, 0, 0, -1));
    const f0 = v4(vec4(0));
    const mI = uv_(uint(0));
    const d1 = v4(vec4(0));
    If(zam, () => {
      pw.assign(wZamR.element(zb));
      f0.assign(wZamR.element(zb.add(uint(1))));
      d1.assign(wZamR.element(zb.add(uint(5))));
      mI.assign(uint(wZamR.element(zb.add(uint(6))).x.add(0.5)));
    }).Else(() => {
      pw.assign(wWezR.element(i3));
      f0.assign(wRamaR.element(i3));
      d1.assign(wDaneR.element(uint(2).mul(i).add(uint(1))));
      mI.assign(wMaskaR.element(i));
    });
    const P = v3(vec3(0));
    const Nw = v3(vec3(0, 0, 1));
    const Pm = v3(vec3(0));
    const Sv = v4(vec4(0));
    const Mv = v4(vec4(0));
    // kierunek ściany: 0 +x, 1 −x, 2 +y, 3 −y, 4 +z, 5 −z (kolejność KIER w budowa.js)
    const os = fv(step(0.5, abs(nf.y)).add(step(0.5, abs(nf.z)).mul(2)));
    const ujemna = fv(step(nf.x.add(nf.y).add(nf.z), 0));
    const kier = uv_(uint(os.mul(2).add(ujemna)));
    const bit = uv_(uint(1).shiftLeft(kier));
    If(pw.w.greaterThanEqual(0), () => {
      const d = fv(f0.w);
      // bity ściany (dane[2i + 1].x): 0–5 brzeg pryzmatu budynku, 6 — węzeł ma kawałek siatki modelu
      const bz = uv_(uint(d1.x));
      // ściana na brzegu bryły węzła z kawałkiem siatki: zakrywa ją fasada modelu (`kawalkiBudynkow.js`), także w cieniu
      const zakryta = uv_(select(bz.bitAnd(bit).notEqual(uint(0)).and(bz.bitAnd(uint(64)).notEqual(uint(0))), uint(1), uint(0)));
      // ściana przy żywym wiązaniu z nieuszkodzonym sąsiadem: zwinięta (wnętrze budynku)
      If(mI.bitAnd(bit).equal(uint(0)).or(d.greaterThan(0.02)).and(zakryta.equal(uint(0))), () => {
        const f1 = v4(vec4(0));
        const f2 = v4(vec4(0));
        const vel = v3(vec3(0));
        If(zam, () => {
          f1.assign(wZamR.element(zb.add(uint(2))));
          f2.assign(wZamR.element(zb.add(uint(3))));
        }).Else(() => {
          f1.assign(wRamaR.element(i3.add(uint(1))));
          f2.assign(wRamaR.element(i3.add(uint(2))));
          vel.assign(wWezR.element(i3.add(uint(1))).xyz);
        });
        const x = v3(pw.xyz.add(vel.mul(uTau)));
        const s = fv(uDxM.mul(0.5 * ZAKLADKA).mul(float(1).sub(d.mul(SKURCZ))));
        P.assign(x.add(f0.xyz.mul(C.x).add(f1.xyz.mul(C.y)).add(f2.xyz.mul(C.z)).mul(s)));
        Nw.assign(normalize(f0.xyz.mul(nf.x).add(f1.xyz.mul(nf.y)).add(f2.xyz.mul(nf.z))));
        if (varyingi) {
          const d0 = v4(vec4(0));
          const z = fv(0);
          If(zam, () => {
            d0.assign(wZamR.element(zb.add(uint(4))));
            z.assign(wZamR.element(zb.add(uint(6))).y);
          }).Else(() => {
            d0.assign(wDaneR.element(uint(2).mul(i)));
            z.assign(wZarR.element(i));
          });
          const fl = uv_(uint(d1.w));
          // skóra z atlasu tylko na brzegu pryzmatu węzła BEZ kawałka siatki (reszta — beton wnętrza i przełomu)
          const zewn = fv(select(bz.bitAnd(bit).notEqual(uint(0)).and(bz.bitAnd(uint(64)).equal(uint(0))).and(kier.lessThan(uint(5))), float(1), float(0)));
          const najdalej = fv(1);
          Pm.assign(d0.xyz.add(C.mul(uDxM.mul(0.5))));
          Sv.assign(vec4(float(kier), zewn, najdalej, d));
          const wiek = fv(uKlatka.sub(z).div(60));
          const zar = fv(select(z.greaterThan(0), exp(max(wiek, 0).div(-ZAR.tau)), float(0)));
          Mv.assign(vec4(d0.w, d1.y, zar, float(fl.shiftRight(uint(2)).bitAnd(uint(7)))));
        }
      });
    });
    if (varyingi) {
      vP.assign(Pm);
      vS.assign(Sv);
      vM.assign(Mv);
      vN.assign(cameraViewMatrix.mul(vec4(Nw, 0)).xyz);
      vNw.assign(Nw);
    }
    return P;
  })();

  const atlasT = atlas.tekstura, atlasE = atlas.teksturaEmisji;
  const geoBox = new THREE.BoxGeometry(2, 2, 2);
  const geo = new THREE.InstancedBufferGeometry();
  geo.index = geoBox.index;
  geo.setAttribute('position', geoBox.attributes.position);
  geo.setAttribute('normal', geoBox.attributes.normal);
  geo.instanceCount = 0;

  const mat = new THREE.MeshStandardNodeMaterial();
  mat.name = 'Woksele miasta — bryły';
  mat.map = null;
  mat.positionNode = budujPozycje(true);
  mat.castShadowPositionNode = budujPozycje(false);
  mat.normalNode = normalize(vN);
  // skóra: widok wzdłuż normalnej ściany (rzut pudełkowy), współrzędne kamery widoku z pozycji w spoczynku → uv atlasów
  // (zmienna przed próbkami: pochodne mipmapy na początku grafu, pułapki 15, 29); A — albedo i szorstkość (rgb, a),
  // B — barwa świateł
  const uvSkory = Fn(() => {
    const kier = uv_(uint(vS.x.add(0.5)));
    const P = v3(vP);
    const xc = fv(P.x);
    const yc = fv(P.z);
    const widok = uv_(uint(0));
    If(kier.equal(uint(0)), () => { xc.assign(P.y); widok.assign(uint(1)); })
      .ElseIf(kier.equal(uint(1)), () => { xc.assign(P.y.negate()); widok.assign(uint(2)); })
      .ElseIf(kier.equal(uint(2)), () => { xc.assign(P.x.negate()); widok.assign(uint(3)); })
      .ElseIf(kier.equal(uint(3)), () => { widok.assign(uint(4)); })
      .ElseIf(kier.equal(uint(4)), () => { yc.assign(P.y); widok.assign(uint(0)); });
    const baza = uv_(uint(vM.x.add(0.5)).mul(uint(VEC4_NA_MODEL)));
    const af = v4(wModeleR.element(baza.add(widok)));
    return vec2(af.x.mul(xc).add(af.y), af.z.mul(yc).add(af.w));
  })().toVar('mwSkoraUv');
  const skora = Fn(() => {
    const ostra = v4(texture(atlasT, uvSkory));
    const rozmyta = v4(texture(atlasT, uvSkory).level(5));
    // ściana zasłonięta w widoku (dziedziniec, wnęka): barwa fasady z okolicy (rozmyty widok) zamiast cudzej ściany
    return mix(rozmyta, ostra, vS.z);
  })().toVar('mwSkora');
  const skoraE = Fn(() => texture(atlasE, uvSkory).rgb.mul(vS.z.mul(0.7).add(0.3)))().toVar('mwSkoraE');
  const waga = Fn(() => {
    // skóra na ścianie zewnętrznej w spoczynku, bez spodu; uszkodzony węzeł przechodzi w beton
    const bezSpodu = fv(step(vS.x, 4.5));
    return vS.y.mul(bezSpodu).mul(float(1).sub(smoothstep(0.15, 0.7, vS.w)));
  })().toVar('mwWaga');
  const beton = Fn(() => {
    const kd = fv(vM.w);
    const b = v3(vec3(...BETON[0]));
    If(kd.greaterThan(0.5).and(kd.lessThan(1.5)), () => { b.assign(vec3(...BETON[1])); })
      .ElseIf(kd.greaterThan(1.5), () => { b.assign(vec3(...BETON[KD_FASADA])); });
    // szum na komórkę 3 m, żeby przełom nie był płaską kartką
    const p = v3(vP.div(3).floor());
    const h = haszT(uint(p.x.add(4096)).mul(uint(73856093)).bitXor(uint(p.y.add(4096)).mul(uint(19349663))).bitXor(uint(p.z.add(4096)).mul(uint(83492791))));
    return b.mul(vM.y).mul(czesc(h, 0, 255).mul(0.25).add(0.82));
  })().toVar('mwBeton');
  mat.colorNode = vec4(mix(beton, skora.rgb, waga), 1);
  mat.roughnessNode = mix(float(0.92), clamp(skora.a, 0.04, 1.0), waga);
  mat.metalnessNode = float(0);
  mat.emissiveNode = Fn(() => {
    const kol = v3(mix(beton, skora.rgb, waga));
    // dzień (wzór materiału budowli `ccg.js`): odbicie nieba na gładkiej skórze i światło nieba na ścianach — inaczej
    // obudzony budynek ciemnieje i brązowieje obok swojej bryły GLB
    const n = v3(normalize(vNw));
    const v = v3(normalize(cameraWorldMatrix.mul(vec4(positionViewDirection, 0)).xyz));
    const r = v3(reflect(v.negate(), n));
    const wDol = smoothstep(0.0, 0.9, r.z.negate());
    const doZenitu = smoothstep(-0.02, 1.0, r.z);
    const niebo = mix(mix(vec3(...NIEBO.horyzont), vec3(...NIEBO.dol), wDol), vec3(...NIEBO.zenit), doZenitu);
    const x = fv(float(1).sub(clamp(dot(n, v), 0, 1)));
    const x2 = fv(x.mul(x));
    const fresnel = SZKLO_CCG.f0.add(float(1).sub(SZKLO_CCG.f0).mul(x2.mul(x2).mul(x)));
    const gladkie = fv(float(1).sub(smoothstep(GLADKOSC.od, GLADKOSC.do, skora.a)).mul(waga));
    const odbicie = min(niebo.mul(fresnel), vec3(SZKLO_CCG.maks)).mul(gladkie);
    const irr = v3(mix(mix(vec3(...NIEBO.otoczenieSciana), vec3(...NIEBO.otoczenieGora), max(n.z, 0)), vec3(...NIEBO.otoczenieDol), max(n.z.negate(), 0)));
    const e = v3(odbicie.add(kol.mul(irr).mul(float(1).sub(gladkie.mul(0.6)))).mul(uDzien));
    // światła (okna, neony): barwa z atlasu B × EMISJA_MAX (= emisja × emisjaSkala modelu), noc pełna, dzień jak budowle generatora
    const moc = fv(mix(SZKLO_CCG.emisjaDzien, float(1), U.uNoc).mul(U.uZasilanie));
    e.addAssign(skoraE.mul(EMISJA_MAX).mul(moc).mul(waga));
    // żar po kraterze
    e.addAssign(vec3(...ZAR.barwa).mul(vM.z));
    return e;
  })();
  const bryly = new THREE.Mesh(geo, mat);
  bryly.name = 'Woksele miasta — bryły';
  bryly.frustumCulled = false;
  bryly.castShadow = true;
  bryly.receiveShadow = true;

  // ── GRUZ ── drobiny puli kGruz: (pozycja, rozmiar), (prędkość, węzeł źródłowy)
  const CAP_G = AO.czastki.count / 2;
  const wCzR = storage(AO.czastki, 'vec4', 2 * CAP_G).setName('wokCzastki').toReadOnly();
  const vNG = varyingProperty('vec3', 'vMwNG');
  const vKG = varyingProperty('vec3', 'vMwKG');
  const geoG = new THREE.InstancedBufferGeometry();
  geoG.index = geoBox.index;
  geoG.setAttribute('position', geoBox.attributes.position);
  geoG.setAttribute('normal', geoBox.attributes.normal);
  geoG.instanceCount = 0;
  const matG = new THREE.MeshStandardNodeMaterial();
  matG.name = 'Woksele miasta — gruz';
  matG.map = null;
  matG.positionNode = Fn(() => {
    const q = uv_(instanceIndex);
    const a = v4(wCzR.element(uint(2).mul(q)));
    const b = v4(wCzR.element(uint(2).mul(q).add(uint(1))));
    const hq = haszT(q);
    const C = v3(positionGeometry);
    const nf = v3(normalGeometry);
    const x = v3(a.xyz.add(b.xyz.mul(uTau)));
    const sk = v3(vec3(float(0.7).add(czesc(hq, 2, 63).mul(0.6)), float(0.7).add(czesc(hq, 8, 63).mul(0.6)), float(0.5).add(czesc(hq, 14, 63).mul(0.6))));
    const kat = fv(x.x.add(x.y).add(x.z).mul(0.02).mul(float(1).add(u1(hq, 20))));
    const os = v3(normalize(vec3(u1(hq, 1), u1(hq, 11), u1(hq, 21).add(1e-3))));
    const c = fv(cos(kat));
    const s = fv(sin(kat));
    const obroc = (w) => w.mul(c).add(cross(os, w).mul(s)).add(os.mul(dot(os, w).mul(float(1).sub(c))));
    const P = v3(a.xyz);
    const kolG = v3(vec3(...BETON[0]).mul(czesc(hq, 26, 31).mul(0.45).add(0.6)).mul(GRUZ_JASN));
    If(a.w.greaterThan(0), () => {
      P.assign(x.add(obroc(C.mul(sk).mul(a.w))));
      // barwa miejsca, z którego odpadł (jak gruz bazy w grze): skóra budynku z widoków +X i +Y przy węźle źródłowym, mały
      // poziom mipmapy — gruz ciemnej wieży jest ciemny, a betonowy przełom zostaje w mieszance
      const d0 = v4(wDaneR.element(uint(2).mul(uint(b.w))));
      const baza = uv_(uint(d0.w.add(0.5)).mul(uint(VEC4_NA_MODEL)));
      const a1 = v4(wModeleR.element(baza.add(uint(1))));
      const a3 = v4(wModeleR.element(baza.add(uint(3))));
      const u1v = vec2(a1.x.mul(d0.y).add(a1.y), a1.z.mul(d0.z).add(a1.w));
      const u3v = vec2(a3.x.mul(d0.x.negate()).add(a3.y), a3.z.mul(d0.z).add(a3.w));
      const sk1 = v3(texture(atlasT, u1v).level(3).rgb);
      const sk3 = v3(texture(atlasT, u3v).level(3).rgb);
      kolG.assign(mix(kolG, sk1.add(sk3).mul(0.5), 0.55));
    });
    vKG.assign(kolG);
    vNG.assign(cameraViewMatrix.mul(vec4(obroc(nf), 0)).xyz);
    return P;
  })();
  matG.normalNode = normalize(vNG);
  matG.colorNode = vec4(vKG, 1);
  matG.roughnessNode = float(0.95);
  matG.metalnessNode = float(0);
  matG.emissiveNode = vKG.mul(vec3(...NIEBO.otoczenieSciana)).mul(uDzien);
  const gruz = new THREE.Mesh(geoG, matG);
  gruz.name = 'Woksele miasta — gruz';
  gruz.frustumCulled = false;
  gruz.receiveShadow = true;

  // ── PYŁ I OGIEŃ ── kwady w płaszczyźnie widoku (kamera ortho), test głębi sceny, mieszanie (1, 1 − a): pył (kolor · a, a), ogień (rgb, 0)
  const pylO = obraz.pyl;
  const PU = pylO.uniformy;
  const CAP_P = pylO.aPyl.count / 3;
  const BLYSKI = solver.blyski;
  const KW_BLYSK = 3;
  const wPylR = storage(pylO.aPyl, 'vec4', 3 * CAP_P).setName('wokPyl').toReadOnly();
  const wBlyskR = storage(A.blysk, 'vec4', 3 * BLYSKI).setName('wokBlysk').toReadOnly();
  const uPylJasn = uniform(1.15).setName('uMwPylJasn');     // pył w świetle dnia sceny (słońce 3,1): mnożnik barwy
  const uOgien = uniform(1.25).setName('uMwOgien');         // ogień błysku: mnożnik HDR
  const geoP = new THREE.InstancedBufferGeometry();
  const plaski = new THREE.PlaneGeometry(2, 2);
  geoP.index = plaski.index;
  geoP.setAttribute('position', plaski.attributes.position);
  geoP.instanceCount = 0;
  const vUv = varyingProperty('vec2', 'vMwPylUv');
  const vKol = varyingProperty('vec3', 'vMwPylKol');
  const vA = varyingProperty('float', 'vMwPylA');
  const vRodz = varyingProperty('float', 'vMwPylRodz');
  const vFaz = varyingProperty('vec2', 'vMwPylFaz');
  const matP = new THREE.NodeMaterial();
  matP.name = 'Woksele miasta — pył i ogień';
  matP.map = null;
  matP.lights = false;
  matP.transparent = true;
  matP.depthWrite = false;
  matP.depthTest = true;
  matP.blending = THREE.CustomBlending;
  matP.blendEquation = THREE.AddEquation;
  matP.blendSrc = THREE.OneFactor;
  matP.blendDst = THREE.OneMinusSrcAlphaFactor;
  matP.blendEquationAlpha = THREE.AddEquation;
  matP.blendSrcAlpha = THREE.OneFactor;
  matP.blendDstAlpha = THREE.OneMinusSrcAlphaFactor;
  matP.vertexNode = Fn(() => {
    const id = uv_(instanceIndex);
    const C = vec2(0).toVar();
    C.assign(positionGeometry.xy);
    const W = v3(vec3(0));
    const R = fv(0);
    const Al = fv(0);
    const Kol = v3(vec3(0));
    const Faz = vec2(0).toVar();
    Faz.assign(vec2(0));
    const Rodz = fv(0);
    const zakres = fv(1);
    If(id.lessThan(PU.uKapP), () => {
      const q3 = uv_(uint(3).mul(id));
      const b = v4(wPylR.element(q3.add(uint(1))));
      If(b.w.greaterThan(0), () => {
        const a = v4(wPylR.element(q3));
        const c = v4(wPylR.element(q3.add(uint(2))));
        const wiek = fv(a.w.add(uTau));
        W.assign(a.xyz.add(b.xyz.mul(uTau)));
        R.assign(b.w.mul(PU.uR0).add(PU.uRt.mul(sqrt(wiek))));
        Al.assign(c.x.mul(PU.uAlfa).mul(0.075).mul(min(wiek.mul(4), 1)).mul(max(float(1).sub(wiek.div(c.z)), 0)));
        Kol.assign(vec3(0.62, 0.58, 0.52).mul(c.y));
      });
    }).Else(() => {
      const r = uv_(id.sub(PU.uKapP));
      const s = uv_(r.div(uint(KW_BLYSK)));
      const k = uv_(r.sub(s.mul(uint(KW_BLYSK))));
      const s3 = uv_(uint(3).mul(s));
      const b = v4(wBlyskR.element(s3.add(uint(1))));
      If(b.w.greaterThan(0), () => {
        const a = v4(wBlyskR.element(s3));
        const c = v4(wBlyskR.element(s3.add(uint(2))));
        const wiek = fv(uKlatka.sub(a.w).div(60).add(uTau));
        const hE = haszT(uint(c.y));
        const hp = haszT(hE.add(k.mul(uint(211))));
        If(k.lessThan(uint(2)).or(hE.shiftRight(uint(3)).bitAnd(uint(1)).equal(uint(1))), () => {
          const pl = fv(select(k.equal(uint(0)), float(0), float(1)));
          const tauZ = fv(select(c.z.greaterThanEqual(20), float(0.075), float(0.05)));
          const I = fv(b.w.mul(pylO.uBlysk).mul(min(wiek.add(1 / 60).mul(20), 1)).mul(exp(max(wiek.sub(2 / 60), 0).div(tauZ).negate())).mul(float(1).sub(pl.mul(0.25))));
          const of = v3(vec3(u1(hp, 0).mul(0.6), u1(hp, 10).mul(0.6), u1(hp, 20).mul(0.4)).mul(c.x).mul(pl));
          W.assign(a.xyz.add(b.xyz.mul(uTau)).add(of));
          R.assign(c.x.mul(select(pl.lessThan(0.5), float(0.9), czesc(hp, 4, 255).mul(0.35).add(0.55))).mul(wiek.mul(3.2).add(1)));
          Al.assign(I);
          Faz.assign(vec2(czesc(hp, 8, 255).mul(6.283), czesc(hp, 16, 255).mul(6.283)));
          Rodz.assign(1);
          zakres.assign(1.55);
        });
      });
    });
    const pv = v4(cameraViewMatrix.mul(vec4(W, 1)));
    const clip = v4(vec4(2, 2, 2, 1));
    If(Al.greaterThan(0.002), () => {
      // ogień wysunięty ku kamerze o 0,7 r (nie chowa się w bryle, z której wybucha)
      clip.assign(cameraProjectionMatrix.mul(vec4(pv.xy.add(C.mul(R).mul(zakres)), pv.z.add(R.mul(0.7).mul(Rodz)), 1)));
    });
    vUv.assign(C.mul(zakres));
    vKol.assign(Kol);
    vA.assign(Al);
    vRodz.assign(Rodz);
    vFaz.assign(Faz);
    return clip;
  })();
  matP.fragmentNode = Fn(() => {
    const d2 = fv(dot(vUv, vUv));
    const wyj = v4(vec4(0));
    If(vRodz.lessThan(0.5), () => {
      If(d2.lessThan(1), () => {
        const q = fv(float(1).sub(d2));
        const a = fv(vA.mul(q).mul(q));
        // pył w świetle sceny: jasny w dzień, w nocy przygaszony
        const jasn = fv(mix(float(0.12), uPylJasn, uDzien));
        wyj.assign(vec4(vKol.mul(a).mul(jasn), a));
      });
    }).Else(() => {
      const an = fv(atan(vUv.y, vUv.x));
      const ks = fv(sin(an.mul(3).add(vFaz.x)).mul(0.28).add(sin(an.mul(5).add(vFaz.y)).mul(0.16)).add(sin(an.mul(9).add(vFaz.x).add(vFaz.y)).mul(0.08)).add(1));
      const dk = fv(d2.div(ks.mul(ks)));
      If(dk.lessThan(1), () => {
        const q = fv(float(1).sub(dk));
        const a = fv(vA.mul(q).mul(q).mul(uOgien));
        const go = fv(min(a, 1));
        wyj.assign(vec4(a, a.mul(go.mul(0.4).add(0.32)), a.mul(go.mul(go).mul(0.3).add(0.05)), 0));
      });
    });
    return wyj;
  })();
  const pyl = new THREE.Mesh(geoP, matP);
  pyl.name = 'Woksele miasta — pył i ogień';
  pyl.frustumCulled = false;
  pyl.renderOrder = 20;
  const instPyl = () => Math.max(2, PU.uKapP.value + KW_BLYSK * BLYSKI);

  let zakres = 0, zakresZam = 0, gruzWl = false, pylWl = false;
  /** Liczba węzłów rysunku: zakres puli z i zakres magazynu zamrożonego gruzu zz (instancje [z, z + zz)). */
  function ustawZakres(z, zz = zakresZam) { zakres = z; zakresZam = zz; uZywe.value = z; geo.instanceCount = z + zz; }
  /** Gruz i pył rysują się od pierwszego zdarzenia (do tego czasu nic nie emituje). */
  function wlaczEfekty() {
    if (!gruzWl) { gruzWl = true; geoG.instanceCount = CAP_G; }
    if (!pylWl) { pylWl = true; geoP.instanceCount = instPyl(); }
  }
  /** Rozgrzewka pod kurtyną: liczniki ≥ 2 (pipeline z instancjami, pass sceny i cienia); zwraca przywrócenie. */
  function rozgrzewka() {
    geo.instanceCount = Math.max(2, zakres + zakresZam); geoG.instanceCount = Math.max(2, geoG.instanceCount); geoP.instanceCount = instPyl();
    return () => { geo.instanceCount = zakres + zakresZam; geoG.instanceCount = gruzWl ? CAP_G : 0; geoP.instanceCount = pylWl ? instPyl() : 0; };
  }

  return {
    bryly, gruz, pyl, siatki: [bryly, gruz, pyl], materialy: { bryly: mat, gruz: matG, pyl: matP },
    ustawZakres, wlaczEfekty, rozgrzewka, uniformy: { uPylJasn, uOgien, uDxM },
    /** Dane modeli (afin widoków atlasu) — po zmianie atlasu. */
    wpiszModele(dane) { aModele.array.set(dane.subarray(0, Math.min(dane.length, aModele.array.length))); aModele.needsUpdate = true; },
  };
}
