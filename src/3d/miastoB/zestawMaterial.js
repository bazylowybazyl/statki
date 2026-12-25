// MIASTO ROZRYWKI: jeden materiał wszystkich modeli zestawu i jeden szkła. Umowa: docs/nowa-gra/KONTRAKT-miasto-rozrywki-w-grze.md, „Zestaw”.
//
// Wierzchołek bierze egzemplarz z trzech buforów: `lista` (numer egzemplarza i poziom, `instanceIndex` zaczyna się od `firstInstance` rekordu),
// `miejsca` (4 × vec4: położenie i model, obrót, skala i ziarno, ruch) i `wzory` (4 × vec4 na model i poziom: pudło, progi, kula, dane).
// Układ atrybutów opisuje `scripts/miastoB-gry.mjs`.
//
// ŚWIATŁO jak przęsła i tor: Słońce z cieniem ciał (`widocznoscSlonca3D`) i całego miasta (`cienMiasta`), niebo i planeta, odbicie od wody i
// jasnych placów, łuna lamp z wierzchołków, światło walki. Plan dawnego miasta nie jest czytany.
// AGENT: zmienne z wartością nadaną pierwszy raz w `If` są poza nim zerem; każda dostaje wartość przed gałęzią.
import * as THREE from 'three/webgpu';
import { Discard, Fn, If, abs, attribute, clamp, cos, cross, dFdx, dFdy, dot, exp, exp2, float, floor, fract, instanceIndex, length, log2, max, min, mix, normalize, pow, screenCoordinate, select, sin, smoothstep as gladkiProg, step, storage, uint, varyingProperty, vec2, vec3, vec4 } from 'three/tsl';
import { luminancjaWidocznosci, pozycjaWzglOka, widocznoscSlonca3D } from '../slonce/cienCial.js';
import { swiatloRingu } from '../ringStocznia/swiatloRingu.js';
import { zostawZrodla } from '../swiatloZrodel.js';
import { planetaWOdbiciu, swiatloPlanety } from '../tor21/materialToru.js';
import { RODZAJE_SZKLA } from '../szklo/rodzaje.js';
import { szkloTSL, ustawMieszanieSzkla } from '../szklo/szkloTSL.js';
import { cienMiasta } from './cienMiastaB.js';
import { lunaMiasta } from './morzeOdbicia.js';
import { doSceny, zeSceny } from './ramaB.js';
import { BITY_NUMERU, PAS } from './zestawListy.js';

/** `smoothstep`, który przyjmuje też malejące progi: stałe w odwrotnej kolejności to w WGSL błąd (pułapka 6 reguły `webgpu-tsl`). */
export const smoothstep = (a, b, x) => (typeof a === 'number' && typeof b === 'number' && a > b ? gladkiProg(b, a, x).oneMinus() : gladkiProg(a, b, x));

/** Strojenie wyglądu (stałe: jeden graf). Dzień dobrany do kadrów projektu, noc do `po_rampie-noc.png`. */
export const WYGLAD = Object.freeze({
  slonce: .84, niebo: [.125, .146, .180], zWody: [.075, .135, .135], zOtchlani: [.118, .100, .076], zPlacow: [.100, .088, .068], nocNieba: [.056, .057, .061], nocMiasta: [.080, .063, .047], nocWody: [.010, .058, .070], luna: 1.05, lunaDzien: .55, LUNA: 4, podlogi: 2.1
});
/** Ile dawnych stałych zostaje przy świetle tylko ze źródeł: nieba w próżni nie ma, a za resztą stoją oświetlone place, woda i lampy. */
export const ZE_ZRODEL = Object.freeze({ niebo: .4, odbite: .6, nocNieba: .15, nocMiasta: .55, planeta: .4, lustro: .25 });
/** Gładki szum wartości na kracie 1 × 1. */
const szum2 = (p) => { const i = floor(p).toVar(), f = fract(p).toVar(), u = f.mul(f).mul(float(3).sub(f.mul(2))).toVar(); return mix(mix(los2(i), los2(i.add(vec2(1, 0))), u.x), mix(los2(i.add(vec2(0, 1))), los2(i.add(1)), u.x), u.y); };
const los1 = (p) => fract(sin(p).mul(43758.5453)), los2 = (p) => fract(sin(dot(p, vec2(127.1, 311.7))).mul(43758.5453)), rowne = (a, b, d) => step(abs(a.sub(b)), d);
const obrocQ = (q, v) => { const t = cross(q.xyz, v).mul(2); return v.add(t.mul(q.w)).add(cross(q.xyz, t)); };

/** Bufory zestawu jako węzły: te same dla obu materiałów. */
export function buforyZestawu({ lista, szkloLista, miejsca, wzory }) {
  const b = (a, typ, nazwa) => storage(a, typ, a.count).toReadOnly().setName(nazwa);
  return { lista: b(lista, 'uint', 'mbLista'), szkloLista: b(szkloLista, 'uint', 'mbSzkloLista'), miejsca: b(miejsca, 'vec4', 'mbMiejsca'), wzory: b(wzory, 'vec4', 'mbWzory') };
}

/** Wierzchołek egzemplarza → { p: w metrach modelu, n, P: w ramie miasta, N, k, l, dane } po ruchu z czasu. */
function wierzcholek(B, U, W, szklo) {
  const e = (szklo ? B.szkloLista : B.lista).element(instanceIndex).toVar(), nr = e.bitAnd(uint((1 << BITY_NUMERU) - 1)).toVar(), poziom = float(e.shiftRight(uint(BITY_NUMERU))).toVar(), im = nr.mul(uint(4)).toVar();
  const m0 = B.miejsca.element(im).toVar(), q = B.miejsca.element(im.add(uint(1))).toVar(), m2 = B.miejsca.element(im.add(uint(2))).toVar(), m3 = B.miejsca.element(im.add(uint(3))).toVar();
  const iw = uint(m0.w.add(.5)).mul(uint(szklo ? 2 : 3)).add(uint(poziom.add(.5))).mul(uint(4)).add(uint(szklo ? U.wzorySzkla : 0)).toVar(), w0 = B.wzory.element(iw).toVar(), w1 = B.wzory.element(iw.add(uint(1))).toVar(), w2 = B.wzory.element(iw.add(uint(2))).toVar(), w3 = B.wzory.element(iw.add(uint(3))).toVar();
  // bajty barwy i łuny jadą parami w słowach 16-bitowych: młodszy bajt pierwszy
  const a = attribute('mbA', 'vec4').toVar(), bb = floor(attribute('mbB', 'vec4').mul(65535).add(.5)).toVar(), bh = floor(bb.div(256)).toVar(), bl = bb.sub(bh.mul(256)).toVar(), k = vec4(bl.x, bh.x, bl.y, bh.y).div(255).toVar(), l = vec4(bl.z, bh.z, bl.w, bh.w).div(255).toVar();
  const skala = m2.xyz, p = w0.xyz.add(a.xyz.mul(w1.xyz)).mul(skala).toVar();
  // normalna: ośmiościan 8 + 8 bitów w czwartej składowej pozycji
  const c = floor(a.w.mul(65535).add(.5)).toVar(), hi = floor(c.div(256)).toVar(), o = vec2(hi, c.sub(hi.mul(256))).div(255).mul(2).sub(1).toVar(), nz = float(1).sub(abs(o.x)).sub(abs(o.y)).toVar(), t = max(nz.negate(), 0).toVar();
  const n = normalize(vec3(o.x.sub(select(o.x.greaterThanEqual(0), t, t.negate())), o.y.sub(select(o.y.greaterThanEqual(0), t, t.negate())), nz).div(skala)).toVar();
  // ── ruch ──
  const pm = p.toVar(), nm = n.toVar(), dp = vec3(0).toVar(), sr = vec3(0).toVar(), rodzaj = m3.w, czas = U.czas, zwin = float(1).toVar();
  If(rodzaj.greaterThan(2.5).and(rodzaj.lessThan(3.5)), () => {      // na kotwicy: kołysanie i lekkie myszkowanie
    const f = czas.mul(.62).add(m3.z), x = sin(f).mul(.018), y = sin(f.mul(.73).add(1.7)).mul(.012); pm.z.addAssign(pm.x.mul(y).add(pm.y.mul(x)).add(sin(f.mul(.9)).mul(.12))); if (szklo) zwin.assign(0);
  }).ElseIf(rodzaj.greaterThan(1.5).and(rodzaj.lessThan(2.5)), () => {      // rejs po okręgu: model i kilwater wygięte wzdłuż łuku
    const R = m3.x, f0 = m3.y.mul(czas).add(m3.z).toVar(), f = f0.add(pm.x.div(abs(R))), zn = select(R.greaterThan(0), float(1), float(-1)), h = f.mul(zn).toVar(), ch = cos(h).toVar(), sh = sin(h).toVar(), kol = czas.mul(.9).add(m3.z.mul(3));
    sr.assign(vec3(abs(R).mul(sin(f0)), R.mul(float(1).sub(cos(f0))), 0));
    const przech = szklo ? float(0) : w3.z.mul(zn).add(sin(kol).mul(.02)), y = pm.y.sub(pm.z.mul(przech)), z = pm.z.add(pm.y.mul(przech)).add(szklo ? float(0) : pm.x.mul(sin(kol.mul(.8)).mul(.012))).toVar();
    pm.assign(vec3(abs(R).mul(sin(f)).sub(y.mul(sh)), R.mul(float(1).sub(cos(f))).add(y.mul(ch)), z)); const ny = nm.y.sub(nm.z.mul(przech)); nm.assign(normalize(vec3(nm.x.mul(ch).sub(ny.mul(sh)), nm.x.mul(sh).add(ny.mul(ch)), nm.z.add(nm.y.mul(przech)))));
  }).ElseIf(rodzaj.greaterThan(.5).and(rodzaj.lessThan(1.5)), () => {      // obręcz Koła: gondola wisi pionowo
    const f = m3.z.mul(czas).add(m3.y), du = cos(f).sub(cos(m3.y)).mul(m3.x); dp.assign(vec3(du.mul(w3.x), du.mul(w3.y), sin(f).sub(sin(m3.y)).mul(m3.x)));
  });
  const P = obrocQ(q, pm).add(m0.xyz).add(dp).toVar(), N = obrocQ(q, nm).toVar();
  // odległość egzemplarza od powierzchni jego kuli: ta sama miara co w listach
  const S = obrocQ(q, w2.xyz.mul(skala).add(sr)).add(m0.xyz).add(dp).toVar(), sk = max(skala.x, max(skala.y, skala.z)), odl = max(length(S.sub(W.oko)).sub(w2.w.mul(sk)), 0).toVar();
  return { p, n, P, N, k, l, odl, sk, ziarno: floor(fract(float(nr).mul(.61803)).mul(2048)).div(2048), od: w0.w.mul(sk).mul(U.progi), po: w1.w.mul(sk).mul(U.progi), m0, zwin, w3 };
}

/** Szum dzieli pas progu między dwa poziomy: jeden bierze piksele powyżej, drugi poniżej tej samej granicy. */
function maskaZestawu(f) { const n = fract(fract(dot(screenCoordinate.xy, vec2(.06711056, .00583715))).mul(52.9829189)); Discard(n.greaterThanEqual(f.x).or(n.lessThan(f.y))); }
const zanik = (odl, od, po) => vec2(select(od.greaterThan(1), smoothstep(od.mul(1 - PAS), od.mul(1 + PAS), odl), float(1)), smoothstep(po.mul(1 - PAS), po.mul(1 + PAS), odl));

const mocKodu = (kod) => mix(float(.64), 1.89, step(.77, kod)).add(step(.98, kod).mul(1.05));

/**
 * Pokoje za szkłem hotelu: siatka okien 4,5 × 3,5 m ze słupkami i stropami, w każdym wnęka z sufitem, zasłoną i światłem. `noc` 0…1.
 * Z daleka (okno mniejsze niż dwa piksele) wzór przechodzi w średnią. Zwraca barwę świecenia; szkło na wierzchu dokłada materiał.
 */
function okna(p, n, vt, vn, vz, E, noc, ziarno, dx, dy) {
  const t = vec2(n.y, n.x.negate()).div(max(length(n.xy), .02)).toVar(), u = dot(t, p.xy).add(dot(n.xy, p.xy).mul(.37)).add(ziarno.mul(90)).toVar(), uv = vec2(u.div(4.5), p.z.div(3.5)).toVar();
  const px = max(length(vec2(dot(t, dx.xy), dx.z)), length(vec2(dot(t, dy.xy), dy.z))).toVar(), kom = floor(uv).toVar(), f = fract(uv).toVar();
  const pietro = los1(kom.y.mul(7.13).add(ziarno.mul(31))), grupa = los2(vec2(floor(kom.x.div(5)), kom.y.add(ziarno.mul(17)))), r1 = los2(kom.add(ziarno.mul(53))).toVar(), r2 = los2(kom.mul(1.7).add(9.2)).toVar(), r3 = los2(kom.yx.add(3.1)).toVar();
  // wieczorem pali się prawie połowa pokoi, w dzień co trzeci (tak samo ciepłe są okna projektu); całe piętra i skrzydła różnią się między sobą
  const prog = clamp(mix(float(.33), .38, noc).add(pietro.sub(.5).mul(.30)).add(grupa.sub(.5).mul(.40)), .03, .97).toVar(), swieci = smoothstep(.03, -.03, r1.sub(prog)).toVar(), moc = mix(float(.66), 1.0, noc).toVar();
  // wnęka głębokości 4 m: promień oka trafia w tylną ścianę, sufit albo podłogę
  const g = float(4), x = f.x.mul(4.5).add(vt.div(vn).mul(g)), z = f.y.mul(3.5).add(vz.div(vn).mul(g)).toVar();
  const sufit = smoothstep(3.3, 3.7, z).toVar(), podloga = smoothstep(.25, -.15, z).toVar(), lampa = exp(abs(fract(x.div(4.5)).sub(.5)).mul(-5)).mul(smoothstep(4.6, 2.6, z)).mul(smoothstep(-.4, 1.2, z)).toVar();
  const ton = mix(vec3(1, .43, .13), vec3(1, .65, .33), r2).toVar(); ton.assign(mix(ton, vec3(.36, .66, 1), step(.91, r3)));
  const zaslona = smoothstep(.03, -.03, abs(f.x.sub(.5)).sub(mix(float(.18), .52, r2)).negate()).mul(step(.45, r3)).toVar(), wnetrze = ton.mul(lampa.mul(.75).add(.26).add(sufit.mul(.34)).sub(podloga.mul(.12))).mul(mix(float(1), .55, zaslona)).mul(moc).toVar();
  // zgaszony pokój: przydymione, chłodne szkło, za nim jaśniejsza zasłona
  const zgaszone = vec3(.014, .021, .026).add(E.mul(vec3(.030, .046, .054)).mul(sufit.mul(.5).add(.75))).add(E.mul(zaslona).mul(.070)).toVar();
  const rama = max(smoothstep(.045, .02, min(f.x, f.x.oneMinus())), smoothstep(.13, .09, f.y)).toVar(), blisko = smoothstep(2.6, 1.1, px).toVar();
  const szczegol = mix(mix(zgaszone, wnetrze, swieci), vec3(.075, .070, .062).mul(E.add(.03)), rama).toVar();
  // dalej okno ma ułamek piksela: zostają bloki po trzy przęsła i dwa piętra, na końcu średnia, więc fasada zachowuje pasy, a nie szumi
  const kb = floor(uv.div(vec2(3, 2))).toVar(), b1 = los2(kb.add(ziarno.mul(29))).toVar(), b2 = los2(kb.mul(1.3).add(4.7)).toVar(), pal = smoothstep(.09, -.09, b1.sub(prog)).toVar(), widacBlok = smoothstep(6.5, 3.2, px).toVar();
  const tonB = mix(mix(vec3(1, .47, .15), vec3(1, .68, .36), b2), vec3(.36, .68, 1), step(.90, fract(b2.mul(7.3)))).toVar(), sw = mix(prog, pal.mul(b2.mul(.7).add(.65)), widacBlok).toVar();
  const srednia = mix(vec3(.014, .021, .026).add(E.mul(vec3(.045, .060, .067))), mix(vec3(.96, .55, .28), tonB, widacBlok).mul(moc).mul(.46), sw.mul(.86)).toVar();
  return mix(srednia, szczegol, blisko);
}

/** Bryły zestawu. Wzory są policzone, jedyna tekstura to mapa cienia miasta. `maska` — wersja z odrzucaniem pikseli dla pasa progu. */
export function materialZestawu({ B, U, W, slonce, maska = false, nazwa }) {
  const mat = new THREE.MeshBasicNodeMaterial(), wspolne = swiatloRingu(), cien = cienMiasta(W), podlogiNaScianie = lunaMiasta(W); mat.name = nazwa;
  const vp = varyingProperty('vec4', 'vMbP'), vn = varyingProperty('vec3', 'vMbN'), vR = varyingProperty('vec3', 'vMbR'), vNr = varyingProperty('vec3', 'vMbNr'), vK = varyingProperty('vec4', 'vMbK'), vL = varyingProperty('vec4', 'vMbL'), vF = varyingProperty('vec4', 'vMbF');
  mat.positionNode = Fn(() => {
    const w = wierzcholek(B, U, W, false); const f = zanik(w.odl, w.od, w.po).toVar();
    vp.assign(vec4(w.p, w.ziarno));      // ziarno stoi na stopniu 1/2048 już tutaj, fragment do niego wraca: interpolacja gubi ostatnie bity i okna sypały kropkami
    vn.assign(w.n); vR.assign(w.P); vNr.assign(w.N); vK.assign(vec4(w.k.rgb.mul(w.k.rgb), w.k.a)); vL.assign(vec4(w.l.x, w.l.yzw.mul(w.l.yzw).mul(WYGLAD.LUNA))); vF.assign(vec4(f, w.w3.w, w.sk));
    // poziom, którego nie widać wcale, zwija się w punkt
    return maska ? mix(w.P, w.m0.xyz, step(f.x, .0001).max(step(.9999, f.y))) : w.P;
  })();
  mat.colorNode = Fn(() => {
    if (maska) maskaZestawu(vF);
    const p = vp.xyz, ziarno = floor(vp.w.mul(2048).add(.5)).div(2048).toVar(), dx = vec3(0).toVar(), dy = vec3(0).toVar(); dx.assign(dFdx(p)); dy.assign(dFdy(p));      // pochodne przed gałęziami
    const P = pozycjaWzglOka().toVar(), odl = length(P).toVar(), V = P.div(odl).negate().toVar(), Nr = normalize(vNr).toVar(), N = doSceny(W, Nr).toVar(), n = normalize(vn).toVar(), L = vec3(slonce).toVar();
    const kod = vK.a, barwa = max(vK.rgb, 0).toVar(), ao = clamp(vL.x, 0, 1).toVar(), luna = max(vL.yzw, 0).toVar(), px = max(length(dx), length(dy)).toVar();
    const swieci = step(.55, kod).toVar(), szyba = rowne(kod, .35, .03).toVar(), mosiadz = rowne(kod, .17, .03).toVar(), woda = rowne(kod, .52, .012).toVar(), fasada = step(.286, kod).mul(step(kod, .318)).toVar(), udzialOkien = clamp(kod.sub(.290).mul(15).add(.38), .38, .74).toVar(), gladka = rowne(kod, .50, .008).toVar(), posadzka = rowne(kod, .06, .025).toVar(), duzy = vF.z;
    const nv = clamp(dot(N, V), 0, 1).toVar(), F5 = pow(nv.oneMinus(), 5).toVar();
    // ── Powierzchnia ──
    // porcelana i kamień: spoiny płyt 9 × 3,5 m i różnica odcienia między płytami, tylko na dużych budowlach i dopóki mają ponad piksel; trawniki i
    // żywopłoty dostają kępy zamiast spoin, a ciemne metale i drewno zostają gładkie
    const trawa = smoothstep(1.12, 1.45, barwa.g.div(max(max(barwa.r, barwa.b.mul(1.25)), .004))).toVar(), kamien = smoothstep(.16, .30, min(barwa.r, min(barwa.g, barwa.b.mul(1.3)))).mul(trawa.oneMinus()).toVar();
    const wodaN = vec3(0).toVar();
    If(swieci.add(szyba).add(woda).add(gladka).add(fasada).lessThan(.5).and(duzy.greaterThan(.5)), () => {
      const a = abs(n), uv = mix(mix(p.xz, p.yz, step(a.y, a.x)).div(vec2(9, 3.5)), p.xy.div(vec2(6, 6)), step(max(a.x, a.y), a.z)).toVar(), k = floor(uv).toVar(), f = min(fract(uv), fract(uv).oneMinus()).mul(vec2(9, 3.5)), ostre = smoothstep(1.4, .35, px);
      barwa.mulAssign(los2(k).sub(.5).mul(.075).mul(smoothstep(4, 1.2, px)).mul(kamien).add(1)); barwa.mulAssign(float(1).sub(smoothstep(px.mul(1.2).add(.09), px.mul(.4), min(f.x, f.y)).mul(.17).mul(ostre).mul(kamien)));
      const q = p.xy.add(p.z.mul(.6)), kepa = szum2(q.div(5.5)).mul(.6).add(szum2(q.div(1.7)).mul(.4).mul(smoothstep(1.6, .5, px))); barwa.mulAssign(mix(vec3(1), vec3(.74, .80, .70).add(vec3(.60, .46, .42).mul(kepa)), trawa.mul(smoothstep(7, 2.5, px))));
    });
    If(woda.greaterThan(.5), () => {      // zmarszczki basenu: dwie fale i drobna krata światła na dnie
      const t = U.czas, q = p.xy; wodaN.assign(vec3(sin(q.x.mul(.9).add(q.y.mul(.35)).add(t.mul(1.3))).add(sin(q.y.mul(1.7).sub(t.mul(1.7)))).mul(.022), cos(q.y.mul(1.1).sub(q.x.mul(.4)).add(t)).add(sin(q.x.mul(2.1).add(t.mul(1.9)))).mul(.022), 0).mul(smoothstep(3, .4, px)));
      N.assign(normalize(N.add(wodaN)));
      const c = abs(sin(q.x.mul(1.15).add(sin(q.y.mul(1.55).add(t.mul(.6))).mul(1.3))).mul(sin(q.y.mul(1.28).add(sin(q.x.mul(1.4).sub(t.mul(.5))).mul(1.3))))); barwa.mulAssign(mix(float(1), smoothstep(.0, .30, c).oneMinus().mul(.42).add(.92), smoothstep(1.3, .3, px)));
    });
    // elewacja z daleka nie ma balkonów, które na pełnym modelu ocieniają ścianę pod sobą
    barwa.mulAssign(mix(vec3(1), vec3(.92, .87, .79), fasada));
    // ── Światło ──
    const wid = vec3(widocznoscSlonca3D(P)).toVar(), dzien = clamp(float(luminancjaWidocznosci(wid)), 0, 1).toVar(), noc = max(dzien.oneMinus(), W.noc).toVar(), nl = max(dot(N, L), 0).toVar(), S = float(1).toVar();
    If(nl.greaterThan(0).and(dzien.greaterThan(.002)), () => { S.assign(cien(vR, Nr)); });
    const wCieniu = smoothstep(.0, .34, ao).mul(.35).add(.65), s = wid.mul(S).mul(wCieniu).mul(vec3(1, .955, .88)).mul(fasada.mul(-.30).add(1)).toVar(), gora = Nr.z.mul(.5).add(.5).toVar(), dol = gora.oneMinus().toVar();
    // laguna oświetla od spodu piętra i brzuchy budowli (nocą sama świeci); w Zapadlisku pod nimi są kamień i galerie, więc odbicie jest ciepłe
    const hWody = vR.z.add(405).toVar(), nadLustrem = smoothstep(-40, 0, hWody).toVar(), nadWoda = exp(max(hWody, 0).div(-170)).mul(nadLustrem).toVar(), otwarcie = smoothstep(-1900, -250, hWody).mul(.58).add(.42).toVar();      // z dna Zapadliska widać mniej niż pół nieba: półświatek ma być ciemny, a neony ostre
    const E = s.mul(nl).mul(WYGLAD.slonce).toVar();
    E.addAssign(vec3(...WYGLAD.niebo).mul(zostawZrodla(ZE_ZRODEL.niebo)).mul(gora.mul(.75).add(.25)).mul(dzien).add(mix(vec3(...WYGLAD.zOtchlani), vec3(...WYGLAD.zWody), nadLustrem).mul(dol).add(vec3(...WYGLAD.zPlacow).mul(gora.mul(dol).mul(4))).mul(dzien).mul(zostawZrodla(ZE_ZRODEL.odbite))).add(vec3(...WYGLAD.nocNieba).mul(zostawZrodla(ZE_ZRODEL.nocNieba)).mul(gora.mul(.6).add(.4)).add(vec3(...WYGLAD.nocMiasta).mul(zostawZrodla(ZE_ZRODEL.nocMiasta)).mul(dol.mul(.8).add(.2))).add(vec3(...WYGLAD.nocWody).mul(dol.mul(.8).add(.2)).mul(nadWoda)).mul(noc.mul(.85).add(.15))).mul(ao.mul(ao).mul(.55).add(ao.mul(.45))).mul(otwarcie));
    E.addAssign(swiatloPlanety(P, N).mul(zostawZrodla(ZE_ZRODEL.planeta)).mul(ao.mul(.8).add(.2)));
    E.addAssign(luna.mul(mix(float(WYGLAD.lunaDzien), WYGLAD.luna, noc)));
    E.addAssign(wspolne.walka(N, P));
    // podłogi świetlne i ekrany obok: ściana bierze ich barwę tym mocniej, im bliżej nich stoi
    const zPodlogi = podlogiNaScianie(vR, Nr).mul(WYGLAD.podlogi).toVar(); E.addAssign(zPodlogi);
    // ── Połysk i odbicie ──
    const R = N.mul(dot(N, V).mul(2)).sub(V).toVar(), H = normalize(V.add(L)), nh = max(dot(N, H), 0).toVar(), gl = max(szyba, max(woda, gladka)).toVar();
    const otoczenie = planetaWOdbiciu(P, R, mix(float(.30), .05, gl)).add(mix(vec3(.030, .060, .066).mul(dzien).add(vec3(.004, .014, .017)), vec3(.040, .052, .070).mul(dzien).add(vec3(.006, .008, .012)), smoothstep(-.15, .25, R.z)).mul(zostawZrodla(ZE_ZRODEL.lustro))).toVar();
    const polysk = s.mul(min(nl.mul(4), 1)).mul(pow(nh, mix(float(34), 260, gl)).mul(mix(float(.16), 2.1, gl))).mul(F5.mul(2.5).add(1)).toVar();
    const kolor = barwa.mul(E).add(polysk.mul(mix(vec3(1), barwa.mul(3), mosiadz))).add(otoczenie.mul(F5.mul(.8).add(mix(float(.045), .16, posadzka)).mul(ao))).toVar();
    If(mosiadz.greaterThan(.5), () => { kolor.assign(barwa.mul(E).mul(.62).add(barwa.mul(otoczenie.mul(2.4).add(E.mul(.42)).add(zostawZrodla(0).mul(.05)))).add(polysk.mul(barwa).mul(2.4))); });
    If(max(szyba, fasada).greaterThan(.5), () => {
      // promień oka w osiach ściany: wzdłuż niej, w głąb i w pionie (model stoi pionowo, więc wystarczy rama miasta)
      const Vr = zeSceny(W, V).toVar(), m = Nr.xy.div(max(length(Nr.xy), .02)).toVar();
      const w = okna(p, n, dot(Vr.xy, vec2(m.y, m.x.negate())).negate(), max(dot(Vr.xy, m), .12), Vr.z.negate(), E, noc, ziarno, dx, dy); const szklo = mix(w, vec3(.030, .040, .046).add(vec3(1, .66, .36).mul(noc.mul(.05))), smoothstep(.75, .92, abs(n.z))).add(otoczenie.mul(F5.mul(.9).add(.075))).add(polysk.mul(.8)).add(zPodlogi.mul(.20)).toVar();
      // elewacja z daleka (kody 0,290 / 0,302 / 0,314): warstwy po 14 m, biały okap nad pasem okien, pod okapem cień; na dachach sam kamień
      // im dalej, tym grubsze warstwy (14, 28, 56 m), żeby pas miał co najmniej trzy piksele i wieżowiec nie zlewał się w gładką bryłę
      const lg = log2(max(px.mul(2.8).div(14), 1)).toVar(), k0 = min(floor(lg), 2).toVar(), ok = exp2(k0).mul(14).toVar(), pasy = (o) => { const f = fract(p.z.div(o)).toVar(), m = clamp(px.div(o), .01, 1).toVar(); return smoothstep(m.negate(), m, udzialOkien.sub(f)).mul(smoothstep(m.negate(), m, f)); };
      const f = fract(p.z.div(ok)).toVar(), pas = mix(pasy(ok), pasy(ok.mul(2)), smoothstep(.35, .95, lg.sub(k0)).mul(step(k0, 1.5))).toVar(), sciana = mix(pas, udzialOkien, smoothstep(22, 40, px)).mul(smoothstep(.8, .5, abs(n.z))).toVar();
      kolor.assign(mix(kolor.mul(float(1).sub(smoothstep(.16, 0, f.sub(udzialOkien).abs()).mul(.18).mul(smoothstep(6, 2, px)))), szklo, mix(float(1), sciana, fasada)));
    });
    If(gladka.greaterThan(.5), () => { kolor.assign(barwa.mul(E.mul(.6).add(.05)).add(vec3(1, .62, .30).mul(noc.mul(.10).add(.01))).add(otoczenie.mul(F5.mul(.9).add(.10))).add(polysk)); });
    If(woda.greaterThan(.5), () => { kolor.assign(barwa.mul(E.mul(.82).add(vec3(.24, .30, .30).mul(mix(float(.35), 1, noc)))).add(otoczenie.mul(F5.mul(.9).add(.05))).add(polysk)); });
    If(swieci.greaterThan(.5), () => {
      kolor.assign(barwa.mul(mocKodu(kod)));
      const spada = rowne(kod, .88, .003).toVar();      // spadająca woda: jasne nici płyną w dół, z daleka ich średnia
      If(spada.greaterThan(.5), () => {
        const t = vec2(n.y, n.x.negate()).div(max(length(n.xy), .02)), u = dot(t, p.xy).toVar(), nic = (sz, dl, v, z) => { const q = u.div(sz), k = floor(q), r = los2(vec2(k, z)), f = fract(p.z.add(U.czas.mul(v).mul(r.mul(.5).add(.75))).div(dl).add(r.mul(7))); return smoothstep(0, .35, f).mul(smoothstep(1, .45, f)).mul(smoothstep(0, .3, fract(q))).mul(smoothstep(1, .7, fract(q))); };
        const plynie = nic(3.1, 46, 34, 3).mul(1.1).add(nic(1.3, 21, 27, 11).mul(.8)), wzor = mix(plynie.mul(1.2).add(.42), float(.96), smoothstep(1.4, 7, px));
        kolor.assign(barwa.mul(wzor).mul(E.mul(1.1).add(vec3(.16, .24, .25).mul(noc.mul(1.2).add(.35)))));
      });
    });
    return vec4(max(kolor, vec3(0)), 1);
  })();
  mat.map = mat.alphaMap = null; return mat;
}

const RODZAJE = [RODZAJE_SZKLA.szyba, RODZAJE_SZKLA.szyba_b, RODZAJE_SZKLA.szyba_c, RODZAJE_SZKLA.galeria];
/** Szyby (przepis gry) i kilwatery na wodzie jednym rysunkiem. */
export function materialSzklaZestawu({ B, U, W, slonce, nazwa }) {
  const mat = ustawMieszanieSzkla(new THREE.MeshBasicNodeMaterial()), cien = cienMiasta(W); mat.name = nazwa;
  const vp = varyingProperty('vec4', 'vMbSp'), vN = varyingProperty('vec3', 'vMbSn'), vR = varyingProperty('vec3', 'vMbSr'), vI = varyingProperty('vec4', 'vMbSi');
  mat.positionNode = Fn(() => {
    const w = wierzcholek(B, U, W, true), nr = floor(w.p.x.div(5.9)).add(floor(w.p.y.div(4.7)).mul(7)), kat = sin(nr.mul(12.99)).mul(.010);      // sąsiednie tafle odbijają inny skrawek nieba
    vp.assign(vec4(w.p, w.k.x.mul(w.k.x))); vN.assign(w.N.add(vec3(kat, kat.negate(), cos(nr.mul(7.7)).mul(.010)))); vR.assign(w.P); vI.assign(vec4(floor(w.l.x.mul(255).add(.5)), smoothstep(w.po.mul(1.8), w.po.mul(1.45), w.odl), w.ziarno, 0));
    return mix(w.m0.xyz, w.P, w.zwin);
  })();
  mat.fragmentNode = Fn(() => {
    const P = pozycjaWzglOka().toVar(), odl = length(P).toVar(), N = doSceny(W, normalize(vN)).toVar(), nr = floor(vI.x.add(.5)).toVar(), wynik = vec4(0).toVar(), widac = clamp(vI.y, 0, 1).toVar();
    If(nr.greaterThan(3.5), () => {
      const wid = vec3(widocznoscSlonca3D(P)), q = vp.xy, t = U.czas, piana = los2(floor(q.mul(1.4))).mul(.35).add(sin(q.x.mul(.55).add(t.mul(3)).add(sin(q.y.mul(1.3)).mul(1.5))).mul(.22)).add(.62), a = clamp(vp.w.mul(piana), 0, .92).mul(widac).toVar();
      const E = wid.mul(cien(vR, vec3(0, 0, 1))).mul(.62).add(vec3(.10, .13, .15).mul(luminancjaWidocznosci(wid)).add(vec3(.020, .055, .062))); wynik.assign(vec4(vec3(.86, .92, .93).mul(E).mul(a), a));
    }).Else(() => {
      const z = (pole) => { const v = RODZAJE.map((r) => Array.isArray(r[pole]) ? vec3(...r[pole]) : float(r[pole])); return nr.lessThan(.5).select(v[0], nr.lessThan(1.5).select(v[1], nr.lessThan(2.5).select(v[2], v[3]))); };
      const odcien = z('odcien').toVar(), przyd = z('przydymienie').toVar(), sila = z('sila').toVar(), sufit = z('sufit').toVar(), chrop = z('chropowatosc').toVar();
      wynik.assign(szkloTSL({ N, P, L: vec3(slonce), odcien, przydymienie: przyd, sila, sufit, chropowatosc: chrop }).mul(widac));
    });
    return wynik;
  })();
  return mat;
}

/** Żywy ekran bez modułu propagandy: spokojne pola morza, złota i koralu z falą, w miejsce pustej wnęki. */
export function materialEkranow({ U, W, nazwa }) {
  const mat = new THREE.MeshBasicNodeMaterial(); mat.name = nazwa; const uv = varyingProperty('vec4', 'vMbEu');
  mat.positionNode = Fn(() => { uv.assign(vec4(attribute('uv', 'vec2'), attribute('mbE', 'vec2'))); return attribute('position', 'vec3'); })();
  mat.colorNode = Fn(() => {
    // numer ekranu i wysokość są stałe na trójkącie, ale interpolacja gubi ostatnie bity: bez zaokrąglenia hasz sypał kropkami po całym polu
    const u = uv.x, v = uv.y, wys = max(floor(uv.z.mul(4).add(.5)).div(4), 4).toVar(), los = floor(uv.w.mul(1000).add(.5)).toVar(), t = U.czas, s = u.div(wys).toVar(), dl = float(4.2), k = floor(s.div(dl)).toVar(), f = fract(s.div(dl)).toVar(), r = los2(vec2(k, los)).toVar(), x = f.sub(.5).mul(dl).toVar();
    // trzy pory: poranek nad turkusem, zachód w koralu i złocie, wieczór w granacie; bez fioletu, który na Kole kłócił się z morzem
    const gora = mix(mix(vec3(.030, .13, .27), vec3(.045, .22, .36), step(.72, r)), mix(mix(vec3(.80, .33, .14), vec3(.10, .47, .56), step(.38, r)), vec3(.62, .70, .66), step(.72, r)), smoothstep(.95, .25, v)).toVar(), slonceX = r.sub(.5).mul(1.6), slonko = length(vec2(x.sub(slonceX), v.sub(.52))).toVar();
    const barwa = gora.add(vec3(1, .55, .20).mul(smoothstep(.215, .195, slonko).mul(1.1).add(exp(slonko.mul(-3.4)).mul(.38)))).toVar();
    // trzy rzędy fal na dole ekranu, każdy płynie swoim tempem
    for (let i = 0; i < 3; i++) { const y = float(.40 - i * .125).add(sin(s.mul(2.1 + i * .9).add(t.mul(.35 + i * .16)).add(i * 1.9)).mul(.040)).add(sin(s.mul(5.3 - i).sub(t.mul(.5))).mul(.014)), w = smoothstep(.012, -.012, v.sub(y)); barwa.assign(mix(barwa, vec3(...[[.020, .20, .26], [.030, .33, .40], [.070, .52, .58]][i]), w)); barwa.addAssign(vec3(.85, .95, .90).mul(exp(abs(v.sub(y)).mul(-95)).mul(.55))); }
    const brzeg = min(min(f, f.oneMinus()).mul(dl), min(v, v.oneMinus())); barwa.mulAssign(smoothstep(.0, .035, brzeg));
    return vec4(barwa.mul(1.15), 1);
  })();
  mat.map = mat.alphaMap = null; void W; return mat;
}
