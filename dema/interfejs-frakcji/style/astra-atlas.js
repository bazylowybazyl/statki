import { CIALA, cialo, PAS, FLOTY, MIEJSCE_GRACZA } from '../dane.js';
import { kula, ziarno, blask } from './astra-kule.js';
import { grot, flota, tekst, linia, kreska, lotki, luk, kolizja, wewnatrz, ogranicz, biel, lod, zloto, strony, PI, TAU } from './astra-rys.js';

const los=ziarno(3541);
const skaly=Array.from({length:2200},()=>{
  const a=los()*TAU,r=PAS.od+los()*(PAS.do-PAS.od);
  return {p:[Math.cos(a)*r,Math.sin(a)*r,(los()-.5)*.021],s:.45+1.85*los()**3};
});
function orbita(g,M,r,cel,srodek) {
  g.beginPath();
  for(const [x,y] of M.okrag(r,srodek,196)) g.lineTo(x,y);
  kreska(g,cel?'#ffda89b5':'#88c4e46a',cel?1.7:1,0);
}
function pasSkal(g,M,w,h,wybrany) {
  for(const [i,k] of skaly.entries()) {
    const p=M.rzut(k.p);
    if(p.x<-20||p.y<-20||p.x>w+20||p.y>h+20) continue;
    const r=k.s*p.s*Math.sqrt(M.zoom);
    g.fillStyle=wybrany?'#f5cb92b0':i%3?'#acb8c395':'#ecdbbcab';
    g.beginPath();
    g.moveTo(p.x-r,p.y);
    g.lineTo(p.x+r*.15,p.y-r);
    g.lineTo(p.x+r*1.1,p.y+r*.36);
    g.lineTo(p.x,p.y+r*.83);
    g.fill();
    if(r>2.1) linia(g,[p.x-r,p.y,p.x,p.y+r*.83,p.x+r,p.y+r*.36],'#192c3b',r*.56,0);
  }
}
function trasa(g,a,b,t) {
  const w=Math.hypot(b.x-a.x,b.y-a.y), h=ogranicz(w*.22,44,174);
  const x=(a.x+b.x)/2, y=(a.y+b.y)/2-h;
  g.beginPath();
  g.moveTo(a.x,a.y);
  g.quadraticCurveTo(x,y,b.x,b.y);
  kreska(g,'#533f29',3.3,1.4);
  g.setLineDash([9,5]);
  kreska(g,zloto,2.4,0);
  g.setLineDash([]);
  const p={x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t-2*h*t*(1-t)};
  if(t>0) {
    g.beginPath();
    g.moveTo(a.x,a.y);
    g.quadraticCurveTo(a.x+(x-a.x)*t,a.y+(y-a.y)*t,p.x,p.y);
    kreska(g,biel,3,0);
  }
  return p;
}
function wybor(g,x,y,r) {
  for(let i=0;i<4;i++) {
    const a=PI*.5*i;
    luk(g,x,y,r+10,a-.4,a+.4,zloto,2.3);
  }
  lotki(g,x+r+16,y-2,12,0);
}
function rozmiar(c,p,M) {
  const r=c.id==='sun'?40:5+Math.pow(c.R/14000,.78)*25;
  return r*Math.min(3.6,Math.sqrt(M.zoom))*ogranicz(p.s,.75,1.25);
}

// Odcinek sprawdzamy także w poprzek prostokąta. Sam test końców nie wykrywa
// linii floty przechodzącej przez podpis innej planety.
function przecina([x,y,X,Y],m) {
  let a=0,b=1;
  for(const [od,d,lo,hi] of [[x,X-x,m.x-3,m.x+m.w+3],[y,Y-y,m.y-3,m.y+m.h+3]]) {
    if(Math.abs(d)<.001) {
      if(od<lo||od>hi) return false;
    } else {
      const t=(lo-od)/d, u=(hi-od)/d;
      a=Math.max(a,Math.min(t,u));
      b=Math.min(b,Math.max(t,u));
      if(a>b) return false;
    }
  }
  return true;
}
function krzyzuje([x,y,X,Y],[a,b,A,B]) {
  const d=(X-x)*(B-b)-(Y-y)*(A-a);
  if(!d) return false;
  const t=((a-x)*(B-b)-(b-y)*(A-a))/d;
  const u=((a-x)*(Y-y)-(b-y)*(X-x))/d;
  return t>0&&t<1&&u>0&&u<1;
}
const kierunki=Array.from({length:16},(_,i)=>[Math.cos(i*PI/8),Math.sin(i*PI/8)]);
const ostatnie=new WeakMap();

// Okręty i ciała nie zmieniają położenia. Rozsuwamy opisy ku wolnym sektorom
// wokół skupiska i zostawiamy wolny pas dla każdej poprowadzonej kreski.
function rozstaw(g,L,w,h,M,przeszkody,pola) {
  const poprzednie=ostatnie.get(M)||new Map(), nowe=new Map();
  const zajete=[...przeszkody,
    {x:Math.max(0,w/2-960),y:h/2-452,w:415,h:936},
    {x:w/2+535,y:h/2+136,w:430,h:393},
    {x:w/2-710,y:0,w:1420,h:76}];
  const opisy=[],linie=[];
  for(const q of L.sort((a,b)=>a.kolej-b.kolej)) {
    const {x,y,id,nazwa,r=0,typ}=q;
    if(x<0||y<0||x>w||y>h) continue;
    const f=typ==='flota', gracz=typ==='gracz', ring=id==='start';
    const wys=q.cel?22:q.maly?15:f?16:18;
    g.font=`700 ${wys}px "Segoe UI",system-ui,sans-serif`;
    const ikona=f?48:gracz?36:ring?40:0;
    const a=Math.ceil(g.measureText(nazwa).width)+ikona+16,b=Math.max(wys+14,34);
    const stary=poprzednie.get(nazwa);
    let vx=0,vy=0;
    for(const p of L) {
      const d=Math.hypot(x-p.x,y-p.y);
      if(d<1||d>146) continue;
      vx+=(x-p.x)/d;
      vy+=(y-p.y)/d;
    }
    const sk=Math.max(1,Math.hypot(vx,vy));
    let najlepszy, wynik=Infinity;
    for(const d of [14,34,56,81,114,148,185,225,270]) {
      if(d>wynik+60) break;
      for(const [i,[dx,dy]] of kierunki.entries()) {
        const X=x+(r+d)*dx, Y=y+(r+d)*dy;
        const m={x:X-a/2+ogranicz(dx*2,-1,1)*a/2,y:Y-b/2+ogranicz(dy*2,-1,1)*b/2,w:a,h:b};
        if(m.x<8||m.x+a>w-8||m.y<8||m.y+b>h-8) continue;
        if(zajete.some(v=>kolizja(m,v,8))||linie.some(l=>przecina(l,m))) continue;
        const tx=ogranicz(x,m.x,m.x+a),ty=ogranicz(y,m.y,m.y+b);
        const dl=Math.hypot(tx-x,ty-y)||1;
        const l=[x+(tx-x)*r/dl,y+(ty-y)*r/dl,tx,ty];
        const potrzeba=dl>r+22||ikona;
        const zaslonieta=potrzeba&&opisy.some(o=>przecina(l,o.m));
        const przezKule=potrzeba&&przeszkody.some(v=>!wewnatrz(x,y,v)&&przecina(l,v));
        const skrzyzowanie=potrzeba&&linie.some(inna=>krzyzuje(l,inna));
        const koszt=d-28*(vx*dx+vy*dy)/sk+(1-dx)*3+(i===stary?-14:0)+
          (zaslonieta?500:0)+(przezKule?75:0)+(skrzyzowanie?195:0);
        if(koszt<wynik) {
          wynik=koszt;
          najlepszy={q,m,wys,ikona,i,l:potrzeba&&!zaslonieta?l:null};
        }
      }
    }
    if(!najlepszy) continue;
    const {m,i,l}=najlepszy;
    nowe.set(nazwa,i);
    zajete.push(m);
    opisy.push(najlepszy);
    if(l) linie.push(l);
    if(id) pola.push({...m,id});
  }
  ostatnie.set(M,nowe);
  for(const {q,l} of opisy) {
    if(l) linia(g,l,q.typ==='flota'?strony[q.strona]:q.barwa,1.65,2.1);
  }
  for(const {q,m,wys,ikona} of opisy) {
    const X=m.x+8,Y=m.y+m.h/2;
    if(q.typ==='flota') flota(g,q,X+10,Y,10);
    if(q.typ==='gracz') grot(g,X+14,Y,12);
    if(q.id==='start') {
      for(const e of [10,15]) {
        g.beginPath();
        g.ellipse(X+14,Y,e,e*.46,-.46,0,TAU);
        kreska(g,zloto,2.2,1.6);
      }
    }
    tekst(g,q.nazwa,X+ikona,Y,wys,q.barwa);
  }
}

export function atlas(g,S,M,w,h,wskazany) {
  const L=[],przeszkody=[],pola=[],bryly=[];
  const slonce=M.rzut([0,0,0]), wybrany=cialo(S.miejsce);
  const cel=M.rzut(cialo(S.podroz?.cel||S.miejsce).p);
  const gracz=M.rzut(MIEJSCE_GRACZA[S.id]);
  function punkt(id,p,r) {
    const R=Math.max(11,r);
    pola.push({x:p.x-R,y:p.y-R,w:2*R,h:2*R,id});
  }
  for(const c of CIALA) {
    const p=M.rzut(c.p), r=rozmiar(c,p,M);
    if(c.rodzaj==='planeta'&&!c.przy) orbita(g,M,Math.hypot(...c.p),c.id===S.miejsce);
    if(c.przy) {
      const z= cialo(c.przy).p;
      orbita(g,M,Math.hypot(...c.p.map((v,i)=>v-z[i])),c.id===S.miejsce,z);
    }
    bryly.push({c,p,r});
  }
  if(wybrany.ksiezyce) {
    wybrany.ksiezyce.forEach((nazwa,i)=>{
      const a=i*2.39+.33, r=.127+.043*i, z=wybrany.p;
      const p=M.rzut([z[0]+r*Math.cos(a),z[1]+r*Math.sin(a),z[2]]);
      orbita(g,M,r,false,z);
      bryly.push({c:{id:'satelita',nazwa,barwa:'#b8b2a9'},p,r:4+Math.sqrt(M.zoom)*1.8});
    });
  }
  pasSkal(g,M,w,h,S.miejsce==='pas');
  const kurs=trasa(g,gracz,cel,S.podroz?.t||0);
  for(const {c,p,r} of bryly.sort((a,b)=>b.p.g-a.p.g)) {
    const {x,y}=p;
    if(x<-r*3||y<-r*3||x>w+r*3||y>h+r*3) continue;
    const aktywny=c.id===S.miejsce, maly=c.id==='satelita';
    const promien=r*(c.pierscien?1.7:c.ring?1.35:1);
    const ramka=Math.max(promien,r+(aktywny||c.id===wskazany?13:0));
    przeszkody.push({x:x-ramka,y:y-ramka,w:ramka*2+(aktywny||c.id===wskazany?21:0),h:ramka*2});
    kula(g,c,x,y,r,{x:slonce.x,y:slonce.y,z:(p.g-slonce.g)*M.H*.46*M.zoom*p.s});
    if(c.ring) {
      g.beginPath();
      g.ellipse(x,y,r*1.56,r*.56,-.44,-.15,PI);
      kreska(g,zloto,2);
    }
    if(aktywny||c.id===wskazany) wybor(g,x,y,r);
    const id=maly||c.id==='sun'?null:c.id;
    if(id) punkt(id,p,r+4);
    L.push({x,y,id,nazwa:c.nazwa,r:ramka,cel:aktywny,maly,kolej:aktywny?0:maly?4:2,
      barwa:aktywny||wskazany===c.id?zloto:maly?'#c5deee':biel});
  }
  for(const id of ['start','pas']) {
    const c=cialo(id), p=M.rzut(c.p), aktywny=id===S.miejsce;
    if(aktywny||wskazany===id) wybor(g,p.x,p.y,5);
    const r=aktywny||wskazany===id?18:6;
    przeszkody.push({x:p.x-r,y:p.y-r,w:2*r+(r===18?23:0),h:2*r});
    luk(g,p.x,p.y,3,0,TAU,id==='start'?zloto:lod,2);
    punkt(id,p,8);
    L.push({...p,id,r,nazwa:c.nazwa,cel:aktywny,kolej:aktywny?0:3,barwa:aktywny||wskazany===id?zloto:lod});
  }
  for(const f of FLOTY) {
    const p=M.rzut(f.p);
    luk(g,p.x,p.y,2.4,0,TAU,strony[f.strona],2.5,2);
    przeszkody.push({x:p.x-5,y:p.y-5,w:10,h:10});
    L.push({...p,nazwa:f.nazwa,ile:f.ile,strona:f.strona,typ:'flota',kolej:5,barwa:biel});
  }
  blask(g,kurs.x,kurs.y,21,'#ffd57b');
  luk(g,kurs.x,kurs.y,3.8,0,TAU,biel,2);
  przeszkody.push({x:kurs.x-6,y:kurs.y-6,w:12,h:12});
  L.push({...kurs,nazwa:S.gracz.nazwa,typ:'gracz',barwa:zloto,kolej:1});
  rozstaw(g,L,w,h,M,przeszkody,pola);
  return pola.reverse();
}
