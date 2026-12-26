// Luna bez map: morza, wyżyny, promienie i bazy Terra Novy z reguł. Brzegi mórz wyznacza pomiar (poziom zalania lawą, `scripts/planety/morza-lawy.py`), a bazy
// i drogi idą z tabeli położeń. Ten sam wzór od małej tarczy po grunt pod okrętem.
import { teren } from '../planetaReguly/teren.js';
import { bezPowietrza } from '../planetaReguly/bezPowietrza.js';
import { siec } from '../planetaReguly/siecObiektow.js';
import { budowle } from './budowle.js';
import { RODZAJ } from './daneLuny.js';
import { kolor } from './regulyMerkurego.js';

const wLiniowe = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, kolor(v)]));
const PAL = wLiniowe({
  wyzynaCiemna: '#7d7973', wyzyna: '#999690', wyzynaJasna: '#b5b2ac', morzeCiemne: '#373838', morze: '#4d4c49', morzeCieple: '#625c54', morzeJasne: '#797670', promien: '#dcddd8',
  plac: '#8f8b85', plyta: '#bdb9b1', metal: '#a9acb0', dok: '#2f3032', sciana: '#6b6a68', kadlub: '#9a9da2', kadlubJasny: '#c6c8ca', suwnica: '#d0b062', hala: '#b9b9b6', halaCiemna: '#6d6e70', bunkier: '#4a4946', wal: '#a19c93', droga: '#57544f'
});
const NOC = wLiniowe({ biel: '#fff4e2', cieplo: '#ffd9a0', niebo: '#a9d2ff', czerwien: '#ff3b26', spaw: '#cfe6ff' });

export function regulyLuny(T, D) {
  const { If, abs, clamp, cos, dot, exp, float, floor, fract, length, max, min, mix, sin, smoothstep, step, vec2, vec3, vec4 } = T;
  const t = teren(T, D), B = bezPowietrza(T, D, t), G = siec(T, D, t), F = budowle(T, D, t, G), { wchodzi } = t, { pokrycie, rytm } = G, P3 = k => vec3(...PAL[k]), N3 = k => vec3(...NOC[k]), odw = x => x.oneMinus();

  function grunt(dir, piksel) {
    const m = t.miejsce(dir), K = B.ksztalt(m, piksel), { g, duzy, h } = K, splaszcz = ile => { const zostaje = odw(ile).toVar(); g.mulAssign(zostaje); duzy.mulAssign(zostaje); }, pom = vec2(K.pom.y, K.pom.z).toVar(), stokPomiaru = length(pom).toVar(), cechy = D.cechy(m.uv).toVar();
    const duze = vec4(0).toVar(), male = vec4(0).toVar(), Pw = vec3(m.P).toVar();
    t.seria([[380000, 0, 22000], [120000, 1, 8000], [37000, 2, 2600], [12000, 3, 800]], (l, i, dalej, _, nr) => { const n = t.szum(Pw, l, i); Pw.addAssign(n.xyz.mul(float(l).mul(dalej))); duze.addAssign(t.naPozycji(nr).mul(n.w).mul(wchodzi(float(l), piksel))); });
    t.seria([[4000, 4, 0], [1400, 5, 0], [480, 6, 0]], (l, i, _, __, nr) => { const w = wchodzi(float(l), piksel).toVar(); If(w.greaterThan(0.01), () => { male.addAssign(t.naPozycji(nr).mul(t.szum(m.P, l, i).w.mul(w))); }); });
    const kepy = vec3(duze.z, duze.w, male.x).toVar(), rwany = duze.z.mul(0.55).add(duze.w.mul(0.45)).add(male.x.mul(0.35)).add(male.y.mul(0.25)).toVar(), ziarno = male.x.mul(0.4).add(male.y.mul(0.45)).add(male.z.mul(0.4)).toVar();

    // ── Wyżyny i morza ──
    const kraina = D.krainy(vec2(fract(m.uv.x.add(duze.x.mul(0.01)).add(duze.y.mul(0.007))), clamp(m.uv.y.add(duze.y.mul(0.014)).sub(duze.z.mul(0.006)), 0, 1))).toVar(), ton = kraina.x.mul(2).sub(1).toVar(), cieplo = kraina.y;
    const sigma = cechy.z.mul(255 / 8).toVar(); sigma.mulAssign(sigma);
    // Brzeg morza jest ostry tylko miejscami. Na długich odcinkach zawiewa go jasny pył wyżyn: `zawiane` 0…1 zmienia się co kilkadziesiąt kilometrów.
    const zawiane = smoothstep(-0.16, 0.2, duze.y.mul(0.55).sub(duze.z.mul(0.75)).add(duze.w.mul(0.25))).toVar();
    const Z = B.lawa(cechy, h, sigma, duze.z.mul(90).add(duze.w.mul(60)).add(male.x.mul(26)).add(male.y.mul(12)), duze.y.mul(0.4).add(duze.z.mul(0.55)).add(duze.w.mul(0.34)).add(male.x.mul(0.16)).add(male.y.mul(0.08)), stokPomiaru, piksel, zawiane), morze = Z.lawa, garb = B.garby(m, K.pom.x, sigma);
    // Bliskość lądu: średnia wysokość okolicy 25 i 60 km nad poziomem lawy. Na otwartym morzu zero, przy brzegu rośnie.
    const okolica = l => D.poziom(m.uv, l).add(t.BIAS).sub(cechy.x), blisko = smoothstep(-220, 420, okolica(4.2).mul(0.6).add(okolica(5.4).mul(0.4)).add(rwany.mul(160))).mul(Z.strefa).toVar();
    const jasno = float(0.31).add(ton.mul(0.48)).add(duze.x.mul(0.26)).add(duze.y.mul(0.3)).add(duze.z.mul(0.18)).add(duze.w.mul(0.08)).add(garb.x.mul(0.11)).add(garb.y.mul(0.05)).add(smoothstep(0.06, 0.4, stokPomiaru).mul(0.24)).add(B.osypiska(m, pom, piksel, kepy).mul(0.16)).toVar();
    const barwa = mix(mix(P3('wyzynaCiemna'), P3('wyzyna'), smoothstep(-0.1, 0.5, jasno)), P3('wyzynaJasna'), smoothstep(0.45, 1.1, jasno)).toVar();
    const mlode = B.promienie(m, piksel, kepy);
    // Wyżyny przy morzach są zapylone bazaltem: ciemnieją ku nim łagodnie i płatami, więc granica nie wygląda jak wycięta.
    barwa.assign(mix(barwa, P3('wyzynaCiemna').mul(0.9), smoothstep(0.02, 0.42, cechy.y).mul(smoothstep(-0.45, 0.4, rwany.add(duze.y.mul(0.6)))).mul(0.62)));
    barwa.assign(mix(barwa, P3('morzeJasne'), smoothstep(0.1, 0.8, ton.negate().add(rwany.mul(0.3))).mul(0.55)));
    // Wylewy: pokrywy lawy o różnym odcieniu. Czoło jednej bywa ostre, a drugiej rozmyte pyłem. Tytanowe są ciemne i chłodne, starsze jaśniejsze i ciepłe.
    const granica = (n, prog) => { const pol = mix(0.012, 0.2, smoothstep(-0.12, 0.22, duze.w.mul(0.6).add(duze.x.mul(0.8)).sub(duze.y.mul(0.3)))); return smoothstep(pol.negate(), pol, n.sub(prog)); };
    const wylew = granica(duze.y.mul(0.8).add(duze.z.mul(0.5)).add(duze.w.mul(0.28)).add(male.x.mul(0.1)), 0.04).toVar(), wylew2 = granica(duze.x.mul(0.8).sub(duze.y.mul(0.4)).add(duze.z.mul(0.45)).add(duze.w.mul(0.2)), 0.08).toVar(), wylew3 = granica(duze.z.mul(0.9).add(duze.w.mul(0.45)).sub(duze.y.mul(0.35)).add(male.x.mul(0.12)), 0.16).toVar();
    // Smugi pyłu z odległych uderzeń: szerokie, prawie proste jaśniejsze pasma, których na morzach jest pełno.
    const smuga = t.szum(m.P.mul(vec3(1, 0.32, 0.55)), 61000, 3).w.mul(0.6).add(t.szum(m.P.mul(vec3(0.4, 1, 0.7)), 27000, 5).w.mul(0.45)).toVar();
    // Dołki przy brzegu wypełniła najmłodsza, najciemniejsza lawa.
    const dolek = blisko.mul(odw(blisko)).mul(4).mul(smoothstep(-0.02, 0.24, duze.z.mul(0.6).sub(duze.y.mul(0.35)).sub(garb.y.mul(0.16)).add(duze.w.mul(0.3)))).mul(odw(zawiane.mul(0.7))).toVar();
    const jm = float(0.42).add(ton.mul(0.46)).add(wylew.sub(0.5).mul(0.13)).sub(wylew2.mul(0.13)).add(wylew3.mul(0.08)).add(duze.y.mul(0.16)).add(rwany.mul(0.07)).add(smuga.mul(0.26)).add(garb.x.mul(0.05)).sub(dolek.mul(0.32)).toVar();
    const lawa = mix(P3('morzeCiemne'), mix(P3('morze'), P3('morzeJasne'), smoothstep(0.42, 1, jm)), smoothstep(-0.02, 0.48, jm)).toVar();
    lawa.assign(mix(lawa, P3('morzeCieple'), clamp(cieplo.mul(0.75).add(wylew.mul(0.14)), 0, 0.8).mul(smoothstep(0, 0.4, jm))));
    // Jasny pył wyżyn naniesiony na brzeg, płatami i smugami.
    const nawiane = blisko.mul(smoothstep(-0.3, 0.4, rwany.mul(0.7).add(smuga.mul(0.6)).add(zawiane.mul(0.5)).sub(0.12))).toVar(); lawa.assign(mix(lawa, P3('wyzynaCiemna'), nawiane.mul(0.62)));
    // Brzeg jest ostry tylko u stóp gór. Wał krateru na morzu i niski grzbiet są wymieszane z bazaltem: jaśnieją z wysokością, bez obwódki.
    const gorzysto = smoothstep(70, 190, sigma).toVar(), nadMorze = max(smoothstep(-60, 900, Z.nad.add(rwany.mul(300))), odw(morze).mul(gorzysto).mul(mix(0.5, 0.2, zawiane))).toVar();
    // Głębokie misy na morzach są młodsze od lawy: ich dna nie są czarne.
    barwa.assign(mix(barwa, mix(mix(lawa, P3('morzeJasne'), smoothstep(420, 1300, Z.nad.negate()).mul(0.8)), barwa, nadMorze.mul(0.95).add(0.02)), Z.strefa.mul(odw(mlode.pokrywa))));
    barwa.mulAssign(ziarno.mul(0.16).add(1)); barwa.mulAssign(K.swiezy.mul(0.6).add(smoothstep(0.34, 0.8, length(duzy.add(g))).mul(0.25)).add(1));
    const plamki = B.rozbryzgi(m, 88000, 2, 0.4, 5, piksel, kepy).add(B.rozbryzgi(m, 43000, 4, 0.55, 7, piksel, kepy)).add(B.rozbryzgi(m, 21000, 5, 0.12, 11, piksel, kepy).mul(0.7)).toVar();
    barwa.mulAssign(odw(mlode.topi.mul(0.25)));
    barwa.assign(mix(barwa, P3('promien').mul(ziarno.mul(0.12).add(0.94)), clamp(mlode.jasno.mul(0.8).add(odw(mlode.jasno).mul(plamki).mul(0.7)), 0, 0.9).mul(morze.mul(-0.2).add(1))));

    // ── Drogi i bazy ──
    const noc = vec3(0).toVar(), polysk = float(0).toVar(), cien = float(K.cien).toVar(), jezdnia = float(0).toVar(), wal = float(0).toVar(), kurz = float(0).toVar(), nocT = vec3(0).toVar();
    G.trasy(m, o => {
      const d = abs(o.d).toVar(), pol = o.klasa.mul(230).add(90).toVar(), l = D.losowe(vec3(floor(o.s.div(19000)), o.nr, 77)).toVar();
      jezdnia.assign(max(jezdnia, pokrycie(d, float(-1), pol, piksel).mul(o.naOsi))); wal.assign(max(wal, pokrycie(d, pol, pol.mul(1.3), piksel).mul(o.naOsi))); kurz.assign(max(kurz, exp(d.div(pol.mul(2.6)).negate())));
      const pkt = rytm(o.s, 2400, 0.075, piksel).mul(o.naOsi).mul(pokrycie(d, float(-1), pol.mul(1.3), piksel)).toVar(), luna = exp(d.div(pol.add(piksel.mul(0.45))).mul(d.div(pol.add(piksel.mul(0.45)))).negate()).mul(min(pol.div(piksel).mul(1.6), 1));
      nocT.assign(max(nocT, N3('biel').mul(pkt.mul(1.3).add(luna.mul(0.1))).mul(step(0.38, l.x))));
    });
    barwa.assign(mix(barwa, P3('droga'), kurz.mul(0.28))); barwa.assign(mix(barwa, P3('droga').mul(0.8), jezdnia.mul(0.85))); barwa.assign(mix(barwa, P3('wal'), wal.mul(0.5))); splaszcz(jezdnia.mul(0.6)); noc.addAssign(nocT);

    const szum = vec3(duze.w, male.x, male.y).toVar(), maluj = (k, ile) => barwa.assign(mix(barwa, k, clamp(ile, 0, 1))), S = K.S;
    /** Płyta lądowiska: krąg o promieniu `r` [m] z obwódką, znakiem i lampami. */
    const plyta = (p, r, los) => {
      const d = length(p).toVar(), w = clamp(float(r).sub(d).div(piksel).add(0.5), 0, 1).toVar(); maluj(P3('plyta').mul(los.mul(0.2).add(0.88)), w.mul(0.95)); maluj(P3('dok'), pokrycie(abs(d.sub(float(r).mul(0.72))), float(-1), float(r).mul(0.05), piksel).mul(0.7));
      maluj(P3('halaCiemna'), pokrycie(p.x, float(r).mul(-0.36), float(r).mul(0.36), piksel).mul(pokrycie(p.y, float(r).mul(-0.07), float(r).mul(0.07), piksel)).mul(0.8)); splaszcz(w.mul(0.9));
      const kat = T.atan(p.y, p.x).div(6.2832).add(0.5); return pokrycie(abs(d.sub(r)), float(-1), float(r).mul(0.09), piksel).mul(mix(0.3, rytm(kat.mul(24), 1, 0.3, float(0.05)), wchodzi(float(r).mul(0.5), piksel))).toVar();
    };
    G.obiekty(m, o => {
      const kier = o.obroc(S.kier).toVar(), tg = S.tg;
      If(o.rodzaj.lessThan(RODZAJ.depot + 0.5), () => {
        // Skład paliwa: zbiorniki w kwaterach oddzielonych wałami, każda kwatera z własnym kierunkiem.
        const Q = F.dzielnice(o.lok, 5200, floor(o.losA.mul(977))), jest = step(length(Q.srodek).div(o.r).add(Q.los.y.sub(0.5).mul(0.3)), 0.82).toVar(), w = mix(odw(smoothstep(0.7, 1.05, o.u)), jest, wchodzi(4500, piksel)).toVar(), wl = pokrycie(Q.brzeg, float(60), float(260), piksel).toVar();
        const bk = Q.los.z.mul(700).add(950).toVar(), q = Q.lok.div(bk).toVar(), c = floor(q).toVar(), f = q.sub(c).sub(0.5).mul(bk).toVar(), r = bk.mul(0.36).toVar(), dd = length(f).toVar(), widac = wchodzi(900, piksel).toVar(), zb = mix(float(0.36), clamp(r.sub(dd).div(piksel).add(0.5), 0, 1), widac).mul(step(300, Q.brzeg)).toVar();
        maluj(P3('plac'), w.mul(0.75)); maluj(P3('wal'), w.mul(wl).mul(0.7)); const cz = length(f.add(vec2(kier.x.mul(Q.cs).add(kier.y.mul(Q.sn)), kier.y.mul(Q.cs).sub(kier.x.mul(Q.sn))).mul(clamp(r.mul(0.7).div(max(tg, 0.1)), 0, 1600)))).toVar();
        cien.assign(max(cien, w.mul(widac).mul(clamp(r.sub(cz).div(piksel).add(0.5), 0, 1)).mul(odw(zb)).mul(0.8)));
        maluj(mix(P3('metal'), P3('kadlubJasny'), smoothstep(-0.5, 0.9, dot(f, vec2(kier.x, kier.y)).div(r))).mul(0.95), w.mul(zb).mul(0.95)); splaszcz(w.mul(0.8)); polysk.assign(max(polysk, w.mul(zb).mul(0.35)));
        noc.addAssign(N3('biel').mul(w.mul(F.lampy(Q.lok, 1500, 130, float(35), 0.6, piksel).mul(1.5).add(wl.mul(0.2)).add(0.03)))); noc.addAssign(N3('czerwien').mul(w.mul(zb).mul(step(0.93, D.losowe(vec3(c.x, c.y, Q.id.x)).x)).mul(0.7)));
      }).ElseIf(o.rodzaj.lessThan(RODZAJ.garnizon + 0.5), () => {
        // Garnizon: bunkry wkopane w grunt, każdy z wałem i cieniem, między nimi rowy łączące. Radary w białych kopułach.
        const Q = F.dzielnice(o.lok, 6400, floor(o.losA.mul(977))), jest = step(length(Q.srodek).div(o.r).add(Q.los.y.sub(0.5).mul(0.5)), 0.85).toVar(), a = Q.los.z.mul(1300).add(900).toVar(), b = Q.los.w.mul(500).add(520).toVar(), radar = step(0.72, Q.los.y).mul(jest).toVar(), bun = jest.mul(odw(radar)).toVar();
        const prost = (za) => pokrycie(Q.lok.x, a.add(za).negate(), a.add(za), piksel).mul(pokrycie(Q.lok.y, b.add(za).negate(), b.add(za), piksel)), w = prost(0).mul(bun).toVar(), wl = prost(420).mul(bun).sub(w).max(0).toVar(), d = length(Q.lok).toVar();
        maluj(P3('wal'), wl.mul(0.65)); maluj(P3('bunkier').mul(rytm(Q.lok.x, 640, 0.5, piksel).mul(0.35).add(0.85)), w.mul(0.95)); maluj(P3('droga'), pokrycie(min(abs(o.lok.x.sub(Q.srodek.x)), abs(o.lok.y.sub(Q.srodek.y))), float(-1), float(90), piksel).mul(step(o.u, 0.8)).mul(odw(w)).mul(0.5));
        maluj(P3('kadlubJasny'), clamp(float(620).sub(d).div(piksel).add(0.5), 0, 1).mul(radar)); maluj(P3('plac'), pokrycie(d, float(620), float(1000), piksel).mul(radar).mul(0.7)); splaszcz(max(w, wl).mul(0.6));
        noc.addAssign(N3('biel').mul(wl.mul(F.lampy(o.lok, 900, 120, float(41), 0.35, piksel)).mul(1.4))); noc.addAssign(N3('czerwien').mul(clamp(float(260).sub(d).div(piksel).add(0.5), 0, 1).mul(radar).mul(1.1)));
      }).ElseIf(o.rodzaj.lessThan(RODZAJ.ladowisko + 0.5), () => {
        // Pole lądowisk: płyty rozrzucone w nieregularnych odstępach, od każdej droga kołowania do magistrali pola.
        const Q = F.dzielnice(o.lok, 5600, floor(o.losA.mul(977))), jest = step(length(Q.srodek).div(o.r).add(Q.los.y.sub(0.5).mul(0.2)), 0.86).toVar(), r = Q.los.z.mul(700).add(950).toVar(), p = o.lok.sub(Q.srodek).toVar();
        const osia = pokrycie(o.lok.y, float(-230), float(230), piksel).mul(pokrycie(o.lok.x, o.r.mul(-0.9), o.r.mul(0.9), piksel)).toVar(), dojazd = pokrycie(p.x, float(-130), float(130), piksel).mul(step(0, p.y.mul(T.sign(Q.srodek.y)).negate())).mul(jest).toVar(); maluj(P3('plac'), max(osia, dojazd).mul(0.85));
        If(jest.greaterThan(0.5), () => { const obw = plyta(Q.lok, r, Q.los.w); noc.addAssign(mix(N3('biel'), N3('niebo'), step(0.6, Q.los.w)).mul(obw.mul(1.5).add(clamp(r.sub(length(p)).div(piksel).add(0.5), 0, 1).mul(0.05)))); });
        noc.addAssign(N3('biel').mul(osia.mul(rytm(o.lok.x, 700, 0.2, piksel)).mul(1.1)));
      }).ElseIf(o.rodzaj.lessThan(RODZAJ.stocznia + 0.5), () => {
        // Plac stoczni: ubity grunt z siecią dróg transportowych, na południu rząd hal montażowych i składów.
        const brzeg = odw(smoothstep(0.62, 0.95, length(vec2(o.lok.x, o.lok.y.mul(1.05))).div(o.r).add(szum.x.mul(0.18)).add(szum.y.mul(0.05)))).toVar(); maluj(P3('plac'), brzeg.mul(szum.y.mul(0.07).add(szum.z.mul(0.08)).add(0.45))); splaszcz(brzeg.mul(0.35));
        const drogi = max(rytm(o.lok.x.add(o.lok.y.mul(0.06)), 15500, 0.032, piksel), rytm(o.lok.y, 21000, 0.022, piksel)).mul(brzeg).toVar(); maluj(P3('droga'), drogi.mul(0.8));
        const v = o.lok.y.add(56000).toVar(), wPasie = pokrycie(v, float(-6500), float(6500), piksel).mul(pokrycie(o.lok.x, float(-44000), float(40000), piksel)).toVar(), H = F.hale(vec2(o.lok.x, v), 7200, 3900, float(9), 0.85, piksel), dach = mix(float(0.42), H.dach, wchodzi(3600, piksel)).mul(wPasie).toVar();
        maluj(P3('plac'), wPasie.mul(0.8)); maluj(mix(P3('halaCiemna'), P3('hala'), step(0.3, H.los.z)).mul(rytm(H.x, 520, 0.5, piksel).mul(0.16).add(0.92)), dach.mul(0.96)); const HC = F.hale(vec2(o.lok.x, v).add(kier.mul(clamp(float(160).div(max(tg, 0.1)), 0, 1300))), 7200, 3900, float(9), 0.85, piksel); cien.assign(max(cien, HC.dach.mul(wPasie).mul(odw(H.dach)).mul(wchodzi(3600, piksel)).mul(0.85)));
        noc.addAssign(N3('cieplo').mul(wPasie.mul(F.lampy(o.lok, 1300, 150, float(43), 0.7, piksel).mul(1.3).add(0.06)))); noc.addAssign(N3('biel').mul(drogi.mul(F.lampy(o.lok, 1100, 150, float(47), 0.8, piksel)).mul(1.5))); noc.addAssign(N3('biel').mul(brzeg.mul(F.lampy(o.lok, 6500, 170, float(49), 0.35, piksel, 0.01))));
      }).ElseIf(o.rodzaj.lessThan(RODZAJ.dok + 0.5), () => {
        // Suchy dok: niecka o pionowych ścianach z tarasem, na dnie kadłub w budowie, nad nim suwnice bramowe.
        const a = o.dane.x.mul(0.5).toVar(), b = o.dane.y.mul(0.5).toVar(), p = o.lok, prost = za => pokrycie(p.x, a.add(za).negate(), a.add(za), piksel).mul(pokrycie(p.y, b.add(za).negate(), b.add(za), piksel)).toVar(), koron = prost(900), nieck = prost(0), dno = prost(-420);
        maluj(P3('plyta'), koron.mul(0.92)); noc.mulAssign(odw(koron)); maluj(P3('sciana'), nieck.mul(0.95)); maluj(P3('dok').mul(rytm(p.x, 2100, 0.06, piksel).mul(1.4).add(1)), dno.mul(0.96)); splaszcz(koron.mul(0.95));
        // Cień ściany od strony Słońca, głębokość 700 m.
        const doX = a.sub(p.x.mul(T.sign(kier.x))).div(max(abs(kier.x), 0.05)), doY = b.sub(p.y.mul(T.sign(kier.y))).div(max(abs(kier.y), 0.05)), wCieniu = smoothstep(-90, 90, float(700).div(max(tg, 0.05)).sub(min(doX, doY))).toVar(); cien.assign(mix(cien, wCieniu, nieck));
        // Kadłub: zwężony dziób, rufa z blokami silników, segmenty poszycia, w połowie długości jeszcze odkryte wręgi.
        const dl = a.mul(o.dane.z).mul(0.94).toVar(), x = p.x.sub(a.sub(dl).mul(0.86).mul(o.dane.w)).mul(o.dane.w).div(max(dl, 1)).toVar(), dziob = smoothstep(0.25, 1, x).toVar(), sz = b.mul(0.62).mul(odw(dziob.mul(0.78))).mul(step(-0.72, x).mul(0.14).add(0.86)).toVar(), jest = step(0.05, o.dane.z).toVar();
        const kad = pokrycie(abs(p.y), float(-1), sz, piksel).mul(clamp(float(1).sub(abs(x)).mul(dl).div(piksel).add(0.5), 0, 1)).mul(jest).toVar(), nad = pokrycie(abs(p.y), float(-1), sz.mul(0.42), piksel).mul(step(-0.55, x)).mul(step(x, 0.35)).mul(jest).toVar(), wregi = smoothstep(0.02, 0.05, x.add(szum.z.mul(0.05))).mul(rytm(p.x, 900, 0.45, piksel)).mul(step(x, 0.62)).toVar();
        maluj(P3('kadlub').mul(rytm(p.x, 3300, 0.94, piksel).mul(0.3).add(0.72)), kad.mul(odw(wregi.mul(0.8))).mul(0.96)); maluj(P3('kadlubJasny'), nad.mul(odw(wregi.mul(0.7))).mul(0.9)); cien.assign(mix(cien, cien.mul(0.35), kad)); polysk.assign(max(polysk, kad.mul(0.2)));
        const sw = rytm(p.x.add(o.losA.mul(7000)), 11500, 0.055, piksel).mul(pokrycie(abs(p.y), float(-1), b.add(700), piksel)).mul(pokrycie(p.x, a.negate(), a, piksel)).toVar(); maluj(P3('suwnica'), sw.mul(0.9)); cien.assign(mix(cien, 0, sw.mul(0.8)));
        const obw = koron.sub(nieck).max(0).toVar(); noc.addAssign(N3('biel').mul(obw.mul(F.lampy(p, 1150, 150, float(51), 0.8, piksel).mul(1.9).add(0.1)).add(dno.mul(0.015)).add(sw.mul(0.32)).add(kad.mul(0.05)))); noc.addAssign(N3('spaw').mul(kad.mul(wregi).mul(F.lampy(p, 1900, 210, float(53), 0.28, piksel, 0.03)).mul(3)));
        noc.addAssign(N3('czerwien').mul(pokrycie(abs(p.x).sub(a.add(500)), float(-170), float(170), piksel).mul(pokrycie(abs(p.y).sub(b.add(500)), float(-170), float(170), piksel)).mul(1.4)));
      }).Else(() => {
        // Placówka: jedna płyta, kopuła radaru, kilka baraków i maszt z czerwonym światłem.
        const obw = plyta(o.lok, 800, o.losA), q = o.lok.sub(vec2(2300, 500)).toVar(), kop = clamp(float(430).sub(length(q)).div(piksel).add(0.5), 0, 1).toVar(), b = o.lok.sub(vec2(-300, -2100)).toVar(), pas = pokrycie(b.x, float(-1500), float(1500), piksel).mul(pokrycie(b.y, float(-420), float(420), piksel)).toVar(), H = F.hale(b, 750, 420, float(9), 0.8, piksel);
        maluj(P3('plac'), pas.mul(0.8)); maluj(P3('hala'), pas.mul(mix(0.4, H.dach, wchodzi(500, piksel)))); maluj(P3('kadlubJasny'), kop); maluj(P3('droga'), pokrycie(abs(o.lok.x.mul(0.21).sub(o.lok.y)), float(-1), float(70), piksel).mul(step(0, o.lok.x)).mul(step(o.lok.x, 2000)).mul(0.6));
        noc.addAssign(N3('biel').mul(obw.mul(1.1).add(pas.mul(F.lampy(b, 420, 90, float(57), 0.6, piksel))))); noc.addAssign(N3('czerwien').mul(clamp(float(190).sub(length(q)).div(piksel).add(0.5), 0, 1).mul(1.3)));
      });
    });
    return { m, barwa: max(barwa, 0.002), cien: clamp(max(cien, B.wNocy(K.S)), 0, 1), woda: clamp(polysk, 0, 1), nachylenie: B.naSwiatlo(duzy, g, piksel), h, piksel, swiatla: noc };
  }
  /** Światła nocy w jednostkach dawnej mapy nocy, z daleka mocniejsze, bo punkt światła widać i wtedy, gdy jest dużo mniejszy od piksela. */
  const noc = w => w.swiatla.mul(smoothstep(700, 7000, w.piksel).mul(3).add(1));
  return { grunt, noc, teren: t, ksztalt: B };
}
