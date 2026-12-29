// node scripts/webgpu/ladowanie-cytadeli-demo.mjs [--cel 0] [--out .tmp/cytadela] [--ciagly] [--bezPanelu] [--orbitalny] [--slad] [--turbulencje] [--film] [--perf] [--budowa]
// --kosztMapy --width 2611 --height 1279 [--wzorzec] mierzy ruch, GPU i niską orbitę bez limitu FPS.
// --kosztLotu [--rozklad] porównuje identyczny tor i pogodę podczas wejścia w atmosferę.
// --kosztLotu --porownajChmury mierzy też marsz bezpośrednio w materiale w tym samym kadrze.
// --naturalnie w pomiarze lotu wyłącza wymuszoną ławicę nad celem.
// --zmienRozmiar w zwykłym teście zmienia rozmiar okna w chmurach i przywraca wyjściowy.
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { readPng } from './png.mjs';
import { attachLogs, evaluate, parseArgs, screenshotPng, startChrome, startVite, waitFor } from './wspolne.mjs';

const args = parseArgs(process.argv.slice(2)), out = args.out || '.tmp/cytadela';
const width = Number(args.width || 1440), height = Number(args.height || 900);
function blekit(nazwa) {
  const { width: w, height: h, data } = readPng(join(out, nazwa + '.png'));
  let czyste = 0, razem = 0;
  for (let y = Math.round(h * 0.23); y < h * 0.67; y++) {
    for (let x = Math.round(w * 0.5 - h * 0.22); x < w * 0.5 + h * 0.22; x++) {
      const j = 4 * (y * w + x);
      if (data[j + 2] - data[j] > 72 && data[j + 2] > 103) czyste++;
      razem++;
    }
  }
  return czyste / razem;
}
mkdirSync(out, { recursive: true });
const { server, base } = await startVite(5542);
let chrome, logs;
try {
  chrome = await startChrome({ width, height, takt: !args.kosztMapy && !args.kosztLotu });
  const { cdp } = chrome;
  logs = await attachLogs(chrome);
  await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: `
    window.__kompilacje = [];
    const kernel = GPUDevice.prototype.createComputePipeline;
    GPUDevice.prototype.createComputePipeline = function(opis) {
      if (window.__cytadela?.ready) window.__kompilacje.push(opis.label || 'compute');
      return kernel.call(this, opis);
    };
    const utworz = GPUDevice.prototype.createRenderPipeline;
    GPUDevice.prototype.createRenderPipeline = function(opis) {
      if (window.__cytadela?.ready) window.__kompilacje.push(opis.label || 'bez nazwy');
      return utworz.call(this, opis);
    };
    addEventListener('error', e => window.__blad = e.message || 'Błąd ładowania');` });
  const js = (code, limit) => evaluate(cdp, '(async()=>{const h=window.__cytadela;' + code + '})()', limit);
  async function klatki(n = 3) {
    const cel = await js('return h.stats().numer') + n;
    if (!await waitFor(cdp, 'window.__cytadela.error || window.__cytadela.stats().numer >= ' + cel, 45000))
      throw Error('Brak klatek');
    const blad = await js('return h.error');
    if (blad) throw Error(blad);
    return js('return h.stats()');
  }
  async function kadr(nazwa, t) {
    if (t !== undefined) await js('h.czasLotu(' + t + ')');
    const s = await klatki(t > 45 ? 12 : 4);
    console.log(nazwa, s.faza || s.tryb, Math.round(s.h), 'm', Math.round(s.v), 'm/s');
    await screenshotPng(cdp, join(out, nazwa + '.png'));
    return s;
  }
  const opcje = args.kosztMapy || args.kosztLotu ? '?pomiarMapy=' + (args.wzorzec ? 'wzorzec' : 'przelot') + '&limitKlatek=0' : '';
  const strona = args.budowa ? 'budowa-miasta' : 'ladowanie-cytadeli';
  await cdp.send('Page.navigate', { url: base + '/dema/' + strona + '.html' + opcje });
  if (!await waitFor(cdp, 'window.__cytadela?.ready || window.__cytadela?.error || window.__blad', 180000))
    throw Error('Start dema');
  const blad = await js('return window.__blad || h?.error');
  if (blad) throw Error(blad);
  if (args.kosztLotu) await kosztLotu(js, cdp);
  else if (args.kosztMapy) await kosztMapy(js, kadr, out);
  else await sprawdzLot(js, kadr, klatki, cdp);
  assert(!logs.all().some(s => /error|uncaught|validation failed|\[Invalid /i.test(s)), 'Błędy w konsoli');
} finally {
  if (logs) writeFileSync(join(out, 'konsola.json'), JSON.stringify(logs.all(), null, 2));
  await chrome?.close();
  await server.close();
}

async function sprawdzLot(js, kadr, klatki, cdp) {
  const a = await kadr('wybor');
  assert(a.nowaTrawa && a.gestyLas, 'Nie wczytano roślinności gry');
  const widac = id => js('return document.getElementById(' + JSON.stringify(id) + ').getClientRects().length > 0');
  assert(!await widac('pomin') && !await widac('buduj'));
  writeFileSync(join(out, 'miejsca.json'), JSON.stringify(a, null, 2));
  assert.equal(a.miejsca.length, 4);
  assert(!a.orbitalny && a.v === 0 && a.d === 0 && a.trasa.every(p => p.d === 0));
  assert(a.rozmiarPx < 0.1 && a.trasa[0].widoczny);
  assert(a.punkty.every(p => p.widoczny));
  // Ukryj panel żeby kliknąć w grunt, a nie w znacznik.
  const punkt = a.punkty[0];
  const interfejs = () => cdp.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'h', code: 'KeyH' });
  const perf = () => cdp.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'p', code: 'KeyP' });
  const widacPerf = () => js("return document.querySelector('.lc-perf').getClientRects().length > 0");
  if (args.perf) {
    assert(!await widacPerf());
    await perf();
    await kadr('perf-mapa');
    assert(await widacPerf());
    assert(await js("return Number(document.querySelector('[data-fps]').textContent) > 0"));
    await interfejs();
    assert(!await widacPerf());
    await interfejs();
    assert(await widacPerf());
    await perf();
    assert(!await widacPerf());
  }
  await interfejs();
  for (const type of ['mousePressed', 'mouseReleased'])
    await cdp.send('Input.dispatchMouseEvent', { type, x: punkt.x, y: punkt.y, button: 'left', clickCount: 1 });
  await interfejs();
  const wybor = await klatki();
  assert.equal(wybor.cel.nazwa, 'Własny punkt');
  assert(Math.abs(wybor.cel.lon - a.cel.lon) < 0.0001 && Math.abs(wybor.cel.lat - a.cel.lat) < 0.0001);
  const i = Number(args.cel ?? 0);
  if (args.slad) {
    // Domyślnie jest pogoda planety. Ławica narasta 3 s nad celem.
    assert(!wybor.lawica);
    if (!args.naturalnie) {
      await js("document.querySelector('#lawica').click()");
      assert((await klatki()).lawica);
    }
  }
  await js('document.querySelector(\'[data-rejon="' + i + '"]\').click()');
  assert.equal((await klatki()).cel.nazwa, a.miejsca[i].nazwa);
  await js("document.querySelector('#orbitalnie').click()");
  const luk = await klatki();
  assert(luk.orbitalny && luk.d > 5e6 && luk.vd > 7000);
  if (!args.orbitalny) {
    await js("document.querySelector('#pionowo').click()");
    assert.equal((await klatki()).d, 0);
  }
  await js("document.querySelector('#kamera').click()");
  if (!await waitFor(cdp, 'window.__cytadela.stats().rozmiarPx > 0.16 * innerHeight', 30000)) throw Error('Widok cytadeli');
  await kadr('podglad');
  await js("document.querySelector('#kamera').click()");
  if (!await waitFor(cdp, 'window.__cytadela.stats().mapa', 30000)) throw Error('Powrót do mapy');
  await js("document.querySelector('#laduj').click()");
  const lot = await klatki();
  assert.equal(lot.tryb, 'lot');
  assert(await widac('pomin') && !await widac('buduj'));
  const przyrzady = await js("return document.querySelector('.lc-przyrzady').getBoundingClientRect().width");
  if (width >= 1200 && height >= 640) assert(przyrzady > 300 && przyrzady < width / 2);
  assert(lot.rozmiarPx > height * 0.25 && !lot.wolna, 'Kamera gry od pierwszego kadru po wyborze');
  if (args.ciagly) {
    const pomiar = await js(`return new Promise((resolve, reject) => {
      const start = performance.now(), poczatek = h.stats().numer;
      const fazy = [], startPx = h.stats().rozmiarPx;
      let odchyleniePx = 0;
      function probka() {
        const s = h.stats(), sekundy = (performance.now() - start) / 1000;
        if (h.error || sekundy > 170 || !(s.nadGruntem > 0) || !s.pozycja.every(Number.isFinite))
          return reject(Error(h.error || 'Nieprawidłowy przebieg lotu'));
        if (fazy.at(-1)?.nazwa !== s.faza) fazy.push({nazwa:s.faza, t:s.t, h:s.h, klatka:s.numer});
        // Przy pionowym locie także podstawa ma stałą odległość od oka.
        if (!s.orbitalny) odchyleniePx = Math.max(odchyleniePx, Math.abs(s.rozmiarPx - startPx));
        if (s.tryb === 'grunt') return resolve({fazy, sekundy, klatki:s.numer - poczatek, odchyleniePx});
        requestAnimationFrame(probka);
      }
      probka();
    })`, 180000);
    console.log(pomiar);
    assert(pomiar.fazy.some(f => f.nazwa === 'plazma'));
    assert(pomiar.fazy.some(f => f.nazwa === 'hamowanie'));
    assert(pomiar.odchyleniePx < 0.001, 'Skala Iglicy zmieniła się podczas zejścia pionowego');
    writeFileSync(join(out, 'lot.json'), JSON.stringify(pomiar, null, 2));
  }
  await kadr('ustawienie', -2);
  const start = await kadr('orbita', 0.8);
  if (!lot.orbitalny) assert(start.vh < 0 && start.vd === 0 && start.nap > 0 && start.pochylenie === 0);
  await kadr('przed-wejsciem', 3.8);
  await kadr('wejscie', 13);
  if (args.perf) {
    await perf();
    const pomiar = await kadr('perf-lot');
    assert(pomiar.pauza && await widacPerf());
    console.log('Wydajność', await js("return document.querySelector('.lc-perf').innerText"));
    await perf();
    assert(!await widacPerf());
  }
  if (args.turbulencje) {
    const fala = await kadr('jonizacja', 18);
    console.log('Gaz na osi', fala.tempFali, fala.odstepFali, fala.elektrony, fala.jonizacja);
    assert(fala.tempFali > fala.temperatura && fala.odstepFali > 0);
    assert(lot.orbitalny ? fala.jonizacja > 1e-4 : fala.jonizacja < 1e-6);
  }
  if (args.film) {
    // Tylko kanwa dema, w tempie pracy symulacji. HUD jest osobną warstwą DOM.
    await js('h.czasLotu(18)');
    await klatki();
    const film = await js(`const obraz = document.querySelector('canvas').captureStream(60);
      const nagranie = new MediaRecorder(obraz, {mimeType:'video/webm;codecs=vp8', videoBitsPerSecond:16000000});
      const dane = [];
      nagranie.ondataavailable = e => dane.push(e.data);
      const gotowe = new Promise((ok, blad) => { nagranie.onstop = ok; nagranie.onerror = blad; });
      nagranie.start();
      document.querySelector('#pauza').click();
      const start = h.stats().t;
      while (h.stats().t - start < 5) await new Promise(requestAnimationFrame);
      nagranie.stop();
      await gotowe;
      obraz.getTracks().forEach(t => t.stop());
      const blob = new Blob(dane, {type:'video/webm'});
      const podglad = document.createElement('video');
      podglad.muted = true;
      podglad.src = URL.createObjectURL(blob);
      await podglad.play();
      await new Promise(ok => podglad.requestVideoFrameCallback(ok));
      podglad.pause();
      URL.revokeObjectURL(podglad.src);
      const plik = new FileReader();
      const zapis = new Promise((ok, blad) => { plik.onload = () => ok(plik.result.split(',')[1]); plik.onerror = blad; });
      plik.readAsDataURL(blob);
      return zapis;`, 30000);
    writeFileSync(join(out, 'wejscie.webm'), Buffer.from(film, 'base64'));
  }
  if (args.turbulencje) await interfejs();
  const goraco = await kadr('plazma', 21);
  if (args.turbulencje) {
    const wyniki = [];
    const zmierz = async () => {
      const m = await js('return await h.zmierzGaz()');
      console.log('Sondy', m);
      wyniki.push(m);
      return m;
    };
    const pierwszy = await zmierz();
    assert(pierwszy.nadwyzka > 1000 && pierwszy.elektrony > 1e12);
    assert(lot.orbitalny ? pierwszy.blask > 0 : pierwszy.blask === 0);
    await klatki(3);
    assert.deepEqual(await zmierz(), pierwszy, 'Przepływ zmienił się na pauzie');
    let s = goraco;
    for (let i = 1; i <= 8; i++) {
      s = await kadr('plazma-' + i, 21 + i / 30);
      await zmierz();
    }
    // Odczyt po wymianie całej objętości gazu, bez resetu siatki.
    await js(`for (let i=1; i<=20; i++) {
      const numer = h.stats().numer;
      h.czasLotu(21 + 8/30 + i/10);
      while (h.stats().numer === numer) await new Promise(requestAnimationFrame);
    }`);
    await kadr('plazma-rozwinieta');
    await zmierz();
    writeFileSync(join(out, 'sondy.json'), JSON.stringify(wyniki, null, 2));
    assert(s.drogaGazu - goraco.drogaGazu > 370);
    assert(wyniki.every(m => m.wirowosc > 0 && m.zar > 0 && m.po < m.przed));
    assert(wyniki.at(-1).wirowosc !== pierwszy.wirowosc);
    await js('h.czasLotu(21)');
    await interfejs();
  }
  assert(goraco.plazma > 0.6 && goraco.temperatura > (lot.orbitalny ? 800 : 340));
  if (!lot.orbitalny) assert(goraco.vd === 0 && goraco.d === 0 && goraco.v === -goraco.vh);
  await cdp.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Alt', code: 'AltLeft' });
  await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Alt', code: 'AltLeft' });
  const ruch = (type, x, y) => cdp.send('Input.dispatchMouseEvent', { type, x, y, button: 'right', buttons: type === 'mouseReleased' ? 0 : 2 });
  await ruch('mousePressed', width / 2, height / 2);
  await ruch('mouseMoved', width / 2 + 160, height / 2 - 150);
  await ruch('mouseReleased', width / 2 + 160, height / 2 - 150);
  await klatki(12);
  const alt = await kadr('wolna');
  assert(alt.wolna && alt.pauza);
  assert.notDeepEqual(alt.obrot, goraco.obrot);
  await js("document.querySelector('#kamera').click()");
  if (!await waitFor(cdp, `window.__cytadela.stats().obrot.every((v, i) => Math.abs(v - ${JSON.stringify(goraco.obrot)}[i]) < 1e-9)`, 10000))
    throw Error('Kamera nie wróciła po Alt do pozy z gry');
  if (args.bezPanelu) await interfejs();
  await kadr('klapy', lot.orbitalny ? 30 : 27);
  await kadr('chmury', lot.orbitalny ? 37 : 29.5);
  if (args.zmienRozmiar) {
    for (const [w, h] of [[1217, 773], [width, height]]) {
      await cdp.send('Emulation.setDeviceMetricsOverride', {
        width: w, height: h, deviceScaleFactor: 1, mobile: false
      });
      if (!await waitFor(cdp, `document.querySelector('canvas').width === ${w} &&
          document.querySelector('canvas').height === ${h}`, 10000)) throw Error('Rozmiar obrazu w chmurach');
      await kadr('chmury-' + w);
    }
  }
  if (args.slad) {
    const zZiemi = () => js("document.querySelector('#ziemia').click()");
    await zZiemi();
    assert((await kadr('przed-z-ziemi', 20)).obserwator);
    await kadr('wejscie-z-ziemi', lot.orbitalny ? 40 : 30.5);
    await kadr('wyjscie-z-ziemi', lot.orbitalny ? 42.5 : 32.5);
    await zZiemi();
    await kadr('przebicie', lot.orbitalny ? 41 : 31);
    await kadr('tunel', lot.orbitalny ? 42 : 32);
  }
  const zaplon = await kadr('zaplon', lot.zaplon + 0.23);
  assert(zaplon.hamowanie.ham > 1.2 && !zaplon.hamowanie.pyl);
  await kadr('strugi', lot.dotyk - 13);
  await kadr('hamowanie', lot.dotyk - 9);
  await kadr('rozlew', lot.dotyk - 7);
  await kadr('podpory', lot.dotyk - 2);
  const uderzenie = await kadr('uderzenie', lot.dotyk + 0.15);
  const fala = await kadr('fala', lot.dotyk + 0.65);
  assert(uderzenie.hamowanie.ziemia > 1 && uderzenie.hamowanie.pyl > 1);
  assert(fala.hamowanie.fala.r > uderzenie.hamowanie.fala.r);
  const popiol = await kadr('popiol', lot.dotyk + 2.6);
  assert(!popiol.hamowanie.ham && !popiol.hamowanie.fala && popiol.hamowanie.spalenie === 1);
  await js('h.czasLotu(' + lot.koniec + ')');
  if (!await waitFor(cdp, 'window.__cytadela.stats().tryb === "grunt" && window.__cytadela.stats().roslinnoscGotowa', 60000))
    throw Error('Nie zakończono siewu po lądowaniu');
  const grunt = await kadr('grunt');
  assert.equal(grunt.tryb, 'grunt');
  assert.equal(grunt.hamowanie.pyl, 0);
  assert(grunt.h < 0.01 && grunt.stopy === 1 && grunt.klapy === 0);
  if (args.slad) {
    const g = () => cdp.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'g', code: 'KeyG' });
    await g();
    assert((await kadr('slad-z-ziemi')).obserwator);
    // Na pauzie zamrażamy pogodę i kamerę. Starzeje się sam ślad.
    await kadr('zrosniete-z-ziemi', lot.koniec + 180);
    const po = blekit('slad-z-ziemi'), bez = blekit('zrosniete-z-ziemi');
    console.log('Udział błękitu po lądowaniu i po zarośnięciu', po, bez);
    if (i === 0 && !args.ciagly && !lot.orbitalny && lot.lawica)
      assert(po > bez + 0.02, 'Brak prześwitu w ławicy nad Doliną Nery');
    await js('h.czasLotu(' + lot.koniec + ')');
    await g();
    const zGory = await klatki();
    assert(!zGory.obserwator);
    assert.deepEqual(zGory.obrot, grunt.obrot);
  }
  // Po lądowaniu pogoda stoi. Zmieniamy wyłącznie orbitę wolnej kamery,
  // tak żeby widać było kłęby od dołu i dalekie pasmo tuż nad horyzontem.
  await js("document.querySelector('#kamera').click()");
  const obroc = async (dx, dy) => {
    const x = width / 2, y = height / 2;
    await ruch('mousePressed', x, y);
    await ruch('mouseMoved', x + dx, y + dy);
    await ruch('mouseReleased', x + dx, y + dy);
    await js(`let a = h.stats();
      for (let i=0; i<500; i++) {
        await new Promise(requestAnimationFrame);
        const b = h.stats();
        if (b.numer === a.numer) continue;
        if (b.obrot.every((q, j) => Math.abs(q-a.obrot[j]) < 1e-8)) return;
        a = b;
      }
      throw Error('Obrót kamery po lądowaniu');`);
  };
  await obroc(0, -184);
  const niebo = await kadr('niebo');
  await obroc(28, 0);
  const bok = await kadr('niebo-obrot');
  assert(bok.pauza && bok.wolna && bok.tryb === 'grunt');
  assert.notDeepEqual(bok.obrot, niebo.obrot);
  if (args.bezPanelu) await interfejs();
  assert(await widac('buduj') && !await widac('pomin'));
  await js("document.querySelector('#powrot').click()");
  const powrot = await klatki();
  assert.equal(powrot.tryb, 'wybor');
  assert.equal(powrot.hamowanie.spalenie, 0);
  assert.deepEqual(await js('return window.__kompilacje'), []);
  console.log('Lot i powrót do mapy OK. Brak kompilacji synchronicznych podczas lotu.');
  if (args.budowa) {
    await js("document.querySelector('#laduj').click()");
    await klatki();
    await js("document.querySelector('#pomin').click()");
    assert.equal((await klatki()).tryb, 'grunt');
    await js("document.querySelector('#buduj').click()");
    await sprawdzBudowe(cdp, grunt.cel);
  }
}

// Budowa rusza w tej samej stronie i scenie: znacznik na `window` ginie przy każdym przeładowaniu.
async function sprawdzBudowe(cdp, cel) {
  const js = (kod, limit = 60000) => evaluate(cdp, '(async()=>{const c=window.__cytadela,b=window.__budowa;const czekaj=s=>new Promise(o=>setTimeout(o,1000*s));' + kod + '})()', limit);
  await js('window.__bezPrzeladowania = true');
  if (!await waitFor(cdp, 'window.__cytadela.stats().miasto?.gotowe || window.__cytadela.stats().miasto?.blad', 180000)) throw Error('Miasto nie wczytało się w tle');
  assert.equal(await js('return c.stats().miasto.blad'), null);
  await js("document.querySelector('#buduj').click(); await czekaj(3.5)");
  await screenshotPng(cdp, join(out, 'budowa-wejscie.png'));
  const stan = await js(`
    b.drogi('odrazu');
    const w = b.miasto.stan.wezly.find(w => w.wylot === 'E');
    const droga = await b.wykonaj({ typ: 'droga', klasa: 'ulica', ksztalt: 'prosta', punkty: [[w.x, w.y], [w.x + 320, w.y]] });
    const strefa = await b.wykonaj({ typ: 'wylej', x: w.x + 160, y: w.y + 40, strefa: 'mieszkaniowa' });
    b.przewin(90); // domy stoją od ok. 65 do 107 s, potem strefa się przebudowuje
    await czekaj(4);
    const m = c.miasto, t = m.G.teren;
    return { cel: c.stats().cel, tryb: c.stats().tryb, droga, strefa, srodek: t.wysokosc(0, 0), budynki: b.stats().wzrost.dzialki,
      drogi: b.miasto.stan.krawedzie.length, grunt: c.stats().nadGruntem, bledy: b.stats().bledy };`);
  writeFileSync(join(out, 'budowa.json'), JSON.stringify(stan, null, 2));
  await screenshotPng(cdp, join(out, 'budowa.png'));
  for (const k of ['lon', 'lat', 'wysokosc', 'biom']) assert.equal(stan.cel[k], cel[k], k);
  assert.equal(stan.tryb, 'budowa');
  assert(Math.abs(stan.srodek) < 0.01, 'Środek miasta poza lądowiskiem');
  assert(stan.droga.ok, stan.droga.blad);
  assert(stan.strefa.ok, stan.strefa.blad);
  assert(stan.budynki.gotowe > 0, 'Nic się nie wybudowało');
  assert.deepEqual(stan.bledy, []);
  console.log('Budowa w scenie planety, droga i strefa OK.');
  await js("document.querySelector('#w-orbita').click(); await czekaj(1.2)");
  assert.equal(await js('return c.stats().tryb'), 'wybor');
  await screenshotPng(cdp, join(out, 'orbita-miasta.png'));
  await js("document.querySelector('#laduj').click(); await czekaj(2.5)");
  assert.equal(await js('return c.stats().tryb'), 'budowa');
  assert.equal(await js('return b.miasto.stan.krawedzie.length'), stan.drogi);
  await js("b.setView({ pora: 'noc' }); await czekaj(5)");
  await screenshotPng(cdp, join(out, 'budowa-noc.png'));
  assert.deepEqual(await js('return b.stats().bledy'), []);
  assert.deepEqual(await js('return window.__kompilacje'), []);
  assert.equal(await js('return window.__bezPrzeladowania'), true, 'Strona się przeładowała');
  console.log('Mapa planety, powrót do miasta i noc bez przeładowania strony OK.');
}

function roznicaChmur(etap) {
  const a = readPng(join(out, etap + '.png'));
  const b = readPng(join(out, etap + '-material.png'));
  assert.equal(a.width, b.width);
  assert.equal(a.height, b.height);
  let suma = 0, maksimum = 0, powyzej2 = 0;
  for (let i = 0; i < a.data.length; i += 4) {
    const d = Math.max(Math.abs(a.data[i] - b.data[i]), Math.abs(a.data[i + 1] - b.data[i + 1]),
      Math.abs(a.data[i + 2] - b.data[i + 2]));
    suma += d;
    maksimum = Math.max(maksimum, d);
    if (d > 2) powyzej2++;
  }
  return { srednia: +(suma / (a.width * a.height)).toFixed(6), maksimum, powyzej2 };
}

async function kosztLotu(js, cdp) {
  if (!args.naturalnie) await js("document.querySelector('#lawica').click(); await new Promise(r => setTimeout(r, 3500))");
  const lot = await js(`document.querySelector('#laduj').click();
    const {planeta,renderer:r,oplyw,plazma,zegar} = h.pomiar;
    let tryb = '', klatka, start, n, koniec;
    if (${Boolean(args.porownajChmury)}) {
      const {krok,aktywne} = planeta.chmuryLotu;
      const oblicz = krok.update;
      krok.update = ctx => {
        if (tryb === 'bezposrednio') aktywne.value = 0;
        else return oblicz(ctx);
      };
    }
    h.pomiar.stop = true;
    const render = r.render.bind(r);
    const ustaw = planeta.ustaw;
    planeta.ustaw = (lon,lat,wys,s,sun,t,chmury,typ,czas) =>
      ustaw(lon,lat,wys,s,sun,t,tryb === 'bezChmur' ? 0 : chmury,typ,czas);
    h.pozycja = t => { h.czasLotu(t); zegar(t + 10); };
    h.pozycja(0);
    r.render = (scena,kamera) => {
      if (scena !== planeta.scena || kamera !== planeta.uniformy.kamera || !koniec) return render(scena,kamera);
      const gaz = oplyw.grupa.visible;
      if (tryb === 'bezGazu') oplyw.grupa.visible = plazma.rama.visible = false;
      render(scena,kamera);
      oplyw.grupa.visible = gaz; plazma.rama.visible = true;
      if (++klatka === n) {
        const gotowe = koniec;
        koniec = null;
        h.pomiar.stop = true;
        // Po renderze sceny dochodzą jeszcze bloom i fala uderzeniowa.
        queueMicrotask(() => r.backend.device.queue.onSubmittedWorkDone()
          .then(() => gotowe((performance.now()-start)/n)));
      } else if (tryb === 'lot') h.pozycja(h.t0 + klatka / 240);
    };
    h.seria = async (co,ile,t) => {
      tryb = co;
      h.t0 = t;
      await r.backend.device.queue.onSubmittedWorkDone();
      n = ile;
      klatka = 0;
      start = performance.now();
      h.pomiar.stop = false;
      const ms = await new Promise(resolve => { koniec = resolve; });
      tryb = '';
      return +ms.toFixed(3);
    };
    return h.stats();`);
  const wyniki = [];
  for (const [etap, t] of [['zejscie',6],['wejscie',13],['plazma',21],['klapy',27],['chmury',29.5],
    ['tunel',32],['strugi',lot.dotyk-13],['hamowanie',lot.dotyk-9],['dotyk',lot.dotyk+0.15],['grunt',lot.koniec]]) {
    await js('h.pozycja('+t+')');
    const seria = (co,n) => js('return h.seria("'+co+'",'+n+','+t+')', 45000);
    await seria('rozgrzewka', 16);
    const s = await js('return h.stats()');
    await screenshotPng(cdp, join(out,etap+'.png'));
    const w = { etap, h: Math.round(s.h) };
    if (args.porownajChmury && await js('return h.pomiar.planeta.chmuryLotu.aktywne.value')) {
      w.bezposrednio = await seria('bezposrednio', 64);
      await screenshotPng(cdp, join(out,etap+'-material.png'));
      w.obliczone = await seria('pelny', 64);
      w.roznicaRGB = roznicaChmur(etap);
    }
    if (args.rozklad) {
      for (const co of ['pelny','bezChmur','bezGazu']) w[co] = await seria(co, 24);
    }
    w.ms = await seria('lot', 96);
    w.fps = Math.round(1000/w.ms);
    console.log(JSON.stringify(w));
    wyniki.push(w);
    writeFileSync(join(out,'lot.json'),JSON.stringify(wyniki,null,2));
  }
  assert.deepEqual(await js('return window.__kompilacje'), []);
}

async function kosztMapy(js, kadr, out) {
  await js(`const {kadr, planeta, renderer:r} = h.pomiar;
    const zoom = h.stats().nadGruntem * Math.exp(-240 * 0.0012);
    kadr.zmienZoom(-240, innerWidth / 2 - 196, innerHeight / 2);
    const render = r.render.bind(r);
    let mierz = false, oczekuje = false, gpu = [], cpu = [], obrot = 0, tryb = '';
    let stop = false, rysunki;
    let czasLotu = 0;
    const ustaw = planeta.ustaw;
    const glob = planeta.przelot?.mesh ?? planeta.scena.children[0];
    planeta.ustaw = (lon, lat, wys, s, sun, czas) =>
      ustaw(lon, lat, wys, s, sun, czas, tryb === 'bez chmur' ? 0 : 1, 0, obrot || tryb === 'statek' ? czas : 0);
    r.render = (scena, kamera) => {
      if (scena !== planeta.scena || kamera !== planeta.uniformy.kamera) return render(scena, kamera);
      if (stop) return;
      const aktywny = mierz && !oczekuje;
      r.backend.trackTimestamp = aktywny;
      const obiekty = scena.children;
      const ukryte = tryb==='pusty' ? obiekty.filter(o=>o.visible) :
        tryb==='tło' ? [glob] : [];
      const licznik = r.info.render.drawCalls;
      for (const o of ukryte) o.visible = false;
      const t = performance.now();
      render(scena, kamera);
      if (mierz) { cpu.push(performance.now() - t); rysunki = r.info.render.drawCalls - licznik; }
      for (const o of ukryte) o.visible = true;
      if (aktywny) {
        oczekuje = true;
        const lista = gpu;
        r.resolveTimestampsAsync('render').then(ms => {
          if (ms > 0) lista.push(ms);
          oczekuje = false;
        });
      }
      if (obrot) kadr.obrotMapy(obrot,0);
      if (tryb === 'statek') h.czasLotu(czasLotu += 1 / 240);
    };
    const czekaj = async n => { for (let i=0;i<n;i++) await new Promise(requestAnimationFrame); };
    const oproznij = async () => {
      stop = true;
      await r.backend.device.queue.onSubmittedWorkDone();
      stop = false;
    };
    h.test = async (co, n=144) => {
      tryb = co; obrot = co === 'ruch' || co === 'niska' ? 2 : 0;
      await oproznij();
      await czekaj(8);
      await oproznij();
      gpu=[]; cpu=[];
      mierz = true;
      // W krótkich seriach opróżniamy kolejkę, żeby kolejne warianty
      // nie mierzyły pracy zleconej przez poprzedni.
      for (let i=0;i<n;i+=12) {
        await czekaj(12);
        await oproznij();
      }
      mierz = false;
      await oproznij();
      // FPS w osobnej, nieprzerwanej serii bez odczytów znaczników GPU.
      // Czekamy też na ostatnią zleconą klatkę.
      let fps;
      if (obrot || co === 'statek') {
        const ile = planeta.przelot ? 720 : 120;
        const start = performance.now(), nr = h.stats().numer;
        await czekaj(ile);
        const gotowe = h.stats().numer - nr;
        await oproznij();
        fps = Math.round(gotowe * 1000 / (performance.now() - start));
      }
      obrot = 0;
      tryb = '';
      const stat = a => {
        a.sort((a,b)=>a-b);
        const f = q => a[Math.floor(q*a.length)];
        return {n:a.length,p50:f(.5),p95:f(.95),p99:f(.99)};
      };
      return {co, gpu:stat(gpu),cpu:stat(cpu),fps,rysunki,h:h.stats().nadGruntem,px:[r.domElement.width,r.domElement.height]};
    };
    h.niska = async () => {
      kadr.pokaz(h.stats().cel);
      await czekaj(3);
      const start = h.stats().nadGruntem;
      kadr.zmienZoom(Math.log(320000/start)/0.0012, innerWidth/2 - 196, innerHeight/2);
      while (h.stats().nadGruntem > 321000) await czekaj(4);
    };
    while (h.stats().nadGruntem > zoom + 500) await czekaj(4);`, 30000);
  await kadr('mapa');
  const wyniki = [];
  const kadry = args.wzorzec ? ['pełny', 'bez chmur', 'tło', 'ruch'] : ['pełny', 'tło', 'ruch', 'niska', 'statek'];
  for (const co of kadry) {
    if (co === 'niska') {
      await js('await h.niska()', 30000);
      await kadr('niska');
    }
    if (co === 'statek') {
      await js("document.querySelector('#orbitalnie').click(); document.querySelector('#laduj').click(); h.czasLotu(0);");
      await kadr('nad-planeta');
    }
    const w = await js('return h.test('+JSON.stringify(co)+')', 30000);
    console.log(w);
    assert(w.gpu.n > 0, 'Brak znaczników GPU');
    if (co === 'statek') {
      const s = await kadr('przelot');
      assert(s.tryb === 'lot' && s.orbitalny && s.d > 5e6 && s.h > 300000);
    }
    wyniki.push(w);
  }
  writeFileSync(join(out,'gpu.json'),JSON.stringify(wyniki,null,2));
  assert.deepEqual(await js('return window.__kompilacje'), []);
}
