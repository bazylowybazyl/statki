// SCENA GAZOWEGO OLBRZYMA: chmury bez gruntu zamiast `scenaPlanety`. Ten sam kontrakt co `scenaRegolitu`
// (`{ scena, ustaw, wczytaj, zwolnij, tekstury, uniformy }`), ale jedna scena obsługuje wszystkie olbrzymy: grafy powstają raz,
// a planeta to profil w uniformach i mały wypiek okna z jej przepływem (`dodajPlanete`).
//
// Klatka: wypiek okna (barwa i wysokość, potem cień; nie w każdej), marsz w części rozdzielczości ekranu, mgła na okrętach
// w małej objętości przed okiem. Kwadrat w kadrze nakłada wynik na niebo gry i kulę planety, w której scena się rozpływa.
import { AddEquation, CustomBlending, Mesh, MeshBasicNodeMaterial, OneFactor, OneMinusSrcAlphaFactor, PlaneGeometry, Quaternion, Scene, Vector3 } from 'three/webgpu';
import {
  Break, Fn, If, Loop, cameraProjectionMatrix, clamp, dot, float, floor, int, max, min, mix, normalize, positionGeometry, screenUV, sqrt, texture, texture3D,
  textureStore, uniform, uvec3, vec2, vec3, vec4
} from 'three/tsl';
import { pelnyProfil } from '../../game/olbrzymy/profil.js';
import { BOK_OKNA, oknoPokrywy, rytmOkien } from './okno.js';
import { DROBNY, poleChmur, promienChmur, uniformyOka } from './marsz.js';
import { HalfFloatType, kafel8, kafli8, odw, pole2D, pole3D, uniformyProfilu, zm } from './pomoc.tsl.js';
import { szumChmur } from './szumChmur.js';
import { ZASLONA } from './zaslona.js';

/** Największy udział boku ekranu, w którym liczą się chmury. */
export const UDZIAL = 0.5;
const MGLA = [320, 128, 32];
const ulamek = x => x - Math.floor(x);

export function scenaOlbrzymow(core) {
  const u = uniformyOka(), { P, ustaw: ustawProfil } = uniformyProfilu(), szum = szumChmur(), okno = oknoPokrywy(P, szum.tex, u.R);
  const pola = poleChmur({ P, u, okno, szum: szum.tex }), wspolne = { P, u, okno };
  const wynik = ZASLONA.tex, objetosc = pole3D('mgła na okrętach', ...MGLA, { typ: HalfFloatType });
  const waga = uniform(0), dalMgly = uniform(24), aktywny = uniform(0);

  const promien = (id, rozmiar) => {
    const e = vec2(id).add(0.5).div(rozmiar).mul(vec2(2, -2)).add(vec2(-1, 1)), lok = u.rzut.mul(vec4(e, 1, 1)).xyz;
    return zm('vec3', normalize(u.widok.mul(vec4(lok, 0)).xyz));
  };
  const srednia = T => T.x.add(T.y).add(T.z).div(3);

  const marsz = Fn(() => {
    const id = kafel8(u.buforPx.x, u.buforPx.y), kier = promien(id, u.buforPx);
    const { kolor, T } = promienChmur(pola, wspolne, kier, { pikselKm: u.piksel });
    textureStore(wynik, id, vec4(kolor, srednia(T)));
  })().compute(64, [64]).setName('olbrzymMarsz');

  // Mgła przed okrętami: barwa i przepuszczalność na 32 odległościach (gęściej blisko oka).
  const [MW, MH, MD] = MGLA, dal = i => zm('float', float(i).add(0.5).div(MD)).pow(2).mul(dalMgly);
  const mgla = Fn(() => {
    const id = kafel8(MW, MH), kier = promien(id, vec2(MW, MH)), nr = int(0).toVar(), kP = vec3(0).toVar(), tP = float(1).toVar();
    const zapisz = c => textureStore(objetosc, uvec3(id.x, id.y, nr.toUint()), c);
    const { kolor, T } = promienChmur(pola, wspolne, kier, { koniec: dalMgly, kroki: 56, pikselKm: float(0.0016), naKroku(od, ds, k, t) {
      const s = zm('float', srednia(t));
      Loop(MD, () => {
        const d = dal(nr);
        If(nr.greaterThanEqual(MD).or(d.greaterThan(od.add(ds))), () => { Break(); });
        const f = clamp(d.sub(od).div(max(ds, 1e-5)), 0, 1);
        zapisz(vec4(mix(kP, k, f), mix(tP, s, f)));
        nr.addAssign(1);
      });
      kP.assign(k); tP.assign(s);
    } });
    const reszta = vec4(kolor, srednia(T)).toVar();
    Loop(MD, () => { If(nr.greaterThanEqual(MD), () => { Break(); }); zapisz(reszta); nr.addAssign(1); });
  })().compute(kafli8(MW, MH), [64]).setName('olbrzymMgla');

  // Kwadrat w kadrze: premultiplikowana barwa, alfa = zasłonięcie nieba (ten sam zapis co niebo Planety 21, więc Słońce,
  // jego blask i gwiazdy zachowują się tak samo).
  const mat = new MeshBasicNodeMaterial({ depthWrite: false, depthTest: true, toneMapped: false });
  mat.name = 'Olbrzym — chmury';
  mat.transparent = true;
  mat.blending = CustomBlending; mat.blendEquation = AddEquation;
  mat.blendSrc = OneFactor; mat.blendDst = OneMinusSrcAlphaFactor;
  mat.vertexNode = Fn(() => {
    // Głębia tuż za horyzontem: za chmurami, przed Słońcem i dalekimi ciałami.
    const h = max(0, u.oko).mul(1000), R = u.R.mul(1000), za = cameraProjectionMatrix.mul(vec4(0, 0, sqrt(h.mul(h.add(R.mul(2)))).add(R.mul(0.25)).negate(), 1));
    return vec4(positionGeometry.xy, min(1, za.z.div(za.w)), 1);
  })();
  const { pelne } = ZASLONA;                        // rozmiar tekstury wyniku
  mat.fragmentNode = Fn(() => {
    // Catmull-Rom z dziewięciu odczytów dwuliniowych, przycięty do najbliższych sąsiadów (bez obwódek).
    const px = zm('vec2', screenUV.mul(u.buforPx)), srodek = zm('vec2', floor(px.sub(0.5)).add(0.5)), f = zm('vec2', px.sub(srodek));
    const w0 = zm('vec2', f.mul(f.mul(float(1).sub(f.mul(0.5))).sub(0.5))), w1 = zm('vec2', f.mul(f).mul(f.mul(1.5).sub(2.5)).add(1));
    const w2 = zm('vec2', f.mul(f.mul(float(2).sub(f.mul(1.5))).add(0.5))), w3 = zm('vec2', f.mul(f).mul(f.mul(0.5).sub(0.5))), w12 = zm('vec2', w1.add(w2));
    const kres = u.buforPx.sub(0.5), wez = (x, y) => texture(wynik, clamp(vec2(x, y), vec2(0.5), kres).div(pelne.xy)).level(0);
    const p0 = zm('vec2', srodek.sub(1)), p3 = zm('vec2', srodek.add(2)), p12 = zm('vec2', srodek.add(w2.div(w12)));
    const c = zm('vec4', wez(p0.x, p0.y).mul(w0.x.mul(w0.y)).add(wez(p12.x, p0.y).mul(w12.x.mul(w0.y))).add(wez(p3.x, p0.y).mul(w3.x.mul(w0.y)))
      .add(wez(p0.x, p12.y).mul(w0.x.mul(w12.y))).add(wez(p12.x, p12.y).mul(w12.x.mul(w12.y))).add(wez(p3.x, p12.y).mul(w3.x.mul(w12.y)))
      .add(wez(p0.x, p3.y).mul(w0.x.mul(w3.y))).add(wez(p12.x, p3.y).mul(w12.x.mul(w3.y))).add(wez(p3.x, p3.y).mul(w3.x.mul(w3.y))));
    const A = zm('vec4', wez(srodek.x, srodek.y)), B = zm('vec4', wez(srodek.x.add(1), srodek.y)), C = zm('vec4', wez(srodek.x, srodek.y.add(1))), D = zm('vec4', wez(srodek.x.add(1), srodek.y.add(1)));
    c.assign(clamp(c, min(min(A, B), min(C, D)), max(max(A, B), max(C, D))));
    return vec4(c.rgb, odw(c.a)).mul(waga);
  })();
  const kadr = new Mesh(new PlaneGeometry(2, 2), mat), scena = new Scene();
  kadr.name = 'Olbrzym — chmury';
  kadr.frustumCulled = false;
  kadr.renderOrder = 10;
  scena.add(kadr);

  const planety = new Map();
  let ogrzany = null, czynna = null, rytm = null, skala = 1, teraz = 0, mglaPotrzebna = false;
  const krok = {
    name: 'Olbrzym — chmury',
    warm({ renderer }) {
      ogrzany = renderer;
      szum.policz(renderer);
      for (const p of planety.values()) renderer.compute(p.jadro);
      renderer.compute(okno.swiatlo);
      renderer.compute(marsz);
      renderer.compute(mgla);
      rytm?.wyczysc();
    },
    update({ renderer }) {
      if (!czynna || !kadr.visible) return;
      szum.policz(renderer);
      // Mapa kuli doczytuje się w tle: okna sprzed jej wejścia na kartę są puste.
      const mapa = czynna.cialo.uniforms.dayTexture.value.version + (czynna.cialo.uniforms.specularTexture?.value?.version ?? 0);
      if (mapa !== czynna.mapa) { czynna.mapa = mapa; rytm.wyczysc(); }
      // Po wczytaniu, skoku i zmianie zoomu okna nadrabiają od razu, w locie najwyżej jedno na klatkę.
      for (let n = 0; n < 2; n++) {
        const i = rytm.wybierz(u.lon, u.lat, u.oko.value, teraz);
        if (i < 0) break;
        const s = rytm.stan[i];
        for (const o of [okno.osie[i], okno.rob]) { o.E.value.copy(s.E); o.N.value.copy(s.N); o.Z.value.set(s.Z.x, s.Z.y, s.Z.z, s.G); }
        okno.nr.value = i;
        renderer.compute(czynna.jadro);
        renderer.compute(okno.swiatlo);
      }
      if (u.oko.value > 900) okno.osie[0].Z.value.w = 1e-9;   // wysoko bliskie okno stoi, a pasy płyną: czytamy samo dalekie
      const e = renderer.getDrawingBufferSize(u.ekranPx.value), w = Math.ceil(e.x * UDZIAL), hh = Math.ceil(e.y * UDZIAL);
      if (wynik.image.width !== w || wynik.image.height !== hh) { wynik.setSize(w, hh); wynik.needsUpdate = true; }
      pelne.value.set(w, hh, 0);
      // Regulator płynności podaje 0,4–1. Chmury schodzą łagodniej, bo prawie poziomy horyzont robi się przy grubym pikselu schodkami.
      const s = 0.5 + 0.5 * skala, b = u.buforPx.value.set(Math.ceil(w * s), Math.ceil(hh * s));
      ZASLONA.bufor.value.copy(b);
      marsz.count = kafli8(b.x, b.y);
      renderer.compute(marsz);
      if (mglaPotrzebna) renderer.compute(mgla);
      return true;
    }
  };

  /** `cialo` kula planety (`globusLadowania().cialo`): z jej uniformów scena bierze mapę, zegar pasów, jasność i zachód. */
  function dodajPlanete(id, { profil, R, cialo, przeplyw }) {
    const p = { id, R, cialo, przeplyw, profil: pelnyProfil(profil), dryf: new Vector3(),
      jadro: okno.wypiekPlanety({ przeplyw, mapa: cialo.uniforms.dayTexture.value, uniformy: cialo.uniforms, nazwa: id }) };
    planety.set(id, p);
    // Scena powstaje przed planetami, więc rozgrzewka kroku mogła już przejść. Pipeline wypieku ma powstać na ekranie ładowania.
    ogrzany?.compute(p.jadro);
    return p;
  }
  function wczytaj(id) {
    czynna = planety.get(id);
    u.R.value = czynna.R;
    ustawProfil(czynna.profil);
    rytm = rytmOkien(czynna.R);
    const g = czynna.cialo.uniforms;
    u.jasnosc.value = g.uBrightness.value * g.uSunIntensity.value;
    u.zachod.value.copy(g.uHazeBeta.value).multiplyScalar(g.uHazeStrength.value * 2.15 * czynna.profil.swiatlo.zachod);
  }
  /** Scena jest wspólna, więc planeta bez danych nie może zwolnić tej, nad którą leci gracz. */
  function zwolnij(id) {
    if (czynna && czynna.id !== id) return;
    czynna = null; kadr.visible = false; aktywny.value = ZASLONA.waga.value = 0;
    if (wynik.image.width > 1) { wynik.setSize(1, 1); wynik.needsUpdate = true; }
  }

  const oko = new Vector3(), q = new Quaternion();
  /**
   * `s` położenie kamery w osiach generatora [m] (`x`, `y`, `z`), `h` wysokość [m], `sun` Słońce w tych osiach, `kamera` lokalna (rzut, obrót),
   * `czas` gry [s], `dt`, `wagaSceny` 0–1 (1 nisko, 0 na orbicie), `okret` { odleglosc [m] } albo null.
   */
  function ustaw({ lon, lat, h, s, sun, kamera, czas, dt, wagaSceny, okret }) {
    teraz = czas;
    kadr.visible = !!czynna && wagaSceny > 0;
    aktywny.value = kadr.visible ? 1 : 0;
    waga.value = wagaSceny;
    ZASLONA.waga.value = kadr.visible ? wagaSceny : 0;
    if (!kadr.visible) return;
    u.oko.value = h * 0.001;
    u.lon = lon; u.lat = lat;
    u.Z.value.set(s.x, s.y, s.z).normalize();
    u.E.value.set(Math.sin(lon), 0, Math.cos(lon));
    u.N.value.crossVectors(u.Z.value, u.E.value);
    u.slonce.value.set(u.E.value.dot(sun), u.N.value.dot(sun), u.Z.value.dot(sun));
    okno.slonce.value.copy(sun);
    // Drobne włókna dochodzą dopiero przy zejściu: na wysokości przejścia obraz ma być tym samym rysunkiem co kula.
    okno.warp.value = 1 - Math.min(1, Math.max(0, (h - 400000) / 2000000));
    u.rzut.value.copy(kamera.projectionMatrixInverse);
    u.widok.value.copy(kamera.matrixWorld);
    u.piksel.value = 2 / (kamera.projectionMatrix.elements[5] * Math.max(1, u.buforPx.value.y));
    // Szum kłębów jedzie z wiatrem pod kamerą. Przesunięcia liczymy w double.
    const p = czynna, atm = p.przeplyw?.model;
    if (atm && dt > 0) {
      const f = 0.5 + lat / Math.PI, pasy = atm.segments, C = p.cialo.uniforms[atm.keys.clock].value;
      let i = 0;
      while (i < pasy.length - 1 && f * 180 - 90 > pasy[i].hi) i++;
      p.dryf.addScaledVector(u.E.value, pasy[i].omega * C.z * 2 * Math.PI * p.R * Math.cos(lat) * dt).addScaledVector(u.Z.value, 0.012 * dt);
    }
    oko.set(s.x, s.y, s.z).multiplyScalar(0.001).sub(p.dryf);
    const k = p.profil, okresy = [k.pokrywa.skale[0], k.pokrywa.skale[1], DROBNY, k.pietra[0].skala, k.pietra[1].skala];
    okresy.forEach((L, i) => u.fazy[i].value.set(ulamek(oko.x / L), ulamek(oko.y / L), ulamek(oko.z / L)));
    mglaPotrzebna = !!okret;
    if (okret) dalMgly.value = Math.max(16, okret.odleglosc * 0.0026);
  }

  /** Mgła na materiałach okrętów i efektów: `d` [km] od oka. Zwraca vec4(barwa, przepuszczalność). */
  const mglaOkretu = d => {
    const c = zm('vec4', texture3D(objetosc, vec3(screenUV, sqrt(clamp(d.div(dalMgly), 0, 1)))).level(0));
    return zm('vec4', mix(vec4(0, 0, 0, 1), c, clamp(d.div(dalMgly.mul(0.25 / (MD * MD))), 0, 1)));
  };

  return { scena, kadr, krok, ustaw, dodajPlanete, wczytaj, zwolnij, uniformy: u, aktywny, mglaOkretu, dalMgly,
    tekstury: [wynik, objetosc, szum.tex, ...okno.tekstury], ustawSkale(x) { skala = Math.min(1, Math.max(0.4, x)); }, skala: () => skala,
    /** Narzędzia: inny profil na tej samej planecie bez zmiany grafu. */
    ustawProfil(profil) { if (czynna) { czynna.profil = pelnyProfil(profil); wczytaj(czynna.id); } }, profil: () => czynna?.profil,
    jadra: { marsz, mgla, swiatlo: okno.swiatlo, szum: szum.jadro, okna: () => [...planety.values()].map(p => p.jadro) } };
}
export { BOK_OKNA };
