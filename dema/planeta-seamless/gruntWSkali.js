import { HalfFloatType, Mesh, MeshBasicNodeMaterial, Vector2 } from 'three/webgpu';
import {
  Discard, Fn, If, clamp, dot, float, floor, fract, length, max, min, mix, screenCoordinate, step, textureLoad, uniform,
  uvec2, varyingProperty, vec2, vec3, vec4
} from 'three/tsl';

// Cel ma stały rozmiar tej części ekranu, a skala wybiera w nim prostokąt od rogu. Większa skala to już zwykły grunt.
export const NAJWIEKSZA = 0.9;

// Grunt cieniowany w części rozdzielczości ekranu. Pełny materiał rysuje się do własnego celu bez MSAA (barwa i droga
// od oka), a w kadrze ta sama siatka tylko odczytuje gotową barwę z tekseli leżących na tej samej powierzchni.
// Krawędzie gór, głębia, rośliny i okręt zostają więc w pełnej rozdzielczości i z MSAA. Nie ma historii klatek.
//
// `siatka` — grunt sceny planety z gotowym materiałem (po dodatkach planety: dziura gryzu, barwy), `naEkran` — uniform,
// którym materiał przelicza piksel celu na piksel ekranu przy odczycie chmur (albo null, gdy chmur nie ma).
// `cel` — cel barwy wspólny dla kilku planet jednej gry (`celGruntu`), bez niego własny.
export const celGruntu = core => core.glebiaPlanety({ typ: HalfFloatType, nazwa: 'Planeta — barwa gruntu' });
export function gruntWSkali(core, siatka, u, naEkran = null, cel = celGruntu(core)) {
  const pelny = siatka.material;
  const ekranPx = uniform(new Vector2(1, 1)), bokPx = uniform(new Vector2(1, 1));
  const droga = () => length(varyingProperty('vec3', 'vLok').sub(vec3(0, 0, u.wys))).mul(0.001);
  let skala = 1;

  const maly = new MeshBasicNodeMaterial({ toneMapped: false });
  maly.name = 'Grunt — mniejsza rozdzielczość';
  maly.positionNode = pelny.positionNode;
  maly.fragmentNode = Fn(() => {
    if (pelny.maskNode) Discard(pelny.maskNode.not());
    return vec4(vec3(pelny.colorNode), droga());
  })();
  const model = new Mesh(siatka.geometry, maly);
  model.matrixAutoUpdate = model.frustumCulled = false;

  const lekki = new MeshBasicNodeMaterial({ toneMapped: false });
  lekki.name = 'Grunt — odczyt';
  lekki.positionNode = pelny.positionNode;
  if (pelny.maskNode) lekki.maskNode = pelny.maskNode;
  lekki.transparent = pelny.transparent;
  if (pelny.opacityNode) lekki.opacityNode = pelny.opacityNode;
  lekki.colorNode = Fn(() => {
    const d = droga().toVar();
    const q = screenCoordinate.xy.mul(bokPx).div(ekranPx).sub(0.5).toVar();
    const baza = floor(q).toVar(), f = fract(q).toVar(), kres = bokPx.sub(1).toVar();
    const wez = (x, y) => textureLoad(cel.tekstura, uvec2(clamp(baza.add(vec2(x, y)), vec2(0), kres))).toVar();
    const A = wez(0, 0), B = wez(1, 0), C = wez(0, 1), D = wez(1, 1);
    const km = vec4(A.a, B.a, C.a, D.a).toVar(), jest = step(0.000001, km).toVar(), g = float(1).sub(f).toVar();
    const w = vec4(g.x.mul(g.y), f.x.mul(g.y), g.x.mul(f.y), f.x.mul(f.y)).toVar();
    const suma = (p, q, r, s, wagi) => p.mul(wagi.x).add(q.mul(wagi.y)).add(r.mul(wagi.z)).add(s.mul(wagi.w));
    const barwa = vec3(0).toVar();
    // Odwrotność drogi zmienia się na jednej ścianie liniowo na ekranie. Zgodna średnia to jedna powierzchnia.
    const zgodne = dot(jest.div(max(km, 0.000001)), w).mul(d).sub(1).abs().lessThan(0.02);
    If(zgodne, () => {
      // Krzywa Catmulla-Roma po szesnastu tekselach trzyma ostrość. Zakres najbliższych czterech tłumi obwódki
      // przy refleksach wody i na brzegu cienia.
      const krzywa = t => {
        const t2 = t.mul(t).toVar(), t3 = t2.mul(t).toVar();
        return vec4(t2.mul(1).sub(t.mul(0.5)).sub(t3.mul(0.5)), t3.mul(1.5).sub(t2.mul(2.5)).add(1),
          t2.mul(2).sub(t3.mul(1.5)).add(t.mul(0.5)), t3.mul(0.5).sub(t2.mul(0.5))).toVar();
      };
      const X = krzywa(f.x), Y = krzywa(f.y);
      const wiersz = (y, b = null, c = null) => suma(wez(-1, y).rgb, b ?? wez(0, y).rgb, c ?? wez(1, y).rgb, wez(2, y).rgb, X);
      const ostra = suma(wiersz(-1), wiersz(0, A.rgb, B.rgb), wiersz(1, C.rgb, D.rgb), wiersz(2), Y);
      const dol = min(min(A.rgb, B.rgb), min(C.rgb, D.rgb)), gora = max(max(A.rgb, B.rgb), max(C.rgb, D.rgb));
      barwa.assign(clamp(ostra, dol, gora));
    }).Else(() => {
      const blad = km.sub(d).div(max(0.060, d.mul(0.004))).toVar(), kw = blad.mul(blad).toVar();
      w.assign(w.add(0.01).mul(mix(0.000001, 1, jest)).div(kw.mul(kw).add(1)));
      w.divAssign(dot(w, vec4(1)));
      barwa.assign(suma(A.rgb, B.rgb, C.rgb, D.rgb, w));
    });
    return barwa;
  })();
  const kadr = new Mesh(siatka.geometry, lekki);
  kadr.name = 'Grunt — odczyt';
  kadr.frustumCulled = false;
  kadr.renderOrder = siatka.renderOrder;
  kadr.visible = false;

  const krok = {
    name: 'Planeta — grunt w skali',
    warm() { cel.warm(model); },
    update({ renderer }) {
      if (!kadr.visible) return;
      renderer.getDrawingBufferSize(ekranPx.value);
      const { x, y } = bokPx.value.copy(ekranPx.value).multiplyScalar(skala).ceil();
      naEkran?.value.set(ekranPx.value.x / x, ekranPx.value.y / y);
      if (u.miaraPiksela) u.miaraPiksela.value = skala;
      cel.rysuj(model, siatka, Math.ceil(ekranPx.value.x * NAJWIEKSZA), Math.ceil(ekranPx.value.y * NAJWIEKSZA), x, y);
      naEkran?.value.set(1, 1);
      if (u.miaraPiksela) u.miaraPiksela.value = 1;
      return true;
    }
  };
  return {
    kadr, krok, skala: () => skala,
    // Udział boku ekranu. Przy 1 rysuje się zwykły grunt i nic nie kosztuje dodatkowo. Wołać po `obraz.ustaw`, bo ono
    // decyduje, czy grunt w ogóle widać.
    ustaw(s) {
      skala = s > NAJWIEKSZA ? 1 : Math.max(0.4, s);
      kadr.visible = siatka.visible && skala < 1;
      if (kadr.visible) siatka.visible = false;
    }
  };
}
