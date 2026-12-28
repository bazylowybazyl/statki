// OGIEŃ I POWIETRZE WOKÓŁ OKRĘTU — obraz (TSL). Jeden rysunek: tylne ściany pudła ustawionego wzdłuż strumienia, a w pikselu
// marsz przez gaz. Kształt bierze się z odległości od kadłuba (`poleOdleglosci.js`), więc płomień przylega do prawdziwej
// bryły, odrywa się od jej krawędzi i kończy na wieżach i podniesionych klapach.
//
// Dwa kroki na klatkę:
// 1. `kernel` — kolumny wzdłuż strumienia (nawietrzna → zawietrzna) zbierają, ile ciepła niesie gaz, który minął kadłub, gdzie
//    jest cień za kadłubem, skąd wieje i gdzie idzie smuga za klapą. Stan bez historii: zwrot okrętu, pauza i przeskok nie szkodzą.
// 2. materiał — fala przed kadłubem, włókna płomieni z szumu płynącego ze strumieniem, dym za rufą, para i stożek przy
//    prędkości dźwięku. Barwa jest barwą nieprzezroczystego płomienia, więc nad jasnymi chmurami ogień zostaje pomarańczowy.
//
// METR WZORCA: długości w grafie są w skali superkapitału (1704 m), `zasieg.w` przelicza je na okręt.
import * as THREE from 'three/webgpu';
import {
  Break, Fn, If, Loop, abs, cameraFar, cameraNear, clamp, depth, dot, exp, float, fract, instanceIndex, int, ivec2, ivec3, length, max, min,
  mix, modelViewMatrix, positionGeometry, positionView, property, screenCoordinate, smoothstep, texture3D, textureLoad, textureStore, uniform,
  varyingProperty, vec2, vec3, vec4, viewZToPerspectiveDepth
} from 'three/tsl';
import { cloudNoiseTexture } from '../../planetGen/planetGenNoise3D.js';
import { widokWAtmosferze } from '../atmosfera.js';
import { KOMOREK_NA_DLUGOSC, KRES_ODLEGLOSCI, siatkaPola } from './poleOdleglosci.js';
import { BOK_SZUMU } from './szumNiebieski.js';

export const WZORZEC = 1704;                               // długość okrętu, dla której dobrane są wymiary [m]
export const POLE = Object.freeze({ x: 112, y: 72, z: 72 }); // siatka gazu: wzdłuż strumienia, w poprzek, w górę
const KROKI = 88;
export const BOK = 1.35;                                   // pudło szersze od siatki gazu: ogon się rozchodzi
const gladko = (a, b, x) => smoothstep(a, b, x);
const spada = (a, b, x) => smoothstep(a, b, x).oneMinus();

/** Barwa gazu o temperaturze `t` 0…1: ciemna czerwień, pomarańcz, żółć, biel (HDR). */
export function barwaZaru(t) {
  const u = clamp(t, 0, 1).mul(4).toVar();
  const c = mix(vec3(0.10, 0.004, 0.0005), vec3(0.85, 0.05, 0.004), clamp(u, 0, 1)).toVar();
  c.assign(mix(c, vec3(2.4, 0.30, 0.018), clamp(u.sub(1), 0, 1)));
  c.assign(mix(c, vec3(4.4, 1.25, 0.13), clamp(u.sub(2), 0, 1)));
  return mix(c, vec3(8, 4.9, 2.0), clamp(u.sub(3), 0, 1));
}

/** Wierzchołek pudła gazu: od dziobu wzdłuż strumienia do końca ogona. */
export const naPudlo = (u, q) => u.srodek.add(u.e1.mul(mix(u.zasieg.x.negate(), u.zasieg.x.add(u.ogon.x), q.x.mul(0.5).add(0.5))))
  .add(u.e2.mul(q.y.mul(u.zasieg.y).mul(BOK))).add(u.e3.mul(q.z.mul(u.zasieg.z).mul(BOK)));

/**
 * Uniformy, tekstury, kernel i siatka gazu jednego modelu okrętu. `obrys` — pudło kadłuba w ramie płyt P0. `komorek` — gęstość pola
 * odległości, `chowanie` — o ile komórek odsuwa się zamknięta klapa (za blisko: gaz owija jej otwarte położenie), `pokladu: false` — bryła bez spodu i pokładu (Iglica spada podstawą w dół), gaz jest równy dookoła osi.
 */
export function gazOkretu(obrys, { komorek = KOMOREK_NA_DLUGOSC, pokladu = true, chowanie = 9 } = {}) {
  const KOMORKA = WZORZEC / komorek;                       // komórka pola odległości [m wzorca]
  const S = siatkaPola(obrys, komorek), u = {
    srodek: uniform(new THREE.Vector3((obrys.x0 + obrys.x1) / 2, (obrys.y0 + obrys.y1) / 2, (obrys.z0 + obrys.z1) / 2)),
    e1: uniform(new THREE.Vector3(-1, 0, 0)), e2: uniform(new THREE.Vector3(0, 1, 0)), e3: uniform(new THREE.Vector3(0, 0, -1)),
    zasieg: uniform(new THREE.Vector4(1, 1, 1, (obrys.x1 - obrys.x0) / WZORZEC)),   // pół pudła wzdłuż e1, e2, e3 [m], metr wzorca
    moc: uniform(new THREE.Vector4(0, 0, 0, 0)),           // ogień, smugi pary, stożek, otwarcie klap
    ogon: uniform(new THREE.Vector4(1, 0, 1, 0)),          // długość ogona [m], miejsce stożka [m wzorca], jasność pary, jonizacja
    plomien: uniform(1),                                   // 0 — ten materiał daje samą parę, świeci `plazmaTSL.js`
    fazy: uniform(new THREE.Vector4(0, 0, 0, 0))           // przesunięcia trzech szumów i ziarno klatki
  };
  const f = u.zasieg.w, rog = vec3(S.x0, S.y0, S.z0), bok = vec3(S.W, S.H, S.D);
  const n = S.W * S.H * S.D, puste = new Uint16Array(2 * n).fill(THREE.DataUtils.toHalfFloat(KRES_ODLEGLOSCI));
  const bryla = new THREE.Data3DTexture(puste, S.W, S.H, S.D);
  bryla.name = 'okręt — odległość od kadłuba';
  bryla.format = THREE.RGFormat; bryla.type = THREE.HalfFloatType;
  bryla.minFilter = bryla.magFilter = THREE.LinearFilter;
  bryla.unpackAlignment = 4; bryla.needsUpdate = true;
  const pole = new THREE.Storage3DTexture(POLE.x, POLE.y, POLE.z);
  pole.name = 'okręt — gaz w strumieniu';
  pole.type = THREE.HalfFloatType;
  pole.minFilter = pole.magFilter = THREE.LinearFilter;
  pole.generateMipmaps = false;
  const szum = cloudNoiseTexture();
  const ziarnoTex = new THREE.DataTexture(new Uint8Array(BOK_SZUMU * BOK_SZUMU), BOK_SZUMU, BOK_SZUMU, THREE.RedFormat, THREE.UnsignedByteType);
  ziarnoTex.name = 'okręt — ziarno marszu';
  ziarnoTex.wrapS = ziarnoTex.wrapT = THREE.RepeatWrapping;
  ziarnoTex.minFilter = ziarnoTex.magFilter = THREE.NearestFilter;
  ziarnoTex.generateMipmaps = false; ziarnoTex.unpackAlignment = 1; ziarnoTex.needsUpdate = true;

  // Odległości [m wzorca] w punkcie ramy P0: x — do kadłuba z klapami, y — do samego kadłuba, z — do otwartych klap.
  const odleglosci = p => {
    const q = p.sub(rog).div(S.cell).toVar();
    const poza = length(max(vec3(0), max(q.negate().add(0.5), q.sub(bok).add(0.5))));
    const v = texture3D(bryla, q.div(bok)).level(0).rg.toVar();
    const klapy = v.y.add(u.moc.w.oneMinus().mul(chowanie));
    return vec3(min(v.x, klapy), v.x, klapy).add(poza).mul(KOMORKA).toVar();
  };

  const kernel = Fn(() => {
    const j = int(instanceIndex.mod(POLE.y)), k = int(instanceIndex.div(POLE.y));
    const a = u.zasieg, krok = a.x.mul(2 / POLE.x).toVar(), d = krok.div(f).toVar();
    const start = u.srodek.add(u.e2.mul(float(j).add(0.5).mul(2 / POLE.y).sub(1).mul(a.y)))
      .add(u.e3.mul(float(k).add(0.5).mul(2 / POLE.z).sub(1).mul(a.z))).sub(u.e1.mul(a.x)).toVar();
    const cieplo = float(0).toVar(), cien = float(0).toVar(), czolo = float(0).toVar(), smuga = float(0).toVar(), przed = float(300).toVar();
    Loop(POLE.x, ({ i }) => {
      const p = start.add(u.e1.mul(float(i).add(0.5).mul(krok))).toVar();
      const s = odleglosci(p), nadPokladem = float(0).toVar();
      // Kadłub zbliża się z prądem: strona naporu. Bez klap, bo każda robiłaby przed sobą falę i ogień zasłoniłby okręt.
      czolo.assign(mix(czolo, clamp(przed.sub(s.y).div(d), 0, 1), 0.6));
      przed.assign(s.y);
      If(s.y.lessThan(0), () => { cien.assign(1); cieplo.mulAssign(0.4); }).Else(() => {
        cien.mulAssign(exp(d.div(-230)));
        // Pokład jest osłonięty: okręt wchodzi w powietrze brzuchem, więc nad pokładem gaz jest rzadszy.
        if (pokladu) nadPokladem.assign(clamp(s.y.sub(odleglosci(p.sub(vec3(0, 0, f.mul(26)))).y).div(26), 0, 1));
        const zrodlo = czolo.mul(1.9).add(0.085).mul(nadPokladem.mul(-0.82).add(1));
        cieplo.assign(min(1, cieplo.mul(exp(d.div(-1100)))
          .add(exp(s.y.div(-22)).mul(zrodlo).mul(d.div(95)).mul(cien.mul(-0.7).add(1)))));
      });
      smuga.assign(max(smuga.mul(exp(d.div(-320))), exp(max(s.z, 0).div(-10)).mul(u.moc.w)));
      textureStore(pole, ivec3(i, j, k), vec4(cieplo, cien, czolo.mul(nadPokladem.mul(-0.7).add(1)), smuga));
    });
  })().compute(POLE.y * POLE.z, [64]).setName('ogienStrumien');

  const vPunkt = varyingProperty('vec3', 'vOgienPunkt'), vOko = varyingProperty('vec3', 'vOgienOko');
  const pozycja = property('vec3', 'ogienPozycja');
  const naOsie = v => vec3(dot(v, u.e1), dot(v, u.e2), dot(v, u.e3));

  const m = new THREE.NodeMaterial();
  m.name = 'okręt — ogień i para w atmosferze';
  m.side = THREE.BackSide;
  m.transparent = true; m.depthWrite = false; m.fog = false; m.lights = false; m.toneMapped = false;
  m.blending = THREE.CustomBlending; m.blendEquation = THREE.AddEquation;
  m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor; m.premultipliedAlpha = false;
  m.positionNode = Fn(() => {
    const p = naPudlo(u, positionGeometry).toVar();
    vPunkt.assign(p.sub(u.srodek));
    // wektor do oka w ramie płyt: odwrotny obrót widoku
    vOko.assign(vec4(modelViewMatrix.mul(vec4(p, 1)).xyz.negate(), 0).mul(modelViewMatrix).xyz);
    return p;
  })();

  m.fragmentNode = Fn(() => {
    const dal = max(0.001, length(vOko)).toVar(), kier = vOko.div(dal).negate().toVar();
    const oko = vPunkt.add(vOko).toVar();                                  // względem środka kadłuba
    const a = u.zasieg, r = naOsie(oko).toVar(), b0 = naOsie(kier).toVar();
    const b = b0.add(vec3(b0.x.greaterThanEqual(0).select(1e-6, -1e-6), b0.y.greaterThanEqual(0).select(1e-6, -1e-6), b0.z.greaterThanEqual(0).select(1e-6, -1e-6))).toVar();
    const lo = vec3(a.x.negate(), a.y.mul(-BOK), a.z.mul(-BOK)).sub(r).div(b).toVar();
    const hi = vec3(a.x.add(u.ogon.x), a.y.mul(BOK), a.z.mul(BOK)).sub(r).div(b).toVar();
    const t0v = min(lo, hi), blisko = dal.mul(cameraNear.div(positionView.z.negate()));
    const t0 = max(max(t0v.x, max(t0v.y, t0v.z)), blisko).toVar(), t1 = dal;
    // Test głębi na wejściu w gaz: tylna ściana pudła leży za okrętem.
    depth.assign(viewZToPerspectiveDepth(positionView.z.mul(t0.div(dal)).min(cameraNear.negate()), cameraNear, cameraFar).saturate()).toStack();
    const ziarno = fract(textureLoad(ziarnoTex, ivec2(fract(screenCoordinate.xy.div(BOK_SZUMU)).mul(BOK_SZUMU))).r.add(u.fazy.w)).toVar();

    const krokB = float(4).toVar();                                           // ćwierć ostatniego kroku [m wzorca]
    const suma = vec3(0).toVar(), przejscie = float(1).toVar(), waga = float(0).toVar(), droga = float(0).toVar();
    const t = t0.add(ziarno.mul(16).mul(f)).toVar();
    Loop(KROKI, ({ i }) => {
      If(t.greaterThan(t1).or(przejscie.lessThan(0.03)), () => { Break(); });
      const w = r.add(b0.mul(t)).toVar();                                  // położenie w osiach strumienia
      const s = odleglosci(u.srodek.add(oko).add(kier.mul(t))).x.toVar();
      If(s.lessThan(-3.5), () => { Break(); });                            // kadłub
      const zaRufa = w.x.sub(a.x).div(f).toVar(), og = max(0, w.x.sub(a.x)).div(u.ogon.x).toVar();
      const jest = float(0).toVar(), gestosc = float(0).toVar(), barwa = vec3(0).toVar();
      const wz = w.div(f).toVar();
      // Porywy: szerokie języki i przerwy między nimi. Za rufą rozrzucają włókna coraz mocniej.
      const M = texture3D(szum, vec3(wz.x.div(1150).sub(u.fazy.x), wz.yz.div(610))).level(0).toVar();
      const poryw = M.a, roz = gladko(0, 0.7, og).mul(230).add(16).mul(1.6);
      const v = wz.yz.add(vec2(M.g.sub(0.5), M.r.sub(0.5)).mul(roz)).toVar();
      const rozwarcie = og.mul(0.50).add(1).sub(gladko(0, 0.15, og).mul(og.oneMinus()).mul(0.20));
      const F = texture3D(pole, vec3(min(w.x, a.x).div(a.x), v.mul(f).div(rozwarcie).div(a.yz)).mul(0.5).add(0.5)).level(0).toVar();
      const H = F.x.mul(exp(og.negate())).mul(mix(1, gladko(0.30, 0.62, poryw).mul(1.15).add(0.12), gladko(6, 46, s))).toVar(), cien = F.y.mul(exp(og.mul(-3))).toVar(), G = F.z.toVar();
      // Stożek pary sięga dalej niż gaz niesiony przy kadłubie, więc też wymaga krótkiego kroku.
      const przyStozku = clamp(u.moc.z, 0, 1).mul(spada(200, 300, s)).mul(gladko(-120, -60, wz.x.sub(u.ogon.y).sub(s.mul(0.62)))).mul(spada(300, 420, wz.x.sub(u.ogon.y).sub(s.mul(0.62))));
      jest.assign(max(max(H, F.w), przyStozku));
      If(jest.greaterThan(0.015).or(G.greaterThan(0.1)).and(og.lessThan(1)), () => {
        const odKadluba = max(s, 0).toVar(), szer = gladko(45, 240, odKadluba).toVar();
        const rz = og.mul(1.3).add(1).add(szer.mul(0.8).mul(spada(0, 0.1, og))).toVar();
        const n1 = texture3D(szum, vec3(wz.x.div(760).sub(u.fazy.y).add(0.37), v.div(rz.mul(150)))).level(0).a.toVar();
        const drobne = q => texture3D(szum, vec3(wz.x.add(q.x).div(330).sub(u.fazy.z).add(0.11), v.add(q.yz).div(rz.mul(64)).add(vec2(0.3, 0.7)))).level(0).a;
        const grzbiet = n2 => abs(n1.mul(0.54).add(n2.mul(0.46)).mul(2).sub(1)).oneMinus();
        const cwierc = b0.mul(krokB).toVar(), wlokno = grzbiet(drobne(cwierc)).add(grzbiet(drobne(cwierc.negate()))).mul(0.5).toVar();
        const ogien = u.moc.x.mul(u.plomien).toVar();
        // Fala przed kadłubem: najjaśniejsza przy poszyciu, na zewnątrz cienki front uderzeniowy.
        // Czubek pióra albo lufy: w bok od niego kadłuba już nie ma. Pełna fala robiła na każdym jasny koralik.
        const P = u.srodek.add(oko).add(kier.mul(t)), wBok = u.e2.mul(f.mul(30));
        // 1 = punkt (odległość w bok rośnie jak od czubka), 0 = szeroka ściana
        const punkt = odKadluba.mul(odKadluba).add(900).sqrt().sub(odKadluba);
        const smukly = gladko(0.28, 0.55, odleglosci(P.add(wBok)).y.add(odleglosci(P.sub(wBok)).y).mul(0.5).sub(s).div(punkt)).toVar();
        const fr = gladko(0.18, 0.70, G).mul(smukly.mul(-0.88).add(1)).toVar(), pasma = wlokno.mul(1.5).add(n1.mul(0.9)).sub(0.55).max(0.12).toVar();
        const kFrontu = exp(odKadluba.div(-30)).mul(gladko(8, 26, odKadluba)).mul(spada(40, 66, odKadluba)).mul(0.0024).mul(fr).mul(pasma).mul(ogien).toVar();
        const odDziobu = wz.x.add(a.x.div(f)).max(0).toVar(), dziob = exp(odDziobu.div(-300)).toVar();      // przed dziobem gaz jest najbardziej ściśnięty
        const luk = odKadluba.sub(dziob.mul(10).add(20)).div(dziob.mul(5).add(6)).toVar();
        const kLuku = exp(luk.mul(luk).negate()).mul(0.030).mul(fr).mul(dziob.mul(1.15).add(0.10)).mul(n1.mul(1.5).add(wlokno.mul(0.5)).sub(0.05).max(0.15)).mul(ogien).toVar();
        const kFali = exp(odKadluba.div(poryw.mul(16).add(7).add(dziob.mul(8))).negate()).mul(spada(34, 58, odKadluba)).mul(dziob.mul(0.008).add(0.026)).mul(fr).mul(pasma).mul(ogien).toVar();
        // Płomienie: włókna z grzbietów szumu, rzadsze i cieńsze, im dalej od źródła ciepła. Tuż przy blasze gaz jest
        // przezroczysty, żeby pokład został czytelny.
        const przy = gladko(2, 20, odKadluba).toVar();
        const hh = H.mul(cien.mul(-0.85).add(1)).mul(gladko(0.28, 0.56, poryw.add(H.mul(0.12)))).mul(gladko(0, 0.3, og).mul(0.85).add(1)).min(1)
          .max(F.w.mul(exp(og.mul(-2))).mul(gladko(0.30, 0.66, poryw)).mul(0.46)).toVar();   // smuga ognia za podniesioną klapą
        const prog = hh.mul(-0.37).add(0.95).toVar();
        const plomien = gladko(prog.sub(szer.mul(0.05)), prog.add(0.18).add(max(szer, og).mul(0.14)), wlokno).mul(gladko(0.02, 0.22, hh)).mul(spada(0.36, 0.90, og)).toVar();
        const kOgnia = plomien.mul(przy.mul(0.9).add(0.1)).mul(0.032).mul(ogien).toVar();
        // Rozgrzany gaz między włóknami i dym, który z niego zostaje.
        const kGazu = gladko(0.05, 0.6, hh).mul(gladko(0.25, 0.75, n1)).mul(przy).mul(spada(0.22, 0.75, og)).mul(0.0040).mul(ogien).toVar();
        const kDymu = gladko(0.05, 0.35, H.add(cien.mul(0.35))).mul(gladko(0.04, 0.42, og)).mul(spada(0.80, 1, og))
          .mul(gladko(0.38, 0.62, n1.mul(0.62).add(poryw.mul(0.38)))).mul(0.055).mul(ogien).toVar();
        // Para: smugi za klapami, mgła w rozprężeniu i cienki stożek przy prędkości dźwięku.
        const kPary = float(0).toVar();
        If(u.moc.y.add(u.moc.z).greaterThan(0.002), () => {
          const st = wz.x.sub(u.ogon.y).sub(odKadluba.mul(0.62)).toVar();
          const stozek = u.moc.z.mul(gladko(-20, 22, st)).mul(exp(max(0, st).div(-75))).mul(gladko(8, 46, odKadluba)).mul(spada(110, 300, odKadluba));
          const smugi = F.w.mul(exp(og.mul(-3))).mul(gladko(0.55, 0.92, wlokno)).mul(poryw.mul(1.4).add(0.3)).mul(przy).mul(0.0075);
          kPary.assign(u.moc.y.mul(smugi.add(gladko(0.05, 0.5, hh).mul(plomien).mul(0.0030)))
            .add(stozek.mul(gladko(0.35, 0.7, n1).mul(1.6).add(0.15)).mul(0.0048)));
        });
        gestosc.assign(kFrontu.add(kLuku).add(kFali).add(kOgnia).add(kGazu).add(kDymu).add(kPary));
        const zar = barwaZaru(hh.mul(0.24).add(0.24).add(wlokno.sub(prog).mul(0.85)).add(exp(odDziobu.div(-520)).mul(0.24)).sub(og.mul(0.30)));
        const fala = barwaZaru(fr.mul(spada(0, 40, odKadluba)).mul(0.42).add(0.36).add(n1.sub(0.5).mul(0.35)).add(dziob.mul(0.26)));
        const zewn = mix(vec3(1.7, 0.33, 0.04), vec3(1.5, 0.36, 0.42), u.ogon.w);
        barwa.assign(zar.mul(kOgnia).add(fala.mul(kFali)).add(zewn.mul(kFrontu)).add(barwaZaru(n1.mul(0.16).add(0.68).add(dziob.mul(0.14))).mul(kLuku))
          .add(vec3(1.6, 0.36, 0.045).mul(og.mul(-0.6).add(1)).mul(kGazu))
          .add(mix(vec3(0.045, 0.036, 0.032), vec3(0.17, 0.135, 0.112), u.ogon.z).mul(n1.mul(-0.9).add(1.3)).mul(kDymu))
          .add(vec3(0.60, 0.68, 0.76).mul(u.ogon.z).mul(kPary)));
      });
      // Krok z odległości od kadłuba: w pustym powietrzu długi, w gazie krótki, za rufą stały.
      const wGazie = mix(clamp(max(s.mul(0.26), s.sub(70)), 6, jest.greaterThan(0.015).select(17, 220)),
        clamp(zaRufa.mul(0.016).add(13), 13, 56), gladko(-90, 40, zaRufa));
      const dt = wGazie.mul(fract(ziarno.add(float(i).mul(0.61803))).mul(0.4).add(0.8)).toVar();
      krokB.assign(dt.mul(0.25));
      If(gestosc.greaterThan(1e-6), () => {
        const krycie = exp(gestosc.mul(min(dt, t1.sub(t).div(f))).negate()).oneMinus().toVar();
        const wk = przejscie.mul(krycie).toVar();
        suma.addAssign(barwa.div(gestosc).mul(wk));
        droga.addAssign(t.mul(wk)); waga.addAssign(wk);
        przejscie.mulAssign(krycie.oneMinus());
      });
      t.addAssign(dt.mul(f));
    });
    const alfa = przejscie.oneMinus().toVar();
    pozycja.assign(positionView.mul(waga.greaterThan(1e-4).select(droga.div(max(waga, 1e-4)), t0).div(dal)));
    return vec4(suma.max(vec3(0)), alfa);
  })();
  widokWAtmosferze(m, true, pozycja);

  const siatka = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), m);
  siatka.name = m.name;
  siatka.frustumCulled = false;
  siatka.visible = false;
  return { u, kernel, siatka, bryla, pole, ziarnoTex, szum, odleglosci, S };
}

/** Wynik workera do tekstur: `p.dane` — pole odległości po `polowki`, `p.ziarno` — szum niebieski. */
export function wgrajPole(gaz, p) {
  gaz.bryla.image.data.set(p.dane); gaz.bryla.needsUpdate = true;
  gaz.ziarnoTex.image.data.set(p.ziarno); gaz.ziarnoTex.needsUpdate = true;
}
