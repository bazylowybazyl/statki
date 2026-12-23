// Obraz gazowego olbrzyma dla modułu lotu: ten sam zestaw pól co `zbudujObraz` (`obraz.js`), bez gruntu, wody i roślin.
// Scena chmur (`src/3d/olbrzymy/scena.js`) jest jedna na grę, każdy olbrzym dokłada do niej swój profil i wypiek okna.
import { Group, Matrix4, Quaternion, Vector3 } from 'three/webgpu';
import { globusLadowania } from '../../3d/planet3d.assets.js';
import { PRZEPLYWY } from '../../3d/olbrzymy/przeplywy.js';
import { scenaOlbrzymow } from '../../3d/olbrzymy/scena.js';
import { widokWGazie } from '../../3d/olbrzymy/okretyWGazie.js';
import { ustawAtmosfereOkretow } from '../../3d/okretySzkielet/atmosfera.js';
import { teren } from '../../game/planeta21/teren.js';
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
  const M = k.bazaMapy, a = new Vector3(), b = new Vector3(), c = new Vector3();
  // Scena chmur liczy wszystko w osiach mapy, razem z osią obrotu i fazą doby (`doba.js`). Kula stoi w tych samych osiach.
  const zMapy = new Matrix4().makeBasis(new Vector3(M[0], M[1], M[2]), new Vector3(M[3], M[4], M[5]), new Vector3(M[6], M[7], M[8]));
  const naMape = zMapy.clone().transpose(), globus = globusLadowania(k, new Quaternion().setFromRotationMatrix(zMapy));
  const [poczatek, koniec] = sol.globus;
  const opis = obraz.dodajPlanete(k.id, { profil: pole.profil, R: k.R * 0.001, cialo: globus.cialo, przeplyw: PRZEPLYWY[pole.profil.przeplyw] });
  // Przy starcie w chmurach albo pod przejściem kula jest schowana, więc klatki ładowania jej nie kompilują.
  core.warmup.add({ name: k.nazwa + ' — glob', objects: () => [globus.cialo.mesh], ortho: false, phase: 'loading' });
  const przy = okrety.fiz.modele?.atlas ? czesciPrzyAtlasie(core, okrety, k, wspolne) : null;

  const oko = core.cameraPersp, obrot = new Matrix4(), bazaQ = new Quaternion(), s = new Vector3();
  const sun = new Vector3(), doSlonca = new Vector3(), poz = new Vector3();
  const lokalna = { projectionMatrix: oko.projectionMatrix, projectionMatrixInverse: oko.projectionMatrixInverse, quaternion: new Quaternion(), matrixWorld: new Matrix4() };
  let gotowy = !wspolne, widac = false, ostatnio = null;
  if (gotowy) obraz.wczytaj(k.id);

  function ustaw(slonce, czas, chmury, lot, gracz, u, czasLotu) {
    const x = oko.position.x - k.x, y = oko.position.y + k.y, z = oko.position.z, r = Math.sqrt(x * x + y * y + z * z), h = r - k.R;
    const wagaKuli = gotowy && chmury ? gladko((h - poczatek) / (koniec - poczatek)) : 1;
    globus.ustaw(wagaKuli);
    if (!gotowy) return;
    widac = wagaKuli < 1;
    // Blisko chmur liczy się Słońce z miejsca oka, przy oglądaniu całej kuli terminator zostaje na swoim miejscu.
    const lokalnie = 1 - gladko((h - koniec) / k.R);
    doSlonca.set(slonce.x - k.x - x * lokalnie, k.y - slonce.y - y * lokalnie, -z * lokalnie).normalize();
    s.set(x, y, z).applyMatrix4(naMape);
    const lon = Math.atan2(s.z, -s.x), lat = Math.asin(Math.min(1, Math.max(-1, s.y / r)));
    // Wschód, północ i pion miejsca pod okiem.
    a.set(Math.sin(lon), 0, Math.cos(lon)).applyMatrix4(zMapy);
    c.set(x / r, y / r, z / r);
    obrot.makeBasis(a, b.crossVectors(c, a), c);
    lokalna.quaternion.copy(bazaQ.setFromRotationMatrix(obrot)).invert().multiply(oko.quaternion);
    lokalna.matrixWorld.makeRotationFromQuaternion(lokalna.quaternion);
    sun.copy(doSlonca).transformDirection(naMape);
    const okret = lot && gracz ? { odleglosc: oko.position.distanceTo(poz.set(gracz.rama.pos[0] + u.X, gracz.rama.pos[1] + u.Y, gracz.rama.pos[2])) } : null;
    const dt = ostatnio === null ? 0 : Math.min(0.25, Math.max(0, czas - ostatnio));
    ostatnio = czas;
    obraz.ustaw({ lon, lat, h, s, sun, kamera: lokalna, czas, dt,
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
    zwolnij() { gotowy = widac = false; obraz.zwolnij(k.id); przygasSlonce(null); if (przy) przy.przyKadlubie.visible = false; },
    grunt: (lon, lat) => teren(pole, lon, lat, {}), roslinyGotowe: () => true, jakoscChmur() {}, skalaChmur: x => obraz.ustawSkale(x), skalaGruntu() {},
    widac: () => widac, scena: obraz, opis };
}
