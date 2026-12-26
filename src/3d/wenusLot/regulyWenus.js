// Wenus w prześwitach i pod chmurami. Ta sama barwa gruntu i te same światła w obu widokach.
// Rzeźba w świetle rozproszonym, bez cienia rzucanego. Światło nieba, atmosferę i żar szczelin dodaje suchyGruntTSL.
import { GRAN_FALDY } from '../../game/planeta21/lawa.js';
import { AMPLITUDY, kierunek, SKALE } from '../../game/planeta21/pole.js';
import { siec } from '../planetaReguly/siecObiektow.js';
import { teren } from '../planetaReguly/teren.js';
import { RODZAJ } from './daneWenus.js';

// Paleta zakładów z wenus.py, liniowe RGB. Powierzchnie od żużlu po jasne dachy i szkło.
const PAL = {
  dno: [0.068, 0.021, 0.005], polka: [0.195, 0.060, 0.014], odpady: [0.687, 0.418, 0.144],
  zuzel: [0.025, 0.010, 0.005], rdza: [0.076, 0.025, 0.009], tor: [0.048, 0.018, 0.006],
  dach: [0.871, 0.776, 0.578], ciemny: [0.352, 0.246, 0.138], plac: [0.552, 0.323, 0.127],
  miasto: [0.479, 0.371, 0.254], szklo: [0.888, 0.791, 0.604], wal: [0.761, 0.479, 0.188]
};
const NOC = {
  sod: [1, 0.451, 0.102], biel: [1, 0.880, 0.687], led: [0.738, 0.815, 1],
  huta: [1, 0.144, 0.023], zar: [1, 0.042, 0.005], tor: [0.521, 0.745, 1], alarm: [1, 0.080, 0.030]
};

export function regulyWenus(T, D) {
  const { If, abs, clamp, cos, dot, exp, float, floor, fract, length, max, mix, sin, smoothstep, sqrt, step, vec2, vec3, vec4 } = T;
  const t = teren(T, { ...D, losowe: p => D.kostka(p.mul(vec3(13, 19, 23))) });
  const G = siec(T, D, t), { rytm } = G, { prog, fale, lawa } = D.profil.regolit;
  const kolor = k => vec3(...PAL[k]), lampy = k => vec3(...NOC[k]);
  const gauss = x => exp(x.mul(x).mul(-0.5));
  const brzeg = (a, b, d) => smoothstep(a, b, d).oneMinus();
  // Największe fałdy pokrywają się z grzbietami fizyki. Drobne liczy sam teren w skali lotu.
  const faldy = lawa.faldy.slice(0, 3).map(([i, udzial]) => [SKALE[i], i, udzial, AMPLITUDY[i] * kierunek(i)]);

  function grunt(dir, piksel) {
    const m = t.miejsce(dir), pom = t.pomiar(m, piksel), h = pom.x, stoki = D.stoki(m.uv).toVar();
    const wyzyna = smoothstep(prog[0], prog[1], stoki.x).toVar(), nachylenie = pom.yz.mul(2.6).toVar();

    // Długie jęzory bazaltu przecinają równiny. Większe pola wyginają brzegi mniejszych w osiach kuli.
    const P = vec3(m.P).toVar(), szum = vec4(0).toVar();
    t.seria([[360000, 4, 0.065], [105000, 5, 0.08], [32500, 6, 0.055], [11500, 7, 0]], (l, i, skret, _, nr) => {
      const n = t.szum(P, l, i);
      P.addAssign(n.xyz.mul(l.mul(l).mul(skret)));
      szum.addAssign(t.naPozycji(nr).mul(n.w).mul(t.wchodzi(l, piksel)));
    });
    const ziarno = float(0).toVar(), granie = float(0).toVar();
    t.seria(faldy, (l, i, udzial, amp) => {
      const w = t.wchodzi(l, piksel).toVar();
      If(w.greaterThan(0.001), () => {
        const n = t.szum(m.P, l, i), f = wyzyna.mul(udzial).toVar();
        const zaokraglone = sqrt(n.w.mul(n.w).add(GRAN_FALDY * GRAN_FALDY)).toVar();
        const g = mix(float(1), n.w.mul(-2).div(zaokraglone), f).mul(amp).mul(w).mul(mix(float(fale.rownina), fale.wyzyna, wyzyna));
        nachylenie.addAssign(vec2(dot(n.xyz, m.E), dot(n.xyz, m.N)).mul(g));
        ziarno.addAssign(n.w.mul(w));
        granie.addAssign(brzeg(0.06, 0.18, zaokraglone).mul(f).mul(w));
      });
    });

    // Chropowate tessery i stoki wulkanów są jasne w radarze. Wysokość odniesienia Magellana leży 3000 m nad dnem.
    // Najwyższe szczyty jaśnieją od nalotu siarczków. Przy ziemi nakłada go jeszcze materiał skały.
    const wysokosc = h.sub(3000).toVar(), chropowata = smoothstep(0.004, 0.033, stoki.x.mul(0.7).add(stoki.y.mul(0.3))).toVar();
    const wylew = smoothstep(-0.10, 0.10, szum.x.add(szum.y.mul(0.62)).add(szum.z.mul(0.38)).add(szum.w.mul(0.16))).sub(0.5);
    const grzbiet = h.sub(D.poziom(m.uv, float(3)).add(t.BIAS)).div(900).clamp(-1, 1);
    const ton = szum.x.mul(0.11).add(szum.y.mul(0.17)).add(szum.z.mul(0.20)).add(szum.w.mul(0.19))
      .add(wylew.mul(0.07)).add(ziarno.mul(0.105)).add(granie.mul(0.055)).add(grzbiet.mul(0.09))
      .add(chropowata.mul(0.145)).add(smoothstep(650, 2650, wysokosc).mul(0.095)).toVar();
    const radar = ton.add(0.517).clamp(0.17, 0.975).toVar();
    const r2 = radar.mul(radar).toVar(), r3 = r2.mul(radar).toVar();
    const barwa = vec3(radar, r3.mul(0.76).add(0.018), r3.mul(radar).mul(0.094).add(0.008)).toVar();
    const nalot = smoothstep(3400, 6100, wysokosc.add(szum.y.mul(430)).add(ziarno.mul(340))).mul(0.54);
    barwa.assign(mix(barwa, vec3(0.93, 0.81, 0.52), nalot));

    const swiatla = vec3(0).toVar(), polysk = float(0).toVar();
    const maluj = (c, a) => barwa.assign(mix(barwa, c, a));
    const swiec = (k, moc) => swiatla.addAssign(lampy(k).mul(moc));
    // Klasy 0…3: drogi lokalne i magistrale. Jasny pył na poboczu, ciemny tor, łańcuchy lamp sodowych z przerwami.
    // Na połączeniu łuków bierzemy najsilniejszy wkład, żeby nie podwajać jasności na węzłach.
    const pyl = float(0).toVar(), tor = float(0).toVar(), nocTrasy = vec3(0).toVar();
    G.trasy(m, o => {
      const d = abs(o.d).toVar(), k = o.klasa;
      If(k.lessThan(3.5), () => {
        const sigma = k.mul(k.add(1)).mul(500).add(2000).toVar(), szer = max(sigma, piksel.mul(0.4)).toVar();
        const widac = sigma.div(szer).mul(brzeg(2.9, 3.9, d.div(sigma))).toVar();
        tor.assign(max(tor, gauss(d.div(szer)).mul(k.mul(0.10).add(0.5)).mul(widac)));
        pyl.assign(max(pyl, gauss(d.div(sigma.mul(2.8))).mul(k.mul(0.10).add(0.4)).mul(widac)));
        const okres = k.mul(-3500).add(18500).toVar(), glowna = step(2.5, k).toVar();
        const przerwy = sin(o.s.div(46000).add(o.nr)).mul(cos(o.s.div(130000).add(o.nr.mul(2)))).toVar();
        const pali = max(brzeg(8000, 26000, o.doWezla), smoothstep(k.mul(-0.09).sub(0.36), k.mul(-0.09).sub(0.22), przerwy));
        const rozmiar = max(glowna.mul(2500).add(3000), piksel.mul(0.45)).toVar();
        const punkt = gauss(fract(o.s.div(okres)).sub(0.5).mul(okres).div(rozmiar));
        const ciag = mix(punkt, glowna.mul(0.48).add(0.45), smoothstep(0.24, 0.8, piksel.div(okres)));
        const linia = gauss(d.div(rozmiar)).mul(ciag).mul(k.mul(0.17).add(0.3)).mul(pali).mul(widac).mul(o.naOsi);
        const wezel = gauss(o.doWezla.div(5400)).mul(gauss(d.div(5400))).mul(0.7);
        nocTrasy.assign(max(nocTrasy, mix(lampy('sod'), lampy('biel'), glowna.mul(0.25).add(0.08)).mul(linia).add(lampy('biel').mul(wezel))));
      }).Else(() => {
        // Dwie szyny, co dziewięć cewek trzy ciemne. Jasny koniec wyrzutni.
        const szer = max(piksel.mul(0.4), 1200).toVar();
        tor.assign(max(tor, gauss(d.sub(2500).div(szer)).mul(float(1020).div(szer)).mul(o.naOsi)));
        pyl.assign(max(pyl, gauss(d.div(9000)).mul(o.naOsi)));
        const cewki = rytm(o.s.add(10500), 63000, 2 / 3, piksel).mul(rytm(o.s, 7000, 0.76, piksel));
        const koniec = gauss(o.odcinek.sub(o.s).div(11000)).mul(gauss(d.div(11000)));
        const ciag = gauss(d.div(5500)).mul(cewki).mul(o.s.div(max(o.odcinek, 1)).mul(0.6).add(0.4)).mul(o.naOsi);
        nocTrasy.assign(max(nocTrasy, lampy('tor').mul(koniec.add(ciag))));
      });
    });
    barwa.mulAssign(vec3(0.18, 0.16, 0.12).mul(pyl).add(1));
    maluj(kolor('tor'), tor);
    swiatla.assign(nocTrasy);

    // Duże zakłady i obwody świateł. Poniżej skali pomiaru gruntu rozbijają się na pojedyncze piece i lampy w suchyGruntTSL.
    G.obiekty(m, o => {
      const { lok, u, r, rodzaj } = o, p = o.dane.x, d = length(lok).toVar();
      const los = kom => D.losowe(vec3(kom, floor(o.losA.mul(65535)))).toVar();
      const krzywizna = szum.z.mul(0.29).add(szum.w.mul(0.26)).add(ziarno.mul(0.12)).clamp(-0.23, 0.23).toVar();
      const elipsa = (ex, ey) => length(lok.div(vec2(ex, ey))).div(r).mul(krzywizna.add(1));
      If(rodzaj.lessThan(RODZAJ.amunicja + 0.5), () => {
        // Amunicja w bunkrach z kwadratowymi wałami i rzadkimi czerwonymi lampami.
        const q = lok.div(p).toVar(), a = los(floor(q)), od = abs(fract(q).sub(0.5)).toVar();
        const granica = brzeg(0.75, 1, u.mul(krzywizna.add(1))).mul(step(0.35, a.x)).toVar();
        const bok = max(od.x, od.y).toVar(), wal = brzeg(0.30, 0.36, bok).mul(smoothstep(0.16, 0.24, bok)).mul(granica).toVar();
        const bunkier = brzeg(0.08, 0.14, bok).mul(granica).toVar();
        maluj(kolor('wal'), wal.mul(0.75));
        maluj(kolor('ciemny'), bunkier.mul(0.85));
        swiec('alarm', wal.mul(step(0.68, a.y)).mul(0.8));
        swiec('biel', bunkier.mul(0.25));
      }).ElseIf(rodzaj.lessThan(RODZAJ.odkrywka + 0.5), () => {
        // Miedź i krzem: tarasy schodzące do misy i jęzor odpadów flotacji po jednej stronie wyrobiska.
        const z = elipsa(p, 1).toVar(), misa = brzeg(0.86, 1, z).toVar();
        const taras = rytm(z.oneMinus().mul(r).add(ziarno.mul(750)), 4500, 0.23, piksel).toVar();
        const odpady = length(lok.div(r).sub(vec2(1.48, 0)).mul(vec2(0.92, 1.65))).add(krzywizna);
        maluj(kolor('odpady'), brzeg(0.7, 1, odpady).mul(0.65));
        maluj(mix(kolor('dno'), kolor('polka'), smoothstep(0.2, 0.8, z)).mul(taras.mul(-0.35).add(1)), misa.mul(0.9));
        const brzegMisy = brzeg(0.015, 0.085, abs(z.sub(1))).mul(smoothstep(-0.08, 0.15, ziarno));
        swiec('sod', gauss(d.div(5500)).mul(0.82).add(brzegMisy.mul(0.8)).add(taras.mul(misa).mul(0.18)));
      }).ElseIf(rodzaj.lessThan(RODZAJ.krysztal + 0.5), () => {
        const zasieg = brzeg(0.7, 1, elipsa(1.2, 0.8)).toVar(), okres = r.mul(2).div(p).toVar();
        const v = lok.y.add(krzywizna.mul(okres).mul(0.3)).toVar();
        const row = rytm(v, okres, 0.34, piksel).mul(zasieg).toVar();
        const szklo = rytm(v.add(okres.mul(0.5)), okres, 0.14, piksel).mul(zasieg).toVar();
        maluj(kolor('dno'), row.mul(0.85));
        maluj(kolor('szklo'), szklo.mul(0.7));
        polysk.assign(max(polysk, szklo.mul(0.9)));
        swiec('led', gauss(d.div(5500)).mul(0.6).add(row.mul(smoothstep(0, 0.3, ziarno)).mul(0.7)));
      }).ElseIf(rodzaj.lessThan(RODZAJ.zuzel + 0.5), () => {
        const z = elipsa(p, 1).toVar();
        maluj(mix(kolor('zuzel'), kolor('rdza'), krzywizna.add(0.3)), brzeg(0.6, 1, z).mul(0.85));
        swiec('zar', brzeg(0, 0.2, abs(z.sub(1))).mul(smoothstep(0, 0.3, ziarno)).mul(0.7));
      }).ElseIf(rodzaj.lessThan(RODZAJ.elektronika + 0.5), () => {
        const el = step(RODZAJ.elektronika - 0.5, rodzaj).toVar(), plasko = brzeg(0.05, 0.10, stoki.x).toVar();
        const mc = brzeg(0.75, 1, u.div(krzywizna.add(0.87))).mul(plasko).toVar();
        const bok = vec2(el.mul(0.5).add(1.7), 1).mul(p).toVar(), q = lok.div(bok).toVar(), blok = los(floor(q));
        const od = abs(fract(q).sub(0.5)).mul(bok).sub(bok.mul(0.5)).toVar();
        const cala = brzeg(-1200, -600, max(od.x, od.y)).toVar();
        const dachy = mix(step(0.32, blok.x), smoothstep(0.18, 0.46, blok.x).mul(0.68).add(0.32), el);
        const hala = mix(cala, float(0.72), smoothstep(0.2, 0.8, piksel.div(p))).mul(dachy).toVar();
        const chlodnica = el.mul(step(0.14, blok.x)).mul(step(blok.x, 0.32)).mul(cala).mul(rytm(lok.y, 1400, 0.48, piksel)).toVar();
        const dach = mix(kolor('ciemny'), kolor('dach'), el).mul(blok.z.mul(0.15).add(0.90));
        maluj(mix(kolor('plac'), dach, hala.mul(0.75).add(el.mul(0.24))), mc.mul(0.9));
        maluj(kolor('szklo'), chlodnica.mul(mc).mul(0.22));
        polysk.assign(max(polysk, mc.mul(hala.mul(0.35).add(chlodnica.mul(0.6)))));
        const zabudowa = hala.mul(0.75).add(0.34).mul(mc).toVar();
        swiec('led', zabudowa.add(mc.mul(0.21)).add(gauss(d.div(11500))).mul(el));
        swiec('sod', zabudowa.mul(el.oneMinus()).mul(0.74));
        swiec('huta', gauss(u.div(0.45)).mul(el.oneMinus()).mul(blok.y.mul(0.8).add(0.3)));
        // Miasto wokół fabryki elektroniki, kwartały mniejsze od hal.
        const miasto = brzeg(0.92, 1.52, u.add(krzywizna)).mul(mc.oneMinus()).mul(plasko).mul(el);
        const domy = los(floor(lok.div(3000)));
        const osiedle = miasto.mul(smoothstep(0.26, 0.68, domy.x)).mul(smoothstep(-0.2, 0.03, szum.w)).toVar();
        maluj(kolor('miasto'), osiedle.mul(0.55));
        swiec('biel', osiedle.mul(domy.z.mul(0.58).add(0.19)));
        swiec('sod', brzeg(1, 1.8, u).mul(el).mul(step(0.95, domy.y)).mul(0.48));
      }).Else(() => {
        const osiedle = brzeg(0.5, 1, u.mul(krzywizna.add(1))).toVar(), domy = los(floor(lok.div(3500)));
        maluj(kolor('miasto').mul(domy.z.mul(0.4).add(0.75)), osiedle.mul(0.5));
        swiec('biel', osiedle.mul(domy.x.mul(0.55).add(0.18)));
        swiec('sod', osiedle.mul(domy.y.mul(0.9).add(0.16)));
      });
    });
    return { m, h, barwa: clamp(barwa, 0, 1), woda: polysk, cien: float(0), nachylenie, piksel, swiatla };
  }
  return { grunt, noc: w => clamp(w.swiatla, 0, 1), teren: t };
}
