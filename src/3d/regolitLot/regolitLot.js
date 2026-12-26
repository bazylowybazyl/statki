// Merkury, Luna i Wenus bez map w grze: kula z reguł, pamięć kafli i ten sam zestaw dla gruntu pod okrętem (`regolitTSL.js`). Woła to `obraz.js` jako `dodatek` planety.
import { Quaternion, SphereGeometry, Vector3 } from 'three/webgpu';
import { kaflePlanety, zestawPlanety } from '../planetaReguly/globZRegul.js';
import { oddajDanePoWyslaniu } from '../tsl/kopiaCpu.js';

const TAU = Math.PI * 2;
// Średnia wysokość gruntu pod kamerą z tylu stopni dookoła: ma przesunąć rysunek kuli na miejsce terenu, a nie falować z każdym kraterem.
const OKOLICA = [[0, 0], [1.2, 0], [-1.2, 0], [0, 1.2], [0, -1.2]];

/**
 * `k` — ciało (`zrodlo` = 'generator'), `reguly` — id zestawu, `globus` i `transformacja` jak w `utworzZiemieLotu`, `poziom` [m] — promień odniesienia nad R,
 * `wysokosc(x, y)` — zmierzona wysokość w komórkach pola, `baza` — adres strony (dane planety).
 */
export async function utworzRegolitLotu(core, k, reguly, pole, globus, orientacja, transformacja, { poziom, wysokosc, baza }) {
  const zestaw = zestawPlanety(reguly), kafle = kaflePlanety(reguly), cialo = globus.cialo, wGen = new Vector3(), oko = new Vector3(), obrot = new Quaternion(), sun = new Vector3(), glob = k.glob ?? k.R;
  for (const t of await zestaw.wczytaj(baza)) { oddajDanePoWyslaniu(t); core.renderer.initTexture(t); }
  kafle.stan.dane = true;
  // Zwarta pokrywa ma własny materiał i zwykłą kulę chmur. Szczegóły gruntu liczymy na zapas przed wejściem w chmury.
  const pokrywa = pole.profil.oslona, pelna = pokrywa && !pokrywa.luki;
  // Na Wenus nad gruntem zostaje ta sama kula co w wersji z mapami. Kierunek próbki koryguje przecięcie promienia z kulą w materiale.
  if (!pokrywa) cialo.mesh.geometry = new SphereGeometry(1, 512, 256);
  cialo.mesh.visible = true;
  core.addFxStep({ name: k.nazwa + ' — kafle gruntu', warm: ({ renderer }) => kafle.warm(renderer), update: ({ renderer }) => kafle.krok(renderer, core.frameNowMs()) });
  // Kula rysuje się po okrętach i ringu, więc zasłonięte piksele nic nie kosztują. W przejściu w teren wraca do passa planet.
  let sama = true;
  // Chmury z prześwitami muszą zostać w tym samym passie co powierzchnia pod nimi.
  if (!cialo.clouds) core.rysujPoSwiecie?.([cialo.mesh], () => sama);
  function wysokoscPod(r) {
    if (!pole.rzezba?.wys || r > k.R + 1.6e6) return poziom;
    const lon = (Math.atan2(wGen.z, -wGen.x) / TAU + 1) % 1, lat = Math.asin(wGen.y / r) / Math.PI + 0.5; let h = 0;
    for (const [a, b] of OKOLICA) h += wysokosc((lon + a / 360) * pole.w - 0.5, (lat + b / 180) * pole.h - 0.5) / OKOLICA.length;
    return h;
  }
  // Pełny pomiar należy do terenu: wchodzi z jego danymi i z nim schodzi. Kafle liczą się wtedy od nowa, od najgrubszych, więc dziury nie widać.
  const pelny = jest => { zestaw.pelny(jest); kafle.cpu.wyczysc(); };
  return { zestaw, wepnij() { if (pole.stoki) pelny(true); }, grunt() {}, async wczytaj() { pelny(true); }, zwolnij() { pelny(false); },
    /** Co klatkę, także z orbity: kamera i Słońce w osiach planety. Oddaje wagę kuli bez zmian. */
    klatka(kamera, x, y, z, doSlonca, waga, dt, czas, chmury = 1) {
      sama = waga >= 1;
      wGen.set(x, y, z).applyMatrix4(transformacja); sun.copy(doSlonca).transformDirection(transformacja);
      const r = wGen.length(), h = wysokoscPod(r), { dane } = zestaw;
      dane.slonce?.value.copy(sun); dane.oko.value.copy(wGen).divideScalar(glob); dane.gruntPodOkiem.value = (k.R + h - glob) / glob;
      // Nad pełną pokrywą nie ma ani gruntu, ani łuny. Przy odlocie najpierw pozwól pamięci kafli zmaleć.
      if (pelna) {
        kafle.stan.czynne = !chmury || r - k.R - poziom < (pokrywa.gora + 48) * 1000 || kafle.cpu.stan.rozmiar > 0;
        if (!kafle.stan.czynne) return waga;
      }
      // W drodze pod pokrywę kafle wchodzą stopniowo.
      const skala = pelna && chmury ? Math.max(1, (r - k.R - poziom - (pokrywa.gora + 12) * 1000) / 2500) : 1;
      // Kafle liczą piksel z odległości od kuli o promieniu R, a grunt leży wyżej.
      kafle.widok(oko.copy(wGen).multiplyScalar(Math.max(k.R + 30, r - h) / r), obrot.copy(orientacja).invert().multiply(kamera.quaternion), kamera.projectionMatrix, (core.composerTarget?.height || 1440) / (skala * skala));
      return waga;
    } };
}
