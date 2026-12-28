// TOR SZYBKIEGO RUCHU: jeden materiał nieprzezroczysty dla przęseł, tunelu, rampy, platform i statków na pasach bocznych.
// Słownik kodów w alfie barwy jak w `materialTarasow` (przęsła ringu) i w `scripts/blender/tor21/wspolne/materialy.py`.
//
// Światło jest policzone w materiale, bez świateł sceny:
//   odkryty tor  Słońce z cieniem planet (`widocznoscSlonca3D`) i z mapą cienia toru (`mapaCienia`), blask planety, światło walki,
//   czoła miast  Słońce z cieniem własnej mapy głębi (`mapyCzola`), łuna lamp wypieczona w wierzchołkach (`tor21-gry.mjs`, `wypiek`),
//   tunel        linie świetlne z przekroju (`linieTunelu`: wstęgi, listwy, lampy ogólne) i światło odbite od ścian,
//   miasto A     wnętrza kolei (rury, komory, tunel pod miastem) mają łunę lamp wypieczoną w wierzchołkach, a szyny na pokładzie, wykopy, portale i windy to samo
//                światło co lewa strona ringu (`src/3d/lewa21/material.js`) razem z jej cieniem Słońca. Który to przypadek, mówi `OSWIETLENIE` egzemplarza.
// AGENT: bez `posrednie`, `swiatloUlicy`, `latarnie` i `cienDzielnicy`: czytają plan miasta, który o przerwie w ringu nie wie.
import * as THREE from 'three/webgpu';
import { Discard, Fn, If, Loop, abs, attribute, clamp, cos, dFdx, dFdy, dot, exp, float, floor, fract, int, ivec2, length, max, min, mix, normalize, positionGeometry, pow,
  screenCoordinate, select, sin, smoothstep, sqrt, step, storage, texture, uint, unpackUnorm2x16, vec2, vec3, vec4, varyingProperty, vertexIndex } from 'three/tsl';
import { cienCialUniforms, luminancjaWidocznosci, pozycjaWzglOka, widocznoscSlonca3D } from '../slonce/cienCial.js';
import { biuraTN } from '../ringStocznia/biuraTN.js';
import { swiatloPlanety } from '../slonce/swiatloPlanety.js';
import { lampyKanalu, sloncePunktu, swiatloPortu } from '../swiatloKanalu.js';
import { nieboRingu, posrednieRingu, slonceRingu } from '../ringStocznia/cienPortu21.js';
import { zeZrodel } from '../swiatloZrodel.js';
import { swiatloRingu } from '../ringStocznia/swiatloRingu.js';
import { odLiniiTunelu, odListew } from '../ringSzeroki/lampyToru.js';
import { CIEN, LINIE_TUNELU, SRODEK_CZOLA, WARSTW, ZAWIAS } from './geometria21.js';
import { barwaZaruTSL, ladowanieTSL, zarHamulcaTSL } from './falaToru.js';
import { BITY_OSWIETLENIA, OSWIETLENIE, POD_PRAD, RODZAJ, TRYB, WYSOKOSC_SWIATA, Z_TORU } from './rozklad21.js';
import { OKRES_DROGI, Z_POKLADU } from './siecToru21.js';

/** Światło, które wraca od złotych ścian kanału na ciemny grafit obudowy rampy: tyle, żeby było widać materiał (wzór `rampa.png`). */
const ODBICIE_KANALU = [.41, .32, .265];
const rowne = (a, b, d) => step(abs(a.sub(b)), d);
const los2 = (p) => fract(sin(dot(p, vec2(127.1, 311.7))).mul(43758.5453));

/** Pozycja i normalna wierzchołka: z atrybutów części (pełny model) albo z puli narożników (średnie, dalekie, wstęga). */
function zrodloAtrybuty(U) {
  return () => {
    // Palce platformy gracza odchylają się od burty wokół zawiasu w swoim gnieździe (czwarta składowa normalnej, `znakujPalce`).
    // Ta sama płaszczka wozi statki na pasach bocznych (`tor3.z` ≠ 0): tam palce trzymają zawsze.
    const n4 = attribute('norm4', 'vec4'), p = positionGeometry.toVar(), n = n4.xyz.toVar();
    If(abs(n4.w).greaterThan(.02).and(abs(attribute('tor3', 'vec4').z).lessThan(1)), () => {
      const s = step(0, n4.w).mul(2).sub(1), os = vec2(n4.w.mul(ZAWIAS), select(s.greaterThan(0), U.uchwyt.x, U.uchwyt.y)), a = U.otwarcie.mul(s), c = cos(a), si = sin(a), d = p.yz.sub(os).toVar();
      p.assign(vec3(p.x, d.x.mul(c).add(d.y.mul(si)).add(os.x), d.y.mul(c).sub(d.x.mul(si)).add(os.y))); n.assign(vec3(n.x, n.y.mul(c).add(n.z.mul(si)), n.z.mul(c).sub(n.y.mul(si))));
    });
    return { p, n, k: attribute('kolor', 'vec4'), jest: null, luna: n4.w };
  };
}
/** Kod wody w kaskadach Klifu: świeci jak zwykłe światło, a jasność strug płynie w dół. */
const KOD_WODY = .88;
/** Łuna lamp na czole miasta: barwa (lampy są ciepłe, a kamień jasny). */
const LUNA = [1, .82, .58];
/** Łuna lamp we wnętrzach kolei i na pokładzie (tam barwa i moc jak w `lewa21/material.js`, bo stoją obok siebie). */
const LUNA_WNETRZA = [1, .86, .66], LUNA_POKLADU = [1.55, 1.19, .775];
export function zrodloPuli(pula) {
  const a = storage(pula.a, 'vec4', pula.a.count).toReadOnly().setName('torPulaA' + pula.nazwa), b = storage(pula.b, 'uvec2', pula.b.count).toReadOnly().setName('torPulaB' + pula.nazwa);
  return () => {
    // część w lustrze (skala wzdłuż X ujemna) bierze narożniki trójkąta w odwrotnej kolejności
    const e = attribute('tor2', 'vec4'), jest = float(vertexIndex).lessThan(e.y), v0 = uint(vertexIndex), rog = v0.mod(uint(3)), wLustrze = v0.sub(rog).add(uint(3).sub(rog).mod(uint(3)));
    const nr = uint(e.x.add(.5)).add(select(jest, select(attribute('tor3', 'vec4').x.lessThan(0), wLustrze, v0), uint(0))), A = a.element(nr).toVar(), B = b.element(nr).toVar(), wys = B.y.shiftRight(uint(16)).toVar(), l = float(wys.shiftRight(uint(8))).div(255);
    const u = floor(A.w.div(2048)).toVar(), v = A.w.sub(u.mul(2048)), q = vec2(u, v).div(2047).mul(2).sub(1).toVar(), z = float(1).sub(abs(q.x)).sub(abs(q.y)).toVar(), t = max(z.negate(), 0);
    return { p: A.xyz, n: normalize(vec3(q.x.sub(q.x.greaterThanEqual(0).select(t, t.negate())), q.y.sub(q.y.greaterThanEqual(0).select(t, t.negate())), z)), k: vec4(unpackUnorm2x16(B.x), unpackUnorm2x16(B.y).x, float(wys.bitAnd(uint(255))).div(255)), jest, luna: l.mul(l) };
  };
}

/**
 * Punkt części w układzie egzemplarza → metry sceny od początku grupy. `U` — uniformy toru. Zwraca też oś i normalną.
 * Na obwodzie (`TRYB.wiraz` + numer miejsca w `U.wiraz`) część jest wygięta wzdłuż łuku i położona razem z torem: miejsce niesie przechył,
 * skręcenie na metr i krzywiznę w lewo i w górę w osiach środka części, potem pochylenie. Wzór z lustrem na procesorze: `wygnijPunkt` w `luk21.js`.
 * Drugi wektor miejsca: (pochylenie, bok środka od osi kanału, przesunięcie w bok i w górę dla świateł wnętrza), pola w `luk21.js`: `wpiszMiejsce`.
 */
export function ustawienie(U, p, n, { t0, t1, t3 }) {
  // dalej od osi ringu łuk jest dłuższy: części miasta A sięgają 5 km w bok, więc rosną razem z nim i stykają się bez szpar
  const naLuku = select(t3.w.greaterThan(BITY_OSWIETLENIA - 1).and(t3.y.lessThan(.5)), p.y.add(t3.z).mul(U.krzywizna).mul(2).add(1), float(1)), podpora = abs(t3.y.sub(TRYB.podpora)).lessThan(.5), x = p.x.mul(select(podpora, float(1), t3.x)).mul(naLuku).toVar(), wiraz = t3.y.greaterThan(TRYB.wiraz - .5), roll = float(0).toVar(), miejsce = vec4(0, 0, 0, 0).toVar();
  const nx = n.x.mul(select(t3.x.lessThan(0), float(-1), float(1))).toVar();      // lustro wzdłuż toru
  // podpora rampy: trzon (60…740 m) rozciąga się do wysokości na tej planecie, głowica i stopa zostają
  const h = t3.x.sub(1000), zp = select(p.z.greaterThan(739), p.z.add(h), select(p.z.greaterThan(60), p.z.add(h.mul(p.z.sub(60)).div(680)), p.z));
  const z = select(podpora, zp, p.z).toVar(), wys = float(0).toVar(), nach = vec2(cos(t1.y), sin(t1.y)).toVar();
  const q = vec3(x.mul(nach.x).sub(z.mul(nach.y)), p.y, x.mul(nach.y).add(z.mul(nach.x))).toVar();
  If(abs(t3.y.sub(TRYB.rampa)).lessThan(.5), () => {
    // ta sama gładka krzywa na rampie do miasta B i, odwrócona, na zejściu z miasta A i na zjeździe pustych platform za Koroną (`trasa.osPustej`)
    const g = clamp(t1.x.add(x).sub(U.rampa.x).div(U.rampa.y), 0, 1).toVar(), d = clamp(t1.x.add(x).sub(U.rampa.z).div(U.rampa.w), 0, 1).toVar(), e = clamp(t1.x.add(x).sub(U.rampa.x).sub(U.rampa.y).div(U.rampa.y), 0, 1).toVar();
    wys.assign(g.mul(g).mul(float(3).sub(g.mul(2))).add(1).sub(d.mul(d).mul(float(3).sub(d.mul(2)))).sub(e.mul(e).mul(float(3).sub(e.mul(2)))).mul(-Z_TORU));
    const tg = g.mul(g.oneMinus()).sub(e.mul(e.oneMinus())).div(U.rampa.y).sub(d.mul(d.oneMinus()).div(U.rampa.w)).mul(-6 * Z_TORU), c = float(1).div(sqrt(tg.mul(tg).add(1))); nach.assign(vec2(c, tg.mul(c)));
    q.assign(vec3(x.sub(z.mul(nach.y)), p.y, z.mul(nach.x).add(wys)));
  });
  const os = vec2(cos(t0.w), sin(t0.w)).toVar(), y = q.y.sub(x.mul(x).mul(U.krzywizna)).toVar();     // przęsło jest proste, ring nie: 7 cm na końcach
  const nn = vec3(nx.mul(nach.x).sub(n.z.mul(nach.y)), n.y, nx.mul(nach.y).add(n.z.mul(nach.x))).toVar();
  if (U.wiraz) If(wiraz, () => {
    const nr = int(t3.y.sub(TRYB.wiraz).add(.5)).mul(2).toVar(), A = U.wiraz.element(nr).toVar(), kat = float(0).toVar(), d = A.y.mul(x).toVar(), cd = cos(d).toVar(), sd = sin(d).toVar(); miejsce.assign(U.wiraz.element(nr.add(1))); kat.assign(miejsce.x);
    const w = vec2(p.y.mul(cd).sub(z.mul(sd)), p.y.mul(sd).add(z.mul(cd))).toVar(), m = vec2(n.y.mul(cd).sub(n.z.mul(sd)), n.y.mul(sd).add(n.z.mul(cd))).toVar(), X = x.mul(float(1).sub(dot(A.zw, w))).toVar(), nX = nx.sub(x.mul(dot(A.zw, m))).toVar();      // normalna prostopadła do wygiętej stycznej (1, k·x)
    w.addAssign(A.zw.mul(x.mul(x).mul(.5))); m.addAssign(A.zw.mul(x.mul(nx)));
    const c = cos(A.x).toVar(), s = sin(A.x).toVar(), Y = w.x.mul(c).sub(w.y.mul(s)), Z = w.x.mul(s).add(w.y.mul(c)).toVar(), nZ = m.x.mul(s).add(m.y.mul(c)).toVar(), ck = cos(kat).toVar(), sk = sin(kat).toVar();
    y.assign(Y); q.assign(vec3(X.mul(ck).sub(Z.mul(sk)), Y, X.mul(sk).add(Z.mul(ck)))); nn.assign(vec3(nX.mul(ck).sub(nZ.mul(sk)), m.x.mul(c).sub(m.y.mul(s)), nX.mul(sk).add(nZ.mul(ck)))); roll.assign(A.x.add(d));
  });
  return { wiraz, roll, miejsce, poz: vec3(q.x.mul(os.x).sub(y.mul(os.y)), q.x.mul(os.y).add(y.mul(os.x)), q.z).add(t0.xyz), os, x, z: q.z, N: vec3(nn.x.mul(os.x).sub(nn.y.mul(os.y)), nn.x.mul(os.y).add(nn.y.mul(os.x)), nn.z) };
}

/** Piksel należy do tej postaci? Szum piksela dzieli pas progu między dwa poziomy (wzór jak `maskaLod` domów miasta). */
function maskaPoziomu(odl, blisko, daleko, pas) {
  const n = fract(fract(dot(screenCoordinate.xy, vec2(.06711056, .00583715))).mul(52.9829189));
  const od = select(blisko.greaterThan(0), smoothstep(blisko.mul(1 - pas), blisko.mul(1 + pas), odl), float(1)), po = smoothstep(daleko.mul(1 - pas), daleko.mul(1 + pas), odl);
  Discard(n.greaterThanEqual(od).or(n.lessThan(po)));
}

/** Tarcza planety w odbiciu: jasna strona dzienna, miękki brzeg. */
export function planetaWOdbiciu(P, R, miekko) {
  const C = cienCialUniforms, doB = C.poswiata.xyz.sub(P), r = max(C.poswiata.w, 1), o = doB.div(r).toVar(), wzdluz = dot(o, R).toVar(), bok = o.sub(R.mul(wzdluz)).toVar(), h = length(bok).toVar();
  const kula = smoothstep(float(1).add(miekko), float(1).sub(miekko), h).mul(smoothstep(0, .2, wzdluz)).mul(step(.5, C.poswiata.w));
  const n = bok.negate().sub(R.mul(sqrt(max(float(1).sub(h.mul(h)), 0)))), dzien = max(dot(n, normalize(C.slonce.xyz.sub(C.poswiata.xyz).add(vec3(0, 0, 1e-3)))), 0);
  return C.poswiataBarwa.mul(1 / Math.PI).mul(kula).mul(dzien.mul(.85).add(.06));
}
export { swiatloPlanety };

/** Cień z map wysokości: własne przęsło i poprzednie (Słońce świeci zawsze zza rufy), dwuliniowo z czterech próbek. */
export function cienZMapy(U, tekstura) {
  const cienie = texture(tekstura), rzuty = U.rzuty;
  return (warstwy, m) => {
    const S = select(warstwy.lessThan(-1.5), float(0), float(1)).toVar();      // −2: pod miastem, bez Słońca
    If(warstwy.greaterThan(-.5), () => {
      const pop = floor(warstwy.add(.5).div(WARSTW)).toVar(), wl = floor(warstwy.add(.5)).sub(pop.mul(WARSTW)).toVar();
      Loop(select(pop.greaterThan(.5), int(2), int(1)), ({ i: ktory }) => {
        const drugi = float(ktory).toVar(), w = int(mix(wl, pop.sub(1), drugi).add(.5)).toVar(), x = m.x.add(U.krok.mul(drugi)), r = rzuty.element(w).toVar();
        const u = vec2(x.sub(r.x.mul(m.z)).sub(CIEN.x0), m.y.sub(r.y.mul(m.z)).sub(CIEN.y0)).div(CIEN.krok).sub(.5).toVar(), i = floor(u).toVar(), f = u.sub(i).toVar();
        const pr = (dx, dy) => { const q = ivec2(clamp(i.add(vec2(dx, dy)), vec2(0), vec2(CIEN.nx - 1, CIEN.ny - 1))); return clamp(m.z.sub(cienie.load(q).depth(w).r).add(13).div(9), 0, 1); };
        const wMapie = step(-.5, u.x).mul(step(-.5, u.y)).mul(step(u.x, CIEN.nx)).mul(step(u.y, CIEN.ny));
        S.assign(min(S, mix(float(1), mix(mix(pr(0, 0), pr(1, 0), f.x), mix(pr(0, 1), pr(1, 1), f.x), f.y), wMapie)));
      });
    });
    return S;
  };
}

/**
 * Cień czoła miasta na punkcie `m` w osiach jego krawędzi (metry, Z od osi pasów) o normalnej `n`: 1 — Słońce świeci. Środek czoła ma
 * dokładniejszą warstwę. `U.czola`: po trzy wektory na czoło — u i v obu warstw oraz kierunek ku Słońcu z drogą krawędzi.
 */
export function cienCzola(U, tekstura) {
  const mapa = texture(tekstura);
  return (nr, m, n) => {
    const S = float(1).toVar(), nr_ = int(floor(float(nr).add(.5))).toVar(), k = nr_.mul(5).toVar(), cala = step(SRODEK_CZOLA, abs(m.y)).toVar(), P = m.add(n.mul(cala.mul(24).add(14))).toVar(), kt = k.add(int(cala).mul(2)).toVar(), A = U.czola.element(kt).toVar(), B = U.czola.element(kt.add(1)).toVar(), L = U.czola.element(k.add(4)).toVar();
    const q = vec2(dot(P, B.xyz).add(B.w), dot(P, A.xyz).add(A.w)).sub(.5).toVar(), i = floor(q).toVar(), f = q.sub(i).toVar(), d = dot(P, L.xyz).toVar(), w = int(U.warstwaCzol).add(nr_.mul(2)).add(int(cala)).toVar(), zapas = cala.mul(55).add(26).toVar();
    If(q.x.greaterThan(0).and(q.y.greaterThan(0)).and(q.x.lessThan(CIEN.nx - 2)).and(q.y.lessThan(CIEN.ny - 2)), () => {
      const pr = (dx, dy) => clamp(d.sub(mapa.load(ivec2(i.add(vec2(dx, dy)))).depth(w).r).add(zapas.mul(1.6)).div(zapas), 0, 1);
      S.assign(mix(mix(pr(0, 0), pr(1, 0), f.x), mix(pr(0, 1), pr(1, 1), f.x), f.y));
    });
    return S;
  };
}

/**
 * `U` — uniformy (`uniformyToru`), `slonce` — kierunek ku Słońcu, `mapy` — { blacha, biura, cienie }.
 * `pula` — bufor narożników (null = atrybuty), `maska` — odrzucanie pikseli w pasie progu, `cienWierzcholka` — dalekie poziomy.
 * `cienPokladu` — cień Słońca lewej strony ringu dla punktu (droga od początku jej siatek, bok, wysokość) i normalnej (`cien.naBryle` z `src/3d/lewa21/cien.js`) albo null.
 */
export function materialToru({ U, slonce, mapy, pula = null, maska = false, cienWierzcholka = false, cienPokladu = null, nazwa }) {
  const mat = new THREE.MeshBasicNodeMaterial(), zrodlo = pula ? zrodloPuli(pula) : zrodloAtrybuty(U), wspolne = swiatloRingu();
  // czwarte składowe: vTorPz — wysokość od osi pasów, vTorMo — oświetlenie, vTorNsb — bok od osi kanału
  const vPz = varyingProperty('vec4', 'vTorP'), vMo = varyingProperty('vec4', 'vTorM'), vN = varyingProperty('vec4', 'vTorN'), vNb = varyingProperty('vec4', 'vTorNs'), vK = varyingProperty('vec4', 'vTorK'), vI = varyingProperty('vec4', 'vTorI'), vO = varyingProperty('vec4', 'vTorO');
  mat.name = nazwa;

  const cienToru = cienZMapy(U, mapy.cienie), odCzola = cienCzola(U, mapy.cienie);

  mat.positionNode = Fn(() => {
    const t0 = attribute('tor0', 'vec4'), t1 = attribute('tor1', 'vec4'), t2 = attribute('tor2', 'vec4'), t3 = attribute('tor3', 'vec4'), g = zrodlo(), W = ustawienie(U, g.p, g.n, { t0, t1, t3 });
    const oswietlenie = floor(t3.w.add(.5).div(BITY_OSWIETLENIA)).toVar(), nr = t3.w.sub(oswietlenie.mul(BITY_OSWIETLENIA)).toVar(), swiatlo = floor(nr.add(.5).div(8)).toVar(), rodzaj = nr.sub(swiatlo.mul(8)).toVar(), wstecz = select(abs(rodzaj.sub(RODZAJ.statek)).lessThan(.5).and(t3.z.greaterThan(0)).or(abs(t3.z.sub(POD_PRAD)).lessThan(.1)), float(-1), float(1)).toVar();
    // łuna lamp z wypieku: czoła miast i części miasta A; w platformie ta sama składowa normalnej niesie zawias palca
    const zLuna = abs(rodzaj.sub(RODZAJ.czolo)).lessThan(.5).or(oswietlenie.greaterThan(.5).and(abs(rodzaj.sub(RODZAJ.platforma)).greaterThan(.5)));
    vN.assign(vec4(g.n, select(zLuna, max(g.luna, 0).mul(4), select(t3.y.lessThan(.495), t3.y.div(.49), float(0))))); vK.assign(g.k);
    // punkt w osiach przęsła, na którym stoi: X od jego środka, Y od osi pasa głównego, Z od osi pasów; w rurze zjazdu od osi rury
    const wys = W.z.add(t0.z).sub(Z_TORU).toVar(), m = vec3(W.x.mul(wstecz).add(t2.w), g.p.y.mul(wstecz).add(t3.z).add(W.miejsce.z), select(W.wiraz, select(W.miejsce.w.greaterThan(WYSOKOSC_SWIATA / 2), wys, g.p.z.add(W.miejsce.w)), wys)).toVar();
    vPz.assign(vec4(g.p, wys)); vMo.assign(vec4(m, oswietlenie)); vNb.assign(vec4(W.N, g.p.y.mul(wstecz).add(select(W.wiraz, W.miejsce.y, t3.z))));
    const wA = oswietlenie.greaterThan(.5);      // części miasta A nie mają mapy cienia toru: jedzie tam droga lica portalu
    vI.assign(vec4(rodzaj, swiatlo, select(wA, t2.z, cienWierzcholka ? cienToru(select(wA, float(-1), t2.z), m) : select(W.wiraz, W.roll.negate().sub(10), t2.z)), t1.x.sub(t2.w)));      // na obwodzie nie ma mapy cienia, jedzie tam przechył
    vO.assign(vec4(W.os.mul(wstecz), t1.zw));
    return g.jest ? select(g.jest, W.poz, t0.xyz) : W.poz;
  })();

  mat.colorNode = Fn(() => {
    const P = pozycjaWzglOka().toVar(), odl = length(P).toVar();
    if (maska) maskaPoziomu(odl, vO.z, vO.w, U.pas);
    const vP = vPz.xyz, vM = vMo.xyz, p = vP, k = vK.toVar(), kod = k.a, n = normalize(vN.xyz).toVar(), N = normalize(vNb.xyz).toVar(), V = P.div(odl).negate().toVar(), os = vO.xy, L = vec3(slonce).toVar();
    const dx = vec3(0).toVar(), dy = vec3(0).toVar(); dx.assign(dFdx(p)); dy.assign(dFdy(p));       // pochodne przed gałęziami (pułapka 29)
    const nv = clamp(dot(N, V), 0, 1).toVar(), F = pow(nv.oneMinus(), 4).toVar(), F5 = pow(nv.oneMinus(), 5).toVar(), R = N.mul(dot(N, V).mul(2)).sub(V).toVar();
    // osie toru: wzdłuż, od planety, w górę
    const oswietlenie = floor(vMo.w.add(.5)).toVar(), wMiescieA = oswietlenie.greaterThan(.5), naLuku = cienWierzcholka ? float(0).lessThan(-1) : vI.z.lessThan(-5).and(wMiescieA.not()), przechyl = select(naLuku, vI.z.negate().sub(10), float(0)).toVar(), cP = cos(przechyl).toVar(), sP = sin(przechyl).toVar(), warstwaCienia = select(naLuku, float(-1), vI.z).toVar();
    const doToru = (v) => { const y = v.y.mul(os.x).sub(v.x.mul(os.y)); return vec3(dot(v.xy, os), y.mul(cP).add(v.z.mul(sP)), v.z.mul(cP).sub(y.mul(sP))); }, nT = doToru(N).toVar(), rodzaj = floor(vI.x.add(.5)).toVar(), nrSwiatla = floor(vI.y.add(.5)).mod(16).toVar();
    // platforma wjeżdżająca w portal: przed jego licem świeci na nią pokład, za nim rura
    const przedLicem = rowne(oswietlenie, OSWIETLENIE.portal, .5).mul(step(vI.w.add(vM.x), vI.z)).toVar(), naPokladzie = max(rowne(oswietlenie, OSWIETLENIE.poklad, .5), przedLicem).toVar(), wypiek = rowne(oswietlenie, OSWIETLENIE.wnetrze, .5).toVar();
    const fabryka = rowne(rodzaj, RODZAJ.fabryka, .5).toVar(), statek = rowne(rodzaj, RODZAJ.statek, .5).toVar(), czolo = rowne(rodzaj, RODZAJ.czolo, .5).toVar();

    // ── Poszycie ──
    const a = abs(n), uv = mix(mix(p.xz, p.yz, step(a.y, a.x)), p.xy, step(max(a.x, a.y), a.z)).toVar(), dux = mix(mix(dx.xz, dx.yz, step(a.y, a.x)), dx.xy, step(max(a.x, a.y), a.z)), duy = mix(mix(dy.xz, dy.yz, step(a.y, a.x)), dy.xy, step(max(a.x, a.y), a.z));
    // Rysunek blachy ma okres 412 m, płyty fabryki 88 m: przy prędkości zostaje z nich średnia (reguła `rozmycie-ruchu`).
    const blacha = mix(texture(mapy.blacha, vec2(0)).sample(uv.div(412)).grad(dux.div(412), duy.div(412)).r, float(.712), U.rytm.z.mul(czolo.oneMinus())).toVar();
    const arkusz = blacha.mul(.83).add(.52).toVar();
    If(fabryka.greaterThan(.5), () => {
      const v = uv.y.div(33), u = uv.x.div(88).add(los2(vec2(floor(v), 7)).mul(5)), gladkie = step(kod, .05).mul(U.rytm.y.oneMinus()), ton = los2(vec2(floor(u), floor(v)));
      const px = max(max(length(dux), length(duy)), .02).toVar(), linia = (q, okres) => smoothstep(px.add(.35), px.mul(.2), float(.5).sub(abs(fract(q).sub(.5))).mul(okres)).mul(min(float(.62).div(px), 1)), szew = max(linia(u, 88), linia(v, 33));      // szczelina 0,6 m: cieńsza od piksela blednie zamiast grubieć
      arkusz.assign(blacha.mul(.34).add(.80).mul(mix(1, ton.mul(.13).add(.935).mul(szew.mul(-.22).add(1)), gladkie)));
    });
    arkusz.assign(mix(arkusz, 1, max(statek, rowne(rodzaj, RODZAJ.wstega, .5))));
    const baza = k.rgb.mul(arkusz).toVar();

    // ── Światło: natężenie E (biel prosto w Słońcu = 0,8), połysk i odbicie otoczenia ──
    const E = vec3(0).toVar(), polysk = vec3(0).toVar(), wOdbiciu = vec3(0).toVar(), szyba = rowne(kod, .35, .03).toVar(), miedz = rowne(kod, .17, .03).mul(fabryka).toVar(), niebo = float(1).toVar();
    If(naPokladzie.greaterThan(.5), () => {
      const nl = max(dot(N, L), 0).toVar(), S = float(1).toVar(), bok = vNb.w, wys = vPz.w, z = wys.add(Z_TORU).toVar(), sD = vI.w.add(vM.x).toVar(), ls = doToru(L).toVar();
      if (!cienWierzcholka) If(nl.greaterThan(0), () => {
        const droga = sD.sub(floor(sD.div(OKRES_DROGI).add(.5)).mul(OKRES_DROGI)).toVar();      // bez przesunięcia, które rozdziela światło platform na sąsiednich szynach
        if (cienPokladu) If(z.greaterThan(Z_POKLADU - 60), () => { S.assign(cienPokladu(vec3(droga.add(U.doPokladu), bok, z), nT)); });
        // pod pokładem świeci tylko to, co wpada otworem: promień ku Słońcu musi przejść przez jego prostokąt
        const glab = max(float(Z_POKLADU).sub(z), 0).toVar();
        If(glab.greaterThan(4), () => {
          const q = vec2(droga, bok).add(ls.xy.div(max(ls.z, .05)).mul(glab)).toVar(), miekko = glab.mul(.12).add(4).toVar(), widac = float(0).toVar();
          Loop(U.otwory.ile, ({ i }) => { const o = U.otwory.a.element(i), d = min(min(q.x.sub(o.x), o.y.sub(q.x)), min(q.y.sub(o.z), o.w.sub(q.y))); widac.assign(max(widac, smoothstep(miekko.negate(), miekko, d))); });
          S.mulAssign(widac);
        });
        If(odl.lessThan(16000), () => {        // cień platform i statków, które stoją albo jadą obok
          Loop(U.cienie.ile, ({ i }) => {
            const A = U.cienie.a.element(i), B = U.cienie.b.element(i), q = vec2(sD, bok), sx = ls.xy.div(max(ls.z, .05)), dol = max(B.x.sub(wys), 0), gora = max(B.y.sub(wys), 0);
            const sdf = (h) => { const w = abs(q.add(sx.mul(h)).sub(A.xy)).sub(A.zw); return max(w.x, w.y); }, m = min(sdf(dol), min(sdf(dol.add(gora).mul(.5)), sdf(gora)));
            S.mulAssign(mix(float(1), smoothstep(-30, 30, m), step(wys, B.x.add(2)).mul(B.z)));
          });
        });
      });
      const Es = vec3(swiatloPortu(N, L, S.mul(.86), N.z.mul(.37).add(.48), false)).toVar(), Ek = vec3(lampyKanalu(P, N)).toVar(), luna = vec3(...LUNA_POKLADU).mul(vN.w).toVar();
      E.assign(Es.add(Ek.div(dot(Ek, vec3(.2126, .7152, .0722)).mul(1.6).add(1))).add(luna).add(swiatloPlanety(P, N).mul(.6)).add(.021));
      const nh = max(dot(N, normalize(V.add(L))), 0).toVar(), blask = nl.mul(S).mul(dot(Es, vec3(.3333))).toVar();
      polysk.assign(vec3(1, .97, .925).mul(blask).mul(pow(nh, 26)).mul(F5.mul(3).add(1)).mul(.12));
      wOdbiciu.assign(planetaWOdbiciu(P, R, float(.3)).add(vec3(.012, .017, .028).mul(R.z.mul(.5).add(1))).add(luna.mul(.45)));
    }).ElseIf(nrSwiatla.lessThan(.5), () => {
      const wid = vec3(widocznoscSlonca3D(P)).toVar(), lum = float(luminancjaWidocznosci(wid)).toVar(), wstega = rowne(rodzaj, RODZAJ.wstega, .5), nl = mix(max(dot(N, L), 0), float(.33), wstega).toVar(), cien = float(1).toVar();      // wstęga nie ma kierunków brył: średnie światło
      const ls = doToru(L).toVar();
      const sD = vI.w.add(vM.x).toVar();                                             // droga punktu od początku `E.s0`
      If(czolo.greaterThan(.5), () => { cien.assign(odCzola(vI.z, vM, n)); })
        .Else(() => { if (cienWierzcholka) cien.assign(vI.z);
      else If(nl.greaterThan(0).and(lum.greaterThan(.002)), () => { cien.assign(mix(cienToru(warstwaCienia, vM), 1, smoothstep(26000, 34000, odl))); });
        // czoło miasta zasłania Słońce także torowi i statkom przy krawędzi
        const kB = step(abs(sD.sub(U.czola.element(9).w)), abs(sD.sub(U.czola.element(4).w))).toVar(), xK = sD.sub(select(kB.greaterThan(.5), U.czola.element(9).w, U.czola.element(4).w)).toVar();
        if (!cienWierzcholka) If(abs(xK).lessThan(5000).and(nl.greaterThan(0)).and(U.warstwaCzol.greaterThan(-.5)).and(warstwaCienia.greaterThan(-1.5)), () => { cien.mulAssign(odCzola(kB, vec3(xK, vM.yz), nT)); });
      });
      if (!cienWierzcholka) If(nl.greaterThan(0).and(odl.lessThan(16000)), () => {        // cień Atlasa, statków i ich platform na torze
        Loop(U.cienie.ile, ({ i }) => {
          const A = U.cienie.a.element(i), B = U.cienie.b.element(i), q = vec2(vI.w.add(vM.x), vM.y), sx = ls.xy.div(max(ls.z, .05)), dol = max(B.x.sub(vM.z), 0), gora = max(B.y.sub(vM.z), 0);
          const sdf = (h) => { const w = abs(q.add(sx.mul(h)).sub(A.xy)).sub(A.zw); return max(w.x, w.y); }, m = min(sdf(dol), min(sdf(dol.add(gora).mul(.5)), sdf(gora)));
          cien.mulAssign(mix(float(1), smoothstep(-14, 14, m), step(vM.z, B.x.add(2)).mul(B.z)));
        });
      });
      const { s: zaOkretami, okolica } = slonceRingu(P, N, { bezposrednie: false, kiedy: lum.greaterThan(.002) }); niebo.assign(nieboRingu(lum, okolica));
      cien.mulAssign(zaOkretami);      // okręty spoza listy toru; Atlas i statki toru leżą już w swoich skrzynkach, więc nic nie ciemnieje dwa razy
      const s = wid.mul(cien).mul(vec3(1, .97, .925)).toVar(), H = normalize(V.add(L)), nh = max(dot(N, H), 0).toVar();
      E.assign(s.mul(nl).mul(.8)
        .add(zeZrodel(vec3(.84, .92, 1).mul(lum.mul(.17)).mul(max(dot(nT, vec3(-.351, .802, .481)).mul(.9).add(.1), 0))      // światło odbite od otwartej strony (lampa „Wypełnienie” sceny z Blendera)
          .add(swiatloPlanety(P, N)).add(wid.mul(vec3(.046, .044, .040))).add(.017), posrednieRingu(P, N, okolica, wid, .8))));      // i światło, które wraca od sąsiednich brył
      polysk.assign(s.mul(min(nl.mul(4), 1)).mul(pow(nh, mix(float(26), 220, szyba)).mul(mix(float(.11), 1.6, szyba)).mul(F5.mul(3).add(1))));
      wOdbiciu.assign(planetaWOdbiciu(P, R, mix(float(.35), .05, szyba)).add(vec3(.010, .015, .027).mul(R.z.mul(.5).add(1)).mul(niebo)));
      polysk.addAssign(s.mul(miedz).mul(pow(nh, 14)).mul(k.rgb).mul(1.5));
      // Tor główny nad lądem ringu: listwy po bokach szyny, a w tunelu linie rury i nic poza nimi.
      const naLadzie = floor(vI.y.div(16).add(.03)).mod(4).toVar();
      If(naLadzie.greaterThan(1.5), () => { E.assign(odLiniiTunelu(vP.yz, nT.yz)); polysk.assign(vec3(0)); wOdbiciu.assign(E.mul(.12)); })
        .ElseIf(naLadzie.greaterThan(.5), () => { E.addAssign(odListew(vP.yz, nT.yz)); });
    }).Else(() => {
      const rT = doToru(R).toVar(), rl = max(dot(rT.yz, rT.yz), .0004).toVar(), gladka = max(szyba.mul(step(.5, n.z)), .25).toVar();
      // Przęsła mają różne lampy (studnia, nawa, muszla): przy granicy światło sąsiada przechodzi w nasze i na odwrót. Oba zestawy liczy
      // jedna pętla, a liczba linii jest uniformem: rozwinięta i powtórzona pętla kompilowała się na karcie trzy sekundy zamiast jednej.
      const wsp = smoothstep(346, 1546, abs(vM.x)).toVar(), obok = select(vM.x.greaterThan(0), floor(vI.y.div(256)).mod(16), floor(vI.y.div(16)).mod(16)).toVar(), zwrot = select(vM.x.greaterThan(0), float(1), float(-1)).toVar();
      wsp.mulAssign(step(.5, abs(obok.sub(nrSwiatla))));
      Loop(select(wsp.greaterThan(.004), int(2), int(1)), ({ i: ktory }) => {
        const drugi = float(ktory).toVar(), nr0 = mix(nrSwiatla, obok, drugi).toVar(), waga = mix(wsp.oneMinus(), wsp, drugi).toVar(), x = vM.x.sub(U.krok.mul(zwrot).mul(drugi)).toVar();
        const nr = int(nr0.sub(.5)).mul(LINIE_TUNELU).toVar(), tlo = U.linie.tlo.element(int(nr0.sub(.5))).rgb.toVar(), e = tlo.mul(nT.z.mul(-.12).add(1)).toVar(), o = vec3(0).toVar();
        Loop(U.linie.ile, ({ i }) => {
          const A = U.linie.a.element(nr.add(i)).toVar(), B = U.linie.b.element(nr.add(i)).toVar(), C = U.linie.c.element(nr.add(i)).toVar(), d = A.xy.sub(vM.yz).toVar(), dl = max(length(d), 1).toVar(), l = d.div(dl).toVar();
          // świetlny pas nieskończonej długości: E / π = jasność · szerokość · cos · cos / (2 · odległość); lampa krótsza — wzór odcinka
          const ku = select(dot(A.zw, A.zw).greaterThan(.1), max(dot(A.zw, l).negate(), 0), float(.64)), od = max(dot(nT.yz, l), 0).add(abs(nT.x).mul(.42)).add(.03);
          const e1 = x.sub(C.x).add(C.y), e2 = x.sub(C.x).sub(C.y), odcinek = e1.div(sqrt(e1.mul(e1).add(dl.mul(dl)))).sub(e2.div(sqrt(e2.mul(e2).add(dl.mul(dl))))).mul(.5), skraj = select(C.y.greaterThan(9e5), float(1), odcinek).toVar();
          const g = dl.mul(max(C.w, 0));
          // światło studni (C.w = −1): w jej szybie pełne, w nawie tylko pod otworem, bo resztę stropu zasłania jego brzeg
          const studnia = step(C.w, -.5), nadStropem = smoothstep(770, 900, vM.z), wSzybie = step(max(abs(vM.y), abs(x.sub(C.x))), 815), wolne = mix(smoothstep(850, 520, vM.z), float(1), smoothstep(1000, 760, abs(vM.y)));
          e.addAssign(B.rgb.mul(B.w).mul(ku).mul(od).mul(skraj).div(max(dl, B.w.mul(.55)).mul(2)).div(g.mul(g).add(1)).mul(mix(float(1), wolne, studnia)).add(B.rgb.mul(studnia.mul(nadStropem).mul(wSzybie).mul(.24))));
          // polerowana tafla: odbicie linii rozmyte tym mocniej, im dalej od tafli
          const t = dot(d, rT.yz).div(rl), bok = d.sub(rT.yz.mul(t)), w = B.w.mul(.5).add(t.mul(.045)).add(3);
          o.addAssign(B.rgb.mul(C.z).mul(skraj).mul(step(0, t)).mul(B.w.div(w.mul(1.9))).mul(exp(dot(bok, bok).div(w.mul(w)).negate())));
        });
        E.addAssign(e.mul(waga)); wOdbiciu.addAssign(o.mul(gladka).add(e.mul(.12)).add(dot(tlo, vec3(.2126, .7152, .0722)).mul(vec3(.40, .46, .48))).mul(waga));
      });
    });
    E.addAssign(vec3(...LUNA).mul(vN.w).mul(czolo));
    // Wnętrza kolei w mieście A: rozproszone światło jest w wypieku (z odbiciami od ścian i zasłonami), linie zestawu zostają w odbiciu posadzki.
    If(wypiek.greaterThan(.5), () => { E.assign(vec3(...LUNA_WNETRZA).mul(vN.w).add(.006)); });
    // Góra rampy wychodzi z tunelu do kanału miasta i dostaje jego światło (`swiatloPortu`, jak przęsła ringu).
    If(rowne(rodzaj, RODZAJ.rampa, .5).greaterThan(.5).and(vM.z.greaterThan(700)), () => { const punkt = sloncePunktu(N); E.assign(mix(E, swiatloPortu(N, L, .86, N.z.mul(.37).add(.48), true, { punkt }), smoothstep(700, 1100, vM.z)));
      // Ściany obudowy zwrócone ku planecie nie widzą Słońca ani lamp: świeci im tylko druga ściana kanału i nawierzchnia rampy.
      // W cieniu Ziemi zostaje z tego piąta część: tyle oddają lampy kanału.
      E.addAssign(vec3(...ODBICIE_KANALU).mul(zeZrodel(1, punkt.niebo.mul(.8).add(.2))).mul(max(nT.y.negate(), 0)).mul(N.z.abs().oneMinus()).mul(step(560, abs(p.y))).mul(smoothstep(700, 1100, vM.z))); });
    // Wyrzutnia stoi w kanale miasta A: do Bramy świeci jej jego światło, za Bramą już samo Słońce.
    // Za początkiem rampy to samo światło dostaje stacja przy Koronie miasta B i statki, które na niej stoją.
    const wKanale = max(smoothstep(500, -500, vI.w.add(vM.x).sub(U.czola.element(4).w)), step(U.rampa.x, vI.w.add(vM.x))).mul(smoothstep(700, 1100, vM.z)).mul(czolo.oneMinus()).mul(step(nrSwiatla, .5)).mul(select(wMiescieA, float(0), float(1))).toVar();
    If(wKanale.greaterThan(.004), () => { E.assign(mix(E, swiatloPortu(N, L, .86, N.z.mul(.37).add(.48), true), wKanale)); });
    E.addAssign(wspolne.walka(N, P));
    // Szczeliny cewek mają 42–78 m szerokości i mapa cienia (7 m) ich nie rozróżnia: ich wnętrze ściemnia przekrój.
    If(abs(rodzaj.sub(RODZAJ.szyny)).lessThan(.5).or(abs(rodzaj.sub(RODZAJ.rampa)).lessThan(.5)), () => {
      const glowna = smoothstep(-474, -500, p.z).mul(step(abs(p.y), 300)).mul(step(150, abs(p.y))), boczna = smoothstep(-268, -292, p.z).mul(step(abs(abs(p.y).sub(1550)), 25)); E.mulAssign(max(glowna, boczna).mul(-.72).add(1));
    });
    // blask fali: cewki pod platformą gracza oświetlają brzegi szczelin i spód platformy
    // (`U.gracz`: droga, siła, pół jasnego odcinka, wysokość platformy względem osi — mała płaszczka jedzie niżej)
    const ds = vI.w.add(vM.x).sub(U.gracz.x).mul(U.zwrot).toVar(), wys = p.z.add(U.gracz.w.mul(rowne(rodzaj, RODZAJ.platforma, .5)).mul(step(abs(vM.y.sub(p.y)), 1))).toVar();
    If(U.gracz.y.greaterThan(.5).and(rodzaj.greaterThan(2.5)).and(czolo.lessThan(.5)).and(abs(ds).lessThan(5200)).and(abs(p.y).lessThan(560)).and(wys.lessThan(-300)), () => {
      const u = max(abs(ds).sub(U.gracz.z), 0).div(U.gracz.z.mul(15 / 7)), sila = exp(u.mul(u).mul(-1.6)).mul(U.gracz.y), gl = smoothstep(-.25, .6, n.z), q1 = p.y.add(229).div(46), q2 = p.y.sub(252).div(56), wneka = smoothstep(-496, -480, wys);
      E.addAssign(vec3(.08, .50, .62).mul(sila).mul(gl).mul(float(1).div(q1.mul(q1).add(1)).add(float(1).div(q2.mul(q2).add(1)))).mul(.42).mul(wneka).mul(smoothstep(-300, -410, wys)).mul(smoothstep(560, 420, abs(p.y))));
    });
    // Efekt pędu: ładowanie, ślad kopa i żar hamulców rozjaśniają szynę główną daleko poza platformą.
    If(max(U.ped.x, max(U.ped.z, U.ped.w)).greaterThan(.004).and(abs(rodzaj.sub(RODZAJ.szyny)).lessThan(.5)), () => {
      const boczna = step(900, abs(p.y)).toVar(), q1 = mix(abs(p.y).sub(240).div(95), abs(p.y).sub(1550).div(210), boczna), blisko = float(1).div(q1.mul(q1).add(1)).mul(smoothstep(-.25, .6, n.z)), zar = zarHamulcaTSL(U.ped, ds, U.gracz.z).mul(boczna.oneMinus());
      E.addAssign(vec3(.12, .74, .95).mul(ladowanieTSL(U.ped, ds)).mul(mix(1.5, 1.9, boczna)).add(barwaZaruTSL(zar).mul(.8)).mul(blisko));
    });

    // ── Barwa ──
    const rytmOkien = U.rytm.x.mul(czolo.oneMinus());      // czoło miasta stoi w poprzek drogi: jego okna w pędzie nie migają
    const fres = F5.mul(.9).add(.035), kolor = baza.mul(E).mul(mix(float(1), .42, miedz)).add(polysk).add(wOdbiciu.mul(fres).mul(.55)).add(wOdbiciu.add(E.mul(.45)).mul(k.rgb).mul(miedz).mul(1.15)).toVar();
    If(szyba.greaterThan(.5), () => {
      // okna w ścianach mają wnętrza, a poziome tafle na klingach i posadzkach to polerowana czerń, w której widać otoczenie
      const v = vec3(dot(V.xy, os), V.y.mul(os.x).sub(V.x.mul(os.y)), V.z), wnetrza = biuraTN(p, n, v, float(0), E.mul(.5).add(niebo.mul(.05)), mapy.biura, dx.mul(rytmOkien.mul(3).add(1)), dy.mul(rytmOkien.mul(3).add(1))).mul(1.25);
      kolor.assign(mix(wnetrza, mix(vec3(.024, .040, .049), vec3(.034, .062, .074), step(.5, nrSwiatla)).mul(E), smoothstep(.55, .8, abs(n.z))).add(polysk).add(wOdbiciu.mul(F5.mul(.92).add(.065))));
    });
    If(rowne(kod, .47, .026).greaterThan(.5), () => { kolor.assign(vec3(.10, .065, .030).add(vec3(.27, .44, .49).mul(F).mul(niebo)).add(E.mul(.17)).add(polysk)); });
    If(kod.greaterThan(.55), () => { kolor.assign(k.rgb.mul(mix(float(.64), 1.89, step(.77, kod)).add(step(.98, kod).mul(1.05)))); });
    // Kaskady: jasne nici spływają po strudze (80–140 m/s), z daleka zostaje ich średnia.
    If(rowne(kod, KOD_WODY, .012).mul(czolo).greaterThan(.5), () => {
      const px = max(length(dx), length(dy)).toVar(), t = U.czas, nic = (sz, dl, v, z) => { const u = p.y.div(sz), k = floor(u), r = los2(vec2(k, z)), f = fract(p.z.add(p.x.mul(.6)).add(t.mul(v).mul(r.mul(.5).add(.75))).div(dl).add(r.mul(7))); return smoothstep(0, .35, f).mul(smoothstep(1, .45, f)).mul(smoothstep(0, .3, fract(u))).mul(smoothstep(1, .7, fract(u))); };
      const plynie = nic(7.5, 150, 118, 3).mul(1.2).add(nic(3.1, 74, 92, 11).mul(.9)).toVar();
      kolor.mulAssign(mix(plynie.mul(1.25).add(.42), float(.98), smoothstep(5, 26, px)));
    });
    // wsporniki w prześwitach między klingami przy prędkości, przy której ich rytm miga (reguła `rozmycie-ruchu`)
    If(vN.w.mul(czolo.oneMinus()).mul(step(vMo.w, .5)).greaterThan(.01), () => {      // w częściach miasta A ta składowa niesie łunę
      const y = p.y, wSzczelinie = max(step(-1420, y).mul(step(y, -470)), step(540, y).mul(step(y, 1405))).mul(smoothstep(-425, -470, p.z)); kolor.mulAssign(vN.w.mul(wSzczelinie).mul(-.6).add(1)); });
    return vec4(max(kolor, vec3(0)), 1);
  })();
  mat.map = mat.alphaMap = null;
  return mat;
}
