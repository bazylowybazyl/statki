// PLUSK — woda w powietrzu: kurtyna wyrzucona z brzegu leja, słup ze środka, krople i mgiełka. Wszystko ze WZORU, bez stanu na
// karcie: każdy punkt kurtyny to porcja wody wyrzucona w chwili s, która od tego czasu leci swobodnie (rzut z oporem
// powietrza). Korona sama rośnie, rozchyla się i opada, a dół odrywa się od wody, gdy lej przestaje wyrzucać.
//
// DANE MIEJSCA (bufor, `MIEJSCE_F` liczb, układ miejsca: xy poziomo, z w górę, metry):
//   0 położenie, czas od uderzenia        1 promień leja, wysokość korony, wysokość słupa, ciążenie
//   2 pochylenie xy, ziarno, krycie       3 palce, opóźnienie słupa, rozwarcie słupa, udział wody słodkiej
//   4 wydłużenie xy (burta), zmętnienie dnem, para
//   5 prędkość korony i słupa [m/s], opór powietrza [1/s], połowa lotu korony [s]     6 połowa lotu słupa [s], siła leja, przechył xy
// PRZECHYŁ (strzał ze skosa) — ile drogi w bok na metr drogi w górę dostaje porcja słupa przy wyrzucie. Dalej leci swobodnie, więc
// słup nie jest pochyloną rurą, tylko wygina się w łuk z biegiem pocisku; korona bierze połowę. POCHYLENIE to nierówność korony.
// Duże miejsca stoją w buforze od początku, drobne od końca: te same grafy, dwie gęstości siatki (atrybut `miejsce`).
import * as THREE from 'three/webgpu';
import { Discard, Fn, If, abs, attribute, clamp, cos, cross, dot, exp, float, floor, fract, int, length, max, min, mix, modelViewMatrix, cameraProjectionMatrix, normalize, positionGeometry,
  select, sin, smoothstep, sqrt, texture3D, varyingProperty, vec2, vec3, vec4 } from 'three/tsl';
import { fxNoise } from '../fx/noise.js';
import { obloczki } from '../tsl/obloczki.js';
import { widokWAtmosferze } from '../okretySzkielet/atmosfera.js';
import { glebiaLeja, nierownyObrys } from './tafla.js';

export const MIEJSCE_F = 28;
const TAU = 2 * Math.PI;
const odw = x => float(1).sub(x);
const zf = x => float(x).toVar(), z2 = x => vec2(x).toVar(), z3 = x => vec3(x).toVar(), z4 = x => vec4(x).toVar();
const losuj = (a, b) => fract(sin(a.mul(12.9898).add(b.mul(78.233))).mul(43758.5453));

/** Pola miejsca z bufora. */
function miejsce(bufor, i) {
  const k = i.mul(MIEJSCE_F / 4), e = n => z4(bufor.element(k.add(n)));
  const a = e(0), b = e(1), c = e(2), d = e(3), f = e(4), h = e(5), j = e(6);
  const burta = zf(smoothstep(1, 40, length(f.xy)).mul(select(dot(j.zw, j.zw).greaterThan(1e-6), 0, 1)));
  // Woda wyrzucona kadłubem (nie strzałem): ściana setek metrów to już sam pył wodny, bez błony i bez połysku.
  // Opór ponad 0,5 mają tylko pluski kadłuba (`pluski.js`), więc nawet zlana salwa strzałów wygląda po staremu.
  const ogrom = zf(max(smoothstep(110, 200, b.x), burta.mul(smoothstep(45, 95, b.x))).mul(select(h.z.greaterThan(0.5), 1, 0)));
  return { ogrom, P: a.xyz, t: a.w, r: b.x, Hk: max(b.y, 0.5), Hs: max(b.z, 0.5), g: b.w, k: c.xy, ziarno: c.z, krycie: c.w, palce: d.x, opoznienie: d.y, rozwarcie: d.z, slodka: d.w,
    // Wielka woda (i każda ściana odrzucona burtą) jest biała od pęcherzy i szybko rozpada się w pył; przezroczysty płat tej
    // wielkości wygląda jak lód.
    // Bruzda po strzale ze skosa też ma wydłużenie, ale to nie burta: zostaje przy wielkości z promienia.
    wielki: zf(max(max(smoothstep(45, 130, b.x), burta.mul(0.85)), ogrom)),
    os: f.xy, dno: f.z, para: f.w, Vk: h.x, Vs: h.y, kd: h.z, lotK: h.w, lotS: j.x, sila: j.y, przechyl: j.zw,
    // 0 — z góry albo burta okrętu, 1 — od mniej więcej 45°
    skos: zf(length(j.zw).mul(4.5).min(1)) };
}
/** Rzut z oporem k [1/s] po czasie a: droga w poziomie na jednostkę prędkości, wysokość od prędkości pionowej. */
const droga = (a, k) => odw(exp(a.mul(k).negate())).div(k);
const wzlot = (vz, a, g, k, e) => vz.add(g.div(k)).mul(e).sub(g.mul(a).div(k));

/**
 * Porcja wody wyrzucona w chwili s (udział w = s / Ts) pod kątem th. Korona i słup to ta sama kurtyna, różni je kąt i wysokość:
 * słup jest wąski, a jego wierzch rozpada się na nierówne iglice zamiast kończyć się płaskim deklem.
 */
function wyrzut(M, th, w, slup, szum = null) {
  const u = z2(vec2(cos(th), sin(th))), zi = M.ziarno.add(slup.mul(2.7));
  const a2 = th.mul(2).add(zi), a3 = th.mul(3).add(zi.mul(2.3)), a5 = th.mul(5).sub(zi.mul(1.7));
  // Skręt rozstawu palców z dodatnią pochodną, inaczej palec zawija się na siebie.
  const pal = zf(0), rowno = zf(th.add(sin(a2).mul(0.16)).add(sin(a3).mul(0.07)).add(sin(a5).mul(0.024)));
  for (const [mnoz, waga, faza] of [[1, 0.62, 0], [2, 0.38, 1.9]]) {
    const ile = M.palce.mul(mnoz).add(slup.mul(-2 * mnoz)), ps = zf(rowno.mul(ile).add(faza)), nr = floor(ps.add(Math.PI).div(TAU));
    const los = losuj(nr.sub(floor(nr.div(ile)).mul(ile)).add(faza), zi), cc = cos(ps).mul(0.5).add(0.5);
    pal.addAssign(mix(cc.mul(cc), cc, slup).mul(los.mul(0.75).add(0.25)).mul(waga));
  }
  // Każda porcja wody leci odrobinę inaczej: błona faluje i ma grudki, zamiast być gładką skorupą. Szum rzadszy niż siatka —
  // gęstszy robił z wody ostre, lodowe kryształy.
  const los = szum ? szum(vec3(u.mul(mix(float(0.26), float(0.14), slup)), w.mul(0.42).add(zi.mul(0.37)))).toVar() : null;
  const wielki = M.wielki;
  const strona = zf(max(dot(u, M.k).mul(slup.mul(-0.7).add(1)).add(1), 0));
  const V = zf(mix(M.Vk, M.Vs, slup)), swiezy = odw(w);
  // Ostatnie porcje słupa ledwo wychodzą z wody: gasnąca fontanna zostaje przy tafli, zamiast oderwać się od niej równym dołem.
  const gasnie = odw(smoothstep(0.80, 1.0, w).mul(0.92).mul(slup));
  const vz = zf(V.mul(odw(w.mul(0.74))).mul(gasnie).mul(mix(float(1), pal.mul(0.72).add(0.50), swiezy.mul(swiezy.add(0.6)).min(1))).mul(mix(float(0.42), float(1), min(strona, 1.25))).mul(los ? los.x.sub(0.5).mul(0.75).add(1) : 1));
  const vr = zf(V.mul(mix(w.mul(0.12).add(0.25), M.rozwarcie.mul(odw(pal.mul(0.55))), slup)).mul(strona.mul(0.75).add(0.25)).mul(pal.mul(0.25).add(0.88)).mul(los ? los.y.sub(0.5).mul(mix(float(1.9), float(0.8), max(wielki, M.skos))).add(1) : 1));
  const nierowno = nierownyObrys(th, zi);
  const R = zf(M.r.mul(mix(sqrt(max(w, 0)).mul(0.58).add(0.42), w.mul(0.20).add(0.13), slup)).mul(nierowno));
  return { u, vz, vr, R, pal, strona, V, Ts: mix(M.lotK.mul(0.30), M.lotS.mul(0.45), slup) };
}

function siatkaMiejsc(NT, NQ, ile, odKonca, maks) {
  const g = new THREE.InstancedBufferGeometry(), pos = [], ix = [], n = [];
  for (let q = 0; q <= NQ; q++) for (let t = 0; t <= NT; t++) pos.push(t / NT, 1 - Math.pow(1 - q / NQ, 1.5), 0);
  for (let q = 0; q < NQ; q++) for (let t = 0; t < NT; t++) { const a = q * (NT + 1) + t, b = a + 1, c = a + NT + 1, d = c + 1; ix.push(a, b, d, a, d, c); }
  // Ściana dalsza, słup, ściana bliższa — przezroczyste w dobrej kolejności bez sortowania trójkątów.
  for (let i = 0; i < ile; i++) for (let c = 0; c < 3; c++) n.push(odKonca ? maks - 1 - i : i, c);
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(ix);
  g.setAttribute('miejsce', new THREE.InstancedBufferAttribute(new Float32Array(n), 2));
  return gotowa(g);
}
function kwadraty(naMiejsce, ile, odKonca, maks) {
  const g = new THREE.InstancedBufferGeometry(), n = [];
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  for (let i = 0; i < ile; i++) for (let c = 0; c < naMiejsce; c++) n.push(odKonca ? maks - 1 - i : i, (c + 0.5) / naMiejsce);
  g.setAttribute('miejsce', new THREE.InstancedBufferAttribute(new Float32Array(n), 2));
  return gotowa(g);
}
function gotowa(g) { g.instanceCount = 0; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9); return g; }

function material(nazwa) {
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, forceSinglePass: true });
  m.name = nazwa;
  return m;
}

/**
 * Grafy raz na moduł gry. `bufor` — dane miejsc, `U` — uniformy: `slonce` (kierunek w osiach miejsca), `swiatlo` (jasność dnia),
 * `oko` (w osiach miejsca), `wiatr` xy, `pxK` (px na radian · …), `barwy` — woda planety.
 */
export function brylyPlusku({ bufor, U, barwy, duze, drobne, maks }) {
  const v = (t, n) => varyingProperty(t, n);
  const SZ = texture3D(fxNoise.noise3D(), vec3(0));
  const szum = q => z4(SZ.sample(q).level(0));
  const nr = () => attribute('miejsce', 'vec2');
  const naEkran = P => { const p = modelViewMatrix.mul(vec4(P, 1)).toVar(); v('vec3', 'vPlWidok').assign(p.xyz); return cameraProjectionMatrix.mul(p); };
  const morze = vec3(...barwy.plytka), gleb = vec3(...barwy.glebia), rzeka = vec3(...barwy.rzeka), mul = vec3(...barwy.dno);

  /** Światło wody w powietrzu: piana (biel rozproszona) i cienka błona (odbicie nieba, przebłysk Słońca, barwa wody). */
  function woda({ n, V, piana, slodka, dno, wys, pyl = float(0) }) {
    const S = U.slonce, ns = zf(dot(n, S)), nv = zf(abs(dot(n, V)));
    const pod = zf(max(dot(V.negate(), S), 0));                         // Słońce za wodą
    const niebo = z3(mix(vec3(0.20, 0.30, 0.42), vec3(0.40, 0.60, 0.88), n.z.mul(0.5).add(0.5)));
    const cieply = vec3(1.10, 1.02, 0.92);
    const biel = z3(cieply.mul(mix(ns.mul(0.5).add(0.5).pow2(), ns.mul(0.22).add(0.62), pyl).mul(0.98).add(pod.pow(3).mul(0.5))).mul(0.92).add(niebo.mul(0.46)).mul(mix(float(0.66), float(1), wys)));
    const wlasna = z3(mix(mix(gleb, morze, 0.62), rzeka, slodka).mul(1.75).add(vec3(0.030, 0.072, 0.115)));
    const fres = zf(odw(nv).pow(4).mul(0.85).add(0.05));
    const h = normalize(S.add(V)), blysk = max(dot(n, h), 0).pow(220).mul(6.5);
    const blona = z3(wlasna.mul(ns.mul(0.35).add(0.75).add(pod.pow(4).mul(2.4))).mul(odw(fres)).add(niebo.mul(fres).mul(1.25)).add(cieply.mul(blysk)));
    const kol = mix(blona, biel, piana);
    return mix(kol, kol.mul(mul).mul(1.5), dno.mul(0.62)).mul(U.swiatlo);
  }

  // ------------------------------------------------------------------ kurtyna i słup
  const matKurtyny = material('plusk: kurtyna i słup');
  matKurtyny.vertexNode = Fn(() => {
    const kto = nr(), M = miejsce(bufor, int(kto.x)), slup = zf(select(kto.y.equal(1), 1, 0));
    const poz = z3(vec3(0)), dP = z3(vec3(0)), dQ = z3(vec3(0)), info = z4(vec4(0)), u0 = z2(vec2(0));
    const kd = M.kd, tj = zf(max(M.t.sub(M.opoznienie.mul(slup)), 0));
    const kurtyna = (th, q) => {
      const Ts = zf(mix(M.lotK.mul(0.30), M.lotS.mul(0.45), slup));
      const s = zf(odw(q).mul(min(tj, Ts))), w = zf(s.div(Ts)), a = zf(max(tj.sub(s), 0)), W = wyrzut(M, th, w, slup, szum), e = zf(droga(a, kd));
      const wzdluz = M.os.mul(clamp(dot(W.u, normalize(M.os.add(1e-4))), -1, 1)).mul(odw(slup));
      return { p: vec3(W.u.mul(W.R.add(W.vr.mul(e))).add(wzdluz).add(M.k.mul(W.vr).mul(0.35).mul(odw(slup)).add(M.przechyl.mul(W.vz).mul(mix(float(0.5), float(1), slup))).mul(e)), wzlot(W.vz, a, M.g, kd, e)), a, w, W };
    };
    const th = zf(positionGeometry.x.mul(TAU)), q = zf(positionGeometry.y), eT = 0.02, eQ = 0.02;
    const qa = zf(max(q.sub(eQ), 0)), qb = zf(min(q.add(eQ), 1)), S = kurtyna(th, q);
    const lot = zf(mix(M.lotK, M.lotS, slup)), zycie = zf(select(mix(M.Hk, M.Hs, slup).greaterThan(1).and(tj.greaterThan(0.005)), mix(S.W.strona.min(1), 1, slup), 0));
    poz.assign(S.p);
    // Słup wychodzi z dna leja, nie z poziomu lustra nad nim; wyżej tor porcji wody zostaje bez zmian.
    poz.z.subAssign(min(max(glebiaLeja(M.t.sub(S.a), M.r, M.g, M.sila), 0), M.r.mul(0.42)).mul(exp(S.a.mul(-2.6))).mul(slup));
    // Wiek pyłu liczy się od własnego lotu porcji: woda, która opada, jest już mgłą i nie kończy się na lustrze równym brzegiem.
    info.assign(vec4(q, S.a.div(lot).mul(mix(float(1), S.W.V.div(max(S.W.vz, S.W.V.mul(0.2))), M.ogrom.mul(odw(slup)))), S.w, S.W.pal));
    dP.assign(kurtyna(th.add(eT), q).p.sub(S.p)); dQ.assign(kurtyna(th, qb).p.sub(kurtyna(th, qa).p));
    u0.assign(vec2(cos(th), sin(th)));
    const cr = z3(cross(dP, dQ)), P = z3(M.P.add(poz).add(vec3(U.wiatr.mul(S.a).mul(0.25), 0)));
    v('vec3', 'vPlN').assign(cr.div(max(length(cr), 1e-5)));
    v('vec3', 'vPlP').assign(P);
    v('vec4', 'vPlI').assign(info);
    v('vec4', 'vPlU').assign(vec4(u0, kto.y, M.ziarno));
    v('vec4', 'vPlM').assign(vec4(M.krycie.mul(zycie), M.slodka, M.dno, poz.z.div(max(mix(M.Hk, M.Hs, slup), 1))));
    // Trzecia: 0…1 wielkość wody, 1…2 pył wodny spod kadłuba. Czwarta liczba: słup — garb wody po zapadnięciu leja (od niego liczy się podstawa), korona — jak bardzo to przód po skosie.
    // Przód korony po strzale ze skosa jest rozciągnięty: rwie się w pianę i pył jak wielka woda, inaczej gniecie się w ostre płaty.
    const przod = M.skos.mul(smoothstep(0.85, 1.35, S.W.strona)).mul(odw(slup));
    v('vec4', 'vPlR').assign(vec4(M.r, poz.z, max(M.wielki, przod).add(M.ogrom), mix(przod, max(glebiaLeja(M.t, M.r, M.g, M.sila).negate(), 0), slup)));
    return naEkran(select(zycie.greaterThan(0.001), P, vec3(0, 0, -1e6)));
  })();
  matKurtyny.fragmentNode = Fn(() => {
    const I = z4(v('vec4', 'vPlI')), D = z4(v('vec4', 'vPlU')), M = z4(v('vec4', 'vPlM')), P = z3(v('vec3', 'vPlP')), R = z4(v('vec4', 'vPlR')), wielki = zf(R.z.min(1)), pyl = zf(max(R.z.sub(1), 0));
    const V = z3(normalize(U.oko.sub(P))), n0 = z3(normalize(v('vec3', 'vPlN'))), slup = zf(select(abs(D.z.sub(1)).lessThan(0.5), 1, 0)), q = I.x, wiek = I.y, w = I.z;
    // Zewnętrzna strona: normalna od osi. Ściana dalsza pokazuje wnętrze korony, bliższa — zewnętrze.
    const nz = z3(n0.mul(select(dot(n0.xy, D.xy).lessThan(0), -1, 1))), przod = dot(nz, V);
    Discard(slup.lessThan(0.5).and(select(D.z.lessThan(0.5), przod.greaterThan(0), przod.lessThanEqual(0))));
    Discard(R.y.lessThan(mix(float(-2), R.x.mul(-0.30), slup)));
    // Szum przyczepiony do porcji wody (kąt, chwila wyrzutu), więc płynie razem z nią; rozciągnięty wzdłuż lotu w smugi.
    // W pyle spod kadłuba smugi są krótkie: długie na setki metrów wyglądały jak uczesane włosy.
    const skala = mix(clamp(R.x.div(30), 0.7, 5), clamp(R.x.div(24), 4, 9), pyl).mul(mix(float(1), float(0.55), slup)).toVar();
    const q1 = vec3(D.xy.mul(0.36).mul(skala), w.mul(0.30).add(D.w)), q2 = vec3(D.xy.mul(1.25).mul(skala), w.mul(0.62).mul(wielki.mul(0.9).add(1)).mul(pyl.mul(6).add(1)).add(D.w.mul(2.7))), q3 = vec3(D.xy.mul(4.3).mul(skala), w.mul(1.7).mul(wielki.mul(1.4).add(1)).mul(pyl.mul(9).add(1)).sub(D.w));
    const a = szum(q1), b = szum(q2), c = szum(q3), gr = zf(a.x.mul(mix(float(0.34), float(0.24), pyl)).add(b.x.mul(mix(float(0.38), float(0.34), pyl))).add(c.x.mul(mix(float(0.28), float(0.42), pyl))));
    const n = z3(normalize(nz.add(vec3(b.y.sub(0.5), c.y.sub(0.5), c.x.sub(0.5)).mul(mix(mix(float(1.3), float(1.9), slup), float(0.9), pyl)))));
    // Błona rozciąga się i rwie od góry i między palcami; na końcu zostają strzępy, które opadają.
    const prog = zf(smoothstep(0.02, 1.55, wiek).mul(0.44).add(q.mul(q).mul(mix(float(0.20), float(0.30), slup))).add(mix(float(0.24), float(0.17), slup)).sub(I.w.mul(0.20)).add(wielki.mul(smoothstep(0.20, 1.05, wiek)).mul(0.44)).add(R.w.mul(odw(slup)).mul(smoothstep(0.12, 0.65, wiek)).mul(0.80)).add(pyl.mul(smoothstep(0.03, 0.50, wiek).mul(0.40))));
    const cale = zf(smoothstep(prog, prog.add(mix(mix(float(0.24), float(0.36), slup), float(0.62), pyl)), gr));
    // Z boku widać rozpylony brzeg, nie krawędź rury.
    const brzeg = zf(mix(float(1), smoothstep(0.0, 0.55, abs(przod).add(gr.sub(0.5).mul(0.9))), slup.mul(0.95).add(odw(slup).mul(pyl.mul(0.65).add(0.35)))));
    // Wierzch rozchodzi się w pióra, nigdy nie jest równą krawędzią.
    const koniec = zf(odw(smoothstep(mix(float(1.70), float(0.95), wielki), mix(float(2.35), float(1.65), wielki), wiek)).mul(smoothstep(0.0, mix(float(0.20), float(0.55), wielki).add(pyl.mul(0.35)), odw(q).add(gr.sub(0.46).mul(0.42)))));
    const piana = zf(clamp(mix(smoothstep(0.46, 0.80, gr.add(wiek.mul(0.16)).add(q.mul(q).mul(0.22)).add(wielki.mul(0.27)).sub(0.03)), smoothstep(0.10, 0.70, gr.add(wiek.mul(0.35))), slup), 0, 1));
    const gesto = mix(mix(float(0.26), float(0.80), piana), mix(float(0.40), float(0.88), piana), slup);
    // Podstawa słupa rozpływa się w pianie, zanim zasłoni ją bliższy wał leja — jego brzeg uciąłby ją równą kreską.
    const strzep = gr.sub(0.5), wLeju = smoothstep(R.x.mul(-0.06), R.x.mul(0.30), R.y.sub(R.w).add(strzep.mul(R.x).mul(0.40)));
    // Ściana pyłu wyrasta z piany: stopa rozchodzi się w strzępy, bo równa krawędź na wodzie wygląda jak brzeg kry.
    const spod = mix(mix(smoothstep(-2, 1.5, R.y), smoothstep(0, R.x.mul(0.34), R.y.add(strzep.mul(R.x).mul(0.5))), pyl), wLeju, slup);
    const alfa = zf(M.x.mul(cale).mul(brzeg).mul(koniec).mul(gesto).mul(spod).mul(smoothstep(0, 0.05, wiek.add(w.mul(0.2)))));
    Discard(alfa.lessThan(0.004));
    return vec4(woda({ n, V, pyl, piana: max(piana, pyl.mul(0.9)), slodka: M.y, dno: M.z.mul(odw(clamp(M.w, 0, 1).mul(0.7))), wys: clamp(M.w.mul(0.8).add(0.35), 0, 1) }), alfa);
  })();
  widokWAtmosferze(matKurtyny, false, v('vec3', 'vPlWidok'));

  // ------------------------------------------------------------------ krople
  const matKropli = material('plusk: krople');
  matKropli.vertexNode = Fn(() => {
    const kto = nr(), i = int(kto.x), M = miejsce(bufor, i), n = kto.y.mul(977.3).add(kto.x.mul(3.17));
    const h1 = zf(losuj(n, M.ziarno)), h2 = zf(losuj(n.add(1.7), M.ziarno)), h3 = zf(losuj(n.add(4.3), M.ziarno)), h4 = zf(losuj(n.add(9.1), M.ziarno)), h5 = zf(losuj(n.add(13.7), M.ziarno));
    const zeSlupa = kto.y.greaterThan(M.Hk.div(M.Hk.add(M.Hs.mul(0.55))));
    const p0 = z3(vec3(0)), vel = z3(vec3(0)), a = zf(0), kd = zf(M.kd.mul(mix(float(0.45), float(1.35), h4)));
    If(zeSlupa, () => {
      const V = M.Vs, Ts = M.lotS.mul(0.45), s = h2.mul(h2).mul(Ts), kat = h1.mul(TAU);
      a.assign(M.t.sub(M.opoznienie).sub(s));
      const bok = V.mul(M.rozwarcie.mul(1.25).add(0.05)).mul(h3.sqrt());
      const vz = V.mul(odw(h2.mul(0.72))).mul(h4.mul(0.22).add(0.88)).toVar();
      vel.assign(vec3(vec2(cos(kat), sin(kat)).mul(bok).add(M.przechyl.mul(vz)), vz));
      p0.assign(vec3(vec2(cos(kat), sin(kat)).mul(M.r).mul(0.22), 0));
    }).Else(() => {
      const kat = h1.mul(TAU), w = zf(h2.mul(h2).mul(0.85)), W = wyrzut(M, kat, w, float(0));
      a.assign(M.t.sub(w.mul(W.Ts)));
      vel.assign(vec3(W.u.mul(W.vr).mul(h3.mul(0.65).add(0.80)).add(M.k.mul(W.vr).mul(0.35)).add(M.przechyl.mul(W.vz).mul(h3.mul(0.6).add(0.4))), W.vz.mul(h4.mul(0.42).add(0.80))));
      p0.assign(vec3(W.u.mul(W.R).add(M.os.mul(h5.mul(2).sub(1))), 0));
    });
    const e = zf(droga(max(a, 0), kd)), lok = z3(p0.add(vec3(vel.xy.mul(e), wzlot(vel.z, max(a, 0), M.g, kd, e))));
    const teraz = z3(vec3(vel.xy.mul(exp(a.mul(kd).negate())), vel.z.add(M.g.div(kd)).mul(exp(a.mul(kd).negate())).sub(M.g.div(kd))));
    const P = z3(M.P.add(lok)), doOka = z3(U.oko.sub(P)), dal = zf(length(doOka)), V = z3(doOka.div(dal));
    const r0 = zf(M.r.pow(0.55).mul(h5.pow(4).mul(0.105).add(0.026)).mul(smoothstep(0, 0.12, a)));
    // Drobna kropla nigdy nie schodzi poniżej piksela — zamiast migotać, blednie.
    const rMin = dal.mul(U.pxK), r = zf(max(r0, rMin.mul(0.55))), slab = zf(clamp(r0.div(r), 0, 1));
    const wb = z3(teraz.sub(V.mul(dot(teraz, V)))), pr = zf(length(wb)), ax = z3(select(pr.greaterThan(0.3), wb.div(max(pr, 0.01)), normalize(cross(V, vec3(0.3, 0.1, 1))))), ay = z3(cross(V, ax));
    const dl = zf(r.mul(1.15).add(pr.mul(0.045))), q = positionGeometry.xy;
    const zyje = a.greaterThan(0).and(lok.z.greaterThan(-1)).and(M.krycie.greaterThan(0.01)).and(slab.greaterThan(0.02));
    v('vec3', 'vPlP').assign(P); v('vec3', 'vPlX').assign(ax); v('vec3', 'vPlY').assign(ay);
    v('vec4', 'vPlQ').assign(vec4(q, slab.mul(M.krycie).mul(r.div(dl).sqrt()), h3));
    v('vec4', 'vPlM').assign(vec4(M.slodka, M.dno, clamp(lok.z.div(M.Hk), 0, 1), 0));
    return naEkran(select(zyje, P.add(ax.mul(q.x).mul(dl)).add(ay.mul(q.y).mul(r)), vec3(0, 0, -1e6)));
  })();
  matKropli.fragmentNode = Fn(() => {
    const Q = z4(v('vec4', 'vPlQ')), M = z4(v('vec4', 'vPlM')), P = z3(v('vec3', 'vPlP')), V = z3(normalize(U.oko.sub(P))), d2 = zf(dot(Q.xy, Q.xy));
    const alfa = zf(odw(smoothstep(0.35, 1, d2)).mul(Q.z));
    Discard(alfa.lessThan(0.01));
    const n = z3(normalize(v('vec3', 'vPlX').mul(Q.x).add(v('vec3', 'vPlY').mul(Q.y)).add(V.mul(sqrt(max(odw(d2), 0)).add(0.05)))));
    return vec4(woda({ n, V, piana: Q.w.mul(0.45).add(0.5), slodka: M.x, dno: M.y, wys: float(0.9) }), alfa.mul(0.92));
  })();
  widokWAtmosferze(matKropli, false, v('vec3', 'vPlWidok'));

  // ------------------------------------------------------------------ mgiełka
  const matMgly = material('plusk: mgiełka'), gaz = obloczki();
  matMgly.vertexNode = Fn(() => {
    const kto = nr(), M = miejsce(bufor, int(kto.x)), n = kto.y.mul(631.7).add(kto.x.mul(5.31));
    const h1 = zf(losuj(n, M.ziarno)), h2 = zf(losuj(n.add(2.1), M.ziarno)), h3 = zf(losuj(n.add(5.9), M.ziarno)), h4 = zf(losuj(n.add(8.3), M.ziarno));
    const kat = h1.mul(TAU), u = z2(vec2(cos(kat), sin(kat))), rodzaj = kto.y, kd = float(1.1);
    const Vs = M.Vs, Vk = M.Vk, lot = zf(max(M.lotS, M.lotK));
    const ruch = z3(vec3(0)), p0 = z3(vec3(0)), a = zf(0), tau0 = zf(1);
    If(rodzaj.lessThan(0.5), () => {           // pył wodny wzdłuż słupa
      a.assign(M.t.sub(M.opoznienie).sub(h2.mul(lot).mul(0.35)));
      // Pył stoi na łuku słupa: droga w bok na wysokości z to 2·Hs·przechył·(1 − √(1 − z/Hs)).
      const wys = rodzaj.mul(2).mul(h2.mul(0.25).add(0.75)).mul(0.72).mul(smoothstep(0, 0.9, a.div(lot))).toVar();
      p0.assign(vec3(u.mul(M.r).mul(0.2).add(M.przechyl.mul(M.Hs).mul(1.8).mul(odw(sqrt(odw(wys))))), wys.mul(M.Hs)));
      ruch.assign(vec3(u.mul(Vs).mul(M.rozwarcie.mul(1.1).add(0.05)).add(M.przechyl.mul(Vs).mul(0.12)), Vs.mul(0.10)));
      tau0.assign(select(M.Hs.greaterThan(1), float(0.32).mul(odw(M.rozwarcie.mul(1.9).min(0.6))), 0));
    }).ElseIf(rodzaj.lessThan(0.78), () => {   // z wargi korony
      const W = wyrzut(M, kat, h2.mul(0.4), float(0));
      a.assign(M.t.sub(h2.mul(lot).mul(0.2)));
      p0.assign(vec3(u.mul(W.R).add(M.os.mul(h3.mul(2).sub(1))), M.Hk.mul(0.10)));
      ruch.assign(vec3(u.mul(W.vr).mul(1.6).add(M.k.mul(W.vr)).add(M.przechyl.mul(W.vz).mul(0.5)), W.vz.mul(h4.mul(0.4).add(0.75))));
      tau0.assign(W.strona.min(1).mul(0.26).mul(M.skos.mul(smoothstep(0.85, 1.35, W.strona)).mul(0.5).add(1)));
    }).Else(() => {                            // przy samej wodzie, rozpływa się na boki
      a.assign(M.t.sub(h2.mul(lot).mul(0.9)).sub(lot.mul(0.25)));
      p0.assign(vec3(u.mul(M.r).mul(0.9).add(M.os.mul(h3.mul(2).sub(1))), M.r.mul(0.10)));
      ruch.assign(vec3(u.mul(Vk).mul(0.55).add(M.przechyl.mul(Vk).mul(0.6)), Vk.mul(0.10)));
      tau0.assign(0.30);
    });
    const zycie = zf(lot.mul(h4.mul(1.1).add(1.7).add(M.para.mul(1.6)))), f = zf(clamp(a.div(zycie), 0, 1)), e = droga(max(a, 0), kd);
    const opad = M.g.mul(0.055).mul(a).mul(a).min(a.mul(M.g).mul(0.42)).mul(odw(M.para.mul(1.6)));
    const P = z3(p0.add(ruch.mul(e)).add(vec3(U.wiatr.mul(a).mul(0.8), opad.negate())));
    P.z.assign(max(P.z, M.r.mul(0.05)));
    P.addAssign(M.P);
    const R = zf(M.r.mul(mix(0.20, 0.62, sqrt(f))).mul(M.ogrom.mul(0.35).add(1)).mul(h3.mul(0.7).add(0.65)));
    const tau = zf(tau0.mul(smoothstep(0, 0.22, f)).mul(odw(smoothstep(0.30, 1, f))).mul(M.krycie).mul(mix(0.8, 1.5, M.para)).mul(M.wielki.mul(0.9).add(M.ogrom.mul(1.1)).add(1)).mul(select(a.greaterThan(0), 1, 0)));
    const oswietlenie = U.slonce.z.max(0).mul(0.55).add(0.45);
    const barwa = mix(vec3(0.80, 0.90, 1.00), vec3(...barwy.dno).mul(1.3), M.dno.mul(0.4)).mul(oswietlenie).mul(U.swiatlo);
    // Szczegół mgiełki przyczepiony do miejsca uderzenia, w skali leja — nie jeździ z kamerą.
    v('vec4', 'vPlS').assign(vec4(modelViewMatrix.mul(vec4(M.P, 1)).xyz, float(0.30).div(max(M.r, 1))));
    v('vec4', 'vPlW').assign(vec4(h2.mul(3.7).add(M.ziarno), f, R, 0));
    return gaz.rzut(modelViewMatrix.mul(vec4(P, 1)).xyz.toVar(), modelViewMatrix.mul(vec4(0, 0, 1, 0)).xyz.toVar(), R, R.mul(1.12), barwa, tau);
  })();
  matMgly.fragmentNode = Fn(() => {
    const G = z4(gaz.calka()), S = z4(v('vec4', 'vPlS')), W = z4(v('vec4', 'vPlW')), odMiejsca = z3(vec4(gaz.pozycja.sub(S.xyz), 0).mul(modelViewMatrix).xyz), lok = z3(odMiejsca.mul(S.w).add(W.x));
    // Obłok gaśnie przy wodzie, zamiast kończyć się na niej równą kreską.
    const nadWoda = smoothstep(0, W.z.mul(0.9).add(1), odMiejsca.z);
    const a = szum(lok), b = szum(lok.mul(3.3).add(a.xyx.mul(0.35))), wzor = zf(smoothstep(0.32, 0.72, a.x.mul(0.55).add(b.x.mul(0.45))));
    return vec4(G.rgb.mul(wzor.mul(0.42).add(0.66)), G.w.mul(mix(wzor.mul(1.5).add(0.05), wzor.mul(1.2), W.y)).mul(nadWoda).saturate());
  })();
  widokWAtmosferze(matMgly, false, gaz.pozycja);

  // ------------------------------------------------------------------ siatki
  const zbuduj = (geo, mat, nazwa, kolej) => {
    const s = new THREE.Mesh(geo, mat);
    s.name = nazwa; s.frustumCulled = false; s.visible = false; s.renderOrder = kolej;
    return s;
  };
  const D = { kurtyna: [192, 28], kropli: 200, mgly: 20 }, d = { kurtyna: [60, 12], kropli: 32, mgly: 5 };
  return {
    duze: [zbuduj(siatkaMiejsc(...D.kurtyna, duze, false, maks), matKurtyny, 'plusk: kurtyny', 2), zbuduj(kwadraty(D.kropli, duze, false, maks), matKropli, 'plusk: krople', 3),
      zbuduj(kwadraty(D.mgly, duze, false, maks), matMgly, 'plusk: mgiełka', 4)],
    drobne: [zbuduj(siatkaMiejsc(...d.kurtyna, drobne, true, maks), matKurtyny, 'plusk: kurtyny drobne', 2), zbuduj(kwadraty(d.kropli, drobne, true, maks), matKropli, 'plusk: krople drobne', 3),
      zbuduj(kwadraty(d.mgly, drobne, true, maks), matMgly, 'plusk: mgiełka drobna', 4)],
    naMiejsce: { duze: [3, D.kropli, D.mgly], drobne: [3, d.kropli, d.mgly] }
  };
}
