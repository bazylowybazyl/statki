// Cień słońca wspólny dla cytadeli, miasta i gruntu planety. Mapa powstaje przed materiałami, bo grunt planety
// czyta ją wprost (`terenMiasta.tsl.js`), a węzeł cienia three tworzy ją dopiero przy pierwszym oświetlonym materiale.
//
// Bez próbnika: grunt planety zajmuje wszystkie szesnaście, a three zakłada próbnik każdej teksturze, którą da się
// filtrować. Dlatego mapa nie ma funkcji porównania ani filtra, a miękki brzeg liczy `odczytCienia` z dziewięciu próbek.
//
// RUCHOME SŁOŃCE. Mapy są dwie: nowa i poprzednia. Obraz przechodzi z jednej w drugą (`miks`), więc cień sunie między krokami
// rysowania. `przejscie` prowadzi z miejsca w nowej mapie do tego samego miejsca w poprzedniej, dlatego materiały znają jedną macierz.
// Głębia ma 16 bitów: dwie mapy zajmują tyle, ile wcześniej jedna, a dokładność (0,2 m na 14 km) jest poniżej oczka mapy.
import { DepthTexture, Matrix4, NearestFilter, RedFormat, RenderTarget, ShadowNode, UnsignedByteType, UnsignedShortType } from 'three/webgpu';
import { Fn, If, clamp, float, floor, fract, ivec2, mix, step, textureLoad, uniform, vec2, vec4 } from 'three/tsl';

const BOK = 6144;

/** Udział światła 0…1 w punkcie mapy `uv` (y od góry) na głębokości `z`. Trójkątny filtr 3 × 3, płynny między oczkami. */
export const odczytCienia = (mapa, bok, uv, z) => {
  const t = uv.mul(bok).sub(0.5).toVar(), i = floor(t).toVar(), f = fract(t).toVar(), suma = float(0).toVar();
  const wx = [float(1).sub(f.x), float(1), f.x], wy = [float(1).sub(f.y), float(1), f.y];
  for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) {
    const g = textureLoad(mapa, ivec2(clamp(i.add(vec2(x, y)).add(0.5), 0, bok - 1)));
    suma.addAssign(step(z, float(g)).mul(wx[x + 1]).mul(wy[y + 1]));
  }
  return suma.mul(0.25);
};

class CienZMapa extends ShadowNode {
  static get type() { return 'CienZMapa'; }
  constructor(light, mapa) { super(light); this.gotowa = mapa; }
  setupRenderTarget() { return { shadowMap: this.gotowa, depthTexture: this.gotowa.depthTexture }; }
  setupShadow(builder) {
    const wynik = super.setupShadow(builder), g = this.gotowa.depthTexture;
    // three ustawia tu filtr liniowy pod porównanie sprzętowe.
    g.minFilter = g.magFilter = NearestFilter;
    return wynik;
  }
}

/** Zakłada mapę na `slonce` i zwraca opis dla `utworzTerenMiasta`. */
export function mapaCieniaMiasta(slonce, bok = BOK) {
  slonce.shadow.mapSize.set(bok, bok);
  const [glebia, stara] = ['', ' (poprzednia)'].map(n => {
    const g = new DepthTexture(bok, bok, UnsignedShortType);
    g.name = 'Miasto — mapa cienia' + n;
    g.minFilter = g.magFilter = NearestFilter;
    return g;
  });
  const U = { miks: uniform(1), przejscie: uniform(new Matrix4()) };
  const czytaj = (uv, z) => Fn(() => {
    const gdzie = vec2(uv).toVar(), wynik = odczytCienia(glebia, bok, gdzie, z).toVar();
    If(U.miks.lessThan(1), () => {
      const q = U.przejscie.mul(vec4(gdzie, z, 1)).xyz.toVar();
      wynik.assign(mix(odczytCienia(stara, bok, q.xy, q.z), wynik, U.miks));
    });
    return wynik;
  })();
  /** Jedna próbka bez filtra, dla powietrza (`promienieMiasta.js`): miękkość daje tam rozkład próbek. Wołać w `Fn`. */
  const raz = (uv, z) => {
    const jeden = (m, q, g) => step(g, float(textureLoad(m, ivec2(clamp(q.mul(bok), 0, bok - 1)))));
    const wynik = jeden(glebia, uv, z).toVar();
    If(U.miks.lessThan(1), () => {
      const q = U.przejscie.mul(vec4(uv, z, 1)).xyz.toVar();
      wynik.assign(mix(jeden(stara, q.xy, q.z), wynik, U.miks));
    });
    return wynik;
  };
  const mapa = new RenderTarget(bok, bok, { format: RedFormat, type: UnsignedByteType, generateMipmaps: false, depthTexture: glebia });
  mapa.texture.name = 'Miasto — mapa cienia (barwa)';
  // Bez celu three daje teksturze głębi tyle próbek (MSAA), ile ma cel rysowany w tej chwili, i kopia nie pasuje do oryginału.
  glebia.renderTarget = stara.renderTarget = mapa;
  slonce.shadow.map = mapa;
  slonce.shadow.filterNode = Fn(({ shadowCoord }) => czytaj(shadowCoord.xy, shadowCoord.z));
  slonce.shadow.shadowNode = new CienZMapa(slonce, mapa);
  const odwroc = new Matrix4().set(1, 0, 0, 0, 0, -1, 0, 1, 0, 0, 1, 0, 0, 0, 0, 1), pom = new Matrix4();
  return { bok, czytaj, raz, U,
    /** Przed narysowaniem nowej mapy: dotychczasowa staje się poprzednią. `bylo`, `jest` — macierze map w metrach miasta. */
    odloz(renderer, bylo, jest) {
      renderer.copyTextureToTexture(glebia, stara);
      U.przejscie.value.copy(odwroc).multiply(bylo).multiply(pom.copy(jest).invert()).multiply(odwroc);
    } };
}
