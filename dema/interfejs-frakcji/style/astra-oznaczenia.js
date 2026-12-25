import { FLOTY } from '../dane.js';
import { plotno, tekst, znak, stacja, mysliwiec, pozaKadrem, flota, linia, bryla, strony, grot, nazwyStron, tusz, biel } from './astra-rys.js';
import { swiat, uszkodzenie } from './astra-swiat.js';

const kolumny=[
  [58,'Strona'],[262,'Blisko'],[400,'Daleko'],[558,'Poza kadrem'],[755,'Namierzony'],
  [965,'Uszkodzony'],[1156,'Myśliwce'],[1321,'Radar'],[1464,'Mapa'],[1628,'Pozostałe znaki']
];

function tablica(g) {
  const szklo=g.createLinearGradient(0,0,0,294);
  szklo.addColorStop(0,'#122e48f4');
  szklo.addColorStop(1,'#031023f8');
  bryla(g,[17,5,1832,5,1903,44,1903,294,17,294],szklo,0);
  bryla(g,[17,4,1815,4,1904,26,1844,26,1902,40,1860,40,1892,53,17,53],biel,0);
  for(const [x,n] of kolumny) {
    g.font='750 19px "Segoe UI",system-ui,sans-serif';
    g.textBaseline='middle';
    g.textAlign=x===58||x===1628?'left':'center';
    g.fillStyle=tusz;
    g.fillText(n,x,28);
  }
  for(const y of [128,202]) linia(g,[51,y,1542,y],'#8ab2ce52',1.5,0);
  for(const x of [193,634,1245,1553]) linia(g,[x,58,x,277],'#8ab2ce52',1.5,0);
}

function porownanie(g,s,y) {
  const kolor=strony[s];
  znak(g,s,69,y,15);
  tekst(g,nazwyStron[s],98,y,19,biel);
  znak(g,s,262,y,15);
  znak(g,s,400,y,15,false,true);
  znak(g,s,547,y,15);
  pozaKadrem(g,547,y,s,-.15);
  znak(g,s,755,y,15,true);
  znak(g,s,965,y-8,15);
  uszkodzenie(g,{kadlub:.31,tarcza:.12},965,y-8);
  for(const [x,d] of [[1137,0],[1164,-13],[1164,13]]) mysliwiec(g,x,y+d,11,0,s);
  linia(g,[1321,y-9,1321,y+18],kolor,2.4);
  linia(g,[1314,y+18,1328,y+18],kolor,2.6);
  znak(g,s,1321,y-9,10);
  flota(g,FLOTY.find(f=>f.strona===s),1450,y,12);
}

export function oznaczenia(ctx,el) {
  const {P}=ctx;
  el.innerHTML='<canvas></canvas><canvas></canvas>';
  const W=swiat(ctx,el.firstElementChild);
  return {
    odswiez() {
      W.odswiez();
      const g=plotno(P,el.lastElementChild,ctx.u);
      g.translate(P.W/ctx.u/2-960,P.H/ctx.u-294);
      tablica(g);
      Object.keys(nazwyStron).forEach((s,i)=>porownanie(g,s,91+74*i));
      grot(g,1625,91,16);
      tekst(g,'Twój okręt',1668,91,20);
      znak(g,'wrak',1625,165,12);
      tekst(g,'Wrak',1668,165,20);
      stacja(g,1625,239,13);
      tekst(g,'Stacja',1668,239,20);
    },
    klatka() {}
  };
}
