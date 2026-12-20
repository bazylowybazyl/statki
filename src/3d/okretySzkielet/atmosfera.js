import { Fn, cameraProjectionMatrixInverse, diffuseColor, max, normalView, output, positionView, varyingProperty, vec4 } from 'three/tsl';

// Kompilacja jednej siatki w rozgrzewce ma inną scenę niż pass gry.
// Budowniczy obu grafów widzi ten sam renderer. Bez planety nie powstaje
// w shaderze żadna instrukcja ani żadne wiązanie jej tekstur.
const atmosfera = new WeakMap();

export function ustawAtmosfereOkretow(renderer, widok) {
  atmosfera.set(renderer, widok);
}

export function widokWAtmosferze(m, addytywny = false, pozycja = null) {
  // Własny vertexNode (np. iskry tarczy) omija positionNode. Jeżeli
  // nie wystawia pozycji w widoku, odtwórz ją w wierzchołku z klipu.
  if (!pozycja && m.vertexNode) {
    const klip = m.vertexNode;
    pozycja = varyingProperty('vec3', 'vPozycjaWAtmosferze');
    m.vertexNode = Fn(({ renderer }) => {
      if (!atmosfera.has(renderer)) return klip;
      const p = vec4(klip).toVar();
      const v = cameraProjectionMatrixInverse.mul(p).toVar();
      pozycja.assign(v.xyz.div(max(v.w, 0.000001)));
      return p;
    })();
  }
  const typ = m.fragmentNode ? 'fragmentNode' : 'outputNode';
  const baza = m[typ] ?? output;
  m[typ] = Fn(({ renderer }) => {
    const widok = atmosfera.get(renderer);
    const poszycie = !addytywny && m.isMeshStandardNodeMaterial;
    return widok ? widok(baza, pozycja ?? positionView, addytywny,
      poszycie ? normalView : null, poszycie ? diffuseColor.rgb : null) : baza;
  })();
  return m;
}
