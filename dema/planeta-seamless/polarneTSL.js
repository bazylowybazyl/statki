// Wierzch lodu i ślad doliny na tej samej siatce co ląd. Odpowiednik
// terenPolarny() z pole.js. Dno pozostaje w h dla koloru wody i linii brzegowej.
import {
  If, abs, clamp, dot, float, floor, fract, ivec3, max, min, mix,
  normalize, sin, smoothstep, sqrt, texture3D, vec2, vec3, vec4
} from 'three/tsl';
import { barwaProfilu } from './profil.js';

const odw = x => float(1).sub(x);
const pasPolarny = dir => smoothstep(0.67, 0.836, abs(dir.y));

function pochodna(x, lo, hi) {
  const f = clamp(x.sub(lo).div(hi - lo), 0, 1).toVar();
  return f.mul(odw(f)).mul(6 / (hi - lo));
}

export function profilPolarny(v, dir, pole, rzeka, h, lod, odstep,
  { stokLodu, stokZaspy, stokDoliny, gradNurtu, nachylenie, zGraniami = true }) {
  const z = pole.x, t = pole.y, pas = pasPolarny(dir).toVar();
  const tafla = float(0).toVar();
  v.lod.assign(vec4(0));
  If(pas.greaterThan(0), () => {
    const brzeg = pas.mul(odw(smoothstep(230, 630, z))).mul(smoothstep(-140, 50, z))
      .mul(odw(smoothstep(0.18, 0.31, t))).toVar();
    const bok = rzeka.mul(clamp(lod.w, -0.91, 1.28).mul(0.52).add(1)).toVar();
    const wnetrze = odw(smoothstep(0.065, 0.133, bok)).toVar();
    const fiord = brzeg.mul(wnetrze);
    const niecka = pas.mul(smoothstep(275, 840, z)).mul(odw(smoothstep(-0.066, 0.081, t))).toVar();
    const prog = brzeg.add(niecka).mul(odw(wnetrze)).mul(odw(smoothstep(0.141, 0.44, rzeka)));
    const lodowiec = niecka.mul(odw(smoothstep(0.029, 0.137, bok))).toVar();
    const masyw = smoothstep(-0.51, 0.71, lod.w).mul(655).add(lod.w.mul(157)).add(265).toVar();
    const klin = lod.w.mul(24).add(lod.z.mul(4)).add(126).toVar();
    const dno = max(0, z).add(115);
    h.addAssign(prog.mul(masyw).sub(dno.mul(fiord)).add(lodowiec.mul(klin)));
    const wysokie = zGraniami
      ? smoothstep(460, 1810, z).mul(smoothstep(0.16, 0.75, pole.w)).mul(smoothstep(0.08, 0.19, rzeka)) : float(0);
    const sila = pas.mul(max(prog.mul(0.48), wysokie)).mul(417).mul(odw(smoothstep(102, 295, odstep))).toVar();
    const krawedz = float(0.085).sub(lod.w.mul(0.61)).sub(lod.y.mul(0.102)).toVar();
    const garb = sqrt(krawedz.pow2().add(odstep.mul(0.0014).pow2()).add(0.0004)).toVar();
    h.addAssign(float(0.32).sub(garb).add(lod.y.mul(0.174)).mul(sila));
    nachylenie.addAssign(stokDoliny.mul(0.61).add(stokLodu.mul(0.102)).mul(krawedz.div(garb))
      .add(stokLodu.mul(0.174)).mul(sila));
    // Nachylenie liczone na ciągłym profilu. Normalna trójkąta dawałaby
    // na panoramicznym ujęciu widoczne pierścienie i zęby w śniegu.
    If(rzeka.lessThan(0.44), () => {
      const bokGrad = gradNurtu.mul(clamp(lod.w, -0.91, 1.28).mul(0.52).add(1))
        .add(stokDoliny.mul(rzeka.mul(0.52))).toVar();
      const zasieg = brzeg.add(niecka);
      const brzegGrad = pochodna(bok, 0.065, 0.133).mul(dno.mul(brzeg)
        .add(masyw.mul(zasieg).mul(odw(smoothstep(0.141, 0.44, rzeka)))));
      nachylenie.addAssign(bokGrad.mul(brzegGrad.sub(pochodna(bok, 0.029, 0.137).mul(niecka).mul(klin))));
      nachylenie.subAssign(gradNurtu.mul(zasieg).mul(odw(wnetrze)).mul(pochodna(rzeka, 0.141, 0.44)).mul(masyw));
      nachylenie.addAssign(stokDoliny.mul(pochodna(lod.w, -0.51, 0.71).mul(655).add(157).mul(prog).add(lodowiec.mul(24))));
      nachylenie.addAssign(stokZaspy.mul(lodowiec.mul(4)));
    });
    const morze = pas.mul(odw(smoothstep(-12, 0, h))).toVar();
    const mroz = lod.x.sub(t).sub(smoothstep(0.88, 0.94, dir.y.negate()).mul(0.205)).toVar();
    const szelf = morze.mul(smoothstep(-0.07, 0.023, mroz)).mul(odw(smoothstep(0.106, 0.24, mroz)));
    // Skały lodowe o wymiarach poniżej odstępu wierzchołków reprezentuje kolor kry.
    const szer = smoothstep(3, 54, odstep).mul(0.115);
    const poziom = (lo, hi, wys) => smoothstep(float(lo).sub(szer), szer.add(hi), lod.y).mul(wys);
    const bryla = szelf.mul(poziom(0.435, 0.581, 11).add(poziom(0.573, 0.655, 59)).add(poziom(0.651, 0.99, 22))).toVar();
    const kra = morze.mul(smoothstep(0.057, 0.11, mroz));
    // Nachylenie uśrednione w poprzek całej ściany. Pochodna samego
    // progu zanika na końcach, czasem pomiędzy dwoma wierzchołkami.
    stokLodu.mulAssign(smoothstep(0.36, 0.568, lod.y).mul(odw(smoothstep(0.661, 0.94, lod.y)))
      .mul(445).mul(szelf));
    stokLodu.addAssign(stokZaspy.mul(kra));
    tafla.assign(kra.mul(max(0.28, lod.z.add(2.4))).add(bryla));
    v.lod.assign(vec4(prog.add(fiord), lodowiec, mroz, bryla));
  });
  return max(h, tafla);
}

// Dwa najbliższe środki kry. Różnica odległości daje sieć szczelin.
// W układzie biegunowym XZ nie ma szwu ani osobliwości w środku czapy.
// Część całkowita wraca dopiero przy wyborze ziarna w atlasie.
function szczeliny(u, tex, delta, okres, przes) {
  const lokalnie = u.lod.xy.add(delta.xz).div(okres).add(przes).toVar();
  const kom = floor(lokalnie).add(u.lod.zw.mul(8192 / okres)).toVar();
  const f = fract(lokalnie).toVar(), a = float(8).toVar(), b = float(8).toVar();
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const k = kom.add(vec2(i, j)).toVar();
    const id = ivec3(vec3(k, floor(k.x.div(64)).mul(17).add(floor(k.y.div(64)).mul(29)))).bitAnd(ivec3(63));
    const s = texture3D(tex.szum, id).setSampler(false).xz;
    const d = s.mul(0.84).add(vec2(i + 0.08, j + 0.08)).sub(f).toVar();
    const r = dot(d, d).toVar();
    b.assign(min(b, max(a, r)));
    a.assign(min(a, r));
  }
  return sqrt(b).sub(sqrt(a)).toVar();
}

export function swiatloPolarne(u, v, tex, warstwa, { woda, piksel, dir, normalna, pion, promien, cien, pokrycie,
  dal, pasma, klimat, odsloniety, szorstkosc, ton, plyty, mikro, siano, trawa, pole, atlas }) {
  const pas = pasPolarny(dir).toVar();
  const h = v.warunki.x, wilg = v.warunki.z, rzeka = v.warunki.w;
  const fiord = v.lod.x, jezor = v.lod.y, mroz = v.lod.z, gora = v.lod.w;
  const cieplo = klimat.add(szorstkosc.mul(0.51)).toVar();
  const zasieg = odw(smoothstep(0.198, 0.334, cieplo)).toVar();
  const urwisko = smoothstep(0.025, 0.29, fiord);
  const kopula = smoothstep(0.908, 0.97, dir.y.negate()).mul(dal);
  const swiatlo = mix(max(0, dot(normalna, u.sun)), mix(pasma.swiatlo, max(0, dot(pion, u.sun)),
    kopula.mul(0.64)), dal).mul(cien).mul(1.34)
    .mul(odw(v.cien.mul(0.91))).toVar();
  const wypelnienie = barwaProfilu(u.profil?.wypelnienieLodu, [0.119, 0.174, 0.265]).mul(mix(1, pasma.otoczenie, dal));
  const osw = wypelnienie.add(promien.mul(swiatlo)).mul(odw(pokrycie.mul(0.86))).toVar();
  const wzor = szorstkosc.mul(0.85).add(ton.mul(0.39)).add(mikro.mul(0.27)).toVar();
  const snieg = odw(smoothstep(-0.061, 0.061, cieplo.sub(wilg.sub(0.58).mul(0.086)).add(ton.mul(0.038)))).toVar();
  const stok = max(odsloniety.mul(0.38), odw(dot(normalna, pion))).toVar();
  const wychodnia = stok.add(wzor.mul(0.49)).add(urwisko.mul(0.085)).sub(snieg.mul(0.223));
  const odslona = smoothstep(0.143, 0.338, wychodnia).toVar();
  const skaly = mix(vec3(0.018, 0.022, 0.032), vec3(0.126, 0.119, 0.112),
    smoothstep(-0.32, 0.35, wzor.add(ton.mul(0.56)).sub(plyty.mul(0.31)))).toVar();
  const szron = mix(vec3(0.34, 0.58, 0.72), vec3(0.86, 0.92, 0.99),
    smoothstep(-0.27, 0.18, wzor.add(0.12).sub(stok.mul(0.63)))).toVar();
  // Mchy rosną w wilgotnych zagłębieniach. Na wyniesieniach zostają
  // porosty, rudawe krzewinki, wietrzejący łupek i płaty zeszłorocznego śniegu.
  const kepa = siano.sub(0.5).add(wzor.mul(0.57)).toVar();
  const mokro = wilg.sub(0.65).add(odw(smoothstep(0.01, 0.107, rzeka)).mul(0.45))
    .sub(kepa.mul(0.82)).add(pole.g.sub(0.49).mul(0.6)).toVar();
  const mech = mix(vec3(0.098, 0.108, 0.027), vec3(0.019, 0.051, 0.04), smoothstep(0.08, 0.48, mokro));
  const wrzos = mix(vec3(0.185, 0.11, 0.034), vec3(0.115, 0.056, 0.023), smoothstep(0.07, 0.32, kepa));
  const porost = smoothstep(0.41, 0.77, plyty.mul(0.48).add(ton).add(mikro.mul(0.48)).add(0.29));
  const murawa = mix(mix(wrzos, mech, smoothstep(-0.13, 0.17, mokro)), vec3(0.31, 0.305, 0.192), porost.mul(0.72));
  const ziemia = mix(murawa.mul(trawa), skaly, max(odslona, odw(smoothstep(1, 26, h)))).mul(clamp(wzor.add(1), 0.4, 1.55));
  const lad = mix(ziemia, szron, snieg.mul(odw(odslona))).toVar();

  If(jezor.greaterThan(0.001), () => {
    // Moreny boczne i błękitne szczeliny wzdłuż biegu jęzora.
    const smugi = atlas(3, 10);
    const pasmo = rzeka.add(wzor.mul(0.009)).add(smugi.a.sub(0.5).mul(0.048)).toVar();
    const morena = smoothstep(0.038, 0.081, pasmo).mul(odw(smoothstep(0.084, 0.118, pasmo)));
    const rozlam = smoothstep(0.43, 0.78, smugi.g.add(wzor.mul(0.35)));
    const blekit = mix(vec3(0.038, 0.213, 0.342), vec3(0.21, 0.49, 0.6), rozlam);
    const lod = mix(blekit, szron, smoothstep(-0.15, 0.21, smugi.r.sub(0.43).add(wzor.mul(0.4))));
    lad.assign(mix(lad, mix(lod, skaly, morena.mul(0.87)), jezor));
  });
  const krycie = pas.mul(max(zasieg, max(jezor, urwisko))).toVar();
  const mrozRzeki = odw(smoothstep(-0.13, -0.02, v.warunki.y)).mul(pas).mul(smoothstep(0, 70, h));
  const glebia = min(smoothstep(-0.075, 0, rzeka), smoothstep(-135, 0, h).add(odw(urwisko))).toVar();
  const nurt = mix(vec3(0.002, 0.016, 0.039), vec3(0.012, 0.093, 0.119), glebia);
  const zatoka = mix(warstwa.mul(vec3(0.72, 0.65, 0.83)), nurt.mul(cien.mul(0.71).add(0.28)), krycie.mul(0.69));
  warstwa.assign(mix(warstwa, zatoka, woda.mul(krycie).mul(max(urwisko, smoothstep(-60, 4, h)))));
  // Najpierw interpolacja głębokości, potem próg. Przycięcie dna do
  // zera w wierzchołku zaznaczało na brzegu fiordu każdy trójkąt.
  const filtr = clamp(piksel.mul(0.73), 0.5, 65);
  const linia = smoothstep(filtr.negate(), filtr, h.add(ton.mul(6)));
  const koryto = mix(odw(woda.mul(odw(max(mrozRzeki, jezor)))), linia, urwisko.mul(odw(jezor)));
  warstwa.assign(mix(warstwa, lad.mul(osw), krycie.mul(koryto)));

  If(h.lessThan(0).and(mroz.greaterThan(-0.095)), () => {
    const brzeg = pas.mul(odw(smoothstep(-12, 0, h)));
    const grubosc = smoothstep(0.057, 0.11, mroz).toVar();
    const grzbiet = smoothstep(0.45, 7, gora).toVar();
    const pelne = smoothstep(0.115, 0.29, mroz).toVar();
    const wodaPodLodem = mix(warstwa, warstwa.mul(vec3(0.23, 0.31, 0.41))
      .add(vec3(0.002, 0.033, 0.064).mul(cien)), smoothstep(-0.095, 0.01, mroz));
    const rysa = float(0).toVar();
    // Kilka niezależnych pól odgina i urywa krawędzie na różnych
    // odległościach. Zwarte wnętrze paku ma tylko wąskie rysy.
    for (const [rozmiar, i, sila] of [[8192, 1, 1], [1024, 4, 0.95], [128, 6, 0.81], [16, 9, 0.58]]) {
      If(piksel.lessThan(rozmiar * 0.15), () => {
        const a = atlas(i, 15), b = atlas(i + 1, 23);
        const wir = a.ar.sub(0.5).mul(vec2(0.62, 0.48)).add(b.ga.sub(0.5).mul(0.075));
        const d = szczeliny(u, tex, v.delta, rozmiar, wir);
        const skala = odw(smoothstep(rozmiar * 0.017, rozmiar * 0.15, piksel));
        const rozpad = smoothstep(0.32, 0.63, a.r.mul(0.58).add(b.a.mul(0.46))).toVar();
        const szer = mix(0.097, 0.016, grubosc).mul(odw(pelne.mul(0.69))).mul(rozpad.add(0.015));
        const fuga = odw(smoothstep(szer.mul(0.29), szer.add(piksel.div(rozmiar)), d));
        rysa.assign(max(rysa, fuga.mul(skala).mul(sila).mul(rozpad).mul(1.17).min(1)));
      });
    }
    const szczelina = rysa.mul(odw(grzbiet)).toVar();
    // Poziome piętra lodu mają stok bliski zeru. Interpolacja takiej
    // normalnej przez całą ścianę malowałaby zęby w kolorze śniegu.
    // Odtwarzamy nachylenie z wysokości, zachowując azymut zbocza.
    const faktura = atlas(7, 7, 0, gora).rgb.sub(0.5).mul(odw(smoothstep(2, 19, piksel))).toVar();
    const uskok = atlas(9, 4, 0, gora).rgb.sub(0.5).mul(odw(smoothstep(0.5, 5, piksel))).toVar();
    const szron = atlas(10, 7, 0, gora).rgb.sub(0.5).mul(odw(smoothstep(0.25, 1.6, piksel))).toVar();
    const pietro = gora.add(faktura.x.mul(29)).add(uskok.g.mul(11)).add(szron.b.mul(6)).toVar();
    const klif = smoothstep(3, 17, pietro).mul(odw(smoothstep(53, 78, pietro))).mul(grzbiet).toVar();
    const bok = v.norm.sub(pion.mul(dot(v.norm, pion)));
    const skarpa = normalize(bok.add(pion.mul(0.19)));
    const stokLodu = normalize(mix(mix(v.norm, pion, grzbiet), skarpa, klif).add(faktura.mul(0.78))
      .add(uskok.mul(0.83)).add(szron.mul(0.64))).toVar();
    const warstwy = sin(gora.mul(0.67).add(faktura.x.mul(7.6))).mul(0.009).mul(odw(smoothstep(1, 8, piksel)));
    const niebieski = mix(vec3(0.018, 0.242, 0.49), vec3(0.58, 0.85, 0.99),
      smoothstep(-0.16, 0.26, faktura.g.add(warstwy).add(uskok.x.mul(0.73)).add(szron.x.mul(0.43)).add(gora.mul(0.004)).sub(0.081)));
    const swiezy = smoothstep(-0.38, 0.22, wzor.add(pelne.mul(0.33)).add(grzbiet.mul(0.23)));
    const firn = mix(niebieski, vec3(0.78, 0.886, 0.995), swiezy.mul(odw(klif.mul(0.89))).mul(odw(szczelina)));
    const blask = max(0, dot(stokLodu, u.sun)).mul(1.22).mul(cien);
    const lod = firn.mul(vec3(0.142, 0.238, 0.36).add(promien.mul(blask))).toVar();
    const dryf = mroz.add(wzor.mul(0.041)).add(pole.a.sub(0.5).mul(0.038).mul(odw(smoothstep(160, 800, piksel))));
    const udzial = smoothstep(0.034, 0.096, dryf).mul(odw(szczelina.mul(odw(pelne.mul(0.77)))));
    warstwa.assign(mix(warstwa, mix(wodaPodLodem, lod, max(grzbiet, udzial)), brzeg));
  });
}
