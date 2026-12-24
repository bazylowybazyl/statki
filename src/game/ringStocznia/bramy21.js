import { sektorWPrzerwie21 } from '../tor21/przerwa21.js';
// Wloty do miasta orbitalnego, w metrach. Lokalnie +X jest wzdłuż kanału,
// +Y w kosmos, a dodatnie Z nad pokładem. Numer G zostaje przy przęśle
// po zmianie kamery lub poziomu szczegółowości, także za szwem kąta.
const PI=Math.PI;
const mod=(a,n)=>a-n*Math.floor(a/n);

export const WLOT_21 = Object.freeze({
  polSzerokosci:1920, posadzka:-612, dol:-595, gora:1110,
  prog:12940, kanal:1660, koniec:15100, osAtlasa:0
});

// Świetlny próg ostrzega dużą jednostkę przed rozjazdem. Wszystkie
// wielkości z rzutu środka masy i prędkości na oś konkretnego portalu.
// 200 m/s² jest ostrożnym oszacowaniem z pełnego hamowania Atlasa
// w grze (507 m/s → 0). Sygnalizacja doradza, pilot zachowuje stery.
export const PROG_G=Object.freeze({ spoczynek:0, uwaga:1, hamuj:2, skrec:3 });
export function sygnalWlotu21(od,bok,z,v,poprzedni=0) {
  if(Math.abs(bok)>1590 || z< -380 || z>888 || od>14500 || od< -930 || v< -18)
    return PROG_G.spoczynek;
  if(Math.abs(od)<420 && Math.abs(v)<22) return PROG_G.skrec;
  if(v<18) return PROG_G.spoczynek;
  const droga=v*v/400;
  // Po reakcji pilota czerwone trwa aż do wytracenia prędkości.
  // Bez histerezy przy wczesnym hamowaniu wracałoby ostrzeżenie.
  const margines=poprzedni===PROG_G.hamuj?420:.54*v+49;
  if(od<droga+margines) return PROG_G.hamuj;
  if(od<droga+2.7*v+298) return PROG_G.uwaga;
  return PROG_G.spoczynek;
}

export function planBram21(o) {
  // G0001 stoi między H02 i R01. Kolejny slot zajmuje stocznia.
  // G0002 jest za halą C, jeszcze przed portem P04.
  const n=Math.max(6,Math.round(o.liczba/21));
  const osie=new Int32Array(n-1), pola=new Int32Array(o.liczba);
  for(let nr=1;nr<n;nr++) {
    const z=Math.imul(nr^(nr>>>6),0x6bb9837b)>>>0;
    const k=nr===1?-10:nr===2?32:Math.round(nr*o.liczba/n)-10+(z%7)-3;
    osie[nr-1]=k;
    for(let b=-1;b<=1;b++) {
      const i=mod(k+b,o.liczba);
      if (pola[i]) throw new RangeError('Kolizja bram tranzytowych');
      pola[i]=b ? -nr:nr;
    }
  }
  return {osie,pola,ile:osie.length};
}

// Numer dodatni w środku portalu, ujemny na jego skrajnych dwóch
// przęsłach. Te przęsła dostają terminale w miejsce pochylni i chłodni.
export function poleBramy21(o,k) {
  const pole=o.wloty.pola[mod(k,o.liczba)];
  return pole && o.przerwa && bramaWPrzerwie21(o,Math.abs(pole)-1) ? 0 : pole;
}

// Brama, której choć jedno z trzech przęseł leży w przerwie na tor szybkiego ruchu, znika w całości.
export function bramaWPrzerwie21(o,i) {
  if(!o.przerwa) return false;
  const k=sektorBramy21(o,i);
  return sektorWPrzerwie21(o,k) || sektorWPrzerwie21(o,k-1) || sektorWPrzerwie21(o,k+1);
}

// Indeks na rozwiniętej trasie, bez skoku po okrążeniu. Numer tablicy od 1.
export function sektorBramy21(o,i) {
  const b=o.wloty, n=Math.floor(i/b.ile);
  return b.osie[i-n*b.ile]+n*o.liczba;
}

export function lukBramy21(o,i) {
  return (sektorBramy21(o,i)+.5)*o.krok;
}

export function najblizszaBrama21(o,s) {
  const b=o.wloty;
  const nr=Math.floor((s-lukBramy21(o,0))/o.obwod);
  let a=nr*b.ile, z=a+b.ile;
  while (a+1<z) {
    const i=Math.floor((a+z)/2);
    if(lukBramy21(o,i)<=s) a=i;
    else z=i;
  }
  return s-lukBramy21(o,a)<=lukBramy21(o,z)-s?a:z;
}

// Pilot wlatuje po -Y. Kiedy patrzy na miasto, skręt w lewo prowadzi
// w stronę rosnącego kilometrażu. Na szwie uwzględniamy także H02.
export function celZaBrama21(o,nr,zwrot) {
  const i=nr-1, s=lukBramy21(o,i);
  let j=i+zwrot;
  while(bramaWPrzerwie21(o,j)) j+=zwrot;   // za odkrytym torem następna brama jest dopiero w drugim mieście
  let dystans=zwrot*(lukBramy21(o,j)-s);
  let kod='G'+(mod(j,o.wloty.ile)+1).toString().padStart(4,'0');
  for(const port in o.porty) {
    const d=mod(zwrot*(o.porty[port]-s),o.obwod);
    if(d<dystans) {
      dystans=d;
      kod=port;
    }
  }
  if(mod(zwrot*(o.hala-s),o.obwod)<dystans) kod=zwrot>0?'C01':'C02';
  return kod;
}

// Dojazd prawostronny. Dwa piętra nad torami podstawowymi. Na osi
// portalu pozostaje wolna skrajnia Atlasa. Cyjan po prawej pilota.
// Przed ujściem promy i frachtowce skręcają płynnie pod kątem prostym.
// W następnym porcie ta sama jednostka wraca z kanału na zewnątrz.
export const SZLAKI_BRAM_21 = Object.freeze([
  Object.freeze({x:1010, z:363, bok:344, r:1100, v:209, rozstaw:2710, zasieg:17600}),
  Object.freeze({x:1600, z:563, bok:-272, r:1420, v:288, rozstaw:865, zasieg:11800})
]);

export function odcinekBram21(q,o,i,pas) {
  q.pas=pas;
  q.a=lukBramy21(o,i); q.b=lukBramy21(o,i-1);
  q.osA=sektorBramy21(o,i); q.osB=sektorBramy21(o,i-1);
  q.id=mod(i,o.wloty.ile);
  q.zakret=PI*.5*pas.r;
  q.l=2*q.zakret+q.a-q.b-2*(pas.x+pas.r);
  return q;
}

// s i bok są odległościami w rozwinięciu pierścienia. Kąt względem
// stycznej dawany wprost z pochodnej toru, bez uśredniania klatek.
// d=0 i d=l to początek / koniec łuku od strony portalu.
export function pozycjaNaWlocie21(w,q,d) {
  const p=q.pas;
  w.z=p.z;
  if(d>=q.zakret && d<=q.l-q.zakret) {
    w.s=q.a-p.x-p.r-(d-q.zakret);
    w.bok=p.bok;
    w.kat=-PI;
  } else {
    const doRingu=d<q.zakret;
    const u=doRingu?d:q.l-d;
    const a=Math.max(0,u)/p.r;
    const x=p.x+p.r*(1-Math.cos(a));
    w.s=doRingu?q.a-x:q.b+x;
    w.bok=p.bok+p.r*(1-Math.sin(a))-Math.min(u,0);
    w.kat=(doRingu?-1:1)*(PI*.5+a);
  }
  return w;
}

export function pozycjaKursu21(q,n,czas) {
  const p=q.pas;
  const z=Math.imul((q.id+1)^Math.imul(n+23,0x243f6a89),0x68e31da4)>>>0;
  // Rozstaw minimalny to 70% kroku również tam, gdzie zmienia się klasa.
  return n*p.rozstaw+czas*p.v+((z&1023)/1024-.5)*.30*p.rozstaw;
}

// Na najniższym poziomie cztery pary stanowisk. Wymiana wacht i
// przesyłki do kontroli, poniżej obrysu Atlasa. Obrót w obrębie wnęki.
export const STANOWISKA_G=Object.freeze([4280,6310,7210,9240]);
export function odbiorBramy21(w,nr,j,czas) {
  const postoj=12,lot=j===2?52:39,odcinek=postoj+lot;
  const faza=czas+(nr%17)*6.92+j*32.87;
  const u=mod(faza,odcinek*2);
  const a=u<odcinek?-1:1;
  const t=u<odcinek?u:u-odcinek;
  const f=Math.max(0,(t-postoj)/lot);
  const obr=Math.max(0,Math.min(1,(t-3)/(postoj-5)));
  w.x=a*2280*(1-2*f*f*(3-2*f));
  w.y=STANOWISKA_G[j];
  w.z=-460;
  w.kat=(a<0?1:0)*PI+PI*obr*obr*(3-2*obr);
  return w;
}
