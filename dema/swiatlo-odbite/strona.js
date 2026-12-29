// DEMO: światło odbite według idTech 8 na mieście z city buildera (niewpięte). Strona uruchamia prawdziwą stronę budowy miasta
// (`dema/budowa-miasta.js`) na płaskim terenie, wczytuje gotowe miasto próbne i dokłada własne światło: `swiatlo.js` (karta), `model.js` (wpięcie).
// Hak narzędzi: window.__odbite = { ready, error, ustaw({ porownanie, podzial, pora, azymut, widok, tryb, sposob, kadr, kamera }), klatki(n), spokoj(), stats() }.
import * as THREE from 'three/webgpu';
import { Fn, If, diffuseColor, emissive, float, mrt, normalWorld, roughness, step, uniform, vec4 } from 'three/tsl';
import { NASTAWY_SCENY } from '../statki-3d/obraz/scena.js';
import { SWIATLO_MIASTA } from '../budowa-miasta/otoczenieMiasta.js';
import { acesGry, linearDoSrgb } from '../../src/3d/tsl/kolorGry.js';
import { compileAsyncNaCelu } from '../../src/3d/rozgrzewka.js';
import { LISTA_WIDOKOW, NS, NV, ODJAZD, POZIOMOW, SONDY, WIDOKI_POZIOMU, kaskada, kolejnyObrot, kula, miejsceProbki, oczko, polowa as polowaPoziomu, polozenie, poziomDoUlozenia, zgrubny } from './siatka.js';
import { MAPA, utworzSwiatlo } from './swiatlo.js';
import { wepnijSwiatlo } from './model.js';
import { wepnijNormalne } from './normalneObrazu.js';
import { utworzBudynkiKostek } from './budynkiKostek.js';

const $ = (id) => document.getElementById(id), DEG = Math.PI / 180;
const hak = window.__odbite = { ready: false, error: null };
const napis = (t) => { $('sw-kurtyna-tekst').textContent = t; };
const zglos = (e) => { hak.error ??= String(e?.stack || e); console.error('[światło odbite]', e); napis(`Nie udało się: ${e?.message || e}`); $('sw-kurtyna').classList.remove('gotowe'); };

/** Miejsca do oglądania w mieście „średnie”: cel [m], kąt nad horyzontem [°], odległość [m], kierunek świata u góry ekranu [rad]. */
const KADRY = {
  ulica: { nazwa: 'Ulica', x: 27 * 26, y: 3 * 26, el: 24, d: 210, kurs: 0.4 },
  podworko: { nazwa: 'Podwórko', x: 27 * 26, y: 11 * 26, el: 20, d: 150, kurs: -0.6 },
  handel: { nazwa: 'Handel', x: 49 * 26, y: -11 * 26, el: 18, d: 140, kurs: 1.6 },
  gora: { nazwa: 'Z góry', x: 38 * 26, y: 0, el: 42, d: 460, kurs: 1.2 }
};
const S = { porownanie: 'podzial', podzial: 0.5, pora: 'dzien', azymut: 140, widok: 0, tryb: 'piksel', kadr: 'ulica', noc: 'prawdziwa', sposob: 'szybkie' };
hak.KADRY = KADRY;

async function start() {
  if (!('gpu' in navigator)) throw new Error('demo wymaga przeglądarki z WebGPU');
  // Strona budowy czyta ustawienia z adresu: płaski teren. `lodEgz=1` zostaje jawnie, bo dawny odnośnik do dema miał tu zero (rysunek bez odrzucania).
  const adres = new URL(location.href);
  for (const [k, v] of [['start', 'dawny'], ['lodEgz', '1'], ['panel', '0'], ['gpuCzas', '1']]) adres.searchParams.set(k, v);
  history.replaceState(null, '', adres);
  if (new URLSearchParams(adres.search).get('czysto') === '1') document.body.classList.add('sw-czysto');

  const dpr = Math.min(Math.max(devicePixelRatio || 1, 0.5), 2), polowa = (v) => Math.ceil(v * dpr / 2);
  const swiatlo = utworzSwiatlo({ maksPikseli: Math.max(polowa(innerWidth) * polowa(innerHeight), polowa(screen.width) * polowa(screen.height)) }), { U, Q, B } = swiatlo;
  wepnijSwiatlo(swiatlo);
  const normalne = wepnijNormalne();
  let pipeline = null, przed = null, po = null;
  const rysuj = THREE.RenderPipeline.prototype.render;
  THREE.RenderPipeline.prototype.render = function (...a) { pipeline ??= this; if (this !== pipeline) return rysuj.apply(this, a); przed?.(); const w = rysuj.apply(this, a); po?.(); return w; };

  napis('Budynki i materiały…');
  const [{ wstawStrone }, { uruchomBudowe }, miasto] = await Promise.all([import('../budowa-miasta/ui/strona.js'), import('../budowa-miasta.js'), fetch('/dema/agenci-miasta/miasta/srednie.json').then((r) => r.json())]);
  wstawStrone();
  await uruchomBudowe();
  const b = window.__budowa;
  if (b.error) throw new Error(b.error);
  b.narzedzie('widok'); b.czas({ predkosc: 0 });
  napis('Miasto…');
  await b.wczytaj(miasto);
  await b.runFrames(4);

  // ------------------------------------------------------------------------------------------------ rysunki pomocnicze
  const { renderer, scena, scenePass, niebo, budynki, pojazdy, piesi } = b.wnetrze, slonce = scena.getObjectByName('słońce'), wypelnienie = scena.getObjectByName('wypełnienie');
  // szorstkość mają tylko materiały PBR: zero znaczy liść, trawa albo człowiek z daleka
  const wezlyG = mrt({ normalna: vec4(normalWorld, step(0.01, roughness)), barwa: vec4(diffuseColor.rgb, 1), wlasne: vec4(emissive, 1) });
  const kamW = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 10);
  kamW.coordinateSystem = THREE.WebGPUCoordinateSystem;
  const doKostek = utworzBudynkiKostek(budynki), licznik = { rysunki: 0 };
  scena.add(doKostek.grupa);
  /** Scena bez tła i przezroczystych do trzech celów: normalna, barwa, własne światło. `co` — rysunek albo kompilacja. */
  function doCelu(rt, kam, co) {
    const cel = renderer.getRenderTarget(), m = renderer.getMRT(), tlo = scena.backgroundNode, prz = renderer.transparent;
    scena.backgroundNode = null; renderer.transparent = false; U.wymus.value = 1; licznik.rysunki++;
    renderer.setRenderTarget(rt); renderer.setMRT(wezlyG);
    try { return co(kam); } finally { renderer.setRenderTarget(cel); renderer.setMRT(m); scena.backgroundNode = tlo; renderer.transparent = prz; U.wymus.value = 0; }
  }
  /**
   * Widok miasta do siatki: zamiast budynków z listy kamery idą te z siatki, a rzeczy w ruchu zostają (po odjeździe auta jego kostki wisiałyby w powietrzu).
   * Mapa cienia odświeża się przy pierwszym rysunku klatki, więc tu musi poczekać: bez budynków z listy kamery straciłaby ich cienie.
   */
  function doSiatki(kam) {
    const ukryte = [budynki.grupa, pojazdy?.grupa, piesi?.grupa].filter((g) => g?.visible), c = slonce.shadow, auto = c.autoUpdate, trzeba = c.needsUpdate;
    for (const g of ukryte) g.visible = false;
    doKostek.grupa.visible = true; c.autoUpdate = c.needsUpdate = false;
    try { doCelu(swiatlo.rtWidok, kam, (k) => renderer.render(scena, k)); } finally { for (const g of ukryte) g.visible = true; doKostek.grupa.visible = false; c.autoUpdate = auto; c.needsUpdate = trzeba; }
  }
  const zbierz = swiatlo.zbierz(scenePass.renderTarget.texture), prowadnicaObrazu = swiatlo.prowadnicaObrazu(scenePass.renderTarget.depthTexture, scenePass.renderTarget.texture, normalne.cel(), scenePass.renderTarget.samples), rozmiar = new THREE.Vector2();
  const licz = (k, n) => swiatlo.licz(renderer, k, n);

  // ------------------------------------------------------------------------------------------------ siatka kostek
  // Każdy poziom siatki układa się osobno i osobno podmienia. `obraz` — kamera ostatniego gotowego obrazu, z którego idzie światło następnej klatki.
  const stan = { poziomy: Array(POZIOMOW).fill(null), brudne: Array(POZIOMOW).fill(true), nowa: null, widok: 0, noc: null, szybko: 60, nr: 0, obrotow: 0, kolej: 0, dogania: 0, przebudow: 0, obraz: { VP: new THREE.Matrix4(), wGlab: new THREE.Vector4(), jest: false } };
  const zabrudz = () => { stan.brudne.fill(true); };
  // `vx`, `vy` — prędkość miejsca, na które patrzy kamera [m/s]; `widok` — ile sekund trwa ułożenie jednego widoku do kostek
  const srodek = { x: 0, y: 0, d: 300, vx: 0, vy: 0, kiedy: 0, klatka: 1 / 60 }, WIDOKOW = 2, DOGANIA = 32, kier = new THREE.Vector3(), v = new THREE.Vector3(), M = new THREE.Matrix4();
  /** Punkt gruntu, na który patrzy kamera, nie dalej niż 420 m od niej: przy niskim kącie liczy się to, co bliżej. */
  function wyznaczSrodek(kam) {
    kam.getWorldDirection(kier); v.setFromMatrixPosition(kam.matrixWorld);
    const t = kier.z < -0.02 ? -v.z / kier.z : 1e9, tt = kam.isPerspectiveCamera ? Math.min(t, 420) : t;
    const x = v.x + kier.x * tt, y = v.y + kier.y * tt, teraz = performance.now(), dt = Math.min(Math.max((teraz - srodek.kiedy) / 1000, 0.002), 0.25), dx = x - srodek.x, dy = y - srodek.y;
    // skok w inne miejsce to nie ruch: nie ma czego wyprzedzać
    const skok = Math.hypot(dx, dy) >= 250, ruch = !skok && stan.siatkaGotowa ? 1 / dt : 0, q = 1 - Math.exp(-dt / 0.12);
    srodek.vx += (dx * ruch - srodek.vx) * q; srodek.vy += (dy * ruch - srodek.vy) * q; srodek.klatka += (dt - srodek.klatka) * 0.1; srodek.kiedy = teraz;
    if (skok && stan.siatkaGotowa) stan.dogania = DOGANIA;
    srodek.x = x; srodek.y = y; srodek.d = kam.isPerspectiveCamera ? tt : 700 / kam.zoom;
  }
  function ustawWidok(poziom, w, p) {
    const q = kula(p, poziom), r = q.r;
    kamW.left = kamW.bottom = -r; kamW.right = kamW.top = r; kamW.near = 0.1; kamW.far = 2 * r;
    kamW.up.set(0, w[2] > 0.99 ? 1 : 0, w[2] > 0.99 ? 0 : 1); kamW.position.set(q.x + w[0] * r, q.y + w[1] * r, q.z + w[2] * r); kamW.lookAt(q.x, q.y, q.z);
    kamW.updateProjectionMatrix(); kamW.updateMatrixWorld(true);
    U.poziom.value = poziom; U.odVP.value.multiplyMatrices(kamW.matrixWorld, kamW.projectionMatrixInverse);
  }
  /** Układa najwyżej `ile` widoków. Poziom, który się zestarzał, powstaje obok i zastępuje dawny dopiero gotowy. */
  function krokSiatki(ile) {
    const dawne = S.sposob === 'dawne';
    while (ile > 0) {
      if (!stan.nowa) {
        const s = stan.poziomy[0], bok = s && srodek.d > 0.85 * s.d && srodek.d < 1.18 * s.d ? s.bok : oczko(srodek.d);
        if (dawne && s && Math.hypot(srodek.x - s.x, srodek.y - s.y) >= ODJAZD[0] * bok) zabrudz();      // poprzednio wszystkie poziomy szły razem
        const plan = poziomDoUlozenia(stan.poziomy, stan.brudne, { x: srodek.x, y: srodek.y, bok, ...(dawne ? {} : { vx: srodek.vx, vy: srodek.vy, widok: srodek.klatka / WIDOKOW }) });
        if (!plan) return;
        const { lv, zgrubnie, x, y } = plan, p = polozenie(x, y, bok)[lv], [od, n] = WIDOKI_POZIOMU[lv];
        stan.nowa = { lv, x, y, d: srodek.d, bok, p, zgrubnie, widoki: LISTA_WIDOKOW.slice(od, od + n).filter((_, i) => !zgrubnie || zgrubny(i)) }; stan.widok = 0; stan.brudne[lv] = false;
        U.tyl.value = U.przod.value ^ 1 << lv; swiatlo.ustawPoziom(U.tyl.value, lv, p);
        doKostek.ustaw(p, lv === 0 && bok <= 1, dawne);
        licz(Q.czysc, swiatlo.zakres(lv)); swiatlo.zakres(null);
      }
      const { lv, p, widoki } = stan.nowa;
      for (; ile > 0 && stan.widok < widoki.length; ile--, stan.widok++) { ustawWidok(lv, widoki[stan.widok][1], p); doSiatki(kamW); licz(Q.wpisz, MAPA * MAPA); }
      if (stan.widok < widoki.length) return;
      const n = swiatlo.zakres(lv);
      licz(Q.usrednij, n);
      U.zestaw.value = U.tyl.value; U.czescCo.value = 1; U.czescOd.value = 0; licz(Q.swiec, n);
      swiatlo.zakres(null); U.przod.value = U.tyl.value;
      stan.poziomy[lv] = stan.nowa; stan.nowa = null; stan.przebudow++;
    }
  }

  // ------------------------------------------------------------------------------------------------ klatka
  // Niebo miasta na planecie (błękitne), nie ciepłe niebo dema statków z płaskiej strony: na nim białe ściany w cieniu żółkły.
  const N = { ...NASTAWY_SCENY, ...SWIATLO_MIASTA }, e0 = N.elOtoczenia * DEG, czasy = { swiatlo: 0, obraz: 0, procesor: 0, rysunki: 0, od: 0, wToku: false };
  function swiatlaSceny() {
    U.doSlonca.value.copy(slonce.position).sub(slonce.target.position).normalize();
    U.slonce.value.set(slonce.color.r, slonce.color.g, slonce.color.b).multiplyScalar(slonce.intensity / Math.PI);
    const I = scena.environmentIntensity, az = scena.environmentRotation.z;
    U.zenit.value.set(...N.nieboZenit).multiplyScalar(I); U.spod.value.set(...N.nieboSpod).multiplyScalar(I); U.luna.value.set(...N.lunaBarwa).multiplyScalar(I);
    U.dalekie.value.set(Math.cos(e0) * Math.cos(az), Math.cos(e0) * Math.sin(az), Math.sin(e0));
    const noc = b.wnetrze.UG.uNoc.value;
    if (hak.ready && noc !== stan.noc && noc > 0.5 !== (S.pora === 'noc')) { S.pora = noc > 0.5 ? 'noc' : 'dzien'; ustawNoc(); pokazPore(); }      // porę zmienił klawisz strony budowy
    if (noc !== stan.noc) { stan.noc = noc; zabrudz(); stan.szybko = 90; }
  }
  /** Czy każdy poziom siatki obejmuje miejsce, na które patrzy kamera. */
  const naMiejscu = () => stan.poziomy.every((p, lv) => p && Math.hypot(p.x - srodek.x, p.y - srodek.y) < 0.7 * polowaPoziomu(lv, p.bok));
  const obrazKamery = (kam, VP, wGlab) => { VP.multiplyMatrices(kam.projectionMatrix, kam.matrixWorldInverse); M.copy(kam.matrixWorldInverse); wGlab.set(-M.elements[2], -M.elements[6], -M.elements[10], -M.elements[14]); };
  przed = () => {
    if (!stan.dziala) return;
    czasy.od = performance.now(); licznik.rysunki = 0;
    // W prawdziwą noc nie świeci ani Słońce, ani księżyc, a miasto liczyłoby mapę cienia od nowa w każdej klatce ruchu (ok. 20 ms procesora).
    if (U.ksiezyc.value === 0) slonce.shadow.needsUpdate = false;
    const kam = scenePass.camera, rt = scenePass.renderTarget, zObrazu = S.sposob !== 'dawne' && stan.obraz.jest;
    kam.updateMatrixWorld(); renderer.getDrawingBufferSize(rozmiar); U.pelne.value.copy(rozmiar);
    if (zObrazu) rozmiar.set(rt.width, rt.height);      // głębia i barwa mają rozmiar z poprzedniej klatki, także zaraz po zmianie okna
    const w = rozmiar.x >> 1, h = rozmiar.y >> 1, n = w * h;
    if (n > swiatlo.NP) return zglos(new Error('okno większe niż ekran startowy — odśwież stronę'));
    if (U.szer.value !== w || U.wys.value !== h) { U.szer.value = w; U.wys.value = h; U.reset.value = 1; }
    swiatlaSceny(); wyznaczSrodek(kam);
    // Po skoku obraz i tak jest nowy, więc najgrubszy poziom staje cały w pierwszej klatce, a reszta w kilku następnych. Przy dwóch widokach na klatkę
    // miasto rozjaśniało się z czerni przez pół sekundy.
    const poSkoku = stan.dogania > 0 && S.sposob !== 'dawne';
    krokSiatki(!stan.siatkaGotowa ? 1e9 : poSkoku && !naMiejscu() ? 9 : WIDOKOW); stan.siatkaGotowa = true;

    // piksele kadru: z głębi gotowego obrazu poprzedniej klatki albo (poprzedni sposób) z osobnego rysunku sceny
    U.zapas.value = zObrazu ? 1 : 0; U.obraz.value.copy(rozmiar);
    if (zObrazu) { U.VP.value.copy(stan.obraz.VP); U.wGlab.value.copy(stan.obraz.wGlab); U.VPobrazu.value.copy(U.VP.value); U.stronaObrazu.value = U.strona.value; }
    else {
      obrazKamery(kam, U.VP.value, U.wGlab.value);
      if (stan.nr === 0) U.dawneVP.value.copy(U.VP.value);
      U.VPobrazu.value.copy(U.dawneVP.value); U.stronaObrazu.value = 1 - U.strona.value;
      if (swiatlo.rtKadr.width !== w || swiatlo.rtKadr.height !== h) swiatlo.rtKadr.setSize(w, h);
      doCelu(swiatlo.rtKadr, kam, (k) => renderer.render(scena, k));
    }
    U.odVPkadru.value.copy(U.VP.value).invert(); U.probka.value.fromArray(miejsceProbki(zObrazu ? rozmiar : null, w, h, rt.samples));
    licz(zObrazu ? prowadnicaObrazu : Q.prowadnica, n);

    // pamięć kostek i sondy
    const szybko = stan.szybko > 0; if (szybko) stan.szybko--;
    // Po skoku w nowe miejsce wszystko jest nowe: przez pół sekundy liczą się wszystkie kaskady co klatkę, więc zamiast mrugać, światło od razu ma z czego brać
    // średnią. Dopóki siatka nie obejmuje nowego miejsca, promienie lecą w pustkę, więc średnia światła i odległości ma krótką pamięć.
    const dogania = poSkoku, stoi = naMiejscu();
    if (dogania && stoi) stan.dogania--;
    U.nr.value = stan.nr & 0xffff; U.swiezosc.value = szybko ? 1 : 0; U.klatek.value = dogania && !stoi ? 4 : szybko ? 10 : 48; U.odNaj.value = dogania && !stoi ? 2 : 96; U.ileNaj.value = szybko || dogania && !stoi ? 3 : 96;
    const czesci = szybko ? 2 : 8;
    U.zestaw.value = U.przod.value; U.czescCo.value = czesci; U.czescOd.value = stan.nr % czesci; licz(Q.swiec, Math.ceil(NV / czesci));
    const bokS = stan.poziomy[0].bok; swiatlo.ustawBok(bokS);
    U.wybor.value = S.sposob === 'dawne' ? 0 : 1;
    for (let k = 0; k < SONDY.KASKAD; k++) U.rog.array[k].set(...kaskada(k, srodek.x, srodek.y, bokS));
    const kaskad = dogania ? SONDY.KASKAD : szybko ? 2 : 1;
    for (let i = 0; i < kaskad; i++) {
      // od najgrubszej: nowa sonda zaczyna od światła grubszej kaskady, więc tamta musi być przed nią
      U.kaskada.value = SONDY.KASKAD - 1 - stan.kolej++ % SONDY.KASKAD; U.obrot.value.fromArray(kolejnyObrot(stan.obrotow++));
      if (U.wybor.value) { licz(Q.wybierz, NS); licz(Q.rozkaz, 1); swiatlo.liczZRozkazu(renderer, Q.promienieSond, 0); swiatlo.liczZRozkazu(renderer, Q.zbiorSond, 0); swiatlo.liczZRozkazu(renderer, Q.stanSond, 1); }
      else { licz(Q.promienieSond, NS * SONDY.PROMIENI); licz(Q.zbiorSond, NS * SONDY.OKO * SONDY.OKO); licz(Q.stanSond, NS); }
    }

    U.gonienie.value = 1 - Math.exp(-srodek.klatka / 0.15); licz(Q.pokaz, SONDY.KASKAD * NS * SONDY.OKO * SONDY.OKO);

    // jeden promień na piksel i odszumianie
    U.katPiksela.value = kam.isPerspectiveCamera ? 2 / kam.projectionMatrix.elements[5] / h : 0;
    licz(zbierz, n); licz(Q.rozlej, n); licz(Q.czasowo, n);
    U.krok.value = 1; licz(Q.wygladzA, n);
    let z = 0; for (const krok of [2, 4, 8]) { U.krok.value = krok; U.zKtorego.value = z; licz(Q.wygladzB, n); z = 1 - z; }
    U.zKtorego.value = z; licz(Q.pakuj, n);
    const sr = (k, v) => { czasy[k] += (v - czasy[k]) * 0.06; };
    sr('procesor', performance.now() - czasy.od); sr('rysunki', licznik.rysunki);
  };
  po = () => {
    if (!stan.dziala) return;
    U.dawneVP.value.copy(U.VP.value); U.strona.value ^= 1; U.reset.value = 0; stan.nr++;
    obrazKamery(scenePass.camera, stan.obraz.VP, stan.obraz.wGlab); stan.obraz.jest = true;
    if (!czasy.wToku) { czasy.wToku = true; renderer.resolveTimestampsAsync('compute').then((ms) => { if (Number.isFinite(ms)) czasy.swiatlo += (ms - czasy.swiatlo) * 0.08; }, () => {}).finally(() => { czasy.wToku = false; }); }
  };

  // ------------------------------------------------------------------------------------------------ rozgrzewka
  napis('Światło…');
  // osobny podgląd zamiast obrazu: węzeł wyjścia strony zostaje, a wybór robi uniform
  const uWidok = uniform(0), obraz = pipeline.outputNode, podglad = swiatlo.podglad(uWidok);
  pipeline.outputNode = Fn(() => { const w = vec4(obraz).toVar(); If(uWidok.greaterThan(0.5), () => { w.assign(vec4(linearDoSrgb(acesGry(podglad.mul(float(1)))), 1)); }); return w; })();
  pipeline.needsUpdate = true;
  scenePass.camera.updateMatrixWorld(); renderer.getDrawingBufferSize(rozmiar); swiatlo.rtKadr.setSize(rozmiar.x >> 1, rozmiar.y >> 1);
  await doCelu(swiatlo.rtKadr, scenePass.camera, (k) => compileAsyncNaCelu(renderer, scena, k));
  for (const k of [...Object.values(Q), zbierz, prowadnicaObrazu]) licz(k, 0);
  for (const a of swiatlo.atrybuty) a.array = new Uint32Array(4);      // karta ma już bufory, a kopie na procesorze zajmowałyby setki MB
  stan.dziala = true;

  // ------------------------------------------------------------------------------------------------ ustawienia
  const zaznacz = (id, w) => { for (const p of $(id).children) { p.classList.toggle('wl', p.dataset.v === String(w)); p.setAttribute('aria-pressed', p.dataset.v === String(w)); } };
  const dzienna = slonce.color.clone(), zachodnia = new THREE.Color().setRGB(1, 0.52, 0.24);
  function ustawSlonce(az, el) {
    const k = niebo.U.uKierSlonca.value, r = slonce.position.distanceTo(slonce.target.position);
    k.set(Math.cos(az * DEG) * Math.cos(el * DEG), Math.sin(az * DEG) * Math.cos(el * DEG), Math.sin(el * DEG));
    scena.environmentRotation.set(0, 0, az * DEG);
    slonce.position.copy(slonce.target.position).addScaledVector(k, r); slonce.updateMatrixWorld(); slonce.shadow.needsUpdate = true;
  }
  /**
   * PRAWDZIWA NOC: gaśnie wszystko, co świeci bez widocznego źródła (księżyc, wypełnienie, mapa nieba, blask horyzontu we mgle i stała
   * jasność liści). Zostają lampy, okna, neony i cytadela. Wołać po `setView({ pora })`, które wpisuje wartości strony od nowa.
   */
  function ustawNoc() {
    const ciemna = b.wnetrze.UG.uNoc.value > 0.5 && S.noc === 'prawdziwa';
    U.ksiezyc.value = ciemna ? 0 : 1; U.liscie.value = ciemna ? 1 : 0; zabrudz();
    if (!ciemna) return;
    slonce.intensity = 0; wypelnienie.intensity = 0; scena.environmentIntensity = 0; niebo.U.uSlonce.value.setScalar(0);
    for (const k of ['uZenit', 'uHoryzont', 'uSpod']) niebo.U[k].value.multiplyScalar(0.12);
  }
  function pokazPore() {
    zaznacz('sw-pora', S.pora); zaznacz('sw-noc', S.noc); $('sw-noc').style.display = S.pora === 'noc' ? 'flex' : 'none';
    $('sw-slonce').disabled = S.pora === 'noc' && S.noc === 'prawdziwa';
  }
  function ustaw(o = {}) {
    const zmianaPory = o.pora && o.pora !== S.pora || o.noc && o.noc !== S.noc || !hak.ready;
    Object.assign(S, o);
    if (zmianaPory) { b.setView({ pora: S.pora === 'noc' ? 'noc' : 'dzien' }); ustawNoc(); if (S.pora === 'zachod') slonce.color.copy(dzienna).lerp(zachodnia, 0.75); }
    if (zmianaPory || o.azymut !== undefined) { ustawSlonce(S.azymut, { dzien: 38, zachod: 13, noc: 40 }[S.pora]); stan.szybko = Math.max(stan.szybko, 45); }
    if (o.kadr) { const k = KADRY[o.kadr]; b.setView({ kamera: 'swobodna', x: k.x, y: k.y, el: k.el, d: k.d, kurs: k.kurs }); }
    if (o.kamera) b.setView({ kamera: 'swobodna', ...o.kamera });
    U.moc.value = S.porownanie === 'dawne' ? 0 : 1; U.podzial.value = S.porownanie === 'podzial' ? S.podzial : 0;
    U.naPiksel.value = S.tryb === 'sondy' ? 0 : 1; uWidok.value = S.widok;
    const l = $('sw-linia'); l.style.display = S.porownanie === 'podzial' && !S.widok ? 'block' : 'none'; l.style.left = `${S.podzial * 100}%`;
    zaznacz('sw-porownanie', S.porownanie); pokazPore(); zaznacz('sw-kadr', S.kadr); zaznacz('sw-widok', S.widok); zaznacz('sw-tryb', S.tryb); zaznacz('sw-sposob', S.sposob); $('sw-slonce').value = S.azymut;
    return { ...S };
  }
  for (const [k, q] of Object.entries(KADRY)) { const p = document.createElement('button'); p.dataset.v = k; p.textContent = q.nazwa; $('sw-kadr').append(p); }
  for (const [id, pole] of [['sw-porownanie', 'porownanie'], ['sw-pora', 'pora'], ['sw-noc', 'noc'], ['sw-kadr', 'kadr'], ['sw-widok', 'widok'], ['sw-tryb', 'tryb'], ['sw-sposob', 'sposob']]) {
    $(id).addEventListener('click', (e) => { const p = e.target.closest('button'); if (!p) return; ustaw({ [pole]: pole === 'widok' ? Number(p.dataset.v) : p.dataset.v }); p.blur(); });
  }
  $('sw-slonce').addEventListener('input', (e) => ustaw({ azymut: Number(e.target.value) }));
  const linia = $('sw-linia');
  linia.addEventListener('pointerdown', (e) => { linia.setPointerCapture(e.pointerId); e.preventDefault(); });
  linia.addEventListener('pointermove', (e) => { if (linia.hasPointerCapture(e.pointerId)) ustaw({ podzial: Math.min(0.97, Math.max(0.03, e.clientX / innerWidth)) }); });
  const ms = (v) => `${v.toFixed(1).replace('.', ',')} ms`;
  setInterval(() => {
    czasy.obraz = b.stats().gpu?.p50 ?? 0;
    $('sw-liczby').textContent = `Karta: światło ${ms(czasy.swiatlo)}, rysowanie ${ms(czasy.obraz)}. Procesor na światło: ${ms(czasy.procesor)}. Dodatkowe rysunki sceny na klatkę: ${czasy.rysunki.toFixed(1).replace('.', ',')}`;
  }, 500);

  ustaw({ kadr: S.kadr });
  await b.runFrames(60);
  hak.ustaw = ustaw; hak.klatki = (n) => b.runFrames(n); hak.stan = stan; hak.srodek = srodek; hak.U = U; hak.wnetrze = b.wnetrze;
  /** Czeka, aż siatka stoi na miejscu i zbierze się pełna historia pikseli. */
  hak.spokoj = async () => { for (let i = 0; i < 20; i++) { await b.runFrames(10); if (!stan.nowa && !stan.brudne.includes(true) && !stan.szybko) break; } await b.runFrames(60); return hak.stats(); };
  hak.stats = () => ({ ...S, swiatloMs: +czasy.swiatlo.toFixed(3), procesorMs: +czasy.procesor.toFixed(3), rysunkow: +czasy.rysunki.toFixed(2), doKostek: { ...doKostek.stats }, rysunek: b.stats().gpu, siatka: stan.poziomy[0] && { bok: stan.poziomy[0].bok, x: Math.round(stan.poziomy[0].x), y: Math.round(stan.poziomy[0].y) }, przebudow: stan.przebudow, klatek: stan.nr, pikseli: [U.szer.value, U.wys.value] });
  hak.ready = true;
  document.body.classList.add('sw-gotowe'); $('sw-kurtyna').classList.add('gotowe');
}
start().catch(zglos);
