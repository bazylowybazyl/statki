// Światło między kamerą i pierwszą powierzchnią. Część końcowego węzła HDR miasta,
// po fali przyziemienia i przed ACES. Korzysta z głębi MSAA i istniejącego cienia słońca.
import * as THREE from 'three/webgpu';
import {
  Break, Fn, If, Loop, abs, clamp, dot, float, ivec2, length, max, min, mix, screenSize, screenUV,
  smoothstep, step, texture, textureLoad, uniform, vec2, vec3, vec4
} from 'three/tsl';
import { hdrBezpieczny } from '../../src/3d/tsl/postGry.js';

const PROBKI = 20;
export function utworzPowietrze({ scenePass, niebo, slonce, uv = screenUV, ign, kolor }) {
  const { U, pogoda } = niebo;
  const odwrotna = uniform(new THREE.Matrix4());
  const projekcja = uniform(new THREE.Matrix4());
  const oko = uniform(new THREE.Vector3());
  const zakres = uniform(new THREE.Vector2());
  const skala = uniform(1);
  const macierzCienia = uniform(slonce.shadow.matrix);
  const glebia = scenePass.getTextureNode('depth');
  const scena = scenePass.getTextureNode('output');

  function klatka(kamera, d) {
    odwrotna.value.multiplyMatrices(kamera.matrixWorld, kamera.projectionMatrixInverse);
    projekcja.value.multiplyMatrices(kamera.projectionMatrix, kamera.matrixWorldInverse);
    oko.value.setFromMatrixPosition(kamera.matrixWorld);
    zakres.value.set(kamera.near, kamera.far);
    skala.value = Math.max(0, d);
  }

  // Bliskie obiekty odbite w tafli. Idziemy po odcinku w układzie ekranu,
  // gdzie głębia WebGPU zmienia się liniowo. Chybienie zostawia odbicie nieba
  // z materiału rzeki. Przesunięcie UV lądowania dotyczy tylko początku promienia.
  function odbijBrzeg(rgb, kier, metry, z, dystans) {
    const znacznik = texture(scena, uv, float(0)).a.toVar();
    If(znacznik.greaterThan(1.53).and(kier.z.greaterThan(-0.68)).and(metry.lessThan(1900)), () => {
      const sklon = znacznik.sub(2).toVar();
      const kat = max(0.018, kier.z.negate().add(sklon.mul(0.27))).toVar();
      const bok = vec2(kier.y.negate(), kier.x).mul(sklon.mul(0.17));
      const r = vec3(kier.xy.add(bok), kat);
      const start = vec3(uv, z).toVar();
      const ndc = vec4(uv.x.mul(2).sub(1), uv.y.mul(-2).add(1), z, 1);
      const cel = ndc.mul(metry).add(projekcja.mul(vec4(r.mul(690), 0))).toVar();
      const koniec = cel.xyz.div(max(cel.w, 0.1)).mul(vec3(0.5, -0.5, 1)).add(vec3(0.5, 0.5, 0));
      const delta = koniec.sub(start).toVar();
      const krok = delta.mul(min(1, uv.y.div(max(0.001, delta.y.negate())))).div(20).toVar();
      const a = float(0).toVar(), b = float(0).toVar();
      const probka = p => textureLoad(glebia, ivec2(p.xy.mul(screenSize))).r;
      Loop(20, ({ i }) => {
        const t = float(i).add(1).toVar();
        const p = start.add(krok.mul(t)).toVar();
        If(max(abs(p.x.sub(0.5)), abs(p.y.sub(0.5))).greaterThanEqual(0.4999), () => { Break(); });
        If(probka(p).lessThan(p.z), () => {
          b.assign(t);
          Break();
        });
        a.assign(t);
      });
      If(b.greaterThan(0), () => {
        Loop(4, () => {
          const t = a.add(b).mul(0.5).toVar();
          const p = start.add(krok.mul(t)).toVar();
          If(probka(p).lessThan(p.z), () => { b.assign(t); }).Else(() => { a.assign(t); });
        });
        const p = start.add(krok.mul(b)).toVar();
        const dyst = dystans(p.z).toVar();
        // Nie przeciągaj obiektów pierwszego planu przez taflę przy przerwie w głębi.
        const roznica = dyst.sub(dystans(probka(p)));
        const trafienie = smoothstep(0.008, 0.042, roznica.div(max(10, dyst))).oneMinus();
        const krawedz = smoothstep(0.39, 0.5, max(abs(p.x.sub(0.5)), abs(p.y.sub(0.5)))).oneMinus();
        const widac = smoothstep(0.27, 0.68, kat).oneMinus().mul(smoothstep(960, 1900, metry).oneMinus());
        const fresnel = float(0.89).sub(kat.mul(1.28)).max(0);
        const kolor = hdrBezpieczny(texture(scena, p.xy, float(0))).rgb.min(vec3(2.5)).mul(vec3(0.7, 0.79, 0.84));
        rgb.assign(mix(rgb, kolor, trafienie.mul(krawedz).mul(widac).mul(fresnel)));
      });
    });
  }

  const wynik = Fn(() => {
    const n = zakres.x, f = zakres.y;
    const px = ivec2(uv.mul(screenSize)).toVar();
    const z = textureLoad(glebia, px).r.toVar();
    const rgb = kolor.toVar();
    const perspektywa = U.uTryb.greaterThan(0.5);
    // Odległość wzdłuż osi widoku w metrach, również dla kamery ortograficznej.
    const dystans = g => perspektywa.select(n.mul(f).div(f.sub(g.mul(f.sub(n)))), mix(n, f, g));
    const metry = dystans(z).toVar();
    If(z.lessThan(1.0).and(U.uDzien.greaterThan(0)), () => {
      // Lokalne zacienienie styków. Pary próbek po przeciwnych stronach znoszą spadek
      // na płaszczyźnie. Odrzuć skoki głębi za obrysem, aby wieże nie miały obwódki.
      const skok = (x, y) => {
        const q = clamp(px.add(ivec2(x, y)), ivec2(0), ivec2(screenSize).sub(ivec2(1)));
        return metry.sub(dystans(textureLoad(glebia, q).r));
      };
      const para = (x, y) => {
        const a = skok(x, y), b = skok(-x, -y);
        const limit = max(abs(a), abs(b));
        return smoothstep(0.12, 2.2, a.add(b)).mul(smoothstep(5, 24, limit).oneMinus());
      };
      const ao = para(3, 0).add(para(0, 3)).add(para(5, 5)).add(para(5, -5));
      rgb.mulAssign(ao.mul(0.095).mul(U.uDzien).oneMinus());
    });

    If(perspektywa, () => {
      // WebGPU NDC Z 0…1. W i położenie z macierzy kamery sceny, nie kamery czworokąta postu.
      const h = odwrotna.mul(vec4(uv.x.mul(2).sub(1), uv.y.mul(-2).add(1), z, 1)).toVar();
      const koniec = h.xyz.div(h.w).toVar();
      const trasa = koniec.sub(oko).toVar();
      const dl = max(length(trasa), 0.01).toVar();
      const kier = trasa.div(dl).toVar();
      odbijBrzeg(rgb, kier, metry, z, dystans);
      If(U.uMgla.mul(U.uDzien).greaterThan(0.0), () => {
        const kat = clamp(dot(kier, U.uKierSlonca), 0, 1);
        const faza = float(0.042).div(float(1.042).sub(kat));
        const nisko = smoothstep(1200, 4900, oko.z).oneMinus();
        // Stara mgła nadal zamyka daleki grunt i wyznacza zasięg siatki. Perspektywa
        // powietrzna zaczyna się wcześniej, słabnie podczas odjazdu do widoku mapy.
        const powietrze = smoothstep(skala.mul(0.31).add(140), skala.mul(2.13).add(3970), metry)
          .mul(U.uMgla).mul(nisko).mul(z.lessThan(1).select(1, 0));
        rgb.assign(mix(rgb, U.uHoryzont, powietrze));

        If(U.uPromienie.mul(nisko).greaterThan(0), () => {
          // Próbki wzdłuż odcinka od oka do geometrii (maksymalnie 3 km). Liniowe przejście
          // w przestrzeni ortograficznego światła. Test mapy cienia dla KAŻDEGO punktu w powietrzu.
          const przez = min(dl, 3000).toVar();
          const wektor = kier.mul(przez).toVar();
          const pocz = macierzCienia.mul(vec4(oko, 1)).xyz.toVar();
          const cd = macierzCienia.mul(vec4(wektor, 0)).xyz.toVar();
          const suma = float(0).toVar();
          // Mapa jest tworzona w compileAsyncNaCelu sceny, przed budową tego węzła postu.
          const mapa = slonce.shadow.map.depthTexture;
          const bok = vec2(slonce.shadow.mapSize.x, slonce.shadow.mapSize.y);
          Loop(PROBKI, ({ i }) => {
            const t = float(i).add(ign).div(PROBKI).toVar();
            const p = oko.add(wektor.mul(t)).toVar();
            const c = pocz.add(cd.mul(t)).toVar();
            const wsp = vec2(c.x, c.y.oneMinus());
            const piksel = ivec2(clamp(wsp.mul(bok), vec2(0), bok.sub(1)));
            const test = step(c.z.sub(0.00005), textureLoad(mapa, piksel).r);
            const granica = abs(c.sub(0.5));
            const poza = smoothstep(0.46, 0.5, max(max(granica.x, granica.y), granica.z));
            const widac = mix(test, float(1), poza);
            // Przy ziemi światło zbiera się w gęstszej warstwie między koronami a dachami.
            const pyl = float(180).div(max(p.z, 0).add(180)).mul(smoothstep(18, 110, p.z).mul(-0.7).add(1.7));
            const swiatlo = pogoda.przeslona(p, 1).mul(0.96).oneMinus().mul(widac);
            suma.addAssign(swiatlo.mul(pyl));
          });
          const sila = suma.div(PROBKI).mul(przez.div(1000)).mul(faza.mul(0.32).add(0.009))
            .mul(U.uMgla).mul(nisko).mul(U.uPromienie);
          rgb.addAssign(U.uSlonce.mul(sila));
        });
      });
    });
    return rgb;
  })();
  return { wynik, klatka };
}
