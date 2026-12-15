// node scripts/webgpu/planeta-seamless-demo.mjs --out .tmp/planeta-ciagla/pomiar
// W nazwach PNG 0 = bez chmur, 1 = pełna jakość, 2 = lekka (--lekkaPng dla całej serii).
// --ruch mierzy przesunięcie o 3 px nad wybrzeżem w 1440 × 900. Czas pogody stoi.
// --zoom zapisuje pary z góry, zgodność rozkładu i stosunek średnich przy podwojeniu wysokości.
// --miejsce 1 wybiera rzekę, 4 zakole, domyślnie wybrzeże (2). Domyślnie B, --liczne wybiera A.
// --zoom --miejsce 5 bada na równiku nad oceanem powtórki skupisk co 58,8 km.
// --sdf dodaje wariant 3 poniżej 40 km. --lot porównuje modele z pułapu chmur przy nachyleniu 79°.
// --stabilnosc porównuje promienie w oku cyklonu po obrocie i po przelocie wzdłuż osi widoku.
// --teren porównuje ujęcia grani, rzeki i wyżyny po wypełnieniu płatów roślinności.
// --pasma porównuje rzeźbę wzmocnioną z bazową (przycisk R) od orbity do niskiego lotu.
// --roslinnosc sprawdza przejścia od źdźbeł do widoku regionu bez zasłony chmur.
import { join } from 'node:path';
import { mkdirSync, writeFileSync } from 'node:fs';
import { attachLogs, evaluate, parseArgs, screenshotPng, startChrome, startVite, waitFor } from './wspolne.mjs';
import { readPng } from './png.mjs';

const args = parseArgs();
const out = args.out || '.tmp/planeta-ciagla/pomiar';
const pionowo = !!(args.ruch || args.zoom);
const teren = !!(args.teren || args.roslinnosc || args.pasma);
const width = Number(args.width || (args.stabilnosc ? 1024 : pionowo || args.lot || teren ? 1440 : 5120));
const height = Number(args.height || (args.stabilnosc ? 640 : pionowo || args.lot || teren ? 900 : 1440));
const probki = Number(args.probki || 12);
if (!Number.isInteger(probki) || probki <= 0) throw Error('Liczba próbek musi być dodatnią liczbą całkowitą.');
const kadry = args.stabilnosc ? [] : args.pasma ? [[0, [12031000, 4200000, 1600000, 400000, 95000, 20000, 3600]]] : args.roslinnosc ? [
  [4, [2, 12, 25, 60, 100, 180, 300, 450, 700, 920, 1200, 1800, 2500, 3500, 4000, 5600, 8000, 12500, 23000, 50000, 95000]],
  [0, [2, 900, 3600, 20000, 95000, 190000]], [1, [95000]], [2, [95000]]
] : args.teren ? [[0, [3600, 900, 120, 2]], [1, [6000]], [4, [4000, 1200, 450, 100, 25, 2]]]
  : args.ruch ? [[2, [300000, 95000, 25000]]]
  : args.zoom ? [[Number(args.miejsce ?? 2), [25000, 50000, 100000, 200000, 400000, 800000, 1600000]]]
  : args.lot ? [[2, [6750]], [1, [6750]], [3, [6750]], [0, [3950]]] : [
  [0, [12031000, 2000000, 400000, 95000, 20000, 3000, 1200, 120, 2]],
  [1, [60000, 6000, 600, 8]], [2, [25000, 6700, 40]]
];
const wyniki = [];
const nachylenie = (i, h) => (i === 4
  ? ({ 12500: 15, 8000: 30, 5600: 46, 4000: 55, 3500: 56, 2500: 58, 1800: 60, 1200: 63, 920: 64,
    700: 65, 450: 65, 300: 68, 180: 75, 100: 83, 60: 83, 25: 84, 12: 86, 2: 87 })[h]
  : ({ 6000: 53, 3600: 74, 900: 78, 120: 87, 2: 87 })[h]) ?? 0;
let poprzedniaMapa;
mkdirSync(out, { recursive: true });

function roznica(a, b, przesuniecie) {
  let suma = 0, liczba = 0;
  for (let y = height >> 2; y < 3 * height / 4; y++) {
    for (let x = width >> 2; x < 3 * width / 4; x++) {
      const i = (y * width + x) * 4;
      for (let j = 0; j < 3; j++) suma += Math.abs(a.data[i + przesuniecie * 4 + j] - b.data[i + j]);
      liczba += 3;
    }
  }
  return +(suma / liczba).toFixed(3);
}

// Biały punkt izolowany od pozostałych chmur. Próg wkładu odrzuca m.in.
// ostre błyski na wodzie, które są już w ujęciu bez chmur.
function bialePunkty(bez, z) {
  const d = z.data, tlo = bez.data, w = 4 * width;
  const jasnosc = i => d[i] + d[i + 1] + d[i + 2];
  let liczba = 0;
  for (let y = 1; y < height - 1; y++) for (let x = 1; x < width - 1; x++) {
    const i = y * w + x * 4, s = jasnosc(i);
    if (s < 3 * 180 || s - tlo[i] - tlo[i + 1] - tlo[i + 2] < 80) continue;
    if (Math.max(jasnosc(i - 4), jasnosc(i + 4), jasnosc(i - w), jasnosc(i + w),
      jasnosc(i - w - 4), jasnosc(i - w + 4), jasnosc(i + w - 4), jasnosc(i + w + 4)) < 3 * 160) liczba++;
  }
  return liczba;
}

// Na równiku przy 90°E osie tekstury pokrywają się z osiami kadru.
// Zdejmujemy wolnozmienne tło i porównujemy detal po przesunięciu
// o dawny okres skupisk ±3 px (perspektywa i grubość warstwy).
function powtorkiChmur(mapa, wys) {
  const okres = Math.round(1000 * height / (0.017 * wys * 2 * Math.tan(51 * Math.PI / 360)));
  if (okres > Math.min(width, height) * 0.4 || okres < 8) return {};
  const r = Math.round(okres * 0.16), d = r * width;
  const detal = new Float32Array(mapa.length);
  for (let y = r; y < height - r; y++) for (let x = r; x < width - r; x++) {
    const i = y * width + x;
    detal[i] = mapa[i] - (mapa[i-r] + mapa[i+r] + mapa[i-d] + mapa[i+d]) * 0.25;
  }
  function szczyt(pion) {
    let wynik = 0;
    for (let k = okres - 3; k <= okres + 3; k++) {
      const dx = pion ? 0 : k, dy = pion ? k : 0;
      let a = 0, b = 0, ab = 0;
      for (let y = Math.floor(height * 0.2); y + dy < height * 0.8; y += 3) {
        for (let x = Math.floor(width * 0.18); x + dx < width * 0.82; x += 3) {
          const i = x + y * width, u = detal[i], v = detal[i + dx + dy * width];
          a += u * u; b += v * v; ab += u * v;
        }
      }
      if (a * b > 0) wynik = Math.max(wynik, ab / Math.sqrt(a * b));
    }
    return +wynik.toFixed(3);
  }
  return { okresPx: okres, powtorkaX: szczyt(false), powtorkaY: szczyt(true) };
}

// Dodatnia różnica względem gruntu ogranicza udział cieni i samego wybrzeża.
// Porównujemy średnie z pól 16 × 16 px z odpowiadającymi im polami 8 × 8 px
// w centrum następnego kadru. To korelacja jasności, uwzględnia też paralaksę.
function zgodnoscPrzyZoomie(bez, z) {
  const mapa = new Float32Array(width * height);
  for (let i = 0; i < mapa.length; i++) {
    let suma = 0;
    for (let c = 4 * i; c < 4 * i + 3; c++) suma += z.data[c] - bez.data[c];
    mapa[i] = Math.max(0, Math.min(1, suma / 250));
  }
  const blisko = poprzedniaMapa;
  poprzedniaMapa = mapa;
  const punkty = bialePunkty(bez, z);
  if (!blisko) return { zgodnoscZPoprzednim: null, bialePunkty: punkty };
  function pole(dane, x, y, bok) {
    let suma = 0;
    for (let j = y; j < y + bok; j++) for (let i = x; i < x + bok; i++) suma += dane[j * width + i];
    return suma / (bok * bok);
  }
  let a = 0, b = 0, aa = 0, ab = 0, bb = 0, n = 0;
  for (let y = (height % 16) >> 1; y + 16 <= height; y += 16) {
    for (let x = (width % 16) >> 1; x + 16 <= width; x += 16) {
      const u = pole(blisko, x, y, 16);
      const v = pole(mapa, Math.round(width / 4 + x / 2), Math.round(height / 4 + y / 2), 8);
      a += u; b += v; aa += u * u; ab += u * v; bb += v * v; n++;
    }
  }
  const norma = Math.sqrt((n * aa - a * a) * (n * bb - b * b));
  return {
    zgodnoscZPoprzednim: norma > 0 ? +((n * ab - a * b) / norma).toFixed(3) : null,
    wkladBlisko: +(a / n).toFixed(5), wkladDaleko: +(b / n).toFixed(5),
    stosunek: a > 0 ? +(b / a).toFixed(4) : null, bialePunkty: punkty
  };
}

// Dwa symetryczne wiersze po zmianie pochylenia mają identyczne promienie na całej szerokości.
// Przy przesunięciu kamery wzdłuż promienia środkowego zgodność jest przybliżona w jego sąsiedztwie.
async function stabilnosc(js, zdjecie, sdf) {
  if (height % 2 || width % 2 || height < 32 || width < height / 8) throw Error('Potrzebny kadr o parzystych wymiarach.');
  const dy = 9, stopien = Math.PI / 180;
  const kat = Math.atan(dy * Math.tan(25.5 * stopien) / height) / stopien;
  const pole = Math.round(height / 32);
  const blad = (a, b, x0, y0, x1, y1, skok) => {
    let suma = 0, n = 0;
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      const i = (y * width + x) * 4;
      for (let c = i; c < i + 3; c++, n++) suma += Math.abs(a.data[c] - b.data[c + skok * width * 4]);
    }
    return +(suma / n).toFixed(3);
  };
  for (const model of sdf ? [0, 1] : [0]) {
    await js(`if(h.stats().sdf && h.stats().sdf.wlaczone!==${!!model})document.querySelector('#sdf').click();`);
    const ujecie = async (nazwa, tilt, droga, h0 = 6750) => {
      await js(`const cel=h.cele[3], lat=cel.lat, t=${tilt}*Math.PI/180, d=${droga};
        const x=d*Math.sin(t), z=h.R+${h0}-d*Math.cos(t), a=Math.atan2(x,z);
        const wys=Math.sqrt(x*x+z*z)-h.R;
        cel.lat=lat+a;
        h.view(wys,3,0);await h.frames(3);
        h.view(wys,3,0,(t+a-h.stats().tilt)*180/Math.PI);cel.lat=lat;await h.frames(6);
        if(Math.abs(h.stats().baza)>0.01)throw Error('Próba wymaga oceanu pod kamerą');`);
      const plik = join(out, nazwa + '-' + model + '.png');
      await zdjecie(plik);
      return readPng(plik);
    };
    const a = await ujecie('obrot-a', 79 - kat, 0), b = await ujecie('obrot-b', 79 + kat, 0);
    const y = (height - dy - 1) / 2;
    const obrot = blad(a, b, 0, y, width, y + 1, dy);
    const c = await ujecie('lot-a', 79, -45), d = await ujecie('lot-b', 79, 45);
    const srodek = (p, q) => blad(p, q, width / 2 - pole, height / 2 - pole, width / 2 + pole, height / 2 + pole, 0);
    const lot = srodek(c, d);
    const nad = srodek(await ujecie('nad-a', 57, -45, 16500), await ujecie('nad-b', 57, 45, 16500));
    const wynik = { model: model ? 'SDF' : 'klasyczny', width, height, obrot, lot, nad };
    console.log(JSON.stringify(wynik));
    wyniki.push(wynik);
  }
  writeFileSync(join(out, 'wyniki.json'), JSON.stringify(wyniki, null, 2));
}

const { server, base } = await startVite(Number(args.port || 5491));
let chrome, logsDema;
try {
  chrome = await startChrome({ width, height, takt: true });
  const { cdp } = chrome, logs = await attachLogs(chrome);
  logsDema = () => logs.all();
  const js = code => evaluate(cdp, '(async()=>{const h=window.__seamless;' + code + '})()');
  const sdf = !!(args.sdf || args.lot);
  if (teren) {
    if (pionowo || args.lot || args.stabilnosc || (args.roslinnosc && (args.teren || args.sdf)) ||
        (args.pasma && (args.roslinnosc || args.teren || args.sdf || args.bezPng)))
      throw Error('Uruchom serię ujęć terenu lub roślinności osobno od pozostałych serii.');
    await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: `
      const utworz = GPUDevice.prototype.createRenderPipeline;
      window.__kompilacje = [];
      GPUDevice.prototype.createRenderPipeline = function(opis) {
        if (window.__seamless?.ready) window.__kompilacje.push(opis.label || 'bez nazwy');
        return utworz.call(this, opis);
      };` });
  }
  await cdp.send('Page.navigate', { url: base + '/dema/planeta-seamless.html?gpu=1&czas=0' + (sdf ? '&sdf=1' : '') });
  if (!await waitFor(cdp, 'window.__seamless?.ready || window.__seamless?.error', 180000)) throw Error('Start dema');
  const blad = await js('return h.error');
  if (blad) throw Error(blad);
  if (teren && !args.pasma && !await js('return h.stats().buki')) throw Error('Brak zestawu buków z dema budowy.');
  if (args.liczne && args.rzadkie) throw Error('Wybierz jeden wariant kłębów.');
  if (args.liczne) await js("document.querySelector('#ilosc').click()");
  if (await js('return h.stats().rzadkie') !== !args.liczne) throw Error('Nieprawidłowa ilość kłębów.');
  await js('document.querySelector("#hide").click();await h.frames(8)');
  if (args.zoom && Number(args.miejsce) === 5)
    await js('h.cele[5] = { lon: Math.PI / 2, lat: 0, kurs: 0 }');
  if (args.stabilnosc) await stabilnosc(js, plik => screenshotPng(cdp, plik), sdf);
  for (const [miejsce, szereg] of kadry) for (const wys of szereg) {
    const wynik = { miejsce, wys, width, height };
    const warianty = args.roslinnosc || args.pasma ? [0] : pionowo ? [0, 1] : [0, 1, 2];
    if (sdf && wys < 40000) warianty.push(3);
    for (const wariant of warianty) {
      const chmury = Number(wariant !== 0);
      const nazwa = miejsce + '-' + wys + '-' + wariant;
      const plik = join(out, nazwa + '.png');
      const przedSdf = wariant === 3 ? await js('return h.stats().czasSdf.probki') : 0;
      const ms = await js(`const i=${miejsce}, z=${wys};
        if(h.stats().sdf && h.stats().sdf.wlaczone!==${wariant === 3})document.querySelector('#sdf').click();
        if(h.stats().oszczedne!==${wariant === 2})document.querySelector('#jakosc').click();
        if(h.stats().chmury!==${chmury})document.querySelector('#cloud').click();
        if(h.stats().oszczedne!==${wariant === 2}||h.stats().chmury!==${chmury})throw Error('Tryb chmur');
        if(${teren}){
          h.view(z,i,0);await h.frames(3);h.view(z,i,0,${nachylenie(miejsce, wys)}-h.stats().tilt*180/Math.PI);
        }else if(${!!args.lot}){
          h.view(z,i);await h.frames(3);h.view(z,i,undefined,79-h.stats().tilt*180/Math.PI);
        }else if(${pionowo}){
          h.view(z,i,0);await h.frames(3);h.view(z,i,0,-h.stats().tilt*180/Math.PI);
        }else h.view(z,i);
        await h.frames(8);
        const limit=performance.now()+30000;
        while (!h.stats().roslinnoscGotowa) {
          if (performance.now()>limit) throw Error('Niepełne okno roślinności');
          await h.frames(2);
        }
        if(${wariant === 3} && !(h.stats().sdf?.waga>0))throw Error('Brak aktywnego pola SDF');
        const a=[];let n=h.stats().gpuProbki;
        if(n)for(let k=0;k<${probki * 12} && a.length<${probki};k++){
          await h.frames(1);const s=h.stats();
          if(s.gpuProbki>n){a.push(s.gpuMs);n=s.gpuProbki}
        }
        if(a.length!==${probki})return null;
        a.sort((a,b)=>a-b);return +((a[(a.length-1)>>1]+a[a.length>>1])*0.5).toFixed(3);`);
      wynik[['bezMs', 'zMs', 'lekkaMs', 'sdfMs'][wariant]] = ms;
      if (wariant === 3) {
        const pomiar = await js('return h.stats().czasSdf');
        if (pomiar.probki > przedSdf && pomiar.pole) wynik.wypiekMs = +pomiar.pole.toFixed(3);
      }
      const zapisz = wariant !== 2 || args.lekkaPng || (miejsce === 2 && wys === 6700);
      if ((!args.bezPng && zapisz) || pionowo) await screenshotPng(cdp, plik);
      if (args.pasma) {
        const bazowy = join(out, nazwa + '-baza.png');
        const przelacz = () => js('document.querySelector("#relief").click();await h.frames(5);return h.stats().pasma');
        if (await przelacz() !== false) throw Error('Nie udało się wyłączyć rzeźby z orbity.');
        await screenshotPng(cdp, bazowy);
        if (await przelacz() !== true) throw Error('Nie udało się włączyć rzeźby z orbity.');
        wynik.roznica = roznica(readPng(plik), readPng(bazowy), 0);
        if (wys >= 1600000 && !wynik.roznica) throw Error('Brak wpływu światła dużych pasm na obraz.');
        if (wys <= 20000 && wynik.roznica) throw Error('Rzeźba z orbity zmienia środek kadru z bliska.');
      }
      if (args.ruch) {
        await js(`const i=${miejsce},z=${wys},cel=h.cele[i],lon=cel.lon;
          cel.lon+=3*z*2*Math.tan(51*Math.PI/360)/(innerHeight*h.R*Math.cos(cel.lat));
          h.view(z,i,0);await h.frames(3);h.view(z,i,0,-h.stats().tilt*180/Math.PI);
          cel.lon=lon;await h.frames(8);`);
        const drugi = join(out, nazwa + '-ruch.png');
        await screenshotPng(cdp, drugi);
        const a = readPng(plik), b = readPng(drugi);
        if (a.width !== width || a.height !== height) throw Error('Rozmiar bufora');
        wynik[wariant === 3 ? 'sdfRoznica' : chmury ? 'zRoznica' : 'bezRoznica'] = [3, 2, 4].map(dx => roznica(a, b, dx));
      }
    }
    if (args.zoom && !args.ruch) {
      const plik = join(out, miejsce + '-' + wys);
      Object.assign(wynik, zgodnoscPrzyZoomie(readPng(plik + '-0.png'), readPng(plik + '-1.png')));
      if (miejsce === 5) Object.assign(wynik, powtorkiChmur(poprzedniaMapa, wys));
    }
    if (wynik.zMs && wynik.bezMs) wynik.kosztMs = +(wynik.zMs - wynik.bezMs).toFixed(3);
    if (wynik.lekkaMs && wynik.bezMs) wynik.kosztLekkaMs = +(wynik.lekkaMs - wynik.bezMs).toFixed(3);
    if (wynik.sdfMs && wynik.bezMs) wynik.kosztSdfMs = +(wynik.sdfMs - wynik.bezMs).toFixed(3);
    console.log(JSON.stringify(wynik));
    wyniki.push(wynik);
    writeFileSync(join(out, 'wyniki.json'), JSON.stringify(wyniki, null, 2));
  }
  if (teren && !args.pasma) {
    await js(`document.querySelector('#hide').click();
      document.querySelector('[data-site="4"]').click();`);
    if (!await waitFor(cdp, 'Math.abs(window.__seamless.stats().wys-100)<0.01 && window.__seamless.stats().roslinnoscGotowa', 60000))
      throw Error('Nie udało się dolecieć nad łąkę.');
    await screenshotPng(cdp, join(out, 'laka-panel.png'));
    for (const [poziom, wysokosc] of [[5, 25], [3, 2]]) {
      await js(`document.querySelector('[data-level="${poziom}"]').click()`);
      if (!await waitFor(cdp, `Math.abs(window.__seamless.stats().wys-${wysokosc})<0.01 && window.__seamless.stats().roslinnoscGotowa`, 60000))
        throw Error('Nie udało się zejść na wysokość ' + wysokosc + ' m.');
      await screenshotPng(cdp, join(out, wysokosc + 'm-panel.png'));
    }
  }
  if (teren) {
    const kompilacje = await js('return window.__kompilacje');
    console.log('Synchroniczne kompilacje po starcie', kompilacje.length);
    if (kompilacje.length) throw Error(kompilacje.join(', '));
  }
  const log = logs.all();
  writeFileSync(join(out, 'konsola.json'), JSON.stringify(log, null, 2));
  if (log.some(s => /error|uncaught|validation failed/i.test(s))) throw Error(log.join('\n').slice(-1100));
} catch (err) {
  if (typeof logsDema === 'function') writeFileSync(join(out, 'konsola.json'), JSON.stringify(logsDema(), null, 2));
  throw err;
} finally {
  await chrome?.close();
  await server.close();
}
