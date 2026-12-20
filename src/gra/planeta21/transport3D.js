// Wypiek pokrywa tylko tor przelotu. Trzyma odległość od osi i kierunek
// przenoszenia kropel. Gęstość i zawirowania brzegu liczymy w próbce.
// Pierwsze warstwy tekstury zawierają adresy kafli, reszta ich przekroje.
// Sąsiednie kafle mają wspólną próbkę brzegową do interpolacji trójliniowej.
import { HalfFloatType, LinearFilter, Storage3DTexture, StorageBufferAttribute } from 'three/webgpu';
import {
  Fn, If, Loop, clamp, cross, dot, float, instanceIndex, int, ivec3, max, storage,
  texture3D, textureStore, uniform, vec3, vec4
} from 'three/tsl';
import { zbierzZakres } from '../../3d/zakresyWysylki.js';
import { cloudNoiseTexture } from '../../3d/planetGen/planetGenNoise3D.js';
import { transportKropel } from '../../../dema/planeta-seamless/poleChmur.js';
import { BOK, PION, KAFEL, DOL, PULA, WEZLY, WEKTORY, poleSladu } from './poleSladu.js';

const RZAD = BOK / WEZLY, GLEBIA = PION + PULA / (RZAD*RZAD) * WEZLY;
const wymiar = () => vec3(BOK,BOK,GLEBIA);
const baza = () => vec3(BOK/2,BOK/2,DOL);
const indeks = (i,w) => ivec3(i.mod(w),i.div(w).mod(w),i.div(w*w)).toVar();

export function transport3D(E,N,Z) {
  const pole = poleSladu();
  const mapa = new Storage3DTexture(BOK,BOK,GLEBIA);
  mapa.name = 'Atlas — transport chmur';
  mapa.type = HalfFloatType;
  mapa.generateMipmaps = false;
  mapa.minFilter = mapa.magFilter = LinearFilter;
  const szum = cloudNoiseTexture(), czas = uniform(0);
  const a = new StorageBufferAttribute(pole.ksztalt, 4), b = new StorageBufferAttribute(pole.spis, 1);
  const przekroje = storage(a, 'vec4', a.count).toReadOnly();
  const spis = storage(b, 'uint', b.count).toReadOnly();
  const zeruj = Fn(() => {
    textureStore(mapa, indeks(instanceIndex,BOK), vec4(0));
  })().compute(BOK*BOK*PION, [128]).setName('atlasAdresySladu');

  const ruch = Fn(() => {
    const k = instanceIndex.div(WEZLY**3).toVar();
    const id = instanceIndex.mod(WEZLY**3).toVar();
    const lok = indeks(id, WEZLY);
    const start = indeks(k, RZAD).mul(WEZLY).add(ivec3(0,0,PION)).toVar();
    const nag = k.mul(4).toVar();
    const kafel = ivec3(spis.element(nag),spis.element(nag.add(1)),spis.element(nag.add(2))).toVar();
    If(id.equal(0), () => { textureStore(mapa, kafel, vec4(vec3(start),1)); });
    const lista = spis.element(nag.add(3)).toVar();
    const p = vec3(kafel).sub(baza()).mul(WEZLY-1).add(vec3(lok)).mul(KAFEL/1000/(WEZLY-1)).toVar();
    // W miejscu przecięcia tras najgłębsza część tunelu wygrywa z wałem
    // drugiego. Sumowanie wałów zamykałoby prześwit na każdym łączeniu.
    const s = float(5.5).toVar(), r = vec3(0).toVar();
    Loop(int(spis.element(lista)), ({ i }) => {
      const o = spis.element(lista.add(1).add(i)).toVar();
      const A = przekroje.element(o).toVar(), D = przekroje.element(o.add(1)).toVar();
      const T = przekroje.element(o.add(2)).toVar();
      const X = przekroje.element(o.add(3)).toVar(), Y = przekroje.element(o.add(4)).toVar();
      const U = przekroje.element(o.add(5)).toVar();
      const q = p.sub(A.xyz).toVar();
      const t = clamp(dot(q,T.xyz),0,1).toVar();
      const v = q.sub(D.xyz.mul(t)).toVar();
      const promien = max(vec3(0.001),vec3(A.w,D.w,T.w).add(vec3(X.w,Y.w,U.w).mul(t)));
      const l = vec3(dot(v,X.xyz),dot(v,Y.xyz),dot(v,U.xyz)).div(promien).toVar();
      const d = dot(l,l).toVar();
      If(d.lessThan(s), () => { s.assign(d); r.assign(v); });
    });
    const wynik = vec4(0,0,0,2.4).toVar();
    If(s.lessThan(5.5), () => {
      // Duże wiry są przywiązane do przekroju strugi. Na całym
      // promieniu od osi mają tę samą fazę, więc nie zamykają rdzenia.
      const kier = r.div(max(0.001,r.length())).toVar();
      const uv = p.sub(r).mul(0.096).add(kier.mul(0.24)).add(vec3(0.003,-0.002,0.004).mul(czas)).toVar();
      const wir = texture3D(szum,uv,float(0)).sub(0.5).toVar();
      const detal = texture3D(szum,uv.mul(2.84).add(wir.gba.mul(0.34)),float(0)).r.sub(0.5);
      const skala = clamp(wir.r.mul(0.73).add(wir.g.mul(0.49)).add(detal.mul(0.6)).add(1),0.77,1.30);
      const lok = r.add(cross(wir.gba,r).mul(0.78)).toVar();
      const promien = E.mul(lok.x).add(N.mul(lok.y)).add(Z.mul(lok.z));
      wynik.assign(vec4(promien,s.sqrt().div(skala)));
    });
    textureStore(mapa,start.add(lok),wynik);
  })().compute(WEZLY**3,[128]).setName('atlasTransportChmur');

  function odczyt(lokalne, wynik) {
    const q = lokalne.mul(1000/KAFEL).add(baza()).toVar();
    const id = q.floor().toVar();
    const adres = texture3D(mapa,id.add(0.5).div(wymiar()),float(0)).toVar();
    If(adres.w.greaterThan(0.5), () => {
      const uv = adres.xyz.add(0.5).add(q.sub(id).mul(WEZLY-1)).div(wymiar());
      const f = texture3D(mapa,uv,float(0)).toVar();
      // Interpolujemy odległość, a dopiero w miejscu próbki rozdzielamy
      // pusty rdzeń i spiętrzenie kropel. Mieszanie gotowych gęstości
      // przy komórce 107 m zalewałoby szczegóły na krawędzi wyrwy.
      If(f.w.lessThan(1.79), () => {
        const d = f.w.toVar();
        If(d.greaterThan(0.52).and(d.lessThan(1.62)), () => {
          const uv = lokalne.mul(0.49).add(vec3(-0.006,0.008,0.004).mul(czas)).toVar();
          const wir = texture3D(szum,uv,float(0)).sub(0.5).toVar();
          const puch = texture3D(szum,uv.mul(3.83).add(wir.gba.mul(0.31)),float(0)).r.sub(0.5);
          const pas = clamp(float(1.62).sub(d).mul(2.15),0,1);
          d.addAssign(wir.r.mul(0.7).add(wir.g.mul(0.52)).add(puch.mul(0.38)).clamp(-0.23,0.23).mul(pas));
        });
        const ruch = transportKropel(d.pow2().toVar());
        wynik.assign(vec4(wynik.xyz.add(f.xyz.mul(ruch.x)), wynik.w.mul(ruch.y)));
      });
    });
  }

  const jadra = [zeruj,ruch];
  function przygotuj(t) {
    czas.value = t;
    zbierzZakres(a,0,pole.liczba*WEKTORY*4);
    zbierzZakres(b,0,pole.wpisy);
    ruch.count = pole.kafle * WEZLY**3;
  }
  return { pole, odczyt, przygotuj, jadra };
}
