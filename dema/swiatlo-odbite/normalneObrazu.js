// KIERUNEK POWIERZCHNI Z GŁÓWNEGO RYSUNKU: drugi cel passa sceny strony budowy, bez zmiany jej plików i bez drugiego rysowania sceny.
// Kierunek zgadywany z głębi jest dobry na dużych ścianach, ale na ażurowym balkonie, listwie i we wnęce okna każdy piksel wychodził skierowany gdzie
// indziej: raz jasny, raz ciemny, a przy ruchu kamery wzór pełzł po ścianie jak deszcz. Wołać przed uruchomieniem strony, zanim powstanie pass.
import * as THREE from 'three/webgpu';
import { Fn, abs, mrt, normalWorld, output, outputStruct, step, vec2, vec4 } from 'three/tsl';

/** Kierunek na kwadracie 0…1 (ośmiościan), ten sam zapis co w `swiatlo.js`. */
const zapis = (n) => {
  const p = n.xy.div(abs(n.x).add(abs(n.y)).add(abs(n.z)).max(1e-6)).toVar(), dol = step(n.z, 0).mul(step(1e-6, n.z.abs()));
  const znak = step(0, p).mul(2).sub(1);
  return p.mul(dol.oneMinus()).add(vec2(1).sub(abs(p.yx)).mul(znak).mul(dol)).mul(0.5).add(0.5);
};
/** Rzecz przezroczysta pisze zero z krokiem mieszania zero, więc pod szybą i poświatą zostaje kierunek ściany. */
const kierunek = Fn(({ material }) => material.transparent ? vec4(0) : vec4(zapis(normalWorld), 0, 1));

/** Zwraca { cel() } — teksturę kierunków passa sceny, gdy już powstał. */
export function wepnijNormalne() {
  const wezly = mrt({ output, normalna: kierunek() }), P = THREE.PassNode.prototype, dajWezel = P.getTextureNode, zlap = { rt: null, tex: null };
  wezly.setBlendMode('normalna', new THREE.BlendMode(THREE.NormalBlending));
  P.getTextureNode = function (nazwa = 'output') {
    if (!zlap.rt && this.options?.samples === 4) {
      const t = this.renderTarget.texture.clone();
      t.name = 'normalna'; t.format = THREE.RGFormat; t.type = THREE.UnsignedByteType; t.minFilter = t.magFilter = THREE.NearestFilter;
      this.renderTarget.textures.push(t); this._textures.normalna = t; this.setMRT(wezly);
      zlap.rt = this.renderTarget; zlap.tex = t;
    }
    return dajWezel.call(this, nazwa);
  };
  // Strona kompiluje materiały w celu passa także poza nim (rozgrzewki). Bez tych samych wyjść karta odrzuciłaby pipeline z dwoma celami.
  const W = THREE.WebGPURenderer.prototype, ustawCel = W.setRenderTarget;
  W.setRenderTarget = function (rt, ...reszta) {
    ustawCel.call(this, rt, ...reszta);
    if (rt && rt === zlap.rt) this.setMRT(wezly); else if (this.getMRT() === wezly) this.setMRT(null);
  };
  // Materiał z własnym `fragmentNode` (ogień, dym) omija wyjścia passa, więc drugie dostaje tutaj.
  const M = THREE.NodeMaterial.prototype, wyjscie = M.setupOutput;
  M.setupOutput = function (builder, wezel) {
    const w = wyjscie.call(this, builder, wezel);
    return this.fragmentNode !== null && builder.renderer.getMRT() === wezly ? outputStruct(w, vec4(0)) : w;
  };
  return { cel: () => zlap.tex };
}
