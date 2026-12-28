// Jeden arkusz zrzutów z gry. Bez obróbki oświetlenia. Canvas 2D na pustej stronie.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { evaluate } from './wspolne.mjs';

const zdjecia = [
  ['widoki/caly', 'Terra Nova nad Ziemią', '20 000 km od środka Ziemi'],
  ['widoki/port2', 'Port na górnej krawędzi', 'Widok od strony Ziemi'],
  ['widoki/kanal3', 'Z kanału ku lądowi', 'Przerwa między tarasami'],
  ['petla/zjazd', 'Zjazd z portu', 'Przechył o 90°'],
  ['petla/glowny', 'Tor główny', '75 km od portu  /  do 90 km/s'],
  ['widoki/rondo', 'Rondo z góry', 'Średnica 40 km  /  12 km/s'],
  ['petla/wejscie', 'Wjazd w przewrót', 'Za przełęczą'],
  ['petla/obrot', 'Nad dolną krawędzią', 'Promień łuku 13,5 km'],
  ['petla/wyjscie', 'Wyjście z przewrotu', 'Na zewnętrzną stronę obręczy'],
  ['petla/plecy', 'Plecy ringu', 'Między dwoma łukami'],
  ['widoki/slonce2', 'Ląd w słońcu', '98° od Słońca'],
  ['widoki/cien', 'Ląd pod portem', 'Światło odbite od Ziemi']
];

function strona(lista) {
  const obraz = document.createElement('canvas'), g = obraz.getContext('2d', {alpha:false});
  const w = 1152, h = 648, m = 52, krok = w + 22, rzad = h + 92;
  const szer = obraz.width = 2*m + 2*krok + w;
  obraz.height = 166 + 4*rzad + 24;
  g.imageSmoothingQuality = 'high';
  const akcent = '#72d9cb', bialy = '#f1f5fb', szary = '#bac8d6';
  const tekst = (s, x, y, px, kolor, waga, strona='left') => {
    g.textAlign = strona;
    g.font = waga+' '+px+'px "Segoe UI", Arial, sans-serif';
    g.fillStyle = kolor;
    g.fillText(s,x,y);
  };
  g.fillStyle='#0a1119';
  g.fillRect(0,0,szer,obraz.height);
  tekst('TERRA NOVA',m,81,62,bialy,700);
  tekst('Ring o szerokości 150 km zwrócony lądem ku Ziemi',m,128,32,szary,400);
  tekst('HULLFALL     /     SZYBKA KOLEJ',szer-m,75,31,akcent,600,'right');
  tekst('W   Rusz      ·      E   Rondo      ·      E   Przez plecy      ·      S   Hamuj      ·      S   Zejdź po zatrzymaniu',szer-m,128,29,bialy,500,'right');
  let i=0;
  window.wklej = async dane => {
    const [, tytul, opis] = lista[i], x = m + i%3*krok, y = 166 + Math.floor(i/3)*rzad;
    const zdjecie = new Image();
    zdjecie.src='data:image/png;base64,'+dane;
    await zdjecie.decode();
    g.drawImage(zdjecie,x,y,w,h);
    g.fillStyle = '#172535';
    g.fillRect(x,y+h,w,66);
    tekst(String(i+1).padStart(2,'0'),x+18,y+h+44,27,akcent,600);
    tekst(tytul,x+72,y+h+44,30,bialy,600);
    tekst(opis,x+w-20,y+h+43,26,szary,400,'right');
    i++;
  };
  window.jpg = () => obraz.toDataURL('image/jpeg',.95).split(',')[1];
}

export async function arkusz(cdp, katalog) {
  await evaluate(cdp,'('+strona+')('+JSON.stringify(zdjecia)+')');
  for (const [plik] of zdjecia) {
    const dane = readFileSync(join(katalog,plik+'.png')).toString('base64');
    await evaluate(cdp,'window.wklej("'+dane+'")');
  }
  const plik = join(katalog,'arkusz.jpg');
  writeFileSync(plik,Buffer.from(await evaluate(cdp,'window.jpg()'),'base64'));
  console.log(plik);
}
