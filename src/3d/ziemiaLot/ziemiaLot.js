// Ziemia na silniku Planety 21: wszystko, co ma ponad zwykłą planetę lotu — gryz z obu stron, zabudowa Terra Novy, ruiny
// miast i cieńsza powłoka atmosfery. Woła to i gra (`src/gra/planeta21/obraz.js`), i demo (`dema/ziemia-proba/`).
//
// Kolejność: `utworzZiemieLotu` przed `scenaPlanety` (oddaje przebieg głębi z dziurą), `wepnij(obraz)` po niej,
// w klatce `klatka(…)` zawsze i `grunt(…)` obok `obraz.ustaw`.
import { Group, SphereGeometry, Vector3 } from 'three/webgpu';
import { Fn, cameraProjectionMatrix, max, min, uniform, vec4 } from 'three/tsl';
import { utworzGryz } from './gryz3D.js';
import { utworzRuiny } from './ruiny3D.js';
import { utworzKorek } from './korek.js';
import { utworzTerraNove } from './terraNova/terraNova.js';

export const DANE_ZIEMI = 'assets/planety/solar/earth/earth_lot.bin';
/** Niżej w dziurze nie ma gruntu ani nieba silnika, tylko ściany i gwiazdy w otworze [m]. */
export const DNO_NIEBA = -6000;

/** Rozpakowany plik wysokości (`scripts/planety/ziemia-lot.py`). */
export async function wczytajDaneZiemi() {
  const plik = await fetch(DANE_ZIEMI);
  if (!plik.ok) throw new Error('Dane wysokości Ziemi · ' + plik.status);
  return new Response(plik.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}

/**
 * core — Core3D; k — ciało { x, y, R, gryz }; globus — `globusLadowania`; orientacja — obrót osie generatora → scena
 * (Quaternion); transformacja — macierz odwrotna; `cel` — cel głębi wspólny z innymi planetami gry; `dawnyKorek` — dokłada czarny KOREK do porównania (demo).
 */
export function utworzZiemieLotu(core, k, pole, globus, orientacja, transformacja, { dawnyKorek = false, cel = core.glebiaPlanety() } = {}) {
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
  gryz.wytnijKule(cialo.mesh, { smuga: true });
  if (cialo.clouds) {
    cialo.clouds.geometry = new SphereGeometry(1.0025, 384, 192);
    gryz.wytnijKule(cialo.clouds);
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
  core.warmup.add({ name: dziura.name, objects: () => [gryz.wnetrze, elektrownia], layer: 6, phase: 'loading' });

  // Przy starcie pod 145 km glob jest schowany i zwykłe klatki ładowania go nie kompilują.
  core.warmup.add({ name: 'Ziemia — glob i chmury', objects: () => [cialo.mesh, cialo.clouds, cialo.halo].filter(Boolean),
    ortho: false, phase: 'loading' });

  const dal = uniform(1);
  let ruiny = null, gruntSiatka = null;

  /**
   * Materiały sceny planety: dziura w gruncie, barwa jałowej Ziemi, ruiny, głębia nieba. Przed rozgrzewką.
   * `chmury` — obiekt `zmianaChmur` tej sceny (w grze ślad Atlasa): dostaje niebo bez chmur nad otworem.
   */
  function wepnij(obraz, chmury = null) {
    if (chmury) chmury.pogoda = gryz.pogodaBezOtworu;
    gruntSiatka = obraz.scena.children[0];
    gryz.wytnijGrunt(gruntSiatka.material, Z, true);
    ruiny = utworzRuiny(pole, obraz.pogoda);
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
   * `doSlonca` — kierunek w scenie; `waga` — udział globu gry 0…1. Zwraca wagę globu po uwzględnieniu gryzu.
   */
  function klatka(oko, x, y, z, doSlonca, waga, dt) {
    wGen.set(x, y, z).applyMatrix4(transformacja);
    sun.copy(doSlonca).transformDirection(transformacja);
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
    ruiny.ustaw(lon, lat, wys, s, sunGen, czas, stan.budzetRuin);
  }
  function ustawRozmiar(nowy) {
    k.gryz = nowy;
    gryz.ustawRozmiar(nowy);
    for (const s of Object.values(style)) s.ustawRozmiar(nowy);
  }
  // Gra z kilkoma planetami: `pole` dostaje dane przy dolocie, a po odlocie je oddaje.
  const wczytaj = nastepna => gryz.wczytaj(nastepna), zwolnij = () => ruiny.wyczysc();
  return { glebia, wepnij, klatka, grunt, wczytaj, zwolnij, ustawRozmiar, atmosferaGry, ustawStyl, gryz, dziura, elektrownia, stan,
    get ruiny() { return ruiny; } };
}
