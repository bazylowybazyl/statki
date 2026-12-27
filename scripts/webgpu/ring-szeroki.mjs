// Próba kształtu Terra Novy w gra.html. Zrzuty, mediana odstępu klatek i pełnego czasu GPU (render + compute).
//   node scripts/webgpu/ring-szeroki.mjs                             wszystkie warianty po kolei i arkusz JPG
//   node scripts/webgpu/ring-szeroki.mjs --wariant plaski150,ziemia150 --sceny c,d,g
//   node scripts/webgpu/ring-szeroki.mjs --arkusz                    tylko arkusz z gotowych PNG
//   --wariant dzisiejszy|plaski80|plaski150|plaski220|ziemia150|kosmos150   --rozm 1600x900   --klatki 180
//   --katD 96 --katG 160 (° od Słońca)   --glebokosc 0.53   --out .tmp/ring-szeroki
//   --start noc lub --przylot brama   dodatkowy sprawdzian z osobnym --out
//   --home   po zdjęciach powtarza start przez F9, dla płaskiego także Home do bramy i jeszcze raz F9
//   --pamiec   suma procesów przeglądarki, jak w gra-zrzuty.mjs
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { kierunekRingu } from '../../src/game/ringSzeroki/wymiary.js';
import { startVite, startChrome, evaluate, parseArgs, attachLogs, screenshotPng, waitFor } from './wspolne.mjs';

const args = parseArgs(), out = args.out || '.tmp/ring-szeroki', [width, height] = (args.rozm || '1600x900').split('x').map(Number);
const warianty = {
  dzisiejszy: ['dzisiejszy', 150, 'Dzisiejszy', 'c a b d e g f'],
  plaski150: ['plaski', 150, 'Płaski  ·  150 km', 'c a b d e g f'],
  ziemia150: ['ziemia', 150, 'Wierzchem do Ziemi  ·  150 km', 'c a b d h g f'],
  kosmos150: ['kosmos', 150, 'Miastem w stronę kosmosu  ·  150 km', 'c a b d h g f'],
  plaski80: ['plaski', 80, 'Płaski  ·  80 km', 'c b'],
  plaski220: ['plaski', 220, 'Płaski  ·  220 km', 'c b']
};
const opisy = {
  a: '20 000 km od środka Ziemi na poziomie ringu',
  b: '20 000 km w bok i 7000 km powyżej płaszczyzny ringu',
  c: 'Koniec przylotu',
  d: '5 km nad lądem',
  e: 'Kanał przy R01',
  f: 'Z powierzchni Ziemi pod ringiem',
  g: 'Strona nocna',
  h: 'Górski brzeg w słońcu · bez kanału'
};

// Kod dla strony. Kadr C korzysta bezpośrednio z kamery gry. Pozostałe kadry mają oko ustawione
// w metrach, po obrocie kamery planety i przed pierwszym modułem korzystającym z jej rzutu.
async function naStronie(ustawienia) {
  const h = window.__gra, { Core3D: C, kam, F, u } = h.wnetrze;
  const { modulPlanety } = await import('/src/gra/planeta21/modul.js');
  const { kwaternionBazy, zastosujKadr } = await import('/src/gra/kamera.js');
  const { geografia } = await import('/src/game/planeta21/uklad.js');
  const oryginal = modulPlanety.poKamerze;
  let kadr = null, ctx;
  modulPlanety.poKamerze = function (gra, t) {
    ctx = gra;
    oryginal.call(this, gra, t);
    if (!kadr) return;
    const c = t.cam, { oko, przod, prawo, gora, d } = kadr;
    c.position.x = oko[0]; c.position.y = oko[1]; c.position.z = oko[2];
    for (let i = 0; i < 3; i++) {
      c.przod[i] = przod[i]; c.prawo[i] = prawo[i]; c.gora[i] = gora[i];
      c.cel[i] = oko[i] + d * przod[i];
    }
    c.odleglosc = d;
    c.pxNaJednostke = c.zoom = c.viewH / (2 * d * Math.tan(c.fov * Math.PI / 360));
    kwaternionBazy(c, c.quaternion);
    zastosujKadr(c, null, gra.kule);
  };
  // Headless bez VSync nie może wyprzedzić GPU o dziesiątki klatek.
  const q = C.renderer.backend.device.queue, raf = requestAnimationFrame.bind(window), konce = [];
  let petla;
  window.requestAnimationFrame = f => petla && petla !== f ? raf(f) : raf(async t => {
    if (petla && petla !== f) return f(t);
    if (konce.length >= 4) await konce.shift();
    const przed = C.gpuFrameId;
    f(performance.now());
    if (C.gpuFrameId !== przed) { petla = f; konce.push(q.onSubmittedWorkDone()); }
  });
  document.body.classList.add('bez-hud');
  await h.runFrames(10);
  const { SUN, planets } = ctx.uklad;
  const ziemia = planets.find(p => p.id === 'earth'), ring = ziemia.ringTN;
  const { srodek: s, orbita: o } = ring.plan, P = ring.proba, pionowy = ustawienia.pion;
  if ((P?.ksztalt ?? 'dzisiejszy') !== ustawienia.ksztalt || (P && P.szerokosc !== ustawienia.km * 1000))
    throw Error('Inny wybór F2 niż w nazwie przebiegu');
  const rad = Math.PI / 180, slonce = Math.atan2(-SUN.y - s.y, SUN.x - s.x);
  const punkt = (a, r, z = 0) => [s.x + Math.cos(a) * r, s.y + Math.sin(a) * r, z];
  const norm = v => { const m = Math.hypot(...v); return v.map(x => x / m); };
  const iloczyn = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const Z = [0, 0, 1];
  const ujecie = (oko, kierunek, pion, d = 4000) => {
    const przod = norm(kierunek), prawo = norm(iloczyn(przod, pion));
    kadr = { oko, przod, prawo, gora: iloczyn(prawo, przod), d };
  };
  window.__koniecKadrow = () => {
    kadr = null;
    h.pokazGracza(true);
    document.body.classList.remove('bez-hud');
  };
  window.__polozenie = () => {
    const b = ctx.fiz.gracz.model.bodies[0].pos, p = h.naped.celeSwiata().find(q => q.id === 'start');
    const R = ctx.okr3d.obrazGracza().rama.R, x = b.x + u.X - s.x, y = b.y + u.Y - s.y;
    return {
      odPrzylotu: Math.round(Math.hypot(b.x - p.x, b.y - p.y, b.z - p.z)),
      odBramy: Math.round(Math.hypot(u.X + b.x - ring.port.x, u.Y + b.y + ring.port.y, b.z)),
      z: Math.round(b.z), horyzont: ctx.fiz.horyzontStan?.t ?? 0,
      pionOkretu: +(pionowy ? pionowy * (R[2] * x + R[5] * y) / Math.hypot(x, y) : R[8]).toFixed(4)
    };
  };
  window.__ustawKadr = async id => {
    const opis = {};
    if (id === 'c') {
      // Start BRAMA leży 180 m bliżej wlotu niż dokładny cel podróży. Próby startują już w swoim punkcie przylotu.
      if (!P) await F.ustawGracza(ring.port.x - u.X, -ring.port.y - u.Y, 0, ring.port.kurs);
    } else {
      h.pokazGracza(false);
      if (kam.ring) kam.ring.podglad = false;
      const a = id === 'h' ? slonce - (pionowy > 0 ? 56.11 : 98) * rad :
        id === 'd' ? slonce - ustawienia.katD * rad : id === 'g' ? slonce - ustawienia.katG * rad :
        id === 'e' ? o.kat + 8400 / o.r : id === 'f' ? slonce - ustawienia.katF * rad : slonce - .68;
      const R = [Math.cos(a), Math.sin(a), 0], T = [R[1], -R[0], 0];
      if (id === 'a' || id === 'b') {
        const oko = punkt(a, 20000000, id === 'b' ? 7000000 : 0);
        ujecie(oko, [s.x - oko[0], s.y - oko[1], -oko[2]], Z);
      } else if (id === 'e') {
        ujecie(punkt(a, o.r, 250), T.map((x, i) => x - .24 * R[i] + .035 * Z[i]), Z);
      } else if (id === 'h') {
        const pion = R.map(x => pionowy * x);
        ujecie(punkt(a, o.r + pionowy * 13500, -P.szerokosc / 2 - 14500),
          T.map((x, i) => x + .62 * Z[i] - .36 * pion[i]), pion);
      } else if (id === 'f') {
        const geo = {};
        geografia(...R, geo);
        const g = h.planeta21.grunt(geo.lon, geo.lat);
        if (!g || h.planeta21.wymiana()?.aktywna !== 'earth') throw Error('Brak gruntu Ziemi');
        opis.grunt = g.h;
        ujecie(punkt(a, ziemia.ladowanie.R + g.h + 3), R.map((x, i) => x + .32 * T[i]), Z, 25);
      } else {
        const luk = (o.kat - a) * o.r, v = ustawienia.glebokosc;
        const grunt = P ? h.ringSzeroki.wysokosc(luk, v) : -419, nad = id === 'd' ? 5000 : 13500;
        const bok = pionowy ? pionowy * (grunt + nad) : (P ? 11800 - v * P.szerokosc : -8700);
        const z = pionowy ? (v - .5) * P.szerokosc : grunt + nad;
        const pion = pionowy ? R.map(x => pionowy * x) : Z, wGlab = pionowy ? Z : R.map(x => -x);
        ujecie(punkt(a, o.r + bok, z), T.map((x, i) => x + .61 * wGlab[i] - .68 * pion[i]), pion);
        Object.assign(opis, { luk, v, grunt, nad, bok, z });
      }
      const [x, y, z] = kadr.oko;
      await F.ustawGracza(x - u.X, y - u.Y, z, a - Math.PI / 2);
    }
    await h.runFrames(id === 'c' ? 110 : 75);
    if (id === 'c') opis.polozenie = window.__polozenie();
    if (P) opis.lad = h.ringSzeroki.stan();
    const stat = h.stats(), oko = stat.kamera.pozycja;
    return { ...opis, oko: [oko[0] - s.x, oko[1] - s.y, oko[2]], przod: kam.cam.przod.slice(), sync: stat.pipelineSync };
  };
  window.__zmierzKadr = async n => {
    // Pomiary wyłącznie na klatkach gry, przed odczytem PNG. To te same odstępy co pod P.
    h.perf.wyczysc();
    const od = C.gpuFrameId;
    await h.runFrames(n);
    const doId = C.gpuFrameId, m = h.perf.stan(), wyniki = [];
    await h.runFrames(24); // wyniki znaczników pojawiają się z opóźnieniem
    for (let f = od; f < doId; f++) {
      const ms = C.gpuFrameMsOf(f);
      if (ms >= 0) wyniki.push(ms);
    }
    wyniki.sort((a, b) => a - b);
    const j = wyniki.length >> 1;
    const gpu = wyniki.length ? (wyniki[j] + wyniki[(wyniki.length - 1) >> 1]) / 2 : null;
    return { klatkaMs: m.medianaMs, gpuMs: gpu === null ? null : +gpu.toFixed(3), klatki: m.probki, probkiGPU: wyniki.length,
      rysunki: h.stats().klatka.rysunki, trojkaty: C.lastFrameRenderInfo?.total?.triangles };
  };
  return { R: o.r, katR01: o.kat, slonce, start: h.stats().kamera.stan, ladowanieMs: h.stats().czasy.ladowanieMs };
}

// Rzeczywiste skróty, już po pomiarach. Na F9 nie poprawiamy pozy narzędziem.
async function sprawdzPowrot(cdp, katalog, plaski) {
  const wynik = {};
  const nacisnij = async (key, kod) => {
    for (const type of ['rawKeyDown', 'keyUp']) await cdp.send('Input.dispatchKeyEvent', { type, key, code: key, windowsVirtualKeyCode: kod });
  };
  const f9 = async (plik) => {
    await nacisnij('F9', 120);
    const stan = await evaluate(cdp, 'window.__gra.runFrames(110).then(() => window.__polozenie())');
    await screenshotPng(cdp, join(katalog, plik + '.png'));
    return stan;
  };
  await evaluate(cdp, 'window.__koniecKadrow()');
  wynik.start = await f9('start-f9');
  if (plaski) {
    await nacisnij('Home', 36);
    wynik.home = await evaluate(cdp, `(async () => {
      const h = window.__gra, fiz = h.wnetrze.fiz, t = fiz.czas;
      let ruszyl = false;
      do {
        await h.runFrames(4);
        const s = h.naped.stan();
        if (s.podroz) ruszyl = true;
        else if (ruszyl || fiz.czas - t > 2) break;
      } while (fiz.czas - t < 120);
      await h.runFrames(60);
      return { ruszyl, czas: h.naped.stan().ostatniaPodroz?.czas, ...window.__polozenie() };
    })()`, 240000);
    await screenshotPng(cdp, join(katalog, 'home.png'));
    wynik.powtorzenie = await f9('po-home-f9');
  }
  wynik.ok = wynik.start.odPrzylotu < 500 && wynik.start.pionOkretu > .99 && (!plaski || (wynik.home.odBramy < 2000 &&
    Math.abs(wynik.home.z) < 300 && wynik.powtorzenie.odPrzylotu < 500));
  console.log('F9 / Home', wynik);
  if (!wynik.ok) process.exitCode = 1;
  return wynik;
}

async function przebieg(nazwa, zArkuszem) {
  if (!Object.hasOwn(warianty, nazwa)) throw Error('Nieznany wariant ' + nazwa);
  const [ksztalt, km, , lista] = warianty[nazwa];
  const pion = kierunekRingu({ ksztalt });
  const sceny = args.sceny ? args.sceny.split(',') : lista.split(' ');
  for (const id of sceny) if (!Object.hasOwn(opisy, id) || (id === 'e' && pion) || (id === 'h' && !pion))
    throw Error('Niedostępny kadr ' + id);
  // C musi być pierwsze, przed przestawieniem okrętu.
  sceny.sort((a, b) => Number(b === 'c') - Number(a === 'c'));
  const katalog = join(out, nazwa), plik = join(katalog, 'raport.json');
  mkdirSync(katalog, { recursive: true });
  const poprzedni = args.sceny && existsSync(plik) ? JSON.parse(readFileSync(plik, 'utf8')) : null;
  const raport = { nazwa, width, height, czas: new Date().toISOString(), kadry: poprzedni?.kadry ?? {} };
  const zapisz = () => writeFileSync(plik, JSON.stringify(raport, null, 2));
  const chrome = await startChrome({ width, height }), { cdp } = chrome;
  let server, logi;
  try {
    logi = await attachLogs(chrome);
    const vite = await startVite(Number(args.port || 5689));
    server = vite.server;
    const query = new URLSearchParams({ ukladPlanet: 'duzy', ringKsztalt: ksztalt, ringSzerokosc: km,
      ringPrzylot: args.przylot || 'gora', ringStart: args.start || 'slonce' });
    await cdp.send('Page.navigate', { url: vite.base + '/gra.html?' + query });
    const koniec = "window.__gra?.ready || window.__gra?.error || (!window.__gra && location.pathname === '/gra.html' && document.readyState === 'complete')";
    if (!await waitFor(cdp, koniec, 360000)) throw Error('Gra nie wystartowała');
    const blad = await evaluate(cdp, 'window.__gra.error');
    if (blad) throw Error(blad);
    const ustawienia = { ksztalt, km, pion, katD: Number(args.katD || 96), katG: Number(args.katG || 160), katF: Number(args.katF || 45), glebokosc: Number(args.glebokosc || .53) };
    raport.swiat = await evaluate(cdp, '(' + naStronie + ')(' + JSON.stringify(ustawienia) + ')');
    console.log(nazwa, raport.swiat);
    for (const id of sceny) {
      const k = await evaluate(cdp, 'window.__ustawKadr("' + id + '")');
      if ('cde'.includes(id)) {
        Object.assign(k, await evaluate(cdp, 'window.__zmierzKadr(' + Number(args.klatki || 180) + ')'));
        if (k.gpuMs === null) { console.error('Brak pełnej próbki karty'); process.exitCode = 1; }
      }
      await screenshotPng(cdp, join(katalog, id + '.png'));
      raport.kadry[id] = k;
      console.log(nazwa, id, JSON.stringify(k));
      zapisz();
    }
    if (args.pamiec) {
      const { pamiecUstalona } = await import('./pamiec-procesow.mjs');
      raport.pamiec = await pamiecUstalona();
      console.log(nazwa, 'RAM [MiB]', raport.pamiec.ram, 'po wczytaniu', raport.pamiec.zaraz);
    }
    if (args.home && ksztalt !== 'dzisiejszy') raport.powrot = await sprawdzPowrot(cdp, katalog, ksztalt === 'plaski');
    const s = await evaluate(cdp, 'window.__gra.stats()');
    raport.pipelineSync = s.pipelineSync;
    raport.pipelineSyncNazwy = s.pipelineSyncNazwy;
    raport.bledy = [...new Set([...s.bledy, ...logi.errors()])];
    console.log(nazwa, 'pipeline w klatce', s.pipelineSync, 'błędy', raport.bledy.length);
    if (s.pipelineSync || raport.bledy.length) { process.exitCode = 1; console.error(s.pipelineSyncNazwy, raport.bledy.slice(0, 8)); }
    zapisz();
    await cdp.send('Page.navigate', { url: 'about:blank' });
    await waitFor(cdp, "location.href === 'about:blank' && document.readyState === 'complete'", 10000);
    await arkusz(cdp, nazwa);
    if (zArkuszem) await arkusz(cdp);
  } catch (e) {
    raport.bledy = [e.message, ...logi?.errors() ?? []];
    console.error(raport.bledy.slice(0, 12));
    throw e;
  } finally {
    zapisz();
    await chrome.close();
    await server?.close();
  }
}

// Skład na pustej stronie po zamknięciu gry. Każdy PNG jest dekodowany osobno, bez zmiany jasności i kontrastu.
function sklad({ wiersze, mini, tytul, format }) {
  const W = mini ? 560 : 992, H = Math.round(W * format), odstep = mini ? 10 : 16, margines = mini ? 14 : 44;
  const kolumny = mini ? 2 : Math.max(...wiersze.map(w => w.kadry.length));
  const szer = 2 * margines + kolumny * (W + odstep) - odstep;
  const cv = document.createElement('canvas'), g = cv.getContext('2d', { alpha: false });
  cv.width = szer;
  cv.height = (mini ? 56 : 165) + wiersze.length * (H + (mini ? 46 : 104)) + margines;
  g.imageSmoothingQuality = 'high';
  const kolor = '#72d4cd', bialy = '#f0f3f5', drugie = '#afbfcd';
  const tekst = (napis, x, y, rozmiar, barwa = bialy, grubosc = 600, doPrawej = false) => {
    g.font = grubosc + ' ' + rozmiar + 'px "Segoe UI", sans-serif';
    g.fillStyle = barwa; g.textAlign = doPrawej ? 'right' : 'left'; g.fillText(napis, x, y);
  };
  g.fillStyle = '#0a121b'; g.fillRect(0, 0, cv.width, cv.height);
  if (mini) tekst(tytul, margines, 35, 23, kolor);
  else {
    tekst('TERRA NOVA', margines, 78, 60, bialy, 700);
    tekst('Porównanie ułożenia i szerokości ringu nad Ziemią', margines, 127, 33, drugie, 400);
    tekst('HULLFALL    /    PRÓBA LOTU', szer - margines, 75, 29, kolor, 600, true);
    tekst('A–G   Ułożenie ringu        H–I   Szerokość płaskiego ringu', szer - margines, 124, 26, drugie, 400, true);
  }
  const miejsca = [];
  wiersze.forEach((wiersz, i) => {
    const y = (mini ? 56 : 165) + i * (H + (mini ? 46 : 104));
    if (!mini) {
      g.fillStyle = '#26394b'; g.fillRect(margines, y, szer - 2 * margines, 2);
      tekst(String.fromCharCode(i + 65), margines, y + 44, 30, kolor);
      tekst(wiersz.tytul, margines + 45, y + 44, 30);
    }
    wiersz.kadry.forEach(({ etykieta, plik, czas }, j) => {
      const start = mini ? 0 : (kolumny - wiersz.kadry.length) / 2;
      const x = margines + (j + start) * (W + odstep), dol = y + (mini ? 33 : 85);
      tekst(etykieta, x, dol - 10, mini ? 16 : 24, drugie, 500);
      if (!mini && czas) tekst(czas, x + W, dol - 10, 22, kolor, 400, true);
      miejsca.push({ x, y: dol });
    });
  });
  window.__wklej = async dane => {
    const obraz = new Image(), m = miejsca.shift();
    obraz.src = 'data:image/png;base64,' + dane;
    await obraz.decode();
    g.drawImage(obraz, m.x, m.y, W, H);
  };
  window.__jpg = () => cv.toDataURL('image/jpeg', mini ? .88 : .95).split(',')[1];
}

async function arkusz(cdp, mini = null) {
  const wiersze = [], pierwsze = ['dzisiejszy', 'plaski150', 'ziemia150', 'kosmos150'], szerokosci = ['plaski80', 'plaski150', 'plaski220'];
  const raport = nazwa => JSON.parse(readFileSync(join(out, nazwa, 'raport.json'), 'utf8'));
  const baza = raport(mini || pierwsze[0]), format = baza.height / baza.width;
  const czas = t => t.toFixed(2).replace('.', ',');
  const kadr = (nazwa, id) => {
    const r = raport(nazwa), k = r.kadry[id], etykieta = mini ? id.toUpperCase() + '   ' + opisy[id] : warianty[nazwa][2];
    const plik = join(out, nazwa, id + '.png');
    if (!k || !existsSync(plik)) throw Error('Brak kadru ' + plik);
    if (r.height !== baza.height || r.width !== baza.width) throw Error('Niezgodna rozdzielczość dla ' + nazwa);
    return { plik, etykieta, czas: k.gpuMs != null ? 'klatka ' + czas(k.klatkaMs) + ' ms    GPU ' + czas(k.gpuMs) + ' ms' : '' };
  };
  if (mini) {
    const lista = Object.keys(baza.kadry).sort();
    for (let i = 0; i < lista.length; i += 2) wiersze.push({ kadry: lista.slice(i, i + 2).map(id => kadr(mini, id)) });
  } else {
    for (const id of 'abcdefg') {
      const tytul = id === 'e' ? 'Kanał przy R01   /   W obu ułożeniach bez kanału widok znad górskiego brzegu' :
        id === 'd' ? opisy.d + '   /   96° od Słońca, po zewnętrznej stronie obręczy jest już noc' : opisy[id];
      wiersze.push({ tytul, kadry: pierwsze.map(n => kadr(n, id === 'e' && kierunekRingu({ ksztalt: warianty[n][0] }) ? 'h' : id)) });
    }
    for (const id of ['b', 'c']) wiersze.push({ tytul: 'Szerokość   /   ' + opisy[id], kadry: szerokosci.map(n => kadr(n, id)) });
  }
  const plan = { wiersze, format, mini, tytul: mini ? warianty[mini][2] : '' };
  await evaluate(cdp, '(' + sklad + ')(' + JSON.stringify(plan) + ')');
  for (const { kadry } of wiersze) for (const { plik } of kadry) if (plik) {
    await evaluate(cdp, 'window.__wklej("' + readFileSync(plik).toString('base64') + '")');
  }
  const wynik = mini ? join(out, mini, 'podglad.jpg') : join(out, 'arkusz.jpg');
  writeFileSync(wynik, Buffer.from(await evaluate(cdp, 'window.__jpg()'), 'base64'));
  console.log(wynik);
}

if (args.arkusz && !args.wariant) {
  const chrome = await startChrome({ webgpu: false });
  try { await arkusz(chrome.cdp); } finally { await chrome.close(); }
} else {
  const wybrane = args.wariant?.split(',') ?? Object.keys(warianty);
  for (const nazwa of wybrane) await przebieg(nazwa, (!args.wariant || !!args.arkusz) && nazwa === wybrane.at(-1));
}
