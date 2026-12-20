import { Group, Matrix4, Quaternion, Vector2, Vector3 } from 'three/webgpu';
import { WARIANT_INSTANCJI } from '../../3d/rozgrzewka.js';
import { ustawAtmosfereOkretow } from '../../3d/okretySzkielet/atmosfera.js';
import { efektyLadowania } from './efekty.js';
import { wirChmur } from './wirChmur.js';
import { describePlanet } from '../../3d/planetGen/planetGenSpec.js';
import { PlanetGenBaker } from '../../3d/planetGen/planetGenBaker.js';
import { probka, przygotujPole } from '../../game/planeta21/pole.js';
import { geografia, osieGlobu } from '../../game/planeta21/uklad.js';
import { scenaPlanety } from '../../../dema/planeta-seamless/planeta.js';
import { PELNY_PRZELOT, PIKSEL_SLADU } from '../../../dema/planeta-seamless/przelot.js';
import { KRES_POSWIATY } from '../../../dema/planeta-seamless/nieboGry.js';
import { wczytajDrzewaLiscie } from '../../../dema/budynki-miasta/drzewaLiscie3D.js';

// Tylko przeliczenie kamerowe do wycinania pierścieni, traw i marszu chmur.
// Cały obraz, włącznie z Atlasem, rysuje jedna kamera perspektywy Core3D.
export async function zbudujObraz(core, k, okrety) {
  const renderer = core.renderer;
  const baker = new PlanetGenBaker(renderer);
  const [buki] = await Promise.all([wczytajDrzewaLiscie(), baker.compile(['terran'])]);
  const spec = describePlanet({ type: 'terran', seed: 21 });
  const [baked] = await baker.bakeSystem([spec], { size: 2048, drainSize: 2048, cities: false });
  const pole = przygotujPole(baked.drainage, k.R, 21);
  baked.dispose();
  baker.dispose();

  const efekty = efektyLadowania(core, okrety, k, pole);
  const oko = core.cameraPersp;
  const lokalna = { isPerspectiveCamera: true, coordinateSystem: oko.coordinateSystem, aspect: oko.aspect,
    projectionMatrix: oko.projectionMatrix, projectionMatrixInverse: oko.projectionMatrixInverse,
    quaternion: new Quaternion(), matrixWorld: new Matrix4(), matrixWorldInverse: new Matrix4() };
  const geo = {}, s = {}, m = new Float64Array(9);
  const obrot = new Matrix4(), skala = new Vector3(1,1,1), poz = new Vector3(), sun = new Vector3();
  const doSrodka = new Vector3(), przod = new Vector3(), doSlonca = new Vector3();
  const bufor = new Vector2();
  const a = new Vector3(), b = new Vector3(), c = new Vector3();
  // Z osi sceny do stałych osi generatora terenu.
  osieGlobu(0, 0, m);
  const transformacja = new Matrix4().makeBasis(a.fromArray(m,6).negate(), b.fromArray(m,3), c.fromArray(m,0)).transpose();
  const slad = wirChmur(k, transformacja, okrety.fiz.modele.atlas?.mapa);
  const obraz = scenaPlanety(pole, null, false, slad, buki, lokalna, efekty.ladowisko, true, true, core.glebiaPlanety());
  const obiekty = obraz.chmuryLotu.obiekty;
  ustawAtmosfereOkretow(renderer, obiekty.widok);
  obraz.iloscKlebow(true);
  await renderer.computeAsync(obraz.wypiekFrontow);
  await renderer.computeAsync(obraz.przelot.wypiek);
  const grupa = new Group();
  grupa.name = 'Planeta 21';
  grupa.add(...obraz.scena.children);
  // Na ostatniej warstwie ciał niebo zapisuje zasłonięcie Słońca już
  // po SlonceNoweTloZa. Inaczej następny pass kasuje krycie chmury,
  // a blask w poście odcina sylwetkę okrętu ukrytego w jej wnętrzu.
  core.enableRingPlanet3D(grupa);
  core.scene.add(grupa);
  core.warmup.add({ name: grupa.name, objects: () => grupa.children, layer: 6, phase: 'loading', variant: WARIANT_INSTANCJI });
  function ustaw(slonce, czas, chmury, lot, gracz, u, czasLotu, sladWidoczny = true) {
    if (lot && gracz) {
      const p = gracz.rama.pos;
      poz.set(p[0] + u.X, p[1] + u.Y, p[2]);
      const odleglosc = oko.position.distanceTo(poz);
      obiekty.ustaw(lot.h, odleglosc, odleglosc > 100000 ? poz.project(oko) : null);
    } else obiekty.ustaw(Infinity, 0);
    const x = oko.position.x-k.x, y = oko.position.y+k.y, z = oko.position.z;
    const r = geografia(x,y,z,geo), h = r-k.R;
    // Cała kula poza stożkiem kadru. Wygaszenie obejmuje też obliczenia chmur.
    if (h >= PELNY_PRZELOT) {
      doSrodka.set(-x,-y,-z);
      oko.getWorldDirection(przod);
      const przekatna = Math.atan(Math.tan(oko.fov*Math.PI/360)*Math.sqrt(1+oko.aspect*oko.aspect));
      if (doSrodka.dot(przod) < r * Math.cos(przekatna + Math.asin((k.R+KRES_POSWIATY) / r))) {
        grupa.visible = false;
        slad.ustaw(lot, gracz, u, czasLotu, czas, sladWidoczny, false);
        obiekty.ustaw(Infinity,0);
        efekty.wylacz();
        return;
      }
    }
    grupa.visible = true;
    const wZasiegu = h < PELNY_PRZELOT || (slad.tor.liczba > 0 &&
      h - 16000 < PIKSEL_SLADU * renderer.getDrawingBufferSize(bufor).y);
    slad.ustaw(lot, gracz, u, czasLotu, czas, sladWidoczny, wZasiegu && !!chmury);
    core.markPlanetLayersActive(true, false);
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
    // Chmury, prześwit i poświata patrzą na tarczę, bez sztucznej elewacji
    // oświetlenia modeli. Blisko liczy się paralaksa z pozycji oka.
    // Przy oglądaniu całego globu terminator ma zostać na swoim miejscu.
    const dal = Math.min(1, Math.max(0, (h - PELNY_PRZELOT) / k.R));
    const lokalnie = 1 - dal*dal*(3 - 2*dal);
    doSlonca.set(slonce.x-k.x-x*lokalnie, k.y-slonce.y-y*lokalnie, -z*lokalnie).normalize();
    sun.copy(doSlonca).transformDirection(transformacja);
    obraz.ustaw(lon,lat,wys,s,sun,czas,chmury);
    efekty.ustaw(lot, gracz, czasLotu, c.dot(doSlonca), grupa, u);
  }
  // Najpierw transport, potem to samo pole kropel dla promieni i widoku.
  core.addFxStep(slad.krok);
  for (const { krok } of [obraz.promienie, obraz.chmuryLotu]) {
    core.addFxStep({ name: krok.name, warm: krok.warm, update: ctx => grupa.visible && krok.update(ctx) });
  }
  return { pole, ustaw, slad, grunt: (lon, lat) => probka(pole, lon, lat, {}) };
}
