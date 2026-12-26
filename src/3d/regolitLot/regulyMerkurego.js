// Merkury bez map: planeta-kopalnia z reguł. Barwa, połysk, rzeźba i światła nocy powstają z pomiaru wysokości, tabeli krain i położeń przemysłu, ten sam wzór
// od małej tarczy po grunt pod okrętem. Kolejność nakładania: skała i lawa → promienie młodych kraterów → pył kopalń → trasy → kopalnie, huty, farmy → światła.
import { teren } from '../planetaReguly/teren.js';
import { bezPowietrza } from '../planetaReguly/bezPowietrza.js';
import { siec } from '../planetaReguly/siecObiektow.js';
import { budowle } from './budowle.js';
import { RODZAJ } from './daneMerkurego.js';

const lin = v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
export const kolor = s => [1, 3, 5].map(i => lin(parseInt(s.slice(i, i + 2), 16) / 255));
const wLiniowe = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, kolor(v)]));
const PAL = wLiniowe({
  ciemna: '#4b4b4d', skala: '#7e7d7c', jasna: '#a9a7a5', lawa: '#918e8b', braz: '#8d8078', promien: '#e4e3e7', zbocze: '#b3b1af',
  dno: '#33353a', polka: '#5b5d61', sciana: '#43454a', halda: '#9d9a94', haldaJasna: '#b8b5ae', zuzel: '#262322', zuzelRdza: '#4a382d', hala: '#c2c1bc', halaCiemna: '#66676b', plac: '#86857f', ulica: '#4a4b4e',
  panel: '#1d2333', rama: '#454c5a', tor: '#303235', pobocze: '#57585a', kurz: '#b9b7b3', lod: '#d9e2e8', lodBrudny: '#8f969b', stal: '#aeb1b4'
});
const NOC = wLiniowe({ sod: '#ffb35a', biel: '#fff1d8', huta: '#ff6a2a', zar: '#ff3a10', tor: '#bfe0ff', zimna: '#d8e8ff' });

// Pomiar MESSENGER-a jest gładszy niż LOLA, więc te same kratery potrzebują w świetle większego przewyższenia.
const PRZEWYZSZENIE = [3.2, 5.5, 1.7];

export function regulyMerkurego(T, D) {
  D.przewyzszenie = PRZEWYZSZENIE;
  const { If, abs, clamp, dot, exp, float, floor, fract, length, max, min, mix, sin, smoothstep, step, vec2, vec3, vec4 } = T;
  const t = teren(T, D), B = bezPowietrza(T, D, t), G = siec(T, D, t), F = budowle(T, D, t, G), { wchodzi } = t, { pokrycie, rytm } = G, P3 = k => vec3(...PAL[k]), N3 = k => vec3(...NOC[k]), odw = x => x.oneMinus();

  /** Grunt w punkcie kuli `dir` przy pikselu `piksel` [m]: albedo, połysk (`woda`), nachylenie dla światła (wschód, północ), wysokość, cień i światła nocy. */
  function grunt(dir, piksel) {
    const m = t.miejsce(dir), K = B.ksztalt(m, piksel), { g, duzy, h } = K, splaszcz = ile => { const zostaje = odw(ile).toVar(); g.mulAssign(zostaje); duzy.mulAssign(zostaje); }, stokPomiaru = length(vec2(K.pom.y, K.pom.z)).toVar(), cechy = D.cechy(m.uv).toVar();

    // Szum wielkich skal: 420, 130 i 41 km, potem 13, 4,3 i 1,5 km dla brzegów. Mniejszy jest przesunięty gradientem większego, więc plamy mają zatoki i jęzory.
    const duze = vec4(0).toVar(), male = vec4(0).toVar(), Pw = vec3(m.P).toVar();
    t.seria([[420000, 0, 24000], [130000, 1, 9000], [41000, 2, 3000], [13000, 3, 900]], (l, i, dalej, _, nr) => { const n = t.szum(Pw, l, i); Pw.addAssign(n.xyz.mul(float(l).mul(dalej))); duze.addAssign(t.naPozycji(nr).mul(n.w).mul(wchodzi(float(l), piksel))); });
    t.seria([[4300, 4, 0], [1500, 5, 0], [520, 6, 0]], (l, i, _, __, nr) => { const w = wchodzi(float(l), piksel).toVar(); If(w.greaterThan(0.01), () => { male.addAssign(t.naPozycji(nr).mul(t.szum(m.P, l, i).w.mul(w))); }); });
    const kepy = vec3(duze.z, duze.w, male.x).toVar(), rwany = duze.z.mul(0.55).add(duze.w.mul(0.45)).add(male.x.mul(0.35)).add(male.y.mul(0.25)).toVar(), ziarno = male.x.mul(0.4).add(male.y.mul(0.45)).add(male.z.mul(0.4)).toVar();

    // ── Skała, lawa, krainy ──
    const kraina = D.krainy(vec2(fract(m.uv.x.add(duze.x.mul(0.012)).add(duze.y.mul(0.006))), clamp(m.uv.y.add(duze.y.mul(0.014)).sub(duze.z.mul(0.006)), 0, 1))).toVar(), ton = kraina.x.mul(2).sub(1).toVar(), braz = kraina.y;
    const sigma = cechy.z.mul(255 / 8).toVar(); sigma.mulAssign(sigma);
    const { lawa } = B.lawa(cechy, h, sigma, duze.z.mul(130).add(duze.w.mul(70)).add(male.x.mul(30)).add(male.y.mul(14)), duze.y.mul(0.3).add(duze.z.mul(0.25)).add(duze.w.mul(0.16)).add(male.x.mul(0.08)).add(male.y.mul(0.05)), stokPomiaru, piksel);
    // Wylewy: na równinie lawy kolejne pokrywy różnią się odcieniem i kończą ostrym, zatokowym czołem.
    const wylew = smoothstep(-0.03, 0.03, duze.y.mul(0.8).add(duze.z.mul(0.5)).add(duze.w.mul(0.3)).add(male.x.mul(0.12))).toVar();
    const garb = B.garby(m, K.pom.x, sigma);
    const jasno = float(0.47).add(ton.mul(0.4)).add(duze.x.mul(0.22)).add(duze.y.mul(0.22)).add(duze.z.mul(0.07)).add(duze.w.mul(0.03)).add(lawa.mul(wylew.mul(0.16))).add(garb.x.mul(0.09)).add(garb.y.mul(0.05)).add(smoothstep(0.05, 0.3, stokPomiaru).mul(0.08)).add(B.osypiska(m, vec2(K.pom.y, K.pom.z), piksel, kepy).mul(0.16)).toVar();
    const barwa = mix(mix(P3('ciemna'), P3('skala'), smoothstep(-0.05, 0.5, jasno)), P3('jasna'), smoothstep(0.42, 1, jasno)).toVar();
    barwa.assign(mix(barwa, P3('braz').mul(jasno.mul(0.9).add(0.55)), clamp(braz.mul(0.6).add(lawa.mul(0.08)), 0, 0.7)));
    barwa.mulAssign(ziarno.mul(0.16).add(1));
    // Świeże kratery i strome ściany odsłaniają niezwietrzały, jaśniejszy grunt.
    barwa.mulAssign(K.swiezy.mul(0.6).add(smoothstep(0.34, 0.8, length(duzy.add(g))).mul(0.25)).add(1));

    const mlode = B.promienie(m, piksel, kepy), plamki = B.rozbryzgi(m, 105000, 2, 0.3, 5, piksel, kepy).add(B.rozbryzgi(m, 23000, 5, 0.12, 11, piksel, kepy).mul(0.7)).toVar();
    barwa.mulAssign(odw(mlode.topi.mul(0.22)));
    const swiezo = clamp(mlode.jasno.mul(0.95).add(odw(mlode.jasno).mul(plamki).mul(0.75)), 0, 0.92).toVar();
    barwa.assign(mix(barwa, P3('promien').mul(ziarno.mul(0.12).add(0.94)), swiezo));

    // ── Trasy ──
    const noc = vec3(0).toVar(), polysk = float(0).toVar(), cien = float(K.cien).toVar(), naSloncu = K.S;
    const kurz = float(0).toVar(), ruda = float(0).toVar(), jezdnia = float(0).toVar(), pobocze = float(0).toVar(), wal = float(0).toVar(), rura = float(0).toVar(), nocT = vec3(0).toVar(), gT = vec2(0).toVar(), zmieniony = float(0).toVar();
    G.trasy(m, o => {
      const d = abs(o.d).toVar(), k = o.klasa, wyrz = step(3.5, k).toVar(), mag = step(2.5, k).mul(odw(wyrz)).toVar(), pol = mix(mix(k.mul(k).mul(150).add(k.mul(110)).add(240), 2150, mag), 1000, wyrz).toVar();
      // Magistrala: dwie jezdnie, między nimi pas z rurociągiem. Mniejsze: jedna jezdnia. Wyrzutnia: jasna estakada z dwiema szynami.
      const jz = mix(pokrycie(d, pol.negate().mul(0.62), pol.mul(0.62), piksel), pokrycie(d, float(420), float(1330), piksel), mag).mul(odw(wyrz)).toVar();
      jz.mulAssign(o.naOsi); const pob = pokrycie(d, pol.negate(), pol, piksel).mul(o.naOsi).toVar(), wl = pokrycie(d, pol.mul(0.86), pol, piksel).mul(odw(wyrz)).mul(o.naOsi).toVar();
      jezdnia.assign(max(jezdnia, max(jz, pokrycie(d, float(330), float(560), piksel).mul(wyrz)))); pobocze.assign(max(pobocze, pob)); wal.assign(max(wal, wl)); zmieniony.assign(max(zmieniony, pob));
      rura.assign(max(rura, pokrycie(d, float(-95), float(95), piksel).mul(mag)));
      gT.addAssign(o.bok.mul(T.sign(o.d)).mul(pokrycie(d, pol.mul(0.93), pol.mul(1.02), piksel).sub(pokrycie(d, pol.mul(0.82), pol.mul(0.91), piksel)).mul(-0.3).mul(o.naOsi)));
      // Pył zwiany z jezdni: jasny, w smugach wzdłuż trasy, najgęstszy przy samym poboczu.
      const zas = mix(k.mul(1100).add(1300), 6800, mag).toVar(), sm = t.stok(vec3(o.s.div(9000), o.d.div(1500), o.nr)).w.toVar(); kurz.assign(max(kurz, exp(d.div(zas.mul(sm.mul(0.8).add(0.9)).max(400)).negate()).mul(mix(0.35, 0.42, mag)).mul(odw(wyrz.mul(0.5)))));
      // Bliżej osi ciemny nalot rudy zsypanej z wozów. Z całej tarczy nie schodzi poniżej piksela: sieć magistral jest znakiem rozpoznawczym planety, a sama droga ma 4 km.
      ruda.assign(max(ruda, exp(d.sub(pol).max(0).div(max(mix(k.mul(520).add(350), 3600, mag).mul(sm.mul(0.9).add(1)).max(200), piksel.mul(k.mul(0.28)))) .negate()).mul(mix(k.mul(0.16).add(0.18), 0.74, mag)).mul(odw(wyrz)))); 
      // Place obsługi przy magistrali: prostokąt co ok. 27 km, raz z lewej, raz z prawej.
      const co = o.s.div(27000).toVar(), nr = floor(co).toVar(), l = D.losowe(vec3(nr, o.nr, 77)).toVar(), wzdl = co.sub(nr).sub(0.5).mul(27000).add(l.y.sub(0.5).mul(9000)).toVar(), bokP = o.d.mul(step(0.5, l.x).mul(2).sub(1)).toVar(), dl = l.z.mul(1400).add(900).toVar();
      const plac = pokrycie(wzdl, dl.negate(), dl, piksel).mul(pokrycie(bokP, pol, pol.add(l.w.mul(1100).add(900)), piksel)).mul(step(1.5, k)).mul(odw(wyrz)).mul(o.naOsi).toVar();
      const H = F.hale(vec2(wzdl, bokP), 700, 420, float(5), 0.62, piksel); barwa.assign(mix(barwa, mix(P3('plac'), P3('hala'), H.dach.mul(wchodzi(520, piksel))), plac.mul(0.9)));
      // Noc: lampy po obu stronach jezdni. Ciemny odcinek może być tylko pośrodku drogi między węzłami. Z daleka cały pas świeci swoją średnią.
      const przerwa = max(max(odw(smoothstep(0.3, 0.36, o.doWezla.div(max(o.odcinek, 1)))), step(o.odcinek, 90000)), smoothstep(-0.12, 0.05, sin(o.s.div(43000).add(o.nr)).mul(0.6).add(sin(o.s.div(117000).add(o.nr.mul(2.3))).mul(0.5)).add(k.mul(0.09)).add(0.06))).toVar();
      const krok = mix(mix(2600, 1500, step(1.5, k)), 900, mag).toVar(), pkt = rytm(o.s, krok, float(190).div(krok), piksel).mul(o.naOsi).mul(pokrycie(d, pol.mul(0.8), pol.mul(1.08), piksel)).toVar();
      const luna = exp(d.div(pol.mul(0.9).add(piksel.mul(0.4))).mul(d.div(pol.mul(0.9).add(piksel.mul(0.4)))).negate()).mul(min(pol.div(piksel).mul(1.6), 1)).toVar();
      nocT.assign(max(nocT, N3('sod').mul(pkt.mul(1.5).add(luna.mul(mix(k.mul(0.1).add(0.2), 0.62, mag))).mul(przerwa).mul(odw(wyrz))).add(N3('biel').mul(plac.mul(0.35).mul(H.los.y)))));
      const cewka = pokrycie(o.s.sub(floor(o.s.div(40500)).mul(40500)), float(0), float(27000), piksel).mul(rytm(o.s, 4500, 0.72, piksel)).toVar();
      nocT.assign(max(nocT, N3('tor').mul(cewka).mul(wyrz).mul(smoothstep(700, 4000, piksel).mul(1.6).add(1)).mul(luna.mul(0.6).add(pokrycie(d, float(-330), float(330), piksel).mul(1.3)))));
      barwa.assign(mix(barwa, P3('stal'), pob.mul(wyrz).mul(0.85)));
    });
    barwa.assign(mix(barwa, P3('kurz').mul(0.55).add(barwa.mul(0.62)), clamp(kurz.sub(ruda.mul(0.8)), 0, 1).mul(0.5).mul(odw(pobocze))));
    barwa.assign(mix(barwa, P3('tor').mul(1.5), clamp(ruda.mul(smoothstep(900, 4000, piksel).mul(0.6).add(1)), 0, 0.95).mul(odw(pobocze))));
    barwa.assign(mix(barwa, P3('pobocze'), pobocze.sub(jezdnia).max(0).mul(0.85))); barwa.assign(mix(barwa, P3('halda'), wal.mul(0.4)));
    // Jezdnia ma pasy ruchu: ubity, ciemny grunt i dwie jaśniejsze koleiny.
    barwa.assign(mix(barwa, P3('tor').mul(ziarno.mul(0.18).add(1)), jezdnia.mul(0.93))); barwa.assign(mix(barwa, P3('stal'), rura.mul(0.9)));
    splaszcz(zmieniony.mul(0.85)); cien.mulAssign(odw(zmieniony.mul(0.85))); g.addAssign(gT); noc.addAssign(nocT);

    // ── Kopalnie, huty, farmy ──
    const szum = vec3(duze.w, male.x, male.y).toVar(), maluj = (k, ile) => barwa.assign(mix(barwa, k, clamp(ile, 0, 1))), wyrownaj = (o, nowe, ile) => { const w = clamp(ile, 0, 1).toVar(); g.assign(mix(g, o.naGrunt(nowe), w)); duzy.mulAssign(odw(w)); };
    G.obiekty(m, o => {
      const kier = o.obroc(naSloncu.kier).toVar(), tg = naSloncu.tg.div(1.27).toVar();
      If(o.rodzaj.lessThan(1.5), () => {
        const wielka = step(0.5, o.rodzaj), Q = F.odkrywka(o, piksel, szum, kier, tg);
        barwa.mulAssign(odw(Q.aureola.mul(0.5)));
        maluj(mix(P3('halda'), P3('haldaJasna'), Q.pietro.mul(0.6).add(szum.y.mul(0.3))).mul(szum.z.mul(0.12).add(0.97)), Q.zwal.mul(0.85));
        maluj(P3('kurz'), Q.obwod.mul(0.7));
        const wnetrze = mix(P3('polka'), P3('dno'), smoothstep(0.1, 0.85, Q.x)).toVar(); wnetrze.assign(mix(wnetrze, P3('sciana').mul(0.8), Q.sciana.mul(0.75))); wnetrze.assign(mix(wnetrze, P3('haldaJasna'), Q.zjazd.mul(0.75)));
        // Dno: ubite place i ciemne kałuże żużlu, żeby nie było równą plamą.
        If(Q.dno.greaterThan(0.01), () => { const W = F.fronty(o.lok, o.r.mul(0.3), floor(o.losA.mul(997)), piksel), ile = Q.dno.mul(mix(0.55, 1, wielka)).toVar(); wnetrze.mulAssign(W.pasy.mul(0.2).add(W.za.mul(0.12)).mul(ile).add(1)); wnetrze.assign(mix(wnetrze, P3('sciana').mul(0.55), W.czolo.mul(ile))); wnetrze.assign(mix(wnetrze, P3('kurz').mul(0.7), W.droga.mul(ile).mul(0.6))); });
        wnetrze.mulAssign(szum.y.mul(0.3).add(szum.z.mul(0.25)).mul(Q.dno.mul(0.8).add(0.2)).add(1)); maluj(wnetrze, Q.maska.mul(0.97));
        wyrownaj(o, Q.g, max(Q.maska, Q.zwal.mul(0.8))); cien.assign(mix(cien.mul(odw(Q.zwal)), Q.cien, Q.maska));
        // Zakład przy krawędzi: hale i plac po stronie zjazdu.
        const kz = o.losB.mul(6.283).add(3.6).toVar(), zc = vec2(T.cos(kz), sin(kz)).toVar(), v = o.lok.sub(zc.mul(o.r).mul(1.34)).toVar(), z = vec2(dot(v, zc), dot(v, vec2(zc.y.negate(), zc.x))).toVar(), pz = min(o.r.mul(0.11).add(700), 3600).toVar();
        const plac = pokrycie(z.x, pz.negate(), pz, piksel).mul(pokrycie(z.y, pz.mul(-1.7), pz.mul(1.7), piksel)).toVar(), H = F.hale(z, 1500, 760, float(9), 0.7, piksel), hw = wchodzi(900, piksel).toVar();
        maluj(P3('plac'), plac.mul(0.85)); maluj(mix(P3('halaCiemna'), P3('hala'), step(0.42, H.los.z)), plac.mul(mix(0.35, H.dach, hw)));
        const lawki = Q.sciana.mul(Q.maska).toVar(), lamp = F.lampy(o.lok, 1100, 150, float(21), 0.75, piksel).toVar();
        noc.addAssign(N3('sod').mul(lawki.mul(lamp).mul(1.9).add(Q.zjazd.mul(0.55)).add(Q.obwod.mul(lamp).mul(1.8)).add(pokrycie(abs(Q.u.sub(1)).mul(o.r), float(-1), max(o.r.mul(0.05), 700), piksel).mul(0.07)).mul(odw(wielka.mul(0.25)))));
        noc.addAssign(N3('biel').mul(plac.mul(F.lampy(z, 620, 130, float(23), 0.8, piksel).mul(1.6).add(0.1)))); noc.addAssign(N3('huta').mul(plac.mul(H.dach).mul(step(0.86, H.los.y)).mul(0.9)));
      }).ElseIf(o.rodzaj.lessThan(RODZAJ.pole + 0.5), () => {
        const Q = F.zagony(o, piksel, szum);
        maluj(mix(P3('sciana').mul(1.25), P3('halda'), smoothstep(-0.9, 0.7, Q.zwaly)).mul(szum.y.mul(0.14).add(1)), Q.maska.mul(0.9)); maluj(P3('dno').mul(szum.z.mul(0.2).add(1)), Q.row.mul(0.95)); maluj(P3('plac'), Q.droga.mul(0.8));
        wyrownaj(o, Q.g, max(Q.maska, Q.row)); const doSciany = Q.front.add(1900).sub(Q.x).toVar(); cien.assign(max(cien, Q.row.mul(smoothstep(0, 60, kier.x.mul(330).sub(doSciany.mul(tg))))));
        noc.addAssign(N3('sod').mul(Q.row.mul(F.lampy(o.lok, 1250, 170, float(27), 0.8, piksel).mul(2.2).add(0.16)).add(Q.maska.mul(F.lampy(o.lok, 5200, 150, float(29), 0.3, piksel, 0.02)))).add(N3('biel').mul(Q.droga.mul(rytm(Q.x, 1400, 0.14, piksel)).mul(0.9))));
      }).ElseIf(o.rodzaj.lessThan(RODZAJ.lod + 0.5), () => {
        const u = o.u.div(szum.x.mul(0.4).add(szum.y.mul(0.12)).add(1)).toVar(), w = clamp(odw(u).mul(o.r).div(piksel).add(0.5), 0, 1).toVar(), ciecia = rytm(o.lok.y.add(szum.x.mul(700)), 900, 0.3, piksel).mul(step(o.lok.x.div(o.r), o.losA.sub(0.35))).toVar();
        maluj(mix(P3('lodBrudny'), P3('lod'), smoothstep(-0.2, 0.2, szum.x.add(szum.y.mul(0.5)))).mul(odw(ciecia.mul(0.5))), w.mul(0.85)); polysk.assign(max(polysk, w.mul(0.4)));
        noc.addAssign(N3('zimna').mul(w.mul(F.lampy(o.lok, 1300, 150, float(33), 0.35, piksel).mul(1.6).add(0.06))));
      }).ElseIf(o.rodzaj.lessThan(RODZAJ.huta + 0.5), () => {
        // Huta: prostokątne kwartały wzdłuż magistrali (oś obiektu to kierunek dojazdu, `daneMerkurego.js`). Zakład rozrasta się wzdłuż drogi, a jego brzeg idzie działkami.
        const Q = F.kwartaly(o.lok, 13500, 9200, floor(o.losA.mul(977))), sr = Q.srodek.div(o.r).toVar(), us = length(vec2(sr.x.mul(0.8), sr.y.mul(1.25))).toVar(), wD = wchodzi(6500, piksel).toVar();
        const jest = step(us.add(Q.los.y.sub(0.5).mul(0.34)), 0.88).toVar(), uO = length(vec2(o.lok.x.mul(0.8), o.lok.y.mul(1.25))).div(o.r).toVar(), zarys = mix(odw(smoothstep(0.62, 1.05, uO.add(szum.x.mul(0.2)))), jest, wD).toVar();
        const aleja = pokrycie(Q.glowna, float(-1), float(330), piksel).toVar(), ulica = max(aleja, pokrycie(Q.brzeg, float(-1), float(130), piksel)).toVar(), dz = zarys.mul(odw(ulica)).toVar(), rodz = Q.los.z;
        const wielkie = step(rodz, 0.44).toVar(), warsztaty = step(0.44, rodz).mul(step(rodz, 0.66)).toVar(), zbiorniki = step(0.66, rodz).mul(step(rodz, 0.8)).toVar(), sklad = step(0.8, rodz).toVar();
        // Hale stoją równo z brzegiem działki: podział działki na całkowitą liczbę naw.
        const naw = floor(Q.pol.y.div(700)).max(1).toVar(), H1 = F.hale(Q.lok.add(Q.pol), Q.pol.x.mul(2).div(floor(Q.pol.x.div(1900)).max(1)), Q.pol.y.mul(2).div(naw), Q.id.x.mul(3).add(Q.id.y.mul(17)).add(40), 0.9, piksel), H2 = F.hale(Q.lok.add(Q.pol), 1500, 820, Q.id.x.mul(5).add(Q.id.y.mul(11)).add(60), 0.82, piksel);
        const zq = Q.lok.div(1250).toVar(), zf = zq.sub(floor(zq)).sub(0.5).mul(1250).toVar(), zb = clamp(float(430).sub(length(zf)).div(piksel).add(0.5), 0, 1).toVar(), w1 = wchodzi(1700, piksel).toVar();
        const dach = mix(float(0.42), H1.dach.mul(wielkie).add(H2.dach.mul(warsztaty)).add(zb.mul(zbiorniki)), w1).toVar(), losD = mix(float(0.5), H1.los.z.mul(wielkie).add(H2.los.z.mul(odw(wielkie))), w1).toVar();
        maluj(P3('plac').mul(szum.z.mul(0.14).add(0.95)).mul(Q.los.w.mul(0.24).add(0.86)), dz.mul(0.92)); maluj(P3('ulica'), zarys.mul(ulica).mul(0.85));
        // Skład rudy i wyrobów: równoległe pryzmy, każda innego odcienia.
        const pr = Q.lok.y.div(620).toVar(), lp = D.losowe(vec3(floor(pr), Q.id.x, Q.id.y)).toVar(); maluj(mix(mix(P3('dno'), P3('zuzelRdza'), step(0.6, lp.x)), P3('halda'), step(0.8, lp.x)), dz.mul(sklad).mul(mix(0.45, pokrycie(pr.sub(floor(pr)).sub(0.5).mul(620), float(-190), float(190), piksel), wchodzi(620, piksel))).mul(0.85));
        // Dachy: naprzemienne połacie, co któraś hala ciemna. Cień pada od Słońca na plac.
        const doCienia = kier.mul(clamp(float(110).div(max(tg, 0.08)), 0, 900)).toVar(), cienH = F.hale(Q.lok.add(Q.pol).add(doCienia), Q.pol.x.mul(2).div(floor(Q.pol.x.div(1900)).max(1)), Q.pol.y.mul(2).div(naw), Q.id.x.mul(3).add(Q.id.y.mul(17)).add(40), 0.9, piksel).dach.mul(wielkie).add(F.hale(Q.lok.add(Q.pol).add(doCienia.mul(0.6)), 1500, 820, Q.id.x.mul(5).add(Q.id.y.mul(11)).add(60), 0.82, piksel).dach.mul(warsztaty)).toVar();
        const wzorDachu = rytm(H1.y, 240, 0.5, piksel).sub(0.5).mul(wielkie).mul(0.35).toVar(); maluj(mix(P3('halaCiemna'), P3('hala'), smoothstep(0.35, 0.45, losD)).mul(wzorDachu.add(0.95)), dz.mul(dach).mul(0.96));
        splaszcz(zarys.mul(0.85)); cien.assign(max(cien.mul(odw(zarys)), dz.mul(cienH).mul(odw(dach)).mul(w1).mul(0.85))); polysk.assign(max(polysk.mul(odw(zarys)), dz.mul(dach).mul(0.22)));
        // Noc: huta to główne światło planety. Aleje i place w sodzie, piece w rdzeniu żarzą się przez dachy, brzeg gaśnie.
        const rdzen = exp(uO.mul(uO).mul(-2.6)).toVar(), piec = H1.dach.mul(wielkie).mul(step(0.5, H1.los.w.add(rdzen.mul(0.4)))).mul(w1).add(odw(w1).mul(0.2)).toVar(), place = dz.mul(odw(dach)).toVar();
        noc.mulAssign(odw(zarys.mul(0.6)));
        noc.addAssign(N3('sod').mul(zarys.mul(aleja).mul(F.lampy(o.lok, 800, 150, float(35), 0.95, piksel).mul(1.8).add(0.75)).add(zarys.mul(ulica).mul(0.35)).add(place.mul(F.lampy(Q.lok, 620, 130, float(37), 0.75, piksel).mul(1.9).add(0.26)))).mul(rdzen.mul(1.1).add(0.55)));
        noc.addAssign(N3('huta').mul(dz.mul(piec).mul(rdzen.mul(1.9).add(0.4)))); noc.addAssign(N3('biel').mul(dz.mul(dach).mul(step(0.74, losD)).mul(0.7).mul(rdzen.add(0.35))));
        // Z daleka z huty zostaje kilka pikseli: jasny środek i żarzące się obrzeże, a nie równa plama.
        noc.addAssign(mix(N3('sod'), N3('biel'), rdzen.mul(rdzen).mul(0.7)).mul(rdzen.mul(rdzen).mul(smoothstep(260, 3000, piksel)).mul(zarys).mul(0.35)));
      }).ElseIf(o.rodzaj.lessThan(RODZAJ.zuzel + 0.5), () => {
        // Zwał żużlu: jęzor pełznący od huty (+x), z nakładających się wylewów o zatokowych czołach. Świeże czoło żarzy się w nocy.
        const p = vec2(o.lok.x.div(o.losA.mul(0.5).add(1.35)), o.lok.y).div(o.r).toVar(), kat = T.atan(p.y, p.x).toVar(), u = length(p).div(sin(kat.mul(4).add(o.losA.mul(9))).mul(0.12).add(sin(kat.mul(7).add(o.losB.mul(9))).mul(0.08)).add(szum.x.mul(0.35)).add(szum.y.mul(0.16)).add(szum.z.mul(0.06)).add(0.95).max(0.3)).toVar();
        const w = clamp(odw(u).mul(o.r).div(max(piksel, 60)).add(0.5), 0, 1).toVar(), st = u.mul(4.2).add(szum.x.mul(1.1)).toVar(), nr = floor(st).toVar(), f = st.sub(nr).toVar(), l = D.losowe(vec3(nr, floor(o.losA.mul(997)), 41)).toVar();
        maluj(mix(P3('zuzel'), P3('zuzelRdza'), l.x.mul(0.75)).mul(l.y.mul(0.5).add(0.8)).mul(szum.z.mul(0.3).add(1)), w.mul(0.95));
        const czolo = pokrycie(f, float(0.82), float(1), piksel.mul(4.2).div(o.r).min(1)).mul(step(u, 0.98)).toVar(), naZ = p.div(max(length(p), 0.01)).toVar();
        wyrownaj(o, naZ.mul(-0.4).mul(czolo.add(odw(smoothstep(0, 0.05, abs(u.sub(0.97)))).mul(0.8))), w.mul(0.8)); polysk.assign(max(polysk.mul(odw(w)), w.mul(0.1)));
        const zar = smoothstep(0.1, 0.75, naZ.x).mul(smoothstep(0.55, 1, u)).mul(w).mul(smoothstep(-0.05, 0.25, szum.y.add(szum.z.mul(0.7)).add(czolo.mul(0.3)))).toVar(); noc.addAssign(N3('zar').mul(zar.mul(1.1)));
      }).ElseIf(o.rodzaj.lessThan(RODZAJ.farma + 0.5), () => {
        // Farma słoneczna: bloki paneli z drogami serwisowymi, obrys wyszczerbiony, na zboczach bloków brak.
        const pol = o.dane.xy.mul(0.5).toVar(), bk = vec2(2700, 1350), q = o.lok.div(bk).toVar(), c = floor(q).toVar(), l = D.losowe(vec3(c.x, c.y, floor(o.losA.mul(997)))).toVar(), sr = c.add(0.5).mul(bk).div(pol).toVar(), e = sr.mul(sr).mul(sr).mul(sr).toVar();
        const jest = step(e.x.add(e.y).add(l.x.mul(0.55)), 1).mul(step(0.1, l.y)).toVar(), f = q.sub(c).sub(0.5).mul(bk).toVar(), w = pokrycie(f.x, float(-1240), float(1240), piksel).mul(pokrycie(f.y, float(-585), float(585), piksel)).mul(jest).mul(odw(smoothstep(0.05, 0.1, K.stok.x))).toVar();
        const rzedy = rytm(f.y, 146, 0.72, piksel).toVar(); maluj(mix(P3('rama'), P3('panel'), rzedy).mul(l.z.mul(0.3).add(0.85)), w.mul(0.95)); splaszcz(w.mul(0.8)); polysk.assign(max(polysk, w.mul(rzedy).mul(0.8)));
        noc.addAssign(N3('zar').mul(pokrycie(abs(f.x).sub(1240), float(-130), float(130), piksel).mul(pokrycie(abs(f.y).sub(585), float(-130), float(130), piksel)).mul(jest).mul(0.9)));
      }).Else(() => {
        // Kotwica wyciągu orbitalnego: płyta, pierścień z 24 podpór i sześć prostych dróg.
        const d = length(o.lok).toVar(), kat = T.atan(o.lok.y, o.lok.x).div(6.2832).add(0.5).toVar(), sz = abs(fract(kat.mul(6)).sub(0.5)).mul(6.2832 / 6).mul(d).toVar(), droga = pokrycie(sz, float(-700), float(700), piksel).mul(pokrycie(d, float(12000), float(57000), piksel)).toVar();
        const plyta = pokrycie(d, float(-1), float(10500), piksel).toVar(), pier = pokrycie(abs(d.sub(22000)), float(-1), float(1300), piksel).toVar(), podp = pokrycie(abs(fract(kat.mul(24)).sub(0.5)).mul(6.2832 / 24).mul(d), float(-900), float(900), piksel).mul(pokrycie(abs(d.sub(22000)), float(-1), float(2600), piksel)).toVar(), kregi = rytm(d, 2600, 0.16, piksel);
        maluj(P3('tor'), droga.mul(0.85)); maluj(P3('stal'), max(pier, podp).mul(0.95)); maluj(mix(P3('hala'), P3('halaCiemna'), kregi), plyta.mul(0.96)); maluj(P3('dno'), pokrycie(d, float(-1), float(1900), piksel)); splaszcz(max(max(plyta, pier), droga).mul(0.9));
        noc.addAssign(N3('biel').mul(plyta.mul(kregi).mul(1.3).add(pokrycie(d, float(-1), float(2400), piksel).mul(1.2)).add(plyta.mul(0.1)))); noc.addAssign(N3('zimna').mul(podp.mul(0.9).add(droga.mul(rytm(d, 1500, 0.14, piksel)).mul(0.8))));
      });
    });
    return { m, barwa: max(barwa, 0.002), cien: clamp(max(cien, B.wNocy(K.S)), 0, 1), woda: clamp(polysk, 0, 1), nachylenie: B.naSwiatlo(duzy, g, piksel), h, piksel, swiatla: noc };
  }

  /** Światła nocy w jednostkach dawnej mapy nocy. Punkt światła widać i wtedy, gdy jest dużo mniejszy od piksela, więc z daleka świeci mocniej, niż wynika ze średniej. */
  const noc = w => w.swiatla.mul(smoothstep(700, 7000, w.piksel).mul(1.3).add(1));
  return { grunt, noc, teren: t, ksztalt: B };
}
