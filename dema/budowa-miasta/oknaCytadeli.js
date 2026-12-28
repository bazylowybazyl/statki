import { Fn, abs, attribute, dot, floor, fract, fwidth, mix, normalView, positionViewDirection,
  smoothstep, step, vec2, vec3 } from 'three/tsl';

// Okna wielkości ludzkiego piętra. Adres pokoju pochodzi z toru galerii.
// Pary sąsiednich pokoi zwykle świecą razem. Powyżej jednego pokoju na
// piksel przechodzimy w średnią, żeby nie iskrzyły przy zmianie odległości.
export const wnetrzaCytadeli = Fn(([noc]) => {
  const uv = attribute('oknaTn', 'vec2').mul(65535 / 256).toVar();
  const rozmiar = fwidth(uv).clamp(0.001, 1).toVar();
  const kom = floor(uv).toVar();
  const los = (p) => {
    const q = fract(p.xyx.mul(vec3(0.1031, 0.103, 0.0973))).toVar();
    q.addAssign(dot(q, q.yzx.add(33.33)));
    return fract(q.x.add(q.y).mul(q.z));
  };
  const pokoj = los(kom).toVar();
  const para = los(vec2(floor(kom.x.mul(0.5)), kom.y.add(137))).toVar();
  const barwa = mix(vec3(1, 0.51, 0.185), vec3(0.45, 0.74, 1), step(0.88, pokoj));
  const wlaczone = smoothstep(0.52, 0.67, mix(para, pokoj, 0.24).add(noc.mul(0.18)));
  const lokalnie = fract(uv).toVar(), p = abs(lokalnie.sub(0.5)).toVar();
  const ramka = vec2(0.421, 0.291), aa = rozmiar.mul(0.5);
  const szyba = smoothstep(ramka.sub(aa), ramka.add(aa), p).oneMinus().toVar();
  // Szpros dzielący szybę i cień stropu. Za ciemnymi oknami zostaje odbicie nieba.
  const szpros = smoothstep(0.016, rozmiar.x.add(0.016), p.x).mul(0.5).add(0.5);
  const sufit = lokalnie.y.mul(0.62).oneMinus();
  const detal = szyba.x.mul(szyba.y).mul(szpros).mul(sufit).mul(wlaczone).mul(pokoj.mul(0.78).add(0.62));
  const odbicie = vec3(0.017, 0.044, 0.074).mul(szyba.x).mul(sufit).mul(para.mul(0.7).add(0.3));
  const daleko = smoothstep(0.26, 0.96, rozmiar.x.max(rozmiar.y));
  const srednia = vec3(0.131, 0.088, 0.061).mul(noc.mul(0.44).add(1));
  return mix(barwa.mul(detal).add(odbicie), srednia, daleko).mul(noc.mul(0.54).add(0.8));
});

// Chłodny połysk na krawędzi szkła także podczas lotu, gdy scena nie ma mapy otoczenia.
export const polyskCytadeli = Fn(() => {
  const brzeg = dot(normalView, positionViewDirection).clamp(0, 1).oneMinus().toVar();
  return vec3(0.075, 0.21, 0.34).mul(brzeg.mul(brzeg).add(0.065));
});
