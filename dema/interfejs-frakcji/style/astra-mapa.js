import { cialo, naTekst } from '../dane.js';
import { napis } from '../kroj.js';
import { tytul, glowny } from './astra-menu.js';
import { pisz, plotno, procent, wewnatrz, znak, tekst, nazwyStron } from './astra-rys.js';
import { kula, tloGwiazd } from './astra-kule.js';
import { atlas } from './astra-atlas.js';

export const cssMapa=`
.mapa{background:#071221}
.kosmos{position:absolute;inset:0;cursor:grab;touch-action:none}
.kosmos canvas{left:0;top:0}
.spismapy{left:calc(var(--x0) + 52u);top:calc(50% - 441u);width:349u;padding:18u 20u 24u 23u}
.spismapy .tytul{font-size:13u;gap:7u}
.spismapy .spis{margin:12u 0 20u}
.spis button{width:100%;height:57u;display:grid;align-items:center;grid-template-columns:42u 1fr auto;gap:4u;
 padding:0 10u;border-bottom:1u solid var(--linia);font-size:17u;font-weight:650}
.spis button small{color:var(--mgla);font-size:14u;font-weight:600}
.spis button[aria-pressed=true] small{color:var(--zloty)}
.spis .mini{position:relative;display:grid;place-items:center}
.spis canvas{position:static}
.spismapy .legenda{position:static;margin:0 auto 12u}
.spismapy .ster{display:flex;align-items:center;justify-content:space-between;margin-bottom:16u}
.spismapy .pomoc{color:var(--mgla);font-size:14u;line-height:1.75}
.kartaMapy{position:absolute;bottom:calc(50% - 477u);right:calc(var(--x0) + 45u);width:353u;padding:24u 24u 25u 28u}
.kartaMapy .podpis{display:flex;align-items:center;justify-content:space-between;height:47u;margin:-12u 0 18u}
.kartaMapy .dystans{font-size:16u;letter-spacing:0;text-transform:none;color:#154767}
.kartaMapy .nazwa{font-size:22u;margin:16u 0 10u;color:var(--zloty);min-height:31u}
.kartaMapy .opis{color:#d5e4f1;font-size:16u;line-height:1.5;min-height:49u}
.kartaMapy .status{font-size:15u;margin:10u 0 14u;min-height:21u;color:var(--lod)}
.kartaMapy .glowny{font-size:14u;padding-right:24u}
`;

export function mapa({P,S},el) {
  const M=P.mapa;
  el.innerHTML=`<div class="kosmos"><canvas class="gwiazdy"></canvas><canvas class="uklad"></canvas></div>
    <div class="menu spismapy">${tytul('Układ Słoneczny')}
      <div class="spis">${S.cele.map(id=>`<button class="wybor" data-cel="${id}">
        <span class="mini"><canvas></canvas></span><span>${cialo(id).nazwa}</span><small>${S.odleglosc(id)}</small></button>`).join('')}</div>
      <canvas class="legenda" aria-label="Floty. Romb oznacza wroga, koło sojusznika, a kwadrat flotę neutralną."></canvas>
      <div class="ster"><button class="maly" data-wszystko>Cały układ</button><span class="podpis">B / N · zmień cel</span></div>
      <div class="pomoc">Przeciągnij, aby obrócić mapę.<br>Kółkiem zmienisz zbliżenie.</div>
    </div>
    <div class="menu kartaMapy">
      <div class="podpis">Cel podróży <span class="dystans"></span></div>
      <div class="nazwa"></div><div class="opis"></div>
      <div class="status"></div>${glowny('lec','TRAVEL TO')}
    </div>`;
  const q=s=>el.querySelector(s), scena=q('.kosmos'), gwiazdy=q('.gwiazdy'), uklad=q('.uklad');
  const cele=[...el.querySelectorAll('[data-cel]')];
  let ruch=null, wybrany=null, rozmiar='', staryLot, pola=[], wskazany;
  function zbliz(id) {
    M.lec(cialo(id).p,id==='pas'?2.4:id==='start'||id==='luna'?6:3.35);
  }
  function wybierz(id) {
    if(!id) return;
    if(id===S.miejsce) zbliz(id);
    else S.akcja('miejsce',id);
  }
  function ustawRozmiar() {
    const u=P.u, w=P.W/u, h=P.H/u;
    M.pole(w,1410,w/2+90,h/2-75);
    M.krok(0);
    tloGwiazd(plotno(P,gwiazdy,u),w,h);
    const legenda=plotno(P,q('.legenda'),u,302,35);
    for (const [s,x] of [['wrog',13],['swoj',108],['neutralny',196]]) {
      znak(legenda,s,x,17,10);
      tekst(legenda,nazwyStron[s],x+18,17,16);
    }
    for(const b of cele) {
      const c=cialo(b.dataset.cel), g=plotno(P,b.querySelector('canvas'),u,40,40);
      if(c.barwa) kula(g,c,20,20,c.pierscien?8:Math.min(14,6+c.R/1450),{x:-3,y:1,z:13});
      else if(c.id==='start') {
        g.strokeStyle='#ffda91';
        g.lineWidth=2;
        for(const r of [9,13]) {
          g.beginPath();
          g.ellipse(20,20,r,r*.49,-.55,0,Math.PI*2);
          g.stroke();
        }
      } else {
        g.fillStyle='#cec8bc';
        for(let i=0;i<26;i++) g.fillRect(6+(i*11)%27,9+(i*7%10)+i*11%27*.34,2,2);
      }
    }
  }
  const punkt=e=>{const p=P.punkt(e);return {x:p.x/P.u,y:p.y/P.u};};
  const traf=p=>pola.find(b=>wewnatrz(p.x,p.y,b))?.id;
  function klatka() {
    pola=atlas(plotno(P,uklad,P.u),S,M,P.W/P.u,P.H/P.u,wskazany);
    const l=S.podroz, k=cialo(S.miejsce);
    const opis=l?`Lot · ${cialo(l.cel).nazwa} · ${procent(l.t)}`:k.R?`Promień · ${naTekst(k.R)} km${k.lad?'   /   Lądowanie':''}`:k.id==='start'?'Port Terra Novy':'Pas między Marsem a Jowiszem';
    pisz(q('.status'),opis);
    q('.postep').style.transform='scaleX('+(l?.t||0)+')';
  }
  return {
    odswiez() {
      const r=P.W+'x'+P.H;
      if(rozmiar!==r) {
        rozmiar=r;
        ustawRozmiar();
      }
      if(wybrany!==S.miejsce) {
        if(wybrany) zbliz(S.miejsce);
        wybrany=S.miejsce;
        for(const b of cele) b.setAttribute('aria-pressed',String(b.dataset.cel===wybrany));
        const c=cialo(wybrany);
        q('.nazwa').innerHTML=napis(c.nazwa,{odmiana:c.nazwa.length>10?'waski':'dumny'});
        pisz(q('.opis'),c.opis);
        pisz(q('.dystans'),S.odleglosc(wybrany));
      }
      if(staryLot!==!!S.podroz) {
        staryLot=!!S.podroz;
        q('.etykieta').innerHTML=napis(staryLot?'Przerwij':'TRAVEL TO');
      }
      klatka();
    },
    klatka,
    click(e,b) {
      if(b?.dataset.cel) wybierz(b.dataset.cel);
      if(b?.hasAttribute('data-wszystko')) M.lec([0,0,0],1);
    },
    pointerdown(e) {
      if(e.target!==scena||e.button!==0) return;
      scena.setPointerCapture(e.pointerId);
      ruch={...punkt(e),id:e.pointerId,przesuw:false};
      scena.style.cursor='grabbing';
    },
    pointermove(e) {
      const p=punkt(e);
      if(!ruch) {
        wskazany=e.target===scena?traf(p):null;
        scena.style.cursor=wskazany?'pointer':'grab';
      } else if(ruch.id===e.pointerId) {
        const dx=p.x-ruch.x,dy=p.y-ruch.y;
        if(!ruch.przesuw&&Math.hypot(dx,dy)<4) return;
        M.obroc(dx,dy);
        ruch={...p,id:ruch.id,przesuw:true};
        wskazany=null;
      }
    },
    pointerup(e) {
      if(e.pointerId!==ruch?.id) return;
      if(!ruch.przesuw) wybierz(traf(punkt(e)));
      scena.style.cursor='grab';
      ruch=null;
    },
    pointercancel() { ruch=null; scena.style.cursor='grab'; },
    wheel(e) {
      if(e.target===scena) {
        e.preventDefault();
        M.kolko(e.deltaY);
      }
    }
  };
}
