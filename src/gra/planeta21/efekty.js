import { Group, Matrix4 } from 'three/webgpu';
import { przyGruncie } from '../../3d/okretySzkielet/przyGruncie.js';
import { podmuch } from '../../3d/okretySzkielet/podmuch3D.js';
import { naciskDysz } from './strugi.js';
import { podwozieAtlasa } from '../../3d/okretySzkielet/podwozie3D.js';
import { oplywAtlasa } from '../../3d/okretySzkielet/oplyw3D.js';
import { rozstawPodpor } from '../../okrety-szkielet/przyziemienie.js';

// Ta sama interpolowana rama płyt co przy działach i dyszach. Po F9 oraz
// po zmianie gracza obraz może być innym obiektem z tą samą definicją.
export function efektyLadowania(core, okrety, k, pole) {
  const przyKadlubie = new Group();
  przyKadlubie.name = 'Atlas – lot atmosferyczny';
  przyKadlubie.matrixAutoUpdate = false;
  przyKadlubie.visible = false;
  okrety.grupa.add(przyKadlubie);
  const rozstaw = new Float64Array(12);
  const podwozie = podwozieAtlasa(core, przyKadlubie, okrety.envMap, rozstaw);
  const atlas = okrety.fiz.modele.atlas;
  const gaz = atlas && oplywAtlasa(core, przyKadlubie, atlas);
  const strugi = naciskDysz(k, pole, rozstaw);
  const grunt = przyGruncie(strugi);
  const wyrzut = podmuch(core, strugi);
  const doTeren = new Matrix4(), macierz = new Matrix4();
  let obrys;
  function wylacz() {
    przyKadlubie.visible = false;
    grunt.ustaw(null);
    wyrzut.zgas();
  }
  function ustaw(s, gracz, czas, slonce, planeta, u) {
    const atlasWLocie = !!(s && gracz?.d.klucz === 'atlas' && gracz.partie.grupa.visible);
    przyKadlubie.visible = atlasWLocie && !s.rozbity;
    if (!atlasWLocie) return wylacz();
    if (obrys !== gracz.d.obrys) {
      obrys = gracz.d.obrys;
      rozstawPodpor(obrys, rozstaw);
    }
    przyKadlubie.matrix.copy(gracz.partie.grupa.matrix);
    przyKadlubie.matrixWorldNeedsUpdate = true;
    if (przyKadlubie.visible) {
      podwozie(s);
      gaz?.(s, czas, slonce);
    }
    if (s.nad < 8400) {
      // Od środka planety do ruchomej bazy terenu pod okiem. Wszystkie
      // duże przesunięcia wykonujemy tutaj, w podwójnej precyzji.
      const p = planeta.position;
      doTeren.makeRotationFromQuaternion(planeta.quaternion);
      doTeren.setPosition(p.x-k.x,p.y+k.y,p.z).invert();
      macierz.copy(przyKadlubie.matrix);
      macierz.elements[12] += u.X-k.x;
      macierz.elements[13] += u.Y+k.y;
      macierz.premultiply(doTeren);
    }
    const moc = strugi.ustaw(s, gracz.dysze, doTeren, u, czas, przyKadlubie.matrix);
    grunt.ustaw(s, czas, macierz, rozstaw, moc, doTeren);
    if (s.nad < 4100) wyrzut.ustaw(moc, czas, slonce, planeta, doTeren);
    else wyrzut.zgas();
  }
  return { ustaw, wylacz, ladowisko: grunt.kod };
}
