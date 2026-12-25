// Materiał brył Terra Novy we wnętrzu gryzu i ich cień (TSL, jeden graf). Liczy w ramie z `uklad.js`; Słońce, obrót kamery
// i powietrze bierze z uniformów gryzu (`uniformyGryzu`). Wzory powierzchni mają po kilka skal (co ~5×): drobniejsza
// wchodzi dopiero, gdy ma kilka pikseli, a gaśnie do średniej, więc nic nie migocze ani z orbity, ani przy dziobie.
import { NodeMaterial } from 'three/webgpu';
import { Fn, If, abs, atan, attribute, clamp, cos, dFdx, dFdy, dot, exp, float, floor, fract, length, max, min, mix, normalLocal, normalize,
  positionLocal, positionView, sin, smoothstep, sqrt, step, uniform, uv, varying, varyingProperty, vec2, vec3, vec4 } from 'three/tsl';
import { aaBox, aaDot, aaLine, hash12, lodFade, plantGGX, plantHeat, plantVar as zm, sdown } from '../../earthBitePlantCommon.tsl.js';
import { earthBiteNoise } from '../../earthBite.tsl.js';
import { BETA, PLATY, PRZERWA, RODZAJ as K, TARASY } from './uklad.js';

// Paleta z modelu R01 (`scripts/blender/r01-terra-nova.py`): barwa liniowa, metaliczność, chropowatość.
const PALETA = [
  [K.PORCELANA, [0.60, 0.565, 0.495], 0.1, 0.36], [K.SATYNA, [0.53, 0.475, 0.385], 0.4, 0.4], [K.ZLOTO, [0.82, 0.456, 0.114], 0.78, 0.3],
  [K.GRAFIT, [0.068, 0.086, 0.104], 0.4, 0.45], [K.ZALUZJE, [0.61, 0.58, 0.515], 0.08, 0.4], [K.PLAC, [0.2, 0.192, 0.178], 0.25, 0.55],
  [K.SZKLO, [0.05, 0.135, 0.155], 0.85, 0.1], [K.LISTWA, [0.4, 0.3, 0.2], 0, 0.5], [K.JON, [0.03, 0.16, 0.2], 0, 0.3],
  [K.BURSZTYN, [0.92, 0.36, 0.025], 0.35, 0.33], [K.ZAR, [0.16, 0.13, 0.115], 0.2, 0.6], [K.LAMPA, [0.3, 0.3, 0.3], 0, 0.5]
];
const CIEPLE = vec3(1, 0.62, 0.29), LAMPY = vec3(1, 0.75, 0.5), GORACE = vec3(1, 0.34, 0.07), ZLOTE = vec3(0.82, 0.456, 0.114), JONOWE = vec3(0.075, 0.74, 0.9);

/** Uniformy wspólne brył i skały: czas [s] i waga zabudowy (0 = schowana, wtedy nie rzuca cienia ani światła). */
export const uniformyTN = () => ({ czas: uniform(0), waga: uniform(0) });

const platy = phi => PLATY.reduce((s, [k, a, f]) => s.add(cos(phi.sub(f).mul(k)).mul(a)), float(0));

/** Widoczność Słońca z punktu ramy: przez otwór gryzu, a poza nim nad kulą Ziemi o promieniu Rp (jednostki ramy). */
export function sloncePrzezOtwor(p, L, Rp) {
  const v = zm(p.sub(vec3(0, BETA, 0)), 'vec3'), vl = zm(dot(v, L)), o = p.sub(vec3(0, float(BETA).sub(Rp), 0));
  const q = v.sub(L.mul(vl.mul(2))), r = float(BETA).mul(platy(atan(q.z.negate(), q.x.add(1e-6))).add(1));
  const t = vl.negate().add(sqrt(max(vl.mul(vl).add(r.mul(r)).sub(dot(v, v)), 0)));
  const wSrodku = smoothstep(-0.004, 0.004, length(o.add(L.mul(t))).sub(Rp));
  const ol = dot(o, L), naKuli = smoothstep(-0.003, 0.02, sqrt(max(dot(o, o).sub(ol.mul(ol)), 0)).sub(Rp).add(max(ol, 0).mul(9)));
  return length(v).lessThan(r).and(length(o).lessThan(Rp)).select(wSrodku, naKuli);
}

/** Promień krawędzi tarasu w azymucie phi: lustro `krawedzTarasu` z `uklad.js`. Pola `t` to liczby albo węzły. */
export function krawedzTSL(t, phi) {
  const r = float(BETA).mul(platy(phi).mul(t.w).add(1)), c = float(BETA).sub(t.h);
  const cofa = smoothstep(PRZERWA.od, PRZERWA.doK, cos(phi.sub(t.faza).mul(t.ile))).mul(PRZERWA.gleb);
  return sqrt(max(r.mul(r).sub(c.mul(c)), 0)).sub(cofa.oneMinus().mul(t.szer));
}

/** Tarasy nad punktem ramy: vec2(słońce 0…1, niebo 0…1). */
export function cienTarasow(p, L) {
  const slonce = float(1).toVar(), niebo = float(1).toVar(), Ly = max(L.y, 0.02).toVar();
  for (const t of TARASY) {
    const spod = t.h - 0.0125;
    If(p.y.lessThan(spod - 0.0005), () => {
      const dy = float(spod).sub(p.y).toVar(), q = p.add(L.mul(dy.div(Ly))).toVar();
      const kraw = (x, z) => krawedzTSL(t, zm(atan(z.negate(), x.add(1e-6))));
      // Poza kulą gryzu promień jest już nad otworem.
      const wGryzie = length(q.sub(vec3(0, BETA, 0))).lessThan(BETA * 1.08);
      const polcien = dy.mul(0.02).add(0.0004);
      const za = length(q.xz).sub(kraw(q.x, q.z)).toVar();
      slonce.mulAssign(float(1).sub(wGryzie.select(smoothstep(polcien.negate(), polcien, za), 0)));
      const pod = length(p.xz).sub(kraw(p.x, p.z)).toVar();
      niebo.mulAssign(float(1).sub(clamp(pod.div(dy.add(0.004)).mul(0.75).add(0.18), 0, 0.86).mul(sdown(0.02, 0.2, dy))));
    });
  }
  return vec2(slonce, niebo);
}

const kratka = (x, okres) => { const q = x.div(okres).toVar(), i = floor(q).toVar(); return { i, f: q.sub(i).toVar() }; };

/** Spoiny i odcień płyt w trzech skalach. Zwraca mnożnik barwy. */
function plyty(w, px, ziarno, okres, sila = 1) {
  const m = float(1).toVar();
  for (const [s, ton] of [[1, 0.1], [0.22, 0.09], [0.045, 0.08]]) {
    const P = okres * s, waga = zm(lodFade(px.x.max(px.y), P * 0.35));
    If(waga.greaterThan(0.01), () => {
      const y = kratka(w.y, P * 0.62), x = kratka(w.x.add(hash12(vec2(y.i, ziarno.add(s * 40))).mul(P)), P);
      const h = hash12(vec2(x.i.add(ziarno.mul(31)), y.i.add(7)));
      const sx = min(x.f, x.f.oneMinus()).mul(P), sy = min(y.f, y.f.oneMinus()).mul(P * 0.62);
      const szew = max(aaLine(sx, float(P * 0.012), px.x), aaLine(sy, float(P * 0.012), px.y));
      m.mulAssign(mix(1, float(1 - ton / 2).add(h.mul(ton)).mul(float(1).sub(szew.mul(0.45 * sila))), waga));
    });
  }
  return m;
}

/**
 * g — `uniformyGryzu` (z uniformami `g.tn`). `ruch` — funkcja wierzchołka oddająca { p, n } w ramie gryzu (roboty);
 * bez niej bryła stoi tam, gdzie ma wierzchołki.
 */
export function materialTN(g, ruch = null) {
  const tn = g.tn;
  const mat = new NodeMaterial();
  mat.name = 'Ziemia — Terra Nova';
  mat.lights = false; mat.fog = false;
  const aPart = varying(attribute('aPart', 'vec4'), 'vTnPart'), vP = ruch ? varyingProperty('vec3', 'vTnP') : varying(positionLocal, 'vTnP');
  const vN = ruch ? varyingProperty('vec3', 'vTnN') : varying(normalLocal, 'vTnN');
  if (ruch) mat.positionNode = Fn(() => {
    const { p, n } = ruch(), wynik = p.toVar();
    vP.assign(wynik); vN.assign(n);
    return wynik;
  })();
  mat.fragmentNode = Fn(() => {
    const p = zm(vP, 'vec3'), n = zm(normalize(vN), 'vec3'), w = zm(uv(), 'vec2');
    const px = zm(vec2(length(vec2(dFdx(w.x), dFdy(w.x))), length(vec2(dFdx(w.y), dFdy(w.y)))).max(1e-8), 'vec2');
    const lok = zm(g.widok.mul(vec4(positionView, 0)).xyz, 'vec3'), l1 = normalize(lok);
    const V = zm(vec3(l1.x, l1.z, l1.y.negate()).negate(), 'vec3');
    const L = zm(vec3(g.slonce.x, g.slonce.z, g.slonce.y.negate()), 'vec3');
    const k = zm(aPart.x.add(0.5).floor()), z = zm(floor(aPart.y.add(0.5))), par = zm(aPart.z), t = tn.czas;
    const Rp = zm(float(BETA).div(g.b)), rho = zm(length(p.xz));

    // ── światło padające ──
    const cien = zm(cienTarasow(p, L), 'vec2'), dzien = zm(smoothstep(-0.08, 0.3, L.y));
    const slonce = zm(sloncePrzezOtwor(p, L, Rp).mul(cien.x)), ciemno = zm(float(1).sub(slonce.mul(dzien).mul(0.86)));
    const wGryzie = zm(sdown(0.36, 0.47, p.y));

    // ── powierzchnia ──
    const baza = vec3(0.5).toVar(), metal = float(0).toVar(), chrop = float(0.5).toVar(), emit = vec3(0).toVar();
    for (const [r, b, m, c] of PALETA) If(k.equal(r), () => { baza.assign(vec3(...b)); metal.assign(m); chrop.assign(c); });

    If(k.equal(K.PORCELANA), () => {
      baza.mulAssign(plyty(w, px, z, 0.0042));
      // Rzadkie diody stanu. Okien nie ma: w gryzie pracują tylko maszyny.
      const dx = kratka(w.x, 0.0031), dy = kratka(w.y, 0.0019), hd = hash12(vec2(dx.i.add(z.mul(23)), dy.i));
      emit.addAssign(JONOWE.mul(aaDot(length(vec2(dx.f.sub(0.5).mul(0.0031), dy.f.sub(0.5).mul(0.0019))), 0.00004, max(px.x, px.y)).mul(step(0.86, hd)).mul(ciemno).mul(1.5)));
    }).ElseIf(k.equal(K.SATYNA), () => {
      // Żebra: parametr dodatni — wzdłuż v, ujemny — wzdłuż u.
      const wx = zm(par.lessThan(0).select(w.y, w.x)), pw = zm(par.lessThan(0).select(px.y, px.x)), P = zm(max(abs(par), 0.0004)), f = zm(fract(wx.div(P))), waga = zm(lodFade(pw, P.mul(0.4)));
      const rowek = aaBox(min(f, f.oneMinus()), 0.07, pw.div(P)), wal = smoothstep(0.05, 0.3, min(f, f.oneMinus()));
      baza.mulAssign(mix(0.84, mix(0.7, 1.04, wal).mul(float(1).sub(rowek.mul(0.6))), waga)).mulAssign(plyty(w, px, z, 0.003, 0.6));
    }).ElseIf(k.equal(K.ZLOTO), () => {
      baza.mulAssign(plyty(w, px, z, 0.0026, 0.8));
    }).ElseIf(k.equal(K.GRAFIT), () => {
      baza.mulAssign(plyty(w, px, z, 0.0036, 0.8));
      If(par.greaterThan(0.0005), () => {
        // Tor: dwie pary szyn na podkładach, jonowa listwa środkiem i impulsy sterowania biegnące w obie strony.
        const y = zm(w.y.sub(par.mul(0.5))), ay = zm(abs(y)), pas = zm(abs(ay.sub(par.mul(0.25))));
        const podklad = kratka(w.x, 0.00042), wp = zm(lodFade(px.x, 0.0002));
        const pod = mix(0.45, aaBox(abs(podklad.f.sub(0.5)), 0.26, px.x.div(0.00042)), wp).mul(aaBox(pas, par.mul(0.17), px.y));
        const szyna = aaLine(abs(pas.sub(par.mul(0.09))), float(0.00007), px.y), kraw = aaLine(abs(ay.sub(par.mul(0.46))), float(0.00009), px.y);
        baza.assign(mix(baza, vec3(0.3, 0.285, 0.26), pod.mul(0.75)));
        baza.assign(mix(baza, vec3(0.62, 0.6, 0.55), szyna)); baza.assign(mix(baza, ZLOTE, kraw.mul(0.9)));
        metal.assign(mix(metal, 0.75, max(szyna, kraw)));
        emit.addAssign(JONOWE.mul(aaLine(ay, float(0.00006), px.y).mul(1.1)));
        const kier = y.greaterThan(0).select(1, -1), imp = kratka(w.x.add(t.mul(0.0024).mul(kier)), 0.032);
        emit.addAssign(JONOWE.mul(aaLine(pas, float(0.00011), px.y).mul(sdown(0.0004, 0.0021, abs(imp.f.sub(0.5)).mul(0.032))).mul(1.1)));
      }).Else(() => {
        const q = kratka(w.x, 0.0021), q2 = kratka(w.y, 0.0021);
        const linia = max(aaLine(min(q.f, q.f.oneMinus()).mul(0.0021), float(0.00003), px.x), aaLine(min(q2.f, q2.f.oneMinus()).mul(0.0021), float(0.00003), px.y));
        baza.assign(mix(baza, vec3(0.6, 0.34, 0.1), linia.mul(0.6)));
      });
    }).ElseIf(k.equal(K.ZALUZJE), () => {
      // Ściana maszyny. Tło to ciągłe poziome żaluzje między pilastrami; żar świeci tylko w szczelinach i faluje wzdłuż ściany.
      // Pojedynczych jasnych pól tu nie ma: kwadrat świecący nocą czyta się jak okno.
      const pm = zm(max(px.x, px.y)), lam = kratka(w.y, 0.00042), szcz = zm(mix(0.4, aaBox(abs(lam.f.sub(0.5)), 0.2, px.y.div(0.00042)), lodFade(px.y, 0.0002)));
      const pil = kratka(w.x.add(0.002), 0.004), dp = zm(abs(pil.f.sub(0.5)).mul(0.004)), slup = zm(aaBox(dp, 0.00036, px.x));
      const fala = zm(sin(w.x.mul(410).add(z.mul(2.4)).add(t.mul(0.21))).mul(sin(w.x.mul(173).sub(t.mul(0.13)))).mul(0.5).add(0.5));
      const szczelina = float(szcz.mul(slup.oneMinus())).toVar(), obwod = float(aaBox(abs(dp.sub(0.0004)), 0.00004, px.x).mul(lodFade(px.x, 0.0001))).toVar();
      const dioda = float(aaBox(dp, 0.00007, px.x).mul(aaBox(abs(w.y.sub(0.0021)), 0.00034, px.y))).toVar();
      If(par.greaterThan(0.0005), () => {
        // Rząd modułów szerokości M: dwa wentylatory i kratownica wymiennika, co któryś wentylator zamknięty żebrowaną klapą.
        const M = zm(par.mul(1.5)), x = kratka(w.x, M), l = zm(vec2(x.f.sub(0.5), w.y.div(M).sub(0.575)).div(0.42), 'vec2'), pl = zm(pm.div(M.mul(0.42))), r = zm(length(l));
        const nr = zm(x.i.sub(floor(x.i.div(3)).mul(3))), krata = step(1.5, nr), klapa = zm(step(0.84, hash12(vec2(x.i.add(z.mul(17)), 3))).mul(krata.oneMinus())), wm = zm(lodFade(px.x, M.mul(0.2)));
        const q = max(abs(l).sub(vec2(0.86, 0.78)), 0), dk = zm(mix(r.sub(1), length(q).sub(0.16), krata)), wew = zm(aaBox(dk, 0, pl));
        const kat = zm(atan(l.y, l.x.add(1e-6)).add(t.mul(mix(-0.3, 0.42, step(0.5, nr))))), lop = zm(fract(kat.mul(9 / (2 * Math.PI)).add(r.mul(0.55))));
        const lopata = zm(mix(0.62, aaBox(abs(lop.sub(0.5)), 0.31, pl.mul(1.43).div(max(r, 0.2))), lodFade(pl, 0.14))), piasta = zm(aaBox(r, 0.27, pl));
        const zebra = kratka(l.y, 0.155), pret = zm(max(mix(0.6, aaBox(abs(zebra.f.sub(0.5)), 0.3, pl.div(0.155)), lodFade(pl, 0.05)), aaLine(min(abs(l.x), abs(abs(l.x).sub(0.5))), float(0.03), pl)));
        const pelne = zm(mix(max(lopata, piasta), pret, krata)), zar = zm(mix(sdown(0.2, 1.05, r), l.y.mul(0.3).add(0.62), krata));
        const barwaW = mix(vec3(0.05, 0.045, 0.042), mix(mix(vec3(0.36, 0.33, 0.29).mul(lop.mul(0.5).add(0.62)), vec3(0.6, 0.565, 0.495), piasta), vec3(0.43, 0.37, 0.28), krata), pelne);
        const klapaB = vec3(0.6, 0.565, 0.495).mul(mix(1, mix(0.7, 1, aaBox(abs(zebra.f.sub(0.5)), 0.36, pl.div(0.155))), lodFade(pl, 0.05)));
        const w1 = zm(wew.mul(mix(0.85, 1, wm)));
        baza.assign(mix(baza, mix(barwaW, klapaB, klapa), w1)); metal.assign(mix(metal, mix(0.55, 0.1, klapa), w1));
        emit.addAssign(plantHeat(zar.mul(0.62)).mul(pelne.oneMinus()).mul(w1).mul(klapa.oneMinus()).mul(ciemno.mul(0.6).add(0.4)).mul(0.62));
        const jon = mix(aaBox(abs(r.sub(0.32)), 0.035, pl).mul(krata.oneMinus()), aaBox(abs(l.y.sub(0.1)), 0.03, pl).mul(aaBox(abs(l.x), 0.42, pl)), klapa);
        emit.addAssign(JONOWE.mul(jon).mul(ciemno.mul(0.5).add(0.5)).mul(1.2));
        const pas = zm(aaBox(w.y.div(M), 1.12, pm.div(M))), f = pas.oneMinus();
        szczelina.mulAssign(f); dioda.mulAssign(f); obwod.assign(max(obwod.mul(f), aaBox(abs(dk.sub(0.05)), 0.045, pl).mul(mix(0.5, 1, wm))));
      });
      baza.assign(mix(baza.mul(plyty(w, px, z, 0.0021, 0.5)), vec3(0.05, 0.05, 0.052), szczelina.mul(0.85)));
      baza.assign(mix(baza, ZLOTE, obwod.mul(0.9))); metal.assign(mix(metal, 0.75, obwod));
      emit.addAssign(GORACE.mul(szczelina.mul(fala.mul(0.6).add(0.16)).mul(ciemno.mul(0.75).add(0.25)).mul(0.62))).addAssign(JONOWE.mul(dioda.mul(ciemno.mul(0.6).add(0.4)).mul(1.1)));
    }).ElseIf(k.equal(K.PLAC), () => {
      // Płyta strefy robotów: pola postojowe z kręgiem i krzyżem, linie prowadzące, skosy ostrzegawcze, światła na obwodzie pól.
      const M = 0.0063, x = kratka(w.x, M), y = kratka(w.y, M), h = zm(hash12(vec2(x.i.add(z.mul(19)), y.i.add(z.mul(3))))), pm = zm(max(px.x, px.y)), l = zm(vec2(x.f.sub(0.5), y.f.sub(0.5)).mul(M), 'vec2'), rd = zm(length(l));
      baza.mulAssign(plyty(w, px, z, 0.0021, 0.8)).mulAssign(mix(0.86, h.mul(0.28).add(0.72), lodFade(pm, 0.003)));
      const waga = zm(lodFade(pm, 0.0009)), postoj = zm(step(0.62, h).mul(waga)), e = zm(min(min(x.f, x.f.oneMinus()), min(y.f, y.f.oneMinus())).mul(M));
      const krag = aaLine(abs(rd.sub(0.0022)), float(0.00008), pm), maly = aaLine(abs(rd.sub(0.0011)), float(0.00005), pm);
      const krzyz = aaLine(min(abs(l.x), abs(l.y)), float(0.00005), pm).mul(smoothstep(0.0011, 0.0012, rd)).mul(sdown(0.0025, 0.0026, rd));
      baza.assign(mix(baza, vec3(0.66, 0.62, 0.54), max(krag, krzyz).mul(postoj).mul(0.85)));
      const kreska = aaBox(abs(fract(w.x.div(0.00105)).sub(0.5)), 0.3, px.x.div(0.00105)), linia = zm(aaLine(abs(l.y), float(0.00006), px.y).mul(kreska).mul(waga).mul(step(h, 0.62)));
      baza.assign(mix(baza, vec3(0.7, 0.4, 0.07), linia.mul(0.85)));
      const skos = aaBox(abs(fract(w.x.add(w.y).div(0.00052)).sub(0.5)), 0.25, pm.mul(1.4).div(0.00052)), pasek = zm(aaBox(abs(e.sub(0.00042)), 0.00013, pm).mul(step(h, 0.3)).mul(lodFade(pm, 0.0003)));
      baza.assign(mix(baza, mix(vec3(0.03), vec3(0.75, 0.42, 0.05), skos), pasek.mul(0.9)));
      const sw = kratka(w.x, 0.00105), punkt = aaDot(length(vec2(sw.f.sub(0.5).mul(0.00105), min(y.f, y.f.oneMinus()).mul(M))), 0.00006, pm).mul(waga);
      emit.addAssign(mix(JONOWE, GORACE, step(h, 0.3)).mul(punkt.mul(1.3).add(0.006).mul(ciemno))).addAssign(JONOWE.mul(maly.mul(postoj).mul(ciemno.mul(0.5).add(0.2)).mul(0.8)));
    }).ElseIf(k.equal(K.SZKLO), () => {
      // Szkło obiegu chłodziwa i panele odbiornika: złota siatka ram, pod nią powolna fala jonowa.
      const x = kratka(w.x, 0.0021), y = kratka(w.y, 0.0017), x2 = kratka(w.x, 0.00042), y2 = kratka(w.y, 0.00042);
      const rama = max(aaLine(min(x.f, x.f.oneMinus()).mul(0.0021), float(0.000055), px.x), aaLine(min(y.f, y.f.oneMinus()).mul(0.0017), float(0.00004), px.y));
      const cienka = max(aaLine(min(x2.f, x2.f.oneMinus()).mul(0.00042), float(0.000006), px.x), aaLine(min(y2.f, y2.f.oneMinus()).mul(0.00042), float(0.000006), px.y)).mul(0.5);
      const fala = zm(sin(w.x.mul(196).sub(t.mul(0.55)).add(z)).mul(0.5).add(0.5)), szyba = zm(mix(0.8, hash12(vec2(x.i.add(z.mul(5)), y.i)).mul(0.4).add(0.6), lodFade(max(px.x, px.y), 0.001)));
      const wglab = zm(clamp(dot(n, V), 0, 1));
      emit.addAssign(JONOWE.mul(fala.mul(fala).mul(0.34).add(0.07)).mul(szyba.mul(wglab.mul(0.7).add(0.3)).mul(ciemno.mul(0.8).add(0.08))));
      const r = zm(max(rama, cienka));
      baza.assign(mix(baza, vec3(0.7, 0.42, 0.13), r)); metal.assign(mix(metal, 0.75, r)); chrop.assign(mix(chrop, 0.35, r)); emit.mulAssign(float(1).sub(r));
    }).ElseIf(k.equal(K.LISTWA), () => {
      const f = fract(w.x.div(0.0008)), prz = aaBox(abs(f.sub(0.5)), 0.44, px.x.div(0.0008));
      emit.addAssign(CIEPLE.mul(mix(0.88, prz, lodFade(px.x, 0.0003)).mul(par).mul(1.75).mul(ciemno.mul(0.45).add(0.55))));
    }).ElseIf(k.equal(K.JON), () => {
      const f = fract(w.x.mul(31).sub(t.mul(0.16)).add(z.mul(0.13))), imp = zm(exp(f.oneMinus().mul(-5)));
      emit.addAssign(JONOWE.add(vec3(0.5, 0.2, 0.08).mul(imp)).mul(par.mul(imp.mul(1.3).add(1.05))));
    }).ElseIf(k.equal(K.BURSZTYN), () => {
      const P = 0.0034, f = zm(fract(w.x.div(P))), waga = zm(lodFade(px.x, P * 0.3)), e = zm(min(f, f.oneMinus()));
      const opaska = aaBox(e, 0.055, px.x.div(P)), szew = aaBox(abs(e.sub(0.075)), 0.016, px.x.div(P));
      baza.mulAssign(mix(0.8, float(1).sub(szew.mul(0.8)), waga));
      baza.assign(mix(baza, vec3(0.6, 0.56, 0.48), opaska.mul(waga)));
      // Żar widać tylko w szczelinach przy opaskach; impuls przepływu biegnie po nich wzdłuż rury.
      const pierscien = mix(0.05, aaBox(abs(e.sub(0.075)), 0.016, px.x.div(P)), waga), puls = zm(fract(w.x.div(0.032).sub(t.mul(0.11)).add(z.mul(0.37)))), fala = zm(smoothstep(0.55, 0.95, puls).mul(smoothstep(0.95, 1, puls).oneMinus()));
      const zeberko = aaBox(abs(fract(f.mul(12)).sub(0.5)), 0.3, px.x.div(P / 12));
      baza.mulAssign(mix(1, mix(0.82, 1, zeberko), opaska.oneMinus().mul(lodFade(px.x, P / 40))));
      emit.addAssign(vec3(1, 0.42, 0.08).mul(pierscien.mul(fala.mul(1.9).add(0.5))));
    }).ElseIf(k.equal(K.ZAR), () => {
      // Parametr do 1,5: cokół w lawie, żar gaśnie w górę. Powyżej 2: lustro stopu, jasność = parametr − 2.
      const stop = zm(step(1.5, par)), s = zm(mix(earthBiteNoise(vec3(w.x.mul(330), p.y.mul(900), z.mul(0.7))), earthBiteNoise(vec3(w.mul(2300), t.mul(0.09).add(z))), stop));
      baza.mulAssign(plyty(w, px, z, 0.003).mul(s.mul(0.5).add(0.6)));
      emit.addAssign(plantHeat(mix(par.mul(0.62).add(s.mul(0.22)).sub(max(p.y, 0).mul(13)).max(0), par.sub(2).add(s.sub(0.5).mul(0.5)), stop)).mul(1.2));
    }).Else(() => {
      const f = fract(t.mul(par).add(z.mul(0.13)));
      emit.addAssign(vec3(1, 0.05, 0.02).mul(exp(f.mul(-6)).mul(5).add(0.25)));
    });

    // ── oświetlenie ──
    const f0 = zm(mix(vec3(0.045), baza, metal), 'vec3'), rozp = zm(baza.mul(metal.mul(0.78).oneMinus()), 'vec3'), a2 = zm(chrop.mul(chrop).mul(chrop).mul(chrop).max(0.0008));
    const nl = zm(max(dot(n, L), 0)), Es = zm(slonce.mul(2.75)), niskie = smoothstep(0, 0.4, L.y);
    const barwaS = zm(mix(vec3(1.16, 0.66, 0.38), vec3(1.04, 1, 0.93), niskie), 'vec3');
    // Żar jeziora: najbliższy punkt pierścienia lawy. Elektrownia zasłania go własnym pokładom.
    const rq = clamp(rho, 0.142, 0.21), kierL = vec3(p.x.div(max(rho, 1e-5)).mul(rq), 0.002, p.z.div(max(rho, 1e-5)).mul(rq)).sub(p), dL = zm(max(length(kierL), 1e-4)), uL = zm(kierL.div(dL), 'vec3');
    const zasl = float(1).sub(smoothstep(0.036, 0.047, p.y).mul(sdown(0.128, 0.138, rho)));
    const El = zm(zasl.mul(wGryzie).mul(1.9).div(dL.mul(dL).div(0.0036).add(1)).mul(clamp(dot(n, uL).mul(0.62).add(0.38), 0, 1)));
    // Poświata wiązki (oś ramy).
    const dB = zm(max(rho, 0.004)), uB = zm(vec3(p.x.negate(), 0, p.z.negate()).div(dB), 'vec3');
    const Eb = zm(min(float(0.0105).div(dB.add(0.008)), 0.75).mul(sdown(0.05, 0.13, dB)).mul(sdown(0.52, 0.526, p.y)).mul(clamp(dot(n, uB).mul(0.8).add(0.2), 0, 1)));
    // Niebo w otworze i odbicie jasnych tarasów; z góry błękit, z boku ciepło, z dołu żar.
    const niebo = zm(cien.y.mul(dzien.mul(0.92).add(0.08)));
    const tlo = kier => {
      const y = kier.y;
      return mix(mix(vec3(0.5, 0.17, 0.05).mul(wGryzie.mul(sdown(0, 0.2, p.y)).mul(0.5)).add(vec3(0.1, 0.085, 0.07).mul(dzien)), vec3(0.24, 0.205, 0.165).mul(dzien), smoothstep(-0.7, 0, y)),
        vec3(0.23, 0.3, 0.42).mul(dzien).add(vec3(0.05, 0.075, 0.105).mul(dzien.oneMinus())), smoothstep(-0.15, 0.75, y));
    };
    const hemi = zm(tlo(n).mul(niebo).mul(1.9), 'vec3');
    const akcent = zm(aPart.w.mul(aPart.w).mul(ciemno.mul(0.8).add(0.14)).mul(1.35));
    const E = barwaS.mul(Es.mul(nl)).add(vec3(1, 0.36, 0.09).mul(El)).add(vec3(0.3, 0.76, 1).mul(Eb.mul(1.6))).add(hemi).add(LAMPY.mul(akcent));
    const barwa = zm(rozp.mul(E).mul(1 / Math.PI), 'vec3');
    const R = zm(V.negate().add(n.mul(dot(n, V).mul(2))), 'vec3'), nv = clamp(dot(n, V), 0, 1), fc = zm(float(1).sub(nv)), fr = fc.mul(fc).mul(fc).mul(fc).mul(fc);
    const F = f0.add(vec3(1).sub(f0).mul(fr.mul(chrop.oneMinus())));
    barwa.addAssign(F.mul(tlo(R).mul(niebo.mul(0.8).add(0.2)).mul(1.05).add(LAMPY.mul(akcent.mul(0.16))).add(vec3(0.3, 0.76, 1).mul(Eb.mul(0.3)))));
    barwa.addAssign(F.mul(barwaS).mul(min(plantGGX(n, L, V, a2, 1).mul(Es), 2.2)));
    barwa.addAssign(emit);
    if (g.walka) barwa.addAssign(g.walka.siatka({ n, barwa: rozp, reszta: barwa }));
    return vec4(max(barwa, vec3(0)), 1);
  })();
  return mat;
}

/**
 * Zabudowa na skale: { cien — vec2 jak `cienTarasow`, blask — ciepłe światło miasta na ścianie przy tarasach }.
 * P — punkt w ramie gryzu [m], L — Słońce w tej samej ramie.
 */
export function zabudowaNaSkale(g, P, L) {
  const p = zm(vec3(P.x, P.z, P.y.negate()).mul(float(BETA).div(g.b.mul(g.R))).add(vec3(0, BETA, 0)), 'vec3');
  const cien = zm(mix(vec2(1), cienTarasow(p, zm(vec3(L.x, L.z, L.y.negate()), 'vec3')), g.tn.waga), 'vec2');
  const blask = float(0).toVar(), phi = zm(atan(p.z.negate(), p.x.add(1e-6)));
  for (const t of TARASY) {
    const jest = float(1).sub(smoothstep(PRZERWA.od - 0.1, PRZERWA.od + 0.25, cos(phi.sub(t.faza).mul(t.ile))));
    const nad = p.y.sub(t.h + 0.022), pod = float(t.h - 0.02).sub(p.y);
    blask.addAssign(exp(max(nad, 0).mul(-150)).mul(nad.greaterThan(-0.03).select(1, 0)).mul(0.5).add(exp(max(pod, 0).mul(-90)).mul(pod.greaterThan(-0.02).select(1, 0)).mul(0.3)).mul(jest));
  }
  return { cien, blask: blask.mul(g.tn.waga) };
}
