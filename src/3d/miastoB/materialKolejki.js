// WIELKA KOLEJKA „GOLFSZTROM”: jeden materiał belki, wagonów, foteli i ludzi oraz jeden dodający światło (smuga za składem) i pianę lądowania.
// Umowa: docs/nowa-gra/KONTRAKT-miasto-rozrywki-w-grze.md, „Kolejka”. Listy: `kolejkaListy.js`, bajty wierzchołka: `…/miasto-b/kolejka/eksport.py`.
//
// Wierzchołek belki siedzi w ramie toru z tabeli `tor` (25 punktów na odcinek): shader gnie odcinek wzdłuż osi, więc na łukach i w pętli nie ma łamań
// ani szpar. Smuga za składem to odległość do ogona najbliższych składów z przodu (`slady`), policzona na metr toru, nie na odcinek.
// ŚWIATŁO te same miary co `zestawMaterial.js` (`WYGLAD`), żeby porcelana belki i podpór była tą samą porcelaną.
// AGENT: zmienna z wartością nadaną pierwszy raz w `If` jest poza nim zerem; każda dostaje wartość przed gałęzią.
import * as THREE from 'three/webgpu';
import { Fn, If, abs, attribute, clamp, cross, dFdx, dFdy, dot, exp, float, floor, fract, instanceIndex, length, max, min, mix, normalize, pow, select, sign, sin, smoothstep, step, storage, uint, varyingProperty, vec2, vec3, vec4 } from 'three/tsl';
import { luminancjaWidocznosci, pozycjaWzglOka, widocznoscSlonca3D } from '../slonce/cienCial.js';
import { swiatloRingu } from '../ringStocznia/swiatloRingu.js';
import { planetaWOdbiciu, swiatloPlanety } from '../tor21/materialToru.js';
import { ustawMieszanieSzkla } from '../szklo/szkloTSL.js';
import { cienMiasta } from './cienMiastaB.js';
import { lunaMiasta } from './morzeOdbicia.js';
import { doSceny } from './ramaB.js';
import { WYGLAD, ZE_ZRODEL } from './zestawMaterial.js';
import { zostawZrodla } from '../swiatloZrodel.js';
import { BITY_MIEJSCA, BITY_RZECZY, CZESCI, SLAD } from './kolejkaListy.js';

/** Rodzaje parametru wierzchołka, te same liczby co w `ksztalty.py`. */
export const PAR = Object.freeze({ sierp: 1, linia: 2, przegub: 3, tlum: 4, szyna: 6, smuga: 7, piana: 8 });
/** Barwa smugi za składem i strojenie: najcieńsza listwa światła na ekranie [px] trzyma linię belki z sześciu kilometrów. */
export const WYGLAD_KOLEJKI = Object.freeze({ slad: [1, .36, .12], najciensza: 1.5, linia: [.62, .347, .124], naped: [.05, .68, .78], WODA: -405 });
/** Barwy ubrań, włosów i skóry tłumu z daleka: średnie czternastu sylwetek. */
const UBRANIA = [[.70, .68, .63], [.62, .085, .045], [.03, .27, .31], [.72, .43, .08], [.04, .07, .19], [.62, .30, .33], [.10, .24, .13], [.30, .52, .60]], GLOWY = [[.30, .17, .10], [.05, .03, .02], [.40, .245, .09], [.12, .055, .022], [.46, .255, .15], [.022, .015, .011], [.60, .36, .24], [.25, .125, .068]];
const los1 = (p) => fract(sin(p).mul(43758.5453)), los2 = (p) => fract(sin(dot(p, vec2(127.1, 311.7))).mul(43758.5453)), rowne = (a, b, d) => step(abs(a.sub(b)), d), jest = (a, n) => abs(a.sub(n)).lessThan(.5);
const trzy = (a) => vec3(...a), maleje = (a, b, x) => smoothstep(a, b, x).oneMinus();      // stałe odwrócone progi w `smoothstep` to w WGSL błąd


export function buforyKolejki({ lista, pudla, tor, odcinki, slady, wagony }) {
  const b = (a, typ, nazwa) => storage(a, typ, a.count).toReadOnly().setName(nazwa);
  return { lista: b(lista, 'uvec2', 'kolLista'), pudla: b(pudla, 'vec4', 'kolPudla'), tor: b(tor, 'vec4', 'kolTor'), odcinki: b(odcinki, 'vec4', 'kolOdcinki'), slady: b(slady, 'vec4', 'kolSlady'), wagony: b(wagony, 'vec4', 'kolWagony') };
}
/** Ośmiościan → kierunek jednostkowy. */
const zOsmio = (o) => { const z = float(1).sub(abs(o.x)).sub(abs(o.y)).toVar(), t = max(z.negate(), 0).toVar(); return normalize(vec3(o.x.sub(select(o.x.greaterThanEqual(0), t, t.negate())), o.y.sub(select(o.y.greaterThanEqual(0), t, t.negate())), z)); };
/** Jasność smugi [0…1] w odległości d metrów za ostatnim wagonem. */
const zanikSmugi = (d, moc) => exp(d.div(-SLAD / 3)).mul(moc).mul(step(0, d)).mul(maleje(SLAD * .9, SLAD * 1.3, d));

/** Egzemplarz i wierzchołek → miejsce w ramie miasta. `U.piksel` — metry na piksel w odległości 1 m. Lustro na procesorze: `scripts/miastoB-kolejka-rysunek.mjs`. */
function wierzcholek(B, U, W) {
  const e = B.lista.element(instanceIndex).toVar(), nr = e.x.bitAnd(uint((1 << BITY_MIEJSCA) - 1)).toVar(), miejsce = float(e.x.shiftRight(uint(BITY_MIEJSCA)).bitAnd(uint(255))).toVar(), rzecz = float(e.x.shiftRight(uint(BITY_RZECZY)).bitAnd(uint(7))).toVar(), iw = e.y.mul(uint(2)).toVar();
  const pd = B.pudla.element(iw).toVar(), pw = B.pudla.element(iw.add(uint(1))).toVar(), a = attribute('kolA', 'vec4').toVar(), k = attribute('kolK', 'vec4').toVar(), l = attribute('kolL', 'vec4').toVar();
  const p = pd.xyz.add(a.xyz.mul(pw.xyz)).toVar(), c = floor(a.w.mul(65535).add(.5)).toVar(), hi = floor(c.div(256)).toVar(), n = zOsmio(vec2(hi, c.sub(hi.mul(256))).div(255).mul(2).sub(1)).toVar();
  const rodz = floor(l.y.mul(255).add(.5)).toVar(), wart = floor(l.z.mul(255).add(.5)).add(floor(l.w.mul(255).add(.5)).mul(256)).toVar();
  const P = vec3(0).toVar(), N = vec3(0, 0, 1).toVar(), T = vec3(1, 0, 0).toVar(), G = vec3(0, 0, 1).toVar(), smuga = float(0).toVar(), cecha = float(0).toVar(), jasno = float(1).toVar(), O = vec3(0).toVar(), droga = p.x.toVar(), glebia = float(0).toVar();
  // Listwa światła cieńsza od piksela migałaby i gasła: rozsuwa się do stałej grubości na ekranie, a blednie wolniej, niż rośnie.
  const naLinii = jest(rodz, PAR.linia).toVar(), wBok = step(4096, wart).toVar(), r1 = wart.sub(wBok.mul(4096)).toVar(), gora = step(2048, r1).toVar(), wys = r1.sub(gora.mul(2048)).div(100).toVar();
  const rozsun = (odl) => { const d = min(max(odl.mul(U.piksel).mul(WYGLAD_KOLEJKI.najciensza).sub(wys), 0).mul(.5), 40).toVar(), zn = gora.mul(2).sub(1); If(naLinii, () => { p.y.addAssign(wBok.mul(zn).mul(d)); p.z.addAssign(wBok.oneMinus().mul(zn).mul(d)); p.addAssign(n.mul(d.mul(.35))); jasno.assign(pow(wys.div(wys.add(d.mul(2))), .32)); }); };
  If(rzecz.lessThan(.5), () => {
    const i0 = nr.mul(uint(2)).toVar(), o0 = B.odcinki.element(i0).toVar(), o1 = B.odcinki.element(i0.add(uint(1))).toVar(), sl = B.slady.element(nr).toVar();
    const u = clamp(p.x.div(120).add(.5), 0, 1).toVar(), t = u.mul(CZESCI).toVar(), i = min(floor(t), CZESCI - 1).toVar(), f = t.sub(i).toVar(), j = uint(o0.w.add(i).add(.5)).mul(uint(2)).toVar();
    const A0 = B.tor.element(j).toVar(), A1 = B.tor.element(j.add(uint(1))).toVar(), B0 = B.tor.element(j.add(uint(2))).toVar(), B1 = B.tor.element(j.add(uint(3))).toVar(), C = mix(A0, B0, f).toVar();
    T.assign(normalize(mix(zOsmio(A1.zw), zOsmio(B1.zw), f))); const R = normalize(cross(mix(zOsmio(A1.xy), zOsmio(B1.xy), f), T)).toVar(); G.assign(cross(T, R)); O.assign(o0.xyz.add(C.xyz)); glebia.assign(C.w);
    droga.assign(u.mul(o1.x)); cecha.assign(o1.y);
    smuga.assign(max(zanikSmugi(sl.x.sub(droga), sl.y), zanikSmugi(sl.z.sub(droga), sl.w)));
    // sierp: stępka schodzi niżej, a jej boki robią się prawie pionowe
    const waga = select(jest(rodz, PAR.sierp), wart.div(4095), select(naLinii, wBok, float(0))).toVar(), g = C.w; p.y.addAssign(sign(p.y).mul(waga).mul(g).mul(.035)); p.z.subAssign(waga.mul(g));
    If(jest(rodz, PAR.sierp).and(abs(n.y).greaterThan(.2)), () => { n.assign(normalize(mix(n, normalize(vec3(0, sign(n.y).mul(g.add(3)), g.mul(.035).sub(2.8))), g.div(g.add(6))))); });
    rozsun(length(O.sub(W.oko))); P.assign(O.add(R.mul(p.y)).add(G.mul(p.z))); N.assign(normalize(T.mul(n.x).add(R.mul(n.y)).add(G.mul(n.z))));
  }).Else(() => {
    const i0 = nr.mul(uint(5)).toVar(), w0 = B.wagony.element(i0).toVar(), w1 = B.wagony.element(i0.add(uint(1))).toVar(), w2 = B.wagony.element(i0.add(uint(2))).toVar(); T.assign(w1.xyz); G.assign(w2.xyz); const R = cross(G, T).toVar(); O.assign(w0.xyz); cecha.assign(w1.w);
    If(rzecz.greaterThan(1.5), () => {      // człowiek albo fotel: miejsce w rzędzie, ręce lekko falują w pędzie
      const rzad = floor(miejsce.div(16)).toVar(), kol = miejsce.sub(rzad.mul(16)).toVar(), f = W.czas.mul(2.1).add(miejsce.mul(1.93)).toVar(), nad = max(p.z.add(.42), 0).toVar();
      p.x.addAssign(sin(f).mul(nad).mul(.10).sub(nad.mul(min(w2.w, 230)).mul(.0007))); p.y.addAssign(sin(f.mul(.71).add(1.3)).mul(nad).mul(.08));
      p.x.addAssign(rzad.mul(U.miejsca.y).add(U.miejsca.x)); p.y.addAssign(select(kol.lessThan(7.5), kol.sub(7).mul(U.miejsca.z).sub(U.miejsca.w), kol.sub(8).mul(U.miejsca.z).add(U.miejsca.w)));
    });
    If(jest(rodz, PAR.przegub), () => { const w3 = B.wagony.element(i0.add(uint(3))).toVar(), w4 = B.wagony.element(i0.add(uint(4))).toVar(), t = clamp(wart.div(1000), 0, 1).toVar(); p.addAssign(select(p.x.greaterThan(0), w3.xyz, w4.xyz).mul(t.mul(t).mul(float(3).sub(t.mul(2))))); });
    rozsun(length(O.sub(W.oko))); P.assign(O.add(T.mul(p.x)).add(R.mul(p.y)).add(G.mul(p.z))); N.assign(normalize(T.mul(n.x).add(R.mul(n.y)).add(G.mul(n.z)))); smuga.assign(w0.w); droga.assign(p.x);
  });
  return { p, n, P, N, k, l, rodz, wart, rzecz, smuga, cecha, jasno, droga, glebia };
}

const mocKodu = (kod) => mix(float(.64), 1.89, step(.77, kod)).add(step(.98, kod).mul(1.05));
/** Kreska szerokości `szer` co `okres` metrów, z wygładzeniem na piksel `px`; z daleka jej średnia. */
const kreska = (x, okres, szer, px) => mix(clamp(float(szer / 2).sub(abs(fract(x.div(okres).add(.5)).sub(.5)).mul(okres)).div(max(px, .02)).add(.5), 0, 1), float(szer / okres), smoothstep(.45, 1.1, px.div(okres)));

export function materialKolejki({ B, U, W, slonce, nazwa }) {
  const mat = new THREE.MeshBasicNodeMaterial(), wspolne = swiatloRingu(), cien = cienMiasta(W), podlogiNaBelce = lunaMiasta(W); mat.name = nazwa;
  const vP = varyingProperty('vec4', 'vKolP'), vNn = varyingProperty('vec3', 'vKolN'), vR = varyingProperty('vec3', 'vKolR'), vNr = varyingProperty('vec3', 'vKolNr'), vK = varyingProperty('vec4', 'vKolK'), vL = varyingProperty('vec4', 'vKolL'), vS = varyingProperty('vec4', 'vKolS');
  mat.positionNode = Fn(() => {
    const w = wierzcholek(B, U, W); vP.assign(vec4(w.p, w.rzecz)); vNn.assign(w.n); vR.assign(w.P); vNr.assign(w.N); vK.assign(vec4(w.k.rgb.mul(w.k.rgb), w.k.a)); vL.assign(vec4(w.l.x, w.rodz, w.wart, w.jasno)); vS.assign(vec4(w.smuga, w.cecha, w.droga, w.glebia));
    return w.P;
  })();
  mat.colorNode = Fn(() => {
    const p = vP.xyz, dx = vec3(0).toVar(), dy = vec3(0).toVar(); dx.assign(dFdx(vR)); dy.assign(dFdy(vR));      // pochodne przed gałęziami
    const px = max(length(dx), length(dy)).toVar(), P = pozycjaWzglOka().toVar(), V = P.div(length(P)).negate().toVar(), Nr = normalize(vNr).toVar(), N = doSceny(W, Nr).toVar(), n = normalize(vNn).toVar(), L = vec3(slonce).toVar();
    const kod = vK.a, barwa = max(vK.rgb, 0).toVar(), ao = clamp(vL.x, 0, 1).toVar(), rodz = floor(vL.y.add(.5)).toVar(), naBelce = vP.w.lessThan(.5).toVar(), czlowiek = step(1.5, vP.w).toVar(), wagon = step(.5, vP.w).mul(czlowiek.oneMinus()).toVar(), smuga = clamp(vS.x, 0, 1).toVar(), naped = step(.5, vS.y).toVar(), s = vS.z.toVar();
    const swieci = step(.55, kod).toVar(), szyba = rowne(kod, .35, .03).toVar(), mosiadz = max(rowne(kod, .17, .03), step(barwa.y.mul(1.35), barwa.x).mul(step(barwa.z.mul(1.9), barwa.y)).mul(step(barwa.x, .56)).mul(step(barwa.x.mul(.4), barwa.y)).mul(swieci.oneMinus()).mul(czlowiek.oneMinus()).mul(.75)).toVar();
    // ── Powierzchnia ──
    If(jest(rodz, PAR.tlum), () => {      // ludzie z daleka: barwa z rzędu, miejsca i wagonu, a między ramionami ciemniej
      const m = floor(abs(p.y).sub(.41).div(1.28)).toVar(), h = floor(los2(vec2(m.add(vL.z.mul(9)), vS.y.add(floor(p.x.div(2.4)).mul(5)))).mul(7.99)).toVar(), glowa = step(.7, n.z), kt = vec3(...UBRANIA[0]).toVar(), kg = vec3(...GLOWY[0]).toVar();
      for (let i = 1; i < 8; i++) { const q = rowne(h, i, .5); kt.assign(mix(kt, trzy(UBRANIA[i]), q)); kg.assign(mix(kg, trzy(GLOWY[i]), q)); }
      const u = abs(fract(abs(p.y).sub(.41).div(1.28)).sub(.5)).mul(2), blisko = maleje(.5, 1.4, px); barwa.assign(mix(mix(trzy([.42, .30, .26]), mix(kt, kg, glowa), maleje(1.2, 3.2, px)), vec3(.05, .045, .05), smoothstep(.72, .95, u).mul(blisko).mul(.8)));
    });
    // spoiny płyt porcelany co 20 m i dylatacje, nity na mosiądzu; tylko dopóki mają ponad piksel
    If(naBelce.and(swieci.lessThan(.5)).and(rodz.lessThan(5.5)), () => { barwa.mulAssign(float(1).sub(kreska(s, 20, .28, px).mul(.30))); barwa.mulAssign(los1(floor(s.div(20)).add(vS.y.mul(3))).sub(.5).mul(.05).mul(maleje(1.5, 6, px)).add(1)); const zeb = abs(p.y).greaterThan(9); If(zeb.not().and(p.z.lessThan(-33)), () => { barwa.mulAssign(float(1).sub(kreska(p.z, 6.5, .16, px).mul(.22))); }); });
    // ── Światło ──
    const wid = vec3(widocznoscSlonca3D(P)).toVar(), dzien = clamp(float(luminancjaWidocznosci(wid)), 0, 1).toVar(), noc = max(dzien.oneMinus(), W.noc).toVar(), nl = max(dot(N, L), 0).toVar(), S = float(1).toVar();
    If(nl.greaterThan(0).and(dzien.greaterThan(.002)), () => { S.assign(cien(vR.add(vec3(0, 0, 26)), Nr)); });      // mapa cienia miasta zna też samą belkę: punkt czyta ją ponad nią
    const sl = wid.mul(S).mul(smoothstep(0, .34, ao).mul(.45).add(.55)).mul(vec3(1, .97, .925)).toVar(), gora = Nr.z.mul(.5).add(.5).toVar(), dol = gora.oneMinus().toVar(), hW = vR.z.sub(WYGLAD_KOLEJKI.WODA).toVar(), nadLustrem = smoothstep(-40, 0, hW).toVar(), nadWoda = exp(max(hW, 0).div(-170)).mul(nadLustrem).toVar();
    const E = sl.mul(nl).mul(WYGLAD.slonce).toVar();
    E.addAssign(trzy(WYGLAD.niebo).mul(zostawZrodla(ZE_ZRODEL.niebo)).mul(gora.mul(.75).add(.25)).mul(dzien).add(mix(trzy(WYGLAD.zOtchlani), trzy(WYGLAD.zWody), nadLustrem).mul(dol).add(trzy(WYGLAD.zPlacow).mul(gora.mul(dol).mul(4))).mul(dzien).mul(zostawZrodla(ZE_ZRODEL.odbite))).add(trzy(WYGLAD.nocNieba).mul(zostawZrodla(ZE_ZRODEL.nocNieba)).mul(gora.mul(.6).add(.4))).add(trzy(WYGLAD.nocMiasta).mul(zostawZrodla(ZE_ZRODEL.nocMiasta)).mul(dol.mul(.8).add(.2))).add(trzy(WYGLAD.nocWody).mul(dol.mul(.85).add(.15)).mul(nadWoda)).mul(ao));
    E.addAssign(swiatloPlanety(P, N).mul(zostawZrodla(ZE_ZRODEL.planeta)).mul(ao.mul(.8).add(.2)));
    // własne światła: listwy na kantach grzeją porcelanę obok siebie, żar pod burtą wózki, a w wagonie świeci podłoga
    const slad = trzy(WYGLAD_KOLEJKI.slad).toVar(), barwaLinii = mix(trzy(WYGLAD_KOLEJKI.linia), trzy(WYGLAD_KOLEJKI.naped), naped).toVar(), moc = mix(float(.55), 1.25, noc).toVar();
    If(naBelce, () => {
      const d = max(abs(p.z.add(24.2)).sub(1.9), 0).toVar(); E.addAssign(barwaLinii.add(slad.mul(smuga)).mul(exp(d.div(-2.6)).mul(smoothstep(3.6, 5.2, abs(p.y)))).mul(.62).mul(moc)); E.addAssign(slad.mul(smuga.mul(1.2)).mul(smoothstep(-26, -17, p.z)));
    }).Else(() => {
      E.addAssign(vec3(1, .20, .09).mul(exp(abs(p.z.add(8.7)).div(-1.9))).mul(wagon).mul(moc).mul(1.1)); const wSrodku = smoothstep(-2.3, -1.7, p.z).mul(maleje(11.9, 12.4, abs(p.y))).mul(maleje(10.6, 13.5, p.x)).toVar(); E.addAssign(vec3(1, .62, .36).mul(wSrodku).mul(mix(float(.05), .34, noc)).mul(ao.mul(.5).add(.5)));
    });
    E.addAssign(wspolne.walka(N, P)); E.addAssign(podlogiNaBelce(vR, Nr).mul(WYGLAD.podlogi));      // „disco podłogi” kładą barwę także na belce i wagonach
    // ── Połysk i odbicie ──
    const nv = clamp(dot(N, V), 0, 1).toVar(), F5 = pow(nv.oneMinus(), 5).toVar(), Rf = N.mul(dot(N, V).mul(2)).sub(V).toVar(), nh = max(dot(N, normalize(V.add(L))), 0).toVar(), lakier = wagon.mul(step(barwa.y.mul(3), barwa.x)).mul(swieci.oneMinus()).toVar();
    const otoczenie = planetaWOdbiciu(P, Rf, mix(float(.30), .06, max(szyba, lakier))).add(mix(vec3(.030, .060, .066).mul(dzien).add(vec3(.004, .014, .017)), vec3(.040, .052, .070).mul(dzien).add(vec3(.006, .008, .012)), smoothstep(-.15, .25, Rf.z)).mul(zostawZrodla(ZE_ZRODEL.lustro))).toVar();
    const polysk = sl.mul(min(nl.mul(4), 1)).mul(pow(nh, mix(mix(float(34), 90, lakier), 260, szyba)).mul(mix(mix(float(.16), .55, lakier), 2.1, szyba))).mul(F5.mul(2.5).add(1)).mul(czlowiek.mul(-.7).add(1)).toVar();
    const kolor = barwa.mul(E).add(polysk).add(otoczenie.mul(F5.mul(.8).add(mix(float(.045), .09, lakier))).mul(ao).mul(czlowiek.oneMinus())).toVar();
    kolor.assign(mix(kolor, barwa.mul(E).mul(.62).add(barwa.mul(otoczenie.mul(2.4).add(E.mul(.42)).add(zostawZrodla(0).mul(.05)))).add(polysk.mul(barwa).mul(2.6)), mosiadz));
    If(szyba.greaterThan(.5), () => { kolor.assign(vec3(.020, .027, .031).add(vec3(1, .60, .30).mul(noc.mul(.05).add(.015))).add(otoczenie.mul(F5.mul(.9).add(.085))).add(polysk.mul(.8))); });
    // ── Światła ──
    If(swieci.greaterThan(.5), () => {
      const b = barwa.toVar();
      If(naBelce.and(kod.greaterThan(.77)), () => {
        // strefa napędu: fala jaśniejszych cewek płynie z jazdą, każdy punkt powtarza się co cztery sekundy; za składem listwa żarzy się koralem
        const fala = sin(s.mul(Math.PI / 30).sub(W.czas.mul(Math.PI / 2))).mul(.5).add(.5); b.mulAssign(mix(float(1), fala.mul(fala).mul(.55).add(.72), naped)); b.assign(b.mul(smuga.mul(mix(float(.35), .9, naped)).add(1)).add(slad.mul(smuga).mul(mix(float(.62), 0, naped)).mul(step(-30, p.z))));      // na napędzie i na stępce światło zostaje turkusowe: z koralem dałoby biel
        b.mulAssign(float(1).sub(kreska(s, 5, .22, px).mul(.55)));
      });
      kolor.assign(b.mul(mocKodu(kod)).mul(clamp(vL.w, 0, 1)));
    });
    // szyny za składem są rozgrzane i stygną; z daleka to udział szyn w płaskim wierzchu belki
    If(jest(rodz, PAR.szyna), () => { const zar = smuga.mul(sqrtLub(smuga)).mul(vL.z.div(1000)).toVar(); kolor.assign(kolor.mul(float(1).sub(zar.mul(.8))).add(slad.mul(zar).mul(2.9))); });
    // w dzień światło dodane do białej porcelany znika w bieli: pod smugą grzbiet i żebra najpierw gasną, potem świecą
    If(naBelce.and(jest(rodz, PAR.szyna).not()).and(jest(rodz, PAR.linia).not()), () => { const gora = smuga.mul(smoothstep(-23, -18, p.z)).toVar(); kolor.assign(kolor.mul(float(1).sub(gora.mul(.62))).add(slad.mul(gora).mul(1.15))); });
    return vec4(max(kolor, vec3(0)), 1);
  })();
  mat.map = mat.alphaMap = null; return mat;
}
const sqrtLub = (x) => pow(max(x, 1e-5), .5);

/** Smuga światła za składem (samo dodawanie) i piana lądowania (kryje). Wynik jest już pomnożony przez krycie. */
export function materialSwiatelKolejki({ B, U, W, nazwa }) {
  const mat = ustawMieszanieSzkla(new THREE.MeshBasicNodeMaterial()); mat.name = nazwa;
  const vA = varyingProperty('vec4', 'vKolSa'), vB = varyingProperty('vec4', 'vKolSb'), vQ = varyingProperty('vec3', 'vKolSq');
  mat.positionNode = Fn(() => {
    const w = wierzcholek(B, U, W), P = w.P.toVar(), sila = w.smuga.toVar();
    If(jest(w.rodz, PAR.piana), () => { P.z.assign(float(WYGLAD_KOLEJKI.WODA).add(max(w.p.z, .15).mul(sila.mul(.8).add(.2)))); });
    vA.assign(vec4(w.rodz, w.wart, sila, w.droga)); vB.assign(vec4(w.p, w.cecha)); vQ.assign(P); return P;
  })();
  mat.fragmentNode = Fn(() => {
    const rodz = floor(vA.x.add(.5)).toVar(), sila = clamp(vA.z, 0, 1).toVar(), wynik = vec4(0).toVar(), t = W.czas;
    If(jest(rodz, PAR.smuga), () => {
      // środek między szynami najmocniejszy, brzegi miękkie; wzdłuż biegną drobne nici, więc smuga nie jest płaską wstążką
      const bok = step(1500, vA.y).toVar(), y = vB.y.toVar(), srodek = float(1).sub(pow(abs(y).div(11), 2)), brzeg = float(1).sub(pow(abs(abs(y).sub(13)).div(2.7), 2)), prof = max(mix(srodek, brzeg.mul(1.25), bok), 0).toVar();
      const nic = sin(y.mul(2.6).add(sin(vA.w.mul(.045).add(t.mul(2.2))).mul(1.8))).mul(.5).add(.5), pr = pow(max(sila, 1e-5), 1.5); wynik.assign(vec4(trzy(WYGLAD_KOLEJKI.slad).mul(pr).mul(prof).mul(nic.mul(.5).add(.75)).mul(1.35), 0));
    }).ElseIf(jest(rodz, PAR.piana), () => {
      const u = clamp(vB.x.sub(22).div(-172), 0, 1).toVar(), g = clamp(vA.y.div(1000), 0, 1).toVar(), q = vQ.xy.mul(.19).add(vec2(g.mul(5).sub(t.mul(1.9)), u.mul(9))).toVar();
      const szum = (z) => { const i = floor(z), f = fract(z), h = f.mul(f).mul(vec2(3).sub(f.mul(2))); return mix(mix(los2(i), los2(i.add(vec2(1, 0))), h.x), mix(los2(i.add(vec2(0, 1))), los2(i.add(vec2(1, 1))), h.x), h.y); };
      const pi = szum(q).mul(.62).add(szum(q.mul(3.1).add(7.7)).mul(.38)).toVar(), a = smoothstep(g.mul(.62).add(u.mul(.34)).add(.08), g.mul(.62).add(u.mul(.34)).add(.46), pi).mul(sila).mul(maleje(.72, 1, u)).mul(smoothstep(0, .05, u)).mul(smoothstep(0, .07, g).mul(.7).add(.3)).mul(.88).toVar();
      const wid = clamp(float(luminancjaWidocznosci(widocznoscSlonca3D(pozycjaWzglOka()))), 0, 1); wynik.assign(vec4(vec3(.84, .93, .95).mul(mix(vec3(.10, .17, .19), vec3(.80, .82, .80), wid)).mul(a), a));
    });
    return wynik;
  })();
  return mat;
}
