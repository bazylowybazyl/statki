// Obraz Ziemi w skali lotu: silnik Planety 21 nad gruntem, model orbitalny gry z daleka, gryz z obu stron.
// Ta sama droga co `src/gra/planeta21/obraz.js` (jedna kamera i wspólny post Core3D), bez okrętu i jego śladów.
import { Group, Matrix4, Quaternion, Vector3 } from 'three/webgpu';
import { bool } from 'three/tsl';
import { WARIANT_INSTANCJI } from '../../src/3d/rozgrzewka.js';
import { globusLadowania } from '../../src/3d/planet3d.assets.js';
import { geografia, osieGlobu } from '../../src/game/planeta21/uklad.js';
import { probka } from '../../src/game/planeta21/pole.js';
import { poleZiemi } from '../../src/game/planeta21/ziemia.js';
import { DNO_NIEBA, gotowaMapa, utworzZiemieLotu, wczytajDaneZiemi, wczytajMaski, wczytajPowierzchnie, wczytajReguly } from '../../src/3d/ziemiaLot/ziemiaLot.js';
import { utworzKorek } from '../../src/3d/ziemiaLot/korek.js';
import { scenaPlanety } from '../planeta-seamless/planeta.js';
import { wczytajDrzewaLiscie } from '../budynki-miasta/drzewaLiscie3D.js';

export async function zbudujObrazZiemi(core, k, { postep = () => {} } = {}) {
  const renderer = core.renderer;
  postep('Wczytywanie wysokości lądów i dna oceanów (ETOPO 2022)…');
  const buki = wczytajDrzewaLiscie(), powierzchnia = new URLSearchParams(location.search).get('ruiny') === 'dawne' ? null : wczytajPowierzchnie();
  const zRegul = k.zrodlo === 'generator';
  const [bufor, maski, drobny, gory] = await Promise.all([wczytajDaneZiemi(), k.zBliska === 'dawna' || zRegul ? null : wczytajMaski(), zRegul ? wczytajDaneZiemi('earth_rzezba.bin') : null, zRegul ? wczytajDaneZiemi('earth_gory.bin') : null, zRegul ? wczytajReguly(core, document.baseURI) : null]);
  postep('Klimat, wydmy i spływ wody…');
  await new Promise(ok => setTimeout(ok, 20));
  const pole = poleZiemi(bufor, { gryz: 0, drobny, gory });
  if (k.zBliska === 'dawna') pole.profil.chmuryGlobu = false;
  postep('Budowa sceny planety…');
  await new Promise(ok => setTimeout(ok, 20));

  const oko = core.cameraPersp;
  const lokalna = { isPerspectiveCamera: true, coordinateSystem: oko.coordinateSystem, aspect: oko.aspect,
    projectionMatrix: oko.projectionMatrix, projectionMatrixInverse: oko.projectionMatrixInverse,
    quaternion: new Quaternion(), matrixWorld: new Matrix4(), matrixWorldInverse: new Matrix4() };
  const geo = {}, s = {}, m = new Float64Array(9);
  const obrot = new Matrix4(), skala = new Vector3(1, 1, 1), poz = new Vector3(), sun = new Vector3();
  const doSlonca = new Vector3();
  const a = new Vector3(), b = new Vector3(), c = new Vector3();
  osieGlobu(0, 0, m);
  // scena → osie generatora
  const transformacja = new Matrix4().makeBasis(a.fromArray(m, 6).negate(), b.fromArray(m, 3), c.fromArray(m, 0)).transpose();
  const orientacja = new Quaternion().setFromRotationMatrix(transformacja).invert();
  const globus = globusLadowania(k, orientacja);
  globus.poczatek = 145000; globus.koniec = 245000;

  const ziemia = utworzZiemieLotu(core, k, pole, globus, orientacja, transformacja, { dawnyKorek: utworzKorek, powierzchnia: await powierzchnia, maski });
  // W grze tym obiektem jest ślad Atlasa w chmurach. Tu tylko niebo bez chmur nad otworem.
  const bezOtworu = { gestosc: (km, baza) => baza, przecina: () => bool(false), siatkaSwiatla: true };
  const obraz = scenaPlanety(pole, null, false, bezOtworu, await buki, lokalna, null, true, true, ziemia.glebia, globus);
  ziemia.wepnij(obraz, bezOtworu);
  obraz.iloscKlebow(true);
  await gotowaMapa(globus.chmury);
  await renderer.computeAsync(obraz.wypiekFrontow);
  await renderer.computeAsync(obraz.przelot.wypiek);

  const gruntSiatka = obraz.scena.children[0], grupa = new Group();
  grupa.name = 'Ziemia — grunt i niebo';
  grupa.add(...obraz.scena.children);
  core.enableRingPlanet3D(grupa);
  core.scene.add(grupa);
  core.warmup.add({ name: grupa.name, objects: () => grupa.children, layer: 6, phase: 'loading', variant: WARIANT_INSTANCJI });
  const stan = ziemia.stan;
  function ustaw(slonce, czas, chmury, dt) {
    const x = oko.position.x - k.x, y = oko.position.y + k.y, z = oko.position.z;
    const r = geografia(x, y, z, geo), h = r - k.R;
    const t = Math.min(1, Math.max(0, (h - globus.poczatek) / (globus.koniec - globus.poczatek)));
    const waga = t * t * (3 - 2 * t);
    const lokalnie0 = Math.min(1, Math.max(0, (h - globus.koniec) / k.R));
    const lokalnie = 1 - lokalnie0 * lokalnie0 * (3 - 2 * lokalnie0);
    doSlonca.set(slonce.x - k.x - x * lokalnie, k.y - slonce.y - y * lokalnie, -z * lokalnie).normalize();
    sun.copy(doSlonca).transformDirection(transformacja);
    globus.ustaw(ziemia.klatka(oko, x, y, z, doSlonca, waga, dt, czas, chmury));
    core.markPlanetLayersActive(true, false);
    if (h >= globus.koniec || h < DNO_NIEBA) { grupa.visible = false; return stan; }
    grupa.visible = true;
    const { lon, lat } = geo;
    osieGlobu(lon, lat, m);
    obrot.makeBasis(a.fromArray(m), b.fromArray(m, 3), c.fromArray(m, 6));
    grupa.quaternion.setFromRotationMatrix(obrot);
    probka(pole, lon, lat, s, Math.max(1, h));
    const wys = Math.max(2, h - s.gladka);
    s.baza = h - wys;
    grupa.position.copy(oko.position).addScaledVector(c, -wys);
    lokalna.quaternion.copy(grupa.quaternion).invert().multiply(oko.quaternion);
    lokalna.matrixWorld.compose(poz.set(0, 0, wys), lokalna.quaternion, skala);
    lokalna.matrixWorldInverse.copy(lokalna.matrixWorld).invert();
    lokalna.aspect = oko.aspect;
    obraz.ustaw(lon, lat, wys, s, sun, czas, chmury);
    ziemia.grunt(lon, lat, wys, s, sun, czas);
    return stan;
  }
  for (const { krok } of [obraz.promienie, obraz.chmuryLotu]) {
    core.addFxStep({ name: krok.name, warm: krok.warm, update: ctx => grupa.visible && krok.update(ctx) });
  }
  return { pole, ziemia, gruntSiatka, ruiny: ziemia.ruiny, atmosferaGry: ziemia.atmosferaGry, ustaw, ustawRozmiar: ziemia.ustawRozmiar,
    gryz: ziemia.gryz, ustawStyl: ziemia.ustawStyl, grupa, dziura: ziemia.dziura, elektrownia: ziemia.elektrownia, globus, probka: s, stan };
}
