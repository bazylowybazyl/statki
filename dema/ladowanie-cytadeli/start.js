import * as THREE from 'three/webgpu';
import { Fn, cameraWorldMatrix, diffuseColor, normalWorld, output, positionView, vec4 } from 'three/tsl';
import { Core3D } from '../../src/3d/core3d.js';
import { FrameLimiter } from '../../src/render/frameLimiter.js';
import { gfxFrameLimitFps, gfxFrameLimitFromQuery, loadGfxSettings } from '../../src/game/graphicsQuality.js';
import { compileAsyncNaCelu } from '../../src/3d/rozgrzewka.js';
import { describePlanet } from '../../src/3d/planetGen/planetGenSpec.js';
import { PlanetGenBaker } from '../../src/3d/planetGen/planetGenBaker.js';
import { clamp, smooth, przygotujPole } from '../planeta-seamless/pole.js';
import { wczytajGestyLas } from '../planeta-seamless/gestyLas.js';
import { SMUGI_NISKO, planetaLadowania, krokiPlanety } from './planeta.js';
import { zwarcie } from '../planeta-seamless/roslinnosc.js';
import { wczytajDrzewaLiscie } from '../budynki-miasta/drzewaLiscie3D.js';
import { utworzCytadeleModel } from '../budowa-miasta/cytadelaModel3D.js';
import { utworzHamowanie } from '../budowa-miasta/hamowanie3D.js';
import { rekomendacje, wskazMiejsce } from './skaner.js';
import { utworzLot } from './lot.js';
import { utworzOplyw } from './oplyw.js';
import { utworzPlazmeGry } from './plazmaGry.js';
import { utworzTunel } from './tunel.js';
import { utworzPrzyziemienie } from './przyziemienie.js';
import { pylNaStoku } from './pylNaStoku.js';
import { oddzialywanie } from './oddzialywanie.js';
import { pierscienBlasku, zegarPozaru } from './pozarLasuLiczby.js';
import { utworzOgienLasu } from './ogienLasu.js';
import { wczytajOgien } from '../budowa-miasta/ogienObraz.js';
import { swiatloPozarow } from '../budowa-miasta/ogienSwiatlo.js';
import { ZANIK } from './sladChmur.js';
import { utworzKadr, czasUstawienia } from './kadr.js';
import { utworzPanel } from './panel.js';
import { utworzPerf } from './perf.js';
import { scalKadlub } from './scalKadlub.js';
import { mapaCieniaMiasta } from './cienMiasta.js';
import { ROZPOGODZENIE, utworzMiastoLadowiska } from './miasto.js';
import { utworzNiebosklon } from './niebosklon.js';
import { START_PRZELOTU } from '../planeta-seamless/przelot.js';
import { celGruntu, gruntWSkali } from '../planeta-seamless/gruntWSkali.js';
import { utworzPlynnosc } from '../../src/gra/planeta21/plynnosc.js';
import { utworzPromienieMiasta } from './promienieMiasta.js';
import { przygotujGrunt } from '../budowa-miasta/naPlanecie.js';

const canvas = document.querySelector('canvas'), hud = document.querySelector('#hud');
const ekran = document.querySelector('#start'), debug = window.__cytadela = { ready: false };
function etap(i, tekst) {
  ekran.querySelector('progress').value = i;
  ekran.querySelector('p').textContent = tekst;
}
function blad(e) {
  console.error(e);
  debug.error = e.message || String(e);
  ekran.hidden = false;
  etap(0, debug.error);
}

async function start() {
  Core3D.submitBatching = false;
  Core3D.init(canvas);
  if (!await Core3D.ready) throw Error('Ta przeglądarka nie udostępnia WebGPU.');
  const renderer = Core3D.renderer;
  renderer.autoClear = true;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  renderer.backend.trackTimestamp = false;
  etap(1, 'Wczytuję cytadelę i wyznaczam dorzecza…');
  const baker = new PlanetGenBaker(renderer);
  const [model, buki, las, ogien] = await Promise.all([utworzCytadeleModel(),
    wczytajDrzewaLiscie().catch(e => { console.warn('Brak modeli drzew.', e.message); return null; }),
    wczytajGestyLas().catch(e => { console.warn('Gęsty las niedostępny.', e.message); return null; }),
    wczytajOgien().catch(e => { console.warn('Brak zapisu ognia.', e.message); return null; }),
    baker.compile(['terran'])]);
  const spec = describePlanet({ type: 'terran', seed: 21 });
  const [baked] = await baker.bakeSystem([spec], { size: 2048, drainSize: 2048, cities: false });
  const R = spec.rKm * 1000, p = przygotujPole(baked.drainage, R, 21);
  baked.dispose();
  baker.dispose();

  etap(2, 'Skanuję teren i zasoby wokół lądowisk…');
  const miejsca = rekomendacje(p, zwarcie);
  if (!miejsca.length) throw Error('Nie znaleziono bezpiecznych lądowisk.');
  const punkty = Array.from({ length: miejsca.length + 1 }, () => ({ x: 0, y: 0, widoczny: false }));
  const trasa = Array.from({ length: 65 }, () => ({ d: 0, h: 0, x: 0, y: 0, widoczny: false }));
  const stan = { tryb: 'wybor', miejsca, cel: miejsca[0], punkty, trasa, wolna: false, pauza: false,
    obserwator: false, lawica: false, gazGry: true };
  const kamera = new THREE.PerspectiveCamera(50, 1, 1, 9 * R);
  model.ustawPoze({ klapy: 0, stopy: 0, wrota: 0, korona: 1 });
  const tunel = utworzTunel(model);
  const pyl = pylNaStoku(p), efekty = oddzialywanie(model.dysze, R, tunel, pyl.mapa), pozar = zegarPozaru(), blask = {};
  const pomiar = new URLSearchParams(location.search).get('pomiarMapy');
  const slonce = new THREE.DirectionalLight(0xffeed9, 3.18);
  // Grunt planety czyta mapę cienia i obrys miasta, więc oba powstają przed jego materiałem.
  const gruntMiasta = przygotujGrunt(mapaCieniaMiasta(slonce));
  // Droga do gruntu w pikselu, z której chmury liczą się w połowie rozdzielczości. Jej pipeline musi być gotowy przed pierwszą klatką.
  // Tak samo grunt w mniejszej rozdzielczości.
  const kompilacje = [], pilnowany = cel => {
    const { warm } = cel;
    cel.warm = o => { const gotowe = warm(o); kompilacje.push(gotowe); return gotowe; };
    return cel;
  };
  efekty.glebia = pilnowany(Core3D.glebiaPlanety());
  const planeta = planetaLadowania(p, kamera, efekty, buki, las,
    () => Core3D.composerTarget, pomiar !== 'wzorzec', gruntMiasta.teren, gruntMiasta.noc);
  const { scena } = planeta;
  // Pożary miasta świecą na grunt, las i ściany przez siatkę świateł gry. Wpina się w materiały planety, więc przed pierwszym rysunkiem.
  const swiatloOgnia = new URLSearchParams(location.search).get('swiatloOgnia') === '0' ? null : swiatloPozarow({ core: Core3D, planeta, kamera });
  // Regulator płynności z gry: gdy karta nie nadąża, chmury i cieniowanie gruntu schodzą z rozdzielczości, a miasto, korony i krawędzie
  // gór zostają ostre. Otwory tuneli wchodzą też maską, bo odczyt z mniejszego celu nie zna odrzuconych pikseli.
  scena.children[0].material.maskNode = gruntMiasta.tunele.pozaOtworem;
  const wSkali = gruntWSkali(Core3D, scena.children[0], planeta.uniformy, planeta.chmuryLotu?.naEkran, pilnowany(celGruntu(Core3D)));
  scena.add(wSkali.kadr);
  let skalaGruntu = 1;
  const plynnosc = utworzPlynnosc(Core3D, {
    skalaChmur: s => planeta.chmuryLotu?.ustawSkale(s),
    skalaGruntu(s) { skalaGruntu = s; planeta.lasNowy?.ustawZasieg(1.5 * s - 0.5); },
    widac: () => scena.children[0].visible || wSkali.kadr.visible
  }, { najwyzej: KLATEK });
  const niebosklon = utworzNiebosklon({ kamera, scena, R, u: planeta.uniformy });
  etap(3, 'Wyznaczam układ chmur nad planetą…');
  await renderer.computeAsync(planeta.wypiekFrontow);
  if (planeta.przelot) await renderer.computeAsync(planeta.przelot.wypiek);
  const silniki = utworzHamowanie({ dysze: model.dysze, dopasujDoStoku: pyl.dopasujDoStoku, pylObjetosciowy: true });
  const oplyw = utworzOplyw(model, tunel);
  // Gaz, iskry i żar jak na okrętach w grze. Kroki strony woła ta strona, więc krok kernela trafia na jej listę.
  const krokiGazu = [];
  const plazma = utworzPlazmeGry({ addFxStep: k => krokiGazu.push(k), warmup: { add() {} } }, model);
  // Najpierw bryła gazu i położenie końcówek klap z oryginalnego GLB.
  scalKadlub(model);
  // Mapa obejmuje całą Iglicę z rozłożonymi klapami, także w przechyle.
  slonce.castShadow = true;
  Object.assign(slonce.shadow.camera, { left: -260, right: 260, bottom: -260, top: 260, near: 1, far: 1050 });
  slonce.shadow.camera.updateProjectionMatrix();
  slonce.shadow.normalBias = 0.24;
  slonce.shadow.bias = -0.00012;
  const niebo = new THREE.HemisphereLight(0xafcfff, 0x7487ad, 0.65);
  niebo.position.set(0, 0, 1);
  // Jak dla koron drzew, marsz przez chmurę kończy się na pierwszej
  // powierzchni. Pozycja z widoku zachowuje szczegóły nawet na orbicie.
  model.material.outputNode = Fn(() => {
    const lok = cameraWorldMatrix.mul(vec4(positionView, 1)).xyz;
    const swiatlo = planeta.pogoda.cien(lok).mul(0.66).add(0.34);
    // Chmury tłumią odbicie słońca, okna i żar dysz świecą również w cieniu.
    const emisja = model.material.emissiveNode;
    const pozar = diffuseColor.rgb.mul(efekty.ladowisko.pozar.swiatloKadluba(lok, normalWorld));
    return vec4(planeta.pogoda.widokKadluba(lok, output.rgb.sub(emisja).mul(swiatlo).add(emisja).add(pozar)), 1);
  })();
  model.grupa.add(silniki.statek, oplyw.grupa);
  scena.add(model.grupa, silniki.ziemia, niebo, slonce, slonce.target);
  // Płomienie, iskry i dym nad lasem wokół lądowiska.
  const ogienLasu = ogien && utworzOgienLasu({ atlasy: ogien, planeta, ladowisko: efekty.ladowisko, srodek: () => silniki.ziemia.position, p, kamera });
  if (ogienLasu) scena.add(ogienLasu.grupa);
  const kadr = utworzKadr(p, kamera, planeta, model, silniki, efekty, slonce, stan);
  const promienie = utworzPromienieMiasta({ cel: Core3D.composerTarget, planeta, kamera, grunt: gruntMiasta });
  const przyziemienie = utworzPrzyziemienie(Core3D, scena, kamera, model, silniki, efekty.ladowisko, p, niebosklon, promienie);
  const miasto = utworzMiastoLadowiska({ core: Core3D, scena, kamera, planeta, p, slonce, polkula: niebo, model, grunt: gruntMiasta, swiatloOgnia, wiatr: ogienLasu?.wiatr, kadr, stan, hud, naMape,
    // Pomiary mapy i lotu mierzą samą planetę.
    wstrzymaj: pomiar !== null });
  // Przełącznik „Promienie Słońca” strony budowy.
  miasto.G.promienie = promienie;
  function rozmiar() {
    renderer.setPixelRatio(Math.min(1.5, devicePixelRatio));
    renderer.setSize(innerWidth, innerHeight, false);
    przyziemienie.rozmiary();
    kadr.okno(innerWidth, innerHeight);
  }
  rozmiar();

  const kuSloncu = new THREE.Vector3();
  let kurs, lot = null, t = 0, czas = 0, numer = 0, nadGruntem, ustawienie;
  const poza = {};
  function zaplanuj(m, orbitalny = stan.orbitalny ?? false) {
    stan.cel = m;
    stan.orbitalny = orbitalny;
    ustawienie = czasUstawienia(orbitalny);
    kurs = utworzLot({ R, grunt: m.wysokosc, orbitalny });
    const f = {};
    for (let i = 0; i < trasa.length; i++) {
      kurs.stan(i === trasa.length - 1 ? kurs.przyziemienie : i * 0.5, f);
      trasa[i].d = f.d;
      trasa[i].h = m.wysokosc + f.h;
    }
  }
  zaplanuj(stan.cel);
  function wybierz(i) {
    if (stan.tryb !== 'wybor' || !miejsca[i]) return;
    if (stan.cel !== miejsca[i] && !miasto.zalozone) zaplanuj(miejsca[i]);
    if (stan.wolna) kadr.zmienKamere();
    if (!punkty[i].widoczny) kadr.pokaz(stan.cel);
  }
  function laduj() {
    if (stan.tryb === 'wybor' && miasto.zalozone) { doMiasta(); return; }
    if (stan.tryb !== 'wybor' || stan.cel.powod) return;
    // Gracz może rozpocząć lot w trakcie powrotu z podglądu na mapę.
    if (!stan.wolna) kadr.reset();
    lot = kurs;
    efekty.chmury.przygotuj(lot, stan.cel);
    pyl.przygotuj(stan.cel);
    pozar.zacznij(lot);
    ogienLasu?.zacznij(stan.cel, pozar.start);
    t = 0;
    stan.tryb = 'lot';
    stan.pauza = false;
  }
  function powrot() {
    lot = null;
    pozar.zacznij(null);
    efekty.chmury.przygotuj(null);
    t = 0;
    stan.tryb = 'wybor';
    stan.pauza = false;
    kadr.reset();
  }
  function pauza() {
    if (stan.tryb === 'lot') stan.pauza = !stan.pauza;
  }
  function pomin() {
    if (stan.tryb !== 'lot') return;
    t = lot.czas + ustawienie;
    pozar.pomin();
    stan.pauza = false;
  }
  function buduj() {
    if (stan.tryb === 'grunt') miasto.zaloz();
  }
  // Mapa planety z budowy i z powrotem. Miasto stoi tam, gdzie wylądowała cytadela, więc cel lotu wraca razem z nim.
  function naMape() {
    miasto.wyjdz();
    powrot();
    kadr.pokaz(stan.cel);
  }
  function doMiasta() {
    zaplanuj(miasto.zalozone);
    lot = kurs;
    efekty.chmury.przygotuj(null);
    t = lot.czas + ustawienie + ZANIK;
    pyl.przygotuj(stan.cel);
    pozar.zacznij(lot);
    ogienLasu?.zacznij(stan.cel, pozar.start);
    pozar.dopalony();
    miasto.wroc();
  }
  function skan(x, y) {
    // Miasto już stoi, więc klik nie zmienia miejsca. Panel mówi dlaczego, a licznik zwraca na to uwagę.
    if (miasto.zalozone) { stan.klikBezZmiany = (stan.klikBezZmiany ?? 0) + 1; return; }
    const m = kadr.traf(x, y);
    if (m) zaplanuj(wskazMiejsce(p, zwarcie, m.lon, m.lat));
  }
  function zmienTor(orbitalny) {
    if (stan.tryb === 'wybor' && orbitalny !== stan.orbitalny) zaplanuj(stan.cel, orbitalny);
  }
  const panel = utworzPanel(hud, { wybierz, laduj, powrot, pauza, buduj, pomin, zmienTor, kamera: kadr.zmienKamere,
    zZiemi: kadr.zZiemi, zmienPlazme: v => { stan.gazGry = v; plazma.wlacz(v); }, pogoda: () => { if (!lot) stan.lawica = !stan.lawica; } });
  function aktualizuj(dt) {
    kurs.stan(clamp(t - ustawienie, 0, kurs.czas), stan);
    if (lot) {
      efekty.chmury.ustaw(t - ustawienie, stan.czasFizyki + Math.max(0, t - ustawienie - lot.czas));
      stan.postep = Math.min(1, t / (lot.czas + ustawienie));
      if (t < ustawienie) { stan.faza = stan.orbitalny ? 'Ustawianie kursu' : 'Zawis nad celem'; stan.tempo = 1; }
      if (stan.tryb !== 'budowa') stan.tryb = stan.postep === 1 ? 'grunt' : 'lot';
    }
    gruntMiasta.teren.klatka(dt);
    // Las stoi wokół lądowiska, więc ruch kamery nad miastem niczego nie dosiewa. Sieje się już na mapie i w locie.
    planeta.lasNowy?.zakotwicz(stan.cel.lon, stan.cel.lat);
    miasto.wTle();
    const wBudowie = stan.tryb === 'budowa';
    nadGruntem = wBudowie ? miasto.klatka(czas, dt) : kadr.ustaw(stan, t, dt, czas);
    // Ławica jest pokazem przebicia chmur. Nad placem budowy rozchodzi się powoli w naturalną pogodę.
    efekty.chmury.krokLawicy(dt, stan.lawica && !wBudowie, wBudowie ? ROZPOGODZENIE : undefined);
    // Las płonie według toru, a po nim według zegara strony albo miasta (`pozarLasu.js`).
    pozar.klatka(stan.tp, lot ? t - ustawienie - lot.czas : 0, wBudowie ? dt * miasto.predkosc : null);
    efekty.ladowisko.pozar.ustaw(pozar.czas, pozar.start, pierscienBlasku(pozar.czas, pozar.start, blask), gruntMiasta.noc.U.swiatlo.value,
      Math.min(1.2, przyziemienie.hamowanie.ham || 0), przyziemienie.hamowanie.wys, miasto.dni);
    const korona = 1 - smooth(0.65, 5.85, stan.tp), wrota = smooth(3.2, 6.25, stan.tp);
    if (poza.klapy !== stan.klapy || poza.stopy !== stan.stopy || poza.korona !== korona || poza.wrota !== wrota) {
      poza.klapy = stan.klapy; poza.stopy = stan.stopy;
      poza.korona = korona; poza.wrota = wrota;
      model.ustawPoze(poza);
    }
    let wysokoscSlonca = slonce.position.z;
    if (wBudowie) {
      // Światło miasta, pora dnia i mapa cienia należą do budowy (`naPlanecie.js`).
      wysokoscSlonca = miasto.slonce.z;
      model.U.uNoc.value = miasto.noc;
    } else {
      model.U.uNoc.value = 0.17 + 0.45 * smooth(8000, 120000, stan.h);
      slonce.target.position.set(0, 0, 145).applyQuaternion(model.grupa.quaternion).add(model.grupa.position);
      slonce.position.multiplyScalar(520).add(slonce.target.position);
      slonce.intensity = 3.18 * smooth(-0.02, 0.15, wysokoscSlonca);
    }
    // Przy plazmie z gry osłona żarzy się tym samym członem co blachy okrętów (`plazmaGry.js`).
    model.U.uOslona.value = stan.gazGry ? 0 : stan.oslona;
    model.ustawLod(innerHeight * 310 / Math.max(1, kamera.position.distanceTo(model.grupa.position)), 185);
    przyziemienie.ustaw(stan, czas, lot, wysokoscSlonca);
    oplyw.ustaw(stan, t - ustawienie, stan.gazGry);
    plazma.ustaw(stan, t - ustawienie, wysokoscSlonca);
    // Prawdziwy kierunek Słońca, także spod horyzontu: nocą to samo światło sceny jest już księżycem.
    const doba = wBudowie ? miasto.G.doba : null;
    if (doba) kuSloncu.fromArray(doba.slonce).applyQuaternion(miasto.G.grupa.quaternion);
    else kuSloncu.copy(planeta.uniformy.sun.value);
    const ksiezyc = (doba ?? (stan.przyMiescie > 0 ? stan.doba : null))?.slonce[2] < -0.06;
    niebosklon.ustaw(kuSloncu, !ksiezyc, !stan.mapa, dt);
    niebosklon.ustawNoc(doba ? miasto.G.nieboNocy : null);
    SMUGI_NISKO.dzien = 1 - (doba?.ksiezyc ?? 0);
    promienie.ustaw(wBudowie);
    if (ogienLasu) {
      const kierunek = planeta.uniformy.sun.value;
      ogienLasu.klatka({ t: pozar.czas, slonce: kierunek, noc: gruntMiasta.noc.U.swiatlo.value, dzien: smooth(-0.12, 0.3, kierunek.z), mgla: MGLA_OGNIA, widac: !stan.mapa });
    }
    panel.ustaw(stan);
  }

  etap(4, 'Przygotowuję atmosferę, osłonę i napęd…');
  aktualizuj(0);
  const kontekst = { renderer };
  const kroki = [tunel.krok, ...krokiGazu, miasto.krok, ...krokiPlanety(planeta), ...(swiatloOgnia ? [swiatloOgnia.krok] : []), ...(ogienLasu ? [ogienLasu.krok] : []), wSkali.krok];
  swiatloOgnia?.podlacz(() => miasto.ogien?.swiatla, miasto.G.grupa.matrixWorld, gruntMiasta.noc.U.swiatlo.value);
  for (const krok of kroki) {
    Core3D.addFxStep(krok);
    krok.warm(kontekst);
  }
  Core3D.warmup.add({ name: 'Cytadela, wejście w atmosferę i Planeta 21', objects: () => scena.children, phase: 'loading', shadow: true });
  const ukryte = scena.children.filter(o => !o.visible);
  for (const o of ukryte) o.visible = true;
  const odrzucane = [];
  model.grupa.traverse(o => {
    if (o.isMesh && o.frustumCulled) { odrzucane.push(o); o.frustumCulled = false; }
  });
  const przywroc = [model.rozgrzewka(), silniki.rozgrzewka(), oplyw.rozgrzewka(), plazma.rozgrzewka(), ...(ogienLasu ? [ogienLasu.rozgrzewka()] : [])];
  try {
    await Promise.all(kompilacje);
    await compileAsyncNaCelu(renderer, scena, kamera);
    await przyziemienie.rozgrzej();
    // Pierwszy rysunek z obiema wersjami kadłuba uruchamia również
    // materiał głębi cienia, którego compileAsync nie zawsze odwiedza.
    efekty.ladowisko.hdr.value = 1;
    przyziemienie.rysuj();
  }
  finally {
    for (const o of odrzucane) o.frustumCulled = true;
    for (const fn of przywroc) fn();
    for (const o of ukryte) o.visible = false;
  }
  window.addEventListener('resize', rozmiar);
  const perf = utworzPerf(hud);
  document.addEventListener('visibilitychange', perf.reset);
  sterowanie(stan, kadr, skan, pauza, perf);
  debug.miasto = miasto;
  const fps = gfxFrameLimitFps(gfxFrameLimitFromQuery(location.search) ?? loadGfxSettings(localStorage).frameLimit);
  const limiter = new FrameLimiter({ fps });
  let poprzednia = 0;
  function klatka(ms) {
    if (!debug.pomiar?.stop && limiter.tick(ms)) {
      const dt = poprzednia ? Math.min(0.1, (ms - poprzednia) * 0.001) : 0;
      poprzednia = ms;
      if (!stan.pauza) {
        czas += dt;
        if (lot) t += dt;
      }
      try {
        aktualizuj(dt);
        // W przejściu w glob grunt czyta jego barwę piksel w piksel, więc zostaje pełny.
        const { wys, baza } = planeta.uniformy;
        wSkali.ustaw(wys.value + baza.value > START_PRZELOTU ? 1 : skalaGruntu);
        Core3D._gpuTimerGate();
        for (let i = 0; i < kroki.length; i++) kroki[i].update(kontekst);
        przyziemienie.rysuj();
        Core3D._gpuTimerAfterRender();
        plynnosc.klatka(ms);
        perf.klatka(ms);
      } catch (e) { blad(e); return; }
      numer++;
      if (numer === 1) { ekran.hidden = true; debug.ready = true; }
    }
    requestAnimationFrame(klatka);
  }
  debug.plazma = v => { if (v !== undefined) { stan.gazGry = !!v; plazma.wlacz(!!v); } return plazma.stan(); };
  debug.zmierzGaz = () => tunel.zmierz(renderer);
  if (pomiar !== null) debug.pomiar = { kadr, planeta, renderer, oplyw, plazma, zegar: s => { czas = s; } };
  debug.stats = () => ({ ...stan, t, numer, nadGruntem, koniec: lot?.czas, dotyk: lot?.przyziemienie,
    gestyLas: !!planeta.lasNowy?.wlaczona.value, nowaTrawa: !!planeta.trawaNowa.wlaczona.value,
    zaplon: lot?.zaplon, hamowanie: przyziemienie.hamowanie,
    obrot: kamera.quaternion.toArray(), pozycja: model.grupa.position.toArray() });
  debug.czasLotu = sekundy => {
    if (!lot) throw Error('Najpierw wybierz miejsce i rozpocznij lądowanie.');
    t = clamp(sekundy + ustawienie, 0, lot.czas + ustawienie + ZANIK);
    stan.pauza = true;
  };
  debug.ogienLasu = () => ogienLasu?.licznik(renderer);
  debug.plynnosc = tryb => { if (tryb) plynnosc.ustawTryb(tryb); return { ...plynnosc.stan(), karta: +(Core3D.gpuFrameMs + Core3D.gpuComputeMs).toFixed(2) }; };
  debug.pozar = s => { if (s !== undefined) pozar.ustaw(s); return { czas: pozar.czas, start: pozar.start, ...blask }; };
  requestAnimationFrame(klatka);
}

/** Do ilu klatek na sekundę regulator obniża ostrość chmur i gruntu. Wyżej miasto wygląda tak samo, a traci się szczegół. */
const KLATEK = 100;

/** Powietrze między okiem a ogniem: barwa i gęstość na metr, jak mgła lasu przy ziemi. */
const MGLA_OGNIA = [0.42, 0.55, 0.74, 2.6e-5];

/** Tyle pikseli CSS wolno przesunąć mysz (palec) od wciśnięcia, żeby to nadal było kliknięcie, a nie obrót globu. */
const PROG_KLIKU = { mouse: 8, pen: 8, touch: 14 };

function sterowanie(stan, kadr, skan, pauza, perf) {
  let gest = null, alt = false;
  canvas.oncontextmenu = e => e.preventDefault();
  // W budowie miasta ta sama kanwa i klawisze należą do narzędzi budowy (`budowa-miasta.js`).
  const budowa = () => stan.tryb === 'budowa';
  canvas.onwheel = e => {
    if (budowa()) return;
    e.preventDefault();
    kadr.zmienZoom(e.deltaY * (e.deltaMode === 1 ? 16 : 1), e.clientX, e.clientY);
  };
  canvas.onpointerdown = e => {
    if (budowa() || gest || (e.button !== 0 && e.button !== 2)) return;
    gest = { id: e.pointerId, x: e.clientX, y: e.clientY, prawy: e.button === 2, x0: e.clientX, y0: e.clientY, ciagnie: false };
    canvas.setPointerCapture(e.pointerId);
  };
  canvas.onpointermove = e => {
    if (gest?.id !== e.pointerId) return;
    // Liczy się odległość od miejsca wciśnięcia, nie długość drogi: przy zaciętej klatce drżenie ręki sumowało się i klik ginął.
    if (!gest.ciagnie) {
      const x = e.clientX - gest.x0, y = e.clientY - gest.y0, prog = PROG_KLIKU[e.pointerType] ?? 8;
      if (!gest.prawy && x * x + y * y < prog * prog) return;
      gest.ciagnie = true;
    }
    const dx = e.clientX - gest.x, dy = e.clientY - gest.y;
    gest.x += dx; gest.y += dy;
    if (stan.tryb === 'wybor' && !stan.wolna && !gest.prawy) kadr.obrotMapy(dx, dy);
    else if (gest.prawy || e.pointerType === 'touch') kadr.przeciagaj(dx, dy, e.shiftKey);
  };
  canvas.onpointerup = e => {
    if (gest?.id !== e.pointerId) return;
    if (stan.tryb === 'wybor' && stan.mapa && !gest.prawy && !gest.ciagnie) skan(gest.x0, gest.y0);
    gest = null;
  };
  canvas.onlostpointercapture = () => { gest = null; };
  window.addEventListener('blur', () => { alt = false; gest = null; });
  window.addEventListener('keydown', e => {
    if (budowa()) return;
    if (e.key === 'Alt') { e.preventDefault(); alt = true; return; }
    alt = false;
    if (e.repeat || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.code === 'KeyH') hud.hidden = !hud.hidden;
    if (e.code === 'KeyP') perf.przelacz();
    if (e.code === 'KeyG') kadr.zZiemi();
    if (e.code === 'Space' && stan.tryb === 'lot') { e.preventDefault(); pauza(); }
  });
  window.addEventListener('keyup', e => {
    if (e.key === 'Alt' && alt) { e.preventDefault(); alt = false; kadr.zmienKamere(); }
  });
}

start().catch(blad);
