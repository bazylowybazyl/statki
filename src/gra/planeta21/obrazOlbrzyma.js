// Obraz gazowego olbrzyma dla modułu lotu: ten sam zestaw pól co `zbudujObraz` (`obraz.js`), bez gruntu, wody i roślin.
// Scena chmur (`src/3d/olbrzymy/scena.js`) jest jedna na grę, każdy olbrzym dokłada do niej swój profil i wypiek okna.
import { Group, Matrix4, Quaternion, Vector3 } from 'three/webgpu';
import { globusLadowania } from '../../3d/planet3d.assets.js';
import { PRZEPLYWY } from '../../3d/olbrzymy/przeplywy.js';
import { scenaOlbrzymow } from '../../3d/olbrzymy/scena.js';
import { widokWGazie } from '../../3d/olbrzymy/okretyWGazie.js';
import { ustawAtmosfereOkretow } from '../../3d/okretySzkielet/atmosfera.js';
import { teren } from '../../game/planeta21/teren.js';
import { geografia, osieGlobu } from '../../game/planeta21/uklad.js';
import { SWIATLO_KADLUBA } from '../../3d/okretySzkielet/swiatloKadluba.js';
import { SWIATLO_SLONCA } from '../../data/kierunekSwiatlaSlonca.js';
import { WARIANT_INSTANCJI } from '../../3d/rozgrzewka.js';
import { PLANETY_LOTU } from './planetyLotu.js';
import { czesciPrzyAtlasie } from './efekty.js';

const NIC = { ustaw() {}, wyczysc() {}, zgas() {}, klatka() {}, okret() {}, zKroku() {}, ustawWariant() {}, reset() {} };
const gladko = t => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };

function wspolnaScena(core) {
  const obraz = scenaOlbrzymow(core), grupa = new Group();
  grupa.name = 'Chmury olbrzyma';
  grupa.add(obraz.kadr);
  // Jak niebo planet z gruntem: ostatnia warstwa ciał, żeby zasłonięcie Słońca trafiło do blasku w poście.
  core.enableRingPlanet3D(grupa);
  core.scene.add(grupa);
  core.warmup.add({ name: grupa.name, objects: () => [obraz.kadr], layer: 6, phase: 'loading', variant: WARIANT_INSTANCJI });
  core.addFxStep(obraz.krok);
  return obraz;
}

/** Scena chmur i mgła na okrętach, zanim powstanie widok powietrza w ich materiałach (`wspolne.gaz` czyta `obraz.js`). */
export function przygotujGaz(core, wspolne) {
  const obraz = wspolne.wez('scena olbrzymów', () => wspolnaScena(core));
  return wspolne.wez('mgła olbrzymów', () => {
    const mgla = { ustaw() {} };
    wspolne.gaz = widok => { Object.assign(mgla, widokWGazie(widok, obraz)); return mgla.widok; };
    return mgla;
  });
}

// Światło Słońca na kadłubach słabnie w chmurach. Lampy i okna zostają, więc skalujemy sam mnożnik Słońca, a po wyjściu wraca.
const KLUCZE = ['klucz', 'belkiKlucz'], pelne = {};
function przygasSlonce(ile) {
  for (const n of KLUCZE) {
    if (ile === null) { if (n in pelne) { SWIATLO_KADLUBA[n].value = pelne[n]; delete pelne[n]; } continue; }
    pelne[n] ??= SWIATLO_KADLUBA[n].value;
    SWIATLO_KADLUBA[n].value = pelne[n] * ile;
  }
}

export async function zbudujObrazOlbrzyma(core, k, okrety, wspolne = null) {
  const sol = PLANETY_LOTU[k.id], pole = await sol.pole(k);
  const mgla = wspolne ? przygotujGaz(core, wspolne) : null, obraz = wspolne ? wspolne.wez('scena olbrzymów') : wspolnaScena(core);
  // Gdy żadna planeta z powietrzem nie powstała wcześniej, okręty czytają samą mgłę olbrzyma.
  wspolne?.wez('widok okrętów', () => { ustawAtmosfereOkretow(core.renderer, wspolne.gaz(null)); return true; });
  const m = new Float64Array(9), a = new Vector3(), b = new Vector3(), c = new Vector3();
  osieGlobu(0, 0, m);
  const transformacja = new Matrix4().makeBasis(a.fromArray(m, 6).negate(), b.fromArray(m, 3), c.fromArray(m, 0)).transpose();
  // Mapa jest obrócona do Słońca (`ladowanie.obrot`): kula razem z nią, scena liczy długość na mapie.
  const obrotMapy = k.obrot ?? 0, co = Math.cos(obrotMapy), si = Math.sin(obrotMapy);
  const globus = globusLadowania(k, new Quaternion().setFromRotationMatrix(transformacja).invert()
    .multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), obrotMapy)));
  const [poczatek, koniec] = sol.globus;
  const opis = obraz.dodajPlanete(k.id, { profil: pole.profil, R: k.R * 0.001, cialo: globus.cialo, przeplyw: PRZEPLYWY[pole.profil.przeplyw] });
  // Przy starcie w chmurach albo pod przejściem kula jest schowana, więc klatki ładowania jej nie kompilują.
  core.warmup.add({ name: k.nazwa + ' — glob', objects: () => [globus.cialo.mesh], ortho: false, phase: 'loading' });
  const przy = okrety.fiz.modele?.atlas ? czesciPrzyAtlasie(core, okrety, k, wspolne) : null;

  const oko = core.cameraPersp, obrot = new Matrix4(), bazaQ = new Quaternion(), geo = {}, s = { x: 0, y: 0, z: 0 };
  const sun = new Vector3(), doSlonca = new Vector3(), poz = new Vector3();
  const lokalna = { projectionMatrix: oko.projectionMatrix, projectionMatrixInverse: oko.projectionMatrixInverse, quaternion: new Quaternion(), matrixWorld: new Matrix4() };
  let gotowy = !wspolne, widac = false, ostatnio = null;
  if (gotowy) obraz.wczytaj(k.id);

  function ustaw(slonce, czas, chmury, lot, gracz, u, czasLotu) {
    const x = oko.position.x - k.x, y = oko.position.y + k.y, z = oko.position.z, r = geografia(x, y, z, geo), h = r - k.R;
    const wagaKuli = gotowy && chmury ? gladko((h - poczatek) / (koniec - poczatek)) : 1;
    globus.ustaw(wagaKuli);
    if (!gotowy) return;
    widac = wagaKuli < 1;
    // Blisko chmur liczy się Słońce z miejsca oka, przy oglądaniu całej kuli terminator zostaje na swoim miejscu.
    const lokalnie = 1 - gladko((h - koniec) / k.R);
    doSlonca.set(slonce.x - k.x - x * lokalnie, k.y - slonce.y - y * lokalnie, -z * lokalnie).normalize();
    osieGlobu(geo.lon, geo.lat, m);
    obrot.makeBasis(a.fromArray(m), b.fromArray(m, 3), c.fromArray(m, 6));
    lokalna.quaternion.copy(bazaQ.setFromRotationMatrix(obrot)).invert().multiply(oko.quaternion);
    lokalna.matrixWorld.makeRotationFromQuaternion(lokalna.quaternion);
    const lon = geo.lon - obrotMapy;
    s.x = -Math.cos(lon) * Math.cos(geo.lat) * r; s.y = Math.sin(geo.lat) * r; s.z = Math.sin(lon) * Math.cos(geo.lat) * r;
    sun.copy(doSlonca).transformDirection(transformacja);
    sun.set(sun.x * co - sun.z * si, sun.y, sun.z * co + sun.x * si);
    const okret = lot && gracz ? { odleglosc: oko.position.distanceTo(poz.set(gracz.rama.pos[0] + u.X, gracz.rama.pos[1] + u.Y, gracz.rama.pos[2])) } : null;
    const dt = ostatnio === null ? 0 : Math.min(0.25, Math.max(0, czas - ostatnio));
    ostatnio = czas;
    obraz.ustaw({ lon, lat: geo.lat, h, s, sun, kamera: lokalna, czas, dt,
      wagaSceny: 1 - wagaKuli, okret });
    SWIATLO_SLONCA.przyCiele = 0;
    if (widac && lot && mgla) przygasSlonce(mgla.ustaw(opis.profil, lot.h * 0.001, c.dot(doSlonca))); else przygasSlonce(null);
    if (widac) core.markPlanetLayersActive(true, false);
    if (przy) {
      const jest = !!(lot && gracz?.d.klucz === 'atlas' && gracz.partie.grupa.visible && !lot.rozbity);
      przy.przyKadlubie.visible = jest;
      if (jest) {
        przy.przyKadlubie.matrix.copy(gracz.partie.grupa.matrix);
        przy.przyKadlubie.matrixWorldNeedsUpdate = true;
        przy.podwozie(lot);
        przy.gaz?.(lot, czasLotu, c.dot(doSlonca));
      }
    }
  }
  return { k, pole, ustaw, gotowy: () => gotowy, slad: null, plusk: null, woda: { ...NIC }, osrodek: null, wyrzut: null, zOsrodka() {}, bezOsrodka() {}, obloczki() {},
    async wczytaj({ pole: dane }, nastepna) { Object.assign(pole, dane); obraz.wczytaj(k.id); ostatnio = null; await nastepna(); gotowy = true; },
    zwolnij() { gotowy = widac = false; obraz.zwolnij(); przygasSlonce(null); if (przy) przy.przyKadlubie.visible = false; },
    grunt: (lon, lat) => teren(pole, lon, lat, {}), roslinyGotowe: () => true, jakoscChmur() {}, skalaChmur: x => obraz.ustawSkale(x), skalaGruntu() {},
    widac: () => widac, scena: obraz, opis };
}
