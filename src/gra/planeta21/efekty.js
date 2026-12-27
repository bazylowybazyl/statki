import { Group, Matrix4 } from 'three/webgpu';
import { przyGruncie } from '../../3d/okretySzkielet/przyGruncie.js';
import { podmuch } from '../../3d/okretySzkielet/podmuch3D.js';
import { naciskDysz } from './strugi.js';
import { podwozieAtlasa } from '../../3d/okretySzkielet/podwozie3D.js';
import { oplywAtlasa } from '../../3d/okretySzkielet/oplyw3D.js';
import { rozstawPodpor } from '../../okrety-szkielet/przyziemienie.js';
import { gestoscPowietrza } from '../../game/planeta21/uklad.js';

// Ta sama interpolowana rama płyt co przy działach i dyszach. Po F9 oraz
// po zmianie gracza obraz może być innym obiektem z tą samą definicją.
// `wspolne` — kilka planet w jednej grze: części przy kadłubie (podwozie, opływ) są jedne.
export function czesciPrzyAtlasie(core, okrety, k, wspolne = null) {
  function przyAtlasie() {
    const przyKadlubie = new Group(), rozstaw = new Float64Array(12), atlas = okrety.fiz.modele.atlas;
    przyKadlubie.name = 'Atlas – lot atmosferyczny';
    przyKadlubie.matrixAutoUpdate = false;
    przyKadlubie.visible = false;
    // Pomiar zgodności terenu w planeta-lotu/strona.js pracuje bez modeli okrętów.
    if (!atlas) return { przyKadlubie, rozstaw, podwozie() {}, gaz: null };
    okrety.grupa.add(przyKadlubie);
    return { przyKadlubie, rozstaw, podwozie: podwozieAtlasa(core, przyKadlubie, okrety, rozstaw),
      gaz: atlas && (wspolne || gestoscPowietrza(k) > 0) && oplywAtlasa(core, przyKadlubie, atlas) };
  }
  return wspolne ? wspolne.wez('przy Atlasie', przyAtlasie) : przyAtlasie();
}
export function efektyLadowania(core, okrety, k, pole, wspolne = null) {
  const { przyKadlubie, rozstaw, podwozie, gaz } = czesciPrzyAtlasie(core, okrety, k, wspolne);
  const strugi = naciskDysz(k, pole, rozstaw);
  const grunt = przyGruncie(strugi, pole.profil?.slady);
  const wyrzut = podmuch(core, strugi, pole.profil?.slady);
  const doTeren = new Matrix4(), macierz = new Matrix4();
  let obrys;
  function wylacz() {
    przyKadlubie.visible = false;
    grunt.ustaw(null);
    wyrzut.zgas();
  }
  function ustaw(s, gracz, czas, slonce, planeta, u, piasek, teren, wys) {
    const atlasWLocie = !!(s && gracz?.d.klucz === 'atlas' && gracz.partie.grupa.visible);
    przyKadlubie.visible = atlasWLocie && !s.rozbity;
    if (!atlasWLocie) {
      piasek?.klatka(czas, planeta, teren, wys, slonce, null);
      return wylacz();
    }
    if (obrys !== gracz.d.obrys) {
      obrys = gracz.d.obrys;
      rozstawPodpor(obrys, rozstaw);
    }
    przyKadlubie.matrix.copy(gracz.partie.grupa.matrix);
    przyKadlubie.matrixWorldNeedsUpdate = true;
    if (przyKadlubie.visible) {
      podwozie(s);
      if (gaz) gaz(s, czas, slonce);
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
    piasek?.klatka(czas, planeta, teren, wys, slonce, !s.naGruncie && !s.rozbity && s.nad < 2200 ? strugi : null);
    if (s.nad < 4100) wyrzut.ustaw(moc, czas, slonce, planeta, doTeren, piasek?.wl ? piasek.maska : null);
    else wyrzut.zgas();
  }
  return { ustaw, wylacz, strugi, ladowisko: grunt.kod, bezWody: wl => { strugi.ustawienia.bezWody = !!wl; },
    /** Grunt i woda ustąpiły naprawdę (`src/3d/osrodek/`): dawny ślad barwny wraku, fala i obłok uderzenia milkną. */
    pole: wl => { strugi.ustawienia.pole = !!wl; } };
}
