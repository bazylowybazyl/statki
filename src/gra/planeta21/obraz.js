import { Group, Matrix4, Quaternion, Vector3 } from 'three/webgpu';
import { WARIANT_INSTANCJI } from '../../3d/rozgrzewka.js';
import { describePlanet } from '../../3d/planetGen/planetGenSpec.js';
import { PlanetGenBaker } from '../../3d/planetGen/planetGenBaker.js';
import { probka, przygotujPole } from '../../game/planeta21/pole.js';
import { geografia, osieGlobu } from '../../game/planeta21/uklad.js';
import { scenaPlanety } from '../../../dema/planeta-seamless/planeta.js';
import { PELNY_PRZELOT } from '../../../dema/planeta-seamless/przelot.js';
import { wczytajDrzewaLiscie } from '../../../dema/budynki-miasta/drzewaLiscie3D.js';

// Tylko przeliczenie kamerowe do wycinania pierścieni, traw i marszu chmur.
// Cały obraz, włącznie z Atlasem, rysuje jedna kamera perspektywy Core3D.
export async function zbudujObraz(core, k) {
  const renderer = core.renderer;
  const baker = new PlanetGenBaker(renderer);
  const [buki] = await Promise.all([wczytajDrzewaLiscie(), baker.compile(['terran'])]);
  const spec = describePlanet({ type: 'terran', seed: 21 });
  const [baked] = await baker.bakeSystem([spec], { size: 2048, drainSize: 2048, cities: false });
  const pole = przygotujPole(baked.drainage, k.R, 21);
  baked.dispose();
  baker.dispose();

  const oko = core.cameraPersp;
  const lokalna = { isPerspectiveCamera: true, coordinateSystem: oko.coordinateSystem, aspect: oko.aspect,
    projectionMatrix: oko.projectionMatrix, projectionMatrixInverse: oko.projectionMatrixInverse,
    quaternion: new Quaternion(), matrixWorld: new Matrix4(), matrixWorldInverse: new Matrix4() };
  const obraz = scenaPlanety(pole, null, false, null, buki, lokalna, null, true, true, core.glebiaPlanety());
  obraz.iloscKlebow(true);
  await renderer.computeAsync(obraz.wypiekFrontow);
  await renderer.computeAsync(obraz.przelot.wypiek);
  const grupa = new Group();
  grupa.name = 'Planeta 21';
  grupa.add(...obraz.scena.children);
  grupa.traverse(o => o.layers.set(3));
  core.scene.add(grupa);
  core.warmup.add({ name: grupa.name, objects: () => grupa.children, layer: 3, phase: 'loading', variant: WARIANT_INSTANCJI });
  const geo = {}, s = {}, m = new Float64Array(9);
  const obrot = new Matrix4(), skala = new Vector3(1,1,1), poz = new Vector3(), sun = new Vector3();
  const doSrodka = new Vector3(), przod = new Vector3();
  const a = new Vector3(), b = new Vector3(), c = new Vector3();
  // Z osi sceny do stałych osi generatora terenu.
  osieGlobu(0, 0, m);
  const transformacja = new Matrix4().makeBasis(a.fromArray(m,6).negate(), b.fromArray(m,3), c.fromArray(m,0)).transpose();
  function ustaw(slonce, czas, chmury) {
    const x = oko.position.x-k.x, y = oko.position.y+k.y, z = oko.position.z;
    const r = geografia(x,y,z,geo), h = r-k.R;
    // Cała kula poza stożkiem kadru. Wygaszenie obejmuje też obliczenia chmur.
    if (h >= PELNY_PRZELOT) {
      doSrodka.set(-x,-y,-z);
      oko.getWorldDirection(przod);
      const przekatna = Math.atan(Math.tan(oko.fov*Math.PI/360)*Math.sqrt(1+oko.aspect*oko.aspect));
      if (doSrodka.dot(przod) < r * Math.cos(przekatna + Math.asin(k.R / r))) {
        grupa.visible = false;
        return;
      }
    }
    grupa.visible = true;
    core.markPlanetLayersActive(false, false);
    const { lon, lat } = geo;
    osieGlobu(lon,lat,m);
    obrot.makeBasis(a.fromArray(m), b.fromArray(m,3), c.fromArray(m,6));
    grupa.quaternion.setFromRotationMatrix(obrot);
    probka(pole,lon,lat,s,Math.max(1,h));
    const wys = Math.max(2, h - s.gladka);
    s.baza = h - wys;
    grupa.position.copy(oko.position).addScaledVector(c, -wys);
    lokalna.quaternion.copy(grupa.quaternion).invert().multiply(oko.quaternion);
    lokalna.matrixWorld.compose(poz.set(0,0,wys), lokalna.quaternion, skala);
    lokalna.matrixWorldInverse.copy(lokalna.matrixWorld).invert();
    lokalna.aspect = oko.aspect;
    sun.copy(slonce).transformDirection(transformacja);
    obraz.ustaw(lon,lat,wys,s,sun,czas,chmury);
  }
  for (const { krok } of [obraz.promienie, obraz.chmuryLotu]) {
    core.addFxStep({ name: krok.name, warm: krok.warm, update: ctx => grupa.visible && krok.update(ctx) });
  }
  return { pole, ustaw };
}
