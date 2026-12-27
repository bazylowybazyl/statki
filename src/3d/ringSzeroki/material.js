import { MeshBasicNodeMaterial, Vector3 } from 'three/webgpu';
import {
  Fn, If, abs, attribute, clamp, cos, cross, dFdx, dFdy, dot, float, floor, fract, fwidth, length,
  max, min, mix, normalize, positionGeometry, pow, sin, smoothstep, texture, uniform,
  varyingProperty, vec2, vec3, vec4
} from 'three/tsl';
import { sunVisibility, sunFill } from '../sunShadowMask.js';
import { pozycjaWzglOka, cienCialUniforms } from '../slonce/cienCial.js';
import { swiatloPlanety } from '../slonce/swiatloPlanety.js';
import { getBeltMedium } from '../asteroids/beltMedium.js';
import { fakturaLadu } from './faktura.js';

const gladko = (od, do_, x) => smoothstep(od, do_, x);
const spadek = (od, do_, x) => gladko(od, do_, x).oneMinus();

export function materialLadu(lad, siec, kierunekSlonca, zbocze) {
  const m = new MeshBasicNodeMaterial({ fog: false, toneMapped: false });
  m.name = 'Terra Nova: ląd i burty';
  const poczatek = uniform(new Vector3()), oko = uniform(new Vector3()), L = uniform(kierunekSlonca);
  const resztaOka = uniform(new Vector3());
  const gleba = varyingProperty('vec4', 'vGlebaTN');
  const miejsce = varyingProperty('vec4', 'vMiejsceTN');
  const rzeka = varyingProperty('vec2', 'vRzekaTN');
  const wzor = fakturaLadu();
  m.positionNode = Fn(() => {
    const a = attribute('adresLadu', 'vec4'), z = attribute('lokalna', 'vec3');
    const dx = abs(fract(a.x.sub(oko.x).add(.5)).sub(.5)).mul(siec.baza);
    const ile = max(max(dx, abs(a.y.sub(oko.y))), oko.z).mul(a.z);
    const w = gladko(siec.od, siec.do, ile).toVar();
    gleba.assign(attribute('gleba', 'vec4').add(attribute('doGleby', 'vec4').mul(w)));
    const stok = attribute('stok', 'vec4');
    miejsce.assign(vec4(a.x, a.w, stok.xy));
    rzeka.assign(stok.zw);
    const xyz = positionGeometry.sub(poczatek).add(z.add(attribute('doRodzica', 'vec3').mul(w))).toVar();
    If(a.w.greaterThan(2.5), () => {
      // Pierwsze użycie modelViewMatrix wewnątrz If zostawia w r183 zerową macierz dla lądu.
      const zanik = gladko(16000, 24600, length(xyz.sub(resztaOka)));
      const kat = float(lad.kat).sub(a.x.mul(2 * Math.PI));
      const dol = lad.pion ? vec3(cos(kat), sin(kat), 0).mul(-lad.kierunek) : vec3(0, 0, -1);
      xyz.addAssign(dol.mul(zanik.mul(370)));
    });
    return xyz;
  })();
  m.fragmentNode = Fn(() => {
    const P = pozycjaWzglOka().toVar(), odl = length(P).toVar(), V = P.negate().div(max(odl, .01)).toVar();
    const u = miejsce.x, rodzaj = miejsce.y;
    const d = gleba.x, h = gleba.y.sub(lad.z).toVar();
    const kat = float(lad.kat).sub(u.mul(2 * Math.PI));
    const radialna = vec3(cos(kat), sin(kat), 0).toVar();
    const wzdluz = vec3(radialna.y, radialna.x.negate(), 0);
    const pion = lad.pion ? radialna.mul(lad.kierunek) : vec3(0, 0, 1);
    const wGlab = lad.pion ? vec3(0, 0, 1) : radialna.negate();
    const zWierzchu = spadek(.1, .5, abs(rodzaj));
    const burta = gladko(.5, .9, abs(rodzaj)).mul(spadek(1.1, 1.5, rodzaj));
    const dom = gladko(2.5, 2.9, rodzaj);
    const gora = pion.sub(wzdluz.mul(miejsce.z)).sub(wGlab.mul(miejsce.w)).toVar();
    const sciana = normalize(cross(dFdx(P), dFdy(P)).add(pion.mul(1e-10))).toVar();
    const uv = vec2(u, d.div(lad.obwod)).toVar();
    const piksel = max(length(dFdx(P)), length(dFdy(P))).toVar();

    // Woda wypełnia niecki, na brzegu wspólny dla niej i gruntu pas piasku.
    const plama = texture(wzor, uv.mul(1159)).toVar();
    const kepy = texture(wzor, uv.mul(6117).add(plama.rg.mul(.085))).toVar();
    const korony = texture(wzor, uv.mul(30781)).toVar();
    const zasieg = texture(wzor, uv.mul(279)).toVar();
    const kamien = texture(zbocze, uv.mul(2513)).toVar();
    const piarg = texture(zbocze, uv.mul(21739)).toVar();
    const zakole = plama.r.sub(.5).mul(470).add(kepy.r.sub(.5).mul(112)).add(korony.r.sub(.5).mul(19));
    const nurt = max(gleba.z.add(zakole), rzeka.y.sub(abs(rzeka.x.add(zakole)))).toVar();
    const polPiksela = max(2.5, fwidth(nurt).mul(.56)).toVar();
    const jezioro = smoothstep(polPiksela.negate(), polPiksela, nurt).mul(zWierzchu).toVar();
    const piasek = smoothstep(-85, -8, nurt).mul(jezioro.oneMinus());
    const stromo = length(miejsce.zw).toVar();
    const skaly = max(gladko(.32, .82, stromo.add(kamien.b.sub(.5).mul(.91))),
      gladko(1450, 2450, h.add(plama.r.sub(.5).mul(1800)))).toVar();
    const snieg = gladko(4490, 5360, h.add(kamien.a.sub(.5).mul(1380)).sub(stromo.mul(860)));
    const las = gladko(.508, .69, gleba.w.add(plama.r.sub(.5).mul(.58)).add(kepy.r.sub(.5).mul(.46))
      .add(korony.r.sub(.5).mul(.27))).mul(spadek(1300, 2170, h)).toVar();
    const skib = vec2(uv.x.mul(5783).add(uv.y.mul(1391)), uv.y.mul(6131).sub(uv.x.mul(1349)));
    const pola = texture(wzor, skib.add(zasieg.rg.mul(.31))).b.toVar();
    const uprawy = spadek(.04, .20, stromo).mul(spadek(345, 850, h)).mul(gladko(.32, .52, zasieg.r)).mul(.88);
    const laki = mix(vec3(.067, .163, .066), vec3(.32, .316, .107), plama.r).mul(kepy.g.mul(.55).add(.75));
    const orne = mix(vec3(.073, .123, .04), vec3(.57, .431, .165), pola);
    const bory = mix(vec3(.012, .04, .027), vec3(.05, .137, .082), zasieg.r)
      .mul(korony.g.mul(.87).add(.53)).mul(kepy.r.mul(.88).add(.6));
    const granit = mix(vec3(.095, .095, .099), vec3(.39, .323, .264), kamien.a)
      .mul(kamien.b.mul(1.67).add(.13)).mul(piarg.b.mul(1.3).add(.38));
    const ziemia = mix(mix(mix(laki, orne, uprawy), bory, las), granit, skaly);
    const brzeg = mix(mix(ziemia, vec3(.84, .89, .93), snieg), vec3(.49, .425, .267), piasek);
    const woda = mix(vec3(.008, .053, .086), vec3(.032, .182, .187), spadek(0, 580, nurt))
      .mul(plama.r.mul(.26).add(.89));
    const kolor = mix(brzeg, woda, jezioro).toVar();

    // Uskok gór przechodzi w metalowy pas i zamknięte poszycie pod spodem.
    const dol = mix(d, gleba.y, burta);
    const modul = vec2(u.mul(16384), dol.div(1120)).toVar();
    const blacha = texture(wzor, modul.mul(.055)).b;
    const dylatacja = gladko(.432, .494, max(abs(fract(modul.x).sub(.5)), abs(fract(modul.y).sub(.5))));
    const plyta = vec3(.131, .154, .183).mul(blacha.mul(1.2).add(.34)).mul(dylatacja.mul(-.61).add(1));
    const urwisko = burta.mul(gladko(-300, 240, h));
    const skalnaSciana = texture(zbocze, vec2(u.mul(7531), h.div(2750))).toVar();
    kolor.assign(mix(mix(plyta, granit.mul(skalnaSciana.b.mul(1.85)), urwisko), kolor, zWierzchu));

    // Nocą widoczne są wyspy lamp. Z bliska bryły mają własne elewacje.
    const q = vec2(u.mul(4096), d.div(10000)), ij = floor(q).toVar();
    const srodek = vec2(sin(dot(ij, vec2(2.375, 4.125))), sin(dot(ij, vec2(4.0625, -2.4375)))).mul(.27).add(.5);
    const lokalnie = fract(q).sub(srodek).mul(vec2(lad.obwod / 4096, 10000)).toVar();
    // Różne rozmiary i kierunki głównej ulicy. Przedmieścia urywają się przy brzegu i w lesie.
    const os = dot(ij, vec2(1.8125, 2.5625)).toVar();
    const kier = vec2(cos(os), sin(os)).toVar();
    const ulica = vec2(dot(kier, lokalnie), dot(vec2(kier.y.negate(), kier.x), lokalnie)).toVar();
    const skala = sin(dot(ij, vec2(1.375, -4.75))).mul(.265).add(.91).toVar();
    const promien = length(ulica.mul(vec2(.73, 1.28))).div(skala).toVar();
    const miasteczko = spadek(125, 1020, promien.add(kepy.r.sub(.5).mul(950)).add(korony.r.sub(.5).mul(300))).mul(spadek(325, 590, h))
      .mul(spadek(.58, .77, gleba.w)).mul(spadek(-320, 0, nurt)).mul(gladko(5, 58, h)).mul(zWierzchu);
    const osada = miasteczko.toVar();
    const lampy = texture(wzor, uv.mul(9581)).a.toVar();
    kolor.assign(mix(kolor, vec3(.235, .198, .156), osada.mul(.64)));
    kolor.assign(mix(kolor, vec3(.36, .34, .295).mul(gleba.w.mul(.6).add(.55)), dom));

    const faktura = kamien.rg.sub(.5).mul(.33).add(piarg.rg.sub(.5).mul(.185))
      .mul(skaly.mul(.7).add(.22)).mul(jezioro.mul(-.89).add(1));
    const N = normalize(mix(sciana, gora.sub(wzdluz.mul(faktura.x)).sub(wGlab.mul(faktura.y)), zWierzchu)).toVar();
    // Kierunek gry dla płaskiego pokładu. Po obróceniu liczy się rzeczywista tarcza
    // w płaszczyźnie orbity, bez podniesienia światła stosowanego na kadłubach.
    const slonce = (lad.pion ? normalize(cienCialUniforms.slonce.xyz.sub(P)) : L).toVar();
    const vis = sunVisibility().toVar();
    const nad = dot(slonce, pion);
    const horyzont = lad.pion ? mix(float(1), gladko(0, .035, nad), max(zWierzchu, dom)) : float(1);
    const dzien = vis.mul(horyzont).toVar();
    const swiatlo = max(dot(slonce, N), 0).mul(1.48).mul(dzien);
    const odbite = swiatloPlanety(P, N).toVar();
    const oswietlenie = vec3(1, .96, .88).mul(swiatlo).add(odbite)
      .add(vec3(.125, .168, .225).mul(sunFill(vis)).mul(dzien));
    const refleks = pow(max(dot(N, normalize(V.add(slonce).add(1e-6))), 0), 85).mul(dzien).mul(jezioro);
    const fresnel = pow(clamp(dot(N, V).oneMinus(), 0, 1), 4).mul(jezioro);
    const niebo = vec3(.084, .167, .24).mul(fresnel).mul(odbite.add(dzien));
    const szosa = spadek(4, 33, abs(ulica.y.add(sin(ulica.x.mul(.006)).mul(41))));
    const kwartaly = gladko(.32, .64, korony.r).mul(lampy.mul(lampy).mul(8.7).add(.004));
    const okna = kwartaly.add(szosa.mul(.35)).mul(osada).add(dom.mul(gleba.w).mul(lampy.mul(3.8).add(.022)));
    const barwa = mix(vec3(1, .435, .095), vec3(.54, .77, 1), gladko(.52, .79, kepy.r));
    const noc = barwa.mul(okna).mul(spadek(.025, .48, dzien));
    const rzad = spadek(.004, .011, abs(fract(u.mul(32768)).sub(.5)))
      .mul(spadek(60, 170, abs(h.add(460)))).mul(burta).mul(spadek(40, 320, piksel));
    const wynik = kolor.mul(oswietlenie).add(refleks.mul(.94)).add(niebo).add(noc).add(vec3(.64, .81, 1).mul(rzad)).toVar();
    // Ośrodek pasa wypełnia zmienny wycinek tekstury. Pełny filtr B-spline wymaga
    // dwóch kolumn zapasu. Wygaszamy pył przed brzegiem, bez próbek spoza wycinka.
    const pas = getBeltMedium(), B = pas.localPosition().toVar();
    const pole = B.xy.add(pas.U.tiltK.mul(B.z)).sub(pas.U.origin).mul(pas.U.invTex.xy).mul(vec2(pas.NX, pas.NY)).toVar();
    const zapas = min(pole, pas.U.active.sub(pole)).toVar();
    const brzegPola = min(zapas.x, zapas.y);
    If(pas.U.on.greaterThan(.5).and(brzegPola.greaterThan(2)).and(B.z.lessThan(pas.U.zTop)), () => {
      const pyl = pas.hullVolume();
      wynik.assign(mix(wynik, wynik.mul(pyl.a).add(pyl.rgb), gladko(2, 8, brzegPola)));
    });
    return vec4(wynik, 1);
  })();
  return { m, poczatek, oko, resztaOka };
}
