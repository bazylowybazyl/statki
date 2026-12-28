// PLAZMA WEJŚCIA — wzór użytkownika: kamera pokładowa Starshipa, 2024-03-14 (film VideoFromSpace JX1LTw48ymQ, 3:20–5:00). Gładki,
// świecący gaz tylko od strony naporu: biały przy poszyciu i pod klapami, dalej różowy płaszcz z długimi, miękkimi promieniami.
// Strona zawietrzna zostaje czysta. Bez języków ognia i bez dymu. Barwa idzie etapami lotu: łososiowa na początku, biało-różowa
// przy pełnej jonizacji, kremowo-pomarańczowa w gęstszym powietrzu.
//
// Korzysta z pól i uniformów `gazOkretu` (`gazTSL.js`): ta sama bryła, ten sam kernel strumienia. Długości w metrach wzorca.
import * as THREE from 'three/webgpu';
import {
  Break, Fn, If, Loop, cameraFar, cameraNear, clamp, depth, dot, exp, float, fract, ivec2, length, max, min, mix, modelViewMatrix,
  positionGeometry, positionView, property, screenCoordinate, select, smoothstep, texture3D, textureLoad, varyingProperty, vec2, vec3, vec4,
  viewZToPerspectiveDepth
} from 'three/tsl';
import { widokWAtmosferze } from '../atmosfera.js';
import { BOK, naPudlo } from './gazTSL.js';
import { BOK_SZUMU } from './szumNiebieski.js';
import { barwyPlazmy } from './barwyPlazmy.js';

const KROKI = 54;
const KRYCIE = 0.86;                                 // plazma świeci mocniej, niż zasłania, ale nad jasnymi chmurami ma trzymać barwę
const NA_OKRECIE = 0.50;                             // ile gazu zostaje w pikselach, w których widać kadłub: okręt ma być czytelny
const gladko = (a, b, x) => smoothstep(a, b, x);
const spada = (a, b, x) => smoothstep(a, b, x).oneMinus();

/** `gaz` — wynik `gazOkretu`. Zwraca siatkę do tej samej grupy. Dla bryły tępej i bez pokładu (Iglica): `dookola` 0…1 —
 * płaszcz równy ze wszystkich stron, `fala` — ile razy grubsza warstwa przed czołem, `zaslona` — siła gazu, który odrywa się od krawędzi
 * szerokiego czoła i biegnie z prądem obok węższej bryły, `szyja` — o ile ta zasłona zwęża się ku ogonowi. */
export function plazmaOkretu(gaz, { dookola = null, fala = 1, zaslona = 0, szyja: zwezenie = 0, rufa = 40, cien = 11 } = {}) {
  const { u, odleglosci, pole, szum, ziarnoTex } = gaz, f = u.zasieg.w, a = u.zasieg;
  const vPunkt = varyingProperty('vec3', 'vOgienPunkt'), vOko = varyingProperty('vec3', 'vOgienOko');
  const pozycja = property('vec3', 'plazmaPozycja'), naOsie = v => vec3(dot(v, u.e1), dot(v, u.e2), dot(v, u.e3));

  const m = new THREE.NodeMaterial();
  m.name = 'okręt — plazma wejścia';
  m.side = THREE.BackSide;
  m.transparent = true; m.depthWrite = false; m.fog = false; m.lights = false; m.toneMapped = false;
  m.blending = THREE.CustomBlending; m.blendEquation = THREE.AddEquation;
  m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor; m.premultipliedAlpha = false;
  m.positionNode = Fn(() => {
    const p = naPudlo(u, positionGeometry).toVar();
    vPunkt.assign(p.sub(u.srodek));
    vOko.assign(vec4(modelViewMatrix.mul(vec4(p, 1)).xyz.negate(), 0).mul(modelViewMatrix).xyz);
    return p;
  })();

  m.fragmentNode = Fn(() => {
    const dal = max(0.001, length(vOko)).toVar(), kier = vOko.div(dal).negate().toVar(), oko = vPunkt.add(vOko).toVar();
    const r = naOsie(oko).toVar(), b0 = naOsie(kier).toVar();
    const b = b0.add(vec3(b0.x.greaterThanEqual(0).select(1e-6, -1e-6), b0.y.greaterThanEqual(0).select(1e-6, -1e-6), b0.z.greaterThanEqual(0).select(1e-6, -1e-6))).toVar();
    const lo = vec3(a.x.negate(), a.y.mul(-BOK), a.z.mul(-BOK)).sub(r).div(b).toVar();
    const hi = vec3(a.x.add(u.ogon.x), a.y.mul(BOK), a.z.mul(BOK)).sub(r).div(b).toVar();
    const t0v = min(lo, hi), t0 = max(max(t0v.x, max(t0v.y, t0v.z)), dal.mul(cameraNear.div(positionView.z.negate()))).toVar(), t1 = dal;
    depth.assign(viewZToPerspectiveDepth(positionView.z.mul(t0.div(dal)).min(cameraNear.negate()), cameraNear, cameraFar).saturate()).toStack();
    const ziarno = fract(textureLoad(ziarnoTex, ivec2(fract(screenCoordinate.xy.div(BOK_SZUMU)).mul(BOK_SZUMU))).r.add(u.fazy.w)).toVar();

    // barwy etapu: `sila` rośnie z ogniem, `jony` z wysokością i prędkością
    const { bRdzen, bPlaszcz, bHalo } = barwyPlazmy(u.moc.x, gladko(0.10, 0.42, u.ogon.w).toVar());

    // krok w pustym powietrzu: zasłona jest cienka i dłuższy ją gubił (kropki), ale leży najwyżej ok. 380 m wzorca od bryły
    const pusty = (s, wP, zwykly, blisko) => (zaslona ? select(s.greaterThan(380).or(dot(wP, wP).greaterThan(1.7)), 170, blisko) : zwykly);
    const suma = vec3(0).toVar(), przejscie = float(1).toVar(), waga = float(0).toVar(), droga = float(0).toVar(), najblizej = float(1000).toVar();
    const t = t0.add(ziarno.mul(18).mul(f)).toVar();
    Loop(KROKI, ({ i }) => {
      If(t.greaterThan(t1).or(przejscie.lessThan(0.05)), () => { Break(); });
      const w = r.add(b0.mul(t)).toVar(), P = u.srodek.add(oko).add(kier.mul(t)).toVar(), odl = odleglosci(P), s = odl.x.toVar();
      najblizej.assign(min(najblizej, s));
      If(s.lessThan(-3.5), () => { Break(); });
      const wz = w.div(f).toVar(), zaRufa = wz.x.sub(a.x.div(f)).toVar(), og = max(0, zaRufa).mul(f).div(u.ogon.x).toVar();
      const gestosc = float(0).toVar(), barwa = vec3(0).toVar(), jest = float(0).toVar();
      // powolna zmiana jasności dużych płatów, razem z lekkim falowaniem promieni
      const M = texture3D(szum, vec3(wz.x.div(6200).sub(u.fazy.x), wz.yz.div(900))).level(0).toVar();
      const v = wz.yz.add(vec2(M.g.sub(0.5), M.r.sub(0.5)).mul(og.mul(170).add(14))).toVar();
      const rozwarcie = og.mul(0.42).add(1);
      const F = texture3D(pole, vec3(min(w.x, a.x).div(a.x), v.mul(f).div(rozwarcie).div(a.yz)).mul(0.5).add(0.5)).level(0).toVar();
      // w poprzek śladu, 1 na obrysie kadłuba
      const wPoprzek = v.mul(f).div(rozwarcie).div(a.yz).toVar(), slad = exp(dot(wPoprzek, wPoprzek).mul(zaslona ? mix(-8, -5.2, gladko(0, 0.24, og)) : -5.2)).toVar();
      // Za rufą odległość mierzy się od przekroju rufy przedłużonego z prądem, więc płaszcz przechodzi w ogon bez uskoku.
      const dS = s.toVar(), zaKadlubem = gladko(0.02, 0.34, og).toVar();
      If(zaRufa.greaterThan(-rufa).and(og.lessThan(0.34).or(slad.greaterThan(0.02))), () => { dS.assign(min(s, odleglosci(P.sub(u.e1.mul(zaRufa.add(rufa).mul(f)))).x)); });
      // brzeg płaszcza gaśnie płynnie; ucięty ostro robił za rufą ząbek z kropkami
      const brzegGazu = mix(zaslona ? spada(70, 190, dS) : spada(130, 300, dS), 1, zaKadlubem).toVar();
      jest.assign(mix(brzegGazu, slad.mul(og.oneMinus()), zaKadlubem));
      const welon = zaslona ? float(0).toVar() : null;
      if (zaslona) {
        // ciepło z kernela w kolumnach tuż za krawędzią czoła; próbka coraz dalej od osi, więc zasłona schodzi się za bryłą
        const wzdluz = wz.x.add(a.x.div(f)).max(0).toVar(), ku = gladko(120, 2300, wzdluz).mul(zwezenie).add(1);
        const Z = texture3D(pole, vec3(min(w.x, a.x).div(a.x), v.mul(f).mul(ku).div(a.yz)).mul(0.5).add(0.5)).level(0).toVar();
        welon.assign(gladko(0.10, 0.62, Z.x).mul(Z.y.oneMinus().max(0)).mul(gladko(30, 170, wzdluz)).mul(exp(og.mul(-2.6))));
        jest.assign(max(jest, welon.mul(og.oneMinus())));
      }
      If(jest.greaterThan(0.02).and(og.lessThan(1)), () => {
        const d = max(dS, 0).toVar(), odDziobu = wz.x.add(a.x.div(f)).max(0).toVar(), dziob = exp(odDziobu.div(-320)).toVar();
        const rz = og.mul(1.1).add(1).toVar();
        // promienie: bardzo długie wzdłuż prądu, miękkie w poprzek
        const n1 = texture3D(szum, vec3(wz.x.div(4200).sub(u.fazy.x).add(0.37), v.div(rz.mul(330)))).level(0).a.toVar();
        const n2 = texture3D(szum, vec3(wz.x.div(2800).sub(u.fazy.y).add(0.11), v.div(rz.mul(190)).add(vec2(0.3, 0.7)))).level(0).a.toVar();
        const promien = gladko(0.37, 0.66, n1.mul(0.70).add(n2.mul(0.30))).toVar(), plat = M.a.mul(0.7).add(0.65).toVar();
        // czubek pióra albo lufy nie jest dziobem (jak w `gazTSL.js`)
        const wBok = u.e2.mul(f.mul(30)), punkt = d.mul(d).add(900).sqrt().sub(d);
        const smukly = float(0).toVar();
        If(F.z.greaterThan(0.2).and(d.lessThan(130)), () => { smukly.assign(gladko(0.28, 0.55, odleglosci(P.add(wBok)).y.add(odleglosci(P.sub(wBok)).y).mul(0.5).sub(s).div(punkt))); });
        // biel tylko tam, gdzie cały okręt uderza w powietrze; wieża albo stopień na pokładzie dostaje jej ślad
        const naw = gladko(0.25, 0.95, F.z).mul(smukly.mul(-0.85).add(1)).mul(dziob.mul(0.90).add(0.10)).toVar();
        const cieplo = gladko(0.10, 0.62, F.x).mul(F.y.mul(-0.9).add(1)).toVar();        // bez cienia za kadłubem i bez pokładu
        const gasnie = og.oneMinus().max(0).pow(2.0).toVar(), ogien = u.moc.x;
        // tuż za rufą ślad jest najgorętszy i najjaśniejszy, dalej stygnie
        const szyja = exp(og.mul(-5)).mul(gladko(-120, 800, zaRufa)).toVar();
        // Okręt wchodzi w powietrze spodem: pod nim płaszcz jest gruby i jasny, nad pokładem zostaje sam brzeg.
        const spod = (dookola === null ? gladko(-60, 70, wz.z) : float(dookola)).toVar(), przerwy = gladko(0.22, 0.76, M.b).toVar();
        const gr = min(odDziobu.mul(0.052).add(18), 112).mul(spod.mul(0.75).add(0.30)).mul(przerwy.mul(0.95).add(0.30)).mul(gladko(0.1, 0.6, F.z).mul(0.6).add(0.85)).toVar();
        // Ślad zaczyna się tak samo niesymetrycznie i pusty w cieniu rufy, wypełnia się dopiero dalej.
        const strona = mix(spod.mul(0.95).add(0.05), 0.8, gladko(0.03, 0.40, og)).toVar();
        const wSladzie = slad.mul(strona).mul(F.y.mul(exp(og.mul(-cien))).mul(-0.92).add(1)).toVar();
        // Wprost przy blasze płaszcz jest rzadszy: patrząc przez niego, dalej widać okręt. Pusty środek śladu wypełnia się dalej.
        const przyKadlubie = mix(gladko(2, 34, dS).mul(0.62).add(0.38), 0.10, spada(-18, 0, dS));
        const przedCzubkiem = smukly.mul(gladko(0.15, 0.5, F.z)).mul(-0.75).add(1).toVar();       // przed ostrzem pióra nie ma osobnego obłoczka
        const plaszcz = mix(exp(d.div(gr).negate()).mul(strona).mul(przedCzubkiem).mul(F.y.mul(-0.9).mul(exp(og.mul(-7))).add(1)).mul(przyKadlubie), wSladzie.mul(0.55), zaKadlubem).toVar();
        // za rufą bryły spoza floty nie ma blachy: środek przedłużonego przekroju nie świeci bielą
        const blacha = v => (zaslona ? v.mul(spada(-rufa, -rufa * 0.4, zaRufa)) : v);
        // rdzeń: cienka, gładka, biała warstwa od strony naporu, na burcie sama linia
        const kRdzen = exp(d.div(dziob.mul(6 * fala).add(6)).negate()).mul(naw).mul(0.050)
          .add(blacha(exp(d.div(-10))).mul(cieplo.mul(cieplo)).mul(spod.mul(0.97).add(0.03)).mul(przerwy.mul(0.6).add(0.4)).mul(0.0135)).add(exp(max(odl.z, 0).div(-12)).mul(u.moc.w).mul(0.0010)).mul(plat).mul(ogien).toVar();
        const kPlaszcz = plaszcz.mul(promien.mul(promien).mul(2.3).add(mix(0.05, 0.0, zaKadlubem))).add(exp(d.div(dziob.mul(22 * fala).add(14)).negate()).mul(naw).mul(1.1)).mul(plat).mul(gasnie).mul(szyja.mul(1.1).add(1)).mul(0.0108).mul(ogien).toVar();
        const kHalo = mix(exp(d.div(gr.mul(1.9)).negate()).mul(strona).mul(przedCzubkiem).mul(przyKadlubie), wSladzie.mul(0.45), zaKadlubem).mul(promien.mul(1.0).add(mix(0.15, 0.04, zaKadlubem))).mul(gasnie).mul(0.0024).mul(ogien).toVar();
        // smuga za klapą: biała przy krawędzi, dalej różowa
        const kKlapy = F.w.mul(exp(og.mul(-4))).mul(promien.mul(0.9).add(0.20)).mul(0.0022).mul(ogien).toVar();
        // cienkie, proste nitki w śladzie
        const nitka = n2.mul(2).sub(1).abs().oneMinus().toVar();
        const kNitek = cieplo.mul(gladko(0.80, 0.98, nitka)).mul(zaKadlubem).mul(gasnie).mul(0.0045).mul(ogien).toVar();
        gestosc.assign(kRdzen.add(kPlaszcz).add(kHalo).add(kKlapy).add(kNitek).mul(brzegGazu));
        const kZaslony = zaslona ? welon.mul(promien.mul(promien).mul(1.5).add(0.12)).mul(plat).mul(0.0062 * zaslona).mul(ogien).toVar() : null;
        if (kZaslony) gestosc.addAssign(kZaslony);
        // od bieli przy blasze przez róż do ciemnego brzegu, za rufą ku pomarańczowi
        const przyBlasze = blacha(mix(exp(d.div(-11)), 0, zaKadlubem)), brzeg = mix(exp(d.div(gr).mul(-0.9)), 1, zaKadlubem);
        const bOgona = mix(mix(bHalo, mix(bPlaszcz, bRdzen, przyBlasze.mul(0.75)), brzeg), vec3(0.95, 0.165, 0.130), gladko(0.10, 0.75, og));
        barwa.assign(bRdzen.mul(kRdzen).add(mix(bOgona, bRdzen, promien.mul(naw.add(dziob).add(szyja.mul(0.4)).min(1)).mul(0.45)).mul(kPlaszcz)).add(bHalo.mul(kHalo))
          .add(mix(bPlaszcz, bRdzen, F.w.mul(0.6)).mul(kKlapy)).add(vec3(2.2, 0.62, 0.48).mul(kNitek)).mul(brzegGazu));
        // tuż za krawędzią jaśniejsza, dalej ciemny róż brzegu
        if (kZaslony) barwa.addAssign(mix(bPlaszcz, bRdzen, dziob.mul(promien).mul(0.6)).mul(kZaslony));
      });
      // Promień idący wzdłuż kadłuba nie może zużyć wszystkich kroków przy blasze, bo ogon urywałby się w kropki.
      const dalej = max(float(i).sub(16), 0);
      const najmniej = min(float(i.mul(i)).mul(0.045).add(7), max(s, 0).mul(0.9).add(8));
      const wGazie = mix(clamp(max(s.mul(0.36), s.sub(80)), najmniej, jest.greaterThan(0.02).select(float(i).mul(0.9).add(26), pusty(s, wPoprzek, 105, 58))), jest.greaterThan(0.02).select(clamp(zaRufa.mul(0.016).add(17), 17, 64), pusty(s, wPoprzek, 90, 40)).add(dalej.mul(dalej).mul(0.13)), gladko(-90, 40, zaRufa));
      const dt = wGazie.mul(fract(ziarno.add(float(i).mul(0.61803))).mul(0.4).add(0.8)).toVar();
      If(gestosc.greaterThan(1e-6), () => {
        const krycie = exp(gestosc.mul(min(dt, t1.sub(t).div(f))).negate()).oneMinus().toVar(), wk = przejscie.mul(krycie).toVar();
        suma.addAssign(barwa.div(gestosc).mul(wk));
        droga.addAssign(t.mul(wk)); waga.addAssign(wk);
        przejscie.mulAssign(krycie.oneMinus());
      });
      t.addAssign(dt.mul(f));
    });
    pozycja.assign(positionView.mul(waga.greaterThan(1e-4).select(droga.div(max(waga, 1e-4)), t0).div(dal)));
    const ile = mix(NA_OKRECIE, 1, gladko(-3, 10, najblizej));
    return vec4(suma.max(vec3(0)).mul(ile), przejscie.oneMinus().mul(ile).mul(KRYCIE));
  })();
  widokWAtmosferze(m, true, pozycja);

  const siatka = new THREE.Mesh(gaz.siatka.geometry, m);
  siatka.name = m.name;
  siatka.frustumCulled = false;
  siatka.visible = false;
  return { siatka };
}
