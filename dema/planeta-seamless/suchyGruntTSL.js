// Grunt pod zwartą pokrywą chmur (`profil.oslona`): równiny lawowe, tessery i wyżyny w świetle całego nieba.
// Kształt jest wspólny z ciałami bez powietrza (`gruntRegolitu`), inne są światło i barwa. Cieni od Słońca tu nie ma,
// więc bryłę pokazują: strona nieba, z której idzie więcej światła, ciemniejsze zagłębienia i mgła z odległością.
import { Fn, If, abs, cross, dFdx, dFdy, dot, exp, float, floor, fract, ivec3, length, max, min, mix, normalize, smoothstep, sqrt,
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
// Światła zabudowy: [oktawa, promień plamy w komórkach].
const LAMPY = [[4, 0.13], [6, 0.17], [7, 0.15]];
// Ulice i estakady między zakładami: granice komórek tej oktawy (334 m).
const ULICE = 5;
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
            udzialKraterow([k, a, b], smoothstep(prog[0], prog[1], v.warunki.w)).toVar(), { zatarcie, odmiana }).xyz, i).mul(w));
        });
      }
      for (const [k, a, b, odmiana] of lawa.kopuly) if (k === i) {
        const w = wagaSiatki(l * SZCZEGOL_KRATERU, piksel).toVar();
        If(w.greaterThan(0.004), () => {
          szlif.addAssign(odbij(krateryOktawy(tex.szum, lokalnaFaza(u, v.delta, i).toVar(), u.wezel[i], odbij(dir, i).toVar(),
            mix(float(a), b, wyzyna).toVar(), { zatarcie: 1, odmiana, ksztalt: ksztaltKopuly }).xyz, i).mul(w));
        });
      }
    }
    const j = jezory(lawa, pole, piksel.mul(2.5 / SKALE[lawa.wagi[0][0]])).toVar();
    szlif.addAssign(gradPola.mul(j.y).mul(rownina));

    // Popękane płyty zastygłej lawy. Najmłodszy jęzor jest gładszy i ciemniejszy, najstarszy pokruszony.
    const szczeliny = float(0).toVar(), odcienPlyt = float(0).toVar(), glebiaSzczelin = float(0).toVar();
    const spekany = rownina.mul(0.85).add(0.15).toVar();
    for (const [i, sila, przechyl] of PLYTY) {
      const l = SKALE[i], waga = jedenMinus(smoothstep(l * 0.035, l * 0.16, piksel)).mul(spekany).toVar();
      If(waga.greaterThan(0.01), () => {
        const q = lokalnaFaza(u, v.delta, i).toVar(), k = plyty(tex.szum, q, u.wezel[i]);
        const szer = max(piksel.mul(0.9 / l), 0.028).toVar();
        const brzeg = jedenMinus(smoothstep(0, szer.mul(2.2), k.szczelina)).toVar();
        const pelna = min(1, float(0.028).div(szer)).mul(waga);
        szczeliny.assign(max(szczeliny, brzeg.mul(pelna)));
        if (i === PLYTY[0][0]) glebiaSzczelin.assign(brzeg.mul(pelna));
        odcienPlyt.addAssign(k.los.y.sub(0.5).mul(waga).mul(0.5));
        szlif.addAssign(odbij(k.kier.mul(brzeg.mul(pelna).mul(sila)).add(k.los.sub(0.5).mul(2 * przechyl).mul(waga)), i));
      });
    }
    const spadek = wOsiach(u, szlif).toVar();
    if (u.ladowisko?.rzezba) spadek.addAssign(u.ladowisko.rzezba(v.pos, piksel, u));
    const { nachylenie: ziarno, ton } = faktura(u, v.delta, dir, dx, dy, dlugi, adresOktawy, odbij, ZIARNO);
    spadek.addAssign(ziarno.mul(S.ziarno));
    spadek.subAssign(pion.mul(dot(pion, spadek)));
    const normalna = normalize(pion.sub(spadek)).toVar();

    // Barwa: odcień prowincji z mapy radarowej, ale przy gruncie bliżej ciemnego bazaltu. Pomarańcz daje światło, nie skała.
    const zMapy = vec2(fract(uv.x), uv.y).toVar(), blisko = jedenMinus(smoothstep(20000, 60000, u.wys)).toVar();
    const plama = (i, skala, kres) => {
      const w = float(0.5).toVar();
      If(piksel.lessThan(kres), () => {
        const a = texture3D(tex.plamy, adresOktawy(u, v.delta, i + 1).div(N).mul(skala), float(0)).toVar();
        w.assign(mix(a.r.mul(0.6).add(a.a.mul(0.4)), 0.5, smoothstep(kres * 0.3, kres, piksel)));
      });
      return w.sub(0.5);
    };
    const plamy = plama(1, 2, 1500).mul(0.55).add(plama(3, 3, 240).mul(0.55)).add(plama(7, 3, 9).mul(0.35)).add(plama(11, 9, 0.4).mul(0.3)).toVar();
    const szeroko = d => naUv(d.mul(max(1, float(S.rozmycie).div(max(1e-4, length(d))))));
    const mapa = texture(tex.globus.dzien, zMapy).grad(szeroko(dx), szeroko(dy)).rgb.toVar(), jasnosc = dot(mapa, vec3(...LUMINANCJA)).toVar();
    // Mapa jest pomarańczowa, bo tak pokazuje się dane radaru. Dzielimy ją przez średni odcień, zostają prowincje.
    const prowincja = jasnosc.div(S.szarosc).pow(0.75).clamp(0.45, 2.3).toVar();
    const skala = mix(vec3(...S.bazalt), mapa.mul(vec3(0.62, 0.90, 1.4)), S.mapa).toVar();
    const barwa = skala.mul(prowincja.mul(0.62).add(0.38)).toVar();
    barwa.mulAssign(plamy.mul(S.plamy * 1.5).add(ton.mul(S.plamy)).add(odcienPlyt).add(1).clamp(0.45, 1.7));
    // Kolejne wylewy różnią się wiekiem: świeży jest ciemny, stary zwietrzał i pojaśniał.
    barwa.mulAssign(mix(float(1), j.z.mul(-0.13).add(1.24), rownina));
    barwa.mulAssign(szczeliny.mul(-0.72).add(1));
    const stromo = smoothstep(0.22, 0.75, length(spadek)).toVar();
    barwa.assign(mix(barwa, vec3(...S.bazalt).mul(0.72), stromo.mul(0.6)));
    // Metaliczny osad skrapla się tylko wysoko, gdzie jest chłodniej. Brzeg jest nierówny jak linia śniegu.
    const nalot = smoothstep(S.nalot.od, S.nalot.do, nadPoziom.add(plamy.mul(700))).mul(jedenMinus(stromo.mul(0.72))).mul(szczeliny.mul(-0.6).add(1)).toVar();
    barwa.assign(mix(barwa, vec3(...S.nalot.barwa).mul(plamy.mul(0.5).add(1)), nalot.mul(0.82)));

    // Światło: całe niebo, trochę mocniej od strony Słońca, słabiej w dolinach i szczelinach.
    const z = nadPoziom.mul(0.001).toVar();
    const naBok = u.sun.xy.div(max(0.05, length(u.sun.xy))).toVar();
    const bok = dot(spadek.xy, naBok).negate().mul(1.9).clamp(-0.85, 0.85).mul(S.kierunek).toVar();
    const okolica = texture(tex.pasma, uv, float(2.6)).r.sub(pomiar.x).toVar(), dalsza = texture(tex.pasma, uv, float(4.4)).r.sub(pomiar.x);
    const wDolinie = okolica.div(900).add(dalsza.div(2600)).clamp(-0.35, 0.8).mul(S.doliny).toVar();
    const zaslona = float(1).toVar();
    If(u.wys.lessThan(zasiegRumoszu(p)), () => { zaslona.mulAssign(podstawa.probkuj(v.pos).mul(0.55).oneMinus()); });
    const niebo = normalna.z.mul(0.42).add(0.58).mul(bok.add(1)).mul(jedenMinus(wDolinie)).mul(zaslona).mul(szczeliny.mul(-0.45).add(1)).toVar();
    const pod = swiatloOslony(o, z, mu).toVar();
    // Połysk metalu i szkliwa pod niskim kątem do jasnego nieba.
    const lustro = jedenMinus(max(0, dot(normalna, ray).negate())).pow(4).mul(nalot.mul(0.55).add(0.1)).mul(jedenMinus(szczeliny));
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

    // Światła hut i kopalń z mapy nocnej. Z daleka świeci średnia z mapy, bliżej rozpada się na lampy, piece i ulice.
    const noc = texture(tex.globus.noc, zMapy).grad(gx, gy).rgb.toVar(), jasno = dot(noc, vec3(0.299, 0.587, 0.114)).toVar();
    const zmrok = jedenMinus(smoothstep(-0.08, 0.42, mu)).toVar();
    If(jasno.greaterThan(0.002), () => {
      const swiatla = float(0).toVar(), cieple = float(0.7).toVar(), zostalo = float(1).toVar();
      for (const [i, r] of LAMPY) {
        // Z bliska wielkie plamy ustępują mniejszym, żeby lampa nie rosła w tarczę.
        const l = SKALE[i], waga = jedenMinus(smoothstep(l * 0.1, l * 0.3, piksel)).mul(smoothstep(l * 0.002, l * 0.008, piksel)).toVar();
        If(waga.greaterThan(0.01), () => {
          const q = lokalnaFaza(u, v.delta, i).toVar(), c = floor(q).toVar();
          const los = texture3D(tex.szum, ivec3(c.add(u.wezel[i])).mul(ivec3(31, 11, 47)).bitAnd(ivec3(N - 1))).setSampler(false).toVar();
          const d = q.sub(c).sub(0.2).sub(los.xyz.mul(0.6)).toVar(), k = dot(d, d).div(r * r);
          const jest = step(los.w, jasno.mul(1.1).add(0.04));
          swiatla.addAssign(exp(k.negate().mul(2.2)).mul(jest).mul(waga).mul(los.y.mul(los.y).mul(9).add(1.6)));
          cieple.assign(mix(cieple, los.x, waga.mul(jest)));
          zostalo.mulAssign(jedenMinus(waga.mul(0.8)));
        });
      }
      // Zakłady stoją w kwartałach: jasne ulice na granicach komórek, a w środku raz ciemny plac, raz oświetlona hala.
      const l = SKALE[ULICE], widac = jedenMinus(smoothstep(l * 0.05, l * 0.16, piksel)).mul(smoothstep(0.1, 0.35, jasno)).toVar();
      If(widac.greaterThan(0.01), () => {
        const k = plyty(tex.szum, lokalnaFaza(u, v.delta, ULICE).toVar(), u.wezel[ULICE]);
        const szer = max(piksel.mul(0.8 / l), 0.012).toVar();
        const ulica = exp(k.szczelina.div(szer).negate()).mul(min(1, float(0.02).div(szer)));
        const hala = smoothstep(0.1, 0.16, k.szczelina).mul(step(0.62, k.los.x)).mul(k.los.y.mul(0.16));
        swiatla.addAssign(ulica.mul(1.5).add(hala).mul(widac));
      });
      const barwaLamp = mix(vec3(1.0, 0.36, 0.10), mix(vec3(1.0, 0.68, 0.34), vec3(0.62, 0.84, 1.0), smoothstep(0.86, 0.92, cieple)), smoothstep(0.12, 0.3, cieple));
      const moc = jasno.mul(jasno).mul(1.7).add(jasno.mul(0.6)).mul(smoothstep(9000, 60000, dystans).mul(2.2).add(0.4)).toVar();
      ziemia.addAssign(barwaLamp.mul(moc).mul(zostalo.mul(0.7).add(swiatla.mul(1.6))).mul(zmrok.mul(0.75).add(0.25)).mul(smoothstep(250, 1600, dystans)));
    });
    if (u.ladowisko) ziemia.assign(u.ladowisko.barwa(v.pos, ziemia, u.sun, float(0), ton, float(1)));

    // Droga przez czysty gaz. Nad spodem pokrywy resztę dokłada marsz przez chmury.
    const oko = min(o.oko, o.zakres.x).toVar(), podPokrywa = oko.sub(z).div(max(o.oko.sub(z).abs(), 0.001)).abs().clamp(0, 1);
    const km = dystans.mul(0.001).mul(o.oko.greaterThan(o.zakres.x).select(podPokrywa, 1)).toVar();
    const m = mglaOslony(o, oko, z, km, mu);
    // Łuna: światła miasta rozproszone w gęstym powietrzu.
    const luna = texture(tex.globus.noc, zMapy, float(4)).rgb.mul(vec3(1.25, 0.72, 0.36)).mul(zmrok.mul(0.8).add(0.2)).mul(m.przez.oneMinus()).mul(0.3);
    return kolorSceny(u, ziemia.mul(m.przez).add(m.blask).add(luna));
  })();
}
