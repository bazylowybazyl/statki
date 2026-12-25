// PALMA NOVA: GRUNT I LUSTRA WODY. Jeden materiał na całą powierzchnię miasta: piasek, bulwary, ogrody, wzgórza z dżunglą i laguna. Granicę
// lądu i wody wybiera piksel z mapy odległości od brzegu, więc linia plaży jest gładka z każdej wysokości i nic się na niej nie ściga.
//
// RYSUNKI. Kafle 32 × 32 oczka z mapą wysokości w wierzchołku (wybór: `morzeDane.js`): zwykłe jednym rysunkiem, a te przy Zapadlisku, leju parku
// i kanale drugim, bo tam piksel odrzuca grunt za ich krawędzią. Trzeci rysunek to rzeczy o stałym kształcie: lustra palmy, czarna woda dna i mur
// nabrzeża (`siatkaStala`).
import * as THREE from 'three/webgpu';
import { Discard, Fn, If, abs, attribute, clamp, dFdx, dFdy, dot, float, fract, fwidth, int, ivec2, length, max, min, mix, normalize, select, sqrt, step, texture, varyingProperty, vec2, vec3, vec4 } from 'three/tsl';
import { swiatloRingu } from '../ringStocznia/swiatloRingu.js';
import { zbierzZakres } from '../zakresyWysylki.js';
import { BOK, NAJWIECEJ_KAFLI, czytajWarstwe, wyborKafli } from '../../game/miastoB/morzeDane.js';
import { cienMiasta } from './cienMiastaB.js';
import { doSceny, wzgledemOka, zagnij } from './ramaB.js';
import { BOK_KORON } from './morzeTekstury.js';
import { siatkaSkrawkow } from './skrawki.js';
import { ogrodyMariny, wMarinie } from './marina.js';
import { PLAZA, ZASIEG_PARASOLI, barwaParasola, losyParasola, sredniaParasoli, wolnaPlaza } from './parasole.js';
import { SWIATLO, dzienZ, gladko, kolo, komorka, kregi, los2, natezenie, pas, trzy, wOczku, widocznosc, z1, z2, z3 } from './morzeSwiatlo.js';
import { lampyWzgorz, lunaMiasta, poswiataZabudowy } from './morzeOdbicia.js';
import { szumPlanu, woda, wodaDna } from './morzeWoda.js';

/** Co rysuje siatka stała: numer w czwartej liczbie pozycji. */
export const RODZAJ_STALY = Object.freeze({ lustro: 1, dno: 2, mur: 3, skrawek: 4 });
const PIASEK = [[.80, .69, .50], [.70, .575, .39]], MOKRY = [.47, .375, .25], BRUK = [[.60, .55, .455], [.49, .44, .36]], TRAWA = [[.050, .105, .022], [.105, .175, .042]];

/**
 * Piasek z rysunkiem plaży: rzędy parasoli z cieniem i leżakami w kwaterach jednej barwy, między kwaterami przejścia. Z daleka oczko mniejsze od
 * piksela przechodzi w średnią barwę kwatery, więc plaża zostaje kolorowa i nie migocze.
 */
function plaza({ W, q, w, n2, n3, L, S, brzegW, zOka, zarosla, plac }) {
  const piach = z3(mix(trzy(PIASEK[0]), trzy(PIASEK[1]), n2).mul(n3.mul(.14).add(.93))); piach.assign(mix(trzy(MOKRY), piach, gladko(2, 13, L)));
  const { oczko: o, promien: r0, cos: C, sin: D } = PLAZA, u = z2(vec2(q.x.mul(C).sub(q.y.mul(D)), q.y.mul(C).add(q.x.mul(D)))), k = z2(komorka(u, o)), { los, los_b, losK, wolne } = losyParasola(k);
  const daleko = z1(gladko(2.6, 7, w)), srodek = z2(wOczku(u, o).sub(vec2(los.sub(.5), los_b.sub(.5)).mul(PLAZA.rozrzut)));
  // czy parasol stoi, rozstrzyga miejsce jego środka, inaczej brzeg plaży ucinałby koła
  const Ls = z1(brzegW(q.sub(vec2(srodek.x.mul(C).add(srodek.y.mul(D)), srodek.y.mul(C).sub(srodek.x.mul(D)))))), stoi = z1(wolnaPlaza({ los: { los, wolne }, L: Ls, piasek: S, plac, zarosla }).mul(step(1, L)));
  const ku = vec2(W.slonce.x.mul(C).add(W.slonce.y.mul(D)), W.slonce.x.mul(D).sub(W.slonce.y.mul(C))).div(max(W.slonce.z, .3)).mul(2.3), odl = z1(length(srodek)), pod = kolo(srodek.add(ku), r0 + .1, w), lezak = clamp(float(.42).sub(abs(abs(srodek.x).sub(.75))).div(w).add(.5), 0, 1).mul(clamp(float(1.05).sub(abs(srodek.y.add(3.1))).div(w).add(.5), 0, 1)), dach = kolo(srodek, r0, w);
  const barwa = barwaParasola(losK, los_b), rysunek = gladko(ZASIEG_PARASOLI[0], ZASIEG_PARASOLI[1], zOka);      // bliżej stoją prawdziwe parasole (`parasole.js`), zostaje sam cień
  // osiem klinów tkaniny: strona do Słońca jaśniejsza, szew co 45 stopni
  const kl = abs(srodek.x.mul(srodek.y).mul(4).mul(srodek.x.mul(srodek.x).sub(srodek.y.mul(srodek.y)))).div(max(odl.pow(4), .05)), swiatlo = dot(srodek, ku).div(max(length(ku), .1)).div(r0).mul(.20).add(.94).sub(gladko(.10, .0, kl).mul(.13).mul(gladko(.6, .1, w)));
  const blisko = z3(piach.mul(pod.mul(-.45).add(1))); blisko.assign(mix(blisko, vec3(.86, .82, .74), lezak.mul(rysunek))); blisko.assign(mix(blisko, barwa.mul(swiatlo), dach.mul(rysunek)));
  const srednio = mix(piach.mul(.86), sredniaParasoli(losK), Math.PI * r0 * r0 / (o * o)); return mix(piach, mix(blisko, srednio, daleko), stoi.mul(mix(float(1), .92, daleko)));
}

/** Dżungla na wzgórzach i skała na stromym. `N` — normalna zbocza (rama), zwraca barwę i normalną z koronami. */
function wzgorza({ T, q, qx, qy, h, N, n2, n3, w }) {
  const t = texture(T.korony, vec2(0)), a = z2(q.div(BOK_KORON)), ax = qx.div(BOK_KORON), ay = qy.div(BOK_KORON), k1 = z3(vec3(0)), kA = vec4(0).toVar(), kB = vec4(0).toVar();
  kA.assign(t.sample(a).grad(ax, ay)); kB.assign(t.sample(vec2(a.x.mul(.31).sub(a.y.mul(.42)), a.x.mul(.42).add(a.y.mul(.31))).add(.31)).grad(vec2(ax.x.mul(.31).sub(ax.y.mul(.42)), ax.x.mul(.42).add(ax.y.mul(.31))), vec2(ay.x.mul(.31).sub(ay.y.mul(.42)), ay.x.mul(.42).add(ay.y.mul(.31)))));
  // drobne korony i rzadsza warstwa drzew wyższych od reszty: z daleka zostaje jej rysunek
  const nk = kA.xy.sub(.5).add(kB.xy.sub(.5).mul(.55)), swiatlo = z1(kA.b.mul(.62).add(kB.b.mul(.38))), ton = z1(kA.a.mul(.6).add(n2.mul(.7)).sub(.12));
  k1.assign(mix(vec3(.018, .036, .016), vec3(.044, .072, .026), ton));
  // płaty lasu po 150–500 m: chłodny, ciemny gaj, młody jasny las i oliwkowe zbocza; grzbiety jaśniejsze od dolin
  const p1 = z1(szumPlanu(T, 'w', q, qx, qy, 460)), p2 = z1(szumPlanu(T, 'y', q.add(310), qx, qy, 210)); k1.assign(mix(k1, k1.mul(vec3(.60, .74, 1.02)), gladko(.50, .59, p1).mul(.85))); k1.assign(mix(k1, k1.mul(vec3(1.42, 1.36, 1.02)).add(vec3(.003, .007, .001)), gladko(.49, .41, p1).mul(gladko(.45, .57, p2)))); k1.assign(mix(k1, k1.mul(vec3(1.22, 1.04, .80)), gladko(.52, .60, p2).mul(.6))); k1.assign(mix(k1, vec3(.078, .088, .030), gladko(.88, .99, kA.a).mul(gladko(.47, .6, n2)))); k1.mulAssign(swiatlo.mul(1.18).add(.10));
  const pion = z1(szumPlanu(T, 'x', vec2(q.x.add(q.y.mul(.6)).mul(.5), h.mul(2.2)), qx, qy, 60)), skala = z3(mix(vec3(.170, .165, .130), vec3(.345, .325, .270), pion).mul(n3.mul(.5).add(.75))); skala.assign(mix(skala, vec3(.050, .085, .028), gladko(.50, .60, n2).mul(.75)));
  const stromo = z1(gladko(.50, .66, N.z.oneMinus().add(n2.sub(.5).mul(.24))));
  return { barwa: z3(mix(k1, skala, stromo)), N: z3(normalize(N.add(vec3(nk.x, nk.y.negate(), 0).mul(stromo.oneMinus()).mul(1.25).mul(gladko(60, 6, w))))), las: stromo.oneMinus() };
}

/**
 * Materiał powierzchni. `co`: „kafle” — grunt z mapy wysokości, „krawedz” — to samo z odcięciem przy Zapadlisku, leju i kanale, „stale” — siatka
 * o gotowych wierzchołkach. `T` — tekstury (`mapyGruntu`, `wzoryMorza`), `S` — `morze.json: stale`, `M` — opis rastra.
 */
export function materialGruntu({ W, T, O, S, M, X0, co }) {
  const mat = new THREE.MeshBasicNodeMaterial(), wspolne = swiatloRingu(), cienB = cienMiasta(W), lunaP = lunaMiasta(W, X0), stale = co === 'stale', vQ = varyingProperty('vec4', 'vMorzeQ'), vR = varyingProperty('vec3', 'vMorzeR'), vS = varyingProperty('vec3', 'vMorzeS');
  mat.name = 'Palma Nova / ' + ({ kafle: 'grunt i laguna', krawedz: 'grunt przy krawędzi', stale: 'lustra palmy i mury' })[co];
  mat.positionNode = Fn(() => {
    const plan = vec3(0).toVar(), dol = float(0).toVar(), rodzaj = float(0).toVar();
    if (stale) { const a = attribute('morzeP', 'vec4'); plan.assign(a.xyz); rodzaj.assign(a.w); }
    else {
      const a = attribute('position', 'vec3'), k = attribute('kafel', 'vec4'), ij = z2(min(k.xy.add(a.xy.mul(k.z)), vec2(M.nx - 1, M.ny - 1)));
      plan.assign(vec3(ij.mul(M.krok).add(vec2(M.x0 - X0, M.g0)), texture(T.wysokosc).load(ivec2(int(ij.x.add(.5)), int(ij.y.add(.5)))).r)); dol.assign(a.z.mul(k.w));      // fartuch kafla zakrywa szparę przy sąsiedzie innego poziomu
    }
    const P = z3(zagnij(W, vec3(plan.x, plan.y.negate().sub(2160), plan.z.sub(dol).sub(419)))); vQ.assign(vec4(plan, rodzaj)); vR.assign(P.sub(W.oko)); vS.assign(widocznosc(wzgledemOka(W, P)));
    return P;
  })();
  mat.colorNode = Fn(() => {
    // na ścianie wzór lasu idzie wzdłuż stoku, inaczej rozciągałby się w pionie
    const skr = stale ? z1(step(3.5, vQ.w)) : float(0), q = z2(stale ? vec2(vQ.x, vQ.y.add(vQ.z.mul(skr))) : vQ.xy), h = vQ.z, qx = vec2(0).toVar(), qy = vec2(0).toVar(); qx.assign(dFdx(q)); qy.assign(dFdy(q));
    if (co === 'krawedz') {      // wzory zamiast rastra: krawędź jest gładka na każdym poziomie kafli
      const e = vec2(q.x.add(X0 - S.zapad[0]).div(S.zapad[2]), max(q.y.sub(S.zapad[1]), 0).div(S.zapad[3])), x = q.x.add(X0), grobla = step(S.grobla[0], q.y).mul(step(S.grobla[1], x)).mul(step(x, S.grobla[2]));
      Discard(dot(e, e).lessThan(1).or(length(q.sub(vec2(S.lej[0] - X0, S.lej[1]))).lessThan(S.lej[2] + 5)).or(q.y.lessThan(0).and(grobla.lessThan(.5))));
    }
    const rel = z3(vR), odl = z1(max(length(rel), 1)), V = z3(rel.div(odl).negate()), relS = z3(doSceny(W, rel)), wid = z3(clamp(vS, 0, 1)), dzien = z1(dzienZ(wid)), noc = z1(max(dzien.oneMinus(), W.noc)), w = z1(sqrt(max(dot(qx, qx), dot(qy, qy)).mul(.5).add(dot(qx, qx).add(dot(qy, qy)).mul(.25))).add(.02));
    const uv = q.sub(vec2(M.x0 - X0, M.g0)).div(M.krok).add(.5).div(vec2(M.nx, M.ny)), rm = vec2(M.krok * M.nx, M.krok * M.ny), ux = qx.div(rm), uy = qy.div(rm), mapa = (t) => texture(t, vec2(0)).sample(uv).grad(ux, uy);
    const L = z1(mapa(T.brzeg).r), wL = z1(max(fwidth(L).mul(.6), .12)), g4 = vec4(0).toVar(), p2 = z2(mapa(T.plaza).rg); g4.assign(mapa(T.grunt));
    const N0 = z3(normalize(vec3(g4.x.sub(.5), g4.y.sub(.5).negate(), 0).mul(2.008).add(vec3(0, 0, sqrt(max(float(1).sub(dot(g4.xy.sub(.5), g4.xy.sub(.5)).mul(4.032)), .02)))))), Pr = z3(rel.add(W.oko)), cien = z1(cienB(Pr, N0)), sl = z3(wid.mul(cien).mul(trzy(SWIATLO.barwa)));
    const lustro = stale ? step(abs(vQ.w.sub(RODZAJ_STALY.lustro)), .5) : float(0), dno = stale ? step(abs(vQ.w.sub(RODZAJ_STALY.dno)), .5) : float(0), mur = stale ? step(abs(vQ.w.sub(RODZAJ_STALY.mur)), .49) : float(0);
    // ruchoma krawędź wody na piasku: fala wchodzi do półtora metra i zostawia mokry pas
    const przyboj = z1(szumPlanu(T, 'z', q.add(W.czas.mul(.35)), qx, qy, 26).sub(.5).mul(5).mul(gladko(9, 2, w))), lad = z1(stale ? max(mur, skr) : clamp(L.add(przyboj).div(wL).add(.5), 0, 1)), kolor = vec3(0).toVar(), plaskie = vec3(0, 0, 1);
    if (stale) If(dno.greaterThan(.5), () => { const E = z3(natezenie({ W, N: plaskie, NS: plaskie, relS, wid, dzien, cien: cien.mul(.35), ao: float(.4) })); kolor.assign(wodaDna({ W, T, q, qx, qy, V, E, sl: sl.mul(.35), zapad: S.zapad, X0 })); });
    If(lad.lessThan(.999).and(dno.lessThan(.5)), () => {
      // w cieniu budowli toń dalej dostaje światło z boku, przez samą wodę: cień na lagunie jest miękki, gaśnie w nim tylko połysk
      const E = z3(natezenie({ W, N: plaskie, NS: plaskie, relS, wid, dzien, cien: cien.mul(.58).add(.42), ao: float(1) })); E.addAssign(wspolne.walka(plaskie, relS));
      // lustro zatoki sięga do lica liścia, a `brzeg` liczy się od stopy plaży 34 m dalej i w głębi zatoki rośnie pięć razy szybciej niż metry
      const d = z1(mix(max(L.negate(), 0), max(float(36).sub(select(L.greaterThan(0), L, L.div(5))), 1.5), lustro));
      kolor.assign(woda({ W, T, O, X0, q, qx, qy, w, h, V, relS, odl, d, bas: lustro.mul(.42), E, sl, wid, noc, dzien }));
    });
    If(lad.greaterThan(.001).and(dno.lessThan(.5)), () => {
      const pias = z1(p2.x.mul(255)), plac = p2.y, gory = z1(g4.z), ao = z1(g4.w), wP = z1(max(wL, .3)), odPromenady = L.sub(pias);
      const n2 = z1(szumPlanu(T, 'y', q, qx, qy, 110)), n3 = z1(szumPlanu(T, 'z', q, qx, qy, 26)), barwa = z3(plaza({ W, q, w, n2, n3, L, S: pias, zOka: odl, zarosla: gory, plac, brzegW: (p) => texture(T.brzeg, vec2(0)).sample(p.sub(vec2(M.x0 - X0, M.g0)).div(M.krok).add(.5).div(vec2(M.nx, M.ny))).level(0).r })), N = z3(N0);
      // ogrody: trawniki, kępy drzew i wijące się alejki; promenada za plażą i place z płyt 24 m
      // Z bliska kępy drzew stoją na trawniku naprawdę (`drzewaMorza.js`). Dalej zostaje po nich miękki, ciemniejszy park, a nie łaty jak na siatce maskującej.
      const zDala = z1(gladko(1.1, 4.5, w)), szumK = z1(szumPlanu(T, 'w', q, qx, qy, 150).add(n3.sub(.5).mul(.3))), kepa = z1(mix(gladko(.50, .56, szumK), gladko(.40, .60, szumK).mul(.78).add(.11), zDala)), trawa = z3(mix(trzy(TRAWA[0]), trzy(TRAWA[1]), n2).mul(n3.mul(.55).add(.72)).mul(mix(vec3(1), vec3(.88, .88, .84), zDala))), wz = wzgorza({ T, q, qx, qy, h, N: stale ? z3(mix(N0, normalize(attributeN().add(vec3(0, 0, 1.2))), skr)) : N0, n2, n3, w });
      const a1 = abs(szumPlanu(T, 'x', q, qx, qy, 260).sub(.5)), a2 = abs(szumPlanu(T, 'y', q.add(90), qx, qy, 340).sub(.48)), wA = w.mul(.0008).add(.0022), alejka = z1(gladko(1, 0, min(a1, a2).div(wA).sub(.7)).mul(clamp(float(.0030).div(wA), 0, 1)).mul(gladko(.47, .53, szumPlanu(T, 'z', q.add(700), qx, qy, 420))));      // co druga kończy się w trawie, bo zamknięte pętle wyglądały jak warstwice
      const fugi = max(pas(q.x, 24, 1.1, w), pas(q.y, 24, 1.1, w)), plyty = max(pas(q.x, 6, .22, w), pas(q.y, 6, .22, w)), bruk = z3(mix(trzy(BRUK[0]), trzy(BRUK[1]), fugi.mul(.9)).mul(los2(komorka(q.sub(3), 6)).sub(.5).mul(.10).mul(gladko(8, 2, w)).add(1)).mul(plyty.mul(-.16).add(1)).mul(n3.mul(.2).add(.9)));
      const ogrod = z3(mix(trawa, wz.barwa.mul(1.05), kepa.mul(.85))); ogrod.assign(mix(ogrod, bruk.mul(vec3(.74, .68, .56)), alejka.mul(mix(float(.62), .06, zDala)))); ogrod.assign(mix(ogrod, bruk, gladko(.42, .58, plac)));
      if (!stale) ogrodyMariny({ W, S, X0, q, L, w, n2, n3, bruk, trawa: z3(trawa.mul(mix(vec3(1), vec3(1.22, 1.20, 1.24), zDala))), kolor: ogrod });
      const promenada = clamp(odPromenady.div(wP).add(.5), 0, 1).mul(clamp(float(24).sub(odPromenady).div(wP).add(.5), 0, 1)), zaPlaza = clamp(odPromenady.div(wP).add(.5), 0, 1);
      ogrod.assign(mix(ogrod, bruk, stale || !S.marina ? promenada : promenada.mul(wMarinie(S, X0, q).oneMinus()))); barwa.assign(mix(barwa, ogrod, zaPlaza)); barwa.assign(mix(barwa, wz.barwa, gory)); N.assign(normalize(mix(N, wz.N, max(gory, zaPlaza.mul(kepa).mul(plac.oneMinus())))));
      const krawedznik = z1(gladko(2.2, .8, abs(odPromenady.sub(1.2))).mul(clamp(float(1.4).div(w), 0, 1)).mul(gory.oneMinus())); barwa.assign(mix(barwa, vec3(.78, .75, .68), krawedznik.mul(.8)));
      if (stale) If(mur.greaterThan(.5), () => {      // mur nabrzeża: ciosy 12 × 3 m, jasna korona, ciemniejszy mokry dół
        const s = q.x.add(q.y), rzad = h.div(3).floor(), sp = max(pas(h, 3, .16, w), pas(s.add(rzad.mul(5.1)), 12, .18, w)), kam = vec3(.66, .61, .52).mul(los2(vec2(s.add(rzad.mul(5.1)).div(12).add(.5).floor(), rzad)).mul(.12).add(.92)); barwa.assign(mix(kam.mul(sp.mul(-.30).add(1)), vec3(.80, .77, .70), gladko(.5, .9, attributeN().z))); N.assign(normalize(attributeN()));
      });
      if (stale) If(skr.greaterThan(.5), () => {      // las na skrawku dawnego osiedla; przy krawędzi łąka
        const kraj = gladko(.0, .10, fract(vQ.w).add(n2.sub(.5).mul(.16))); barwa.assign(mix(trawa.mul(.72), wz.barwa, kraj)); N.assign(normalize(mix(attributeN(), wz.N, kraj)));
      });
      // liście i korony łapią Słońce także z boku
      const lisc = z1(max(max(gory.mul(wz.las), zaPlaza.mul(kepa).mul(plac.oneMinus()).mul(promenada.oneMinus())).mul(mur.oneMinus()), skr.mul(wz.las))), nl = z1(mix(max(dot(N, W.slonce), 0), max(dot(N, W.slonce).add(.22).div(1.22), 0), lisc)), NS = z3(doSceny(W, N)), E = z3(natezenie({ W, N, NS, relS, wid, dzien, cien: stale ? mix(cien, float(1), skr.mul(.5)) : cien, ao: max(ao, skr), nl }));
      E.addAssign(wspolne.walka(NS, relS)); E.addAssign(lunaP(Pr, N).mul(3));
      // noc na zboczach: chłodne niebo, łuna miasta od strony laguny, turkus wody u stóp, ciepło lamp przy drogach i świateł hoteli
      If(noc.greaterThan(.02), () => {
        const zb = z1(max(gory, skr).mul(noc)), kuMiastu = z1(clamp(N.y.mul(.75).add(.25), 0, 1)), lampy = z1(lampyWzgorz({ O, X0, q })), swiatla = z3(poswiataZabudowy({ O, X0, q }));
        E.addAssign(vec3(.13, .16, .22).mul(N.z.mul(.6).add(.4)).add(vec3(.42, .27, .15).mul(kuMiastu)).add(vec3(.04, .30, .34).mul(gladko(150, 14, h)).mul(kuMiastu)).mul(zb)); E.addAssign(vec3(1, .52, .24).mul(lampy.mul(2.4).mul(noc)).add(swiatla.mul(noc.mul(1.1))));
      });
      const ziemia = z3(barwa.mul(E));
      // mokry piasek odbija niebo i Słońce, sucha reszta jest matowa
      const Hv = normalize(V.add(W.slonce)), mokro = gladko(11, 1, L).mul(zaPlaza.oneMinus()).mul(skr.oneMinus()); ziemia.addAssign(sl.mul(max(dot(N, Hv), 0).pow(40)).mul(mokro.mul(.35)));
      // ── Noc: promenada, plaże w kręgach latarni, ogrody rzadziej; ciepła linia wzdłuż bulwaru świeci słabo także w dzień ──
      const nisko = gory.oneMinus().mul(mur.oneMinus()).mul(skr.oneMinus()), brzegiem = z1(clamp(pias.add(24).sub(L).div(wP).add(.5), 0, 1)), lampy = z1(mix(kregi(q, 82, w).mul(.50), kregi(q, 44, w).mul(los2(komorka(q, 44)).mul(.28).add(.64)).add(.17), max(brzegiem, gladko(.42, .58, plac)))), linia = z1(gladko(1, 0, abs(odPromenady.sub(7)).div(max(wP, 3)).sub(.5)).mul(min(float(4.5).div(max(wP, 3)), 1)));
      ziemia.addAssign(barwa.mul(trzy(SWIATLO.lampy)).mul(lampy.mul(nisko).mul(noc))); ziemia.addAssign(vec3(1, .58, .23).mul(linia).mul(nisko).mul(gladko(400, 1800, odl).mul(1.0).add(.22)).mul(noc.mul(.85).add(.15)));
      ziemia.addAssign(barwa.mul(trzy(SWIATLO.lampy)).mul(mur.mul(noc).mul(.35)));
      kolor.assign(mix(kolor, ziemia, lad));
    });
    return vec4(max(kolor, vec3(0)), 1);
  })();
  const attributeN = () => varyingProperty('vec3', 'vMorzeN');
  if (stale) { const poz = mat.positionNode; mat.positionNode = Fn(() => { varyingProperty('vec3', 'vMorzeN').assign(attribute('morzeN', 'vec3')); return poz; })(); }
  mat.map = mat.alphaMap = null; return mat;
}

/** Siatka kafla: 33 × 33 wierzchołki i fartuch dookoła. Pozycja = (kolumna, wiersz, 1 na dole fartucha). */
export function siatkaKafla() {
  const n = BOK + 1, p = [], ix = []; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) p.push(i, j, 0);
  // przekątna z rogu (0, 0) do (1, 1), lico w górę: w ramie Y = −g, więc kolejność jest odwrócona względem planu
  for (let j = 0; j < BOK; j++) for (let i = 0; i < BOK; i++) { const a = j * n + i, b = a + 1, c = a + n + 1, d = a + n; ix.push(a, c, b, a, d, c); }
  const bok = (od, krok, zwrot) => { const o = p.length / 3; for (let k = 0; k <= BOK; k++) { const v = od + k * krok; p.push(p[v * 3], p[v * 3 + 1], 1); } for (let k = 0; k < BOK; k++) { const a = od + k * krok, b = a + krok, c = o + k, d = c + 1; if (zwrot) ix.push(a, b, d, a, d, c); else ix.push(a, d, b, a, c, d); } };
  bok(0, 1, true); bok(BOK * n, 1, false); bok(0, n, false); bok(BOK, n, true);
  return { p: Float32Array.from(p), ix: Uint16Array.from(ix) };
}

/** Rzeczy o stałym kształcie: lustra palmy, czarna woda dna, mur nabrzeża przy kanale. → { P: 4 na wierzchołek, N: 3, trojkaty } bez indeksu, licem na zewnątrz. */
export function siatkaStala(D, uklad) {
  const { stale: S } = D.opis, X0 = uklad.X0, P = [], N = [], M = D.mapy;
  const tr = (a, b, c, n, r) => { for (const v of [a, b, c]) { P.push(v[0] - X0, v[1], v[2], r); N.push(n[0], n[1], n[2]); } };      // n — normalna w ramie
  const L = D.lustra; for (let i = 0; i < L.length; i += 9) tr([L[i], L[i + 1], L[i + 2]], [L[i + 6], L[i + 7], L[i + 8]], [L[i + 3], L[i + 4], L[i + 5]], [0, 0, 1], RODZAJ_STALY.lustro);
  // dno: pół elipsy i prosty pas do krawędzi kanału; za dolnym murem, w bramie Drugiego Dna, woda ciągnie się dalej w głąb
  const [zx, zg, a, b] = S.zapad, q = S.dnoQ + .01, h = uklad.dane.lustroDna, G = -979, n = 64, luk = Array.from({ length: n + 1 }, (_, i) => { const f = Math.PI * i / n; return [zx + a * q * Math.cos(f), zg + b * q * Math.sin(f), h]; }), sr = [zx, zg, h];
  for (let i = 0; i < n; i++) tr(sr, luk[i + 1], luk[i], [0, 0, 1], RODZAJ_STALY.dno);
  const lw = [zx - a * q, G, h], pr = [zx + a * q, G, h]; tr(luk[n], pr, lw, [0, 0, 1], RODZAJ_STALY.dno); tr(luk[n], luk[0], pr, [0, 0, 1], RODZAJ_STALY.dno);
  // mur: korona szeroka na 7 m i ściana do −8 m; kawałki po 48 m idą po wysokości gruntu
  const wys = (x, g) => czytajWarstwe(M, M.grunt, x, g) * .1, stoi = (x, g) => { const t = uklad.granica ? uklad.granica.odleglosc(x, Math.max(g, 0)) : (x > uklad.dane.x[0] && x < uklad.dane.x[1] ? -99 : 99); return t < -20; };
  const mur = (A, B, wGlab) => {      // odcinek A → B, `wGlab` — kierunek w plan (dg albo dx), w który sięga korona
    const dl = Math.hypot(B[0] - A[0], B[1] - A[1]), m = Math.max(1, Math.round(dl / 48)), k = Array.from({ length: m + 1 }, (_, i) => [A[0] + (B[0] - A[0]) * i / m, A[1] + (B[1] - A[1]) * i / m]);
    for (let i = 0; i < m; i++) {
      const [p0, p1] = [k[i], k[i + 1]]; if (!stoi((p0[0] + p1[0]) / 2, p0[1])) continue;
      const w0 = wys(p0[0] + wGlab[0] * 13, p0[1] + wGlab[1] * 13) + .5, w1 = wys(p1[0] + wGlab[0] * 13, p1[1] + wGlab[1] * 13) + .5, v = (p, d, z) => [p[0] + wGlab[0] * d, p[1] + wGlab[1] * d, z], nn = [-wGlab[0], wGlab[1], 0];
      const kw = (a0, b0, c0, d0, nor) => { const e = [b0[0] - a0[0], a0[1] - b0[1], b0[2] - a0[2]], f = [c0[0] - a0[0], a0[1] - c0[1], c0[2] - a0[2]], s = (e[1] * f[2] - e[2] * f[1]) * nor[0] + (e[2] * f[0] - e[0] * f[2]) * nor[1] + (e[0] * f[1] - e[1] * f[0]) * nor[2]; if (s > 0) { tr(a0, b0, c0, nor, 3); tr(a0, c0, d0, nor, 3); } else { tr(a0, c0, b0, nor, 3); tr(a0, d0, c0, nor, 3); } };
      kw(v(p0, -1, -8), v(p1, -1, -8), v(p1, -1, w1), v(p0, -1, w0), nn); kw(v(p0, -1, w0), v(p1, -1, w1), v(p1, 7, w1), v(p0, 7, w0), [0, 0, 1]); kw(v(p0, 7, w0 - 1.4), v(p1, 7, w1 - 1.4), v(p1, 7, w1), v(p0, 7, w0), [-nn[0], -nn[1], 0]);
    }
  };
  const [gG, x0, x1] = S.grobla, kr0 = zx - a, kr1 = zx + a;
  mur([x0, gG], [x1, gG], [0, 1]); mur([x0, gG], [x0, 0], [1, 0]); mur([x1, gG], [x1, 0], [-1, 0]); mur([uklad.dane.x[0] - 900, 0], [x0, 0], [0, 1]); mur([x1, 0], [kr0, 0], [0, 1]); mur([kr1, 0], [uklad.dane.x[1] + 900, 0], [0, 1]);
  return { P: Float32Array.from(P), N: Float32Array.from(N), trojkaty: P.length / 12 };
}

const zeSkrawkami = (Q, uklad) => { const L = siatkaSkrawkow(uklad, RODZAJ_STALY.skrawek), zlacz = (a, b) => { const w = new Float32Array(a.length + b.length); w.set(a); w.set(b, a.length); return w; }; return L.P.length ? { P: zlacz(Q.P, L.P), N: zlacz(Q.N, L.N), trojkaty: Q.trojkaty + L.P.length / 12 } : Q; };

/** Siatki gruntu i ich obsługa w klatce. */
export function utworzGrunt({ D, poziomy, uklad, W, T, O, slonce }) {
  const S = { ...D.opis.stale, marina: uklad.dane.marina?.x }, M = D.mapy, wspolne = { W, T, O, S, M, X0: uklad.X0 }, K = siatkaKafla(), wybor = wyborKafli(M, poziomy, { X0: uklad.X0, r: uklad.r }), siatki = [];
  const pozycja = new THREE.BufferAttribute(K.p, 3), indeks = new THREE.BufferAttribute(K.ix, 1), N = NAJWIECEJ_KAFLI + 8;
  const partia = (nazwa, co, kolejnosc) => {
    const g = new THREE.InstancedBufferGeometry(), a = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4); g.setIndex(indeks); g.setAttribute('position', pozycja); g.setAttribute('kafel', a); g.instanceCount = 1; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
    const m = new THREE.Mesh(g, materialGruntu({ ...wspolne, co })); m.name = 'RingStocznia:B:morze:' + nazwa; m.renderOrder = kolejnosc; siatki.push(m); return { m, g, a };
  };
  const zwykle = partia('grunt', 'kafle', 1), krawedz = partia('grunt przy krawędzi', 'krawedz', 1.02);
  const Q = zeSkrawkami(siatkaStala(D, uklad), uklad), gs = new THREE.BufferGeometry(); gs.setAttribute('position', new THREE.BufferAttribute(Q.P.filter((_, i) => i % 4 < 3), 3)); gs.setAttribute('morzeP', new THREE.BufferAttribute(Q.P, 4)); gs.setAttribute('morzeN', new THREE.BufferAttribute(Q.N, 3)); gs.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
  const stala = new THREE.Mesh(gs, materialGruntu({ ...wspolne, co: 'stale' })); stala.name = 'RingStocznia:B:morze:lustra i mury'; stala.renderOrder = 1.1; siatki.push(stala);
  for (const m of siatki) { m.frustumCulled = false; m.matrixAutoUpdate = false; m.visible = false; }
  const [zx, zg, za, zb] = S.zapad, x0 = M.x0, g0 = M.g0, kr = M.krok, stan = { trojkaty: 0, rysunki: 0, instancje: 0, kafli: 0 };
  /** Czy kafel dotyka krawędzi, którą wycina piksel: kanału (g < 0), Zapadliska albo leja. */
  function przyKrawedzi(i, j, s) {
    const m = BOK * s * kr, a = x0 + i * kr, b = g0 + j * kr; if (b < 1) return true;
    const px = Math.max(a, Math.min(zx, a + m)), pg = Math.max(b, Math.min(zg, b + m)), e = (px - zx) / za, f = Math.max(pg - zg, 0) / zb; if (e * e + f * f < 1.0001) return true;
    const lx = Math.max(a, Math.min(S.lej[0], a + m)) - S.lej[0], lg = Math.max(b, Math.min(S.lej[1], b + m)) - S.lej[1]; return lx * lx + lg * lg < (S.lej[2] + 8) ** 2;
  }
  function klatka(oko, widok) {
    const n = wybor.wybierz(oko, widok.przod, widok.wiersze / 2 / Math.tan(widok.fov * Math.PI / 360), widok.aspect, widok.wiersze), d = wybor.dane; let a = 0, b = 0;
    for (let k = 0; k < n; k++) { const cel = przyKrawedzi(d[k * 4], d[k * 4 + 1], d[k * 4 + 2]) ? krawedz : zwykle, o = (cel === krawedz ? b++ : a++) * 4, t = cel.a.array; for (let q = 0; q < 4; q++) t[o + q] = d[k * 4 + q]; }
    zbierzZakres(zwykle.a, 0, a * 4); zbierzZakres(krawedz.a, 0, b * 4); zwykle.g.instanceCount = a; krawedz.g.instanceCount = b; zwykle.m.visible = a > 0; krawedz.m.visible = b > 0; stala.visible = true;
    stan.kafli = n; stan.instancje = n; stan.trojkaty = n * K.ix.length / 3 + Q.trojkaty; stan.rysunki = (a > 0) + (b > 0) + 1;
  }
  return { siatki, stale: [stala], klatka, stan, ukryj() { for (const m of siatki) m.visible = false; }, dispose() { for (const m of siatki) { m.geometry.dispose(); m.material.dispose(); } } };
}
