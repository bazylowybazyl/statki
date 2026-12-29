import { Group, Matrix4, Quaternion, Vector2, Vector3 } from 'three/webgpu';
import { uniform } from 'three/tsl';
import { WARIANT_INSTANCJI } from '../../3d/rozgrzewka.js';
import { globusLadowania } from '../../3d/planet3d.assets.js';
import { mapyPlanet } from '../../3d/mapyPlanet.js';
import { odsunGlebie } from '../../3d/planet3d.assets.tsl.js';
import { zGlebiaCiala } from '../../3d/glebiaCial.js';
import { ustawAtmosfereOkretow } from '../../3d/okretySzkielet/atmosfera.js';
import { efektyLadowania } from './efekty.js';
import { Plusk } from '../../3d/plusk/plusk.js';
import { zPluskiem } from '../../3d/plusk/tafla.js';
import { Zmarszczki } from '../../3d/plusk/zmarszczki.js';
import { pluski } from './pluski.js';
import { Ocean } from '../../3d/ocean/ocean.js';
import { DanePola } from '../../3d/osrodek/danePola.js';
import { PoleOsrodka3D, ZD_F } from '../../3d/osrodek/pole3D.js';
import { zOsrodkiem } from '../../3d/osrodek/poleTSL.js';
import { WyrzutGruntu } from '../../3d/osrodek/wyrzut.js';
import { PLANETY_LOTU } from './planetyLotu.js';
import { wirChmur } from './wirChmur.js';
import { describePlanet } from '../../3d/planetGen/planetGenSpec.js';
import { PlanetGenBaker } from '../../3d/planetGen/planetGenBaker.js';
import { probka, przygotujPole, smooth, szum3D } from '../../game/planeta21/pole.js';
import { CIALA_LOTU, KRES, ORBITA, bezGruntu, geografia, gestoscPowietrza, grawitacja, osieGlobu } from '../../game/planeta21/uklad.js';
import { SWIATLO_SLONCA } from '../../data/kierunekSwiatlaSlonca.js';
import { scenaPlanety } from '../../../dema/planeta-seamless/planeta.js';
import { scenaRegolitu } from '../../../dema/planeta-seamless/scenaRegolitu.js';
import { okretWOslonie, powlokaGlobu, ustawOslone, uniformyOslony } from '../../../dema/planeta-seamless/oslonaTSL.js';
import { PELNY_PRZELOT, PIKSEL_SLADU, START_PRZELOTU } from '../../../dema/planeta-seamless/przelot.js';
import { celGruntu, gruntWSkali } from '../../../dema/planeta-seamless/gruntWSkali.js';
import { KRES_POSWIATY } from '../../../dema/planeta-seamless/nieboGry.js';
import { MOC_WALKI, walkaPlanety } from '../../../dema/planeta-seamless/walkaTSL.js';
import { cienWzgorz } from '../../../dema/planeta-seamless/cienWzgorz.js';
import { TransportPiasku } from '../../../dema/planeta-seamless/transportPiasku.js';
import { wczytajDrzewaLiscie } from '../../../dema/budynki-miasta/drzewaLiscie3D.js';
import { wczytajGestyLas } from '../../../dema/planeta-seamless/gestyLas.js';

async function powierzchnia(renderer, k) {
  if (PLANETY_LOTU[k.id]) return PLANETY_LOTU[k.id].pole(k);
  const baker = new PlanetGenBaker(renderer);
  await baker.compile(['terran']);
  const spec = describePlanet({ type: 'terran', seed: 21 });
  const [baked] = await baker.bakeSystem([spec], { size: 2048, drainSize: 2048, cities: false });
  const pole = przygotujPole(baked.drainage, k.R, 21);
  baked.dispose();
  baker.dispose();
  return pole;
}

// Chmury, ślad w nich i woda ciała bez pogody Planety 21 i bez cieczy.
const NIC = { ustaw() {}, wyczysc() {}, zgas() {}, klatka() {}, okret() {}, zKroku() {}, ustawWariant() {}, reset() {}, tor: { liczba: 0 } };

const OS_PLANETY = new Vector3(0, 1, 0);

// Tylko przeliczenie kamerowe do wycinania pierścieni, traw i marszu chmur.
// Cały obraz, włącznie z Atlasem, rysuje jedna kamera perspektywy Core3D.
//
// `wspolne` (`wspolneDlaPlanet`) — kilka planet w jednej grze: shadery powstają z opisu planety bez danych, a dane wchodzą
// przez `wczytaj`, gdy gracz do niej leci, i wychodzą przez `zwolnij`. Bez danych rysuje się sam glob.
export async function zbudujObraz(core, k, okrety, wspolne = null) {
  if (bezGruntu(k)) return (await import('./obrazOlbrzyma.js')).zbudujObrazOlbrzyma(core, k, okrety, wspolne);
  const renderer = core.renderer, powietrze = gestoscPowietrza(k) > 0;
  const [buki, pole, gestyLas] = await Promise.all([powietrze ? wczytajDrzewaLiscie() : null, wspolne ? PLANETY_LOTU[k.id].opis(k) : powierzchnia(renderer, k),
    // Bez zestawu nowego lasu zostaje dzisiejszy.
    k.id === 'planeta21' ? wczytajGestyLas('/assets/las', true).catch(e => { console.warn('Gęsty las:', e.message); return null; }) : null]);
  if (wspolne) pole.noise = wspolne.wez('szum', () => szum3D(21));
  const puste = { ...pole };
  // Pogoda, woda i rośliny Planety 21. Suchy grunt z pomiaru ma własną scenę, a powietrze najwyżej jako `profil.oslona`.
  const pogoda = powietrze && !pole.profil?.regolit, oslonaProfilu = pole.profil?.oslona, poziom = CIALA_LOTU[k.id]?.poziom ?? 0;
  let gotowy = !wspolne;

  const efekty = efektyLadowania(core, okrety, k, pole, wspolne);
  const plusk = pogoda ? new Plusk(core, { x: k.x, y: k.y, R: k.R, g: grawitacja(k) }, pole.profil?.woda) : NIC;
  const utworzFale = () => new Zmarszczki(core);
  const fale = pogoda ? (wspolne ? wspolne.wez('krótkie fale', utworzFale) : utworzFale()) : null;
  const ocean = pogoda ? (wspolne ? wspolne.wez('ocean FFT', () => new Ocean(core)) : new Ocean(core)) : null;
  const rzeka = pogoda && k.id !== 'earth' ? { wl: uniform(1), brzegi: uniform(1), g: grawitacja(k) } : null;
  const woda = pogoda ? pluski(plusk, k, pole, fale) : NIC, kadlub = new Matrix4();
  // Grunt i woda, które ustąpiły przed kadłubem (`paczka.osrodek` rdzenia). Tekstura pola jest jedna na grę: gracz rozbija się
  // na jednej planecie naraz.
  const miejsce = { x: k.x, y: k.y, R: k.R, g: grawitacja(k) }, danePola = () => new DanePola(renderer);
  const osrodek = new PoleOsrodka3D(core, miejsce, pole.profil, wspolne ? wspolne.wez('pole ośrodka', danePola) : danePola());
  const wyrzut = new WyrzutGruntu(core, miejsce, pole.profil), haki = zOsrodkiem(efekty.ladowisko, osrodek.kod);
  // Pył płynie setki metrów od krateru: grunt pod nim bierze z terenu, nie z płaszczyzny miejsca uderzenia.
  const geoPylu = {}, gruntPylu = {};
  wyrzut.grunt = (x, y, z) => { geografia(x, y, z, geoPylu); return k.R + probka(pole, geoPylu.lon, geoPylu.lat, gruntPylu).h; };
  const oko = core.cameraPersp;
  const lokalna = { isPerspectiveCamera: true, coordinateSystem: oko.coordinateSystem, aspect: oko.aspect,
    projectionMatrix: oko.projectionMatrix, projectionMatrixInverse: oko.projectionMatrixInverse,
    quaternion: new Quaternion(), matrixWorld: new Matrix4(), matrixWorldInverse: new Matrix4() };
  const geo = {}, s = {}, m = new Float64Array(9);
  const obrot = new Matrix4(), skala = new Vector3(1,1,1), poz = new Vector3(), sun = new Vector3();
  const doSrodka = new Vector3(), przod = new Vector3(), doSlonca = new Vector3();
  const bufor = new Vector2(), obieg = new Quaternion();
  const a = new Vector3(), b = new Vector3(), c = new Vector3();
  // Z osi sceny do stałych osi generatora terenu.
  osieGlobu(0, 0, m);
  const transformacja = new Matrix4().makeBasis(a.fromArray(m,6).negate(), b.fromArray(m,3), c.fromArray(m,0)).transpose();
  const slad = pogoda ? wirChmur(k, transformacja, okrety.fiz.gracz?.d ?? okrety.fiz.modele.atlas) : NIC;
  const sol = PLANETY_LOTU[k.id];
  const orientacja = new Quaternion().setFromRotationMatrix(transformacja).invert();
  const globus = sol ? globusLadowania(k, orientacja) : null;
  if (globus) [globus.poczatek, globus.koniec] = sol.globus;
  const przelot = globus?.koniec ?? PELNY_PRZELOT;
  const cel = wspolne ? wspolne.wez('głębia', () => core.glebiaPlanety()) : undefined;
  const dodatek = await sol?.dodatek?.(core, k, pole, globus, orientacja, transformacja, { cel });
  const obraz = pogoda ? scenaPlanety(pole, null, false, slad, buki, lokalna, zPluskiem({ ...haki, ocean: ocean.kod, rzeka }, plusk.tafla.kod, fale.kod), true, true,
    dodatek?.glebia ?? cel ?? core.glebiaPlanety(), globus, wspolne, { zestaw: dodatek?.zestaw, nowaTrawa: k.id === 'planeta21', gestyLas, cel: () => core.composerTarget })
    : scenaRegolitu(pole, lokalna, haki, globus, { wspolne, mapyGruntu: k.mapyGruntu, poziom, zestaw: dodatek?.zestaw });
  const { oslona } = obraz;
  const piasek = pole.profil?.pustynia ? new TransportPiasku(core, obraz, miejsce, lokalna) : null;
  // Światło wybuchów i strzałów: przed dodatkiem planety i rozgrzewką, bo materiały pytają o nie przy budowie.
  const walka = core.fx?.grid ? obraz.uniformy.walka = walkaPlanety(core.fx.grid, obraz.uniformy, cienWzgorz(obraz.wysokosc, { R: k.R, szczyt: pole.szczyt })) : null;
  // Pełna pokrywa rysuje się na globie własnym materiałem. Wchodzi przed rozgrzewką, więc glob nie kompiluje się dwa razy.
  const powloka = oslona && !oslonaProfilu.luki && globus.cialo.clouds ? powlokaGlobu(oslonaProfilu, globus.cialo.cloudUniforms.cloudTexture.value) : null;
  if (powloka) {
    // Jedna kula zamiast dwóch: pod zwartą pokrywą gruntu nie widać, a dwie kule 30 km od siebie z daleka mają tę samą głębię.
    globus.cialo.mesh.material = powloka.mat;
    globus.cialo.zaTerenem = odsunGlebie(powloka.mat);
    zGlebiaCiala(powloka.mat);
    globus.cialo.clouds.visible = false;
  }
  dodatek?.wepnij(obraz, slad);
  const obiekty = obraz.chmuryLotu?.obiekty ?? NIC;
  // Pierwsza siatka sceny to grunt, u każdej planety. Materiał ma już dodatki planety.
  const barwaGruntu = wspolne ? wspolne.wez('barwa gruntu', () => celGruntu(core)) : undefined;
  const siatka = obraz.scena.children[0], wSkali = gruntWSkali(core, siatka, obraz.uniformy, obraz.chmuryLotu?.naEkran, barwaGruntu);
  obraz.scena.add(wSkali.kadr);
  let skalaGruntu = 1;
  if (pogoda) {
    // Materiały okrętów powstają raz, a gracz może polecieć na każdą planetę, więc od razu mają wszystkie trzy mgły: chmur zwykłej
    // planety, olbrzyma (druga gałąź tego samego widoku, `okretyWGazie.js`) i osłony Wenus.
    if (wspolne) wspolne.wez('widok okrętów', () => {
      const o = wspolne.wez('osłona', uniformyOslony), widok = wspolne.gaz?.(obiekty.widok) ?? obiekty.widok;
      ustawAtmosfereOkretow(renderer, (baza, ...a) => okretWOslonie(o, widok(baza, ...a), ...a));
      return true;
    });
    else ustawAtmosfereOkretow(renderer, obiekty.widok);
    obraz.iloscKlebow(true);
    await renderer.computeAsync(obraz.wypiekFrontow);
    await renderer.computeAsync(obraz.przelot.wypiek);
  } else if (oslona && !wspolne) { ustawAtmosfereOkretow(renderer, oslona.widok); await obraz.wczytajMapy(); }
  if (!pogoda || dodatek?.zestaw) {
    // Przy starcie pod 145 km glob jest schowany, więc klatki ładowania go nie kompilują.
    core.warmup.add({ name: k.nazwa + ' — glob', objects: () => [globus.cialo.mesh, powloka ? null : globus.cialo.clouds].filter(Boolean), ortho: false, phase: 'loading' });
  }
  const grupa = new Group();
  grupa.name = k.nazwa;
  grupa.add(...obraz.scena.children);
  // Na ostatniej warstwie ciał niebo zapisuje zasłonięcie Słońca już
  // po SlonceNoweTloZa. Inaczej następny pass kasuje krycie chmury,
  // a blask w poście odcina sylwetkę okrętu ukrytego w jej wnętrzu.
  core.enableRingPlanet3D(grupa);
  core.scene.add(grupa);
  core.warmup.add({ name: grupa.name, objects: () => grupa.children, layer: 6, phase: 'loading', variant: WARIANT_INSTANCJI });
  // Kosmosu za dziennym niebem nie widać: gwiazdy gasną w `nieboGry` od kolumny powietrza 0,86, a nisko nad planetą każdy
  // promień kadru ma większą (poziomo do ok. 25 km). Przy tarczy Słońca niebo zostaje, bo świeci przez powietrze i niesie znacznik blasku.
  // Przez gryz Ziemi widać gwiazdy także w dzień.
  function kosmosZasloniety(h) {
    if (oslona) return !oslonaProfilu.luki && h - poziom < (oslonaProfilu.gora - 4) * 1000;
    if (!powietrze || k.gryz || sunZ < 0.3) return false;
    const y = Math.tan(oko.fov * Math.PI / 360), x = y * oko.aspect, e = lokalna.matrixWorld.elements, o = oko.matrixWorld.elements;
    const przod = -(doSlonca.x * o[8] + doSlonca.y * o[9] + doSlonca.z * o[10]);
    if (przod > 0 && Math.abs(doSlonca.x * o[0] + doSlonca.y * o[1] + doSlonca.z * o[2]) < przod * (x + y) &&
        Math.abs(doSlonca.x * o[4] + doSlonca.y * o[5] + doSlonca.z * o[6]) < przod * 2 * y) return false;
    // Najwyższy promień kadru: brzeg w dziewięciu punktach i środek.
    let gora = -e[10];
    for (let i = -1; i <= 1; i += 0.5) for (let j = -1; j <= 1; j += 2) {
      const a = i * x, b = j * y;
      gora = Math.max(gora, (e[2] * a + e[6] * b - e[10]) / Math.sqrt(1 + a * a + b * b));
    }
    gora = Math.max(0, gora) * 1.05;
    return Math.exp(-h / 8150) / Math.sqrt(gora * gora + 0.0025) > 0.9;
  }
  let sunZ = 0;
  let poprzednio = null;
  function ustaw(slonce, czas, chmury, lot, gracz, u, czasLotu, sladWidoczny = true) {
    if (gotowy && (wspolne || !powietrze)) SWIATLO_SLONCA.przyCiele = lot && !powietrze ? 1 - smooth(ORBITA, KRES, lot.h) : 0;
    if (gotowy) {
      // Pod zwartą pokrywą nie ma tarczy Słońca: kadłub oświetla niebo, a światło z cieniem gaśnie razem z wejściem w chmury.
      const z = lot ? (lot.h - poziom) * 0.001 : Infinity;
      SWIATLO_SLONCA.przezPowietrze = oslona ? 0.03 + 0.97 * smooth(oslonaProfilu.dol + 7, oslonaProfilu.gora + 1.5, z) : 1;
      if (oslona) oslona.o.aktywna.value = lot ? 1 - smooth(oslonaProfilu.gora + 4, oslonaProfilu.gora + 45, z) : 0;
    }
    if (!gotowy) lot = null;
    else if (lot && gracz) {
      const p = gracz.rama.pos;
      poz.set(p[0] + u.X, p[1] + u.Y, p[2]);
      const odleglosc = oko.position.distanceTo(poz);
      obiekty.ustaw(lot.h, odleglosc, odleglosc > 100000 ? poz.project(oko) : null);
    } else obiekty.ustaw(Infinity, 0);
    const x = oko.position.x-k.x, y = oko.position.y+k.y, z = oko.position.z;
    const r = geografia(x,y,z,geo), h = r-k.R;
    // Chmury, prześwit i poświata patrzą na tarczę, bez sztucznej elewacji
    // oświetlenia modeli. Blisko liczy się paralaksa z pozycji oka.
    // Przy oglądaniu całego globu terminator ma zostać na swoim miejscu.
    const dal = Math.min(1, Math.max(0, (h - przelot) / k.R));
    const lokalnie = 1 - dal*dal*(3 - 2*dal);
    s.doSlonca = doSlonca.set(slonce.x-k.x-x*lokalnie, k.y-slonce.y-y*lokalnie, (slonce.z ?? 0)-z*lokalnie).length();
    doSlonca.normalize();
    if (globus) {
      const t = Math.min(1, Math.max(0, (h - globus.poczatek) / (przelot - globus.poczatek)));
      const waga = gotowy ? t*t*(3-2*t) : 1;
      globus.ustaw(dodatek ? dodatek.klatka(oko, x, y, z, doSlonca, waga,
        Math.max(0, czasLotu - (poprzednio ?? czasLotu)), czas, chmury) : waga);
      poprzednio = czasLotu;
      if (oslona) {
        // Chmury okrążają planetę szybciej niż grunt. Pod pełną pokrywą obraca się z nimi także kula, bo też jest chmurą.
        obieg.setFromAxisAngle(OS_PLANETY, -czas / oslonaProfilu.obieg * 2 * Math.PI).premultiply(orientacja);
        globus.cialo.clouds?.quaternion.copy(obieg);
        if (powloka) {
          globus.cialo.mesh.quaternion.copy(obieg);
          obieg.invert();
          powloka.slonce.value.copy(doSlonca).applyQuaternion(obieg);
          powloka.oko.value.set(x, y, z).applyQuaternion(obieg).divideScalar(k.glob);
        }
      }
    }
    if (!gotowy) { grupa.visible = false; return; }
    // Cała kula poza stożkiem kadru. Wygaszenie obejmuje też obliczenia chmur.
    if (h >= przelot) {
      doSrodka.set(-x,-y,-z);
      oko.getWorldDirection(przod);
      const przekatna = Math.atan(Math.tan(oko.fov*Math.PI/360)*Math.sqrt(1+oko.aspect*oko.aspect));
      if ((globus && (!lot || lot.h >= przelot)) ||
          doSrodka.dot(przod) < r * Math.cos(przekatna + Math.asin((k.R+KRES_POSWIATY) / r))) {
        grupa.visible = false;
        slad.ustaw(lot, gracz, u, czasLotu, czas, sladWidoczny, false);
        obiekty.ustaw(Infinity,0);
        efekty.wylacz();
        plusk.zgas(); wyrzut.zgas(); fale?.reset(); ocean?.reset(); piasek?.reset();
        return;
      }
    }
    grupa.visible = true;
    const wZasiegu = h < przelot || (slad.tor.liczba > 0 &&
      h - 16000 < PIKSEL_SLADU * renderer.getDrawingBufferSize(bufor).y);
    slad.ustaw(lot, gracz, u, czasLotu, czas, sladWidoczny, wZasiegu && !!chmury);
    core.markPlanetLayersActive(true, false);
    const { lon, lat } = geo;
    osieGlobu(lon,lat,m);
    obrot.makeBasis(a.fromArray(m), b.fromArray(m,3), c.fromArray(m,6));
    grupa.quaternion.setFromRotationMatrix(obrot);
    walka?.klatka(grupa.quaternion);
    probka(pole,lon,lat,s,Math.max(1,h));
    const wys = Math.max(2, h - s.gladka);
    s.baza = h - wys;
    grupa.position.copy(oko.position).addScaledVector(c, -wys);
    lokalna.quaternion.copy(grupa.quaternion).invert().multiply(oko.quaternion);
    lokalna.matrixWorld.compose(poz.set(0,0,wys), lokalna.quaternion, skala);
    lokalna.matrixWorldInverse.copy(lokalna.matrixWorld).invert();
    lokalna.aspect = oko.aspect;
    sun.copy(doSlonca).transformDirection(transformacja);
    obraz.ustaw(lon,lat,wys,s,sun,czas,chmury);
    ocean?.klatka(s, wys, czas, miejsce.g);
    sunZ = c.dot(doSlonca);
    if (kosmosZasloniety(h)) core.markSkyCovered();
    // Jak chmury: w przejściu Planety 21 w glob grunt czyta jego barwę z głębi piksel w piksel.
    wSkali.ustaw(powietrze && !globus && h > START_PRZELOTU ? 1 : skalaGruntu);
    dodatek?.grunt(lon, lat, wys, s, sun, czas);
    efekty.ustaw(lot, gracz, czasLotu, sunZ, grupa, u, piasek, s, wys);
    const okret = lot && gracz;
    if (okret) {
      kadlub.copy(gracz.partie.grupa.matrix);
      kadlub.elements[12] += u.X - k.x; kadlub.elements[13] += u.Y + k.y;
    }
    woda.okret(okret ? lot : null, kadlub, czasLotu);
    const naped = okret?.partie.grupa.visible && !lot.naGruncie && !lot.rozbity && lot.nad < 2200;
    fale?.klatka(czasLotu, grupa, miejsce, naped ? efekty.strugi : null);
    const wysPx = renderer.getDrawingBufferSize(bufor).y;
    plusk.klatka(czasLotu, grupa, oko, doSlonca, wysPx);
    osrodek.klatka(czasLotu, grupa, oko, doSlonca);
    wyrzut.klatka(czasLotu, grupa, oko, doSlonca, wysPx);
  }
  /** Pakiet ośrodka z rdzenia (każdy raz; null — nic nowego). Od pierwszego pakietu znika dawny ślad wraku i jego fala. */
  let ostatniPakiet = null;
  function zOsrodka(pakiet, czas) {
    if (!pakiet || pakiet === ostatniPakiet || !gotowy) return;
    ostatniPakiet = pakiet;
    osrodek.przyjmij(pakiet, czas);
    for (let i = 0; i < (pakiet.nZd || 0); i++) wyrzut.zdarzenie(pakiet.zd, i * ZD_F, czas);
    przelaczSlad();
  }
  function bezOsrodka() { ostatniPakiet = null; osrodek.czysc(); wyrzut.czysc(); przelaczSlad(); }
  function przelaczSlad() {
    efekty.pole(osrodek.czynne); woda.wPolu?.(osrodek.czynne && osrodek.maWode);
    // Dno wykopu leży do 300 m pod poziomem morza: siatka gruntu ma sięgać dalej.
    if (obraz.uniformy.wycinki) obraz.uniformy.wycinki.zakres.dol = osrodek.czynne ? 560 : 200;
  }
  // Najpierw transport, potem to samo pole kropel dla promieni i widoku.
  if (oslona) core.addFxStep({ name: oslona.pokrywa.krok.name, warm: oslona.pokrywa.krok.warm, update: ctx => grupa.visible && oslona.pokrywa.krok.update(ctx) });
  if (pogoda) {
    core.addFxStep(slad.krok);
    for (const { krok } of [obraz.promienie, obraz.chmuryLotu]) {
      core.addFxStep({ name: krok.name, warm: krok.warm, update: ctx => grupa.visible && krok.update(ctx) });
    }
  }
  const laka = obraz.trawaNowa;
  if (laka) core.addFxStep({ name: laka.krok.name, warm: laka.krok.warm, update: ctx => grupa.visible && laka.krok.update(ctx) });
  const las = obraz.lasNowy;
  if (las) core.addFxStep({ name: las.krok.name, warm: las.krok.warm, update: ctx => grupa.visible && las.krok.update(ctx) });
  if (walka) core.addFxStep({ name: 'Planeta — cień wzgórz', warm: ({ renderer }) => walka.wzgorza.warm(renderer),
    update: ({ renderer, dt }) => grupa.visible ? walka.cienie(renderer, oko.position, dt) : (walka.wzgorza.zgas(), false) });
  // Światło wybuchów na nowej trawie i drzewach: po ich wyborze i po cieniu wzgórz.
  const oswietlane = walka ? [laka, las].filter(Boolean) : [];
  if (oswietlane.length) core.addFxStep({ name: 'Planeta 21 — światło wybuchów na roślinach', warm: ctx => { for (const r of oswietlane) r.swiatlo.warm(ctx); },
    update: ctx => { if (!grupa.visible) return; const jest = walka.wKernelu(oko.position); for (const r of oswietlane) r.swiatlo.update(ctx, jest); } });
  // Po chmurach, bo grunt czyta z nich cień i zasłonięcie.
  core.addFxStep({ name: wSkali.krok.name, warm: wSkali.krok.warm, update: ctx => grupa.visible && wSkali.krok.update(ctx) });
  /**
   * Dane planety z `pole.worker.js` na kartę, po jednej teksturze na klatkę (`nastepna` — obietnica następnej klatki), potem
   * wypieki pogody i pięter chmur. Teren rysuje się od końca wczytania.
   */
  async function wczytaj({ pole: dane, karta }, nastepna) {
    Object.assign(pole, dane);
    obraz.wczytaj(karta);
    await obraz.wczytajMapy?.();
    for (const t of obraz.tekstury) { await nastepna(); renderer.initTexture(t); }
    // Pogoda bierze się z mapy chmur globu, a daleka planeta ma ją w małym rozmiarze.
    const pusc = pogoda ? await mapyPlanet.trzymaj(k.id) : null;
    for (const wypiek of pogoda ? [obraz.wypiekFrontow, obraz.przelot.wypiek] : []) { await nastepna(); renderer.compute(wypiek); }
    pusc?.();
    await dodatek?.wczytaj(nastepna);
    await nastepna();
    if (pogoda) wspolne.ustaw(pole.profil, k.R * 0.001);
    if (oslona) ustawOslone(oslona.o, oslonaProfilu, (k.R + poziom) * 0.001);
    gotowy = true;
  }
  /** Oddaje pamięć planety: tekstury na karcie i tablice. Shadery zostają. */
  function zwolnij() {
    gotowy = grupa.visible = false;
    SWIATLO_SLONCA.przyCiele = 0; SWIATLO_SLONCA.przezPowietrze = 1;             // pisała je ta planeta, następna ustawi swoje
    slad.wyczysc(); woda.reset(); ocean?.reset(); piasek?.reset(); plusk.zgas(); efekty.wylacz(); bezOsrodka();
    obraz.zwolnij();
    dodatek?.zwolnij();
    obraz.chmuryLotu?.zwolnijEkran();
    cel?.zwolnij(); barwaGruntu?.zwolnij();
    for (const n in pole) if (!(n in puste)) delete pole[n];
    Object.assign(pole, puste);
  }
  return { k, pole, ustaw, wczytaj, zwolnij, gotowy: () => gotowy, slad: pogoda ? slad : null, plusk: pogoda ? plusk : null, woda, fale, ocean, rzeka, piasek, osrodek, wyrzut, zOsrodka, bezOsrodka, obloczki: wl => efekty.bezWody?.(!wl), grunt: (lon, lat) => probka(pole, lon, lat, {}), roslinyGotowe: () => s.roslinnoscGotowa !== false,
    /** Światło wybuchów na powierzchni (wspólne dla wszystkich planet): false — dawny obraz. */
    swiatloWalki: wl => { MOC_WALKI.value = wl ? 1 : 0; },
    /** Wybór trawy (`PRZELACZNIK_TRAWY`); null, gdy planeta ma tylko dawną. */
    ustawTrawe: laka ? w => { laka.wlaczona.value = Number(w !== 'dawna'); } : null,
    /** Wybór lasu (`PRZELACZNIK_LASU`); null, gdy planeta ma tylko dzisiejszy. */
    ustawLas: las?.ustawWariant ?? null, las,
    jakoscChmur: obraz.jakoscChmur, skalaChmur: s => { obraz.chmuryLotu?.ustawSkale(s); oslona?.pokrywa.ustawSkale(s); }, skalaGruntu: s => { skalaGruntu = s; las?.ustawZasieg(1.5 * s - 0.5); },
    // Czy w tej klatce rysuje się teren albo jego chmury, a nie sam glob z daleka.
    widac: () => grupa.visible && (siatka.visible || wSkali.kadr.visible) };
}
