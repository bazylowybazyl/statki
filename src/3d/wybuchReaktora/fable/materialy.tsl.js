// WYBUCH REAKTORA (Fable) — MATERIAŁY (TSL). Jeden graf na rodzaj, wszystkie czytają jeden bufor wierszy wybuchów
// (`profil.js`, `wierszeWybuchu`); instancja = (miejsce wybuchu, numer w jego wzorze), a wzór (kierunki, prędkości, rozmiary)
// liczy wierzchołek z haszu numeru i ziarna — bez atrybutów instancji i bez pracy CPU na cząstkę.
//
//  - ŚWIATŁO: kwad twarzą do kadru w środku wybuchu (zalanie, jądro z promieniami, pierścień). Część światła idzie w dwóch
//    warstwach PRZED wybuchem (zasłona na bliskich okrętach); każda warstwa ma głębię rozsianą na piksel, więc kadłub, który
//    przez nią przechodzi, wchodzi w światło stopniowo, a nie po linii cięcia.
//  - CHMURA: bryła liczona marszem w kuli — kula z guzami (Worley w dwóch skalach), twardy brzeg, barwa z rampy stygnięcia,
//    plamy sadzy, potem rozpad w strzępy. Głębia fragmentu między środkiem a trafioną powierzchnią — wrak i płyty przed nią
//    są ciemnymi sylwetkami, a przecięcie idzie po guzach.
//  - DYSK fali: błona w losowej płaszczyźnie i krawędź jako wstęga nie cieńsza niż ~1,6 px (z boku dalej cienka linia);
//    osobna siatka na warstwie DIST załamuje obraz na krawędzi. KULA plazmy w dwóch warstwach: tył za okrętem (prawdziwe
//    płyty są na nim sylwetkami), przód — sam brzeg i włókna.
//  - SMUGI: wstęgi ciemnego dymu (krycie) za płonącymi kawałkami, osobno te za chmurą i przed nią.
//  - ODŁAMKI: małe nieprzezroczyste bryły (sylwetki), ISKRY: płomyki na czele smug i drobne iskry, SMUGA OBIEKTYWU.
// Mieszanie wszędzie (One, 1 − α): α 0 dokłada światło i nie rusza znacznika pustki w alfie sceny, α > 0 zasłania.
import * as THREE from 'three/webgpu';
import {
  Break, Fn, If, Loop, abs, cameraProjectionMatrix, clamp, cos, cross, depth, dot, exp, float, floor, fract, hash, instanceIndex, int,
  inverseSqrt, length, max, min, mix, modelViewMatrix, normalize, positionGeometry, positionView, pow, screenCoordinate, sin, smoothstep, sqrt,
  step, storage, texture, texture3D, uint, uniform, varying, varyingProperty, vec2, vec3, vec4
} from 'three/tsl';
import { mieszaniePremul } from '../../bomby/efektyBomb3D.js';
import { FX_DISTORT_LAYER } from '../../fx/fxFrame.js';
import { STROJENIE, WIERSZY } from './profil.js';

const TAU = Math.PI * 2;
const POZA = vec4(2, 2, 2, 1);
/** Zmienna o stałym typie przypisana w miejscu (pułapki 29, 40 reguły `webgpu-tsl`). */
const zm = (typ, wyr) => { const v = (typ === 'float' ? float(0) : typ === 'vec2' ? vec2(0) : typ === 'vec3' ? vec3(0) : vec4(0)).toVar(); v.assign(wyr); return v; };
/** 1 poniżej `od`, 0 powyżej `do` (smoothstep z odwróconymi stałymi progami to błąd WGSL — pułapka 6). */
const malej = (od, ido, x) => float(1).sub(smoothstep(od, ido, x));
/** Szum piksela (IGN) 0…1 — rozsiew głębi warstw światła; `faza` przesuwa wzór co klatkę (stojąca kratka rzuca się w oczy). */
const ign = (faza = null) => fract((faza ? faza : float(0)).add(fract(screenCoordinate.x.mul(0.06711056).add(screenCoordinate.y.mul(0.00583715))).mul(52.9829189)));

/** Wspólne zasoby materiałów: bufor wierszy, szum 3D, rampa, uniformy klatki. */
export function utworzZasoby(daneWierszy, szum, rampa) {
  const atr = new THREE.StorageBufferAttribute(daneWierszy, 4);
  const wezel = storage(atr, 'vec4', daneWierszy.length / 4).toReadOnly().setName('wybuchReaktoraWiersze');
  return {
    atr, szum, rampa,
    uGrunt: uniform(new THREE.Vector4(0, 0, 0, 0)).setName('uWrGrunt'),   // pod wybuchem planeta: pion w widoku i (ujemna) odległość oka od gruntu wzdłuż niego; zera — brak
    // + 0,5: numer przychodzi jako liczba zmiennoprzecinkowa, a `int` ucina (0,9999999 → 0 — wiersze cudzego wybuchu)
    wiersz: (slot, k) => wezel.element(int(float(slot).add(0.5)).mul(WIERSZY).add(k)),
    uOko: uniform(new THREE.Vector3()).setName('uWrOko'),          // oko względem początku klatki
    uPrawo: uniform(new THREE.Vector3(1, 0, 0)).setName('uWrPrawo'),
    uGora: uniform(new THREE.Vector3(0, 1, 0)).setName('uWrGora'),
    uPrzod: uniform(new THREE.Vector3(0, 0, -1)).setName('uWrPrzod'),
    uGlebia: uniform(0.45).setName('uWrGlebia'),                   // chmura: 0 — głębia środka, 1 — trafionej powierzchni
    uFaza: uniform(0).setName('uWrFaza'),                          // przesunięcie wzoru rozsiewu (z czasu obrazu)
    uDzien: uniform(0).setName('uWrDzien'),                        // 1 — jasny dzień przy planecie: blask dokłada się do tła, zamiast je gasić
    uRefr: uniform(0).setName('uWrRefr'),                          // refrakcja: skala px bufora (wysokość / 1440)
    uPx: uniform(0.001).setName('uWrPx')                           // rozmiar piksela na jednostkę głębi
  };
}

const bazowy = (nazwa) => { const m = new THREE.NodeMaterial(); m.name = `Wybuch reaktora — ${nazwa}`; mieszaniePremul(m); return m; };
/**
 * Głębokość gruntu na promieniu przez punkt widoku `pv`; bez planety daleko. Warstwa światła tnie grunt po linii prostej,
 * więc przy planecie staje tuż przed nim, a wrak i płyty dalej ją zasłaniają.
 */
const gruntZa = (Z, pv) => { const q = zm('float', dot(pv, Z.uGrunt.xyz)); return q.lessThan(-1e-3).select(Z.uGrunt.w.div(min(q, -1e-3)).mul(pv.z.negate()), 1e9); };
/** Głębia płaszczyzny znacznika promieni: przy planecie staje przed gruntem, bo cięła go po linii prostej (dół jasny, góra w cieniu). */
export const glebiaZnacznika = (Z) => Fn(() => { const p = zm('vec3', positionView); return clamp(glebiaOkna(min(p.z.negate(), gruntZa(Z, p)).max(1).negate()), 0, 1); })();
/** Głębia okna (0…1) punktu na głębokości widoku `zv` (< 0). */
const glebiaOkna = (zv) => cameraProjectionMatrix.element(2).z.mul(zv).add(cameraProjectionMatrix.element(3).z).div(zv.negate());
/**
 * Punkt kwadu prostopadłego do promienia oko → środek `c` (widok): x, y w jednostkach świata. Tak rzutuje się brzeg kuli,
 * więc pierścień, zalanie, chmura i kulista fala refrakcji mają ten sam obrys także z dala od środka szerokiego kadru.
 */
const kwadKuli = (c, x, y) => {
  const k = zm('vec3', normalize(c)), px = zm('vec3', normalize(vec3(k.z, 0, k.x.negate()))), py = cross(px, k);
  return c.add(px.negate().mul(x)).add(py.negate().mul(y));
};
/** Numer wybuchu i numer we wzorze z numeru instancji. */
const podzial = (n) => [zm('float', floor(float(instanceIndex).add(0.5).div(n))), zm('float', float(instanceIndex).sub(floor(float(instanceIndex).add(0.5).div(n)).mul(n)))];
/**
 * Numer wybuchu we FRAGMENCIE: varying całkowity, interpolacja płaska. AGENT: zwykły varying typu float dla numeru 1 daje raz
 * 1,0, raz 0,9999999 — część pikseli czytała wiersze pierwszego wybuchu (gęste poziome pasy przy drugim i trzecim).
 */
const numerWybuchu = (n, nazwa) => varying(int(instanceIndex.div(uint(n))), nazwa).setInterpolation('flat', 'either');
/** Los 0…1 numeru `k` (kolejka `q`) dla ziarna wybuchu. */
const los = (k, q, ziarno) => hash(uint(k.add(0.5)).mul(uint(31)).add(uint(q)).add(uint(ziarno.mul(65521)).mul(uint(7919))));
/** Barwa z rampy stygnięcia: u 0 (biel) … 1 (wygasła), w — wiersz palety. */
const zRampy = (Z, u, w) => texture(Z.rampa, vec2(clamp(u, 0.004, 0.996), w)).level(0).rgb;
/** Stosunek kanału do primy z gładkim sufitem (`stosunek` w profil.js). */
const stosunek = (a, b) => a.mul(b).mul(inverseSqrt(a.mul(a).add(b.mul(b))));

/**
 * Światło wybuchu na promieniu r [L] (bez pierścienia i jądra) — lustro CPU: `swiatloCpu`. W — wiersze 1…3, 8…11 slotu.
 * `W.moc` (jeśli jest) dostaje jasność primy z bielą — z niej krycie tła.
 */
function swiatloTSL(r, W) {
  const u = zm('float', malej(STROJENIE.zasieg[0], STROJENIE.zasieg[1], r));
  const x = r.div(W.w3.x), y = r.div(W.w3.z);
  const sur = zm('float', W.w2.x.mul(pow(float(3.24).div(r.mul(r).add(0.35)), float(1.3))).add(W.w3.y.mul(exp(x.mul(x).negate()))));
  const P = zm('float', sur.mul(inverseSqrt(sur.mul(sur).div(121).add(1))).mul(u));      // gładki sufit 11 (ostry rysował okrąg)
  const lp = zm('float', max(P, 1e-5).log2());
  const S = P.mul(stosunek(W.w2.z.mul(lp.mul(-0.42).exp2()), W.w11.w));
  const T = P.mul(stosunek(W.w2.w.mul(lp.mul(-0.65).exp2()), W.w1.w));
  const B = zm('float', W.w2.y.mul(exp(y.mul(y).negate())));
  if (W.moc) W.moc.assign(P.add(B));
  return W.w8.xyz.mul(P).add(W.w9.xyz.mul(S)).add(W.w10.xyz.mul(T)).add(B);
}

// ── ŚWIATŁO ────────────────────────────────────────────────────────────────────────────────────────────────────────────
/** przod = false: 1 warstwa na wybuch (tło, jądro, pierścień); true: 2 warstwy zasłony przed wybuchem. */
export function materialSwiatla(Z, przod) {
  const m = bazowy(przod ? 'zasłona światła' : 'światło i pierścień');
  const vP = varyingProperty('vec2', 'vWrP'), vM = varyingProperty('vec4', 'vWrM'), vV = varyingProperty('vec3', 'vWrV');
  const n = przod ? 2 : 1, SZ = STROJENIE, vS = numerWybuchu(n, 'vWrSlot');
  m.vertexNode = Fn(() => {
    const [slot, k] = podzial(n);
    const w0 = zm('vec4', Z.wiersz(slot, 0)), w3 = zm('vec4', Z.wiersz(slot, 3));
    const c = zm('vec3', modelViewMatrix.mul(vec4(w0.xyz, 1)).xyz);
    const out = vec4(POZA).toVar();
    // warstwa wysunięta ku oku o `dz` L: to samo miejsce i rozmiar na ekranie (skala wzdłuż promienia)
    const dz = przod ? mix(float(SZ.zaslonaZ[0]), float(SZ.zaslonaZ[1]), k) : float(0);
    const zc = zm('float', c.z.negate()), s = zm('float', float(1).sub(dz.mul(w0.w).div(max(zc, 1))));
    vP.assign(positionGeometry.xy.mul(SZ.zasieg[1]));
    // waga warstwy, głębokość środka warstwy, pół rozsiewu głębi [j.]
    const wp = przod ? zm('float', mix(float(SZ.zaslona[0]), float(SZ.zaslona[1]), k).mul(w3.w)) : null;
    // warstwa o wadze kilku procent nic nie wnosi, a kosztuje pełny kadr — gaśnie i wypada
    const waga = przod ? wp.mul(smoothstep(0.03, 0.055, wp)) : float(1).sub(w3.w.mul(SZ.zaslona[0] + SZ.zaslona[1]));
    const pv = zm('vec3', kwadKuli(c, vP.x.mul(w0.w), vP.y.mul(w0.w)).mul(s));
    vV.assign(pv);
    vM.assign(vec4(waga.mul(smoothstep(0.03, 0.3, s)), pv.z.negate(), (przod ? mix(float(SZ.zaslonaSzer[0]), float(SZ.zaslonaSzer[1]), k) : float(SZ.tloSzer)).mul(w0.w), length(c).div(w0.w)));
    If(zc.greaterThan(w0.w.mul(0.05)).and(s.greaterThan(0.03)).and(vM.x.greaterThan(0.005)).and(Z.wiersz(slot, 1).x.greaterThan(0)), () => {
      out.assign(cameraProjectionMatrix.mul(vec4(pv, 1)));
    });
    return out;
  })();
  m.depthNode = Fn(() => clamp(glebiaOkna(min(vM.y.add(ign(Z.uFaza).mul(2).sub(1).mul(vM.z)), gruntZa(Z, vV)).max(1).negate()), 0, 1))();
  m.fragmentNode = Fn(() => {
    const slot = vS, W = { w1: zm('vec4', Z.wiersz(slot, 1)), w2: zm('vec4', Z.wiersz(slot, 2)), w3: zm('vec4', Z.wiersz(slot, 3)),
      w8: Z.wiersz(slot, 8), w9: Z.wiersz(slot, 9), w10: Z.wiersz(slot, 10), w11: zm('vec4', Z.wiersz(slot, 11)) };
    const r = zm('float', length(vP));
    const kol = vec3(0).toVar(), alfa = float(0).toVar();
    if (!przod) W.moc = float(0).toVar();
    If(r.lessThan(SZ.zasieg[1]), () => {
      kol.assign(swiatloTSL(r, W).mul(vM.x));
      if (!przod) {
        // gwiazdy i tło ZA wybuchem znikają w blasku: krycie rośnie z jasnością (samo dodawanie zostawiało szary nalot tła)
        // w dzień tło jest jasne: gaszone pod słabym brzegiem blasku rysowało ciemną obwódkę
        const kr = zm('float', W.moc.mul(mix(float(7), float(0.35), Z.uDzien)));
        alfa.assign(kr.div(kr.add(1)).mul(0.985));
        const w4 = zm('vec4', Z.wiersz(slot, 4)), w5 = zm('vec4', Z.wiersz(slot, 5));
        // PIERŚCIEŃ: brzeg kuli — ostry z zewnątrz, opada do środka; drobne włókna po obwodzie
        // brzeg kuli promienia R z odległości D leży w płaszczyźnie środka na R / √(1 − (R / D)²); oko w kuli — nie widać go
        const q = zm('float', w4.x.div(max(vM.w, 0.01))), wid = zm('float', float(1).sub(smoothstep(0.75, 0.95, q)));
        If(w4.z.mul(wid).greaterThan(0.004), () => {
          const d = zm('float', r.sub(w4.x.mul(inverseSqrt(max(float(1).sub(q.mul(q)), 0.05))))), g = w4.y;
          const kat = vP.div(max(r, 1e-3));
          const wl = texture3D(Z.szum, vec3(kat.mul(0.72), W.w1.y.add(r.mul(0.05)))).level(0);
          const wew = exp(d.negate().div(g).negate()), zew = exp(d.div(g.mul(0.2)).mul(d.div(g.mul(0.2))).negate());
          const p = zm('float', d.lessThan(0).select(wew.mul(0.8).add(exp(d.div(g.mul(0.3)).mul(d.div(g.mul(0.3))).negate()).mul(0.45)), zew.mul(1.25)));
          kol.addAssign(W.w11.xyz.mul(w4.z.mul(wid)).mul(p).mul(float(0.82).add(wl.g.mul(0.28))));
        });
        // JĄDRO: białe serce i nierówne promienie (szum na okręgu kierunków)
        If(w5.x.greaterThan(0.01).and(r.lessThan(1.1)), () => {
          const kat = vP.div(max(r, 1e-3));
          const a = texture3D(Z.szum, vec3(kat.mul(0.9), W.w1.y.mul(3.7))).level(0), b = texture3D(Z.szum, vec3(kat.mul(2.3), W.w1.y.mul(5.1).add(0.4))).level(0);
          const ost = zm('float', clamp(a.g.mul(0.5).add(b.g.mul(0.75)).sub(0.48), 0, 0.8));
          const dl = zm('float', ost.mul(ost).mul(0.5).add(0.035).mul(float(0.6).add(W.w1.x.mul(2.2).min(0.6))));
          const pr = zm('float', exp(r.div(dl).negate()).mul(0.55)), s = exp(r.mul(r).div(-0.0075)).mul(1.4);
          // krótka pionowa smuga w barwie wybuchu
          pr.addAssign(exp(abs(vP.x).mul(-42)).mul(exp(abs(vP.y).mul(-4.2))).mul(0.16));
          kol.addAssign(mix(W.w8.xyz.mul(1.1).add(W.w9.xyz.mul(0.55)), vec3(1), clamp(s.mul(1.3), 0, 1)).mul(pr.add(s)).mul(w5.x).mul(malej(0.5, 1.1, r)));
        });
      }
    });
    return vec4(kol, alfa);
  })();
  return m;
}

// ── CIEŃ POD ŚWIATŁEM ──────────────────────────────────────────────────────────────────────────────────────────────────
/**
 * Przygaszenie PRZED światłem (rysowane pierwsze, głębia wysunięta ku oku): gasi wszystko, co już stoi w kadrze. Tło za
 * wybuchem i tak zalewa potem światło, a wrak i płyty przed środkiem zostają ciemne — sylwetki, jak w obiektywie ustawionym
 * na blask. Samo światło (kolejne warstwy) nie ciemnieje.
 */
export function materialCienia(Z) {
  const m = bazowy('cień pod światłem');
  const vP = varyingProperty('vec3', 'vWrdP'), vV = varyingProperty('vec3', 'vWrdV');
  m.vertexNode = Fn(() => {
    const [slot] = podzial(1);
    const w0 = zm('vec4', Z.wiersz(slot, 0)), moc = zm('float', Z.wiersz(slot, 12).w), pr = zm('float', Z.wiersz(slot, 15).w);
    const c = zm('vec3', modelViewMatrix.mul(vec4(w0.xyz, 1)).xyz), zc = zm('float', c.z.negate());
    const out = vec4(POZA).toVar(), s = zm('float', float(1).sub(w0.w.mul(1.4).div(max(zc, 1))));
    vP.assign(vec3(positionGeometry.xy, moc.mul(mix(float(1), float(0.15), Z.uDzien))));
    If(moc.greaterThan(0.01).and(zc.greaterThan(w0.w.mul(0.05))).and(s.greaterThan(0.03)), () => {
      vV.assign(kwadKuli(c, positionGeometry.x.mul(w0.w.mul(pr)), positionGeometry.y.mul(w0.w.mul(pr))).mul(s));
      out.assign(cameraProjectionMatrix.mul(vec4(vV, 1)));
    });
    return out;
  })();
  m.depthNode = Fn(() => clamp(glebiaOkna(min(vV.z.negate(), gruntZa(Z, vV)).max(1).negate()), 0, 1))();
  m.fragmentNode = Fn(() => {
    const g = zm('float', malej(0.2, 1, length(vP.xy)));
    return vec4(0, 0, 0, g.mul(g.mul(0.6).add(0.4)).mul(vP.z));
  })();
  return m;
}

// ── DYSK FALI ──────────────────────────────────────────────────────────────────────────────────────────────────────────
/** Osie u i v stałej płaszczyzny dysku o normalnej N. Baza jest ciągła dla N.z > −1. */
const bazaDysku = (N) => {
  const a = zm('float', float(1).div(max(N.z.add(1), 0.02))), b = zm('float', N.x.mul(N.y).mul(a).negate());
  return [zm('vec3', vec3(float(1).sub(N.x.mul(N.x).mul(a)), b, N.x.negate())), zm('vec3', vec3(b, float(1).sub(N.y.mul(N.y).mul(a)), N.y.negate()))];
};

/** Błona dysku: prawie przezroczysta, promieniste włókna, krótki ogon za krawędzią. `dist` — załamanie obrazu na krawędzi (px). */
export function materialBlony(Z, dist = false) {
  const m = bazowy(dist ? 'dysk: refrakcja' : 'dysk: błona'), ZAPAS = dist ? 1.14 : 1.02;
  const vP = varyingProperty('vec2', 'vWrdysP'), vE = varyingProperty('vec4', 'vWrdysE'), vS = numerWybuchu(1, 'vWrdysSlot');
  m.vertexNode = Fn(() => {
    const [slot] = podzial(1);
    const w0 = zm('vec4', Z.wiersz(slot, 0)), w13 = zm('vec4', Z.wiersz(slot, 13)), N = zm('vec3', Z.wiersz(slot, 15).xyz);
    const out = vec4(POZA).toVar();
    vP.assign(vec2(0)); vE.assign(vec4(0));
    If(max(w13.z, w13.w).greaterThan(0.004), () => {
      const [u, v] = bazaDysku(N), q = zm('vec2', positionGeometry.xy.mul(w13.y).mul(ZAPAS).add(positionGeometry.xy.mul(0.03)));
      vP.assign(q);
      // osie płaszczyzny w widoku (xy): kierunek refrakcji na ekranie, z boku ściśnięty
      vE.assign(vec4(modelViewMatrix.mul(vec4(u, 0)).xy, modelViewMatrix.mul(vec4(v, 0)).xy));
      out.assign(cameraProjectionMatrix.mul(modelViewMatrix.mul(vec4(w0.xyz.add(u.mul(q.x).add(v.mul(q.y)).mul(w0.w)), 1))));
    });
    return out;
  })();
  m.fragmentNode = Fn(() => {
    const w13 = zm('vec4', Z.wiersz(vS, 13)), r = zm('float', length(vP)), R = zm('float', max(w13.y, 1e-3)), d = zm('float', r.sub(R));
    const kat = zm('vec2', vP.div(max(r, 1e-4)));
    if (dist) {
      const x = zm('float', d.div(R.mul(0.035).add(0.03))), kier = zm('vec2', vE.xy.mul(kat.x).add(vE.zw.mul(kat.y)));
      return vec4(kier.mul(x.mul(exp(x.mul(x).negate())).mul(-2.33)).mul(w13.z).mul(Z.uRefr).mul(STROJENIE.dysk.refrakcja).mul(smoothstep(0.1, 0.6, R)), 0, 0);
    }
    const w11 = zm('vec4', Z.wiersz(vS, 11)), w1 = zm('vec4', Z.wiersz(vS, 1)), barwa = w11.xyz;
    // włókna: szum na okręgu kierunków, wydłużony wzdłuż promienia
    const n1 = zm('vec4', texture3D(Z.szum, vec3(kat.mul(1.9), w1.y.mul(5.3).add(r.mul(0.06)))).level(0)), n2 = zm('vec4', texture3D(Z.szum, vec3(kat.mul(5.1), w1.y.mul(2.9).add(r.mul(0.11)))).level(0));
    const wl = zm('float', clamp(n1.b.mul(0.6).add(n2.b.mul(0.8)).sub(0.75), 0, 1)), wl2 = zm('float', wl.mul(wl));
    const ogon = exp(d.div(R.mul(0.03).add(STROJENIE.dysk.ogon))).mul(wl2.mul(1.15).add(0.13)).mul(w13.z);
    const srodek = wl2.mul(0.11).add(0.01).mul(smoothstep(0.02, 0.9, r.div(R))).mul(w13.w);
    return vec4(barwa.mul(ogon.add(srodek)).mul(step(d, 0)), 0);
  })();
  if (dist) {
    // warstwa DIST sumuje przesunięcia (także ujemne), bez głębi — wzór `bomby/falaKulista3D.js`
    m.depthTest = false; m.blendDst = THREE.OneFactor; m.blendDstAlpha = THREE.OneFactor;
  }
  return m;
}
export const WARSTWA_DIST = FX_DISTORT_LAYER;

/** Krawędź dysku: wstęga wokół okręgu twarzą do oka — ostra z każdej strony, nigdy cieńsza niż ~1,6 px. */
export function materialKrawedzi(Z) {
  const m = bazowy('dysk: krawędź');
  const vP = varyingProperty('vec3', 'vWrkrP'), vS = numerWybuchu(1, 'vWrkrSlot');
  m.vertexNode = Fn(() => {
    const [slot] = podzial(1);
    const w0 = zm('vec4', Z.wiersz(slot, 0)), w13 = zm('vec4', Z.wiersz(slot, 13)), N = zm('vec3', Z.wiersz(slot, 15).xyz);
    const out = vec4(POZA).toVar();
    vP.assign(vec3(0));
    If(w13.z.greaterThan(0.004), () => {
      const [u, v] = bazaDysku(N), f = zm('float', positionGeometry.x.mul(TAU)), cs = zm('float', cos(f)), sn = zm('float', sin(f));
      const p = zm('vec3', w0.xyz.add(u.mul(cs).add(v.mul(sn)).mul(w13.y.mul(w0.w))));
      const pv = zm('vec3', modelViewMatrix.mul(vec4(p, 1)).xyz), st = zm('vec3', modelViewMatrix.mul(vec4(v.mul(cs).sub(u.mul(sn)), 0)).xyz);
      const b = zm('vec3', cross(st, pv.negate())), bok = zm('vec3', b.mul(inverseSqrt(max(dot(b, b), 1e-9))));
      const s0 = zm('float', w0.w.mul(STROJENIE.dysk.krawedz)), s = zm('float', max(s0, pv.z.negate().max(1).mul(Z.uPx).mul(1.6)));
      vP.assign(vec3(positionGeometry.y, w13.z.mul(clamp(s0.div(s), 0.6, 1)), f));
      out.assign(cameraProjectionMatrix.mul(vec4(pv.add(bok.mul(positionGeometry.y.mul(s))), 1)));
    });
    return out;
  })();
  m.fragmentNode = Fn(() => {
    const w11 = zm('vec4', Z.wiersz(vS, 11)), y = zm('float', vP.x.mul(vP.x));
    const rdzen = exp(y.mul(-9)), skraj = float(1).sub(y).max(0);
    // biel z nutą barwy wybuchu, nierówna po obwodzie
    const nier = sin(vP.z.mul(7).add(1.3)).mul(sin(vP.z.mul(17))).mul(0.16).add(0.9);
    return vec4(mix(w11.xyz, vec3(1), 0.72).mul(rdzen).add(w11.xyz.mul(0.22)).mul(skraj).mul(vP.y.mul(nier).mul(STROJENIE.dysk.jasnosc)), 0);
  })();
  return m;
}

// ── KULA PLAZMY ────────────────────────────────────────────────────────────────────────────────────────────────────────
/** 2 warstwy na wybuch: 0 — tył kuli (za okrętem, kryje gwiazdy), 1 — przód (brzeg, włókna, punkt zapaści). */
export function materialKuli(Z, przod) {
  const m = bazowy(przod ? 'kula: przód' : 'kula: tył');
  const vP = varyingProperty('vec2', 'vWrkuP'), vS = numerWybuchu(1, 'vWrkuSlot');
  m.vertexNode = Fn(() => {
    const [slot] = podzial(1);
    const w0 = zm('vec4', Z.wiersz(slot, 0)), w14 = zm('vec4', Z.wiersz(slot, 14));
    const out = vec4(POZA).toVar(), h = zm('float', max(w14.x.mul(1.7), 0.16));
    const c = zm('vec3', modelViewMatrix.mul(vec4(w0.xyz, 1)).xyz), D = zm('float', length(c));
    vP.assign(positionGeometry.xy.mul(h));
    const s = zm('float', float(1).add((przod ? max(w14.x, 0.32).negate() : w14.x.mul(0.9)).mul(w0.w).div(max(D, 1))));
    If(max(w14.y, przod ? w14.w : float(0)).greaterThan(0.004).and(s.greaterThan(0.05)), () => {
      out.assign(cameraProjectionMatrix.mul(vec4(kwadKuli(c, vP.x.mul(w0.w), vP.y.mul(w0.w)).mul(s), 1)));
    });
    return out;
  })();
  m.fragmentNode = Fn(() => {
    const w1 = zm('vec4', Z.wiersz(vS, 1)), w13 = zm('vec4', Z.wiersz(vS, 13)), w14 = zm('vec4', Z.wiersz(vS, 14)), wP = zm('float', Z.wiersz(vS, 5).w);
    const q = zm('vec2', vP.div(max(w14.x, 1e-3))), r = zm('float', length(q)), w = zm('float', clamp(r, 0, 1)), z = zm('float', sqrt(max(float(1).sub(w.mul(w)), 0)));
    const wew = zm('float', smoothstep(0, 0.02, float(1).sub(r)));            // ostry brzeg
    // punkt powierzchni kuli w świecie, skręcony wokół pionu tym szybciej, im bliżej osi (wir)
    const P = zm('vec3', Z.uPrawo.mul(q.x).add(Z.uGora.mul(q.y)).add(Z.uPrzod.mul(przod ? z.negate() : z)));
    const ang = zm('float', w13.x.mul(1.6).add(w13.x.mul(1.5).div(dot(P.xy, P.xy).add(0.25)))), cs = cos(ang), sn = sin(ang);
    const W = zm('vec3', vec3(P.x.mul(cs).sub(P.y.mul(sn)), P.x.mul(sn).add(P.y.mul(cs)), P.z.mul(1.5)).mul(0.3).add(vec3(fract(w1.y.mul(31.7)), fract(w1.y.mul(17.3)), w13.x.mul(przod ? 0.1 : -0.08))));
    const n1 = zm('vec4', texture3D(Z.szum, W).level(0)), n2 = zm('vec4', texture3D(Z.szum, W.mul(2.7).add(n1.a.mul(0.12))).level(0));
    const zyla = zm('float', float(1).sub(abs(n2.a.mul(2).sub(1)))), zy = zm('float', zyla.mul(zyla).mul(zyla).mul(zyla));
    const brzeg = zm('float', w.mul(w).mul(w)), brz2 = zm('float', brzeg.mul(brzeg).mul(brzeg));
    if (przod) {
      const u = float(0.6).sub(brz2.mul(0.12));
      const sila = brz2.mul(0.5).add(zy.mul(0.12).mul(brzeg.add(0.2))).mul(wew).mul(w14.y).mul(w14.z);
      const pt = zm('float', dot(vP, vP)), punkt = exp(pt.mul(-9000)).mul(16).add(exp(pt.mul(-900)).mul(0.9)).mul(w14.w);
      return vec4(zRampy(Z, u, wP).mul(sila).add(mix(Z.wiersz(vS, 11).xyz, vec3(1), 0.6).mul(punkt)), sila.mul(0.06).min(0.2));
    }
    const u = float(0.83).sub(zy.mul(0.2)).sub(n1.g.sub(0.6).mul(0.22)).sub(brz2.mul(0.1)).sub(w14.z.sub(1).max(0).mul(0.16));
    const kol = zRampy(Z, u, wP).mul(wew).mul(w14.z.min(1.4));
    const halo = zRampy(Z, float(0.82), wP).mul(exp(r.sub(1).max(0).mul(-5.5))).mul(float(1).sub(wew)).mul(malej(1.3, 1.7, r).mul(0.28));
    return vec4(kol.add(halo).mul(w14.y), wew.mul(0.9).mul(w14.y));
  })();
  return m;
}

// ── CHMURA ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
const KROKI = 28, OBW = 1.16, SKALA = 0.36;
export function materialChmury(Z) {
  const m = bazowy('chmura');
  const vP = varyingProperty('vec3', 'vWrcP'), vO = varyingProperty('vec3', 'vWrcO'), vS = numerWybuchu(1, 'vWrcSlot');
  m.vertexNode = Fn(() => {
    const [slot] = podzial(1);
    const w0 = zm('vec4', Z.wiersz(slot, 0)), w6 = zm('vec4', Z.wiersz(slot, 6)), w7 = zm('vec4', Z.wiersz(slot, 7));
    const out = vec4(POZA).toVar();
    const R = zm('float', w6.x.mul(w0.w)), o = zm('vec3', Z.uOko.sub(w0.xyz).div(max(R, 1e-3)));   // oko w promieniach chmury
    const D = zm('float', length(o));
    vO.assign(o); vP.assign(vec3(0));
    If(w7.z.greaterThan(0.002).and(D.lessThan(OBW * 1.3)), () => {
      // oko w kuli albo tuż przy niej: kwad na cały kadr tuż przed okiem
      const p = zm('vec3', o.add(Z.uPrzod.add(Z.uPrawo.mul(positionGeometry.x.mul(4))).add(Z.uGora.mul(positionGeometry.y.mul(2))).mul(0.25)));
      vP.assign(p);
      out.assign(cameraProjectionMatrix.mul(modelViewMatrix.mul(vec4(w0.xyz.add(p.mul(R)), 1))));
    }).ElseIf(w7.z.greaterThan(0.002), () => {
      // kwad styczny do kuli: prostopadły do promienia do środka, pół boku = sinus kąta kuli / cosinus
      const kier = zm('vec3', o.div(D)), px = zm('vec3', normalize(cross(Z.uGora, kier))), py = cross(kier, px);
      const h = float(OBW).mul(D).mul(inverseSqrt(D.mul(D).sub(OBW * OBW))).mul(1.01);
      const p = zm('vec3', px.mul(positionGeometry.x).add(py.mul(positionGeometry.y)).mul(h));
      vP.assign(p);
      out.assign(cameraProjectionMatrix.mul(modelViewMatrix.mul(vec4(w0.xyz.add(p.mul(R)), 1))));
    });
    return out;
  })();
  m.fragmentNode = Fn(() => {
    const slot = vS;
    const w0 = zm('vec4', Z.wiersz(slot, 0)), w1 = zm('vec4', Z.wiersz(slot, 1)), w6 = zm('vec4', Z.wiersz(slot, 6)), w7 = zm('vec4', Z.wiersz(slot, 7));
    const wP = zm('float', Z.wiersz(slot, 5).w);
    const ro = zm('vec3', vO), rd = zm('vec3', normalize(vP.sub(vO)));
    const b = zm('float', dot(ro, rd)), disc = zm('float', b.mul(b).sub(dot(ro, ro)).add(OBW * OBW));
    const kol = vec3(0).toVar(), prz = float(1).toVar(), traf = float(-1).toVar();
    If(disc.greaterThan(0), () => {
      const sq = zm('float', sqrt(disc)), t = zm('float', max(b.negate().sub(sq), 0)), tk = zm('float', b.negate().add(sq));
      // przesunięcie wzoru z ziarna i powolne „wrzenie” (obraz zależy tylko od czasu wybuchu)
      const off = zm('vec3', vec3(fract(w1.y.mul(13.7)), fract(w1.y.mul(57.3)), fract(w1.y.mul(101.9)).add(w1.x.mul(0.006))).add(0.5));
      const faza = zm('float', clamp(w6.y, 0, 1));
      const p = vec3(0).toVar(), n = vec4(0).toVar(), r = float(0).toVar(), h = float(0).toVar(), d = float(0).toVar(), krok = float(0).toVar();
      const rel = float(0).toVar(), drob = vec4(0).toVar(), ta = float(0).toVar(), tb = float(0).toVar();
      const guz = (q) => q.r.mul(0.46).add(q.g.mul(0.34)).add(q.b.mul(0.2));
      // POLE w punkcie promienia: powierzchnia to guzy 0,42…1,08 promienia; rozpad zjada ją wolnym szumem, środek pustoszeje
      const pole = (tt) => {
        p.assign(ro.add(rd.mul(tt)));
        r.assign(length(p));
        n.assign(texture3D(Z.szum, p.mul(SKALA).add(off)).level(0));
        h.assign(guz(n));
        d.assign(r.sub(h.mul(0.84).add(0.36)));
        // tylko przy powierzchni druga, drobniejsza warstwa guzów (dalej i głębiej szkoda próbki — zostaje wartość z brzegu)
        If(d.lessThan(0.1).and(d.greaterThan(-0.13)), () => {
          drob.assign(texture3D(Z.szum, p.mul(SKALA * 3.1).add(off.yzx)).level(0));
          d.addAssign(float(0.6).sub(guz(drob)).mul(0.17));
        });
        d.addAssign(w6.w.mul(n.a.mul(-1.5).add(1.02)).mul(0.65));
        d.assign(max(d, w7.x.mul(n.a.mul(1.1).add(0.5)).sub(r)));
      };
      const pozno = zm('float', clamp(w6.w.mul(1.3), 0, 1)), drg = zm('float', ign().mul(0.2).add(0.9));
      Loop({ start: int(0), end: int(KROKI), type: 'int', condition: '<' }, () => {
        If(t.greaterThan(tk).or(prz.lessThan(0.045)), () => { Break(); });
        pole(t);
        If(d.greaterThan(0.004), () => {
          krok.assign(max(d.mul(pozno.mul(0.1).add(0.46)), pozno.mul(0.012).add(0.016)).mul(mix(float(1), drg, pozno)));   // rzadki dym nie ma ostrego brzegu — kroki mogą być dłuższe
          t.addAssign(krok);
        }).Else(() => {
          // pierwsze trafienie: połowienie ostatniego kroku (bez tego na guzach widać warstwice), faktura i rzeźba
          If(traf.lessThan(0), () => {
            ta.assign(max(t.sub(krok), 0)); tb.assign(t);
            Loop({ start: int(0), end: int(3), type: 'int', condition: '<', name: 'j' }, () => {
              const m = zm('float', ta.add(tb).mul(0.5));
              pole(m);
              If(d.greaterThan(0), () => { ta.assign(m); }).Else(() => { tb.assign(m); });
            });
            t.assign(tb); traf.assign(tb);
            const kier = Z.uGora.mul(0.8).sub(Z.uPrawo.mul(0.45)).sub(rd.mul(0.4));
            const q = texture3D(Z.szum, p.add(kier.mul(0.07)).mul(SKALA).add(off)).level(0);
            rel.assign(clamp(h.sub(guz(q)).mul(4.2).add(drob.g.sub(0.66).mul(0.9)), -1, 1));
          });
          // MIEJSCE NA RAMPIE: bruzdy między guzami i brzeg stygną pierwsze, głębiej gorąco; plamy sadzy ciemnieją z czasem;
          // pod koniec cienki brzeg strzępów jest brunatny, a grubsze płaty i środek jeszcze świecą
          const bruzda = zm('float', n.g.oneMinus().mul(0.7).add(drob.r.oneMinus().mul(0.6)).add(drob.g.oneMinus().mul(0.25)).add(n.r.oneMinus().mul(0.3)));
          const sadza = zm('float', smoothstep(0.5, 0.74, drob.a.mul(0.42).add(n.a.mul(0.2)).add(drob.g.oneMinus().mul(0.3)).add(bruzda.mul(0.26))).mul(w7.y));
          const brzeg = smoothstep(0.35, 1.05, r), glab = zm('float', min(d.negate(), 0.3));
          const u = zm('float', faza.add(bruzda.sub(0.42).mul(float(0.2).add(faza.mul(0.34)))).add(brzeg.mul(float(0.05).add(pozno.mul(0.16)))).sub(rel.mul(float(0.055).add(faza.mul(0.06))))
            .add(sadza).add(pozno.mul(float(0.1).sub(glab.mul(1.5)))));
          krok.assign(mix(float(0.045), float(0.068), pozno).mul(mix(float(1), drg, pozno)));
          const gest = clamp(glab.mul(mix(float(9), float(5), pozno)).add(mix(float(0.22), float(0.03), pozno)), 0, 1).mul(float(1).sub(sadza.mul(pozno).mul(1.5)).max(0.1));
          const a = zm('float', exp(w6.z.mul(krok).mul(gest).negate()).oneMinus());
          kol.addAssign(zRampy(Z, u, wP).mul(a.mul(prz)));
          prz.mulAssign(a.oneMinus());
          t.addAssign(krok);
        });
      });
    });
    const alfa = zm('float', prz.oneMinus().mul(w7.z));
    // głębia: od płaszczyzny środka ku trafionej powierzchni (wrak przed nią — sylwetka)
    const R = w6.x.mul(w0.w), zS = zm('float', dot(ro.negate(), Z.uPrzod).mul(R)), zT = zm('float', traf.lessThan(0).select(zS, traf.mul(dot(rd, Z.uPrzod)).mul(R)));
    depth.assign(clamp(glebiaOkna(max(mix(zS, zT, Z.uGlebia), 1).negate()), 0, 1)).toStack();
    return vec4(kol.mul(w7.z), alfa);
  })();
  return m;
}

// ── TOR kawałka (smuga, płomyk): kierunki po spirali Fibonacciego z rozrzutem, droga ρ(τ) [L] ────────────────────────────
const ZLOTY = 2.399963;
function torKawalka(k, n, ziarno) {
  const z = zm('float', clamp(float(1).sub(k.add(0.5).add(los(k, 1, ziarno).sub(0.5).mul(0.9)).mul(2 / n)), -0.98, 0.98));
  const f = zm('float', k.mul(ZLOTY).add(ziarno.mul(TAU)).add(los(k, 2, ziarno).sub(0.5).mul(0.9)));
  const q = zm('float', sqrt(max(float(1).sub(z.mul(z)), 0)));
  const kier = zm('vec3', vec3(q.mul(cos(f)), q.mul(sin(f)), z));
  const bok = zm('vec3', normalize(cross(kier, vec3(sin(f), cos(f).negate(), 0.37))));
  const v = zm('float', los(k, 3, ziarno).mul(0.17).add(0.13)), gie = zm('float', los(k, 4, ziarno).sub(0.5).mul(0.02));
  return (tau) => kier.mul(v.mul(tau).add(float(0.22).mul(exp(tau.mul(-2.5)).oneMinus()))).add(bok.mul(gie.mul(tau).mul(tau)));
}

// ── SMUGI DYMU ─────────────────────────────────────────────────────────────────────────────────────────────────────────
/** strona: −1 — smugi za środkiem (pod chmurą), +1 — przed środkiem (na chmurze). */
export function materialSmug(Z, strona) {
  const N = STROJENIE.smug, m = bazowy(strona < 0 ? 'smugi dymu za chmurą' : 'smugi dymu');
  const vA = varyingProperty('vec4', 'vWrsA'), vB = varyingProperty('vec4', 'vWrsB'), vS = numerWybuchu(N, 'vWrsSlot');
  m.vertexNode = Fn(() => {
    const [slot, k] = podzial(N);
    const w0 = zm('vec4', Z.wiersz(slot, 0)), w1 = zm('vec4', Z.wiersz(slot, 1)), w5 = zm('vec4', Z.wiersz(slot, 5));
    const out = vec4(POZA).toVar();
    vA.assign(vec4(0)); vB.assign(vec4(0));
    const tor = torKawalka(k, N, w1.y);
    const glowa = zm('vec3', tor(w1.x));
    // część smug krótsza (kawałek gaśnie wcześniej) — nie wszystkie sięgają głowy
    If(w5.z.greaterThan(0.003).and(dot(glowa, Z.uOko.sub(w0.xyz)).mul(strona).greaterThanEqual(0)), () => {
      const s = positionGeometry.x, tau = zm('float', mix(float(0.35), w1.x, s)), wiek = zm('float', max(w1.x.sub(tau), 0));
      const p = zm('vec3', tor(tau)), q = zm('vec3', tor(tau.add(0.05)));
      const los1 = zm('float', los(k, 5, w1.y));
      const szer = zm('float', sqrt(wiek).mul(0.047).add(0.012).mul(los1.mul(0.95).add(0.6)));
      const pv = zm('vec3', modelViewMatrix.mul(vec4(w0.xyz.add(p.mul(w0.w)), 1)).xyz), qv = zm('vec3', modelViewMatrix.mul(vec4(w0.xyz.add(q.mul(w0.w)), 1)).xyz);
      const bok = zm('vec3', cross(qv.sub(pv), pv.negate()));
      const b = zm('vec3', bok.mul(inverseSqrt(max(dot(bok, bok), 1e-6))));
      const ro = zm('float', length(p));
      vA.assign(vec4(ro, positionGeometry.y, wiek, szer));
      vB.assign(vec4(los1, w5.z, length(p), s));
      out.assign(cameraProjectionMatrix.mul(vec4(pv.add(b.mul(positionGeometry.y.mul(szer).mul(1.5).mul(w0.w))), 1)));
    });
    return out;
  })();
  m.fragmentNode = Fn(() => {
    const slot = vS;
    const w6 = zm('vec4', Z.wiersz(slot, 6)), w1 = zm('vec4', Z.wiersz(slot, 1));
    const W = { w1, w2: zm('vec4', Z.wiersz(slot, 2)), w3: zm('vec4', Z.wiersz(slot, 3)), w8: zm('vec4', Z.wiersz(slot, 8)), w9: zm('vec4', Z.wiersz(slot, 9)), w10: zm('vec4', Z.wiersz(slot, 10)), w11: zm('vec4', Z.wiersz(slot, 11)) };
    const ro = vA.x, v = zm('float', vA.y.mul(1.5)), szer = vA.w;
    // kłęby zostają w miejscu (współrzędna = droga), rosną z wiekiem
    const y = zm('float', v.mul(szer)), z0 = zm('float', vB.x.mul(7.3).add(vA.z.mul(0.005)));
    const n1 = zm('vec4', texture3D(Z.szum, vec3(ro.mul(1.15), y.mul(1.15).add(vB.x.mul(3.1)), z0)).level(0));
    const n2 = zm('vec4', texture3D(Z.szum, vec3(ro.mul(3.1), y.mul(3.1).add(vB.x.mul(1.7)), z0.mul(1.7))).level(0));
    const ksz = zm('float', float(0.98).sub(abs(v)).add(n1.g.sub(0.66).mul(0.75)).add(n1.a.sub(0.5).mul(0.7)).add(n2.g.sub(0.66).mul(0.55)));
    const a = zm('float', smoothstep(0.0, 0.75, ksz).mul(0.9));
    a.mulAssign(smoothstep(w6.x.mul(0.5), w6.x.mul(1.02), ro));                        // wychodzi z chmury
    a.mulAssign(float(1).sub(smoothstep(4.5, 11, vA.z).mul(0.45)).mul(vB.y));           // stary dym rzednie
    a.mulAssign(smoothstep(0, 0.06, vA.z.mul(0.5).add(0.02)));
    // dym: ciemny, z łuną wybuchu od środka; przy płomyku żarzy się
    const dym = vec3(W.w8.w, W.w9.w, W.w10.w), luna = swiatloTSL(max(ro, 0.6), W);
    const zar = zm('float', exp(vA.z.mul(-3.4)).mul(clamp(n2.g.mul(1.6).sub(0.4), 0, 1)));
    const kol = dym.mul(float(0.4).add(n2.g.mul(1.1))).add(min(luna, vec3(3)).mul(n2.g.mul(n1.g).mul(0.05).add(0.004))).add(zRampy(Z, float(0.62).add(vA.z.mul(0.25)), Z.wiersz(slot, 5).w).mul(zar).mul(0.8));
    return vec4(kol.mul(a), a);
  })();
  return m;
}

// ── ODŁAMKI (sylwetki) ─────────────────────────────────────────────────────────────────────────────────────────────────
export function materialOdlamkow(Z) {
  const N = STROJENIE.odlamkow, m = new THREE.NodeMaterial();
  m.name = 'Wybuch reaktora — odłamki';
  m.lights = false; m.map = null; m.side = THREE.DoubleSide;
  const vN = varyingProperty('vec3', 'vWroN'), vC = varyingProperty('vec4', 'vWroC'), vS = numerWybuchu(N, 'vWroSlot');
  m.vertexNode = Fn(() => {
    const [slot, k] = podzial(N);
    const w0 = zm('vec4', Z.wiersz(slot, 0)), w1 = zm('vec4', Z.wiersz(slot, 1));
    const z = zm('float', los(k, 11, w1.y).mul(2).sub(1)), f = los(k, 12, w1.y).mul(TAU), q = sqrt(max(float(1).sub(z.mul(z)), 0));
    const kier = zm('vec3', vec3(q.mul(cos(f)), q.mul(sin(f)), z));
    const l3 = zm('float', los(k, 13, w1.y)), l4 = zm('float', los(k, 14, w1.y)), l5 = zm('float', los(k, 15, w1.y));
    // prędkość 0,03…0,42 L/s (większość wolna), rozmiar 0,0035…0,03 L (większość drobna)
    const ro = float(0.1).add(l5.mul(0.2)).mul(exp(w1.x.mul(-3)).oneMinus()).add(l3.mul(l3).mul(0.39).add(0.03).mul(w1.x));
    const roz = zm('float', l4.mul(l4).mul(l4).mul(0.026).add(0.0045).mul(w0.w).mul(smoothstep(0.02, 0.2, w1.x)).mul(malej(10.4, 12.2, w1.x)));
    const c = zm('vec3', w0.xyz.add(kier.mul(ro).mul(w0.w)));
    // najmniej ~0,8 px na ekranie
    const gl = zm('float', max(dot(c.sub(Z.uOko), Z.uPrzod), 1)), rr = zm('float', max(roz, gl.mul(Z.uPx).mul(0.8).mul(step(1e-4, roz))));
    // bryła: płaski, nierówny kawałek; obrót Rodriguesa wokół osi z losu
    const sk = vec3(float(0.6).add(l5.mul(0.8)), float(0.3).add(l3.mul(0.6)), float(0.07).add(l4.mul(0.16)));
    const os = zm('vec3', normalize(vec3(l4.sub(0.5), l5.sub(0.5), l3.sub(0.45)))), kat = zm('float', w1.x.mul(l5.mul(5).add(0.6)).add(l4.mul(TAU)));
    const obr = (v) => { const cs = cos(kat), sn = sin(kat); return v.mul(cs).add(cross(os, v).mul(sn)).add(os.mul(dot(os, v).mul(float(1).sub(cs)))); };
    // narożniki pudła rozchwiane z losu — nierówna płyta, nie klocek
    const nar = positionGeometry.add(vec3(sin(positionGeometry.y.mul(9).add(l3.mul(40))), sin(positionGeometry.z.mul(7).add(l4.mul(50))), sin(positionGeometry.x.mul(8).add(l5.mul(60)))).mul(0.42));
    const p = zm('vec3', obr(nar.mul(sk)));
    vN.assign(obr(normalize(positionGeometry.div(sk))));
    vC.assign(vec4(kier.mul(ro), l3.mul(0.4).add(w1.x.mul(0.1)).add(0.25)));
    return cameraProjectionMatrix.mul(modelViewMatrix.mul(vec4(c.add(p.mul(rr)), 1)));
  })();
  m.fragmentNode = Fn(() => {
    const slot = vS;
    const W = { w1: zm('vec4', Z.wiersz(slot, 1)), w2: zm('vec4', Z.wiersz(slot, 2)), w3: zm('vec4', Z.wiersz(slot, 3)), w8: Z.wiersz(slot, 8), w9: Z.wiersz(slot, 9), w10: Z.wiersz(slot, 10), w11: zm('vec4', Z.wiersz(slot, 11)) };
    const N1 = normalize(vN), ro = zm('float', length(vC.xyz)), ku = vC.xyz.div(max(ro, 1e-3)).negate();
    const luna = min(swiatloTSL(max(ro, 0.5), W), vec3(2.5));
    const kol = vec3(0.012).add(luna.mul(clamp(dot(N1, ku), 0, 1).mul(0.2))).add(zRampy(Z, vC.w.add(0.3), Z.wiersz(slot, 5).w).mul(0.3).mul(malej(0.75, 1, vC.w.add(0.3))));
    return vec4(kol, 1);
  })();
  return m;
}

// ── ISKRY I PŁOMYKI ────────────────────────────────────────────────────────────────────────────────────────────────────
export function materialIskier(Z) {
  const M = STROJENIE.smug, N = M + STROJENIE.iskier, m = bazowy('iskry i płomyki');
  const vP = varyingProperty('vec2', 'vWriP'), vK = varyingProperty('vec4', 'vWriK');
  m.vertexNode = Fn(() => {
    const [slot, k] = podzial(N);
    const w0 = zm('vec4', Z.wiersz(slot, 0)), w1 = zm('vec4', Z.wiersz(slot, 1)), w5 = zm('vec4', Z.wiersz(slot, 5));
    const out = vec4(POZA).toVar();
    vP.assign(positionGeometry.xy); vK.assign(vec4(0));
    const a = vec3(0).toVar(), e = vec3(0).toVar(), szer = float(0).toVar(), u = float(0).toVar(), moc = float(0).toVar(), plomyk = zm('float', step(k, M - 0.5));
    const t = w1.x;
    If(plomyk.greaterThan(0.5), () => {
      // PŁOMYK na czele smugi: jasna głowa, ogon wzdłuż toru; od 3,5 s widać go na tle chmury, gaśnie do ~11 s
      const tor = torKawalka(k, M, w1.y), l = zm('float', los(k, 6, w1.y)), dg = l.mul(0.22).add(0.24);
      a.assign(tor(t)); e.assign(tor(max(t.sub(dg), 0.02)));
      szer.assign(l.mul(0.006).add(0.011));
      const mig = sin(t.mul(l.mul(9).add(23)).add(l.mul(40))).mul(0.13).add(0.87);
      u.assign(float(0.3).add(smoothstep(6, 11.5, t).mul(0.5)).add(l.mul(0.08)));
      moc.assign(mig.mul(smoothstep(0.5, 1.2, t)).mul(float(1).sub(smoothstep(l.mul(1.6).add(9.2), l.mul(1.6).add(10.6), t))));
    }).Else(() => {
      // ISKRA: część leci szybko w błysku (0–2 s), reszta tli się między smugami; tor prosty, smużka z prędkości
      const l1 = zm('float', los(k, 21, w1.y)), l2 = zm('float', los(k, 22, w1.y)), l3 = zm('float', los(k, 23, w1.y)), l4 = zm('float', los(k, 24, w1.y));
      const z = l1.mul(2).sub(1), q = sqrt(max(float(1).sub(z.mul(z)), 0)), f = l2.mul(TAU), szybka = zm('float', step(l3, 0.45));
      const kier = zm('vec3', vec3(q.mul(cos(f)), q.mul(sin(f)), z));
      // co druga szybka wylatuje już z fali i z kuli (przed błyskiem), krócej i wolniej
      const pocz = zm('float', szybka.mul(step(0.5, los(k, 25, w1.y)))), t = zm('float', mix(w1.x, Z.wiersz(slot, 13).x.sub(0.12).sub(los(k, 26, w1.y).mul(0.9)), pocz));
      const zycie = zm('float', mix(l4.mul(4.5).add(5.5), l4.mul(1.5).add(0.5), szybka)), v = zm('float', mix(l3.mul(0.34).add(0.06), l4.mul(1.7).add(0.6).mul(mix(float(1), float(0.42), pocz)), szybka));
      const ro = (tt) => v.mul(tt).add(0.08);
      a.assign(kier.mul(ro(t))); e.assign(kier.mul(ro(max(t.sub(0.05), 0))));
      szer.assign(mix(float(0.0026), float(0.0034), szybka));
      const x = t.div(zycie);
      u.assign(x.mul(0.5).add(0.26));
      moc.assign(smoothstep(0, 0.04, t).mul(malej(0.7, 1, x)).mul(0.8));
    });
    If(moc.greaterThan(0.004), () => {
      const av = zm('vec3', modelViewMatrix.mul(vec4(w0.xyz.add(a.mul(w0.w)), 1)).xyz), ev = zm('vec3', modelViewMatrix.mul(vec4(w0.xyz.add(e.mul(w0.w)), 1)).xyz);
      const gl = zm('float', max(av.z.negate(), 1)), s0 = szer.mul(w0.w), s = zm('float', max(s0, gl.mul(Z.uPx).mul(0.75)));
      // smużka cieńsza niż piksel — szerokość piksela, jasność w dół
      const j = moc.mul(clamp(s0.div(s), 0.25, 1));
      const os = zm('vec2', av.xy.div(av.z.negate().max(1)).sub(ev.xy.div(ev.z.negate().max(1)))), dl = zm('float', length(os));
      const o = zm('vec2', mix(vec2(1, 0), os.div(max(dl, 1e-9)), step(1e-7, dl)));
      const bok = vec2(o.y.negate(), o.x), x = positionGeometry.x, kon = zm('float', step(0, x));
      const c = mix(ev, av, kon);
      vK.assign(vec4(u, j, plomyk, w5.w));
      const xy = c.xy.add(o.mul(x.mul(s))).add(bok.mul(positionGeometry.y.mul(s).mul(mix(float(0.45), float(1), kon))));
      out.assign(cameraProjectionMatrix.mul(vec4(xy, c.z, 1)));
    });
    return out;
  })();
  m.fragmentNode = Fn(() => {
    // x: 0 ogon … 1 głowa
    const x = zm('float', vP.x.mul(0.5).add(0.5)), y = abs(vP.y);
    const glow = malej(0.1, 1, y).mul(smoothstep(0, 0.75, x)).mul(malej(0.8, 1, x));
    const iskra = malej(0.2, 1, y).mul(x.mul(0.8).add(0.2));
    const kol = zRampy(Z, vK.x.add(x.oneMinus().mul(0.3)), vK.w).mul(mix(iskra, glow, vK.z)).mul(vK.y);
    return vec4(kol, 0);
  })();
  return m;
}

// ── SMUGA OBIEKTYWU: pozioma, przez cały kadr, chłodna ────────────────────────────────────────────────────────────────────
export function materialSmugi(Z) {
  const m = bazowy('smuga obiektywu');
  const vP = varyingProperty('vec4', 'vWrlP'), vS = numerWybuchu(1, 'vWrlSlot');
  m.vertexNode = Fn(() => {
    const [slot] = podzial(1);
    const w0 = zm('vec4', Z.wiersz(slot, 0)), w5 = zm('vec4', Z.wiersz(slot, 5));
    const out = vec4(POZA).toVar();
    vP.assign(vec4(0));
    const c = zm('vec3', modelViewMatrix.mul(vec4(w0.xyz, 1)).xyz), zc = zm('float', c.z.negate());
    If(w5.y.greaterThan(0.004).and(zc.greaterThan(w0.w.mul(0.1))), () => {
      // warstwa wysunięta o 1,25 L (jak zasłona światła), ten sam obraz na ekranie
      const k = zm('float', max(float(1).sub(w0.w.mul(1.25).div(zc)), 0.05)), q = zm('vec4', cameraProjectionMatrix.mul(vec4(c.mul(k), 1)));
      const h = zm('float', max(w0.w.mul(0.12), zc.mul(Z.uPx).mul(7)));                // pół wysokości pasa [j.] w głębi środka
      const x = positionGeometry.x, nx = q.x.div(q.w), sx = cameraProjectionMatrix.element(0).x, sy = cameraProjectionMatrix.element(1).y;
      vP.assign(vec4(x.sub(nx).mul(zc).div(sx).div(w0.w), positionGeometry.y, w5.y, h.div(w0.w)));
      out.assign(vec4(x.mul(q.w), q.y.add(positionGeometry.y.mul(h).mul(sy).div(zc).mul(q.w)), q.z, q.w));
    });
    return out;
  })();
  m.fragmentNode = Fn(() => {
    const dx = abs(vP.x), y = zm('float', vP.y.mul(vP.y));
    const wz = exp(y.mul(-70)).mul(1.0).add(exp(y.mul(-7)).mul(0.16)).mul(malej(0.6, 1, abs(vP.y)));
    const dl = exp(dx.mul(-0.75)).mul(0.85).add(exp(dx.mul(-0.16)).mul(0.3));
    const kol = Z.wiersz(vS, 12).xyz.add(vec3(0.6, 0.6, 0.35).mul(exp(dx.mul(-2.2))));
    return vec4(kol.mul(wz.mul(dl).mul(vP.z)), 0);
  })();
  return m;
}
