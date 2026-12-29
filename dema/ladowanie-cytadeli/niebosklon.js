// NIEBOSKŁON GRY W SCENIE LĄDOWANIA I MIASTA — ta sama tarcza z granulacją, korona, blask, smugi od sylwetek i gwiazdy co
// w grze. Moduły gry są użyte wprost (`src/3d/slonce/`, `src/3d/skySphere.tsl.js`), tu jest tylko klej: scena stoi pod okiem,
// rysuje ją własna kamera, a post składa `przyziemienie.js`.
//
// KOLEJNOŚĆ W PASSIE. Gra ma osobne passy, tu jest jeden, dlatego wszystko, co leży za powietrzem, idzie na listę
// nieprzezroczystych: grunt i miasto → gwiazdy (2) → tarcza (3) → korona (5) → niebo z chmurami (`planeta.js`, renderOrder 10) → szkło, para
// i żar miasta. Niebo miesza się alfą, więc chmura zasłania Słońce tak samo w obrazie, w sondzie i w smugach.
//
// ALFA CELU niesie znaczniki Słońca (reguła `slonce-gry`): gwiazdy piszą pustkę, tarcza swój znacznik, a zwykłe materiały 1.
import * as THREE from 'three/webgpu';
import { Fn, max, uniform, uv, vec3, vec4 } from 'three/tsl';
import { Core3D } from '../../src/3d/core3d.js';
import { acesGry, linearDoSrgb } from '../../src/3d/tsl/kolorGry.js';
import { hdrBezpieczny } from '../../src/3d/tsl/postGry.js';
import { loadImageBitmap, loadTexture, zwolnijPoWyslaniu } from '../../src/3d/canvas2d.js';
import { createSkySphereUniforms } from '../../src/3d/skySphere.tsl.js';
import { SKY_EQUIRECT_URL } from '../../src/3d/sky3D.js';
import { SlonceNowe } from '../../src/3d/slonce/slonceNowe.js';
import { SLONCE_U } from '../../src/3d/slonce/slonceNowe.tsl.js';
import { ZNACZNIK_PUSTKI } from '../../src/3d/slonce/slonceWybory.js';
import { barwaTarczyPoKrzywej, utworzBlaskSlonca, zastosujBlaskSlonca, zbudujSondeSlonca } from '../../src/3d/slonce/blaskSlonca.js';
import { zbudujSmugiSlonca } from '../../src/3d/slonce/smugiSlonca.js';
import { naDalekiej } from './dalekieNiebo.tsl.js';
import { materialNocnegoNieba } from './gwiazdyNocy.tsl.js';

/** Promień kątowy tarczy [rad]: Słońce widziane z Planety 21 w grze. */
export const KAT_SLONCA = 0.00303;
/** Odległość Słońca i sfery gwiazd w promieniach planety. Liczy się tylko kierunek i rozmiar kątowy, głębię daje `naDalekiej`. */
const DALEKO = 8, GWIAZDY = 8.5;
/** Ile zieleni i błękitu zabiera Słońcu jednostka kolumny powietrza: w południe prawie nic, przy horyzoncie 45% i 80%. */
const CZERWIEN = [0.03, 0.08];
/** Sfera gwiazd na mapie i w locie: jasność tła i siła gwiazd. */
const KOSMOS = { jasnosc: 0.07, gwiazdy: 6 };

/** `kamera`, `scena` — sceny lądowania, `R` — promień planety [m], `u` — uniformy sceny planety (osie miejsca pod okiem). */
export function utworzNiebosklon({ kamera, scena, R, u }) {
  const slonce = new SlonceNowe();
  slonce.group.name = 'Słońce gry';
  slonce.tloZa.visible = false;                       // za Słońcem nic tu nie stoi
  slonce.korona.material.transparent = false;         // przed niebem, nie po nim (mieszanie addytywne zostaje)
  // Gwiazdy, tarcza i korona mają tę samą, stałą głębię, więc o kolejności decyduje tylko `renderOrder`.
  slonce.tarcza.renderOrder = 3;
  naDalekiej(slonce.tarcza.material); naDalekiej(slonce.korona.material);
  scena.add(slonce.group);

  const adresPliku = url => new URL('/' + url, location.origin).href;
  function wczytajNiebo(url) {
    const mapa = loadTexture(adresPliku(url));
    zwolnijPoWyslaniu(mapa);
    mapa.name = 'Niebo nocy';
    mapa.colorSpace = THREE.SRGBColorSpace;
    mapa.flipY = false;
    mapa.wrapS = THREE.RepeatWrapping;
    mapa.minFilter = mapa.magFilter = THREE.LinearFilter;
    mapa.generateMipmaps = false;
    return mapa;
  }
  let adres = SKY_EQUIRECT_URL;
  const mapaNieba = wczytajNiebo(adres), U = createSkySphereUniforms(mapaNieba, new THREE.Texture());
  const gwiazdy = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 32), materialNocnegoNieba(U, { alfa: ZNACZNIK_PUSTKI }));
  gwiazdy.name = 'Gwiazdy gry';
  gwiazdy.frustumCulled = false;
  gwiazdy.renderOrder = 2;
  // Po gruncie, z testem głębi: liczą się tylko piksele, na których widać niebo.
  naDalekiej(gwiazdy.material);
  gwiazdy.scale.setScalar(GWIAZDY * R);
  scena.add(gwiazdy);

  // ------------------------------------------------------------------------------------------------ blask i smugi w poście
  const cel = Core3D.composerTarget, B = utworzBlaskSlonca(), uAspekt = uniform(1);
  zbudujSondeSlonca(B, cel.texture, hdrBezpieczny);
  zbudujSmugiSlonca(B, cel.texture, hdrBezpieczny);
  // Rachunek siły blasku i smug to metoda Core3D. Dostaje tu swój stan, więc sam Core3D zostaje bez flagi jednego świata.
  const widok = Object.assign(Object.create(Core3D), {
    jedenSwiat: true, _blask: B, slonceNowe: slonce.stan, smugiPodglad: false,
    _sondaDue: false, _sondaT: -1, _smugiDue: false, _smugiPoprz: false,
    slonceStats: { klatki: 0, x: 0, y: 0, R: 0, sila: 0, welon: 0, sonda: 0 }, smugiStats: { klatki: 0, jasne: 0, ciemne: 0, kliny: 0 },
    _rzutTarczy: {}, _blaskOut: { blask: 0, welon: 0 }, _smugiOut: { jasne: 0, ciemne: 0 }, _smugiKsztalt: { kliny: 0 }
  });
  // Bez nieba gry (`scenaPlanety` z `gra` = false) tło jest nieprzezroczyste i ma własny krążek, więc drugie Słońce się nie rysuje.
  const nieboGry = !!u.widokLokalny, kierunek = new THREE.Vector3(), kernele = [];

  /**
   * Niskie Słońce świeci przez wielokrotnie grubsze powietrze, które zabiera błękit i zieleń, więc tarcza i blask czerwienieją. Przygasza je
   * już alfa nieba. `z` — sinus wysokości, `wys` — oko [m n.p.m.]. Kolumna powietrza ta sama co w `nieboGry.js`.
   */
  function czerwien(z, wys) {
    const kolumna = Math.exp(-Math.max(0, wys) / 8150) / Math.sqrt(Math.max(0, z) ** 2 + 0.0025), { rad } = SLONCE_U, { barwa } = slonce.stan;
    const g = Math.exp(-CZERWIEN[0] * kolumna), b = Math.exp(-CZERWIEN[1] * kolumna);
    rad.value.y *= g; rad.value.z *= b;
    barwa[1] *= g; barwa[2] *= b;
  }

  /**
   * Klatka: `ku` — kierunek DO Słońca w osiach sceny, `naNiebie` — czy Słońce jest na niebie (nocą świeci księżyc), `blask` — czy post
   * ma go pokazać (na mapie Słońce stoi za kamerą).
   */
  function ustaw(ku, naNiebie, blask, dt) {
    const widac = naNiebie && nieboGry;
    const c = Core3D.cameraPersp, E = u.E.value, N = u.N.value, Z = u.Z.value;
    // Kamera Core3D jest tu kopią kamery sceny: czyta ją Słońce i rysuje nią droga do gruntu (`glebiaPlanety`), także z przesuniętym kadrem mapy.
    c.fov = kamera.fov; c.aspect = kamera.aspect; c.near = kamera.near; c.far = kamera.far;
    c.view = kamera.view ? Object.assign(c.view ?? {}, kamera.view) : null;
    c.position.copy(kamera.position); c.quaternion.copy(kamera.quaternion);
    c.updateProjectionMatrix(); c.updateMatrixWorld(true);
    gwiazdy.position.copy(kamera.position);
    U.worldMat.value.set(E.x, N.x, Z.x, E.y, N.y, Z.y, E.z, N.z, Z.z);
    kierunek.copy(ku).normalize().multiplyScalar(DALEKO * R).add(kamera.position);
    slonce.update(dt, kierunek.x, kierunek.y, kierunek.z, DALEKO * R * Math.sin(KAT_SLONCA), 0, widac);
    if (widac) czerwien(ku.z / ku.length(), u.wys.value + u.baza.value);
    uAspekt.value = kamera.aspect;
    // Zero, dopóki ta klatka nie poda siły (jak `_updatePostUniforms` w Core3D).
    B.uBlask.value.w = B.uBlaskKolor.value.w = B.uSondaOn.value = B.uBlaskTarcza.value = 0;
    B.smugi.uSila.value.x = B.smugi.uSila.value.z = 0;
    widok._smugiDue = widok._sondaDue = false;
    if (widac && blask) widok._updateSunGlare(true);
  }
  /**
   * Niebo nocy z doby miasta (`G.nieboNocy`, `nieboNocy.js`), wołane po `ustaw`: `url` tekstury equirect, `jasnosc` 0…1, `gwiazdy`, `macierz` ze
   * sceny do nieba. null — mapa i lot: niebo stoi względem planety (`KOSMOS`). Sfera rysuje się także przy jasności 0, bo jej alfa mówi
   * blaskowi Słońca, że nic go nie zasłania.
   */
  function ustawNoc(n) {
    // Poza miastem kosmos ma być czarny, z samymi gwiazdami, jak w grze. Gładka treść mapy z gry dawała szarą mgłę wokół globu.
    U.brightness.value = n ? n.jasnosc : KOSMOS.jasnosc;
    U.starGain.value = n?.gwiazdy ?? KOSMOS.gwiazdy;
    if (!n) return;
    U.worldMat.value.copy(n.macierz);
    if (!n.url || n.url === adres) return;
    // Materiał sfery pamięta obiekt tekstury z budowy shadera, więc podmienia się tylko obraz w tej samej teksturze (każde niebo ma ten sam
    // rozmiar). Brak pliku zostawia obecne niebo.
    const url = adres = n.url;
    loadImageBitmap(adresPliku(url)).then(obraz => {
      if (adres !== url) { obraz.close?.(); return; }
      mapaNieba.source.dataReady = true;
      mapaNieba.image = obraz;
      zwolnijPoWyslaniu(mapaNieba).needsUpdate = true;
    }, () => console.info('Brak pliku nieba: ' + url));
  }

  /** Kernele tej klatki, dołączane do obliczeń bloomu. */
  function obliczenia() {
    kernele.length = 0;
    if (widok._sondaDue) kernele.push(B.kernel);
    if (widok._smugiDue) for (const k of B.smugi.przygotuj(cel.width, cel.height)) kernele.push(k);
    widok._smugiPoprz = widok._smugiDue;
    return kernele;
  }
  /** Wyjście postu jak w grze (`createUberPost`): scena + bloom → blask Słońca → ACES → barwa tarczy → sRGB. */
  const wyjscie = (scenaHDR, bloom, promienie) => Fn(() => {
    const s = vec4(scenaHDR).toVar(), b = vec3(bloom).toVar();
    if (promienie) s.rgb.addAssign(promienie());
    const kolor = vec4(s.rgb.add(b), s.a.add(max(b.r, max(b.g, b.b)))).toVar();
    const waga = zastosujBlaskSlonca(B, kolor, uv().toVar(), uAspekt);
    const ton = vec3(0).toVar();
    ton.assign(acesGry(max(kolor.rgb, vec3(0))));
    barwaTarczyPoKrzywej(B, ton, waga, kolor.rgb);
    return vec4(linearDoSrgb(ton), 1);
  })();
  /** Pierwsze wykonanie kerneli: ich pipeline'y powstają synchronicznie, więc na ekranie ładowania. */
  function rozgrzej(renderer) {
    renderer.compute(B.kernel);
    renderer.compute(B.smugi.przygotuj(1, 1));
  }
  return { ustaw, ustawNoc, obliczenia, wyjscie, rozgrzej, slonce, gwiazdy, blask: B, stan: widok };
}
