import { km, procent, tekst, pas, linia, znak, pozaKadrem, zloto, biel, lod, strony, kolizja, wewnatrz, ogranicz, plotno, TAU, luk, u } from './astra-rys.js';

const R=15;
export function stanCelu(g,k,x,y) {
  // Podkład gaśnie za końcami tekstu. Barwa strony pozostaje w samym znaku.
  g.save();
  g.translate(x,y);
  g.scale(1,.31);
  const cien=g.createRadialGradient(0,0,64,0,0,193);
  cien.addColorStop(0,'#021127dc');
  cien.addColorStop(.6,'#0312299c');
  cien.addColorStop(1,'#03122900');
  g.fillStyle=cien;
  g.fillRect(-193,-193,386,386);
  g.restore();
  tekst(g,k.okret.nazwa,x-140,y-20,22,biel,'left',750,184);
  tekst(g,km(k.km),x+140,y-20,20,zloto,'right',750,87);
  tekst(g,'Kadłub '+procent(k.kadlub),x-140,y+8,17,k.kadlub<.5?'#ffbf90':biel,'left',700,130);
  tekst(g,'Tarcza '+procent(k.tarcza),x+10,y+8,17,lod,'left',700,130);
  pas(g,x-140,y+23,124,k.kadlub,biel,6);
  pas(g,x+10,y+23,124,k.tarcza,lod,6);
}
export function uszkodzenie(g,k,x,y) {
  pas(g,x-24,y+22,44,k.kadlub,k.kadlub<.5?'#ffbd79':biel,4);
  pas(g,x-24,y+30,44,k.tarcza,lod,4);
}

// Najpierw przypinamy znak do widocznego fragmentu kadłuba. Opis szuka miejsca wokół znaku.
export function swiat(ctx,c) {
  const {P,S} = ctx;
  let obszary=[], pola=[], zajete=[];
  function odswiez(panele=[]) {
    const {u} = ctx, W=P.W/u, H=P.H/u;
    const dol=H-(S.ekran==='wezwania'?8:S.ekran==='oznaczenia'?315:243);
    const g=plotno(P,c,u);
    pola=[];
    obszary=[];
    const pasek={x:W/2-710,y:0,w:1420,h:76};
    zajete=[...panele,pasek];
    for (const k of S.kontakty) {
      const p=P.pole(k);
      if (!p) continue;
      const x=Math.max(0,p.x0/u), y=Math.max(0,p.y0/u);
      const r={x,y,w:Math.min(W,p.x1/u)-x,h:Math.min(dol,p.y1/u)-y};
      const zakryty=panele.some(m=>wewnatrz(p.cx/u,p.cy/u,m));
      pola.push({k,r,cx:p.cx/u,cy:p.cy/u,widac:r.w>14&&r.h>14&&!zakryty});
    }
    const kadluby=pola.filter(p=>p.widac).map(p=>p.r);
    const wlasny=P.K.okrety.find(k=>k.strona==='gracz');
    if (wlasny) {
      const [x0,y0,x1,y1]=wlasny.pole, a=P.naEkran(x0,y0), b=P.naEkran(x1,y1);
      kadluby.push({x:a.x/u,y:a.y/u,w:(b.x-a.x)/u,h:(b.y-a.y)/u});
    }
    const wolne=m=>m.x>4&&m.y>5&&m.x+m.w<W-4&&m.y+m.h<dol&&!zajete.some(a=>kolizja(a,m,4));
    const bezKadluba=m=>!kadluby.some(a=>kolizja(a,m,2));
    const rezerwuj=(k,m)=>{zajete.push(m);obszary.push({k,r:m});};
    const priorytet=p=>p.k.nr===S.cel?0:p.widac?1:2;
    const znaki=[];
    for(const {k,r,cx,cy,widac} of pola.sort((a,b)=>priorytet(a)-priorytet(b))) {
      const cel=k.nr===S.cel, daleko=k.km>3.5, opis=cel||(S.ekran==='walka'&&S.najechany===k.nr);
      const kat=Math.atan2(cy-H/2,cx-W/2);
      const kierunek=cx<W/2?1:-1;
      const mozliwe=[];
      function ustaw(x,y,d,brzeg=false) {
        const a=brzeg?42:cel?29:21, b=brzeg?42:21;
        const m={x:x-a,y:y-b,w:2*a,h:2*b};
        if(wolne(m)) mozliwe.push({m,x,y,d,brzeg});
      }
      if(widac) {
        const dx=cel?34:27;
        for(const f of [.5,.26,.74]) {
          for (const d of [kierunek,-kierunek]) {
            ustaw(d>0?r.x+r.w+dx:r.x-dx,r.y+r.h*f,d);
          }
          ustaw(r.x+r.w*f,r.y-27,kierunek);
          ustaw(r.x+r.w*f,r.y+r.h+27,kierunek);
        }
      }
      let z=mozliwe.find(q=>bezKadluba(q.m))||mozliwe[0];
      if(!z) {
        // W menu bocznym krawędź widocznego pola walki wyznaczają także panele.
        const lewy=panele[0],prawy=panele[1];
        const a=lewy?lewy.x+lewy.w+53:51,b=prawy?prawy.x-53:W-51;
        const dx=Math.cos(kat),dy=Math.sin(kat);
        const t=Math.min((dx<0?a-W/2:b-W/2)/dx,(dy<0?129-H/2:dol-48-H/2)/dy);
        const x=W/2+t*dx,y=H/2+t*dy,bok=x<a+1||x>b-1;
        for(let i=0;i<9;i++) {
          const s=Math.ceil(i/2)*(i%2?93:-93);
          ustaw(x+(bok?0:s),y+(bok?s:0),kierunek,true);
        }
        z=mozliwe.find(q=>bezKadluba(q.m))||mozliwe[0];
      }
      if(!z) continue;
      rezerwuj(k,z.m);
      znaki.push({...z,k,cel,opis,daleko,kat});
    }
    for (const {k,x,y,d,cel,opis,daleko,brzeg,kat,m:znacznik} of znaki) {
      if(opis||(!brzeg&&!daleko)) {
        const w=opis?292:88,h=opis?68:27;
        const opisy=[];
        for(const przesuniecie of [0,74,124]) for(const a of [d,-d]) for(const dy of [0,-1,1]) {
          const m={x:x+a*((brzeg?50:cel?37:26)+przesuniecie+w/2)-w/2,y:y-h/2+dy*(h/2+18),w,h};
          if(kolizja(m,pasek,4)) m.y=pasek.h+6;
          if(wolne(m)) opisy.push(m);
        }
        for(const a of [-1,1]) {
          const m={x:ogranicz(x-w/2,8,W-w-8),y:y+(a>0?1:-1)*((brzeg?50:29)+h/2)-h/2,w,h};
          if(wolne(m)) opisy.push(m);
        }
        const m=opisy.find(bezKadluba)||opisy[0];
        if(m) {
          if(opis) stanCelu(g,k,m.x+w/2,m.y+h/2);
          else tekst(g,km(k.km),m.x+w/2,m.y+h/2,18,biel,'center');
          rezerwuj(k,m);
        }
      }
      if(!opis&&!brzeg&&k.kadlub<.95) {
        const m={x:x-25,y:y+22,w:50,h:14};
        if(bezKadluba(m)&&!zajete.some(q=>q!==znacznik&&kolizja(q,m,1))) {
          uszkodzenie(g,k,x,y);
          rezerwuj(k,m);
        }
      }
      znak(g,k.strona,x,y,R,cel,daleko);
      if(brzeg) pozaKadrem(g,x,y,k.strona,kat);
    }
  }
  function traf(x,y) {
    return obszary.find(o=>wewnatrz(x,y,o.r))?.k || pola.find(o=>o.widac&&wewnatrz(x,y,o.r))?.k;
  }
  return {odswiez,traf,get zajete(){return zajete;}};
}

// Kreski celownika zostają pod wskaźnikiem. Podpis może przeskoczyć na wolną stronę.
export function celownik(ctx,c,W) {
  const {S,P}=ctx;
  let widoczny=false;
  return (nad,x,y) => {
    if (nad!==widoczny) {
      c.style.visibility=nad?'visible':'hidden';
      c.parentElement.style.cursor=nad?'none':'default';
      widoczny=nad;
    }
    if (!nad) return;
    const sk=ctx.u, g=plotno(P,c,sk,600,300);
    c.style.transform=`translate(${u(x-300)},${u(y-150)})`;
    const k=W.traf(x,y)||S.celOkret, B=S.broniWRece;
    const zle=k&&k.km>S.zasieg&&B.length;
    const kolor=zle?'#ff976c':B.length?zloto:biel;
    g.translate(300,150);
    for (let i=0;i<4;i++) {
      g.rotate(TAU/4);
      linia(g,[0,-33,0,-20],biel,2);
      luk(g,0,0,24,.19,1.38,kolor,2.4);
    }
    luk(g,0,0,2,0,TAU,biel,2);
    const w=234,h=28+Math.max(1,B.length)*27;
    const miejsca=[];
    for (const dy of [-h/2,-h-12,12]) for (const dx of [45,-w-45]) {
      const r={x:x+dx,y:y+dy,w,h};
      if (r.x>4&&r.x+w<P.W/sk-4&&r.y>6&&r.y+h<P.H/sk-233) miejsca.push(r);
    }
    const m=miejsca.find(r=>!W.zajete.some(z=>kolizja(z,r)))||miejsca[0];
    if (!m) return;
    const a=m.x-x,b=m.y-y;
    if (!B.length) {
      tekst(g,'Sterowanie automatyczne',a,b+h/2,17,biel);
      return;
    }
    // Odległość i nazwa są przy kadłubie celu. Tu liczy się zasięg broni i gotowość do strzału.
    tekst(g,zle?'Poza zasięgiem':'Zasięg '+S.zasieg+' km',a,b+11,17,kolor);
    B.forEach((q,i)=>{
      const v=S.gotowosc(q), t=b+38+27*i;
      tekst(g,q.k+'   '+q.krotko,a,t,18,zloto,'left',700,98);
      tekst(g,q.laduje>0?Math.ceil(q.laduje)+' s':'Gotowa',a+w,t,17,biel,'right');
      pas(g,a+105,t-3,51,v,kolor,7);
    });
  };
}
