// node scripts/webgpu/planeta-seamless-demo.mjs --out .tmp/planeta-ciagla/pomiar
// W nazwach PNG 0 = bez chmur, 1 = pełna jakość, 2 = lekka (--lekkaPng dla całej serii).
// --ruch mierzy przesunięcie o 3 px nad wybrzeżem w 1440 × 900. Czas pogody stoi.
// --zoom zapisuje pary z góry, zgodność rozkładu i stosunek średnich przy podwojeniu wysokości.
// --miejsce 1 wybiera rzekę, 4 zakole, domyślnie wybrzeże (2). Domyślnie B, --liczne wybiera A.
// --zoom --miejsce 5 bada na równiku nad oceanem powtórki skupisk co 58,8 km.
// --zoom --miejsce 6 sprawdza, czy zwarta chmura nad lasem utrzymuje rdzeń z orbity aż do 25 km.
// --sdf dodaje wariant 3 poniżej 40 km. --lot porównuje modele z pułapu chmur przy nachyleniu 79°.
// --stabilnosc sprawdza obrót, przelot, widok od dołu i ruch w poprzek szwu na styku trzech kierunków.
// --wzorzec <katalog> porównuje każdy zapisany kadr chmur piksel po pikselu z wcześniejszą serią.
// --teren porównuje ujęcia grani, rzeki i wyżyny po wypełnieniu płatów roślinności.
// --pasma porównuje rzeźbę wzmocnioną z bazową (przycisk R) od orbity do niskiego lotu.
// --pustynie sprawdza widok z orbity, region, grunt i dolot do wszystkich miejsc z menu „Pustynie”.
// --bieguny sprawdza obie czapy, lód morski, lodowiec, fiord i tundrę oraz dolot z menu „Bieguny”.
// --wody sprawdza trasę jednej rzeki od źródła do morza i fale na oceanie.
// --promienie sprawdza doloty pod chmury, ruch światła i wygaszenie po zachodzie.
// --roslinnosc sprawdza przejścia od źdźbeł do widoku regionu bez zasłony chmur.
import { basename, join, resolve } from 'node:path';
import { mkdirSync, writeFileSync } from 'node:fs';
import { attachLogs, evaluate, parseArgs, screenshotPng, startChrome, startVite, waitFor } from './wspolne.mjs';
import { readPng } from './png.mjs';

const args = parseArgs();
const out = args.out || '.tmp/planeta-ciagla/pomiar';
const pionowo = !!(args.ruch || args.zoom);
const biom = !!(args.pustynie || args.bieguny || args.wody || args.promienie);
const teren = !!(args.teren || args.roslinnosc || args.pasma || biom);
const wzorzec = args.wzorzec;
if (wzorzec && (typeof wzorzec !== 'string' || resolve(wzorzec) === resolve(out) || teren || args.bezPng))
  throw Error('Porównanie wymaga osobnego katalogu wzorców i serii chmur z zapisem PNG przy zatrzymanym wietrze.');
const zrzuty = [];
const width = Number(args.width || (args.stabilnosc ? 1024 : pionowo || args.lot || teren ? 1440 : 5120));
const height = Number(args.height || (args.stabilnosc ? 640 : pionowo || args.lot || teren ? 900 : 1440));
const probki = Number(args.probki || 12);
if (!Number.isInteger(probki) || probki <= 0) throw Error('Liczba próbek musi być dodatnią liczbą całkowitą.');
const kadry = args.stabilnosc ? [] : args.pustynie ? [[0, [12031000, 95000]], [5, [2100000, 95000, 315, 2]]]
  : args.pasma ? [[0, [12031000, 4200000, 1600000, 400000, 95000, 20000, 3600]]] : args.roslinnosc ? [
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

// Ta sama okolica pod kamerą w kolejnych zbliżeniach. Mapa mierzy dodatni
// wkład względem klatki bez chmur. Ciemny las w prześwitach obniża wynik.
function wkladRdzenia(mapa, wys) {
  const metrNaPiksel = 2 * wys * Math.tan(51 * Math.PI / 360) / height;
  const x = Math.floor(width / 2), y = Math.floor(height / 2);
  const r = Math.min(x, y, Math.max(1, Math.floor(6000 / metrNaPiksel)));
  let suma = 0;
  for (let j = y - r; j < y + r; j++) for (let i = x - r; i < x + r; i++) suma += mapa[j * width + i];
  return +(suma / (4 * r * r)).toFixed(4);
}

// Środek kadru patrzy wzdłuż (1, 1, -1) w układzie planety. Na dolnym
// ramieniu Y promienie mają x = -z. Przy tych długościach geograficznych
// fazy X i Z poprzedniej siatki różniły się o pół okresu. Przesunięcie
// o 2 m zmieniało obraz głównie w wąskim pasie, mimo zatrzymanego wiatru.
async function szewChmur(js, zdjecie, lekko) {
  const lon = lekko ? 0.94360342337 : 0.94358338799;
  const ujecie = async d => {
    await js(`const lat=0.186888775, i=h.cele.length;
      if(h.stats().oszczedne!==${lekko})document.querySelector('#jakosc').click();
      h.cele.push({lon:${lon}+${d}/(h.R*Math.cos(lat)),lat,kurs:0.17745753});
      h.view(7400,i);await h.frames(3);
      h.view(7400,i,undefined,46.765125-h.stats().tilt*180/Math.PI);
      h.cele.pop();await h.frames(6);`);
    const plik = join(out, 'szew-' + (lekko ? 'lekka' : 'pelna') + (d < 0 ? '-a.png' : '-b.png'));
    await zdjecie(plik);
    return readPng(plik).data;
  };
  const a = await ujecie(-1), b = await ujecie(1);
  function pas(offset) {
    let suma = 0, n = 0;
    for (let y = Math.floor(height * 0.64); y < height * 0.93; y++) {
      // Nachylenie rzutu x = -z dla kursu i pochylenia powyżej.
      const linia = width / 2 + (y + 0.5 - height / 2) * 0.21741 + offset * height;
      for (let x = Math.floor(linia - height * 0.018); x <= linia + height * 0.018; x++) {
        const i = (y * width + x) * 4;
        for (let c = i; c < i + 3; c++, n++) suma += Math.abs(a[c] - b[c]);
      }
    }
    return +(suma / n).toFixed(3);
  }
  const szew = pas(0), obok = (pas(-0.086) + pas(0.086)) / 2;
  if (!(szew <= obok * 2 + 0.5)) throw Error('Niestabilny pas chmur ' + szew + ', obok ' + obok);
  return { szew, obok };
}

// Poza okiem niżu. Przesuwamy kamerę wzdłuż środkowego promienia o 40 m,
// korygując krzywiznę i zmianę wysokości gruntu. Przy zatrzymanej pogodzie
// w małym wycinku dalekiej chmury zostaje minimalna paralaksa. Przy horyzoncie
// dodatkowo testujemy pionowy ruch oka o 4 m, jak przy zmianie kąta na ziemi.
async function przezChmury(js, zdjecie, model) {
  const wyniki = {};
  for (const [nazwa, z, stopnie, zachod, pion] of [
    ['nad-nera', 6510, 40, 1550], ['w-warstwie', 4600, 76, 1550],
    ['horyzont', 450, 96, 0, true], ['od-dolu', 450, 103, 0]
  ]) {
    const para = [];
    for (const d of [-20, 20]) {
      await js(`const t=${stopnie}*Math.PI/180, d=${pion ? 0 : d}, x=d*Math.sin(t), z=h.R+${z + (pion ? d / 10 : 0)}-d*Math.cos(t);
        const a=Math.atan2(x,z), lat=0.35677165776463404+a, lon=0.49773327308573-${zachod}/(h.R*Math.cos(0.35677165776463404));
        const i=h.cele.push({lon,lat,kurs:0})-1, r=Math.sqrt(x*x+z*z)-h.R;
        let wys=r-h.sample(lon,lat).h;
        for(let j=0;j<3;j++){h.view(wys,i,0);await h.frames(2);wys=r-h.stats().baza;}
        h.view(wys,i,0,(t+a-h.stats().tilt)*180/Math.PI);h.cele.pop();await h.frames(4);
        if(Math.abs(h.stats().wys+h.stats().baza-r)>0.05)throw Error('Wysokość oka');`);
      const plik = join(out, nazwa + '-' + model + (d < 0 ? '-a.png' : '-b.png'));
      await zdjecie(plik);
      para.push(readPng(plik).data);
    }
    let suma = 0, n = 0;
    const r = Math.round(height / 30), rx = pion ? width / 2 : r;
    for (let y = height / 2 - r; y < height / 2 + r; y++) for (let x = width / 2 - rx; x < width / 2 + rx; x++) {
      const i = (y * width + x) * 4;
      for (let c = i; c < i + 3; c++, n++) suma += Math.abs(para[0][c] - para[1][c]);
    }
    wyniki[nazwa] = +(suma / n).toFixed(3);
  }
  return wyniki;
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
    if (!model && width >= height / 2) {
      wynik.pelna = await szewChmur(js, zdjecie, false);
      wynik.lekka = await szewChmur(js, zdjecie, true);
      await js("document.querySelector('#jakosc').click()");
    }
    wynik.przelot = await przezChmury(js, zdjecie, model);
    console.log(JSON.stringify(wynik));
    wyniki.push(wynik);
  }
  writeFileSync(join(out, 'wyniki.json'), JSON.stringify(wyniki, null, 2));
  // Progi dotyczą wyłącznie powtarzalnego kadru odniesienia. Zmiana
  // rozdzielczości lub zachmurzenia zmienia szczegół widoczny w wycinku.
  if (width === 1024 && height === 640 && !args.liczne) {
    for (const { model, przelot } of wyniki) {
      for (const [kadr, blad] of Object.entries(przelot)) {
        if (!(blad <= 1.3)) throw Error(`Niestabilne chmury (${model}, ${kadr}), zmiana RGB ${blad}`);
      }
    }
  }
}

const { server, base } = await startVite(Number(args.port || 5491));
let chrome, logsDema;
try {
  chrome = await startChrome({ width, height, takt: true });
  const { cdp } = chrome, logs = await attachLogs(chrome);
  const zapiszKadr = async plik => {
    await screenshotPng(cdp, plik);
    if (wzorzec) zrzuty.push(plik);
  };
  logsDema = () => logs.all();
  const js = code => evaluate(cdp, '(async()=>{const h=window.__seamless;' + code + '})()');
  const sdf = !!(args.sdf || args.lot);
  if (teren) {
    if (pionowo || args.lot || args.stabilnosc || [args.pustynie, args.bieguny, args.wody, args.promienie].filter(Boolean).length > 1 ||
        (biom && (args.teren || args.sdf || args.roslinnosc || args.pasma)) ||
        (args.roslinnosc && (args.teren || args.sdf)) ||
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
  await cdp.send('Page.navigate', { url: base + '/dema/planeta-seamless.html?gpu=1' +
    (args.promienie ? '' : '&czas=0') + (sdf ? '&sdf=1' : '') });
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
  if (args.zoom && Number(args.miejsce) === 6)
    await js('h.cele[6] = { lon: 0.943570716, lat: 0.186888775, kurs: 0 }');
  if (args.stabilnosc) await stabilnosc(js, zapiszKadr, sdf);
  const ujecia = args.promienie ? [] : args.wody ? await js('return h.cele.slice(22,29).map((c,k)=>[22+k,[c.pulap]])')
    : args.bieguny ? await js('return h.cele.slice(13,22).map((c,k)=>[13+k,k===0?[c.pulap,95000]:[c.pulap]])') : kadry;
  for (const [miejsce, szereg] of ujecia) for (const wys of szereg) {
    const wynik = { miejsce, wys, width, height };
    const warianty = args.roslinnosc || args.pasma ? [0] : pionowo || biom ? [0, 1] : [0, 1, 2];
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
        if(${!!(args.bieguny || args.wody)}){
          h.view(z,i,undefined,z===h.cele[i].pulap ? h.cele[i].kadr||0 : 0);
        }else if(${!!args.pustynie}){
          h.view(z,i,z>=95000?0:undefined);
        }else if(${teren}){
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
      if ((!args.bezPng && zapisz) || pionowo) await zapiszKadr(plik);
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
        await zapiszKadr(drugi);
        const a = readPng(plik), b = readPng(drugi);
        if (a.width !== width || a.height !== height) throw Error('Rozmiar bufora');
        wynik[wariant === 3 ? 'sdfRoznica' : chmury ? 'zRoznica' : 'bezRoznica'] = [3, 2, 4].map(dx => roznica(a, b, dx));
      }
    }
    if (args.zoom && !args.ruch) {
      const plik = join(out, miejsce + '-' + wys);
      Object.assign(wynik, zgodnoscPrzyZoomie(readPng(plik + '-0.png'), readPng(plik + '-1.png')));
      if (miejsce === 5) Object.assign(wynik, powtorkiChmur(poprzedniaMapa, wys));
      if (miejsce === 6 && wys <= 400000) {
        wynik.wkladRdzenia = wkladRdzenia(poprzedniaMapa, wys);
        if (wynik.wkladRdzenia < 0.80) throw Error('Rozpad rdzenia nad lasem przy ' + wys + ' m, wkład ' + wynik.wkladRdzenia);
      }
    }
    if (wynik.zMs && wynik.bezMs) wynik.kosztMs = +(wynik.zMs - wynik.bezMs).toFixed(3);
    if (wynik.lekkaMs && wynik.bezMs) wynik.kosztLekkaMs = +(wynik.lekkaMs - wynik.bezMs).toFixed(3);
    if (wynik.sdfMs && wynik.bezMs) wynik.kosztSdfMs = +(wynik.sdfMs - wynik.bezMs).toFixed(3);
    console.log(JSON.stringify(wynik));
    wyniki.push(wynik);
    writeFileSync(join(out, 'wyniki.json'), JSON.stringify(wyniki, null, 2));
  }
  if (args.promienie) {
    const miejsca = await js('return Array.from(document.querySelector("#promienie").options).slice(1).map(o=>+o.value)');
    if (miejsca.length !== 4 || await js('return h.stats().wagaSwiatla')) throw Error('Menu promieni lub orbita');
    for (const i of miejsca) {
      await js(`const menu=document.querySelector('#promienie');menu.value='${i}';menu.dispatchEvent(new Event('change'))`);
      if (!await waitFor(cdp, `(()=>{const h=window.__seamless,s=h.stats(),c=h.cele[${i}];
        return Math.abs(s.wys-c.pulap)<0.001 && Math.abs(s.lon-c.lon)<1e-8 && s.roslinnoscGotowa &&
          s.wagaSwiatla>0.95 && s.typChmur===2})()`, 60000)) throw Error('Brak prześwitu w miejscu ' + i);
      await js('await h.frames(5)');
      await screenshotPng(cdp, join(out, i + '-smugi.png'));
      const { gpuMs, promienieMs } = await js('return h.stats()');
      wyniki.push({ miejsce: i, gpuMs, promienieMs });
      console.log(wyniki.at(-1));
      if (i === miejsca[0]) {
        await js('const t=h.stats().czas;while(h.stats().czas<t+3)await h.frames(2)');
        await screenshotPng(cdp, join(out, i + '-wiatr.png'));
        const a = readPng(join(out, i + '-smugi.png')), b = readPng(join(out, i + '-wiatr.png'));
        if (!roznica(a, b, 0)) throw Error('Wiatr nie przesuwa światła');
        await js('document.querySelector("#cloud").click();await h.frames(5)');
        if (await js('return h.stats().wagaSwiatla')) throw Error('Smugi bez chmur');
        await screenshotPng(cdp, join(out, i + '-bez.png'));
      }
    }
    await js('for(let i=0;i<3;i++)document.querySelector("#light").click();await h.frames(6)');
    if (await js('return h.stats().wagaSwiatla')) throw Error('Smugi nocą');
    await screenshotPng(cdp, join(out, 'noc.png'));
    await js('document.querySelector("#hide").click();document.querySelector("#promienie").selectedIndex=1;document.querySelector("#promienie").onchange()');
    if (!await waitFor(cdp, 'Math.abs(window.__seamless.stats().wys-345)<0.001', 60000)) throw Error('Powrót nad las');
    await screenshotPng(cdp, join(out, 'panel.png'));
    writeFileSync(join(out, 'wyniki.json'), JSON.stringify(wyniki, null, 2));
  } else if (biom) {
    await js('document.querySelector("#hide").click();h.view(12031000,0);await h.frames(3)');
    const cele = args.wody ? [[22, 'Źródło'], [23, 'Rzeka'], [24, 'Rzeka'], [25, 'Rzeka'], [26, 'Rzeka'], [27, 'Ocean'], [28, 'Wybrzeże']]
      : args.bieguny ? [[13, 'Lądolód'], [14, 'Czapa polarna'], [15, 'Pak lodowy'], [16, 'Ocean'],
      [17, 'Fiord'], [18, 'Lodowiec'], [19, 'Jezioro polodowcowe'], [20, 'Tundra'], [21, 'Lądolód']]
      : [[5, 'Pustynia piaszczysta'], [6, 'Pustynia skalista'], [9, 'Rzeka w kanionie'],
        [10, 'Oaza'], [11, 'Pustynia skalista'], [12, 'Pustynia skalista'], [7, 'Solnisko'], [8, 'Półpustynia']];
    for (const [i, typ] of cele) {
      await js(`const menu=document.querySelector('#${args.wody ? 'wody' : args.bieguny ? 'bieguny' : 'pustynie'}');menu.value='${i}';menu.dispatchEvent(new Event('change'))`);
      const cel = `window.__seamless.cele[${i}]`;
      if (!await waitFor(cdp, `Math.abs(window.__seamless.stats().wys-${cel}.pulap)<0.001 &&
        Math.abs(window.__seamless.stats().lat-${cel}.lat)<1e-8 &&
        Math.abs(window.__seamless.stats().lon-${cel}.lon)<1e-8 &&
        window.__seamless.stats().roslinnoscGotowa && document.querySelector('#teren').textContent.startsWith('${typ}')`, 60000))
        throw Error('Nie udało się dolecieć do celu ' + typ);
      await screenshotPng(cdp, join(out, i + '-panel.png'));
      console.log('Dolot', typ, await js('return h.stats().wys'));
    }
  } else if (teren && !args.pasma) {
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

// Dekodowanie po pomiarach. Porównujemy wartości kanałów, niezależnie od kompresji PNG.
if (wzorzec) {
  const rozne = zrzuty.filter(plik => {
    const a = readPng(join(wzorzec, basename(plik))), b = readPng(plik);
    return a.width !== b.width || a.height !== b.height || Buffer.compare(a.data, b.data) !== 0;
  });
  if (!zrzuty.length) throw Error('Brak kadrów do porównania.');
  if (rozne.length) throw Error('Różnice względem wzorca w plikach ' + rozne.join(', '));
  console.log('Kadry identyczne ze wzorcem', zrzuty.length);
}
