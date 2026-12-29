// BUDOWA MIASTA NA PRAWDZIWEJ PLANECIE — gospodarz sceny. Strona budowy (`dema/budowa-miasta.js`) dostaje go zamiast
// własnego renderera i płaskiego poligonu: miasto jest grupą w scenie lądowania (`dema/ladowanie-cytadeli/start.js`),
// na tym samym Core3D, z tym samym Słońcem, mgłą i cieniem chmur co planeta. „Buduj miasto” niczego nie przeładowuje.
//
// UKŁAD: logika i obraz miasta liczą w metrach miasta (x wschód, y północ, z nad lądowiskiem). Scena planety stoi zawsze
// pod okiem, więc co klatkę przesuwa się cała grupa miasta (`kadr.ustawBudowe`), a kamera budowy (`kamera3D.js`) jest
// tylko opisem widoku. Wzór przypięty do świata (szum asfaltu, siatka) czyta `pozycja`, nie `positionWorld`.
import * as THREE from 'three/webgpu';
import { Fn, cameraWorldMatrix, diffuseColor, exp, float, instanceIndex, length, materialRoughness, max, min, mix, normalize, output, pmremTexture, positionView, positionWorld, smoothstep, storageTexture, texture, textureStore, uniform, uvec2, vec2, vec3, vec4 } from 'three/tsl';
import { compileAsyncNaCelu } from '../../src/3d/rozgrzewka.js';
import { PoleZabudowy, TerenPlanety, brylyZabudowy } from '../../src/game/cityBuilder/terenBudowy.js';
import { GODZINA_STARTU, KrokiCienia, NieboMiasta, nieboMiasta } from '../../src/game/cityBuilder/dobaMiasta.js';
import { NIEBA, NIEBO_DOMYSLNE, nieboNocy } from '../../src/game/cityBuilder/nieboNocy.js';
import { tuneleStanu } from '../../src/game/cityBuilder/tunelePlanety.js';
import { utworzScene } from '../statki-3d/obraz/scena.js';
import { nocPlanety } from '../ladowanie-cytadeli/nocPlanety.js';
import { przejasnienie } from '../ladowanie-cytadeli/przejasnienie.js';
import { otoczenieMiasta } from './otoczenieMiasta.js';
import { utworzSwiatloMiasta } from './swiatloMiasta.js';
import { maskaPustych } from './pustePartie.js';
import { utworzTerenMiasta } from './terenMiasta.tsl.js';
import { utworzTuneleTerenu } from './tuneleTerenu.tsl.js';

/** Cień chmur na mieście: kratka co 128 m, bo chmura jest większa, a pełny rachunek w każdym pikselu bloku kosztuje. */
const CHMURY = { n: 96, oczko: 128 };
/** Światło nieba w mieście [mnożnik mapy otoczenia] i półkula sceny lądowania, gdy trwa budowa. `niskie` — barwa Słońca przy horyzoncie. */
const SWIATLO = { otoczenie: 0.72, polkula: 0.34, polkulaNoca: 0.05, przejscie: 1.6, niskie: [1, 0.48, 0.21], ksiezyc: [0.55, 0.68, 1], ksiezycMoc: 0.5, tlumi: 0.5, otoczenieNoca: 0.1 };
/** Cień nie wydłuża się bez końca: światło, które go rzuca, stoi co najmniej tak wysoko [stopnie]. */
const CIEN_OD = 9;
/** Najjaśniejszy odblask i świecenie w mieście [HDR]. */
const ODBLASK = 4;
/** Najgładsza powierzchnia miasta w świetle kierunkowym (szorstkość). */
const GLADKOSC = 0.5;
/** Punkt patrzenia dalej od środka miasta [m] nie powiększa już przejaśnienia: to widok na okolicę, nie na plac. */
const PLAC = 6000;

/**
 * Część, która musi istnieć przed materiałami planety: pole zabudowy i haki gruntu. `cien` z `mapaCieniaMiasta`.
 */
export function przygotujGrunt(cien) {
  const pole = new PoleZabudowy(), teren = utworzTerenMiasta(pole, cien);
  const tunele = utworzTuneleTerenu(teren.U.doMiasta), hakiMiasta = teren.haki;
  teren.haki = ladowisko => tunele.haki(hakiMiasta(ladowisko));
  // Maskę otworów bierze strona lądowania dla gruntu w mniejszej rozdzielczości, więc wchodzą do niej też wycięcia pod tarasami domów.
  tunele.pozaOtworem = tunele.pozaOtworem.and(teren.pozaTarasem);
  // Neony i latarnie świecą też na łąkę i las, więc światło miasta powstaje przed materiałami planety.
  const swiatlo = utworzSwiatloMiasta({ pole, wysokosci: teren.wysokosci, doMiasta: teren.U.doMiasta });
  return { pole, teren, cien, tunele, swiatlo, noc: nocPlanety(pole, teren.U.doMiasta, swiatlo) };
}

/**
 * `core` — Core3D, `scena`, `kamera`, `planeta` (scena planety z `pogoda`), `p` — pole planety, `slonce`, `polkula` — światła
 * sceny lądowania, `model` — cytadela, `grunt` — `przygotujGrunt`, `kadr` — `utworzKadr`, `naMape()` — powrót na mapę,
 * `swiatloOgnia` — światło pożarów (`ogienSwiatlo.js`) albo null, `wiatr` — { x, y } przy ziemi [m/s].
 */
export function utworzGospodarza({ core, scena, kamera, planeta, p, slonce, polkula, model, grunt, kadr, naMape, swiatloOgnia = null, wiatr = { x: 5, y: 2 } }) {
  const { renderer } = core, { pole, teren, cien, noc, tunele, swiatlo } = grunt, U = teren.U;
  const grupa = new THREE.Group();
  grupa.name = 'miasto';
  grupa.visible = false;
  scena.add(grupa);
  const stan = { czynna: false, gotowa: false, wejscie: 0, chmury: 1, wejscieOd: null, zegar: false, mapyCienia: 0 };
  const niebo = new NieboMiasta(), doba = nieboMiasta(GODZINA_STARTU), kroki = new KrokiCienia();
  let dawnaPora = 'dzien';

  // ------------------------------------------------------------------------------------------------ cień chmur
  const mapaChmur = new THREE.StorageTexture(CHMURY.n, CHMURY.n);
  mapaChmur.name = 'Miasto — cień chmur';
  mapaChmur.type = THREE.HalfFloatType;
  mapaChmur.magFilter = mapaChmur.minFilter = THREE.LinearFilter;
  mapaChmur.generateMipmaps = false;
  const uScena = uniform(new THREE.Matrix4()), uDzien = uniform(1);
  const liczChmury = Fn(() => {
    const px = uvec2(instanceIndex.mod(CHMURY.n), instanceIndex.div(CHMURY.n)).toVar();
    const xy = vec2(px).add(0.5).sub(CHMURY.n / 2).mul(CHMURY.oczko);
    const lok = uScena.mul(vec4(xy, 0, 1)).xyz.toVar();
    textureStore(mapaChmur, px, vec4(planeta.pogoda.cien(lok), 0, 0, 1));
  })().compute(CHMURY.n * CHMURY.n);
  liczChmury.name = 'Miasto — cień chmur';

  // ------------------------------------------------------------------------------------------------ materiały
  const pozycja = U.doMiasta.mul(vec4(positionWorld, 1)).xyz;
  const u = planeta.uniformy, odw = x => float(1).sub(x);
  const owiniete = new WeakSet();
  const otoczenie = otoczenieMiasta(renderer);
  const obrotOtoczenia = new THREE.Euler();
  /** Mgła i światło planety na materiale miasta, ten sam wzór co w gruncie (`krajobraz` w `planeta.js`). */
  function wPowietrzu(kolor) {
    return Fn(() => {
      const k = vec4(kolor).toVar();
      // Płaski dach odbija niskie Słońce setki razy jaśniej niż okna świecą i bloom robił z tego białą kulę na cały kwartał.
      k.rgb.mulAssign(min(1, float(ODBLASK).div(max(max(k.r, max(k.g, k.b)), 1e-3))));
      const lok = cameraWorldMatrix.mul(vec4(positionView, 1)).xyz.toVar();
      const chmura = texture(mapaChmur, pozycja.xy.div(CHMURY.n * CHMURY.oczko).add(0.5)).level(0).r;
      const jasno = mix(1, chmura.mul(0.66).add(0.34), u.obloki);
      const droga = lok.sub(vec3(0, 0, u.wys)).toVar(), d = length(droga).toVar(), ray = normalize(droga).toVar();
      const gestosc = mix(1 / 20500, 1 / 155000, smoothstep(0, 9300, u.wys)).mul(mix(0.24, 1, smoothstep(0.31, 0.99, length(ray.xy))));
      const mgla = odw(exp(d.negate().mul(gestosc))).mul(0.86);
      return vec4(mix(k.rgb.mul(jasno), planeta.pogoda.powietrze(ray).mul(vec3(0.62, 0.76, 0.96)), mgla), k.a);
    })();
  }
  function owin(m) {
    if (!m || owiniete.has(m)) return;
    owiniete.add(m);
    m.toneMapped = false;
    m.fog = false;
    // Nakładki budowy, wiązki drukarek i para nie są rzeczami w terenie: zostają czytelne z daleka.
    if (m.isMeshBasicNodeMaterial) return;
    if (m.isMeshStandardNodeMaterial && otoczenie && !m.envNode) {
      m.envNode = pmremTexture(otoczenie);
      m.envMapRotation = obrotOtoczenia;
      // Gładki dach odbijał księżyc i niskie Słońce jak lustro. Szyby liczą swoje odbicia same, więc na tym nie tracą.
      m.roughnessNode = max(m.roughnessNode ?? materialRoughness, GLADKOSC);
    }
    let kolor = m.outputNode ?? output;
    if (m.isMeshStandardNodeMaterial || m.isMeshLambertNodeMaterial) {
      const S = m.name === 'grunt miasta' ? swiatlo.odbiorcy.ulica : swiatlo.odbiorcy.miasto, bylo = kolor;
      m.aoNode = m.aoNode ? m.aoNode.mul(S.niebo) : S.niebo;
      // Lampy i neony, a do nich pożar: świeci na ściany i ulice przez siatkę świateł gry.
      kolor = Fn(() => { const k = vec4(bylo).toVar(); k.rgb.addAssign(S.dodaj(diffuseColor.rgb)); if (swiatloOgnia) k.rgb.addAssign(swiatloOgnia.naMiescie(diffuseColor.rgb)); return k; })();
    }
    m.outputNode = wPowietrzu(kolor);
    m.needsUpdate = true;
  }
  grupa.add(tunele.przygotuj(wPowietrzu));
  const owinWszystkie = (o = grupa) => o.traverse(q => { if (q.isMesh) for (const m of [q.material].flat()) owin(m); });

  // ------------------------------------------------------------------------------------------------ światło
  let api = null;
  /** Światła strony budowy: ta sama scena dema co dotąd, ale jako opis. Rysuje Słońce planety, przestawiane w `swiatla()`. */
  function scenaApi(opcje) {
    api = utworzScene({ ...opcje, mapaCienia: cien.bok });
    grupa.environmentIntensity = api.scena.environmentIntensity;
    Object.assign(dzien, { barwa: api.slonce.color.clone(), moc: api.slonce.intensity, otoczenie: api.scena.environmentIntensity });
    return api;
  }
  const przed = { kadrCienia: null, polkula: polkula.intensity, barwa: slonce.color.clone(), moc: slonce.intensity };
  const dzien = { barwa: new THREE.Color(1, 1, 1), moc: 1, otoczenie: 1 };
  const barwa = new THREE.Color(), niskie = new THREE.Color(...SWIATLO.niskie), ksiezyc = new THREE.Color(...SWIATLO.ksiezyc);
  const cienMiasta = new THREE.Matrix4(), staraMiasta = new THREE.Matrix4(), odwrotna = new THREE.Matrix4();
  const srodek = new THREE.Vector3(), kierunekCienia = new THREE.Vector3(), kadrCienia = { x: NaN, y: NaN, R: NaN };
  let jestCien = false;
  function zapamietajLot() {
    const c = slonce.shadow.camera;
    przed.kadrCienia = { left: c.left, right: c.right, top: c.top, bottom: c.bottom, near: c.near, far: c.far, bias: slonce.shadow.bias, normalBias: slonce.shadow.normalBias };
    przed.polkula = polkula.intensity; przed.moc = slonce.intensity; przed.barwa.copy(slonce.color);
  }
  function przywrocLot() {
    const { bias, normalBias, ...kadrCienia } = przed.kadrCienia;
    Object.assign(slonce.shadow.camera, kadrCienia);
    slonce.shadow.camera.updateProjectionMatrix();
    Object.assign(slonce.shadow, { bias, normalBias, autoUpdate: true, needsUpdate: true });
    polkula.intensity = przed.polkula; slonce.intensity = przed.moc; slonce.color.copy(przed.barwa);
  }
  function swiatla(dt) {
    const zrodlo = api.slonce, c = slonce.shadow.camera, z = zrodlo.shadow.camera, s = slonce.shadow;
    stan.wejscie = Math.min(1, stan.wejscie + dt / SWIATLO.przejscie);
    const w = stan.wejscie * stan.wejscie * (3 - 2 * stan.wejscie);
    // Światła miasta wynikają z godziny. Przy horyzoncie światło kierunkowe gaśnie, bo zmienia się ze słonecznego w księżycowe.
    const lp = (a, b, t) => a + (b - a) * t;
    barwa.copy(dzien.barwa).lerp(niskie, doba.cieplo).lerp(ksiezyc, doba.ksiezyc);
    slonce.color.lerpColors(przed.barwa, barwa, w);
    // Niskie Słońce świeci przez grubszą warstwę powietrza, więc słabiej.
    const moc = lp(dzien.moc * (1 - SWIATLO.tlumi * doba.cieplo), SWIATLO.ksiezycMoc, doba.ksiezyc) * (0.08 + 0.92 * doba.wysoko);
    slonce.intensity = lp(przed.moc, moc, w);
    // Drzewa i pojazdy strony biorą światło z jej opisu Słońca.
    zrodlo.color.copy(barwa); zrodlo.intensity = moc;
    polkula.intensity = przed.polkula + (SWIATLO.polkulaNoca + (SWIATLO.polkula - SWIATLO.polkulaNoca) * (1 - doba.zmrok) - przed.polkula) * w;
    scena.environmentIntensity = SWIATLO.otoczenie * lp(dzien.otoczenie * (1 - 0.34 * doba.cieplo), SWIATLO.otoczenieNoca, doba.zmrok);
    obrotOtoczenia.copy(api.scena.environmentRotation);
    // Mapa cienia powstaje krokami. Kadr strony (kamera odjechała) wymienia ją od razu, zmiana zabudowy odświeża nowszą z dwóch.
    const { ostatni } = kroki, celCienia = zrodlo.target.position, innyKadr = celCienia.x !== kadrCienia.x || celCienia.y !== kadrCienia.y || z.right !== kadrCienia.R;
    kierunekCienia.copy(slonceMiasta);
    const nizej = Math.sin(CIEN_OD * Math.PI / 180);
    if (kierunekCienia.z < nizej) { const k = Math.sqrt((1 - nizej * nizej) / Math.max(1e-9, kierunekCienia.x ** 2 + kierunekCienia.y ** 2)); kierunekCienia.set(kierunekCienia.x * k, kierunekCienia.y * k, nizej); }
    const nastepna = kroki.krok(kierunekCienia.toArray(kc), dt);
    if (innyKadr && !nastepna) { for (let i = 0; i < 3; i++) ostatni[i] = kc[i]; }
    if (innyKadr) kroki.miks = 1;
    const rysuj = nastepna || innyKadr || zrodlo.shadow.needsUpdate || !jestCien;
    // Azymut i wysokość dostaje też opis strony: z niego czytają obroty odbić, panele słoneczne i odsunięcie cienia.
    if (nastepna || innyKadr) {
      srodek.copy(celCienia);
      api.ustawSlonce(Math.atan2(kierunekCienia.y, kierunekCienia.x) * 180 / Math.PI, Math.asin(kierunekCienia.z) * 180 / Math.PI);
      celCienia.copy(srodek);
      Object.assign(kadrCienia, { x: srodek.x, y: srodek.y, R: z.right });
    }
    // Światło cieniuje z bieżącego kierunku, a w klatce rysowania mapy stoi tam, gdzie mapa.
    const naMapie = rysuj ? srodek.set(ostatni[0], ostatni[1], ostatni[2]) : srodek.copy(slonceMiasta);
    slonce.position.copy(naMapie).multiplyScalar(2 * api.stan.R).add(celCienia).applyMatrix4(grupa.matrixWorld);
    slonce.target.position.copy(celCienia).applyMatrix4(grupa.matrixWorld);
    slonce.updateMatrixWorld(); slonce.target.updateMatrixWorld();
    odwrotna.copy(grupa.matrixWorld).invert();
    if (rysuj) {
      zrodlo.shadow.needsUpdate = false;
      if (nastepna && kroki.miks < 1) staraMiasta.copy(cienMiasta);
      Object.assign(c, { left: z.left, right: z.right, top: z.top, bottom: z.bottom, near: z.near, far: z.far });
      c.updateProjectionMatrix();
      s.bias = zrodlo.shadow.bias; s.normalBias = zrodlo.shadow.normalBias;
      s.updateMatrices(slonce);
      cienMiasta.multiplyMatrices(s.matrix, grupa.matrixWorld);
      if (nastepna && kroki.miks < 1) cien.odloz(renderer, staraMiasta, cienMiasta);
      s.needsUpdate = jestCien = true;
      stan.mapyCienia++;
    } else {
      // Mapa cienia zostaje, dopóki nic się nie zmieni. Jej macierz jedzie razem z miastem, inaczej cienie pływałyby pod kamerą.
      s.matrix.multiplyMatrices(cienMiasta, odwrotna);
    }
    cien.U.miks.value = kroki.miks;
    U.cien.value.copy(s.matrix);
    // Cień leży tam, gdzie rzuca go światło w górze, więc przy horyzoncie znika.
    U.silaCienia.value = w * doba.wysoko;
  }

  // ------------------------------------------------------------------------------------------------ przygotowanie
  const wTle = [];
  let zlecaj = 0;
  {
    // Nowy materiał miasta nie może zatrzymać klatki: jego pipeline powstaje w tle, a osłona Core3D pomija rysunek do
    // czasu, aż będzie gotowy. Zwykłe rysunki planety idą starą drogą.
    const pu = renderer.backend.pipelineUtils, utworz = pu.createRenderPipeline;
    pu.createRenderPipeline = function (ro, obietnice) { return utworz.call(this, ro, obietnice ?? (zlecaj ? wTle : null)); };
  }
  const oddech = () => new Promise(ok => setTimeout(ok, 0));
  /**
   * Kompiluje siatki miasta po jednej na wolną chwilę, widoczne tylko na czas zlecenia. `co` — obiekt (domyślnie całe miasto).
   * Druga część zleca mapę cienia z całym miastem naraz.
   */
  async function rozgrzej(co = grupa, postep = null) {
    owinWszystkie(co);
    const siatki = [], byly = new Set();
    co.updateWorldMatrix(true, true);
    co.traverse(o => {
      if (!o.isMesh) return;
      const klucz = [o.material].flat().map(m => m.uuid).join() + Object.keys(o.geometry.attributes).sort().join() + o.receiveShadow + o.geometry.isInstancedBufferGeometry;
      if (byly.has(klucz)) return;
      byly.add(klucz); siatki.push(o);
    });
    zlecaj++;
    try {
      for (let i = 0; i < siatki.length; i++) {
        const o = siatki[i], bylo = [], poprzedni = renderer.getRenderTarget();
        for (let q = o; q && q !== scena; q = q.parent) { bylo.push([q, q.visible]); q.visible = true; }
        const odrzucana = o.frustumCulled;
        o.frustumCulled = false;
        renderer.setRenderTarget(core.composerTarget);
        try { wTle.push(compileAsyncNaCelu(renderer, o, kamera, scena)); }
        catch (e) { console.error('[miasto] ' + o.name, e); }
        finally { renderer.setRenderTarget(poprzedni); o.frustumCulled = odrzucana; for (const [q, v] of bylo) q.visible = v; }
        postep?.((i + 1) / siatki.length);
        await oddech();
      }
      while (wTle.length) await Promise.allSettled(wTle.splice(0));
    } finally { zlecaj--; }
  }

  /** Partie bez egzemplarzy chowa maska warstw (`pustePartie.js`). */
  const sprawdzPusta = maskaPustych();

  // ------------------------------------------------------------------------------------------------ miejsce i klatka
  /** Wejście sfery nieba (`niebosklon.js`): tekstura, jasność, siła gwiazd i obrót z osi sceny do nieba. */
  const gwiazdyNocy = { obrot: new Float64Array(9) }, obrotSceny = new THREE.Matrix3();
  const niebiosa = { wersja: NIEBO_DOMYSLNE, url: NIEBA[NIEBO_DOMYSLNE].url, jasnosc: 0, gwiazdy: 0, macierz: new THREE.Matrix3() };
  function ustawNiebiosa(godzina) {
    const { jasnosc, gwiazdy, obrot } = nieboNocy(godzina, gwiazdyNocy, doba.slonce);
    Object.assign(niebiosa, { jasnosc, gwiazdy });
    // Grupa miasta to sam obrót i przesunięcie, więc odwrotność obrotu jest jego transpozycją.
    niebiosa.macierz.set(...obrot).multiply(obrotSceny.setFromMatrix4(grupa.matrixWorld).transpose());
  }
  const slonceMiasta = new THREE.Vector3(0, 0, 1), wGorze = new THREE.Vector3(0, 0, 1);
  const kierunekSwiatla = new THREE.Vector3(), kc = [0, 0, 0];
  const patrzy = new THREE.Vector3(), kolo = new THREE.Vector2();
  /** Chmury rozchodzą się tylko nad miastem i na drodze wzroku do placu, dalej zostają po horyzont. */
  function rozsunChmury({ position: oko, quaternion }, npm) {
    patrzy.set(0, 0, -1).applyQuaternion(quaternion);
    if (patrzy.z < -0.02) patrzy.multiplyScalar(-oko.z / patrzy.z).add(oko).setZ(0).clampLength(0, PLAC); else patrzy.set(0, 0, 0);
    planeta.rozsun(przejasnienie(oko, patrzy, npm, kolo));
  }
  const G = {
    core, renderer, grupa, scena, kamera, model, pozycja, stan, teren: null, scenaApi,
    /** Szkło miasta (`szkloMiasta.js`) nie jest oświetlonym materiałem, więc światło, cień, niebo i mgłę bierze stąd. */
    szklo: { nieboKu: ray => planeta.pogoda.powietrze(ray), pozycja, powietrze: wPowietrzu, wSloncu: teren.wSloncu }, swiatloSceny: slonce, owin, owinWszystkie, rozgrzej, naMape,
    /** Scena → metry miasta (uniform Matrix4), dla materiałów, które same liczą położenie kamery. */
    doMiasta: U.doMiasta, slonce: slonceMiasta,
    /** 0 — dzień, 1 — noc. */
    get noc() { return 1 - uDzien.value; },
    /** Jaka część okien i latarń już się świeci (0…1), wcześniej i wolniej niż `noc`. */
    get okna() { return doba.okna; },
    /** Ile światła nieba już ubyło (0…1): dla drzew i mgły, które same liczą światło nieba. */
    get zmrok() { return doba.zmrok; },
    /** Godzina zegara miasta 0–24. Strona wpisuje ją co klatkę. Bez niej niebo stoi, jak przed dobą. */
    godzina: null,
    nieboNocy: niebiosa,
    /** Przełącznik „Niebo nocą”: klucz z `NIEBA`. */
    ustawNieboNocy(wersja) { if (!NIEBA[wersja]) throw Error(`Nieznane niebo: ${wersja}`); niebiosa.wersja = wersja; niebiosa.url = NIEBA[wersja].url; },
    /** `NieboMiasta`: tryb „doba / dzien / noc” (`ustaw`, `dalej`) i `godzina` na niebie. */
    niebo,
    /** `nocPlanety`: narzędzia pomiaru i zrzutów. */
    swiatloNocy: noc,
    /** Wiatr przy ziemi [m/s], ten sam, który niósł dym po lądowaniu. */
    wiatr,
    /** `swiatloMiasta.js`: neony, latarnie i światło odbite. */
    swiatloMiasta: swiatlo,
    cel: () => core.composerTarget,
    /** Miasto staje w miejscu `m` ({ lon, lat, wysokosc }). */
    ustawMiejsce(m) { G.teren = new TerenPlanety(p, m); return G.teren; },
    /** Grunt po robotach w punkcie miasta [m nad płaszczyzną miasta], dla granicy kamery. */
    wysokoscGruntu(x, y) {
      return G.teren ? pole.wysokoscPo(G.teren, x, y) : 0;
    },
    /** Grunt planety po zmianie zabudowy: `strefy` — kształty stref stanu. `odRazu` — bez dochodzenia ziemi. Zwraca ramkę zmienionych wysokości albo null. */
    zabudowa(stanMiasta, strefy, odRazu = false) {
      const ramka = pole.ustaw(brylyZabudowy(stanMiasta, strefy, G.teren), G.teren);
      if (!ramka) return null;
      noc.odswiez(ramka);
      if (odRazu) teren.odRazu(); else teren.wyslij();
      return pole.zmianaWysokosci;
    },
    /**
     * Wysokość, na której stoi miasto w punkcie [m nad poziomem lądowiska]: jezdnia, chodnik, próg budynku, podłoga tarasu. `podlogi` — poziomy domów
     * na tarasach (`podlogaBudynku`), `bezTarasow` — grunt sprzed ich ścięcia.
     */
    wysokosc: Object.assign((x, y) => pole.wysokosc(x, y), { podlogi: pole.podlogi, bezTarasow: (x, y) => pole.bezTarasow(x, y) }),
    /** Tarasy domów strefy (`krokiTarasow`) albo null. Zwraca ramkę zmienionych wysokości albo null. */
    tarasy(klucz, T) { const r = pole.ustawTarasy(klucz, T); teren.wyslijTarasy(); return r; },
    /** Odległość od wszystkiego, co usuwa rośliny [m]: dróg, stref, budowli i mostów. */
    odZabudowy: (x, y) => pole.czytaj(pole.r, x, y),
    /** Tunele stanu: otwory w gruncie, wnętrza i kawałki murów w `gruntMiasta`. Zwraca klucze kawałków do przebudowy. */
    tunele(stanMiasta, gruntMiasta) {
      const po = { punkt: (x, y) => { const { woda } = G.teren.punkt(x, y); return { z: pole.wysokoscPo(G.teren, x, y), woda }; }, jezdnia: (x, y) => pole.wysokosc(x, y) }, brudne = [];
      const { dodane, usuniete } = tunele.ustaw(tuneleStanu(stanMiasta, G.teren), po);
      for (const k of usuniete) brudne.push(...gruntMiasta.ustawStrefe('tunel|' + k, null));
      for (const [k, kawalki] of dodane) {
        // Mury i nawierzchnia mają już wysokość prawdziwego gruntu.
        for (const q of kawalki) q.bezwzgledne = true;
        brudne.push(...gruntMiasta.ustawStrefe('tunel|' + k, kawalki));
      }
      return brudne;
    },
    /** Przełącznik dnia i nocy strony, dopóki nie poda zegara. Kierunek Słońca wynika z godziny, nie ze strony. */
    ustawSlonce(kierunek, poNocy) { dawnaPora = poNocy ? 'noc' : 'dzien'; },
    /** `kierunek` — światło, przy którym skończyło się lądowanie; null — powrót z mapy, gdzie jest ta sama pora co w mieście. */
    wejdz(kierunek) {
      zapamietajLot();
      if (kierunek) wGorze.copy(kierunek).normalize();
      Object.assign(stan, { czynna: true, wejscie: kierunek ? 0 : 1, wejscieOd: kierunek ? wGorze : null });
      // W mapie cienia jest jeszcze kadr lotu: nie nadaje się na poprzednią.
      jestCien = false; kadrCienia.x = NaN;
      slonce.shadow.autoUpdate = false;
      grupa.visible = true;
      U.czynne.value = 1;
      zlecaj++;
    },
    wyjdz() {
      stan.czynna = false;
      grupa.visible = false;
      zlecaj--;
      noc.ustaw(null);
      planeta.rozsun(null);
      przywrocLot();
    },
    /** Pora miasta poza budową: `ruch` 0…1 — jak blisko miejsca jest kamera mapy. Z orbity noc widać na samej kuli. */
    poza(ruch) { noc.ustaw(ruch > 0 ? { ...doba, ksiezyc: doba.ksiezyc * ruch, lampy: doba.lampy * ruch } : null); },
    /** Światło doby w osiach miasta: { slonce, swiatlo }. */
    doba,
    /** Grunt pod miastem zostaje wyrównany także z wolnej kamery lądowania i z mapy. */
    klatkaGruntu(dt) { teren.klatka(dt); },
    /** `widok` — kamera budowy w metrach miasta, `f` — stan końca lotu. Zwraca wysokość oka nad gruntem. */
    klatka(widok, f, czas, dt) {
      // Zmiana trybu nie jest przełącznikiem: niebo przewija się do swojej godziny (`dobaMiasta.js`).
      if (G.godzina === null && niebo.tryb !== dawnaPora) niebo.ustaw(dawnaPora);
      else if (G.godzina !== null && !stan.zegar) { stan.zegar = true; niebo.ustaw('doba'); }
      nieboMiasta(niebo.krok(G.godzina ?? GODZINA_STARTU, dt), doba);
      kierunekSwiatla.fromArray(doba.swiatlo);
      // Zapis miasta mógł zostać o innej godzinie niż lądowanie: światło przechodzi razem z najazdem kamery.
      if (stan.wejscie < 1 && stan.wejscieOd) { const w = stan.wejscie; slonceMiasta.copy(wGorze).lerp(kierunekSwiatla, w * w * (3 - 2 * w)).normalize(); }
      else slonceMiasta.copy(kierunekSwiatla);
      uDzien.value = 1 - doba.lampy;
      noc.ustaw(doba);
      tunele.U.noc.value = doba.lampy;
      grupa.traverseVisible(sprawdzPusta);
      const wys = kadr.ustawBudowe(widok, slonceMiasta, grupa, f, czas, stan.chmury);
      rozsunChmury(widok, f.cel.wysokosc + widok.position.z);
      ustawNiebiosa(niebo.godzina);
      uScena.value.copy(grupa.matrixWorld);
      U.doMiasta.value.copy(grupa.matrixWorld).invert();
      U.pion.value.set(0, 0, 1).applyQuaternion(grupa.quaternion);
      swiatla(dt);
      swiatlo.ustaw(widok.position.x, widok.position.y, slonceMiasta, doba.okna, slonce.color, slonce.intensity * (1 - doba.ksiezyc));
      // Miejsce miasta, kamera i Słońce są już na tę klatkę: pula domów wybiera teraz, co narysować (`grupyTn.js`).
      G.przedRysunkiem?.(kamera, core.composerTarget.height, slonce.shadow.needsUpdate);
      return wys;
    },
    krokChmur: { name: 'Miasto — cień chmur', warm: ({ renderer: r }) => { r.compute(liczChmury); swiatlo.krok.warm({ renderer: r }); },
      update: ({ renderer: r }) => { if (!stan.czynna) return; if (stan.chmury > 0) r.compute(liczChmury); swiatlo.krok.update({ renderer: r }); } }
  };
  return G;
}
