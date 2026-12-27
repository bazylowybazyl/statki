// Położenie stref oddziaływania z interpolowanych wylotów Atlasa. Dwa
// skupiska MAIN i sześć dysz sterujących. Punkt trafienia pozostaje na
// planecie również wtedy, gdy po podniesieniu kadłuba struga już go nie sięga.
import { Vector3, Vector4 } from 'three/webgpu';
import { geografia } from '../../game/planeta21/uklad.js';
import { probka } from '../../game/planeta21/pole.js';
import { czyWoda } from '../../okrety-szkielet/przyziemienie.js';

const sat = x => Math.min(1,Math.max(0,x));
const poleStrug = () => Array.from({length:8}, () => new Vector4(0,0,0,0));

export function naciskDysz(k, pole, rozstaw=null) {
  const miejsca=poleStrug(), rodzaj=poleStrug(), cele=poleStrug(), trafienia=poleStrug();
  // rodzaj.y obejmuje również suchą skałę. Na wydmach strumień porywa tylko luźny osad.
  const piasek=new Float32Array(8);
  const geo={}, gr={}, p=new Vector3(), v=new Vector3(), os=new Vector3(), poczatek=new Vector3();
  let t=0, zespol=null;
  // `bezWody`: rozbryzg kadłuba na wodzie rysuje plusk (`pluski.js`). Dysze, dym i ląd zostają tutaj.
  // `pole`: wykop i wyrzut ziemi liczy rdzeń (`src/3d/osrodek/`), obłok pierwszego uderzenia byłby drugi raz.
  const ustawienia={bezWody:false, pole:false};

  function wysokosc(p) {
    const r=geografia(p.x,p.y,p.z,geo);
    probka(pole,geo.lon,geo.lat,gr);
    return r-k.R-gr.h;
  }

  function dodaj(n, moc, id) {
    if (moc<0.015 || n.plyta>=0 && zespol.okret.stan.stan[n.plyta]!==0) return;
    v.fromArray(n.os);
    const pion=-v.dot(os);
    if (pion<0.21) return;
    p.fromArray(n.wylot).add(poczatek);
    const zasieg=Math.min(1080,n.r*57);
    const h=wysokosc(p);
    if (h>zasieg*pion || h < (czyWoda(gr)?-94:-15)) return;
    // Drugie przecięcie poprawia miejsce na stoku przy skośnym strumieniu.
    let dl=Math.max(0,h/pion);
    p.addScaledVector(v,dl);
    const korekta=wysokosc(p)/pion;
    dl=Math.max(0,dl+korekta);
    if (dl>=zasieg) return;
    p.addScaledVector(v,korekta);
    const sila=Math.sqrt(moc)*pion*sat(1-(dl/zasieg)**2) / (1 + (dl/(20*n.r))**2);
    const cel=cele[id], suma=cel.w+sila;
    // Dysze główne jednej burty mieszamy w środku nacisku.
    const u=sila/suma;
    const luzny=czyWoda(gr)?0:gr.piasek*(1-Math.max(gr.snieg,gr.kra,gr.lodowiec));
    piasek[id]+=(luzny-piasek[id])*u;
    cel.x+=(p.x-cel.x)*u; cel.y+=(p.y-cel.y)*u; cel.z+=(p.z-cel.z)*u; cel.w=suma;
    rodzaj[id].set(Number(czyWoda(gr)), Math.max(gr.piasek,gr.susza), Math.max(gr.snieg,gr.kra), n.r);
  }

  // Na ziemi strugi cichną. Przez chwilę materiał odrzucają ślizgające
  // się stopy lub burta. Do śladu zapisujemy pozycję w ramie planety.
  function dobieg(s,rama) {
    const naWodzie=Number(s.woda);
    const v=sat((s.v-0.8)/(naWodzie?41:26));
    const sila=Math.max(v, s.udar);
    if (!(sila>0.02) || (!naWodzie && !rozstaw) || naWodzie && ustawienia.bezWody) return;
    for(let i=0;i<4;i++) {
      if (naWodzie) {
        p.set(i<2 ? -382 : 320, i%2 ? 152 : -152, -72);
      } else {
        const d=i===0?s.noga0:i===1?s.noga1:i===2?s.noga2:s.noga3;
        p.set(rozstaw[i*3],rozstaw[i*3+1],rozstaw[i*3+2]*s.podwozie-d);
      }
      p.applyMatrix4(rama).add(poczatek);
      const h=wysokosc(p);
      if (Math.abs(h)>(naWodzie?114:18)) continue;
      p.addScaledVector(os,-h);
      cele[i].set(p.x,p.y,p.z,sila*0.78);
      // Przy ruchu po powierzchni rozbryzg jest niższy niż w strudze.
      rodzaj[i].set(naWodzie,s.piasek,s.snieg,naWodzie?0.68:0.31);
    }
  }

  function pozar(i, x, y, z, rama, moc, cieplo, r, para) {
    p.set(x,y,z).applyMatrix4(rama).add(poczatek);
    const h=wysokosc(p);
    if (h<1) p.addScaledVector(os,1-h);
    cele[i].set(p.x,p.y,p.z,moc);
    // Ujemny znacznik rozróżnia gorące źródło i dyszę o dodatnim promieniu.
    // Materiał siatki gruntu nie może z niego robić kolejnego wgłębienia.
    rodzaj[i].set(para,cieplo,r,-1);
  }

  function ustaw(s, dysze, doTeren, u, czas, rama) {
    const dt=Math.max(0,Math.min(0.25,czas-t));
    t=czas;
    if (zespol !== dysze) {
      if (zespol) zespol.przyGruncie=false;
      zespol=dysze;
      for (let i=0;i<8;i++) trafienia[i].w=0;
    }
    const blisko=!!(s && dysze && s.nad < 2200 && !s.rozbity);
    const gotowe=blisko && dysze.przyGruncie;
    if (dysze) dysze.przyGruncie=blisko;
    for (let i=0;i<8;i++) cele[i].w=piasek[i]=0;
    if (gotowe && !s.naGruncie) {
      poczatek.set(u.X-k.x,u.Y+k.y,0);
      const b=dysze.okret.model.bodies[0].pos;
      os.set(b.x,b.y,b.z).add(poczatek).normalize();
      if (!dysze.zasilanie || dysze.zasilanie.sterowanie) {
        let j=0;
        for (let i=0;i<dysze.lista.length && j<6;i++) {
          const n=dysze.lista[i];
          if (n.grupa==='dol') dodaj(n,Math.max(n.stan.power,n.ster*0.85),j++);
        }
      }
      for (let i=0;i<dysze.glowne.length;i++) {
        const n=dysze.glowne[i];
        dodaj(n,Math.max(0,n.stan.power-0.085),n.p[1]>0?6:7);
      }
    }
    if (s?.naGruncie && rama && (s.v>0.8 || s.udar>0.02)) {
      poczatek.set(u.X-k.x,u.Y+k.y,0);
      os.setFromMatrixPosition(rama).add(poczatek).normalize();
      dobieg(s,rama);
    }
    // Udar pochodzi z pierwszego punktu styku szkieletu, a nie środka
    // okrętu. Krótki impuls w osiach planety, również po utracie napędu.
    const wodaPluska=ustawienia.bezWody && !!s?.kontaktWoda;
    if (s?.rozbity && s.czasWraku<1.6 && !wodaPluska && !ustawienia.pole) {
      const energia=sat(Math.sqrt(s.uderzenie*s.uderzenie+0.27*s.poslizg*s.poslizg)/178);
      const impuls=Math.sqrt(energia)*(1-s.czasWraku/1.6);
      cele[7].set(s.kontaktX,s.kontaktY,s.kontaktZ,impuls);
      rodzaj[7].set(Number(s.kontaktWoda),s.piasek,s.snieg,64+energia*94);
    }
    if (rama && s?.rozbity && s.nad < 3100 && s.czasWraku<80) {
      const t=s.czasWraku;
      const sila=sat((Math.sqrt(s.uderzenie*s.uderzenie+0.27*s.poslizg*s.poslizg)-24)/168);
      const para=Number(s.kontaktWoda);
      const dym=sila*sat((t-0.18)*1.3)*sat((80-t)/46)*(para?sat((19-t)/15):1);
      const zar=sat((44-t)/29);
      if (dym>0.008 || para && t<24) {
        poczatek.set(u.X-k.x,u.Y+k.y,0);
        os.set(s.kontaktX,s.kontaktY,s.kontaktZ).normalize();
        // Po pierwszym rozprysku na dziobie także śródokręcie i rufa
        // kolejno przecinają powierzchnię wody. Używają wolnych stref dysz.
        if (para && t<24 && s.vz<-1 && !wodaPluska) {
          for(let i=4; i<=6; i++) {
            p.set(350-(i-4)*434,i===5?125:-95,-68).applyMatrix4(rama).add(poczatek);
            const h=wysokosc(p);
            if (Math.abs(h)>148 || !czyWoda(gr)) continue;
            const moc=sat(-s.vz/44)*sat(1-(h/148)**2);
            p.addScaledVector(os,-h);
            cele[i].set(p.x,p.y,p.z,moc);
            rodzaj[i].set(1,0,0,85);
          }
        }
      }
      if (dym>0.008) {
        pozar(0,-312,126,56,rama,dym,zar,1,para);
        pozar(1,-224,-148,78,rama,dym*0.76,zar*0.91,0.79,para);
        pozar(2,202,-54,65,rama,dym*0.61,zar*0.82,0.64,para);
        cele[3].set(s.kontaktX,s.kontaktY,s.kontaktZ,dym*0.69);
        rodzaj[3].set(para,zar*0.81,0.74,-1);
      }
    }
    let moc=0;
    for (let i=0;i<8;i++) {
      const punkt=trafienia[i], cel=cele[i], miejsce=miejsca[i];
      if (!s || s.nad>3100) punkt.w=0;
      else {
        const celMocy=sat(cel.w);
        punkt.w+=(celMocy-punkt.w)*(1-Math.exp(-dt*(celMocy>punkt.w?14:rodzaj[i].x?2.45:3.2)));
      }
      miejsce.w=0;
      if (punkt.w<0.008) {
        if (cel.w===0) punkt.w=0;
        continue;
      }
      if (cel.w>0) { punkt.x=cel.x; punkt.y=cel.y; punkt.z=cel.z; }
      p.set(punkt.x, punkt.y, punkt.z).applyMatrix4(doTeren);
      miejsce.set(p.x,p.y,p.z,rodzaj[i].w<1?0:punkt.w);
      moc=Math.max(moc,punkt.w);
    }
    return moc;
  }
  return { miejsca, rodzaj, trafienia, cele, piasek, ustaw, ustawienia };
}
