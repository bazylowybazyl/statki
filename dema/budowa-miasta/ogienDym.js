// OGIEŃ — wspólny dym: słupy nad płonącym lasem (`ladowanie-cytadeli/ogienLasu.js`) i nad budynkami (`ogienMiasta.js`).
//
// Słup to płat zwrócony do oka, pocięty w poprzek na `PASOW` odcinków. Procesor liczy bez stanu, z samego wieku dymu, `PIERSCIENI` miejsc na jego
// drodze: w górę, a potem z wiatrem. Piksel bierze gładką średnią z miejsc leżących przy jego odcinku i wie, jak daleko od osi i w którym kawałku
// dymu jest, więc słup może się wyginać i rozszerzać bez zagięć, z każdej strony kamery. Obraz kłębów (`scripts/blender/ogien/dym.py`) jest do dymu przyklejony: miejsce na obrazie wynika z chwili,
// w której dany dym powstał, więc kłęby wznoszą się razem z nim. Gdy słup się rozszerza i zwalnia, przenikają w nie kłęby dwa razy większe.
// Pauza, 3× i przewijanie działają same, a dym wisi jeszcze długo po zgaszeniu ognia.
import * as THREE from 'three/webgpu';
import { Discard, Fn, If, Loop, abs, cameraProjectionMatrix, clamp, dot, exp, exp2, float, floor, fract, int, instanceIndex, length, log, log2, max, min, mix, modelViewMatrix, normalize, positionGeometry, smoothstep, step, storage, texture, uniform, varyingProperty, vec2, vec3, vec4 } from 'three/tsl';

const odw = x => float(1).sub(x);
const zm = (typ, w) => { const z = typ(0).toVar(); z.assign(w); return z; };
/** Miejsc na drodze dymu, liczb w jednym miejscu, odcinków płata. */
const PIERSCIENI = 14, POL = 8, PASOW = 8, KROKOW = 28;
/** Miejsca bliżej płaszczyzny oka niż tyle metrów się nie liczą. */
const PRZED_OKIEM = 3;
/** Blask ognia na spodzie dymu. */
const OGIEN = [1, 0.36, 0.09];
const los = i => { const x = Math.sin(i * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };

const wieki = new Float64Array(PIERSCIENI), droga = new Float64Array(KROKOW + 1);
/**
 * Wiek dymu [s] w kolejnych miejscach jego drogi, co tyle samo PROMIENI słupa. Dym rusza szybko i wąsko, więc przy stałych odstępach czasu nad
 * wąską wieżą zostawały między miejscami przerwy i słup rozpadał się na kule.
 */
function rozstaw(r0, wzlot, zycie, wznosi, rosnie, v, bok = 0) {
  let razem = 0;
  for (let k = 0; k < KROKOW; k++) {
    const a = zycie * ((k + 0.5) / KROKOW) ** 2, zostalo = Math.exp(-a / wznosi), h = wzlot * (1 - zostalo), vz = wzlot / wznosi * zostalo, vx = v * (0.34 + 0.66 * Math.min(1, h / (wzlot * 0.8)));
    // Słup, który schodzi się z innymi, idzie jeszcze w bok: `bok` metrów na całej wysokości.
    const u = bok ? Math.max(0, Math.min(1, (h / wzlot - 0.12) / 0.83)) : 0, vb = bok * 6 * u * (1 - u) * vz / (wzlot * 0.83);
    droga[k + 1] = razem += Math.sqrt(vz * vz + vx * vx + vb * vb) * zycie * (2 * k + 1) / (KROKOW * KROKOW) / (0.8 * r0 + rosnie * h + 0.3 * a);
  }
  for (let i = 1, k = 0; i < PIERSCIENI - 1; i++) {
    const cel = razem * i / (PIERSCIENI - 1);
    while (droga[k + 1] < cel) k++;
    const u = (cel - droga[k]) / (droga[k + 1] - droga[k]), a = k / KROKOW, b = (k + 1) / KROKOW;
    wieki[i] = zycie * (a * a + (b * b - a * a) * u);
  }
  wieki[PIERSCIENI - 1] = zycie;
}

/** Uniformy dymu: `slonce` — kierunek w scenie, `barwa` — światło Słońca albo księżyca, `niebo` — światło rozproszone. */
export function uniformyDymu() {
  return { slonce: uniform(new THREE.Vector3(0, 0, 1)), barwa: uniform(new THREE.Vector3(1.17, 0.99, 0.77)), niebo: uniform(new THREE.Vector3(0.191, 0.242, 0.319)) };
}

/** Światło dymu: w pełnym Słońcu, przy samym horyzoncie i od nieba. `noca` — ile światła księżyca bierze dym wobec gruntu. */
const SWIATLO_DYMU = { slonce: [1.43, 1.2, 0.94], nisko: [0.7, 0.32, 0.13], niebo: [0.191, 0.242, 0.319], noca: 0.26 };
/**
 * Światło dymu o tej porze doby: `z` — wysokość Słońca albo księżyca [sinus kąta], `noc` — mnożnik nocy (Vector3), `mgla` — [r, g, b, gęstość na metr].
 * O zmierzchu dym jest ciepły i gaśnie razem ze Słońcem. Nocą jest ciemniejszy od nieba: widać go od żaru, a nie od księżyca.
 */
export function oswietlDym(d, u, z, noc, mgla) {
  const S = SWIATLO_DYMU, ciemno = plynnie(0.95, 0.35, noc.x), nisko = plynnie(0.34, 0.04, z) * (1 - ciemno), moc = plynnie(-0.08, 0.1, z) * (1 + (S.noca - 1) * ciemno);
  const n = [noc.x, noc.y, noc.z], b = i => (S.slonce[i] + (S.nisko[i] - S.slonce[i]) * nisko) * moc * n[i], t = i => S.niebo[i] * n[i] * (1 - 0.62 * nisko) * (1 + (S.noca - 1) * ciemno);
  d.barwa.value.set(b(0), b(1), b(2)); d.niebo.value.set(t(0), t(1), t(2));
  // Nocą powietrze między okiem a dymem też świeci słabiej niż w dzień.
  const m = 1 - 0.74 * ciemno; u.mgla.value.set(mgla[0] * n[0] * m, mgla[1] * n[1] * m, mgla[2] * n[2] * m, mgla[3]);
}

/** Płat z `PASOW` prostokątów: x — strona (−1, 1), y — dolny albo górny brzeg (0, 1), z — numer odcinka. */
function platDymu() {
  const g = new THREE.InstancedBufferGeometry(), p = [], i = [];
  for (let k = 0; k < PASOW; k++) { const a = 4 * k; p.push(-1, 0, k, 1, 0, k, 1, 1, k, -1, 1, k); i.push(a, a + 1, a + 2, a, a + 2, a + 3); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(i); g.instanceCount = 0;
  return g;
}

/**
 * Pula słupów: jeden rysunek na wszystkie. `ile` — najwięcej słupów naraz, `u` — uniformy ognia (`uniformyOgnia`), `d` — `uniformyDymu`.
 * W klatce: `zacznij()`, `slup(…)` dla każdego źródła i `zakoncz(oko)`, który układa słupy od najdalszego.
 */
export function utworzDymy(atlas, ile, u, d, nazwa = 'dym') {
  const { tekstura, opis } = atlas, W1 = PIERSCIENI * POL, dane = new Float32Array(ile * W1), surowe = new Float32Array(ile * W1), dal = new Float32Array(ile), kolej = [];
  tekstura.wrapT = THREE.RepeatWrapping;
  const atrybut = new THREE.StorageBufferAttribute(dane, 4), W = storage(atrybut, 'vec4', ile * PIERSCIENI * 2).toReadOnly().setName('slupyDymu');
  // Miejsce na drodze dymu: 0: środek, promień | 1: gęstość, jasność, wiek 0…1, miejsce na obrazie.
  // Stałe słupa: ziarno, klatka pętli, blask ognia, postrzępienie.
  const vKadr = varyingProperty('vec3', 'vDymKadr'), vStale = varyingProperty('vec4', 'vDymStale'), vSlonce = varyingProperty('vec4', 'vDymSlonce'), vOs = varyingProperty('vec3', 'vDymOs'), vZakres = varyingProperty('vec2', 'vDymZakres'), vGora = varyingProperty('vec3', 'vDymGora');
  const stale = storage(new THREE.StorageBufferAttribute(new Float32Array(ile * 4), 4), 'vec4', ile).toReadOnly().setName('staleDymu'), staleA = stale.value;
  const wWidoku = v => modelViewMatrix.mul(vec4(v, 0)).xyz;
  const m = new THREE.NodeMaterial();
  m.name = 'Ogień — ' + nazwa; m.transparent = true; m.depthWrite = false; m.fog = false; m.lights = false; m.toneMapped = false; m.side = THREE.DoubleSide; m.forceSinglePass = true;
  m.blending = THREE.CustomBlending; m.blendEquation = THREE.AddEquation; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor; m.premultipliedAlpha = false;
  m.vertexNode = Fn(() => {
    const slup = int(instanceIndex).toVar(), od = slup.mul(PIERSCIENI * 2).toVar(), K = i => modelViewMatrix.mul(vec4(W.element(od.add(int(i).mul(2))).xyz, 1)).xyz;
    // Kadr słupa: płat w płaszczyźnie obrazu wzdłuż kierunku od nasady do końca. Wszystko w tangensach kąta od osi kamery.
    const A = zm(vec3, K(0)), B = zm(vec3, K(PIERSCIENI - 1)), widac = q => step(PRZED_OKIEM, q.z.negate()), kat = q => q.xy.div(max(q.z.negate(), 0.05)), a = zm(vec2, kat(A).mul(widac(A))), ab = zm(vec2, kat(B).sub(a)), dl = zm(float, length(ab));
    const koniecR = W.element(od.add((PIERSCIENI - 1) * 2)).w.div(max(B.z.negate(), 0.05)), T = zm(vec2, normalize(mix(vec2(0, 1), ab.div(max(dl, 1e-5)), smoothstep(0.35, 1.1, dl.div(koniecR)).mul(widac(A)).mul(widac(B))).add(vec2(1e-3, 0)))), N = zm(vec2, vec2(T.y, T.x.negate()));
    const wokol = fn => Loop({ start: int(0), end: int(PIERSCIENI), type: 'int', condition: '<', name: 'k' }, ({ k }) => {
      const q = zm(vec4, W.element(od.add(k.mul(2)))), c = zm(vec3, modelViewMatrix.mul(vec4(q.xyz, 1)).xyz), g = zm(float, max(c.z.negate(), 0.05)), p = zm(vec2, c.xy.div(g).sub(a));
      // Miejsca za okiem nie liczą się wcale, więc słup, przez który gracz przelatuje, znika po kawałku.
      If(widac(c), () => { fn(k, zm(vec3, vec3(dot(p, N), dot(p, T), q.w.div(g))), c.z); });
    });
    const dol = zm(float, 1e5), gora = zm(float, -1e5), zasieg = opis.polowa * 1.02;
    wokol((k, w) => { dol.assign(min(dol, w.y.sub(w.z.mul(zasieg)))); gora.assign(max(gora, w.y.add(w.z.mul(zasieg)))); });
    // Brzeg odcinka obejmuje szerokość obu sąsiednich, więc odcinki mają wspólne rogi i nie zostaje między nimi szpara. Piksel odcinka liczy tylko te
    // miejsca, które leżą nie dalej niż dwa promienie od niego: dalsze i tak nic nie ważą.
    const pas = positionGeometry.z, brzeg = pas.add(positionGeometry.y), krok = zm(float, gora.sub(dol).div(PASOW)), y = zm(float, dol.add(brzeg.mul(krok))), y0 = dol.add(pas.mul(krok)), lewo = zm(float, 1e5), prawo = zm(float, -1e5), od1 = zm(float, 99), do1 = zm(float, -1), gleb = zm(float, 0), waga = zm(float, 1e-9);
    wokol((k, w, z) => {
      const przy = zm(float, step(y.sub(krok), w.y.add(w.z.mul(zasieg))).mul(step(w.y.sub(w.z.mul(zasieg)), y.add(krok)))), bierze = zm(float, step(y0, w.y.add(w.z.mul(2.1))).mul(step(w.y.sub(w.z.mul(2.1)), y0.add(krok)))), nr = k.toFloat(), d = zm(float, y.sub(w.y).div(w.z));
      lewo.assign(min(lewo, mix(1e5, w.x.sub(w.z.mul(zasieg)), przy))); prawo.assign(max(prawo, mix(-1e5, w.x.add(w.z.mul(zasieg)), przy)));
      od1.assign(min(od1, mix(99, nr, bierze))); do1.assign(max(do1, mix(-1, nr, bierze)));
      const wz = zm(float, exp(d.mul(d).mul(-1.6))); gleb.addAssign(z.mul(wz)); waga.addAssign(wz);
    });
    // Brzeg, przy którym nic nie ma, zwęża się do osi, zamiast rozciągać trójkąt przez cały kadr.
    const saMiejsca = zm(float, step(lewo, prawo)); lewo.assign(mix(0, lewo, saMiejsca)); prawo.assign(mix(0, prawo, saMiejsca));
    const jest = step(od1, do1), p = zm(vec2, a.add(N.mul(mix(lewo, prawo, positionGeometry.x.mul(0.5).add(0.5)))).add(T.mul(y)));
    // Głębia idzie za dymem, więc budynki przed słupem zasłaniają go, a za nim nie.
    const miejsce = zm(vec3, vec3(p, -1).mul(max(gleb.div(waga).negate(), 0.3)));
    // Z miejsca w przestrzeni piksel odtworzy swój kąt dokładnie, mimo różnej głębi rogów.
    vKadr.assign(miejsce); vOs.assign(vec3(T, step(B.z, A.z).mul(2).sub(1))); vZakres.assign(vec2(od1, do1)); vStale.assign(stale.element(slup)); vGora.assign(normalize(wWidoku(vec3(0, 0, 1))));
    vSlonce.assign(vec4(normalize(wWidoku(d.slonce)), float(slup)));
    return cameraProjectionMatrix.mul(vec4(miejsce, 1)).mul(jest);
  })();
  m.fragmentNode = Fn(() => {
    const od = int(vSlonce.w.add(0.5)).mul(PIERSCIENI * 2).toVar(), p = zm(vec2, vKadr.xy.div(vKadr.z.negate())), K = opis.klatek, naPromien = opis.klatka[0] / (2 * opis.polowa);
    // Ile teksli obrazu mieści piksel przy promieniu 1; pochodne przed pętlą, bo w niej już nie wolno.
    const px = zm(float, max(length(p.dFdx()), length(p.dFdy())).mul(naPromien * 1.2));
    const lustro = step(0.5, fract(vStale.x.mul(13.7))).mul(-2).add(1), kl = zm(float, fract(vStale.y).mul(K)), a = zm(float, floor(kl)), b = zm(float, a.add(1).mod(K)), miedzy = zm(float, fract(kl));
    /** Kawałek obrazu `n` razy podwojonych kłębów: `x` — w poprzek [promienie], `s` — miejsce na obrazie. */
    const kleby = (x, s, n, mip) => {
      const v = s.mul(exp2(n.negate())).add(n.mul(2.37)).div(-opis.dlugosc), brzeg = 1 / opis.klatka[0], ux = clamp(x.mul(lustro).div(2 * opis.polowa).add(0.5), brzeg, 1 - brzeg);
      const czyt = k => texture(tekstura, vec2(k.add(ux).div(K), v)).level(mip);
      return mix(czyt(a), czyt(b), miedzy);
    };
    // Piksel idzie po miejscach na drodze dymu od bliższego końca. Każde miejsce ma swój kawałek obrazu, przyklejony do dymu i zwrócony wzdłuż słupa, a waży tym
    // więcej, im bliżej niego leży piksel i im mniej zasłaniają je miejsca bliższe oka. Gdy słup widać z boku, sąsiednie kawałki pokazują to samo i obraz jest
    // ostry, a gdy dym leci na oko, bliższe kłęby zasłaniają dalsze. AGENT: uśrednianie samych współrzędnych robiło z tego smugi i pierścienie.
    const suma = zm(float, 1e-9), gest = zm(float, 0), jasne = zm(float, 0), wiek = zm(float, 0), dalej = zm(float, 0), naj = zm(float, 99), odNasady = zm(float, 1), swiatlo = zm(float, 1), wKadrze = zm(vec2, vec2(0)), kierY = zm(float, 0), otwarte = zm(float, 0), kryw = zm(float, 0);
    const k0 = int(vZakres.x.add(0.5)).toVar(), kn = int(vZakres.y.add(0.5)).toVar(), zwrot = zm(float, step(0, vOs.z).mul(2).sub(1)), krokK = int(zwrot).toVar(), pierw = int(mix(vZakres.y, vZakres.x, step(0, vOs.z)).add(0.5)).toVar();
    const wKadr = i => { const q = W.element(od.add(i.mul(2))).toVar(), v = modelViewMatrix.mul(vec4(q.xyz, 1)).xyz.toVar(), g = max(v.z.negate(), 0.05).toVar(); return vec4(v.xy.div(g), q.w.div(g), g); }, dymu = i => W.element(od.add(i.mul(2)).add(1)), numer = i => max(min(i, int(PIERSCIENI - 1)), int(0));
    const Cp = zm(vec4, wKadr(numer(pierw.sub(krokK)))), C = zm(vec4, wKadr(pierw)), Cn = zm(vec4, wKadr(numer(pierw.add(krokK)))), sp = zm(float, dymu(numer(pierw.sub(krokK))).w), B = zm(vec4, dymu(pierw)), Bn = zm(vec4, dymu(numer(pierw.add(krokK))));
    Loop({ start: int(0), end: kn.sub(k0).add(1), type: 'int', condition: '<', name: 'i' }, ({ i }) => {
      const R = zm(float, C.z), d1 = zm(vec2, p.sub(C.xy).div(R)), r2 = zm(float, dot(d1, d1));
      // Dalej niż 2,1 promienia miejsce nic nie daje, nawet na brzegu swojego odcinka.
      If(r2.lessThan(4.6).and(C.w.greaterThan(PRZED_OKIEM)), () => {
        const en = zm(vec2, Cn.xy.sub(C.xy).div(R)), ep = zm(vec2, Cp.xy.sub(C.xy).div(R));
        // Jak daleko od osi słupa: połowa odcinka do każdego sąsiada należy do tego miejsca, więc brzeg słupa jest równy, a nie z koralików.
        const doOdcinka = e => { const q = d1.sub(e.mul(clamp(dot(d1, e).div(max(dot(e, e), 1e-9)), 0, 0.5))); return dot(q, q); };
        naj.assign(min(naj, min(doOdcinka(en), doOdcinka(ep))));
        const dymTu = zm(float, B.x), waga = zm(float, max(swiatlo.mul(exp(r2.mul(-3.2))).mul(dymTu.add(0.06)).sub(suma.mul(0.05)), 0));
        const Yn = zm(float, length(en)), Yp = zm(float, length(ep)), bieg = zm(vec2, en.sub(ep).mul(zwrot)), dl = zm(float, max(length(bieg), 1e-6)), prosto = zm(float, smoothstep(0.25, 0.9, dl)), t = zm(vec2, normalize(mix(vOs.xy, bieg.div(dl), prosto).add(vec2(1e-3, 0)))), y = zm(float, dot(d1, t));
        odNasady.assign(mix(odNasady, y, step(B.z, 1e-5)));
        swiatlo.mulAssign(odw(min(dymTu, 1).mul(0.97).mul(smoothstep(0.15, 0.7, Cn.w.sub(C.w).div(R.mul(C.w)))).mul(odw(smoothstep(0.45, 1.1, r2.sqrt())))));
        If(waga.greaterThan(0).and(r2.lessThan(2.6)), () => {
          // Miejsce na obrazie i szerokość słupa zmieniają się liniowo aż do sąsiada po tej stronie, więc sąsiednie kawałki schodzą się w połowie drogi.
          const doN = zm(float, step(0, y.mul(zwrot))), Y = zm(float, max(mix(Yp, Yn, doN), 1e-4)), jest = prosto.mul(step(2e-4, Y)).toVar(), srednio = zm(float, clamp(abs(Bn.w.sub(sp)).div(max(Yn.add(Yp), 1e-4)), 0.7, 512));
          const nach = zm(float, mix(srednio, clamp(abs(mix(sp, Bn.w, doN).sub(B.w)).div(Y), srednio.mul(0.7), srednio.mul(1.4)), jest)), x = zm(float, d1.x.mul(t.y).sub(d1.y.mul(t.x)).div(mix(1, mix(Cp.z, Cn.z, doN).div(R), clamp(abs(y).div(Y), 0, 1).mul(jest))));
          If(abs(x).lessThan(opis.polowa), () => {
            const s = zm(float, B.w.add(y.mul(nach))), okt = zm(float, log2(max(srednio, 1))), n0 = zm(float, floor(okt)), w = zm(float, smoothstep(0.3, 0.7, fract(okt))), mip = zm(float, clamp(log2(max(px.div(R), 1)), 0, 6)), q = vec4(0).toVar(); q.assign(vec4(0));
            If(w.lessThan(0.995), () => { q.assign(kleby(x, s, n0, mip)); });
            If(w.greaterThan(0.005), () => { q.assign(mix(q, kleby(x, s, n0.add(1), mip), w)); });
            const kier = zm(vec2, q.xy.sub(0.5).mul(vec2(lustro, 1)));
            wKadrze.addAssign(vec2(t.y, t.x.negate()).mul(kier.x).add(t.mul(kier.y)).mul(waga)); kierY.addAssign(kier.y.mul(waga)); otwarte.addAssign(q.z.mul(waga)); kryw.addAssign(q.a.mul(waga));
          });
        });
        suma.addAssign(waga); gest.addAssign(dymTu.mul(waga)); jasne.addAssign(B.y.mul(waga)); wiek.addAssign(B.z.mul(waga)); dalej.addAssign(C.w.mul(waga));
      });
      Cp.assign(C); sp.assign(B.w); C.assign(Cn); B.assign(Bn);
      const n = numer(pierw.add(krokK.mul(i.add(2)))).toVar(); Cn.assign(wKadr(n)); Bn.assign(dymu(n));
    });
    gest.divAssign(suma); jasne.divAssign(suma); wiek.divAssign(suma); dalej.divAssign(suma); wKadrze.divAssign(suma); kierY.divAssign(suma); otwarte.divAssign(suma); kryw.divAssign(suma);
    // Poza słupem i za jego końcami nie ma nic, a nasada wyłania się miękko, zanim prostokąt zetnie ziemia.
    const koniec = zm(float, odw(smoothstep(0.82, 1.17, naj.sqrt())).mul(smoothstep(-0.55, 0.5, odNasady)));
    Discard(koniec.lessThan(0.004));
    // Stary dym rozrywa się od brzegów. Gęstość działa jak grubość warstwy, więc rzadki słup prześwituje najpierw na brzegach.
    const rwie = zm(float, vStale.w.mul(smoothstep(0.05, 1, wiek))), prog = zm(float, rwie.mul(0.5)), pelne = zm(float, smoothstep(prog, prog.add(mix(0.8, 0.45, rwie)), kryw).mul(koniec));
    // Tuż przy oku dym się rozstępuje: gracz nie wlatuje w szarą ścianę.
    const kryje = zm(float, odw(exp(log(odw(pelne.mul(0.985))).mul(gest).mul(smoothstep(15, 95, dalej)))));
    Discard(kryje.lessThan(0.004));
    const padanie = zm(float, clamp(otwarte.mul(0.75).add(dot(wKadrze, vSlonce.xy).mul(1.5)).add(otwarte.sub(0.35).mul(vSlonce.z).mul(0.5)), 0, 1.5));
    const odNieba = otwarte.mul(clamp(dot(wKadrze, vGora.xy).mul(1.2).add(0.85), 0.2, 1.4)), odOgnia = zm(float, clamp(float(0.42).sub(kierY), 0, 1)), blask = vStale.z.mul(exp(wiek.mul(-21)));
    const albedo = mix(vec3(0.07, 0.06, 0.053), vec3(0.56, 0.545, 0.53), jasne);
    const barwa = albedo.mul(d.barwa.mul(padanie).add(d.niebo.mul(odNieba).mul(1.4))).add(vec3(...OGIEN).mul(odOgnia.mul(odOgnia).mul(blask).mul(mix(2.3, 0.55, u.dzien))).mul(u.moc)), mgla = exp(dalej.negate().mul(u.mgla.w));
    return vec4(mix(u.mgla.xyz, barwa, mgla).mul(kryje), kryje);
  })();
  const mesh = new THREE.Mesh(platDymu(), m);
  mesh.name = m.name; mesh.frustumCulled = false; mesh.visible = false;
  const surStale = new Float32Array(ile * 4), okoD = uniform(new THREE.Vector3()), odD = uniform(new THREE.Vector3()), ileD = uniform(0, 'int');
  let n = 0;
  /**
   * Ile światła z miejsca `p` (osie siatki ognia) dochodzi do oka przez słupy: 1 — nic nie zasłania. Płomienie rysują się po dymie, więc bez tego ogień
   * zza słupa świeci na nim jak krople w powietrzu. Do wierzchołka albo kernela. `odD` — gdzie w osiach ognia stoi siatka dymu.
   */
  const przezDym = p => {
    const swiatlo = zm(float, 1), d = zm(vec3, p.sub(odD).sub(okoD)), dal = zm(float, max(length(d), 1)); d.divAssign(dal);
    Loop({ start: int(0), end: ileD, type: 'int', condition: '<', name: 'slupD' }, ({ slupD }) => {
      const naj = zm(float, 0), od = slupD.mul(PIERSCIENI * 2).toVar();
      Loop({ start: int(0), end: int(PIERSCIENI), type: 'int', condition: '<', name: 'm' }, ({ m: k }) => {
        const A = zm(vec4, W.element(od.add(k.mul(2)))), c = zm(vec3, A.xyz.sub(okoD)), wzdluz = zm(float, dot(c, d)), bok = zm(float, length(c.sub(d.mul(wzdluz))).div(A.w));
        naj.assign(max(naj, W.element(od.add(k.mul(2)).add(1)).x.mul(odw(smoothstep(0.45, 1.15, bok))).mul(smoothstep(-0.4, 0.45, dal.sub(wzdluz).div(A.w))).mul(smoothstep(15, 95, wzdluz))));
      });
      swiatlo.mulAssign(odw(min(naj, 1).mul(0.93)));
    });
    return swiatlo;
  };
  return {
    mesh, ile, przezDym, odD: odD.value, get liczba() { return n; },
    /** Do testów i narzędzi: miejsca na drodze dymu (`PIERSCIENI` × 8 liczb na słup) i stałe słupów. */
    dane, stale: staleA.array, PIERSCIENI,
    zacznij() { n = 0; },
    /**
     * Słup nad źródłem (x, y, z): `r0` — promień u nasady [m], `wzlot` — jak wysoko dochodzi [m], `zycie` — jak długo dym wisi [s], `wznosi` — czas wznoszenia [s],
     * `rosnie` — przyrost promienia na metr wysokości, `wiatr` — { x, y } [m/s], `t` — czas [s], `nr` — ziarno źródła, `sila(wiek)` — siła ognia 0…1 w chwili, w której
     * ten dym powstał, `gestosc`, `jasny(u01, sila)`, `blask` 0…1 — światło ognia u nasady, `postrzep` — jak bardzo rwą się brzegi na końcu,
     * `zbiega` — { x, y, ile } albo null: ku górze słup schodzi się do punktu niesionego tym samym wiatrem, więc kilka słupów łączy się w jeden pióropusz,
     * `rzednieOd` — od jakiej części życia 0…1 dym się rozwiewa,
     * `bieg` — ile promieni nasady na sekundę robi świeży dym. Musi być stały dla źródła, także gdy ogień rośnie: mnoży czas gry, więc każda zmiana przesuwa cały obraz.
     */
    slup({ x, y, z, r0, wzlot, zycie, wznosi = 13, rosnie = 0.2, wiatr, t, nr, sila, gestosc = 1, jasny, blask = 0, postrzep = 1, faluje = 0.05, zbiega = null, rzednieOd = 0.45, bieg = wzlot / wznosi / r0 }) {
      if (n >= ile) return;
      const l1 = los(nr * 3 + 1), l2 = los(nr * 5 + 2), okres = opis.dlugosc * 256 / bieg, tm = (t % okres + okres) % okres, o0 = n * W1;
      let jest = 0;
      rozstaw(r0, wzlot, zycie, wznosi, rosnie, Math.sqrt(wiatr.x * wiatr.x + wiatr.y * wiatr.y), zbiega ? zbiega.ile * Math.sqrt((zbiega.x - x) ** 2 + (zbiega.y - y) ** 2) : 0);
      for (let i = 0; i < PIERSCIENI; i++) {
        const a = wieki[i], u01 = a / zycie, e = t - a, S = sila(a), h = wzlot * (1 - Math.exp(-a / wznosi)), niesie = a * (0.34 + 0.66 * Math.min(1, h / (wzlot * 0.8))), o = o0 + i * POL;
        // Boczne falowanie należy do dymu, nie do miejsca: fala idzie w górę razem z nim.
        const f1 = Math.sin(e * 0.31 + l1 * 40) + 0.5 * Math.sin(e * 0.83 + l2 * 70), f2 = Math.cos(e * 0.27 + l2 * 50) + 0.5 * Math.sin(e * 0.71 + l1 * 90), fala = faluje * h + 0.12 * r0 * u01;
        const w = zbiega ? zbiega.ile * plynnie(0.12, 0.95, h / wzlot) : 0, x0 = zbiega ? x + (zbiega.x - x) * w : x, y0 = zbiega ? y + (zbiega.y - y) * w : y;
        surowe[o] = x0 + wiatr.x * niesie + f1 * fala; surowe[o + 1] = y0 + wiatr.y * niesie + f2 * fala; surowe[o + 2] = z + h; surowe[o + 3] = r0 * (0.6 + 0.4 * S) + rosnie * h + 0.3 * a;
        const k = gestosc * S * Math.min(1, 0.15 + a * bieg * 0.75) * (1 - plynnie(rzednieOd, 1, u01)); if (k > jest) jest = k;
        surowe[o + 4] = k; surowe[o + 5] = jasny(u01, S); surowe[o + 6] = u01; surowe[o + 7] = (a - tm) * bieg;
      }
      if (jest < 0.006) return;
      const o = n++ * 4;
      surStale[o] = l1; surStale[o + 1] = (t * 0.11 + l2) % 1 + 1; surStale[o + 2] = blask; surStale[o + 3] = postrzep;
    },
    /** `ox, oy, oz` — oko w osiach siatki dymu. */
    zakoncz(ox, oy, oz) {
      kolej.length = 0; okoD.value.set(ox, oy, oz); ileD.value = n;
      for (let i = 0; i < n; i++) { const o = i * W1 + 6 * POL, a = surowe[o] - ox, b = surowe[o + 1] - oy, c = surowe[o + 2] - oz; dal[i] = a * a + b * b + c * c; kolej.push(i); }
      // Słupów jest kilkadziesiąt, więc zwykłe wstawianie jest najtańsze.
      for (let i = 1; i < n; i++) { const q = kolej[i], v = dal[q]; let k = i - 1; for (; k >= 0 && dal[kolej[k]] < v; k--) kolej[k + 1] = kolej[k]; kolej[k + 1] = q; }
      for (let i = 0; i < n; i++) { const od = kolej[i] * W1, dok = i * W1; for (let k = 0; k < W1; k++) dane[dok + k] = surowe[od + k]; for (let k = 0; k < 4; k++) staleA.array[4 * i + k] = surStale[4 * kolej[i] + k]; }
      mesh.geometry.instanceCount = n; mesh.visible = n > 0;
      if (n) { atrybut.clearUpdateRanges(); atrybut.addUpdateRange(0, n * W1); atrybut.needsUpdate = true; staleA.clearUpdateRanges(); staleA.addUpdateRange(0, n * 4); staleA.needsUpdate = true; }
    },
    zgas() { n = ileD.value = 0; mesh.geometry.instanceCount = 0; mesh.visible = false; }
  };
}
function plynnie(a, b, x) { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); }
