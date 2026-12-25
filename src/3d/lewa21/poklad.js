// POKŁAD LEWEJ STRONY RINGU: jedna siatka od kei (bok 1950 m) do krawędzi od kosmosu, po horyzont, i jej materiał. Krawędź leży na boku 5500, 8900 albo
// 10 600 m (`brzeg21.js`), między nimi idzie skosem. Wierzchołek niesie jej bok, więc rysunek zna swoją odległość od brzegu, a za brzegiem nie ma nic.
//
// Rysunek powstaje w pikselu z drogi wzdłuż ringu i boku, a co stoi w przęśle, mówi mapa (`mapaPokladu.js`), więc jeden rysunek obsługuje parkingi,
// szyny, doki i wolny pokład. Od kanału ku kosmosowi: pas serwisowy z lampami, łoże szyny gracza, peron, łoże kolejki, aleja, płyta postojowa, droga
// małych statków z kosmosu (dwa pasy, lampy brzegowe; tylko na pełnym brzegu, za dokami zostaje z niej jeden pas dojazdu). Każda linia i spoina jest uśredniona po szerokości piksela (`tasma`, `co`), więc w ruchu nic
// nie migocze, a z orbity zostają dwie turkusowe nitki szyn i plamy parkingów.
//
// `U.kolej` = 0: szyn jeszcze nie ma (tor ich nie rysuje), więc pokład jest zamknięty i bez łoża pod szyny. Zmiana przestawia też otwory (`ustaw`).
import * as THREE from 'three/webgpu';
import { Fn, If, Loop, abs, attribute, clamp, dFdx, dFdy, dot, exp, float, floor, fract, int, ivec2, length, log2, max, min, mix, normalize, pow, renderGroup, select, sqrt, step, texture, uniform, uniformArray, vec2, vec3, vec4 } from 'three/tsl';
import { CO_LEWA } from '../../game/ringStocznia/lewa21.js';
import { pozycjaWzglOka } from '../slonce/cienCial.js';
import { KRES_LAMP_KANALU, lampyKanalu, swiatloPortu } from '../swiatloKanalu.js';
import { swiatloRingu } from '../ringStocznia/swiatloRingu.js';
import { planetaWOdbiciu, swiatloPlanety } from '../tor21/materialToru.js';
import { zbierzZakres } from '../zakresyWysylki.js';
import { oddajDanePoWyslaniu } from '../tsl/kopiaCpu.js';
import { POZIOMY_MAPY, PRZESUNIECIE_PARKINGU, mapaPokladu } from './mapaPokladu.js';
import { KROK_WZORU, co, prog, tasma } from './wzory.js';
import { FARTUCH, KOLUMNY, ZA_KRAWEDZIA, wierszePokladu } from './wiersze.js';

/** Barwy powierzchni (liniowe) i świateł. */
export const BARWY_POKLADU = Object.freeze({
  kamien: [.40, .368, .312], peron: [.47, .435, .37], techniczny: [.215, .212, .205], grafit: [.062, .069, .082], mosiadz: [.46, .29, .105], biel: [.62, .61, .57], jezdnia: [.300, .281, .240], pas: [.205, .196, .178],
  turkus: [.10, .92, .86], cieple: [1, .60, .27], bursztyn: [1, .47, .11]
});
/** Lampy w posadzce: bok osi rzędu [m], ile na przęsło, promień plamy, natężenie, przesunięcie w okresie (maszty stoją na 0,8 połówki przęsła, `lewa21.js`). */
export const LAMPY_POKLADU = Object.freeze({ serwis: [2150, 16, 34, .95, 0], aleja: [5300, 32, 26, .55, 0], drogaA: [8500, 16, 30, 1, 0], drogaB: [10200, 16, 30, 1, 0], maszt: [3560, 2, 105, .9, .8] });
/** Pas przy gołej krawędzi [m od niej]: szerokość jasnego kamienia i oś rzędu lamp; `cos` — skos krawędzi względem ringu (`SPADEK` w `brzeg21.js`). */
const KRAWEDZ = Object.freeze({ pas: 72, lampy: 112, cos: .4863 });
const KROK = KROK_WZORU, BOKI = Float64Array.from(KOLUMNY);
/**
 * Wykopy zjazdów: burta modelu stoi `burta` m szerzej niż otwór, a u jej stóp po trzech stronach (bez tej, z której wjeżdża szyna) biegnie ciepła linia `linia` [od, do m] z poświatą. Karta zna `OBWODEK` prostokątów, po dwa na odcinek:
 * dwa najbliższe odcinki, bo dalsze są co najmniej 40 km od oka.
 */
export const OBWODKA_WYKOPU = Object.freeze({ burta: 89, linia: Object.freeze([4, 8.5]), poswiata: 34 }), OBWODEK = 4;
/** Dwie linie światła na peronie stacji: od miejsca wsiadania przy szynie do obu czół hali (bok początku i końca, szerokość i poświata [m]). Ta dłuższa wchodzi do pawilonu i wychodzi z jego drugiego końca. */
export const LINIE_HALI = Object.freeze({ b0: 3462, b1: 4050, szer: 5, poswiata: 15 });

const wspolny = (v, n) => uniform(v).setName(n).setGroup(renderGroup);
const zm3 = (w) => { const v = vec3(0).toVar(); v.assign(w); return v; }, zm = (w) => { const v = float(0).toVar(); v.assign(w); return v; };
/** Plamy lamp w rzędzie: `s` droga, `b` odległość od osi rzędu; z daleka średnia rzędu. */
const plamy = (s, b, okres, r, px) => { const d = fract(s.div(okres).add(.5)).sub(.5).mul(okres), b2 = b.mul(b).div(r * r), osobno = float(1).div(d.mul(d).div(r * r).add(b2).add(1)); return mix(osobno, float(Math.PI * r / okres).div(sqrt(b2.add(1))), prog(.35, 1.1, px.div(okres))); };
/** Punkt świetlny lampy: krążek o promieniu `r`, na ekranie nie mniejszy niż piksel. */
const punkt = (s, b, okres, r, px, py) => { const d = fract(s.div(okres).add(.5)).sub(.5).mul(okres), rx = max(px.mul(.75), r), ry = max(py.mul(.75), r), q = d.mul(d).div(rx.mul(rx)).add(b.mul(b).div(ry.mul(ry))); return exp(q.mul(-1.6)).mul(float(r * r).div(rx.mul(ry))).mul(prog(okres * .7, okres * .3, px)); };
const los = (p) => fract(p.x.mul(12.9898).add(p.y.mul(78.233)).sin().mul(43758.5453));

export function uniformyPokladu(o) {
  return { sektor: wspolny(0, 'lewaSektor'), liczba: wspolny(o.liczba, 'lewaLiczba'), krok: wspolny(o.krok, 'lewaKrok'), kolej: wspolny(0, 'lewaKolej'),
    wykopy: uniformArray(Array.from({ length: OBWODEK }, () => new THREE.Vector4(9e6, 9e6 + 1, 0, 0))).setName('lewaWykopy'), hala: wspolny(new THREE.Vector4(9e6, 0, 0, 0), 'lewaHala') };
}

function tekstura(dane, M, nazwa) {
  const t = new THREE.DataTexture(dane, M.szer, M.wys, THREE.RGBAFormat); t.name = nazwa; t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true; return oddajDanePoWyslaniu(t);
}
/** Odczyt mapy: `opis(k)` — przęsło k, `udzialy(k, px)` — udziały uśrednione na `px` metrach ringu. */
export function mapaTSL(M, U) {
  const T0 = tekstura(M.opis, M, 'Lewa strona • co stoi w przęśle'), T1 = tekstura(M.udzialy, M, 'Lewa strona • udziały'), poziom = uniformArray([...M.od.map((o, i) => new THREE.Vector4(o, M.dl[i], 0, 0))]).setName('lewaPoziomy');
  const miejsce = (i) => { const w = floor(i.div(POZIOMY_MAPY.szer)); return ivec2(int(i.sub(w.mul(POZIOMY_MAPY.szer)).add(.5)), int(w.add(.5))); };
  const t0 = texture(T0), t1 = texture(T1), zawin = (k) => k.sub(U.liczba.mul(floor(k.div(U.liczba))));
  const zPoziomu = (l, k) => { const p = poziom.element(int(l.add(.5))).toVar(), i = min(floor(k.div(pow(float(2), l)).add(1e-3)), p.y.sub(1)); return t1.load(miejsce(p.x.add(i))); };
  return { tekstury: [T0, T1], opis: (k) => t0.load(miejsce(zawin(k))),
    udzialy(k, px) {
      const w = vec4(0).toVar(), n = zawin(k).toVar(); w.assign(t1.load(miejsce(n)));
      const l = clamp(log2(max(px.div(U.krok), 1e-3)).add(1), 0, POZIOMY_MAPY.ile - 1.01).toVar();
      If(l.greaterThan(.01), () => { const a = floor(l).toVar(); w.assign(mix(zPoziomu(a, n), zPoziomu(a.add(1), n), l.sub(a))); });
      return w;
    } };
}

/** `cien(q)` — ile Słońca dochodzi do punktu pokładu q = (droga, bok) (`cien.js`) albo null. */
export function materialPokladu({ U, M, slonce, arkusz, cien = null }) {
  const mat = new THREE.MeshBasicNodeMaterial(), wspolne = swiatloRingu(), mapa = mapaTSL(M, U), B = BARWY_POKLADU, L = LAMPY_POKLADU, C = CO_LEWA; mat.name = 'Terra Nova / pokład lewej strony';
  mat.colorNode = Fn(() => {
    const pk = attribute('pk', 'vec3').toVar(), q = pk.xy, P = pozycjaWzglOka().toVar(), odl = length(P).toVar(), V = P.div(odl).negate().toVar(), N = vec3(0, 0, 1), Ls = vec3(slonce).toVar();
    const dx = vec2(0).toVar(), dy = vec2(0).toVar(); dx.assign(dFdx(q)); dy.assign(dFdy(q));      // pochodne przed gałęziami (pułapka 29)
    const dW = vec2(0).toVar(); dW.assign(vec2(dFdx(pk.z), dFdy(pk.z)));
    const px = max(max(abs(dx.x), abs(dy.x)), .02).toVar(), py = max(max(abs(dx.y), abs(dy.y)), .02).toVar(), K = U.krok, kr = floor(q.x.div(K)).toVar(), s = q.x.sub(kr.mul(K)).toVar(), b = q.y.toVar(), k = kr.add(U.sektor).toVar();
    const opis = mapa.opis(k).mul(255).add(.5).floor().toVar(), W = mapa.udzialy(k, px).toVar(), znak = (n) => step(.5, opis.y.div(n).floor().mod(2)), jest = (c) => step(abs(opis.x.sub(c)), .5);
    // Brzeg: `wolny` — nic nie zasłania pokładu aż po krawędź, `droga` — z drogą z kosmosu, `dojazd1` — za dokami jeden pas. Z daleka zostaje średnia z mapy.
    const blisko = prog(1200, 300, px).toVar(), kolej = zm(W.x.mul(U.kolej)), dok = zm(W.z), brzegWolny = zm(W.w), bit = (n) => step(.5, opis.z.div(n).floor().mod(2)), rodzajDrogi = opis.z.mod(4).toVar(), pelna = step(1.5, rodzajDrogi), doKonca = (a, c) => min(mix(float(1e6), s, bit(a)), mix(float(1e6), K.sub(s), bit(c)));
    const konDrogi = zm(doKonca(4, 8)), konPasa = zm(doKonca(16, 32)), droga = zm(brzegWolny.mul(mix(float(1), pelna.mul(tasma(konDrogi, 40, 1e7, px)), blisko))), pasDojazdu = zm(brzegWolny.mul(mix(float(1), step(.5, rodzajDrogi).mul(tasma(konPasa, 40, 1e7, px)), blisko)));
    // Odległość od krawędzi pod prostym kątem: na skosie krótsza niż w poprzek ringu. `goly` — krawędź bez modułu `skraj`.
    const skosny = step(.5, abs(dot(dW, vec2(dx.x, dy.x)).div(max(dx.x.mul(dx.x).add(dy.x.mul(dy.x)), 1e-9)))).toVar(), kosinus = mix(float(1), KRAWEDZ.cos, skosny), doKrawedzi = zm(pk.z.sub(b).mul(kosinus)), pd = zm(max(max(abs(dW.x.sub(dx.y)), abs(dW.y.sub(dy.y))).mul(kosinus), .02)), goly = zm(prog(10598, 10540, pk.z));
    const parking = zm(W.y), dworzec = zm(znak(4).mul(blisko));
    // ── Pasy pokładu ──
    const T = (a, c) => tasma(b, a, c, py), serwis = zm(T(1900, 2350)), lozeSzyny = zm(T(2350, 3450).mul(kolej)), peron = zm(T(3450, 4200).mul(kolej)), lozeMalej = zm(T(4440, 4960).mul(kolej)), aleja = zm(T(5200, 5400).mul(max(kolej, step(.05, parking))));
    // Tam, gdzie nie ma szyn, wzdłuż kei biegnie droga serwisowa do sąsiednich doków. Dwa pasy drogi z kosmosu: kołowanie bliżej doków, przyziemienie dalej. Do każdego doku i modułu parkingu prowadzi od niej łącznik (u modułu tam, gdzie łuk ostatniej uliczki podchodzi najbliżej).
    const srodek = abs(s.sub(K.mul(.5))).toVar(), sParkingu = s.sub(znak(64).mul(PRZESUNIECIE_PARKINGU)).toVar(), polowki = abs(fract(sParkingu.div(K).mul(2)).sub(.5)).mul(K).mul(.5).toVar(), rozjazd = abs(b.sub(8458)).div(82).clamp(0, 1).toVar(), lacznikDoku = tasma(b, 8200, 8540, py).mul(tasma(srodek, -400, 340, px)).mul(dok), lacznikParkingu = tasma(b, 8376, 8540, py).mul(tasma(polowki, -400, rozjazd.mul(rozjazd).mul(rozjazd).mul(44).add(58), px)).mul(step(.05, parking)).mul(jest(C.dworzec).oneMinus()).mul(step(0, sParkingu)).mul(znak(128).mul(step(K.mul(.5), sParkingu)).oneMinus()), dojazd = zm(tasma(b, 2590, 2830, py).mul(kolej.oneMinus()).mul(dok.oneMinus()).mul(brzegWolny)), pasy = zm(max(max(dojazd, max(tasma(b, 8560, 8840, py).mul(pasDojazdu), tasma(b, 9020, 9680, py).mul(droga))), max(lacznikDoku, lacznikParkingu)));
    // ── Płyty: pole 473 × 400 m w ramie z ciemnego kamienia, w nim gładkie płyty 118 × 100 m, a z bliska ich podział ──
    const okS = K.div(16), okD = okS.div(4), pole = floor(vec2(s.div(okS), b.div(100))).toVar(), ton = zm(los(pole.add(vec2(opis.w.mul(3.7), opis.w)))), drobne = floor(vec2(s.div(okD), b.div(25))), ton2 = los(drobne.add(opis.w)), widac = zm(prog(70, 18, max(px, py))), widac2 = zm(prog(11, 3, max(px, py)));
    const rama = zm(max(co(s.add(8), KROK / 4, 16, px), co(b.add(8 - 50), 400, 16, py))), fuga = zm(max(co(s.add(1.2), KROK / 16, 2.4, px), co(b.add(1.2), 100, 2.4, py))), fuga2 = zm(max(co(s.add(.35), KROK / 64, .7, px), co(b.add(.35), 25, .7, py)).mul(widac2));
    const techn = zm(max(serwis, max(dok.mul(blisko), brzegWolny.oneMinus()).mul(.8))), barwa = zm3(mix(vec3(...B.kamien), vec3(...B.techniczny), techn));
    const przyziemienie = zm(tasma(b, 9020, 9680, py).mul(droga)), grafit = zm(max(lozeSzyny, lozeMalej));
    // Drogi to ten sam kamień o ton ciemniejszy, satynowy, jak w modułach parkingu; najciemniejszy jest pas przyziemienia.
    const pasBrzegu = zm(tasma(doKrawedzi, -20, KRAWEDZ.pas, pd).mul(goly)); barwa.assign(mix(barwa, vec3(...B.peron), max(max(peron, aleja), pasBrzegu))); barwa.assign(mix(barwa, mix(vec3(...B.jezdnia), vec3(...B.pas), przyziemienie), pasy)); barwa.assign(mix(barwa, vec3(...B.grafit), grafit));
    barwa.assign(mix(barwa, vec3(...B.techniczny).mul(.78), rama.mul(float(1).sub(max(max(max(grafit, pasy), pasBrzegu), max(peron, aleja)))).mul(.62)));
    barwa.mulAssign(mix(float(1), ton.mul(.085).add(.958), widac).mul(mix(float(1), ton2.mul(.05).add(.975), widac2)).mul(fuga.mul(mix(float(-.52), -.25, max(grafit, pasy.mul(.6)))).add(1)).mul(fuga2.mul(-.30).add(1)));
    // ślady użytkowania: rozległe, ledwie widoczne plamy, które rozbijają równą płytę, a z bliska drobne zarysowania
    const m0 = texture(arkusz, vec2(0)), slad = m0.sample(q.mul(1 / 5200)).x, rysy = m0.sample(q.mul(1 / 190)).x; barwa.mulAssign(slad.mul(.22).add(.86)); barwa.mulAssign(mix(float(1), rysy.mul(.30).add(.79), prog(6, 1.5, max(px, py))));
    // mosiężne wstawki: krawędzie peronu, alei, dzielników i pasa przy krawędzi pokładu
    const wstawki = zm(tasma(b, 2344, 2350, py).add(tasma(b, 3450, 3457, py)).add(tasma(b, 4193, 4200, py)).mul(kolej).add(tasma(b, 5196, 5202, py).add(tasma(b, 5398, 5404, py)).mul(max(kolej, step(.05, parking)))).add(tasma(doKrawedzi, KRAWEDZ.pas, KRAWEDZ.pas + 5, pd).mul(goly)).min(1)); barwa.assign(mix(barwa, vec3(...B.mosiadz), wstawki));
    // znaki poziome drogi: przerywana oś pasa przyziemienia, krawędzie, próg przed łącznikiem i progi tam, gdzie droga się kończy, bo pokład zwęża się dalej
    const koniec = zm(tasma(konDrogi, 74, 146, px).mul(co(b.sub(9020 + 22 - 9), 44, 18, py)).add(tasma(konDrogi, 40, 48, px)).mul(tasma(b, 9020, 9680, py)).mul(droga).add(tasma(konPasa, 40, 46, px).mul(tasma(b, 8560, 8840, py)).mul(pasDojazdu)).mul(blisko));
    const kreska = co(s, KROK / 16, 62, px), farba = zm(tasma(b, 9347, 9353, py).mul(kreska).add(tasma(b, 9026, 9029, py)).add(tasma(b, 9671, 9674, py)).mul(droga).add(koniec).add(tasma(b, 8699, 8701, py).mul(co(s, KROK / 32, 28, px)).mul(pasDojazdu)).add(tasma(srodek, 325, 330, px).mul(lacznikDoku)).add(tasma(b, 2708, 2712, py).mul(co(s, KROK / 32, 24, px)).mul(dojazd)).min(1)); barwa.assign(mix(barwa, vec3(...B.biel), farba.mul(.8)));
    // ── Światło ──
    const S = zm(cien ? cien(q) : float(1)), E = zm3(swiatloPortu(N, Ls, S.mul(.86), float(.85), false).add(swiatloPlanety(P, N).mul(.6)).add(.021)); If(b.lessThan(KRES_LAMP_KANALU), () => { E.addAssign(lampyKanalu(P, N)); });
    const wsp = (l) => plamy(s.sub(l[4] * KROK / l[1]), b.sub(l[0]), KROK / l[1], l[2], px).mul(l[3]);
    const cieple = wsp(L.serwis).mul(prog(1900, 1960, b)).add(wsp(L.aleja).mul(max(kolej, step(.05, parking))).mul(.8)).add(wsp(L.maszt).mul(kolej)), burszt = wsp(L.drogaA).mul(pasDojazdu).add(wsp(L.drogaB).mul(droga));
    // Rząd lamp wzdłuż gołej krawędzi: na skosie stoją dwa razy gęściej po ringu, więc co tyle samo metrów wzdłuż muru. Na najwęższym brzegu wystarcza aleja. Sama krawędź ma nad sobą linię światła (`linieMuru.js`).
    const okresL = mix(float(KROK / 16), KROK / 32, skosny).toVar(), wzdluzMuru = fract(s.div(okresL)).sub(.5).mul(okresL).div(kosinus).toVar(), odLampy = doKrawedzi.sub(KRAWEDZ.lampy).toVar(), pm = zm(max(px.div(kosinus), pd)), lampyMuru = zm(goly.mul(prog(5640, 6000, pk.z)).mul(brzegWolny)), plamaMuru = mix(float(1).div(wzdluzMuru.mul(wzdluzMuru).add(odLampy.mul(odLampy)).div(30 * 30).add(1)), float(Math.PI * 30 / (KROK / 16)).div(sqrt(odLampy.mul(odLampy).div(900).add(1))), prog(.35, 1.1, pm.div(KROK / 16)));
    const linia0 = zm(float(1).div(max(doKrawedzi, 0).div(46).pow2().add(1)).mul(goly));
    const nitka = (b0) => float(1).div(b.sub(b0).div(24).pow2().add(1)), turkusowe = nitka(2362).add(nitka(3438)).mul(.34).add(nitka(4450).add(nitka(4950)).mul(.20)).mul(kolej);
    // Lampy pokładu na skrzyżowaniach ram: siatka drobnych świateł, dzięki której wolny pokład ma nocą skalę.
    const wolny = zm(T(3450, 8460).mul(brzegWolny).mul(prog(60, 150, doKrawedzi)).mul(dok.oneMinus()).mul(parking.min(1).mul(.8).oneMinus())), bR = b.add(50 - 200).div(400).floor().mul(400).add(150).toVar(), krzyz = plamy(s, b.sub(bR).sub(200).abs().sub(0), KROK / 4, 30, px).mul(prog(110, 60, py)).mul(wolny);
    E.addAssign(vec3(...B.cieple).mul(cieple.add(krzyz.mul(.8)).add(plamaMuru.mul(lampyMuru).mul(.9)).add(linia0.mul(.85))).add(vec3(...B.bursztyn).mul(burszt)).add(vec3(...B.turkus).mul(turkusowe)).mul(.62));
    // Ciepła obwódka wykopów i linie prowadzące z miejsca wsiadania do hali: `obwodka` i `droga2` to [światło na posadzce, sama linia].
    const obwodka = vec2(0).toVar(), prowadzi = vec2(0).toVar();
    If(kolej.greaterThan(.3).and(b.greaterThan(2050)).and(b.lessThan(5260)).and(px.lessThan(60)), () => {
      const O = OBWODKA_WYKOPU; Loop({ start: int(0), end: int(OBWODEK), type: 'int', condition: '<', name: 'nrWykopu' }, ({ nrWykopu: i }) => {
        const w = U.wykopy.element(i), p = max(vec2(q.x.sub(w.y), max(w.z.sub(O.burta).sub(b), b.sub(w.w).sub(O.burta))), vec2(0)).toVar(), d = length(p).toVar();
        obwodka.assign(max(obwodka, vec2(exp(d.div(-O.poswiata)), tasma(d, O.linia[0], O.linia[1], max(py, px.mul(p.x.div(max(d, .1)))))).mul(step(.01, d)).mul(clamp(q.x.sub(w.x).add(60).div(40), 0, 1))));
      });
      If(b.greaterThan(3440).and(b.lessThan(4210)), () => {
        const H = U.hala, L2 = LINIE_HALI, wPrzod = q.x.greaterThan(H.x), dl = select(wPrzod, H.z.sub(H.x), H.x.sub(H.y)).toVar(), t = abs(q.x.sub(H.x)).div(dl).toVar(), u = clamp(t, 0, 1).toVar(), pochyl = u.mul(u.oneMinus()).mul(6 * (L2.b1 - L2.b0)).div(dl).toVar();
        const d = abs(b.sub(u.mul(u).mul(float(3).sub(u.mul(2))).mul(L2.b1 - L2.b0).add(L2.b0))).div(sqrt(pochyl.mul(pochyl).add(1))).add(max(t.sub(1), 0).mul(dl)).toVar(), pq = max(px.mul(pochyl).add(py).div(sqrt(pochyl.mul(pochyl).add(1))), .02);
        prowadzi.assign(vec2(exp(d.div(-L2.poswiata)), tasma(d, -L2.szer / 2, L2.szer / 2, pq)).mul(H.w));
      });
    });
    E.addAssign(vec3(...B.cieple).mul(obwodka.x.mul(.95)).add(vec3(...B.turkus).mul(prowadzi.x.mul(.34))));
    E.addAssign(vec3(...B.cieple).mul(parking.mul(T(5400, 8450)).mul(.055).add(dok.mul(T(2000, 8200)).mul(.05)))); E.addAssign(wspolne.walka(N, P));
    // ── Połysk: wypolerowany grafit i kamień odbijają niebo z planetą, dalekie lampy i Słońce ──
    const nv = clamp(V.z, 0, 1), F = zm(pow(nv.oneMinus(), 5)), R = zm3(vec3(V.x.negate(), V.y.negate(), V.z)), otocz = zm3(planetaWOdbiciu(P, R, float(.3)).add(vec3(.012, .017, .028))), gladkie = grafit.mul(.55).add(pasy.mul(.25)).add(.24), H = normalize(V.add(Ls)), blask = pow(max(H.z, 0), 60).mul(S).mul(max(Ls.z, 0));
    const kolor = zm3(barwa.mul(E).add(otocz.mul(F.mul(.8).add(.04)).mul(gladkie)).add(dot(E, vec3(.333)).mul(blask).mul(gladkie).mul(.22)));
    // ── Światła w posadzce ──
    const linia = (a, w) => tasma(b, float(a - w / 2), float(a + w / 2), py), pp = (l, r) => punkt(s, b.sub(l[0]), KROK / l[1], r, px, py);
    kolor.addAssign(vec3(...B.turkus).mul(linia(2362, 7).add(linia(3438, 7)).mul(1.7).add(linia(4450, 4).add(linia(4950, 4)).mul(1.35)).mul(kolej)));
    kolor.addAssign(vec3(...B.cieple).mul(linia(5204, 1.6).add(linia(5396, 1.6)).mul(max(kolej, step(.05, parking))).mul(1.1).add(pp(L.serwis, 3).mul(2.4)).add(punkt(s, b.sub(bR).sub(200), KROK / 4, 3.4, px, py).mul(wolny).mul(2.6))));
    kolor.addAssign(vec3(...B.cieple).mul(obwodka.y.mul(1.5)).add(vec3(...B.turkus).mul(prowadzi.y.mul(1.5))));
    kolor.addAssign(vec3(...B.bursztyn).mul(pp(L.drogaA, 4).mul(pasDojazdu).add(pp(L.drogaB, 4).mul(droga)).mul(3)));
    { const r = max(pm.mul(.75), 3.4), g = wzdluzMuru.mul(wzdluzMuru).add(odLampy.mul(odLampy)).div(r.mul(r)); kolor.addAssign(vec3(...B.cieple).mul(exp(g.mul(-1.6))).mul(float(3.4 * 3.4).div(r.mul(r))).mul(prog(80, 34, pm)).mul(lampyMuru).mul(2.6)); }
    // Z daleka parkingi i doki są plamami światła: łoża i modele zniknęły, zostaje ich udział w pikselu.
    const dal = prog(60000, 140000, odl); kolor.addAssign(vec3(...B.cieple).mul(parking.mul(T(5400, 8450)).mul(.085).add(dok.mul(T(1950, 8200)).mul(.034))).mul(dal));
    return vec4(max(kolor, vec3(0)), 1);
  })();
  // Jezdnie i płyty modułów leżą 0,3 m nad pokładem, a głębia z 10 km ma stopień kilku metrów: pokład ustępuje im o piksel własnego nachylenia.
  mat.polygonOffset = true; mat.polygonOffsetFactor = 1; mat.polygonOffsetUnits = 4;
  mat.map = mat.alphaMap = null; mat.userData.tekstury = mapa.tekstury; mat.addEventListener('dispose', () => mapa.tekstury.forEach((t) => t.dispose()));
  return mat;
}

/**
 * Siatka i materiał. `brzeg` — `brzegOrbity21(orbita)`. `srodek` — { cx, cy } środka ringu względem grupy sceny. `ustaw(sektor)` przepisuje wiersze wokół przęsła oka (raz na zmianę
 * przęsła), `kolej(wl)` odsłania otwory i łoża szyn.
 */
export function utworzPoklad21({ orbita: o, lewa, brzeg, wierszeKadluba, slonce, arkusz, srodek, U = uniformyPokladu(o), cien = null }) {
  const W = wierszePokladu({ orbita: o, lewa, wierszeKadluba, brzeg }), kolumn = KOLUMNY.length + 1, n = W.MAX * kolumn, g = new THREE.BufferGeometry();
  const poz = new THREE.BufferAttribute(new Float32Array(3 * n), 3), pk = new THREE.BufferAttribute(new Float32Array(3 * n), 3), indeks = new THREE.BufferAttribute(new Uint32Array(6 * W.MAX * (kolumn - 1)), 1);
  g.setAttribute('position', poz); g.setAttribute('pk', pk); g.setIndex(indeks); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e7); g.setDrawRange(0, 0);
  const material = materialPokladu({ U, M: mapaPokladu(lewa, o.liczba, o.krok, brzeg), slonce, arkusz, cien }), mesh = new THREE.Mesh(g, material); mesh.name = 'RingStocznia:21:lewa:pokład'; mesh.frustumCulled = false; mesh.visible = false; mesh.renderOrder = 1.2;      // po budowlach: karta odrzuca zasłonięte piksele
  const stan = { sektor: NaN, kolej: false, caly: false, wiersze: 0, trojkaty: 0 };
  // Od czego świeci posadzka przy zjazdach: wykopy dwóch najbliższych odcinków i hala najbliższej stacji, w drodze od początku przęsła oka.
  const znak = (s) => s - o.obwod * Math.floor(s / o.obwod + .5), stacje = lewa.odcinki.filter((q) => q.stacja && q.hala), blisko = [...lewa.odcinki];
  function ustawSwiatla(sektor) {
    const s0 = sektor * o.krok, odl = (q) => Math.abs(znak(q.wykop[0] - s0)), w = U.wykopy.array; blisko.sort((p, q) => odl(p) - odl(q));
    for (let i = 0; i < OBWODEK; i++) { const q = blisko[i >> 1], r = q && lewa.otwory.find((x) => (i & 1 ? x.rodzaj === 'wykopKolejki' && x.od === q.wykopKolejki[0] : x.rodzaj === 'wykop' && x.od === q.wykop[0])); if (r) { const a = znak(r.od - s0); w[i].set(a, a + r.lico - r.od, r.b0, r.b1); } else w[i].set(9e6, 9e6 + 1, 0, 0); }
    let naj = null; for (const q of stacje) if (!naj || Math.abs(znak(q.slot0 - s0)) < Math.abs(znak(naj.slot0 - s0))) naj = q;
    if (naj) { const a = znak(naj.slot0 - s0); U.hala.value.set(a, a + naj.hala[0] - naj.slot0, a + naj.hala[0] + naj.hala[1] * o.krok / 2 - naj.slot0, 1); } else U.hala.value.set(9e6, 0, 0, 0);
  }
  function ustaw(sektor, x0, y0, kolej = stan.kolej, caly = false) {
    if (stan.sektor === sektor && stan.kolej === kolej && stan.caly === caly) return false; stan.sektor = sektor; stan.kolej = kolej; stan.caly = caly; ustawSwiatla(sektor);
    const K = o.krok, ile = W.wiersze(sektor, kolej, caly), otw = caly ? 0 : W.otworyPrzy(sektor, kolej), P3 = poz.array, P2 = pk.array, I = indeks.array, S = W.S, ost = KOLUMNY.length; let v = 0, ix = 0, w0 = 0;
    for (let j = 0; j < ile; j++) {
      const s = S[j], a = o.kat - (sektor * K + s) / o.r, c = Math.cos(a), d = Math.sin(a), z = W.z(sektor * K + s), kraw = W.szer(sektor * K + s), koniec = kraw + ZA_KRAWEDZIA, w1 = w0; w0 = ost - 1; while (w0 > 0 && BOKI[w0 - 1] >= koniec) w0--;      // `w0` — ile kolumn leży przed krawędzią
      for (let i = 0; i < kolumn; i++, v++) { const b = i < w0 ? BOKI[i] : koniec, R = o.r + b; P3[3 * v] = R * c - x0; P3[3 * v + 1] = R * d - y0; P3[3 * v + 2] = i < ost ? z : z + FARTUCH.z; P2[3 * v] = s; P2[3 * v + 1] = b; P2[3 * v + 2] = kraw; }
      if (!j) continue; const sr = (S[j - 1] + s) / 2, nr = W.zeZnakiem(sektor + Math.floor(sr / K));
      if (o.przerwa && nr >= o.przerwa.od && nr < o.przerwa.do) continue;
      for (let i = 0; i < ost; i++) {
        if (otw && i < ost - 1 && W.wOtworze(otw, sr, (BOKI[i] + BOKI[i + 1]) / 2)) continue;
        // na wąskim brzegu kolumny za krawędzią leżą w jednym punkcie: trójkąt bez pola nie idzie na kartę; ostatnie pole to fartuch
        const l = v - 2 * kolumn + i, r = l + kolumn; if (i === ost - 1 || i < w1) { I[ix++] = l; I[ix++] = r; I[ix++] = l + 1; } if (i === ost - 1 || i < w0) { I[ix++] = r; I[ix++] = r + 1; I[ix++] = l + 1; }
      }
    }
    g.setDrawRange(0, ix); zbierzZakres(poz, 0, 3 * v); zbierzZakres(pk, 0, 3 * v); zbierzZakres(indeks, 0, ix); mesh.position.set(x0 + srodek.cx, y0 + srodek.cy, 0); mesh.updateMatrix();
    U.sektor.value = sektor - o.liczba * Math.floor(sektor / o.liczba); U.kolej.value = kolej ? 1 : 0; stan.wiersze = ile; stan.trojkaty = ix / 3; return true;
  }
  return { mesh, material, ustaw, stan, uniformy: U, siatka: W, dispose() { g.dispose(); material.dispose(); } };
}
