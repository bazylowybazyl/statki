// OGIEŃ SPADAJĄCYCH CZĘŚCI OKRĘTU — obraz (TSL). Jeden rysunek na wszystkie części wszystkich wraków i drugi na iskry.
//
// Część wraku to pudło ustawione z wiatrem, a w pikselu marsz przez gaz. Kształt bryły daje kafel z `ksztaltCzesci.js`: gdzie nitka
// powietrza wpada na część i gdzie z niej schodzi. Dzięki temu ogień wychodzi z prawdziwej kratownicy i idzie za jej rozpadem.
// Barwy wybrał użytkownik (25.12, „Jak wybuch rakiet”): paleta gazu gry `blackbody`, kremowe jądro, bursztyn, ciemna czerwień, brązowa sadza.
//
// Dwie warstwy na część: gaz za środkiem części i gaz przed nim. Każda pisze głębię w miejscu, w którym naprawdę świeci, więc belki
// wraku zasłaniają ogień za sobą, a płomień z przodu zasłania belki. Celu MSAA nie da się czytać, dlatego nie ma tu bufora głębi.
//
// METR WZORCA: długości w grafie są w skali części o długości 1704, `D0.w` przelicza je na metry.
import * as THREE from 'three/webgpu';
import {
  Break, Discard, Fn, If, Loop, abs, cameraFar, cameraNear, cameraProjectionMatrix, clamp, cross, depth, dot, exp, float, floor, fract, hash, instanceIndex,
  int, ivec2, length, max, min, mix, modelViewMatrix, normalize, positionGeometry, positionView, property, screenCoordinate, screenSize, sin,
  smoothstep, step, storage, texture, texture3D, textureLoad, uniform, varyingProperty, vec2, vec3, vec4, viewZToPerspectiveDepth
} from 'three/tsl';
import { GAS_FIRE_STOPS, gasFirePalette } from '../../gas/gasCommon.js';
import { cloudNoiseTexture } from '../../planetGen/planetGenNoise3D.js';
import { blendAddytywnePremul } from '../../tsl/mieszanie.js';
import { geometriaObloczkow } from '../../tsl/obloczki.js';
import { widokWAtmosferze } from '../atmosfera.js';
import { KAFEL } from './ksztaltCzesci.js';
import { BOK_SZUMU } from './szumNiebieski.js';

export const WZORZEC = 1704;
/** Miejsc na części w rysunku, kafli w wierszu atlasu, wektorów na część, iskier na część, najwięcej kroków marszu. */
export const MIEJSC = 24, W_WIERSZU = 5, WEKTOROW = 11, ISKIER = 44, KROKI = 60;
/**
 * Przesunięcie wzoru w poprzek na jedno powtórzenie wzdłuż [części kafla]: duży szum, n1, n2, sadza. Kafel szumu wraca co pół
 * długości części i bez tego smuga była sznurem jednakowych kłębów. Przesunięcie jedzie z gazem, więc wzór się nie ślizga.
 */
export const SKOS = Object.freeze([0.31, 0.19, -0.27, 0.41, 0.37, -0.23, 0.29, 0.43]);
/** Pudło ognia: ile przed częścią [m wzorca], pół szerokości przy czole i na końcu smugi (× pół zasięgu części). */
export const PUDLO = Object.freeze({ przed: 150, czolo: 1.18, koniec: 2.9 });
/** Przy takiej przejrzystości marsz się kończy. */
const KONIEC = 0.07;
const gladko = (a, b, x) => smoothstep(a, b, x), spada = (a, b, x) => smoothstep(a, b, x).oneMinus();
const STOPNIE = GAS_FIRE_STOPS.blackbody.map(c => vec3(...c));

/** Barwa ognia o temperaturze T (0…3,2), jak w wybuchach rakiet. */
const ogniowa = T => { const t = max(T, 0).toVar(); return gasFirePalette(t, STOPNIE).mul(t.mul(t).mul(0.24).add(t.mul(0.70)).add(0.30)); };

/**
 * Dane części (WEKTOROW × vec4, układ zapisuje `odpadki.js`):
 *  0: środek względem początku siatki [m], metr wzorca | 1: e1 z wiatrem, długość smugi | 2: e2, siła 0…1 (narastanie i gaśnięcie)
 *  3: x0, x1 bryły wzdłuż wiatru, pół y, pół z | 4: środek y, z, żar, pożar | 5: trzy fazy szumu, ziarno części
 *  6: kierunek do Słońca w osiach wiatru, jasność dnia | 7: numer kafla, kroki marszu, moc iskier, faza sadzy
 *  8: pęd 0…1 (szybki lot: ogień węższy, dłuższy i jaśniejszy, iskry w długich smugach), zapas | 9, 10: fazy przesunięć w poprzek (duży, n1 | n2, sadza)
 * Długości od wiersza 1 w dół są w metrach wzorca.
 */
/** Promień kuli, w której dwie warstwy mają sens [m wzorca]. */
const promienBryly = d3 => max(d3.y.sub(d3.x).mul(0.5), max(d3.z, d3.w)).mul(1.15);

export function ogienOdpadkow(ziarno) {
  const dane = new THREE.StorageBufferAttribute(new Float32Array(MIEJSC * WEKTOROW * 4), 4), D = storage(dane, 'vec4', MIEJSC * WEKTOROW).toReadOnly().setName('ogienOdpadkow');
  const W = W_WIERSZU * KAFEL, atlas = new THREE.DataTexture(new Uint8Array(W * W * 4), W, W, THREE.RGBAFormat, THREE.UnsignedByteType);
  atlas.name = 'odpadki — kształt części'; atlas.minFilter = atlas.magFilter = THREE.LinearFilter; atlas.generateMipmaps = false; atlas.needsUpdate = true;
  const szum = cloudNoiseTexture(), ziarnoTex = new THREE.DataTexture(ziarno, BOK_SZUMU, BOK_SZUMU, THREE.RedFormat, THREE.UnsignedByteType);
  ziarnoTex.name = 'odpadki — ziarno marszu'; ziarnoTex.minFilter = ziarnoTex.magFilter = THREE.NearestFilter;
  ziarnoTex.generateMipmaps = false; ziarnoTex.unpackAlignment = 1; ziarnoTex.needsUpdate = true;
  const u = { klatka: uniform(0), czas: uniform(0) };

  const vPunkt = varyingProperty('vec3', 'vOdpPunkt'), vOko = varyingProperty('vec3', 'vOdpOko'), vNr = varyingProperty('float', 'vOdpNr'), pozycja = property('vec3', 'odpadkiPozycja');
  const m = new THREE.NodeMaterial();
  m.name = 'odpadki — ogień i sadza'; m.side = THREE.BackSide; m.transparent = true; m.depthWrite = false; m.fog = false; m.lights = false; m.toneMapped = false;
  m.blending = THREE.CustomBlending; m.blendEquation = THREE.AddEquation; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor; m.premultipliedAlpha = false;
  m.positionNode = Fn(() => {
    const nr = int(instanceIndex).div(2).mul(WEKTOROW).toVar(), d0 = D.element(nr).toVar(), d1 = D.element(nr.add(1)).toVar(), d2 = D.element(nr.add(2)).toVar(), d3 = D.element(nr.add(3)).toVar(), d4 = D.element(nr.add(4)).toVar();
    const q = positionGeometry, wzdluz = q.x.mul(0.5).add(0.5), szer = mix(PUDLO.czolo, PUDLO.koniec, wzdluz);
    // Tylna warstwa liczy się tylko przy samej bryle, więc dostaje małe pudło dookoła niej; wyjście promienia i tak liczy piksel.
    const przod = float(int(instanceIndex).sub(int(instanceIndex).div(2).mul(2))), kula = promienBryly(d3), srX = d3.x.add(d3.y).mul(0.5);
    const lx = mix(srX.add(q.x.mul(kula)), mix(d3.x.sub(PUDLO.przed), d3.y.add(d1.w), wzdluz), przod), ly = mix(kula, d3.z.mul(szer), przod), lz = mix(kula, d3.w.mul(szer), przod);
    const lok = d1.xyz.mul(lx).add(d2.xyz.mul(q.y.mul(ly).add(d4.x))).add(cross(d1.xyz, d2.xyz).mul(q.z.mul(lz).add(d4.y))).mul(d0.w).toVar();
    const p = d0.xyz.add(lok).toVar();
    vPunkt.assign(lok); vNr.assign(float(instanceIndex));
    vOko.assign(vec4(modelViewMatrix.mul(vec4(p, 1)).xyz.negate(), 0).mul(modelViewMatrix).xyz);
    return p;
  })();

  m.fragmentNode = Fn(() => {
    const inst = int(vNr.add(0.5)).toVar(), nr = inst.div(2).mul(WEKTOROW).toVar(), przod = float(inst.sub(inst.div(2).mul(2))).toVar();
    const d0 = D.element(nr).toVar(), d1 = D.element(nr.add(1)).toVar(), d2 = D.element(nr.add(2)).toVar(), d3 = D.element(nr.add(3)).toVar();
    const d4 = D.element(nr.add(4)).toVar(), d5 = D.element(nr.add(5)).toVar(), d6 = D.element(nr.add(6)).toVar(), d7 = D.element(nr.add(7)).toVar(), ped = D.element(nr.add(8)).x.toVar(), d9 = D.element(nr.add(9)).toVar(), d10 = D.element(nr.add(10)).toVar();
    const f = d0.w, e3 = cross(d1.xyz, d2.xyz).toVar(), naOsie = v => vec3(dot(v, d1.xyz), dot(v, d2.xyz), dot(v, e3));
    const dal = max(0.001, length(vOko)).toVar(), kier = vOko.div(dal).negate().toVar(), oko = vPunkt.add(vOko).toVar();
    const r = naOsie(oko.div(f)).toVar(), b = naOsie(kier).toVar(), tGeo = dal.div(f).toVar();
    // wejście promienia w pudło rozszerzające się z wiatrem
    const x0p = d3.x.sub(PUDLO.przed).toVar(), dlP = d3.y.add(d1.w).sub(x0p).toVar(), A = d3.zw.mul(PUDLO.czolo).toVar(), K = d3.zw.mul(PUDLO.koniec - PUDLO.czolo).div(dlP).toVar(), rx = r.x.sub(x0p).toVar();
    const bx = b.x.add(b.x.greaterThanEqual(0).select(1e-6, -1e-6)).toVar(), t0 = max(min(rx.negate().div(bx), dlP.sub(rx).div(bx)), tGeo.mul(cameraNear.div(positionView.z.negate()))).toVar(), t1 = max(rx.negate().div(bx), dlP.sub(rx).div(bx)).toVar();
    // ściana boczna: wejście (bieg do środka) podnosi t0, wyjście obniża t1
    const ry = r.y.sub(d4.x).toVar(), rz0 = r.z.sub(d4.y).toVar();
    for (const [gdzie, bieg, a, k] of [[ry, b.y, A.x, K.x], [ry.negate(), b.y.negate(), A.x, K.x], [rz0, b.z, A.y, K.y], [rz0.negate(), b.z.negate(), A.y, K.y]]) {
      const mian = bieg.sub(k.mul(b.x)).toVar(), ts = a.add(k.mul(rx)).sub(gdzie).div(abs(mian).greaterThan(1e-6).select(mian, 1e-6)).toVar();
      t0.assign(mian.lessThan(0).select(max(t0, ts), t0)); t1.assign(mian.lessThan(0).select(t1, min(t1, ts)));
    }
    const krok0 = clamp(t1.sub(t0).div(d7.y).mul(1.5), 12, 600).toVar(), drobny = min(krok0, float(1250).div(d7.y)).toVar(), doSrodka = r.sub(vec3(d3.x.add(d3.y).mul(0.5), d4.x, d4.y)).toVar(), srodek = dot(doSrodka, b).negate().toVar();
    // Dwie warstwy tylko tam, gdzie promień przechodzi przy bryle. W smudze nie ma czego zasłaniać, więc całość liczy przednia.
    srodek.assign(length(doSrodka.add(b.mul(srodek))).lessThan(promienBryly(d3)).select(srodek, 1e9));
    const od = mix(max(t0, srodek), t0, przod).toVar(), doK = mix(t1, min(t1, srodek), przod).toVar();
    const ziarnoP = fract(textureLoad(ziarnoTex, ivec2(fract(screenCoordinate.xy.div(BOK_SZUMU)).mul(BOK_SZUMU))).r.add(u.klatka).add(przod.mul(0.37))).toVar();

    const zar = d4.z.toVar(), pozar = d4.w.toVar(), ogien = max(zar.mul(0.80), pozar).toVar(), sila = d2.w;
    const kafel = vec2(d7.x.sub(floor(d7.x.div(W_WIERSZU)).mul(W_WIERSZU)), floor(d7.x.div(W_WIERSZU))).toVar(), swoj = vec3(d5.w.mul(0.731), d5.w.mul(0.377), d5.w.mul(0.913)).toVar();
    const suma = vec3(0).toVar(), przejscie = float(1).toVar(), waga = float(0).toVar(), droga = float(0).toVar(), t = od.add(ziarnoP.mul(krok0.min(90))).toVar();
    const bw = d3.y.sub(d3.x).toVar();
    Loop(KROKI, ({ i }) => {
      If(t.greaterThan(doK).or(przejscie.lessThan(KONIEC)), () => { Break(); });
      const w = r.add(b.mul(t)).toVar(), xp = max(0, w.x.sub(d3.y)).div(WZORZEC).toVar(), dt = krok0.min(150).toVar();
      // tuż za bryłą gaz się zwęża, dalej smuga się rozchodzi
      const rozwarcie = xp.mul(0.20).add(1).min(2.5).sub(gladko(0, 0.6, xp).mul(exp(xp.mul(-1.1))).mul(ped.mul(0.16).add(0.36))).toVar(), faluje = gladko(0, 1.7, xp).mul(740).add(170).toVar();
      const kw0 = abs(w.yz.sub(d4.xy)).sub(faluje.mul(0.36)).div(rozwarcie).div(d3.zw);
      If(max(kw0.x, kw0.y).lessThan(1.02), () => {
      const cM = w.x.div(1500), M = texture3D(szum, vec3(cM.sub(d5.x), w.yz.div(820).add(cM.mul(vec2(SKOS[0], SKOS[1]))).sub(d9.xy)).add(swoj)).level(0).toVar();
      const v = w.yz.sub(d4.xy).add(vec2(M.g.sub(0.5), M.r.sub(0.5)).mul(faluje)).toVar();
      const kw = v.div(rozwarcie).div(d3.zw).toVar(), T = texture(atlas, clamp(kw.mul(0.5).add(0.5), 0.5 / KAFEL, 1 - 0.5 / KAFEL).add(kafel).div(W_WIERSZU)).level(0).toVar();
      // brzeg słupa ognia poszarpany szumem, nie równy jak kafel
      const wKaflu = spada(0.86, 1.02, max(abs(kw.x), abs(kw.y))), daleko = gladko(0.5, 2.6, xp).toVar();
      // dalej smuga zapomina kształt części: słup o miękkim, strzępiącym się brzegu
      const slup = exp(dot(kw, kw).mul(-1.7)).toVar(), krycie = mix(gladko(M.b.mul(0.55), M.b.mul(0.55).add(0.62), T.z), slup, daleko).mul(wKaflu).toVar();
      If(krycie.greaterThan(0.012), () => {
        // w gazie krok drobny przy części, dłuższy w smudze
        dt.assign(min(krok0, drobny.mul(xp.mul(1.1).add(1))));
        const xf = d3.x.add(bw.mul(T.x)).toVar(), xb = d3.x.add(bw.mul(T.y)).toVar(), za = max(w.x.sub(xb), 0).div(WZORZEC).toVar(), wGlab = w.x.sub(xf).toVar();
        // gaz niesie ogień dopiero od miejsca, w którym zetknął się z częścią; paliwo zależy od miejsca na bryle
        const paliwo = gladko(0.16, 0.62, T.w).mul(1.25).add(0.14).toVar(), H = krycie.mul(gladko(-30, 90, wGlab)).mul(exp(za.mul(-0.30))).toVar(), rz = za.mul(0.55).add(1).toVar();
        // drobne szumy tylko tam, gdzie jest jeszcze ogień; daleka sadza bierze sam duży kłąb
        const n1 = float(0.5).toVar(), n2 = float(0.5).toVar(), wOgniu = za.lessThan(3.6);
        If(wOgniu, () => {
          const c1 = w.x.div(ped.mul(520).add(720)).toVar(), c2 = w.x.div(ped.mul(300).add(330)).toVar();
          // drobny szum bierze współrzędne wygięte dużym: języki falują i rwą się w poprzek, zamiast iść równoległymi pasmami
          const wir = vec2(M.b.sub(0.5), M.a.sub(0.5)).mul(gladko(0, 0.8, za).mul(150).add(50)).toVar();
          n1.assign(texture3D(szum, vec3(c1.sub(d5.y).add(0.37), v.add(wir).div(rz.mul(190)).add(c1.mul(vec2(SKOS[2], SKOS[3]))).sub(d9.zw)).add(swoj)).level(0).a);
          n2.assign(texture3D(szum, vec3(c2.sub(d5.z).add(0.11), v.add(wir.mul(1.6)).div(rz.mul(92)).add(vec2(0.3, 0.7)).add(c2.mul(vec2(SKOS[4], SKOS[5]))).sub(d10.xy)).add(swoj)).level(0).a);
        });
        const wlokno = abs(n1.mul(0.56).add(n2.mul(0.44)).mul(2).sub(1)).oneMinus().toVar(), konc = spada(0.62, 1, w.x.sub(d3.y).div(d1.w)).toVar();
        // GŁOWA: cienka, jasna warstwa sprężonego gazu od strony naporu, tylko z żaru
        const d = max(wGlab.negate(), wGlab.mul(0.55)).toVar(), wGlowie = exp(d.div(M.a.mul(26).add(16)).negate()).mul(gladko(0.12, 0.65, krycie)).toVar();
        const kGlowy = wGlowie.mul(n1.mul(0.9).add(wlokno.mul(0.7)).add(0.1)).mul(0.0052).mul(zar).toVar();
        const kHalo = exp(d.div(-75)).mul(krycie).mul(0.0011).mul(zar).toVar();
        // JĘZYKI: od bryły do ok. dwóch jej długości, coraz rzadsze i chłodniejsze
        const zasieg = exp(za.mul(M.a.mul(-1.5).add(1.55)).mul(ped.mul(-0.30).add(1)).negate()).mul(spada(1.3, 3.6, za)).toVar();
        const hh = min(H.mul(gladko(0.36, 0.68, M.a.add(H.mul(0.18)))).mul(1.25).mul(paliwo), 1).mul(zasieg).toVar();
        const prog = hh.mul(-0.46).add(0.93).toVar(), naBryle = gladko(0, 0.20, za).mul(0.80).add(0.20).toVar(), jezyk = gladko(prog, prog.add(0.20), wlokno).mul(gladko(0.02, 0.2, hh)).toVar();
        const kOgnia = jezyk.mul(naBryle).mul(0.0165).mul(ogien).toVar(), kGazu = gladko(0.10, 0.65, hh).mul(gladko(0.36, 0.74, n1)).mul(naBryle).mul(0.0017).mul(ogien).toVar();
        // SADZA: ciężkie kłęby za częścią, gęstnieją tam, gdzie ogień się kończy
        const c3 = w.x.div(820), q3 = vec3(c3.sub(d7.w).add(0.61), v.div(rz.mul(470)).add(vec2(0.13, 0.41)).add(c3.mul(vec2(SKOS[6], SKOS[7]))).sub(d10.zw)).add(swoj).toVar(), n3 = float(0.45).toVar();
        If(za.greaterThan(0.12), () => { n3.assign(texture3D(szum, q3).level(0).a); });
        const ubytek = slup.oneMinus().mul(daleko).mul(0.17).toVar(), drob = daleko.mul(-0.75).add(1).toVar(), klab = gladko(0.43, 0.72, n3.mul(drob.mul(-0.34).add(1)).add(n2.mul(0.18).add(n1.mul(0.16)).mul(drob)).add(gladko(0, 1.2, za).mul(0.04)).sub(ubytek)).mul(gladko(0.25, 0.65, M.b).mul(0.75).add(0.25)).toVar();
        const kSadzy = gladko(0.04, 0.34, H).mul(gladko(0.10, 1.1, za).mul(0.93).add(0.07)).mul(klab).mul(konc).mul(exp(za.mul(-0.15))).mul(0.0165).mul(max(pozar, zar.mul(0.22))).toVar();
        const gestosc = kGlowy.add(kHalo).add(kOgnia).add(kGazu).add(kSadzy).mul(sila).toVar();
        If(gestosc.greaterThan(1e-6), () => {
          const chlod = za.mul(ped.mul(-0.28).add(0.80)), tJez = hh.mul(0.44).add(0.36).add(wlokno.sub(prog).mul(1.7)).add(M.a.sub(0.45).mul(1.2)).add(paliwo.sub(0.8).mul(0.50)).add(exp(za.mul(-2.6)).mul(gladko(0.85, 1.35, paliwo)).mul(0.65)).add(ped.mul(0.25)).sub(chlod);
          const n3s = n3.toVar();
          If(kSadzy.greaterThan(kOgnia.mul(0.25)), () => { n3s.assign(texture3D(szum, q3.add(d6.xyz.mul(vec3(0.085, 0.16, 0.16)))).level(0).a); });
          const swiatlo = clamp(n3.sub(n3s).mul(3.2).add(0.58), 0.10, 1.35).mul(d6.w);
          const zarSadzy = ogniowa(float(1.05).sub(za.mul(0.55)).add(n2.sub(0.5).mul(0.7))).mul(exp(za.mul(-0.85))).mul(0.68).mul(ogien);
          const sadza = mix(vec3(0.112, 0.080, 0.058), vec3(0.098, 0.088, 0.080), gladko(1.2, 5, za)).mul(gladko(0.4, 4.5, za).mul(0.75).add(0.65)).mul(swiatlo.mul(1.9).add(0.10));
          // Jedna barwa ognia z temperatury ważonej gęstością: osobna dla głowy, języków i gazu kosztowała trzy razy tyle.
          const kPlomienia = kGlowy.add(kHalo).add(kOgnia).add(kGazu).toVar();
          const tPlomienia = kGlowy.mul(exp(d.div(-26)).mul(0.75).add(1.0).add(n1.sub(0.5).mul(1.1))).add(kHalo.mul(1.2)).add(kOgnia.mul(max(tJez, 0))).add(kGazu.mul(max(hh.mul(0.52).add(0.38).sub(chlod.mul(0.4)), 0))).div(max(kPlomienia, 1e-7));
          const barwa = ogniowa(tPlomienia).mul(kPlomienia).add(sadza.add(zarSadzy).mul(kSadzy)).mul(sila).toVar();
          const kr = exp(gestosc.mul(min(dt, doK.sub(t))).negate()).oneMinus().toVar(), wk = przejscie.mul(kr).toVar();
          suma.addAssign(barwa.div(gestosc).mul(wk)); droga.addAssign(t.mul(wk)); waga.addAssign(wk);
          przejscie.mulAssign(kr.oneMinus());
        });
      });
      });
      t.addAssign(dt.mul(fract(ziarnoP.add(float(i).mul(0.61803))).mul(0.4).add(0.8)));
    });
    Discard(przejscie.greaterThan(0.996));                   // pusty piksel nie kosztuje mieszania w celu MSAA
    const gdzie = waga.greaterThan(1e-4).select(droga.div(max(waga, 1e-4)), max(od, t0)).toVar();
    pozycja.assign(positionView.mul(gdzie.div(tGeo)));
    // głębia tam, gdzie gaz tej warstwy naprawdę świeci
    depth.assign(viewZToPerspectiveDepth(pozycja.z.min(cameraNear.negate()), cameraNear, cameraFar).saturate()).toStack();
    // Resztę za przerwanym marszem też zasłania ogień. Bez tego prześwitywało niebo i tam, gdzie dwie warstwy przechodzą w jedną, był łuk.
    const zostalo = max(przejscie.sub(KONIEC), 0).div(1 - KONIEC).toVar(), pelne = zostalo.oneMinus().div(max(przejscie.oneMinus(), 1e-4));
    return vec4(suma.max(vec3(0)).mul(pelne), zostalo.oneMinus());
  })();
  widokWAtmosferze(m, true, pozycja);

  const pudlo = new THREE.BoxGeometry(2, 2, 2), g = new THREE.InstancedBufferGeometry();
  g.setIndex(pudlo.index); g.setAttribute('position', pudlo.getAttribute('position')); g.instanceCount = 0;
  const gaz = new THREE.Mesh(g, m);
  gaz.name = m.name; gaz.frustumCulled = false; gaz.visible = false;

  const iskry = new THREE.Mesh(geometriaObloczkow([]), iskryOdpadkow(D, u));
  iskry.name = iskry.material.name; iskry.frustumCulled = false; iskry.visible = false; iskry.geometry.instanceCount = 0;
  return { dane, atlas, ziarnoTex, szum, u, gaz, iskry };
}

// STRZĘPY I ISKRY: drobne kawałki, które ciągną się za częścią i dopalają. Bez stanu: miejsce i wiek wynikają z zegara.
function iskryOdpadkow(D, u) {
  const vBarwa = varyingProperty('vec4', 'vStrzepBarwa'), vWzdluz = varyingProperty('float', 'vStrzepWzdluz'), vPoz = varyingProperty('vec3', 'vStrzepPoz');
  const m = new THREE.NodeMaterial();
  m.name = 'odpadki — strzępy i iskry'; m.transparent = true; m.depthWrite = false; m.fog = false; m.lights = false; m.toneMapped = false; m.side = THREE.DoubleSide; m.forceSinglePass = true;
  blendAddytywnePremul(m);
  m.vertexNode = Fn(() => {
    const czesc = int(instanceIndex).div(ISKIER).toVar(), nr = czesc.mul(WEKTOROW).toVar(), d0 = D.element(nr).toVar(), d1 = D.element(nr.add(1)).toVar(), d2 = D.element(nr.add(2)).toVar();
    const d3 = D.element(nr.add(3)).toVar(), d4 = D.element(nr.add(4)).toVar(), d5 = D.element(nr.add(5)).toVar(), d7 = D.element(nr.add(7)).toVar(), ped = D.element(nr.add(8)).x, f = d0.w;
    const ktora = float(int(instanceIndex).sub(czesc.mul(ISKIER))).add(d5.w.mul(977)).toVar(), l1 = hash(ktora.add(3)).toVar(), l2 = hash(ktora.add(1711)).toVar(), l3 = hash(ktora.add(5309)).toVar();
    const zycie = l1.mul(1.5).add(0.9).toVar(), bieg = u.czas.div(zycie).add(l2.mul(19)).toVar(), wiek = fract(bieg).toVar(), los = hash(floor(bieg).mul(61).add(ktora)).toVar();
    const duza = l3.pow(4).toVar(), jest = d2.w.mul(d7.z).mul(step(los, d7.z.mul(0.75).add(0.2))).toVar();
    // kawałek odpada z części i zostaje z tyłu, tym dalej, im jest lżejszy
    const x = mix(d3.x, d3.y, l1).add(d1.w.mul(0.78).mul(wiek.pow(1.35)).mul(duza.mul(-0.45).add(1)).mul(l2.mul(0.7).add(0.45)));
    const fi = los.mul(6.2832), q = hash(floor(bieg).mul(17).add(ktora.mul(3))).sqrt().mul(wiek.mul(0.85).add(0.55));
    const p = d0.xyz.add(d1.xyz.mul(x).add(d2.xyz.mul(sin(fi).mul(q).mul(d3.z).add(d4.x))).add(cross(d1.xyz, d2.xyz).mul(sin(fi.add(1.5708)).mul(q).mul(d3.w).add(d4.y))).mul(f)).toVar();
    const c = modelViewMatrix.mul(vec4(p, 1)).xyz.toVar(), krzywo = vec3(sin(los.mul(311)), sin(los.mul(173).add(1)), sin(los.mul(97).add(2))).mul(0.12);
    const kier = normalize(modelViewMatrix.mul(vec4(d1.xyz.add(krzywo), 0)).xyz).toVar(), poprzek = normalize(cross(kier, c)).toVar();
    const px = c.z.negate().mul(2).div(cameraProjectionMatrix.element(1).y.mul(screenSize.y)).toVar(), gr = f.mul(mix(2.2, 15, duza)).toVar(), szer = max(gr, px.mul(0.8)).toVar();
    const zywy = step(0.004, jest), dl = f.mul(mix(26, 190, duza.mul(0.7).add(los.mul(0.3)))).mul(wiek.oneMinus().mul(0.6).add(0.4)).mul(ped.mul(2.4).add(1)).mul(zywy).toVar();
    c.addAssign(kier.mul(positionGeometry.y.mul(dl)).add(poprzek.mul(positionGeometry.x.mul(szer).mul(zywy))));
    vPoz.assign(c); vWzdluz.assign(positionGeometry.y);
    const gasnie = smoothstep(0, 0.05, wiek).mul(smoothstep(0.55, 1, wiek).oneMinus());
    vBarwa.assign(vec4(ogniowa(float(2.1).sub(wiek.mul(1.35)).add(los.sub(0.5).mul(0.5))).mul(gasnie).mul(jest).mul(gr.div(szer)).mul(0.8), positionGeometry.x));
    return cameraProjectionMatrix.mul(vec4(c, 1));
  })();
  m.fragmentNode = Fn(() => {
    // jasne czoło od strony wiatru, ogon gaśnie
    const rgb = vBarwa.xyz.mul(exp(vBarwa.w.mul(vBarwa.w).mul(-2.4))).mul(smoothstep(-0.95, 1, vWzdluz).oneMinus()).toVar();
    return vec4(rgb, max(rgb.x, max(rgb.y, rgb.z)).min(1));
  })();
  return widokWAtmosferze(m, true, vPoz);
}
