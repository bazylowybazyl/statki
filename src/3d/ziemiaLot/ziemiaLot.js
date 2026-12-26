// Ziemia na silniku Planety 21: wszystko, co ma ponad zwykłą planetę lotu — gryz z obu stron, zabudowa Terra Novy, ruiny
// miast i cieńsza powłoka atmosfery. Woła to i gra (`src/gra/planeta21/obraz.js`), i demo (`dema/ziemia-proba/`).
//
// Kolejność: `utworzZiemieLotu` przed `scenaPlanety` (oddaje przebieg głębi z dziurą), `wepnij(obraz)` po niej,
// w klatce `klatka(…)` zawsze i `grunt(…)` obok `obraz.ustaw`.
import { Group, SphereGeometry, Vector3, Quaternion } from 'three/webgpu';
import { Fn, cameraProjectionMatrix, max, min, uniform, vec4 } from 'three/tsl';
import { kaflePlanety, zestawPlanety } from '../planetaReguly/globZRegul.js';
import { oddajDanePoWyslaniu } from '../tsl/kopiaCpu.js';
import { utworzGryz } from './gryz3D.js';
import { utworzGruntZOrbity } from './gruntZOrbity.js';
import { utworzRuiny } from './ruiny3D.js';
import { nadOtworem } from '../../game/planeta21/ziemiaMiasta.js';
import { utworzMiasto, wczytajKatalog } from './miasto/miasto3D.js';
import { wczytajMaszyny } from './zniwiarze/dane.js';
import { utworzMaszyny } from './zniwiarze/zniwiarze3D.js';
import { utworzKorek } from './korek.js';
import { utworzTerraNove } from './terraNova/terraNova.js';

export { gotowaMapa, wczytajMaski } from './gruntZOrbity.js';
/** Liczby Ziemi z reguł na kartę (ekran ładowania). `baza` — `document.baseURI` strony. */
export async function wczytajReguly(core, baza) {
  // Liczby są już na karcie, a fizyka i ruiny mają własne pole: kopia na stronie (ok. 90 MB) jest zbędna.
  for (const t of await zestawPlanety('ziemia').wczytaj(baza)) { oddajDanePoWyslaniu(t); core.renderer.initTexture(t); }
  kaflePlanety('ziemia').stan.dane = true;
}
const OS = new Vector3(0, 1, 0);
export const DANE_ZIEMI = 'assets/planety/solar/earth/earth_lot.bin';
/** Niżej w dziurze nie ma gruntu ani nieba silnika, tylko ściany i gwiazdy w otworze [m]. */
export const DNO_NIEBA = -6000;

/** Rozpakowany plik wysokości (`scripts/planety/ziemia-lot.py`). */
export async function wczytajDaneZiemi(nazwa = null) {
  const plik = await fetch(nazwa ? DANE_ZIEMI.replace('earth_lot.bin', nazwa) : DANE_ZIEMI);
  if (!plik.ok) throw new Error('Dane wysokości Ziemi · ' + plik.status);
  return new Response(plik.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}

/** Bryły ruin (worker) i modele maszyn (plik). Czeka na nie budowa sceny na ekranie ładowania. */
export async function wczytajPowierzchnie() {
  const [katalog, maszyny] = await Promise.all([wczytajKatalog(), wczytajMaszyny()]);
  return { katalog, maszyny };
}

/**
 * core — Core3D; k — ciało { x, y, R, gryz }; globus — `globusLadowania`; orientacja — obrót osie generatora → scena
 * (Quaternion); transformacja — macierz odwrotna; `powierzchnia` — wynik `wczytajPowierzchnie`, bez niej rysują się dawne ruiny; `maski` — wynik `wczytajMaski`, drogi i odkrywki gruntu w barwach globu; `cel` — cel głębi wspólny z innymi planetami gry; `dawnyKorek` — dokłada czarny KOREK do porównania (demo).
 */
export function utworzZiemieLotu(core, k, pole, globus, orientacja, transformacja, { dawnyKorek = false, powierzchnia = null, maski = null, cel = core.glebiaPlanety() } = {}) {
  const cialo = globus.cialo, wGen = new Vector3(), sun = new Vector3();
  const gryz = utworzGryz(pole);
  gryz.ustawRozmiar(k.gryz);
  const Z = gryz.uniformy.pion;

  // Głębia gruntu dla chmur ma tę samą dziurę co obraz.
  let materialGlebi = null;
  const glebia = { ...cel, warm(obiekt) {
    if (obiekt.isMesh && !materialGlebi) { materialGlebi = obiekt.material; gryz.wytnijGrunt(materialGlebi, Z); }
    return cel.warm(obiekt);
  } };

  // Glob gry: gęstsza kula (przy 128 odcinkach cięciwa schodzi 2 km pod powierzchnię) i ta sama krawędź gryzu.
  cialo.mesh.geometry = new SphereGeometry(1, 512, 256);
  // Domyślnie grunt w barwach globu, a glob ze szczegółem gruntu. `dawna` — paleta pustyni silnika z bliska (F2 „Ziemia z bliska”).
  // Ziemia z reguł nie ma map: barwę kuli liczy jej własny materiał (`zestawZiemi.js`), a grunt bierze ten sam zestaw.
  const zRegul = k.zrodlo === 'generator' ? zestawPlanety('ziemia') : null;
  // Niewyliczalna: pole idzie do workera fizyki, a tekstury nie da się tam wysłać.
  if (zRegul && pole.gory) Object.defineProperty(pole.gory, 'karta', { value: zRegul.gory, configurable: true });
  if (zRegul && pole.rzezba) Object.defineProperty(pole.rzezba, 'tekstura', { value: zRegul.dane.tekstury[0], configurable: true });
  const gruntGlobu = k.zBliska === 'dawna' && !zRegul ? null : utworzGruntZOrbity(cialo, k.R, gryz.spieczonyGrunt(Z), maski, zRegul);
  let scenaGruntu = null;
  // Grunt kuli z pamięci kafli: reguły liczą się raz na miejsce, a piksel tylko je odczytuje.
  const kafle = zRegul ? kaflePlanety('ziemia') : null, obrotOka = new Quaternion(), okoKafli = new Vector3();
  if (kafle) core.addFxStep({ name: 'Ziemia — kafle gruntu', warm: ({ renderer }) => kafle.warm(renderer), update: ({ renderer }) => !stan.wGryzie && kafle.krok(renderer, core.frameNowMs()) });
  gryz.wytnijKule(cialo.mesh, { smuga: true, szczegol: gruntGlobu?.szczegolKuli, przed: zRegul ? gruntGlobu.przedKula : null });
  if (cialo.clouds) {
    cialo.clouds.geometry = new SphereGeometry(1.0025, 384, 192);
    gryz.wytnijKule(cialo.clouds, { kleby: gruntGlobu?.klebyKuli, plynie: true });
  }
  // Powłoka gry ma warstwę 76 km (skrót małej Ziemi). Tu niemal prawdziwa, jak niebo widziane z gruntu.
  const powloka = cialo._atmGry, dawnyKsztalt = powloka.uniforms.uAtShape.value.toArray();
  function atmosferaGry(dzisiejsza) {
    const q = powloka.uniforms.uAtShape.value;
    if (dzisiejsza) q.fromArray(dawnyKsztalt); else q.set(1.018, 0.0026, 0.21, 1.25);
    powloka.promien = q.x;
  }
  atmosferaGry(false);

  // Wnętrze w architekturze Terra Novy. Czarny KOREK z małej Ziemi tylko w demie, jako drugi styl.
  const style = { terraNova: utworzTerraNove(gryz.uniformy, cialo.uniforms) };
  if (dawnyKorek) style.korek = utworzKorek(cialo.uniforms);
  const elektrownia = new Group();
  for (const s of Object.values(style)) { s.ustawRozmiar(k.gryz); elektrownia.add(s.obiekt); gryz.zamglij(s.obiekt); }
  function ustawStyl(id) {
    for (const [nazwa, s] of Object.entries(style)) s.obiekt.visible = nazwa === id;
    stan.styl = id;
  }
  const stan = { h: 0, wGryzie: false, budzetRuin: 2.5, styl: '' };
  ustawStyl('terraNova');
  const dziura = new Group();
  dziura.name = 'Ziemia — gryz';
  dziura.add(gryz.wnetrze, elektrownia);
  elektrownia.position.set(k.x, -k.y, 0);
  elektrownia.quaternion.copy(orientacja);
  elektrownia.scale.setScalar(k.R);
  core.enableRingPlanet3D(dziura);
  core.scene.add(dziura);
  // Grunt z reguł kosztuje w każdym pikselu, a przy ringu większość kadru zasłania ring. Kula rysuje się więc po nim, razem z wnętrzem
  // gryzu (wiązka elektrowni leży na kuli). Przy zejściu, gdy kula miesza się z terenem, wszystko wraca do passa planet.
  let sama = true;
  if (zRegul) {
    const siatki = [cialo.mesh, gryz.glebiaKuli(cialo.mesh)];
    dziura.traverse(o => { if (o.isMesh) siatki.push(o); });
    core.rysujPoSwiecie?.(siatki, () => sama);
  }
  core.warmup.add({ name: dziura.name, objects: () => [gryz.wnetrze, elektrownia], layer: 6, phase: 'loading' });

  // Przy starcie pod 145 km glob jest schowany i zwykłe klatki ładowania go nie kompilują.
  core.warmup.add({ name: 'Ziemia — glob i chmury', objects: () => [cialo.mesh, ...cialo.mesh.children, cialo.clouds, cialo.halo].filter(Boolean),
    ortho: false, phase: 'loading' });

  const dal = uniform(1);
  let ruiny = null, maszyny = null, gruntSiatka = null, kamera = null;

  /**
   * Materiały sceny planety: dziura w gruncie, barwa jałowej Ziemi, ruiny, głębia nieba. Przed rozgrzewką.
   * `chmury` — obiekt `zmianaChmur` tej sceny (w grze ślad Atlasa): dostaje niebo bez chmur nad otworem.
   */
  function wepnij(obraz, chmury = null) {
    if (chmury) chmury.pogoda = gryz.pogodaBezOtworu;
    gruntSiatka = obraz.scena.children[0];
    if (gruntGlobu) obraz.uniformy.zOrbity = gruntGlobu;
    if (zRegul) { scenaGruntu = obraz; obraz.uniformy.luna = zRegul.luna; gruntGlobu.wepnijPogode(obraz.przelot.pogoda, obraz.uniformy.obloki); cialo.mesh.material.needsUpdate = cialo.mesh.visible = true; }
    gryz.uniformy.walka = obraz.uniformy.walka;            // wybuchy na ścianach gryzu i zabudowie w środku
    gryz.wytnijGrunt(gruntSiatka.material, Z, !gruntGlobu);
    if (powierzchnia) {
      ruiny = utworzMiasto(core, pole, obraz, powierzchnia.katalog, () => k.gryz);
      maszyny = utworzMaszyny(core, pole, ruiny, powierzchnia.maszyny);
      ruiny.grupa.add(...maszyny.siatki);
      ruiny.cien.start();
    } else ruiny = utworzRuiny(pole, obraz.pogoda, (lon, lat) => nadOtworem(pole.noise, k.gryz, k.R, lon, lat, 600));
    obraz.scena.add(ruiny.grupa);
    // Kwad nieba stoi na głębokości horyzontu, a przeciwległa ściana gryzu bywa dalej.
    const niebo = obraz.scena.children.find(o => o.isMesh && o.renderOrder === 10 && o.geometry.type === 'PlaneGeometry');
    const dawneNiebo = niebo.material.vertexNode;
    niebo.material.vertexNode = Fn(() => {
      const v = vec4(dawneNiebo).toVar(), q = cameraProjectionMatrix.mul(vec4(0, 0, dal.negate(), 1)).toVar();
      v.z.assign(min(1, max(v.z, q.z.div(q.w))));
      return v;
    })();
  }

  /**
   * Co klatkę, także z orbity. `oko` — kamera sceny; `x, y, z` — jej miejsce względem środka Ziemi (osie sceny);
   * `doSlonca` — kierunek w scenie; `waga` — udział globu gry 0…1; `czas` i `chmury` — jak w `obraz.ustaw`. Zwraca wagę globu po uwzględnieniu gryzu.
   */
  function klatka(oko, x, y, z, doSlonca, waga, dt, czas = 0, chmury = 1) {
    // Chmury globu płyną z tym samym wiatrem co ławice silnika, więc po godzinie nadal stoją nad tym samym miejscem.
    const kat = gruntGlobu && !zRegul ? czas * (pole.profil?.chmuryGlobu?.wiatr ?? 0) / k.R : 0;
    globus.obrotChmur?.setFromAxisAngle(OS, kat);
    gryz.uniformy.obrotChmur.value = kat;
    kamera = oko;
    sama = waga >= 1;
    wGen.set(x, y, z).applyMatrix4(transformacja);
    sun.copy(doSlonca).transformDirection(transformacja);
    // Wysokość gruntu wygładzona na 200 km: ma przesunąć rysunek globu na jego miejsce, a nie falować z każdą górą.
    if (gruntGlobu) {
      const r = wGen.length();
      gruntGlobu.klatka(transformacja, sun, wGen, pole.mapa && r < k.R + 1.6e6 && r > k.R ? gryz.wysokoscPod(wGen, r) : 0);
    }
    // Grunt pod okrętem bywa kilka kilometrów nad poziomem zera, więc piksel jest drobniejszy, niż wynika z odległości od kuli.
    if (kafle) { const r = wGen.length(); kafle.widok(okoKafli.copy(wGen).multiplyScalar(Math.max(k.R + 30, r - zRegul.dane.gruntPodOkiem.value * k.R) / r), obrotOka.copy(orientacja).invert().multiply(oko.quaternion), oko.projectionMatrix, core.composerTarget?.height || 1440); }
    // Poniżej przejścia nadpisuje to `obraz.ustaw`.
    if (scenaGruntu && waga >= 1) scenaGruntu.ustawZDaleka(wGen, sun, czas, Number(chmury));
    const g = gryz.ustaw(wGen.x, wGen.y, wGen.z, sun, 1 - waga);
    gryz.osadz(oko.position, orientacja, oko.quaternion);
    // Kula świata gryzu widziana z kamery, za progiem widoczności schowana z powrotem za horyzont.
    dal.value = g.r < k.gryz * k.R * 3 ? g.r + k.gryz * k.R * 1.3 : 1;
    gryz.uniformy.tn.waga.value = elektrownia.visible && stan.styl === 'terraNova' ? 1 : 0;
    style[stan.styl].krok(dt);
    stan.h = Math.sqrt(x * x + y * y + z * z) - k.R;
    stan.wGryzie = g.wewnatrz && stan.h < 0;
    return stan.wGryzie ? 1 : waga;
  }

  /** Obok `obraz.ustaw`: s — próbka gruntu pod kamerą, sunGen — Słońce w osiach generatora. */
  function grunt(lon, lat, wys, s, sunGen, czas) {
    // Głęboko w dziurze zostają ściany i gwiazdy w otworze. Grupa sceny znika razem z krokami chmur.
    if (stan.h < DNO_NIEBA) { gruntSiatka.parent.visible = false; return; }
    stan.nad = wys;
    Z.value.set(s.x, s.y, s.z).multiplyScalar(1 / k.R);
    gryz.podKamera(s, wys);
    if (maszyny) {
      ruiny.ustaw(lon, lat, wys, s, sunGen, czas, kamera, gruntSiatka.parent.quaternion, stan.budzetRuin);
      if (ruiny.grupa.visible) { maszyny.ustaw(ruiny.kadr, czas); ruiny.cienieKlatki(); }
    } else ruiny.ustaw(lon, lat, wys, s, sunGen, czas, stan.budzetRuin);
  }
  function ustawRozmiar(nowy) {
    k.gryz = nowy;
    gryz.ustawRozmiar(nowy);
    for (const s of Object.values(style)) s.ustawRozmiar(nowy);
    ruiny?.wyczysc(); maszyny?.wyczysc();                 // zabudowa omija otwór, więc rozstawia się od nowa
  }
  // Gra z kilkoma planetami: `pole` dostaje dane przy dolocie, a po odlocie je oddaje.
  const wczytaj = nastepna => gryz.wczytaj(nastepna), zwolnij = () => { ruiny.wyczysc(); maszyny?.wyczysc(); };
  return { glebia, wepnij, klatka, grunt, wczytaj, zwolnij, ustawRozmiar, atmosferaGry, ustawStyl, gryz, dziura, elektrownia, stan,
    get ruiny() { return ruiny; }, get maszyny() { return maszyny; } };
}
