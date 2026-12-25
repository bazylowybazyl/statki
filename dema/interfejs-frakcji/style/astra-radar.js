import { tekst, znak, grot, stacja, mysliwiec, bryla, linia, kreska, zloto, lod, biel, strony, PI, TAU } from './astra-rys.js';

const gora = -269;
// Gdy dwa echa padają w to samo miejsce, rozsuń ich znaki, zachowując położenie stóp.
// Ta sama geometria służy do trafiania myszą.
const trafienia=new WeakMap();
function rozmiesc(R,skala) {
  const lista=R.punkty(), zajete=[{x:0,y:R.r.cy,r:16}];
  const priorytet=p=>p.cel?0:p.kontakt?1:p.rodzaj==='stacja'?2:p.vx?4:3;
  for(const p of lista.sort((a,b)=>priorytet(a)-priorytet(b)||b.y-a.y||a.x-b.x)) {
    if(p.rodzaj==='rakieta') continue;
    const mysliwiec=p.rodzaj==='mysliwiec';
    const r=p.cel?19:mysliwiec?6.6:p.rodzaj==='stacja'?13:10.5;
    // Pozycje w szyku liczymy bez drgania myśliwców. Dodajemy je dopiero po
    // rozstawieniu znaków, żeby dwa echa nie zamieniały się nagle miejscami.
    const s=mysliwiec?R.rzut(p.x/R.zasieg,p.y/R.zasieg):{x:p.sx,y:p.sy};
    const dx=p.sx-s.x,dy=p.sy-s.y;
    const y=Math.min(p.py-dy,-gora-15), x=p.px-dx;
    szukanie: for(let d=0;d<=96;d+=6) {
      for(let j=0;j<12;j++) {
        const tx=x+d*Math.sin(j*PI/6), ty=y-d*Math.cos(j*PI/6);
        if(ty>-gora-15||ty<-gora-199||Math.abs(tx)>222||Math.abs(tx)<53&&ty<-gora-160) continue;
        if(skala.some(q=>Math.abs(tx-q.x)<q.w+r+3&&Math.abs(ty-q.y)<r+12)) continue;
        if(zajete.some(q=>Math.hypot(tx-q.x,ty-q.y)<r+q.r)) continue;
        zajete.push({x:tx,y:ty,r});
        p.px=tx+dx*.22;
        p.py=ty+dy*.22;
        break szukanie;
      }
    }
  }
  trafienia.set(R,lista.filter(p=>p.kontakt));
  return lista;
}
function obwod(g,q,a,b,p=0) {
  g.beginPath();
  g.ellipse(0,q.y,q.a+p,q.b+p*.55,0,a,b);
}
export function rysujRadar(g,R,S,nad) {
  R.kadr(498,0);
  const kregi=R.okregi(), q=kregi.at(-1), skala=[];
  let ostatni=0;
  for(const z of kregi) {
    if(z.skraj||z.a-ostatni<40||q.a-z.a<36) continue;
    ostatni=z.a;
    skala.push({x:-z.a*.45,y:z.y+z.b*.893,w:z.km<10?6:11,km:z.km});
  }
  const punkty=rozmiesc(R,skala);
  g.save();
  g.translate(0,gora);
  // Ciemna tafla oddziela echa i nogi wysokości od świateł doków.
  const mgla=g.createLinearGradient(0,q.y-q.b,0,q.y+q.b);
  mgla.addColorStop(0,'#164661f7');
  mgla.addColorStop(.4,'#081c32f7');
  mgla.addColorStop(1,'#031022fa');
  obwod(g,q,0,TAU);
  g.fillStyle=mgla;
  g.fill();
  g.globalAlpha=.55;
  for (let i=0;i<8;i++) {
    const p=R.rzut(Math.cos(i*PI/4),Math.sin(i*PI/4));
    linia(g,[0,R.r.cy,p.x,p.y],'#649bb5',1.45,0);
  }
  for (const z of kregi) {
    if (z.skraj) continue;
    obwod(g,z,0,TAU);
    kreska(g,lod,1.8,0);
  }
  g.globalAlpha=1;
  obwod(g,q,0,TAU);
  kreska(g,nad?zloto:biel,4.2,4);
  for (let i=0;i<80;i++) {
    const a=TAU*i/80, t=i%5?5:12, x=q.a*Math.cos(a), y=q.y+q.b*Math.sin(a);
    linia(g,[x-3*Math.cos(a),y-3*Math.sin(a),x-t*Math.cos(a),y-t*.8*Math.sin(a)],i%5?lod:biel,i%5?1.6:2.6,0);
  }
  for (const d of [-1,1]) {
    g.save();
    g.scale(d,1);
    for(let i=0;i<3;i++) {
      obwod(g,q,.14+i*.12,.97-i*.1,9+i*6);
      kreska(g,i?biel:zloto,4.3-i*.72,2.5);
    }
    g.restore();
  }
  // Zasięg nad tylną krawędzią, z dala od liczb na wewnętrznych okręgach.
  const szczyt=q.y-q.b;
  bryla(g,[-99,szczyt+6,-39,szczyt-42,39,szczyt-42,99,szczyt+6,0,szczyt-2],'#07172af7',0);
  for(const d of [-1,1]) linia(g,[99*d,szczyt+6,39*d,szczyt-42],biel,3,2);
  tekst(g,Math.round(q.km)+' km',0,szczyt-24,22,biel,'center',800);
  if(S.systemy.skan>0) {
    const f=1-S.systemy.skan/1.8;
    g.globalAlpha=Math.sin(f*PI);
    g.beginPath();
    for(let j=0;j<=96;j++) {
      const p=R.rzut(f*Math.cos(j*TAU/96),f*Math.sin(j*TAU/96));
      g.lineTo(p.x,p.y);
    }
    kreska(g,biel,2,1);
    g.globalAlpha=1;
  }
  for (const p of punkty) {
    if (Math.hypot(p.py-p.sy,p.px-p.sx)<2) continue;
    g.globalAlpha=p.rodzaj==='mysliwiec'?.65:1;
    if (p.pod) g.setLineDash([3,2]);
    linia(g,[p.sx,p.sy,p.px,p.py],strony[p.strona],p.cel?2.8:1.8,1.5);
    g.setLineDash([]);
    linia(g,[p.sx-2,p.sy,p.sx+2,p.sy],strony[p.strona],1.7,1);
  }
  g.globalAlpha=1;
  for (const p of punkty.sort((a,b)=>a.cel-b.cel)) {
    const {px:x,py:y,strona:s}=p;
    if (p.rodzaj==='mysliwiec') mysliwiec(g,x,y,5.3,p.kat,s);
    else if (p.rodzaj==='rakieta') bryla(g,[x-7,y,x+5,y-3,x+5,y+3],strony.wrog,2);
    else if (p.rodzaj==='stacja') stacja(g,x,y,8.5);
    else {
      const r=p.cel?10:p.klasa==='pancernik'?9:8;
      znak(g,s,x,y,r,p.cel,p.poza);
      if (p.kontakt?.nr===S.najechany) bryla(g,[x-6,y-21,x+6,y-21,x,y-14],zloto,2);
    }
  }
  grot(g,0,R.r.cy,13);
  for(const z of skala) tekst(g,String(z.km),z.x,z.y,16,biel,'center');
  g.restore();
}
export function radarTraf(R,x,y) {
  let k=null,d=15;
  for(const p of trafienia.get(R)||[]) {
    const odl=Math.hypot(p.px-x,p.py+gora-y);
    if(odl<d) {k=p.kontakt;d=odl;}
  }
  return k;
}
