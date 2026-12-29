import { Group, Matrix4 } from 'three/webgpu';
import { przyGruncie } from '../../3d/okretySzkielet/przyGruncie.js';
import { podmuch } from '../../3d/okretySzkielet/podmuch3D.js';
import { naciskDysz } from './strugi.js';
import { podwozieOkretu } from '../../3d/okretySzkielet/podwozie3D.js';
import { klapyOkretu } from '../../3d/okretySzkielet/klapy3D.js';
import { ogienOkretu } from '../../3d/okretySzkielet/ogienWejscia/ogien.js';
import { OGIEN } from './ogienF2.js';
import { rozstawPodpor } from '../../okrety-szkielet/przyziemienie.js';
import { gestoscPowietrza } from '../../game/planeta21/uklad.js';

// Ta sama interpolowana rama płyt co przy działach i dyszach. Po F9 oraz
// po zmianie gracza obraz może być innym obiektem z tą samą definicją.
// `wspolne` — kilka planet w jednej grze: części przy kadłubie (podwozie, opływ) są jedne.
export function czesciPrzyOkrecie(core, okrety, k, wspolne = null) {
  function przyOkrecie() {
    const przyKadlubie = new Group(), rozstaw = new Float64Array(12), pierwszy = okrety.fiz.gracz?.d ?? okrety.fiz.modele.atlas;
    const wPowietrzu = wspolne || gestoscPowietrza(k) > 0;
    przyKadlubie.name = 'okręt gracza — lot atmosferyczny';
    przyKadlubie.matrixAutoUpdate = false;
    przyKadlubie.visible = false;
    // Pomiar zgodności terenu w planeta-lotu/strona.js pracuje bez modeli okrętów.
    if (!pierwszy) return { przyKadlubie, rozstaw, klatka: () => false, zgas() {} };
    okrety.grupa.add(przyKadlubie);
    const nogi = podwozieOkretu(core, przyKadlubie, okrety, rozstaw), modele = new Map();
    // Podwozie jest wspólne. Klapy i pole plazmy zależą od kształtu kadłuba.
    // Dla okrętu wybranego w F2 powstają dopiero przy wejściu w atmosferę.
    function czesci(d) {
      if (modele.has(d)) return modele.get(d);
      const grupa = new Group(), ob = d.obrys, zadania = [];
      grupa.visible = false;
      przyKadlubie.add(grupa);
      const rejestr = { addFxStep: krok => core.addFxStep?.(krok), warmup: { add(wpis) {
        const w = core.warmup.add(wpis);
        if (w?.promise) zadania.push(w.promise);
        return w;
      } } };
      const klapy = wPowietrzu && klapyOkretu(rejestr, grupa, okrety, d, nogi.material);
      const ogien = wPowietrzu && ogienOkretu(rejestr, grupa, d);
      if (ogien) ogien.styl(OGIEN.styl);
      const m = { d, grupa, klapy, ogien, gotowe: !zadania.length, rozmiar: Math.min(1, Math.max(0.3, (ob.x1 - ob.x0) / 1700)) };
      if (zadania.length) Promise.all(zadania).then(() => { m.gotowe = true; });
      modele.set(d, m);
      return m;
    }
    let aktywne = czesci(pierwszy), obrys = null;
    if (aktywne.klapy) okrety.obrazGracza()?.partie.przygotujKlapy(pierwszy);
    function zgas() { if (aktywne.ogien) aktywne.ogien.zgas(); }
    /** Klatka: `s` — migawka lotu albo null, `obraz` — obraz gracza. Zwraca, czy okręt leci w tej strefie. */
    function klatka(s, obraz, czas, slonce) {
      const jest = !!(s && obraz?.partie.grupa.visible && !s.rozbity);
      przyKadlubie.visible = jest;
      if (!jest) {
        if (obraz) obraz.partie.ustawKlapy(0);
        if (aktywne.ogien) aktywne.ogien(null, czas, slonce, obraz?.d === aktywne.d ? obraz : null);
        return false;
      }
      if (obraz.d !== aktywne.d) {
        zgas();
        aktywne.grupa.visible = false;
        aktywne = czesci(obraz.d);
      }
      const { d, grupa, klapy, ogien, rozmiar, gotowe } = aktywne;
      grupa.visible = gotowe;
      if (obrys !== d.obrys) rozstawPodpor(obrys = d.obrys, rozstaw);
      przyKadlubie.matrix.copy(obraz.partie.grupa.matrix);
      przyKadlubie.matrixWorldNeedsUpdate = true;
      nogi.ustaw(s, rozmiar);
      if (!gotowe) return true;
      if (klapy) klapy.ustaw(s, czas, obraz, OGIEN.nowy);
      if (ogien) ogien(s, czas, slonce, obraz);
      return true;
    }
    return { przyKadlubie, rozstaw, klatka, zgas };
  }
  return wspolne ? wspolne.wez('przy okręcie', przyOkrecie) : przyOkrecie();
}
export function efektyLadowania(core, okrety, k, pole, wspolne = null) {
  const { przyKadlubie, rozstaw, klatka, zgas } = czesciPrzyOkrecie(core, okrety, k, wspolne);
  const strugi = naciskDysz(k, pole, rozstaw);
  const grunt = przyGruncie(strugi, pole.profil?.slady);
  const wyrzut = podmuch(core, strugi, pole.profil?.slady);
  const doTeren = new Matrix4(), macierz = new Matrix4();
  function wylacz() {
    przyKadlubie.visible = false;
    zgas();
    grunt.ustaw(null);
    wyrzut.zgas();
  }
  function ustaw(s, gracz, czas, slonce, planeta, u, piasek, teren, wys) {
    const wLocie = !!(s && gracz?.partie.grupa.visible);
    klatka(s, gracz, czas, slonce);
    if (!wLocie) {
      piasek?.klatka(czas, planeta, teren, wys, slonce, null);
      return wylacz();
    }
    przyKadlubie.matrix.copy(gracz.partie.grupa.matrix);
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
