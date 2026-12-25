import { OKRETY, obraz, naTekst } from '../dane.js';
import { napis } from '../kroj.js';
import { glowny, tytul } from './astra-menu.js';
import { pisz, procent } from './astra-rys.js';
import { swiat } from './astra-swiat.js';

export const cssWezwania=`
.wezwania{--u:var(--hud)}
.wezwania .swiat{left:0;top:0}
.rezerwa,.skrzydlo{top:calc(50% - 449u);padding:12u 22u 23u 26u}
.rezerwa{left:calc(var(--x0) + 45u);width:538u}
.rezerwa .tytul{font-size:21u}
.podzial{display:flex;align-items:center;justify-content:space-between}
.zbiorcze{height:46u}
.rezerwa .karty{margin:5u 0 17u}
.rezerwa article{position:relative;display:grid;grid-template-columns:194u auto 111u;grid-template-rows:1fr;
 height:137u;align-items:center;border-top:1u solid var(--linia);
 background:linear-gradient(100deg,#74b7ed12,transparent 58%);transition:background-color .18s}
.rezerwa article:last-child{border-bottom:1u solid var(--linia)}
.rezerwa article.wybrana{background-color:#d4e5f20b}
.rezerwa article:before{content:"";position:absolute;left:1u;top:17u;width:165u;height:101u;opacity:.29;
 background:repeating-linear-gradient(165deg,transparent 0 13u,#b6d2fb6b 13u 14u);
 mask-image:radial-gradient(ellipse,#000 20%,transparent 73%)}
.rezerwa article img{position:relative;width:186u;transform:rotate(-12deg);filter:drop-shadow(0 11u 6u #040b19);transition:transform .19s}
.rezerwa article:hover img{transform:translateY(-3u) rotate(-8deg)}
.rezerwa article.wyczerpana img{opacity:.54}
.rezerwa .typ{display:flex;flex-direction:column;align-items:flex-start;gap:4u}
.rezerwa .typ .nazwa{font-size:15u;margin:3u 0 6u;color:#fffdf6}
.rezerwa .wybrana .nazwa{color:var(--zloty)}
.rezerwa .typ .rola{font-size:15u;color:#c1d9e8}
.rezerwa .typ .czas{font-size:15u;color:var(--lod);font-weight:650}
.rezerwa .typ .naprawa{color:var(--zloty)}
.ilosc{display:grid;grid-template-columns:35u 41u 35u;grid-template-rows:26u 37u 35u;align-items:center;text-align:center;gap:4u 0}
.ilosc .gotowe{grid-column:span 3;font-size:15u;color:var(--mgla)}
.ilosc button{height:35u;font-size:25u;text-align:center;color:var(--lod);border-bottom:2u solid #baeaff4a;line-height:30u}
.ilosc button:hover:not(:disabled){background-color:#d9ecff1c;color:white}
.ilosc button:disabled{opacity:.35}
.ilosc strong{font-size:23u;font-weight:650}
.ilosc .jedna{grid-column:span 3;font-size:15u;font-weight:650;border:1u solid var(--linia)}
.punkty,.rozkazy{display:flex}
.punkty{gap:4u;margin:9u 0 18u}
.punkty button,.rozkazy button{text-align:center;background-color:#bedfff0c}
.punkty button{flex:1;height:42u;font-size:16u;font-weight:650}
.punkty button:last-child{flex-grow:1.26}
.rezerwa .podsumowanie{height:34u;font-size:16u;margin-bottom:8u}
.wezwij{display:grid;grid-template-columns:1fr 163u;gap:16u}
.wezwij .glowny{font-size:14u;padding-right:24u}
.wezwij .maly{height:61u;font-size:16u}
.skrzydlo{right:calc(var(--x0) + 42u);width:398u}
.skrzydlo .naglowek{height:58u;margin-bottom:9u;font-size:16u}
.skrzydlo .licznik{color:#234c68;font-size:18u;font-weight:700}
.skrzydlo .stan{height:39u;display:flex;gap:15u;align-items:center}
.skrzydlo .stan b{font-size:18u;margin-right:auto}
.skrzydlo .stan span{width:93u;font-size:14u;line-height:24u;text-align:right}
.zdrowie{position:relative;display:block;font-weight:650}
.zdrowie:after{content:"";position:absolute;height:3u;bottom:0;left:0;right:0;
 background:linear-gradient(to right,currentColor var(--ile),#314a60 var(--ile));clip-path:polygon(0 0,100% 0,95% 100%,0 100%)}
.zdrowie.oslona{color:var(--lod)}
.rozkazy{height:29u;gap:3u;margin-bottom:4u}
.rozkazy .wybor{font-size:14u;flex:1;color:#c8dcec}
.rozkazy .wybor[aria-pressed=true]{color:var(--zloty)}
.skrzydlo article{border-top:1u solid var(--linia)}
.wDrodze{margin-top:19u}
.wDrodze .podzial{margin-bottom:10u}
.przylatuje{position:relative;height:34u;display:flex;justify-content:space-between;align-items:center;gap:6u;font-size:15u}
.przylatuje span{font-size:14u;color:var(--lod)}
.skrzydlo .limit{color:var(--zloty);line-height:20u;margin-top:12u;font-size:14u}
.wezwania [hidden]{display:none}
`;

function karta(r,i) {
  const k=OKRETY[r.okret];
  return `<article><img alt="" src="${obraz(k.plik+'-skos')}">
    <div class="typ"><span class="podpis">${k.klasa}</span><span class="nazwa">${napis(k.nazwa)}</span>
      <span class="rola">${r.rola}</span><span class="czas"></span></div>
    <div class="ilosc"><span class="gotowe"></span>
      <button data-akcja="ile" data-nr="${i}" data-krok="-1" aria-label="Odejmij · ${k.nazwa}">−</button>
      <strong></strong><button data-akcja="ile" data-nr="${i}" data-krok="1" aria-label="Dodaj · ${k.nazwa}">+</button>
      <button class="jedna" data-jedna="${i}">Wezwij 1</button></div></article>`;
}
const punkty=[['przy-mnie','Przy mnie'],['skrzydlo','Na skrzydle'],['pod-kursorem','Pod kursorem']];
const rozkazy=[['eskorta','Eskorta'],['atak','Atak'],['powrót','Powrót']];
function sojusznik(i) {
  return `<article hidden><div class="stan"><b></b><span class="zdrowie"></span><span class="zdrowie oslona"></span></div>
    <div class="rozkazy">${rozkazy.map(([id,n])=>`<button class="wybor" data-akcja="rozkaz" data-nr="${i}" data-opcja="${id}">${n}</button>`).join('')}</div></article>`;
}

export function wezwania(ctx,el) {
  const {P,S}=ctx;
  const R=S.Z.rezerwa;
  el.innerHTML=`<canvas class="swiat"></canvas><div class="menu rezerwa">${tytul('Wezwania')}
    <div class="podzial zbiorcze"><span class="podpis"></span><button class="maly" data-akcja="wszystkie"></button></div>
    <div class="karty">${R.map(karta).join('')}</div>
    <div class="podpis">Miejsce przylotu</div>
    <div class="punkty">${punkty.map(([id,n])=>`<button class="wybor" data-akcja="punkt" data-id="${id}">${n}</button>`).join('')}</div>
    <div class="podzial podsumowanie"><b class="wybrane"></b><span class="przylot"></span></div>
    <div class="wezwij">${glowny('wezwij','Wezwij')}<button class="maly" data-akcja="wezwijWszystkie">Wezwij wszystkie</button></div>
  </div>
  <div class="menu skrzydlo"><div class="podzial naglowek">${napis('Skrzydło')}<span class="licznik"></span></div>
    ${Array.from({length:9},(_,i)=>sojusznik(i)).join('')}
    <div class="wDrodze"><div class="podzial"><span class="podpis">W drodze</span><button class="maly" data-akcja="odwolaj">Odwołaj loty</button></div>
    ${R.map(r=>`<div class="przylatuje"><b>${OKRETY[r.okret].nazwa}</b><span></span></div>`).join('')}</div>
    <div class="limit"></div></div>`;
  const q=s=>el.querySelector(s), lista=s=>[...el.querySelectorAll(s)];
  const kontakty=swiat(ctx,q('.swiat'));
  const karty=lista('.karty article'), sojusznicy=lista('.skrzydlo article'), loty=lista('.przylatuje');
  const wybrane=(g,tak)=>g.setAttribute('aria-pressed',String(tak));
  function klatka() {
    if(!S.lot.length) return;
    loty.forEach((g,i)=>{
      const l=S.lot.filter(p=>p.typ===R[i].okret);
      g.hidden=!l.length;
      pisz(g.lastElementChild,l.map(p=>Math.ceil(p.za)+' s').join(' · '));
    });
  }
  return {
    odswiez() {
      karty.forEach((g,i)=>{
        const r=R[i], n=S.gotowe[i], v=S.zaznaczone[i];
        g.classList.toggle('wybrana',v>0);
        g.classList.toggle('wyczerpana',!n);
        pisz(g.querySelector('.gotowe'),`Gotowe ${n}/${r.wszystkie}`);
        pisz(g.querySelector('strong'),String(v));
        const czas=g.querySelector('.czas');
        czas.classList.toggle('naprawa',!!r.za);
        pisz(czas,r.za?`Naprawa · ${Math.floor(r.za/60)} min ${r.za%60} s`:`Przylot · ${r.przylot} s`);
        g.querySelector('[data-krok="-1"]').disabled=v===0;
        g.querySelector('[data-krok="1"]').disabled=v===n;
        g.querySelector('.jedna').disabled=!n;
      });
      pisz(q('.zbiorcze span'),'Rezerwa · '+S.gotoweIle);
      const wszystkie=q('[data-akcja="wszystkie"]');
      pisz(wszystkie,S.gotoweIle&&S.wybraneIle===S.gotoweIle?'Wyczyść wybór':'Zaznacz wszystkie');
      wszystkie.disabled=!S.gotoweIle;
      q('.wezwij .maly').disabled=!S.gotoweIle;
      q('.glowny').disabled=!S.wybraneIle;
      pisz(q('.wybrane'),'Wybrano · '+S.wybraneIle);
      const koniec=Math.max(0,...R.map((r,i)=>S.zaznaczone[i]?r.przylot+(S.zaznaczone[i]-1)*.8:0));
      pisz(q('.przylot'),koniec?'Ostatni przylot za '+naTekst(koniec,Number.isInteger(koniec)?0:1)+' s':'');
      for(const b of lista('.punkty button')) wybrane(b,S.punkt===b.dataset.id);
      sojusznicy.forEach((g,i)=>{
        const o=S.skrzydlo[i];
        g.hidden=!o;
        if(!o) return;
        const typy=S.skrzydlo.filter(p=>p.typ===o.typ);
        pisz(g.querySelector('b'),o.okret.nazwa+(typy.length>1?' · '+(typy.indexOf(o)+1):''));
        for(const [s,n,v] of [['.zdrowie','Kadłub',o.kadlub],['.oslona','Tarcza',o.tarcza]]) {
          const t=g.querySelector(s);
          pisz(t,n+' '+procent(v));
          t.style.setProperty('--ile',procent(v));
        }
        for(const b of g.querySelectorAll('button')) wybrane(b,b.dataset.opcja===o.rozkaz);
      });
      pisz(q('.licznik'),S.skrzydlo.length+' / 9');
      q('.wDrodze').hidden=!S.lot.length;
      const wolne=Math.max(0,9-S.skrzydlo.length-S.lot.length);
      pisz(q('.limit'),S.lot.length?'Wolne miejsca po przylotach · '+wolne:'');
      klatka();
      const {u}=ctx;
      kontakty.odswiez(lista('.menu').map(p=>({
        x:p.offsetLeft/u-16, y:p.offsetTop/u, w:p.offsetWidth/u+16, h:p.offsetHeight/u
      })));
    },
    klatka,
    click(e,b) {
      if(!e.target.closest('.menu')) {
        const p=P.punkt(e), k=kontakty.traf(p.x/ctx.u,p.y/ctx.u);
        if(k) S.akcja('cel',k.nr);
      }
      if(b?.dataset.jedna==null) return;
      const i=Number(b.dataset.jedna), poprzednie=S.zaznaczone.slice();
      // Wspólna scena przyjmuje cały wybór naraz. Zachowujemy resztę na kolejne wezwanie.
      poprzednie.forEach((v,j)=>S.akcja('ile',j,Number(i===j)-v));
      S.akcja('wezwij');
      poprzednie.forEach((v,j)=>{if(v) S.akcja('ile',j,v);});
    }
  };
}
