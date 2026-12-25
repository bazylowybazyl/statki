import { SYSTEMY, obraz, naTekst } from '../dane.js';
import { napis } from '../kroj.js';
import { pisz, plotno, tekst, pas, kreska, linia, procent, lod, zloto, biel, lotki } from './astra-rys.js';
import { rysujRadar, radarTraf } from './astra-radar.js';
import { swiat, celownik } from './astra-swiat.js';

export const cssWalka=`
.walka .swiat,.walka .celownik{left:0;top:0}
.walka .celownik{visibility:hidden}
.walka .przyrzady,.pulpit,.cienie{position:absolute;bottom:0;left:50%;width:1920u;height:218u;transform:translateX(-50%);pointer-events:none}
.cienie:before,.cienie:after{content:"";position:absolute;bottom:-6u;left:-42u;width:812u;height:237u;
 background:linear-gradient(175deg,#142f49e0 0%,#091c32eb 48%,#031022f5 92%);
 clip-path:polygon(0 0,85% 0,98% 8%,91% 8%,97% 13%,92% 13%,96% 18%,92% 18%,96% 84%,100% 100%,0 100%);
 mask-image:linear-gradient(90deg,transparent 0%,black 8%,black 92%,transparent 100%)}
.cienie:after{left:auto;right:-42u;transform:scaleX(-1)}
.cienie i{position:absolute;top:-13u;left:4u;width:729u;height:19u;z-index:1;
 background:linear-gradient(90deg,transparent,#fff 16%,#f3fcff 85%,#ffdb8d);
 clip-path:polygon(0 0,87% 0,100% 70%,89% 31%,97% 90%,85% 39%,90% 93%,81% 37%,0 26%)}
.cienie i+i{left:auto;right:4u;transform:scaleX(-1)}
.pulpit{color:white;font-weight:700;white-space:nowrap;--ladowanie:#ffe19b}
.pulpit button,.pulpit .radar{pointer-events:auto}
.pulpit button{text-shadow:0 2u 3u #031020}
.pulpit button:hover{transform:translateY(-2u);color:var(--zloty)}
.radar{position:absolute;width:480u;height:210u;bottom:0;left:720u;cursor:crosshair}
.bronie{display:grid;grid-template-columns:repeat(3,217u);grid-auto-rows:71u;column-gap:15u;row-gap:9u;position:absolute;top:3u;left:27u}
.bron{position:relative;display:grid;grid-template-columns:51u 1fr;grid-template-rows:27u 24u;align-items:center;
 padding:1u 0 0;--akcent:#f5fcff;isolation:isolate}
.bron.auto{--akcent:#85f3ff}
.bron.reka{--akcent:var(--zloty);color:var(--atrament);text-shadow:none}
.bron:before,.bron:after{content:"";position:absolute;inset:0 0 16u;z-index:-1;
 background:linear-gradient(112deg,#fff 25%,#e0f0fb 95%);opacity:0;transition:opacity .17s,transform .17s;
 transform:scaleX(.82);transform-origin:left;clip-path:polygon(0 0,91% 0,100% 28%,95% 28%,100% 52%,96% 52%,100% 78%,96% 100%,0 100%)}
.bron:after{background:#ffcf6e;clip-path:polygon(0 0,4% 0,1.8% 100%,0 100%)}
.bron.reka:before,.bron.reka:after{opacity:1;transform:scaleX(1)}
.bron.reka:hover{color:#0a4970}
.bron .cyfra{font-size:35u;grid-row:span 2;display:flex;justify-content:center;align-items:center;
 color:var(--akcent);transition:color .17s;filter:drop-shadow(0 2u 1u #021023)}
.bron .nazwa{font-size:18u;letter-spacing:-0.35u;font-weight:750}
.bron.reka .cyfra{filter:none;color:var(--atrament)}
.wskazania{display:flex;align-items:center;gap:6u;font-size:16u}
.wskazania .stan{color:var(--akcent);margin-left:auto;margin-right:6u;letter-spacing:0.4u;font-weight:800}
.wskazania .znaczek{width:24u;height:20u;color:var(--akcent)}
.wskazania .straty{color:#ffc18c}
.bron.auto .stan:before{content:"↻";display:inline-block;font-size:20u;line-height:16u;vertical-align:-1u;margin-right:4u}
.bron.reka .stan,.bron.reka .znaczek,.bron.reka .straty{color:#081c32}
.bron.reka .stan{margin-right:14u}
.ladunek{position:absolute;height:8u;bottom:2u;left:1u;right:1u;background:#294361;
 clip-path:polygon(0 0,100% 0,94% 100%,0 100%);transition:height .16s}
.ladunek i{position:absolute;inset:0}
.ladunek .pusty{background:repeating-linear-gradient(115deg,#385371 0 6u,#1d344c 6u 10u)}
.ladunek .pelny{background:var(--akcent);transform-origin:left;transition:background-color .17s}
.bron.laduje .ladunek{height:12u}
.bron.laduje .pelny{background:linear-gradient(90deg,#ffb744,var(--ladowanie) 93%,white 93%)}
.bron.laduje:not(.reka) .stan{font-size:18u;color:var(--ladowanie)}
.bron.auto:not(.laduje) .ladunek:after{content:"";position:absolute;inset:0;background:repeating-linear-gradient(112deg,transparent 0 27u,#0f243c 27u 30u)}
.systemy{position:absolute;left:28u;bottom:6u;width:681u;display:flex;justify-content:space-between}
.systemy button{font-size:16u;display:flex;align-items:center;gap:6u;height:44u;color:#e4effa}
.systemy b{font-size:23u;font-weight:800;color:white}.systemy .czynny,.systemy .czynny b{color:var(--zloty)}
`;

const ikony={
  1:'M1 14h12l6-6H6z M6 7l4-5h12l-4 5 M12 14l-2 4H4v-4',
  2:'M2 14l4-7h9l5 7z M11 7l5-6 M16 7l5-6 M6 17h12',
  3:'M8 11L17 2h5v5l-9 9z M11 8H5L1 12h6 M16 13v4l-3 2 M7 14l-4 4',
  5:'M12 8v3 M3 5C7-1 25 12 21 16S-1 9 3 5 M3 15C0 10 18 0 21 4S7 21 3 15 M12 1C6 1 6 19 12 19S18 1 12 1',
  6:'M13 1C15 7 22 9 18 15Q12 22 5 15Q2 11 8 6L9 10Z M12 9l2 5-2 2-2-2z',
  7:'M12 1l2 6 7-3-4 6 5 5-8-2-2 6-2-6-8 2 5-5-4-6 7 3z'
};
function przyciskBroni(b) {
  return `<button class="bron" data-akcja="bron" data-id="${b.k}" aria-description="${b.krotko} · ${b.zasieg} km">
    <span class="cyfra">${napis(b.k)}</span><span class="nazwa">${b.nazwa}</span>
    <span class="wskazania"><svg class="znaczek" viewBox="0 0 24 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="${ikony[b.k]}"/></svg>
    <span class="${b.zywe<b.wszystkie?'straty':''}">${b.zywe}/${b.wszystkie}</span><span class="stan"></span></span>
    <span class="ladunek"><i class="pusty"></i><i class="pelny"></i></span></button>`;
}

function okret(g,S,img) {
  g.save();
  g.translate(403,-139);
  // Dwie rozchylone połówki pola ochronnego biegną wzdłuż piór dziobu.
  for (const d of [-1,1]) {
    g.save();
    g.scale(1,d);
    g.beginPath();
    g.moveTo(-137,2);
    g.bezierCurveTo(-128,66,34,81,138,3);
    const szklo=g.createLinearGradient(0,0,0,58);
    szklo.addColorStop(0,'#1ea7ff11');
    szklo.addColorStop(.85,'#60dfff61');
    szklo.addColorStop(1,'#cffcffbb');
    g.fillStyle=szklo;
    g.fill();
    kreska(g,lod,1.8,2.4);
    for(let i=0;i<2;i++) {
      g.beginPath();
      g.moveTo(136-i*9,13+i*11);
      g.quadraticCurveTo(100,41+i*7,62+i*8,50+i*4);
      kreska(g,i?biel:lod,2,2);
    }
    g.restore();
  }
  if(img.complete&&img.naturalWidth) {
    g.shadowColor='#030c19';
    g.shadowBlur=6;
    g.drawImage(img,-117,-46,232,92.37);
    g.shadowBlur=0;
  }
  g.restore();
  for (const [x,n,v,liczba,k] of [[266,'Kadłub',S.kadlub,procent(S.kadlub),biel],[407,S.systemy.tarcze?'Tarcza +':'Tarcza',S.tarcza,naTekst(S.tarczaHp),lod]]) {
    tekst(g,n,x,-59,17,k);
    tekst(g,liczba,x,-34,23,k);
    pas(g,x,-18,119,v,k,7);
  }
  const tryb=S.systemy.warp?'Warp '+procent(S.systemy.warp):S.systemy.hiper?'Hipercruise':S.tryb;
  lotki(g,563,-190,15,0);
  tekst(g,'Napęd · '+tryb,593,-190,18,zloto);
  tekst(g,'Obrona '+S.Z.pd.join('/'),930,-190,16,biel,'right');
  for(const [x,n,v] of [[563,'Prędkość',Math.round(S.v)+' m/s'],[712,'Wysokość',S.wys+' m'],[846,'Kurs',Math.round(S.kurs)+'°']]) {
    tekst(g,n,x,-157,17,lod);
    tekst(g,v,x,-130,28,biel);
  }
  pas(g,563,-112,128,S.v/S.vMax,lod,5);
  tekst(g,'Pion  '+(S.pion>0?'+':'')+naTekst(S.pion)+' m/s',930,-90,16,lod,'right');
  tekst(g,'Myśliwce · '+S.systemy.mysliwce,563,-90,17,S.systemy.mysliwce==='w hangarach'?biel:zloto);
  // Wiadomości mają osobne miejsce w kolumnie lotu, bez wchodzenia na model i jego wskaźniki.
  linia(g,[563,-71,930,-71],'#91bdd18c',1.6,0);
  S.komunikaty.slice(0,2).forEach(([czas,wiadomosc,ton],i)=>{
    const y=-51+27*i;
    tekst(g,czas,563,y,15,lod,'left',650,64);
    tekst(g,wiadomosc,640,y,17,ton==='zle'?'#ffbf90':biel,'left',650,293);
  });
}

export function walka(ctx,el) {
  const {P,S}=ctx;
  const bronie=S.bronie.filter(Boolean);
  el.innerHTML=`<canvas class="swiat"></canvas><div class="cienie"><i></i><i></i></div><canvas class="przyrzady"></canvas>
    <div class="pulpit"><div class="bronie">${bronie.map(przyciskBroni).join('')}</div>
    <div class="systemy">${SYSTEMY.map(([k,n,id])=>`<button data-akcja="system" data-id="${id}"><b>${k}</b><span>${n}</span></button>`).join('')}</div>
    <div class="radar" role="group" aria-label="Radar. Kliknij okręt, aby go namierzyć. Kółko zmienia zasięg."></div></div>
    <canvas class="celownik"></canvas><img hidden alt="" src="${obraz(S.gracz.plik+'-gora')}">`;
  const q=s=>el.querySelector(s), img=q('img'), ekran=q('.przyrzady');
  const W=swiat(ctx,q('.swiat')), cel=celownik(ctx,q('.celownik'),W);
  const guziki=bronie.map(b=>{
    const guzik=q(`[data-id="${b.k}"]`);
    return {b,guzik,stan:guzik.querySelector('.stan'),pas:guzik.querySelector('.pelny')};
  });
  const systemy=SYSTEMY.map(([,n,id])=>({n,id,el:q(`[data-id="${id}"]`)}));
  if (!P.radar.t) {
    P.radar.kolko(-1);
    P.radar.zasieg=5;
  }
  const pozycja=p=>[p.x/ctx.u,p.y/ctx.u,(p.x-P.W/2)/ctx.u,(p.y-P.H)/ctx.u];
  const nadPulpitem=(a,b)=>Math.abs(a)<951&&b>-218;
  function klatka() {
    const [x,y,a,b]=pozycja(P.mysz), nad=P.mysz.nad&&nadPulpitem(a,b);
    const g=plotno(P,ekran,ctx.u,1920,218);
    g.translate(960,218);
    rysujRadar(g,P.radar,S,nad&&Math.abs(a)<240);
    okret(g,S,img);
    cel(P.mysz.nad&&!nad,x,y);
    for(const {b,guzik,stan,pas} of guziki) {
      const t=S.napisBroni(b);
      pisz(stan,b.tryb==='reka'&&t!=='RĘKA'?'RĘKA  '+t:t);
      guzik.classList.toggle('laduje',b.laduje>0);
      pas.style.transform='scaleX('+S.gotowosc(b)+')';
    }
    for(const {el,n,id} of systemy) {
      const v=S.systemy[id];
      el.classList.toggle('czynny',id==='mysliwce'?v!=='w hangarach':!!v);
      if (id==='skan') pisz(el.lastElementChild,v?'Skan '+Math.ceil(v)+' s':n);
    }
  }
  return {
    odswiez() {
      for (const {b,guzik} of guziki) {
        guzik.classList.toggle('reka',S.broniWRece.includes(b));
        guzik.classList.toggle('auto',b.tryb==='auto');
      }
      W.odswiez();
      klatka();
    },
    klatka,
    pointermove(e) {
      const [x,y,a,b]=pozycja(P.punkt(e));
      const k=e.target.closest('.radar')?radarTraf(P.radar,a,b):!nadPulpitem(a,b)&&W.traf(x,y);
      if (S.najechany!==(k?.nr??null)) S.akcja('najedz',k?.nr??null);
    },
    pointerleave() { S.akcja('najedz',null); },
    wheel(e) {
      if(e.target.closest('.radar')) {
        e.preventDefault();
        P.radar.kolko(e.deltaY);
      }
    },
    click(e) {
      const [x,y,a,b]=pozycja(P.punkt(e));
      if(e.target.closest('.radar')) {
        const k=radarTraf(P.radar,a,b);
        if(k) S.akcja('cel',k.nr);
      } else if(!nadPulpitem(a,b)) {
        const k=W.traf(x,y);
        if(k&&k.nr!==S.cel) S.akcja('cel',k.nr);
        else S.akcja('strzal');
      }
    }
  };
}
