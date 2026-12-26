// Grunt pod zwartą pokrywą chmur (`profil.oslona`): równiny lawowe, tessery i wyżyny w świetle całego nieba.
// Kształt jest wspólny z ciałami bez powietrza (`gruntRegolitu`), inne są światło i barwa. Cieni od Słońca tu nie ma,
// więc bryłę pokazują: strona nieba, z której idzie więcej światła, ciemniejsze zagłębienia i mgła z odległością.
import { Fn, If, abs, cos, cross, dFdx, dFdy, dot, exp, float, floor, fract, ivec3, length, max, min, mix, normalize, sin, smoothstep, sqrt,
  step, texture, texture3D, vec2, vec3 } from 'three/tsl';
import { AMPLITUDY, N, SKALE, kierunek } from './pole.js';
import { SZCZEGOL_KRATERU } from '../../src/game/planeta21/kratery.js';
import { krateryOktawy } from './krateryTSL.js';
import { falda, jezory, ksztaltKopuly, plyty } from './lawaTSL.js';
import { faktura } from './podloze.js';
import { zasiegRumoszu } from './roslinnosc.js';
import { mglaOslony, niebaNaGruncie, swiatloOslony } from './oslonaTSL.js';
import { adresOktawy, jedenMinus, kolorSceny, lokalnaFaza, odbij, rzezbaStoku, wagaSiatki } from './planeta.js';
import { pomiarWPikselu, udzialKraterow, wOsiach, zmienna } from './regolitTSL.js';

const ZIARNO = [[11, 3, 0.55], [14, 4, 0.9]];
// Płyty bazaltu: [oktawa (bok komórki), udział spadku szczeliny, ile płyta się przechyla].
const PLYTY = [[6, 0.35, 0.035], [8, 0.75, 0.06], [11, 0.8, 0.08]];
// Zakłady: jedno skupisko na komórkę tej oktawy (752 m), czyli rozrzucone co kilkaset metrów.
const ZAKLADY = 4;
// Oktawa, której zero wyznacza bieg koryt lawy (zakola co kilka kilometrów).
const NURT = 2;
const LUMINANCJA = [0.27, 0.62, 0.11];

export function krajobrazPodOslona(p, tex, u, v, podstawa, glazy, poziom) {
  const { prog, fale, kratery, lawa } = p.profil.regolit, S = p.profil.swiatlo, o = u.oslona;
  return Fn(() => {
    const droga = v.pos.sub(vec3(0, 0, u.wys)).toVar(), dystans = length(droga).toVar(), ray = droga.div(dystans).toVar();
    const dx = zmienna(vec3(0), dFdx(v.delta).mul(u.miaraPiksela)), dy = zmienna(vec3(0), dFdy(v.delta).mul(u.miaraPiksela));
    const dlugi = max(length(dx), length(dy)).toVar(), krotki = min(length(dx), length(dy));
    const piksel = max(krotki, dlugi.mul(0.42)).max(1e-5).toVar();
    const dir = normalize(u.Z.add(v.delta.div(p.R))).toVar(), pion = wOsiach(u, dir).toVar();
    const cosLat = max(0.06, length(dir.xz)).toVar();
    const wschod = vec3(dir.z, 0, dir.x.negate()).div(cosLat).toVar(), polnoc = cross(dir, wschod).toVar();
    const mu = dot(pion, u.sun).toVar();
    const { uv, naUv, gx, gy, pomiar, szlif } = pomiarWPikselu(p, tex, u, v, { dir, cosLat, wschod, polnoc, dx, dy, dlugi });
    const nadPoziom = v.warunki.x.sub(poziom).toVar();

    const wyzyna = smoothstep(prog[0], prog[1], v.warunki.y).toVar(), rownina = jedenMinus(wyzyna).toVar();
    const pole = float(0).toVar(), gradPola = vec3(0).toVar(), nurt = float(1).toVar();
    for (let i = fale.od; i < SKALE.length; i++) {
      const l = SKALE[i], waga = wagaSiatki(l, piksel).toVar();
      const wJezorach = lawa.wagi.find(([k]) => k === i), wFaldach = lawa.faldy.find(([k]) => k === i);
      If(waga.greaterThan(0.004), () => {
        const n = rzezbaStoku(tex.szum, lokalnaFaza(u, v.delta, i), u.wezel[i]);
        const grad = odbij(n.xyz, i).div(l).toVar();
        if (wJezorach) {
          pole.addAssign(n.w.mul(waga).mul(wJezorach[1]));
          gradPola.addAssign(grad.mul(waga.mul(wJezorach[1])));
        }
        if (i === NURT) nurt.assign(n.w);
        if (wFaldach) falda(n.w, wyzyna.mul(wFaldach[1]), grad);
        szlif.addAssign(grad.mul(mix(float(p.fale[i][0]), p.fale[i][1], wyzyna)).mul(waga).mul(kierunek(i) * AMPLITUDY[i]));
      });
      for (const [k, a, b, zatarcie, odmiana] of kratery) if (k === i) {
        const w = wagaSiatki(l * SZCZEGOL_KRATERU, piksel).toVar();
        If(w.greaterThan(0.004), () => {
          szlif.addAssign(odbij(krateryOktawy(tex.szum, lokalnaFaza(u, v.delta, i).toVar(), u.wezel[i], odbij(dir, i).toVar(),
            udzialKraterow([k, a, b], smoothstep(prog[0], prog[1], v.warunki.w)).toVar(), { zatarcie, odmiana, kandydaci: tex.kandydaci }).xyz, i).mul(w));
        });
      }
      for (const [k, a, b, odmiana] of lawa.kopuly) if (k === i) {
        const w = wagaSiatki(l * SZCZEGOL_KRATERU, piksel).toVar();
        If(w.greaterThan(0.004), () => {
          szlif.addAssign(odbij(krateryOktawy(tex.szum, lokalnaFaza(u, v.delta, i).toVar(), u.wezel[i], odbij(dir, i).toVar(),
            mix(float(a), b, wyzyna).toVar(), { zatarcie: 1, odmiana, ksztalt: ksztaltKopuly, kandydaci: tex.kandydaci }).xyz, i).mul(w));
        });
      }
    }
    // Czoło węższe od piksela to czarny włos, nie rzeźba. Szerokość idzie więc z prawdziwego nachylenia pola: gdy piksel
    // przestaje rozróżniać próg, zostaje z niego tylko łagodny stok, a dalej nic.
    const j = jezory(lawa, pole, length(gradPola).mul(dlugi).mul(1.6)).toVar(), czolo = gradPola.mul(j.y).mul(rownina).toVar();
    const spadCzola = length(czolo).toVar();
    const zwietrzale = texture3D(tex.plamy, adresOktawy(u, v.delta, 3).div(N).mul(2.3), float(0)).toVar();
    czolo.mulAssign(smoothstep(0.36, 0.62, zwietrzale.g).mul(0.85).add(0.15));
    czolo.mulAssign(float(0.62).div(max(0.62, spadCzola)).mul(jedenMinus(smoothstep(14, 60, dlugi))));

    const zMapy = vec2(fract(uv.x), uv.y).toVar();
    // Popękane płyty zastygłej lawy. Najmłodszy jęzor jest gładszy i ciemniejszy, najstarszy pokruszony.
    const szczeliny = float(0).toVar(), odcienPlyt = float(0).toVar(), glebiaSzczelin = float(0).toVar();
    // W zakładach grunt jest wyrównany i utwardzony.
    const kafel = tex.zestaw?.kafle.czytaj(dir, dx.div(p.R), dy.div(p.R), piksel);
    const noc = (kafel ? kafel.noc : texture(tex.globus.noc, zMapy).grad(gx, gy).rgb).toVar(), jasno = dot(noc, vec3(0.299, 0.587, 0.114)).toVar();
    const zabudowa = smoothstep(0.25, 0.7, jasno).mul(0.6).toVar();
    szlif.addAssign(czolo.mul(zabudowa.oneMinus()));
    const spekany = rownina.mul(0.85).add(0.15).mul(zabudowa.mul(-0.92).add(1)).toVar();
    for (const [i, sila, przechyl] of PLYTY) {
      // Szczelina ma ok. 5% boku płyty. Znika, zanim zejdzie do jednego piksela, liczonego wzdłuż jego dłuższego boku.
      const l = SKALE[i], waga = jedenMinus(smoothstep(l * 0.018, l * 0.055, dlugi)).mul(spekany).toVar();
      If(waga.greaterThan(0.01), () => {
        const krzywo = texture3D(tex.plamy, adresOktawy(u, v.delta, i).div(N).mul(9), float(0)).toVar();
        const drobiazg = texture3D(tex.plamy, adresOktawy(u, v.delta, i).div(N).mul(31), float(0)).toVar();
        const q = lokalnaFaza(u, v.delta, i).add(krzywo.xyz.sub(0.5).mul(0.42)).add(drobiazg.xyz.sub(0.5).mul(0.1)).toVar(), k = plyty(tex.szum, q, u.wezel[i]);
        const wtorna = i === PLYTY.at(-1)[0] ? smoothstep(0.5, 0.62, zwietrzale.b) : 1;
        const rozwarcie = krzywo.a.mul(0.05).add(drobiazg.r.mul(0.03)).sub(0.018).max(0.005).toVar(), szer = max(dlugi.mul(0.9 / l), rozwarcie).toVar();
        // Płyta ma zaokrągloną krawędź szerszą od samej szczeliny, więc widać bryłę, a nie narysowaną kreskę.
        const brzeg = jedenMinus(smoothstep(0, szer.mul(2.2), k.szczelina)).toVar(), skos = jedenMinus(smoothstep(0, i === PLYTY[0][0] ? 0.05 : 0.13, k.szczelina)).toVar();
        const pelna = min(1, rozwarcie.div(szer)).mul(waga).mul(smoothstep(0.3, 0.5, drobiazg.g.mul(0.5).add(krzywo.g.mul(0.5)))).mul(wtorna).toVar();
        szczeliny.assign(max(szczeliny, brzeg.mul(pelna)));
        if (i === PLYTY[0][0]) glebiaSzczelin.assign(brzeg.mul(pelna));
        odcienPlyt.addAssign(k.los.y.sub(0.5).mul(waga).mul(0.5));
        szlif.addAssign(odbij(k.kier.mul(brzeg.mul(pelna).mul(sila).add(skos.mul(skos).mul(waga).mul(0.3))).add(k.los.sub(0.5).mul(2 * przechyl).mul(waga)), i));
      });
    }
    const spadek = wOsiach(u, szlif).toVar();
    if (u.ladowisko?.rzezba) spadek.addAssign(u.ladowisko.rzezba(v.pos, piksel, u));
    const { nachylenie: ziarno, ton } = faktura(u, v.delta, dir, dx, dy, dlugi, adresOktawy, odbij, ZIARNO);
    spadek.addAssign(ziarno.mul(S.ziarno));
    spadek.subAssign(pion.mul(dot(pion, spadek)));
    const normalna = normalize(pion.sub(spadek)).toVar();

    // Barwa: odcień prowincji z mapy radarowej, ale przy gruncie bliżej ciemnego bazaltu. Pomarańcz daje światło, nie skała.
    const blisko = jedenMinus(smoothstep(20000, 60000, u.wys)).toVar();
    const plama = (i, skala, kres) => {
      const w = float(0.5).toVar();
      If(piksel.lessThan(kres), () => {
        const a = texture3D(tex.plamy, adresOktawy(u, v.delta, i + 1).div(N).mul(skala), float(0)).toVar();
        w.assign(mix(a.r.mul(0.6).add(a.a.mul(0.4)), 0.5, smoothstep(kres * 0.3, kres, piksel)));
      });
      return w.sub(0.5);
    };
    const plamy = plama(1, 2, 1500).mul(0.3).add(plama(3, 3, 240).mul(0.55)).add(plama(7, 3, 9).mul(0.35)).add(plama(11, 9, 0.4).mul(0.3)).toVar();
    const szeroko = d => naUv(d.mul(max(1, float(S.rozmycie).div(max(1e-4, length(d))))));
    const mapa = (kafel ? kafel.surowa : texture(tex.globus.dzien, zMapy).grad(szeroko(dx), szeroko(dy)).rgb).toVar(), jasnosc = dot(mapa, vec3(...LUMINANCJA)).toVar();
    // Mapa jest pomarańczowa, bo tak pokazuje się dane radaru. Dzielimy ją przez średni odcień, zostają prowincje.
    const prowincja = jasnosc.div(S.szarosc).pow(0.75).clamp(0.45, 2.3).toVar();
    const skala = mix(vec3(...S.bazalt), mapa.mul(vec3(0.62, 0.90, 1.4)), S.mapa).toVar();
    const barwa = skala.mul(prowincja.mul(0.62).add(0.38)).toVar();
    barwa.mulAssign(plamy.mul(S.plamy * 1.5).add(ton.mul(S.plamy)).add(odcienPlyt).add(1).clamp(0.45, 1.7));
    // Kolejne wylewy różnią się wiekiem: świeży jest ciemny, stary zwietrzał i pojaśniał.
    barwa.mulAssign(mix(float(1), j.z.mul(-0.1).add(1.18), rownina));
    // W szczelinach leży jaśniejszy pył i okruchy, ciemne jest dopiero ich dno.
    barwa.assign(mix(barwa, barwa.mul(mix(vec3(0.5), vec3(1.32, 1.16, 1.0), smoothstep(0.45, 0.62, zwietrzale.a))), szczeliny));
    const stromo = smoothstep(0.3, 0.9, length(spadek)).toVar();
    barwa.assign(mix(barwa, vec3(...S.bazalt).mul(0.72), stromo.mul(0.6)));
    barwa.assign(mix(barwa, vec3(0.125, 0.118, 0.112).mul(plamy.mul(0.4).add(1)), zabudowa.mul(0.75)));
    // Metaliczny osad skrapla się tylko wysoko, gdzie jest chłodniej. Brzeg jest nierówny jak linia śniegu.
    const nalot = smoothstep(S.nalot.od, S.nalot.do, nadPoziom.add(plamy.mul(1500)).add(zwietrzale.g.sub(0.5).mul(1300))).mul(jedenMinus(smoothstep(0.24, 0.62, length(spadek)).mul(0.92))).mul(szczeliny.mul(-0.6).add(1)).toVar();
    barwa.assign(mix(barwa, vec3(...S.nalot.barwa).mul(plamy.mul(0.5).add(1)), nalot.mul(0.82)));

    // Światło: całe niebo, trochę mocniej od strony Słońca, słabiej w dolinach i szczelinach.
    const z = nadPoziom.mul(0.001).toVar();
    const naBok = u.sun.xy.div(max(0.05, length(u.sun.xy))).toVar();
    const bok = dot(spadek.xy, naBok).negate().mul(1.9).clamp(-0.85, 0.85).mul(S.kierunek).toVar();
    const okolica = texture(tex.pasma, uv, float(2.6)).r.sub(pomiar.x).toVar(), dalsza = texture(tex.pasma, uv, float(4.4)).r.sub(pomiar.x);
    const wDolinie = okolica.div(900).add(dalsza.div(2600)).clamp(-0.35, 0.8).mul(S.doliny).toVar();
    const zaslona = float(1).toVar();
    If(u.wys.lessThan(zasiegRumoszu(p)), () => { zaslona.mulAssign(podstawa.probkuj(v.pos).mul(0.55).oneMinus()); });
    const niebo = normalna.z.mul(0.42).add(0.58).mul(bok.add(1)).mul(jedenMinus(wDolinie)).mul(zaslona).mul(szczeliny.mul(-0.38).add(1)).toVar();
    const pod = swiatloOslony(o, z, mu).toVar();
    // Połysk metalu i szkliwa pod niskim kątem do jasnego nieba.
    const lustro = jedenMinus(max(0, dot(normalna, ray).negate())).pow(4).mul(nalot.mul(1.5).add(0.1)).mul(jedenMinus(szczeliny)).toVar();
    // Metal odbija jaśniejszą stronę nieba: przy odbitym promieniu idącym ku Słońcu błyszczy, a drobne kryształy iskrzą.
    const odbity = ray.sub(normalna.mul(dot(ray, normalna).mul(2))).toVar(), kuJasnej = max(0, dot(normalize(odbity.xy.add(1e-4)), naBok)).mul(max(0, odbity.z)).toVar();
    const iskry = step(0.93, texture3D(tex.szum, ivec3(floor(adresOktawy(u, v.delta, 11).mul(5)).bitAnd(ivec3(N - 1)))).setSampler(false).r).mul(jedenMinus(smoothstep(0.1, 0.5, dlugi)));
    lustro.addAssign(nalot.mul(kuJasnej.mul(kuJasnej).mul(1.5).add(iskry.mul(1.4))));
    const wykop = u.ladowisko?.gleba?.({ lok: v.pos, piksel, barwa, normalna, pion, wysokosc: v.warunki.x, u });
    const swiatlo = niebaNaGruncie(o, z, mu, p.profil.oslona.niebo).mul(niebo).toVar();
    // Błyskawica rozświetla cały krajobraz na ułamek sekundy.
    for (const b of o.blysk) {
      const d = v.pos.sub(vec3(0, 0, u.wys)).mul(0.001).sub(b.xyz).div(38).toVar(), k = dot(d, d);
      swiatlo.addAssign(vec3(0.55, 0.62, 0.8).mul(b.w).mul(0.5).div(k.mul(k).add(k).add(1)).mul(niebo));
    }
    const ziemia = (wykop ? wykop.barwa.mul(swiatlo.mul(wykop.niebo)).add(wykop.zar) : barwa.mul(swiatlo).add(pod.mul(lustro).mul(0.35))).toVar();

    // Czynne pola: świeża lawa świeci w szczelinach płyt i wzdłuż czoła jęzora. Są tylko w kilku prowincjach, na stokach wulkanów.
    const wulkan = texture3D(tex.plamy, adresOktawy(u, v.delta, 0).div(N).mul(0.55), float(0)).r.toVar();
    const czynne = smoothstep(S.czynne[0], S.czynne[1], wulkan.add(jedenMinus(smoothstep(0.03, 0.14, abs(v.warunki.y.sub(0.045)))).mul(0.06))).mul(rownina).toVar();
    If(czynne.greaterThan(0.01), () => {
      // Koryto ma ok. 60 m szerokości, a w środku płyną ciemne kry skorupy.
      const szer = max(piksel.mul(1.2 / SKALE[NURT]), 0.012).toVar();
      const odcinek = texture3D(tex.plamy, adresOktawy(u, v.delta, 1).div(N).mul(1.3), float(0)).g;
      const koryto = jedenMinus(smoothstep(szer.mul(0.55), szer, abs(nurt))).mul(smoothstep(0.54, 0.62, odcinek)).mul(min(1, float(0.012).div(szer))).mul(szczeliny.mul(0.75).add(0.25)).toVar();
      const tetno = texture3D(tex.plamy, adresOktawy(u, v.delta, 5).div(N).mul(2), float(0)).r;
      const zar = glebiaSzczelin.mul(smoothstep(lawa.progi[3] - 0.05, lawa.progi[3] + 0.14, pole)).mul(smoothstep(0.42, 0.7, tetno)).add(koryto).mul(czynne).toVar();
      ziemia.assign(mix(ziemia, vec3(...S.zar).mul(zar.mul(1.2).add(0.1)), zar.clamp(0, 0.96)));
    });

    // Światła hut i kopalń. Z daleka świeci średnia, bliżej rozpada się na lampy, piece i ulice.
    const zmrok = jedenMinus(smoothstep(-0.08, 0.42, mu)).toVar();
    If(jasno.greaterThan(0.002), () => {
      const l = SKALE[ZAKLADY], osobno = jedenMinus(smoothstep(l * 0.055, l * 0.17, dlugi)).toVar();
      const lampy = vec3(0).toVar(), cieplo = vec3(1.0, 0.60, 0.26).toVar();
      If(osobno.greaterThan(0.01), () => {
        const k = plyty(tex.szum, lokalnaFaza(u, v.delta, ZAKLADY).toVar(), u.wezel[ZAKLADY]), los = k.los.toVar();
        // Położenie względem środka zakładu [m] w osiach wschód i północ, obrócone o los.
        const wOsi = odbij(k.srodek, ZAKLADY).mul(-l).toVar(), obrot = los.z.mul(6.283), cs = cos(obrot).toVar(), sn = sin(obrot).toVar();
        const e = dot(wOsi, wschod), nn = dot(wOsi, polnoc);
        const m = vec2(e.mul(cs).add(nn.mul(sn)), nn.mul(cs).sub(e.mul(sn))).toVar();
        const jest = step(los.x, jasno.mul(1.6).add(0.06)).toVar(), wielkosc = los.y.mul(los.y).mul(1.5).add(0.45).toVar(), bok = vec2(120, 82).mul(wielkosc).toVar();
        const poza = length(max(abs(m).sub(bok), 0)).toVar();
        const szczegol = jedenMinus(smoothstep(5, 38, dlugi)).toVar();
        // Z daleka zakład to jedna plama, z bliska hale, piece i place.
        const cala = smoothstep(0, 0.05, k.szczelina).toVar(), wElipsie = m.div(bok.add(max(dlugi.mul(0.5), 20))).toVar();
        const r2 = dot(wElipsie, wElipsie).toVar(), plama = exp(r2.mul(-4.5)).mul(0.55).add(exp(r2.mul(-34)).mul(1.5)).mul(cala).toVar();
        const rodzaj = mix(mix(cieplo, vec3(1.0, 0.33, 0.08), step(0.68, los.z)), vec3(0.78, 0.90, 1.0), step(0.86, los.z));
        lampy.addAssign(rodzaj.mul(plama).mul(jest).mul(wielkosc.mul(0.6).add(0.5)).mul(mix(float(1.5), 0.1, szczegol)));
        If(szczegol.greaterThan(0.01).and(jest.greaterThan(0.5)).and(poza.lessThan(60)), () => {
          const krok = vec2(46, 74), q = m.div(krok).toVar(), c = floor(q).toVar(), f = q.sub(c).sub(0.5).mul(krok).toVar();
          const h = texture3D(tex.szum, ivec3(c.x.add(32), c.y.add(32), floor(los.x.mul(63))).bitAnd(ivec3(N - 1))).setSampler(false).toVar();
          const wObrysie = jedenMinus(smoothstep(0, 6, poza)).mul(cala);
          // Hala z ciemnym dachem i pasem świetlików, co kilka hal otwarty piec, na rogu lampa placu.
          const ostro = max(dlugi, 0.8).toVar();
          const hala = jedenMinus(smoothstep(ostro.negate(), ostro, max(abs(f.x).sub(16), abs(f.y).sub(28)))).mul(step(0.3, h.x)).toVar();
          const pas = jedenMinus(smoothstep(ostro.negate(), ostro, abs(fract(f.y.div(14)).sub(0.5).mul(14)).sub(1.1))).mul(jedenMinus(smoothstep(12, 13, abs(f.x))));
          const piec = step(0.86, h.y).mul(exp(dot(f, f).div(-130)));
          const lampa = exp(dot(abs(f).sub(vec2(21, 34)), abs(f).sub(vec2(21, 34))).div(-26));
          lampy.addAssign(mix(vec3(1.0, 0.72, 0.42), vec3(0.72, 0.88, 1.0), step(0.7, h.z)).mul(hala.mul(pas).mul(h.w.mul(h.w).mul(1.5).add(0.1)).add(lampa.mul(1.5).mul(step(0.35, h.w))))
            .add(vec3(4.6, 1.15, 0.16).mul(piec)).mul(wObrysie).mul(szczegol));
        });
        // Droga do sąsiedniego zakładu: prosta między środkami, z obu stron ta sama. Po niej jadą rzadkie światła.
        const os = k.sasiad.sub(k.srodek).toVar(), dl = max(0.05, length(os)).toVar(), wzdluz = dot(k.srodek, os).negate().div(dl.mul(dl)).toVar();
        const odDrogi = length(k.srodek.add(os.mul(wzdluz))).mul(l).toVar(), szer = max(dlugi.mul(0.9), 8).toVar();
        const droga = exp(odDrogi.div(szer).pow(2).negate()).mul(float(8).div(szer).pow(0.62)).mul(smoothstep(0.03, 0.12, jasno));
        const latarnie = jedenMinus(smoothstep(5, 16, dlugi)).mul(abs(fract(wzdluz.mul(dl).mul(l / 42)).sub(0.5)).mul(2).pow(6).mul(3).sub(0.75)).add(1).max(0.12);
        lampy.addAssign(cieplo.mul(droga).mul(latarnie).mul(1.5));
      });
      const srednia = vec3(1.0, 0.62, 0.28).mul(plamy.mul(1.6).add(1).max(0.3)).mul(0.12);
      const moc = jasno.mul(1.5).add(0.25).mul(smoothstep(9000, 60000, dystans).mul(2.4).add(smoothstep(45000, 130000, dystans).mul(7)).add(1)).toVar();
      ziemia.addAssign(mix(srednia.mul(jasno), lampy, osobno).mul(moc).mul(zmrok.mul(0.75).add(0.25)).mul(0.8));
    });
    if (u.ladowisko) ziemia.assign(u.ladowisko.barwa(v.pos, ziemia, u.sun, float(0), ton, float(1)));
    if (u.walka) ziemia.addAssign(u.walka.grunt({ n: normalna, barwa: wykop ? wykop.barwa : barwa, reszta: ziemia }));

    // Droga przez czysty gaz. Nad spodem pokrywy resztę dokłada marsz przez chmury.
    const oko = min(o.oko, o.zakres.x).toVar(), podPokrywa = oko.sub(z).div(max(o.oko.sub(z).abs(), 0.001)).abs().clamp(0, 1);
    const km = dystans.mul(0.001).mul(o.oko.greaterThan(o.zakres.x).select(podPokrywa, 1)).toVar();
    // Słońce nad tym kawałkiem drogi, który naprawdę widać, tak samo jak dla nieba w marszu.
    const muDrogi = u.sun.z.add(dot(ray.xy, u.sun.xy).mul(min(km.mul(0.4), 160)).div(o.promien));
    const m = mglaOslony(o, oko, z, km, muDrogi);
    // Łuna: światła miasta rozproszone w gęstym powietrzu.
    const luna = (kafel ? tex.zestaw.kafle.luna(dir) : texture(tex.globus.noc, zMapy, float(4)).rgb).mul(vec3(1.25, 0.72, 0.36)).mul(zmrok.mul(0.8).add(0.2)).mul(m.przez.oneMinus()).mul(0.3);
    return kolorSceny(u, ziemia.mul(m.przez).add(m.blask).add(luna));
  })();
}
