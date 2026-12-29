// MATERIAŁ GONDOLI — jeden graf TSL na całą maszynę: ruch części, barwy i połysk materiałów, żar stref, światło plazmy na metalu.
// Wartości klatki idą w uniformach `U` (ustawia je `Gondole3D.ustaw`), więc nic się nie przebudowuje w biegu.
import * as THREE from 'three/webgpu';
import {
  Fn, abs, attribute, clamp, cos, dot, exp, float, floor, fract, fwidth, int, max, min, mix, normalGeometry, normalLocal, positionGeometry, sin, smoothstep, sqrt, step, uniform, uniformArray, uv,
  varyingProperty, vec2, vec3, vec4
} from 'three/tsl';
import { szum3 } from '../../ships3d/shipMaterials3D.tsl.js';
import { zastosujSwiatloKadluba } from '../swiatloKadluba.js';
import { widokWAtmosferze } from '../atmosfera.js';
import { MAT as M } from './kreator.js';
import { CZESC_L, SL } from './brylyLamel.js';
import { CZESC_S, SB, SK } from './brylySkrzydla.js';
import { FALA } from '../../../okrety-szkielet/gondola/lamele.js';
import { STREF } from '../../../okrety-szkielet/gondola/mechanizm.js';

// barwa (sRGB), szorstkość, metaliczność, siła linii podziału blach
const PAL = [];
const def = (i, c, r, m, l = 0) => { PAL[i] = { c, r, m, l }; };
def(M.PANCERZ, '#cbc2b1', 0.46, 0.05, 0.7);
def(M.GRANAT, '#222c46', 0.36, 0.25, 0.5);
def(M.ZLOTO, '#c79a4e', 0.34, 0.92, 0.3);
def(M.GRAFIT, '#2b2e34', 0.56, 0.55, 0.6);
def(M.STAL, '#7b8088', 0.42, 0.85, 0.25);
def(M.POLER, '#c3c8cf', 0.17, 1, 0);
def(M.MIEDZ, '#c9784f', 0.3, 1, 0);
def(M.ZARO, '#63666b', 0.33, 0.95, 0.35);
def(M.CERAMIKA, '#262324', 0.82, 0.02, 0.9);
def(M.PRZEWOD, '#17181c', 0.62, 0.1, 0);
def(M.GWINT, '#a9aeb6', 0.24, 1, 0);
def(M.LAMPA, '#0c1216', 0.3, 0.1, 0);

export const CZESCI = 10;

/** Terra Nova: okrągła gondola, błękitna plazma. `swiatla` — punkty świecącego gazu na osi (x, moc, zasięg). */
export const WARIANT_TN = Object.freeze({
  paleta: null, plaski: false, plazma: [0.16, 0.42, 1.25], zewn: [0.2, 0.5, 1.25], lampa: [0.25, 1.5, 2.6], czolo: [30, 74], komora: [30, 58, 22, 32, 98, 108],
  swiatla: ({ G, H, x, punkt, komorowy }) => ({
    komora: [42, 58, 74].map((xi) => komorowy(xi, 17)).reduce((a, b) => a.add(b)),
    // zamknięte przesłony odcinają światło gardzieli od reszty kanału
    wylot: punkt(106, max(G.z, H.x).mul(1.7).mul(smoothstep(148, 156, x).mul(H.z).oneMinus()), 22).add(punkt(146, G.z.mul(G.w.mul(0.5).add(1.1)), 30)).add(punkt(float(206).add(H.y), G.z.mul(G.w.mul(0.6).add(0.9)), 34)),
    zrodloZewn: [108, 78, 48, 56]
  })
});
const MARS = {};
const defM = (i, c, r, m, l = 0) => { MARS[i] = { c, r, m, l }; };
defM(M.PANCERZ, '#7f8182', 0.5, 0.35, 0.7); defM(M.GRANAT, '#8a392f', 0.5, 0.3, 0.5); defM(M.ZLOTO, '#a5a19c', 0.3, 0.8, 0); defM(M.GRAFIT, '#34363a', 0.52, 0.45, 0.6); defM(M.STAL, '#5b6067', 0.42, 0.75, 0.25); defM(M.MIEDZ, '#b9704a', 0.32, 1, 0);
/** Farby płyt Olimpu, odczytane z modelu: obudowa silnika ma być częścią kadłuba. */
const SKRZYDLO = { ...MARS };
for (const [i, c, r, m, l] of [[M.PANCERZ, '#848687', 0.49, 0.38, 0.3], [M.GRANAT, '#853932', 0.51, 0.31, 0.3], [M.GRAFIT, '#3a3c40', 0.5, 0.42, 0.5], [M.STAL, '#6d7073', 0.4, 0.7, 0.25], [M.CERAMIKA, '#2b2a30', 0.62, 0.2, 0.8]]) SKRZYDLO[i] = { c, r, m, l };
/** Mars: okrągłe gondole po bokach — ta sama maszyna w innym pancerzu i z fioletową plazmą. */
export const WARIANT_GONDOLI_MARSA = Object.freeze({ ...WARIANT_TN, paleta: MARS, plazma: [0.62, 0.2, 1.15], zewn: [0.95, 0.36, 0.8], lampa: [3.4, 0.16, 0.06], tag: 'gondolaMarsa' });
/**
 * Poprzeczny silnik Marsa (`brylyLamel.js`). `fala`: części, które ruszają kolejno od środka do brzegów — `R.z` niesie wtedy postęp całego
 * ruchu, a część liczy swój z odległości od środka; `rzedem` — część o zawiasie w poprzek, jej płyty liczą odległość z numeru płyty.
 */
export const WARIANT_LAMELI = Object.freeze({
  paleta: MARS, plaski: true, plazma: [0.62, 0.2, 1.15], zewn: [0.95, 0.36, 0.8], lampa: [3.4, 0.16, 0.06], szew: [2.3, 0.85, 3.6], czolo: [15, 50], komora: [14, 34, 10, 20, 60, 78], szerokosc: [87, 93], tag: 'silnikLamelowy',
  fala: { lamela: CZESC_L.LAMELA, rzedem: CZESC_L.WARGA, zasieg: SL.zasiegFali, szer: SL.warga.szer },
  swiatla: ({ G, H, x, punkt, komorowy }) => ({
    komora: [24, 38, 52].map((xi) => komorowy(xi, 13)).reduce((a, b) => a.add(b)),
    // szczelna ściana lameli odcina komorę od rufy
    wylot: punkt(70, max(G.z, H.x).mul(1.5), 15).add(punkt(94, max(G.z.mul(1.2), H.x.mul(1.3)).mul(smoothstep(104, 108, x).mul(H.z).oneMinus()), 17)).add(punkt(132, G.z.mul(G.w.mul(0.6).add(1)).mul(1.1), 24)),
    zrodloZewn: [56, 50, 30, 36]
  })
});
/**
 * Silnik-skrzydło Marsa (`brylySkrzydla.js`, wersja D). Lampy to rozgrzane krawędzie ram: ta sama pomarańcz w ciągu i w hamowaniu (`stalaLampa`).
 * `okno` — oś poprzecznej komory plazmy: świeci na pierścienie i ościeże, a nie z osi wylotu.
 */
const wariantSkrzydla = (C, tag, szerokosc, naOkno, srodek) => Object.freeze({
  paleta: SKRZYDLO, plaski: true, plazma: [0.5, 0.16, 1.2], zewn: [0.62, 0.22, 1.05], lampa: [2.1, 0.4, 0.03], stalaLampa: true, szew: [1.0, 0.3, 2.3], czolo: [15, 60], komora: [0.1, 0.2, 500, 501, 502, 503], szerokosc, naOkno, srodek, tag,
  fala: { lamela: -1, rzedy: [[CZESC_S.LAMELA, C.krok], [CZESC_S.WARGA, C.warga.szer]], zasieg: C.zasiegFali }, okno: C.okno,
  swiatla: ({ G, H, x, punkt }) => ({
    komora: punkt(27, G.x.mul(0.5), 10),
    wylot: punkt(32, max(G.z, H.x.mul(0.8)).mul(1.3), 13).add(punkt(56, max(G.z.mul(0.9), H.x.mul(1.2)).mul(smoothstep(66, 69, x).mul(H.z).oneMinus()), 15)).add(punkt(76, G.z.mul(G.w.mul(0.6).add(1)).mul(1.1), 16)).add(punkt(108, G.z.mul(G.w.mul(0.6).add(1)).mul(0.8), 24)),
    zrodloZewn: [-6, 104, 60, 74]
  })
});
export const WARIANT_SKRZYDLA = wariantSkrzydla(SK, 'silnikSkrzydlo', [134, 140], [112, 84], [18, 44]);
/** Boczny silnik Olimpu: ten sam materiał, krótsze okno i wylot, szczelina bez zamkniętego środka. */
export const WARIANT_BOCZNY = wariantSkrzydla(SB, 'silnikBoczny', [56, 61], [50, 34], null);
/** Silnik ze szczękami — odłożony dla superkapitału Złomiarzy (promień liczy się od płaszczyzny środkowej). */
export const WARIANT_MARSA = Object.freeze({
  paleta: MARS, plaski: true, plazma: [0.62, 0.2, 1.15], zewn: [0.95, 0.36, 0.8], lampa: [3.4, 0.16, 0.06], czolo: [26, 56], komora: [24, 60, 18, 28, 74, 88],
  swiatla: ({ G, H, punkt, komorowy }) => ({
    komora: [34, 48, 62].map((xi) => komorowy(xi, 19)).reduce((a, b) => a.add(b)),
    wylot: punkt(88, max(G.z, H.x).mul(1.7), 22).add(punkt(110, max(G.z.mul(1.2), H.x.mul(1.5)), 28)).add(punkt(152, G.z.mul(G.w.mul(0.6).add(1)).add(H.x.mul(2.2)), 40)),
    zrodloZewn: [128, 92, 50, 58]
  })
});

export function uniformyGondoli() {
  const v4 = (n, nazwa) => uniformArray(Array.from({ length: n }, () => new THREE.Vector4()), 'vec4').setName(nazwa);
  return {
    ruch: v4(CZESCI, 'gondolaRuch'),        // [kąt w płaszczyźnie promienia, przesuw wzdłuż osi, obrót wokół własnej osi, wysuw przed obrotem (tłok)]
    zar: v4(STREF, 'gondolaZar'),           // x — temperatura strefy 0…1
    gaz: uniform(new THREE.Vector4()),      // komora, czoło rozruchu, ciąg, dopalacz
    gaz2: uniform(new THREE.Vector4()),     // ciąg wsteczny, droga płaszcza [j.], przesłony, kąt płatków
    fazy: uniform(new THREE.Vector4()),     // cewki, gaz, wsteczny, iglica [j.]
    zdejmij: uniform(0),                    // 1 — bez pancerza (podgląd wnętrza)
    bieg: uniform(new THREE.Vector4()),     // droga gazu, droga gazu wstecznego [j.], kop, drżenie jasności
    struga: uniform(new THREE.Vector4()),   // czoło i ogon strugi [j. za dyszą], płomień, kop hamowania
    para: uniform(0),                       // wyrzut pary z zamków
    hamuje: uniform(0),                     // barwa lampek
    moc: uniform(1)                         // jasność żaru i gazu (dostrojenie do dnia i nocy)
  };
}

/** Barwa żaru metalu dla temperatury 0…1: ciemna czerwień → pomarańcz → żółć → prawie biel. */
export const barwaZaru = (t) => { const a = max(t.sub(0.16), 0).mul(1.19), b = a.mul(a); return vec3(b.mul(a).mul(4.6), b.mul(b).mul(2.35), b.mul(b).mul(b).mul(a).mul(0.95)); };

export function materialGondoli(U, okrety, W = WARIANT_TN) {
  const barwy = PAL.map((p, i) => W.paleta?.[i] || p);
  const m = new THREE.MeshStandardNodeMaterial();
  m.name = W.fala ? 'okręt — silnik z lamelami' : W.plaski ? 'okręt — szeroki silnik' : 'okręt — gondola silnika';
  const cz = attribute('aCz', 'vec4'), st = attribute('aStan', 'vec4');
  const vP = varyingProperty('vec4', 'vGondP');      // x, r, (φ — sin i cos z położenia), część
  const vN = varyingProperty('vec2', 'vGondN');      // normalna: wzdłuż osi, od osi
  const vF = W.fala ? varyingProperty('float', 'vGondF') : null, vS = W.fala ? varyingProperty('float', 'vGondS') : null;      // postęp części w fali; część rusza falą

  const pozycja = Fn(() => {
    const c = cos(cz.y).toVar(), s = sin(cz.y).toVar(), R = U.ruch.element(int(cz.x.add(0.5))).toVar();
    const p = positionGeometry, n = normalGeometry;
    const q = vec3(p.x, p.z.mul(c).sub(p.y.mul(s)), p.y.mul(c).add(p.z.mul(s))).toVar();       // wzdłuż, po obwodzie, od osi
    const g = vec3(n.x, n.z.mul(c).sub(n.y.mul(s)), n.y.mul(c).add(n.z.mul(s))).toVar();
    if (W.fala) {
      const F = W.fala, rzedy = F.rzedy || [[F.rzedem, F.szer]], maska = rzedy.map(([nr]) => step(abs(cz.x.sub(nr)), 0.5)), wRzedzie = maska.reduce((a, b) => a.add(b)).toVar(), szer = rzedy.map(([, w], i) => maska[i].mul(w - 1)).reduce((a, b) => a.add(b)).add(1).toVar(), wFali = max(step(abs(cz.x.sub(F.lamela)), 0.5), wRzedzie).toVar();
      const odl = mix(cz.w, floor(abs(q.y).div(szer)).add(0.5).mul(szer), wRzedzie).div(F.zasieg).clamp(0, 1), p0 = R.z.mul(1 + FALA).sub(odl.mul(FALA)).clamp(0, 1).toVar(), postep = p0.mul(p0).mul(float(3).sub(p0.mul(2))).toVar();
      vF.assign(mix(float(1), postep, wFali)); vS.assign(wFali);
      R.x.mulAssign(vF); R.z.mulAssign(wFali.oneMinus());
    }
    const ca = cos(R.x).toVar(), sa = sin(R.x).toVar(), dx = q.x.add(R.w).sub(cz.z).toVar(), dr = q.z.sub(cz.w).toVar();
    q.assign(vec3(cz.z.add(dx.mul(ca)).add(dr.mul(sa)), q.y, cz.w.sub(dx.mul(sa)).add(dr.mul(ca))));
    g.assign(vec3(g.x.mul(ca).add(g.z.mul(sa)), g.y, g.z.mul(ca).sub(g.x.mul(sa))));
    const cw = cos(R.z).toVar(), sw = sin(R.z).toVar(), h = q.z.sub(cz.w).toVar();
    q.assign(vec3(q.x.add(R.y), q.y.mul(cw).sub(h.mul(sw)), cz.w.add(q.y.mul(sw)).add(h.mul(cw))));
    g.assign(vec3(g.x, g.y.mul(cw).sub(g.z.mul(sw)), g.y.mul(sw).add(g.z.mul(cw))));
    const P = vec3(q.x, q.z.mul(c).sub(q.y.mul(s)), q.z.mul(s).add(q.y.mul(c))).toVar(), N = vec3(g.x, g.z.mul(c).sub(g.y.mul(s)), g.z.mul(s).add(g.y.mul(c))).toVar();
    normalLocal.assign(N);
    const r = sqrt(P.y.mul(P.y).add(P.z.mul(P.z))).toVar();
    if (W.plaski) { vP.assign(vec4(P.x, abs(P.y), P.y, P.z)); vN.assign(vec2(N.x, N.y.mul(P.y).div(max(abs(P.y), 0.01)))); }
    else { vP.assign(vec4(P.x, r, P.y, P.z)); vN.assign(vec2(N.x, N.y.mul(P.y).add(N.z.mul(P.z)).div(max(r, 0.01)))); }
    return P;
  })();
  m.positionNode = pozycja;

  const kod = varyingProperty('vec4', 'vGondStan');
  m.positionNode = Fn(() => { const p = pozycja; kod.assign(st); return p; })();
  const kolory = uniformArray(barwy.map((p) => new THREE.Color(p.c)), 'color').setName('gondolaBarwy');
  const pbr = uniformArray(barwy.map((p) => new THREE.Vector4(p.r, p.m, p.l, 0)), 'vec4').setName('gondolaPbr');
  const obudowa = step(16, kod.x), nrF = kod.x.sub(obudowa.mul(32)), nr = int(clamp(nrF.add(0.5), 0, PAL.length - 1)), B = pbr.element(nr);
  const jest = (i) => step(abs(nrF.sub(i)), 0.5);

  // --- faktura: podział blach, nierówność farby, przebarwienia od temperatury
  const u = uv(), aa = fwidth(u.x).add(fwidth(u.y)).mul(0.6).add(1e-4), blisko = smoothstep(0.25, 1.1, aa).oneMinus();
  const kom = vec2(u.x.div(15.5), u.y.div(11.8)), kl = floor(kom), f = fract(kom), hasz = (a, b) => fract(sin(dot(kl, vec2(a, b))).mul(43758.5453)), los = hasz(12.9898, 78.233);
  const pole = f.sub(0.5).abs().sub(0.5).negate().mul(vec2(15.5, 11.8)), kreska = (q) => smoothstep(0.02, aa.mul(1.2).add(0.075), q).oneMinus();
  // krótkie nacięcia i luki w środku pól: co trzecie pole ma swój prostokątny luk
  const wl = f.sub(vec2(0.5, 0.5)).abs().sub(vec2(0.24, 0.27)).mul(vec2(15.5, 11.8)), luk = kreska(max(wl.x, wl.y).abs()).mul(step(0.68, los)).mul(jest(M.PANCERZ));
  const linia = max(max(kreska(pole.x).mul(max(step(0.4, hasz(39.3468, 11.135)), jest(M.CERAMIKA))), kreska(pole.y).mul(max(step(0.62, hasz(73.156, 52.235)), jest(M.CERAMIKA)))), luk).mul(blisko).mul(B.z);
  const pg = positionGeometry, plama = szum3(pg.mul(0.075)), drobny = szum3(pg.mul(vec3(0.35, 1.3, 1.3))), rysy = szum3(pg.mul(vec3(0.5, 4.5, 4.5))).mul(smoothstep(0.1, 0.5, aa).oneMinus());
  const k = kod.z, nalot = clamp(k.mul(1.3).sub(0.16).add(plama.mul(0.1)), 0, 1.2);
  const tecza = mix(mix(vec3(1.0, 0.9, 0.72), vec3(1.05, 0.68, 0.34), smoothstep(0.08, 0.3, nalot)), mix(vec3(0.62, 0.36, 0.62), vec3(0.34, 0.5, 0.92), smoothstep(0.52, 0.72, nalot)), smoothstep(0.34, 0.54, nalot));
  const przebarwienie = mix(vec3(1), mix(tecza, vec3(0.42, 0.4, 0.4), smoothstep(0.8, 1.05, nalot)), jest(M.ZARO).mul(0.6).add(jest(M.STAL).mul(0.35)).mul(smoothstep(0.0, 0.14, nalot)));
  const brud = smoothstep(0.12, 0.55, kod.w).oneMinus().mul(plama.mul(0.35).add(0.65)).mul(0.5);
  const gwint = sin(u.x.mul(2.85).add(u.y.mul(0.588))).mul(blisko);
  m.colorNode = kolory.element(nr).mul(los.sub(0.5).mul(0.09).mul(B.z).add(1)).mul(plama.mul(0.05).add(drobny.mul(0.01)).add(1)).mul(przebarwienie)
    .mul(linia.mul(0.62).oneMinus()).mul(brud.oneMinus()).mul(mix(1, gwint.mul(0.4).add(0.6), jest(M.GWINT))).max(0);
  m.roughnessNode = clamp(B.x.add(plama.mul(0.04)).add(rysy.mul(0.025)).add(linia.mul(0.2)).add(brud.mul(0.3)), 0.08, 1);
  m.metalnessNode = B.y;
  m.aoNode = mix(1, kod.w, 0.95);

  // --- żar strefy
  const T = U.zar.element(int(kod.y.add(0.5))).x, ciep = T.mul(sqrt(max(k, 0))).mul(plama.mul(0.09).add(drobny.mul(0.015)).add(1)).mul(jest(M.CERAMIKA).mul(0.1).add(1)).mul(linia.mul(0.35).oneMinus());
  const zar = barwaZaru(ciep).mul(U.moc), zimne = smoothstep(0.2, 0.55, ciep).mul(-0.92).add(1);

  // --- światło plazmy: kilka punktów na osi oświetla to, co jest do niej zwrócone; gaz wsteczny świeci na obudowę z zewnątrz
  const x = vP.x, r = vP.y, G = U.gaz, H = U.gaz2;
  const punkt = (xi, moc, zas) => { const dx = float(xi).sub(x), l2 = dx.mul(dx).add(r.mul(r)), l = sqrt(l2).add(0.5); return max(dx.mul(vN.x).sub(r.mul(vN.y)).div(l).add(0.06), 0).mul(moc).div(l2.div(zas * zas).add(0.35)); };
  const puls = (xi) => cos(float(xi).div(27).sub(U.fazy.x).mul(6.2832)).mul(0.28).add(0.9), wysokosc = (xi) => smoothstep(0, 0.12, G.y.sub((xi - W.czolo[0]) / W.czolo[1]));
  const komorowy = (xi, zas) => punkt(xi, G.x.mul(puls(xi)).mul(wysokosc(xi)), zas), { komora, wylot, zrodloZewn: E } = W.swiatla({ G, H, x, punkt, komorowy });
  const ox = float(E[0]).sub(x), or = float(E[1]).sub(r), ol = sqrt(ox.mul(ox).add(or.mul(or))).add(1);
  const zewn = max(ox.mul(vN.x).add(or.mul(vN.y)).div(ol).add(0.15), 0).mul(H.x).mul(exp(ol.mul(-0.028))).mul(1.5).mul(smoothstep(E[2], E[3], r)).mul(W.srodek ? max(smoothstep(...W.srodek, abs(vP.w)), step(vP.z, 0)) : 1);      // zamknięty środek szczeliny nie świeci na czoło
  // płaski silnik: burty stoją za końcem kanału i plazma na nie nie świeci
  const wSzerokosci = W.plaski ? smoothstep(...(W.szerokosc || [119, 126]), abs(vP.w)).oneMinus() : float(1);
  // komora w oknie: długa rura plazmy świeci na to, co ją otacza
  let zOkna = null;
  if (W.okno) { const ex = float(W.okno.x).sub(x), ey = float(W.okno.y).sub(vP.z), el = sqrt(ex.mul(ex).add(ey.mul(ey))).add(0.5), ny = vN.y.mul(step(0, vP.z).mul(2).sub(1)); zOkna = max(ex.mul(vN.x).add(ey.mul(ny)).div(el).add(0.12), 0).mul(G.x).mul(cos(abs(vP.w).div(27).sub(U.fazy.x).mul(6.2832)).mul(0.22).add(0.9)).mul(smoothstep(...W.naOkno, abs(vP.w))).mul(exp(el.sub(8).max(0).mul(-0.075))).mul(1.25); }
  const odPlazmy = vec3(...W.plazma).mul((zOkna ? komora.add(zOkna) : komora).mul(0.8).add(wylot.mul(0.42).mul(U.bieg.z.mul(1.2).add(U.bieg.w.mul(0.12)).add(1)))).mul(wSzerokosci).add(vec3(...W.zewn).mul(zewn).mul(0.55));
  // światło odbite w komorze: plazma i rozgrzane obręcze rozjaśniają też te boki cewek, które się od nich odwracają
  const Kq = W.komora, wKomorze = smoothstep(Kq[0], Kq[1], r).oneMinus().mul(smoothstep(Kq[2], Kq[3], x)).mul(smoothstep(Kq[4], Kq[5], x).oneMinus()), odbite = vec3(...W.plazma).mul(0.55).mul(G.x).add(vec3(1.0, 0.42, 0.13).mul(U.zar.element(1).x.pow(2)).mul(1.1)).mul(wKomorze).mul(wSzerokosci).mul(kod.w.mul(0.7).add(0.3));
  const odbija = kolory.element(nr).mul(0.75).add(B.y.mul(0.14));
  // szew ściany: zapala się za falą, gdy lamela siada na miejscu
  const zwykla = W.stalaLampa ? vec3(...W.lampa).mul(max(G.z, H.x).mul(0.6).add(0.45)) : mix(vec3(...W.lampa), vec3(3.2, 1.25, 0.12), U.hamuje), barwaLampy = W.fala ? mix(zwykla, vec3(...W.szew).mul(smoothstep(0.7, 1, vF).mul(H.x.mul(0.7).add(0.5)).add(G.z.mul(0.1)).add(0.05)), vS) : zwykla;
  const lampa = barwaLampy.mul(jest(M.LAMPA)).mul(smoothstep(0, 0.2, G.y)).mul(cos(U.fazy.x.mul(6.2832).sub(x.mul(0.23))).mul(0.35).add(1));
  m.emissiveNode = zar.add(odbite.mul(kolory.element(nr)).mul(zimne)).add(odPlazmy.mul(odbija).mul(zimne).mul(U.moc).mul(kod.w.mul(0.5).add(0.5))).add(lampa).max(0).min(30);

  m.maskNode = obudowa.mul(U.zdejmij).lessThan(0.5);
  if (okrety) {
    zastosujSwiatloKadluba(m, { tag: W.tag || (W.plaski ? 'szerokiSilnik' : 'gondola'), maskaKrawedzi: float(0.2) });      // sufit połysku Słońca: złote okucia nie mają świecić jak lampy
    m.envMap = okrety.envMapNowy || okrety.envMap;
    m.envMapRotation = okrety.obrotOtoczenia;
  }
  return widokWAtmosferze(m);
}
