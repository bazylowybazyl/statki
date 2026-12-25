import { obraz, naTekst } from '../dane.js';
import { napis } from '../kroj.js';
import { glowny, tytul } from './astra-menu.js';
import { pisz, procent } from './astra-rys.js';

export const cssDok=`
.uzbrojenie{background:radial-gradient(ellipse at 42% 48%,#446080 0,#223952 28%,#112439 54%,#050e1d 86%);isolation:isolate}
.uzbrojenie:before{content:"";position:absolute;inset:0;opacity:.34;
 background:repeating-linear-gradient(90deg,transparent 0 157u,#030f20 157u 160u,#bacdd644 160u 161u),
 repeating-linear-gradient(0deg,#18233933 0 87u,#091629 87u 88u,#acbcd233 88u 89u)}
.hala{position:absolute;left:var(--x0);right:calc(var(--x0) + 494u);top:50%;height:970u;transform:translateY(-50%)}
.hala:before,.hala:after{content:"";position:absolute;left:5%;right:5%;top:144u;height:36u;opacity:.74;
 background:linear-gradient(90deg,#f9e4aa 0%,#d1ba86 21%,#93e4ee 43%,#7db7c7 97%);
 clip-path:polygon(0 0,68% 0,69% 13%,14% 13%,17% 38%,91% 38%,92% 45%,18% 45%,21% 67%,99% 67%,100% 72%,20% 72%,12% 13%,0 13%)}
.hala:after{top:auto;bottom:144u;transform:scaleY(-1)}
.tytulOkretu{position:absolute;left:5%;top:54u;display:flex;align-items:baseline;gap:26u;color:#fffdf1;font-size:36u}
.tytulOkretu small{font-size:20u;color:#c3dfec}
.hala .rysunek{position:absolute;top:50%;left:50%;width:95%;transform:translate(-50%,-50%);aspect-ratio:1600/637}
.rysunek img{width:100%;height:100%;display:block;filter:drop-shadow(0 26u 14u #020818b8) drop-shadow(0 0 18u #b2ecff4d)}
.hala .wymiar{position:absolute;bottom:64u;left:5%;right:5%;display:flex;align-items:center;gap:25u;font-size:19u;color:var(--mgla)}
.wymiar:before,.wymiar:after{content:"";flex:1;background:linear-gradient(#c0e0ff88,#c0e0ff88) center/100% 1u no-repeat;height:15u;border-left:2u solid #c0e0ff88}
.wymiar:after{transform:rotate(180deg)}
.gr1{--gr:#79eaff}.gr2{--gr:#ffcf64}.gr3{--gr:#ff996c}.gr4{--gr:#d3afff}
.ikonaG{display:block;width:24u;height:24u;color:var(--gr);flex:none}
.gniazdo{position:absolute;translate:-50% -50%;width:22u;height:22u;border-radius:50%;z-index:1}
.gniazdo.gr2{width:32u;height:32u}
.gniazdo.gr4{width:19u;height:19u}
.gniazdo .ikonaG{width:100%;height:100%;filter:drop-shadow(0 1u 1u #021022)}
.gniazdo.cala:after,.gniazdo[aria-pressed=true]:after,.gniazdo.robione:after{content:"";position:absolute;inset:-3u;border:2u solid var(--gr);
 border-radius:50%;box-shadow:0 0 8u #0c1935,inset 0 0 3u #031121;pointer-events:none}
.gniazdo[aria-pressed=true],.gniazdo.robione,.gniazdo:hover:not(:disabled){z-index:3;transform:scale(1.38)}
.gniazdo[aria-pressed=true]:after{border-color:white}
.gniazdo.robione:after{border:0;inset:-6u;background:conic-gradient(white var(--ile),#051a34b8 var(--ile));mask-image:radial-gradient(closest-side,transparent 68%,black 71%);box-shadow:none}
.dok{position:absolute;width:448u;height:944u;right:calc(var(--x0) + 31u);top:calc(50% - 453u);padding:11u 22u 21u 26u}
.dok .tytul{font-size:19u}
.grupy{display:grid;grid-template-columns:1fr 1fr;gap:4u;margin:7u 0 18u}
.grupy button{display:grid;grid-template-columns:38u 1fr;grid-template-rows:24u 21u;align-items:center;column-gap:8u;padding:4u 4u 5u 7u;
 height:54u;background-color:#c4e7ff0b;font-size:15u;font-weight:650;white-space:nowrap}
.grupy .klawisz{display:flex;align-items:center;justify-content:center;grid-row:span 2;color:white;font-size:22u}
.grupy [aria-pressed=true] .klawisz{color:var(--zloty)}
.grupy .gr4 .klawisz{font-size:12u;letter-spacing:0.4u}
.grupy small{display:flex;align-items:center;gap:5u;color:var(--gr);font-size:14u;font-weight:600}
.grupy .ikonaG{height:19u;width:19u}
.zakres{height:36u;display:flex;align-items:center;justify-content:space-between;font-size:16u}
.zakres .maly{font-size:14u;height:32u}
.dok .obecna{color:var(--mgla);display:flex;align-items:center;justify-content:space-between;font-size:15u;margin:6u 0 14u}
.dok .obecna b{color:var(--zloty)}
.dok .kolumny,.dok .wariant{display:grid;grid-template-columns:151u 1fr 1fr 1fr;align-items:center;text-align:right;padding:0 8u 0 12u;gap:3u}
.dok .kolumny{height:36u;font-size:13u;color:var(--mgla);border-bottom:1u solid var(--linia)}
.dok .kolumny span:first-child,.wariant .bronDoku{text-align:left}
.dok .listaBroni{height:324u}
.dok .wariant{height:64u;width:100%;border-bottom:1u solid var(--linia)}
.wariant b,.wariant small{display:block}
.wariant b{font-size:17u;font-weight:650}
.wariant small{font-size:14u;margin-top:3u;font-weight:600;color:var(--mgla)}
.wariant .bronDoku b{font-size:15u}
.dok .plus{color:#81efff}
.dok .minus{color:#ffd179}
.wariant .plus,.wariant .minus{white-space:nowrap;font-weight:700}
.bilans{border-top:1u solid var(--linia);padding-top:12u}
.bilans .wiersz{display:grid;grid-template-columns:1fr 98u 28u 98u;align-items:center;height:30u;font-size:16u;text-align:right}
.bilans .wiersz span:first-child{text-align:left}
.bilans .wiersz span:nth-child(3){color:#9baec1}
.bilans .wiersz.podpis{font-size:13u;margin-bottom:3u}
.bilans b{color:white}
.dok .koszt{position:absolute;bottom:103u;left:26u;right:22u;font-size:16u;display:flex;align-items:center;justify-content:space-between;gap:4u}
.dok .koszt b{font-size:18u;color:var(--zloty)}
.dok .glowny{position:absolute;bottom:24u;width:398u}
`;

const symbole=['','M8 15V7M12 16V5M16 15V7M7 17h10','M5 15l4-7h6l4 7zM10 8V4M14 8V4M8 18h8','M6 13l6-8 6 8M7 18l5-6 5 6','M6 12h12M12 6v12'];
function znak(id,gora=true) {
  return `<svg class="ikonaG" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linejoin="round"><circle cx="12" cy="12" r="11" fill="#05172c" stroke="#041022"/><circle cx="12" cy="12" r="10" ${gora?'':'stroke-dasharray="4.3 2"'}/><path d="${symbole[id]}"/></svg>`;
}
const parametry=[['zasieg','Zasięg','km'],['sila','Siła','obr./s'],['moc','Pobór','MW']];
const liczba=n=>naTekst(n,Math.abs(n-Math.round(n))>.0001?1:0);
function ocena(k,d) {
  const lepiej=k==='moc'?d<0:d>0;
  return [lepiej?'plus':'minus',d>0?'↑':'↓'];   // strzałka mówi, w którą stronę idzie liczba, barwa, czy to dobrze
}
function wyborGrupy(S,g) {
  const k=S.bronie.find(b=>b?.grupa===g.id)?.k;
  return `<button class="wybor gr${g.id}" data-akcja="grupa" data-nr="${g.id}">
    <b class="klawisz" aria-label="${k?'Klawisz '+k:'Automatyczna'}">${k?napis(k):'AUTO'}</b>
    <span>${g.nazwa}</span><small>${znak(g.id)} Gniazda · ${g.ile}</small></button>`;
}
function wiersz(b,teraz) {
  const sztuki=teraz.filter(q=>q.id===b.id).length;
  return `<button class="wybor wariant" data-akcja="nowa" data-id="${b.id}">
    <span class="bronDoku"><b>${b.nazwa}</b><small>${sztuki?'Na pokładzie × '+sztuki:naTekst(b.cena)+' kr / szt.'}</small></span>
    ${parametry.map(([k])=>{
      const srednia=teraz.reduce((a,q)=>a+q[k],0)/teraz.length;
      const d=Math.round((b[k]-srednia)*10)/10;
      const [kolor,strzalka]=d?ocena(k,d):['',''];
      return `<span><b>${liczba(b[k])}</b><small class="${kolor}">${d===0?'–':strzalka+' '+(d>0?'+':'')+liczba(d)}</small></span>`;
    }).join('')}</button>`;
}

export function uzbrojenie({S},el) {
  el.innerHTML=`<div class="hala">
    <div class="tytulOkretu">${napis(S.gracz.nazwa)}<small>${S.gracz.klasa} · ${S.Z.wDomu}</small></div>
    <div class="rysunek"><img src="${obraz(S.gracz.plik+'-gora')}" alt="${S.gracz.nazwa}">
      ${S.gniazda.map(g=>`<button data-akcja="gniazdo" data-nr="${g.i}" class="gniazdo gr${g.grupa}"
        style="left:${g.x*100}%;top:${g.y*100}%">${znak(g.grupa,g.gora)}</button>`).join('')}</div>
    <div class="wymiar">${naTekst(S.gracz.m)} m</div></div>
    <div class="menu dok">${tytul('Uzbrojenie')}
      <div class="grupy">${S.grupy.map(g=>wyborGrupy(S,g)).join('')}</div>
      <div class="zakres"><b></b><button class="maly" data-akcja="grupa">Cała grupa</button></div>
      <div class="obecna"><span></span><b></b></div>
      <div class="kolumny"><span>Broń</span>${parametry.map(([,n,j])=>`<span>${n}<br>${j}</span>`).join('')}</div>
      <div class="listaBroni"></div>
      <div class="bilans"><div class="wiersz podpis"><span>Cały okręt</span><span>Przed</span><span></span><span>Po</span></div>
      ${parametry.map(([,n,j])=>`<div class="wiersz wynik"><span>${n} · ${j}</span><span></span><span>→</span><b></b></div>`).join('')}</div>
      <div class="koszt"><span></span><b></b><span></span></div>${glowny('zamien','Zamień')}
    </div>`;
  const q=s=>el.querySelector(s), lista=s=>[...el.querySelectorAll(s)];
  const miejsca=lista('.gniazdo'), wyniki=lista('.wynik'), koszt=q('.koszt'), gl=q('.glowny');
  let podpis='',robione=null, wTrakcie=false, poczatek=null;
  function klatka() {
    const w=S.wymiana;
    if(!w) return;
    const t=w.t/w.razem;
    gl.querySelector('.postep').style.transform='scaleX('+t+')';
    if(robione) robione.style.setProperty('--ile',procent(t*w.lista.length-w.gotowe));
    pisz(koszt.lastElementChild,procent(t));
  }
  return {
    odswiez() {
      const w=S.wymiana, grupa=S.grupaDoku(), gniazdo=S.gniazda[S.gniazdo];
      // Do końca montażu zachowujemy w kolumnie „Przed” bilans z chwili zlecenia.
      if(!w) poczatek=null;
      else if(poczatek?.w!==w) poczatek={w,bilans:S.bilans(),bronie:S.gniazda.map(g=>g.bron)};
      const wybrane=gniazdo?[gniazdo]:S.gniazda.filter(g=>g.grupa===S.grupa);
      const teraz=wybrane.map(g=>S.bron(poczatek?.bronie[g.i]??g.bron));
      const biezace=w?.lista[w.gotowe];
      robione=miejsca[biezace];
      for(const g of S.gniazda) {
        const b=miejsca[g.i];
        b.setAttribute('aria-pressed',String(g.i===S.gniazdo));
        b.classList.toggle('cala',!gniazdo&&S.grupa===g.grupa&&!w);
        b.classList.toggle('robione',g.i===biezace);
        b.title=`Gniazdo ${g.i+1} · ${g.gora?'pokład':'dno'} · ${S.bron(g.bron).nazwa}`;
        b.disabled=!!w;
      }
      for(const b of lista('.grupy button')) {
        b.setAttribute('aria-pressed',String(Number(b.dataset.nr)===S.grupa));
        b.disabled=!!w;
      }
      const cala=q('.zakres button');
      cala.dataset.nr=S.grupa;
      cala.disabled=!gniazdo||!!w;
      pisz(q('.zakres b'),gniazdo?`Gniazdo ${gniazdo.i+1} · ${gniazdo.gora?'pokład':'dno'}`:'Wszystkie gniazda · '+wybrane.length);
      const rozne=new Set(teraz.map(b=>b.id)).size>1, k=S.bronie.find(b=>b?.grupa===S.grupa);
      pisz(q('.obecna span'),rozne?'Różnice względem średniej':'Teraz · '+teraz[0].nazwa);
      pisz(q('.obecna b'),k?'Klawisz '+k.k:'Automatyczna');
      const nowy=S.grupa+'-'+teraz.map(b=>b.id).join('/');
      if(nowy!==podpis) {
        podpis=nowy;
        q('.listaBroni').innerHTML=grupa.bronie.map(b=>wiersz(b,teraz)).join('');
      }
      for(const b of lista('.wariant')) {
        b.setAttribute('aria-pressed',String(b.dataset.id===S.nowa));
        b.disabled=!!w;
      }
      const przed=poczatek?.bilans??S.bilans(),po=S.bilans(true);
      wyniki.forEach((g,i)=>{
        const [p]=parametry[i];
        pisz(g.children[1],liczba(przed[p]));
        const d=po[p]-przed[p], [kolor,strzalka]=d?ocena(p,d):['',''];
        g.lastElementChild.className=kolor;
        pisz(g.lastElementChild,(strzalka?strzalka+' ':'')+liczba(po[p]));
      });
      if(wTrakcie!==!!w) {
        wTrakcie=!!w;
        q('.etykieta').innerHTML=napis(w?'Wymiana':'Zamień');
      }
      gl.disabled=!!w||!S.doZamiany.length;
      if(w) {
        pisz(koszt.firstElementChild,biezace==null?'Ukończono':'Gniazdo '+(biezace+1));
        pisz(koszt.children[1],w.gotowe+' / '+w.lista.length);
      } else {
        pisz(koszt.firstElementChild,'Do wymiany · '+S.doZamiany.length);
        pisz(koszt.children[1],naTekst(S.cena)+' kr');
        pisz(koszt.lastElementChild,naTekst(S.czasWymiany)+' s');
        gl.querySelector('.postep').style.transform='scaleX(0)';
      }
      klatka();
    },
    klatka
  };
}
