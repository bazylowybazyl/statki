// Szyby oranżerii ringu Terra Novy (`Ogrod-Szklo`, `Peron-Szklo`) na wspólnym przepisie szkła gry (reguła `szklo`).
// Budynek dokłada do przepisu dwie rzeczy: co widać w odbiciu poza niebem (ciepłe arkady kanału) i konstrukcję
// (krokwie, rygle, portale), którą rysuje na płaszczyźnie tafli — bez dodatkowej geometrii.
import * as T from 'three/webgpu';
import { Fn, attribute, cross, dot, clamp, cos, float, floor, fract, fwidth, max, mix, normalGeometry, normalize, positionGeometry, sin,
  smoothstep, step, vec2, vec3, vec4 } from 'three/tsl';
import { luminancjaWidocznosci, pozycjaWzglOka } from '../slonce/cienCial.js';
import { widocznoscMiasta } from './cienTarasu21.js';
import { materialSzkla } from '../szklo/szkloTSL.js';
import { RODZAJE_SZKLA } from '../szklo/rodzaje.js';
import { pasekTN } from './cienDzielnicy.js';

const los=(a,b)=>fract(sin(dot(vec2(a,b),vec2(17.81,31.29))).mul(5143.15));

/** `L` — węzeł kierunku ku Słońcu; instancje w osiach miasta (`miejsceTN`, `osTN`, `pionTN`). */
export function szkloOranzerii(L) {
  const R=RODZAJE_SZKLA.galeria;
  const a=attribute('miejsceTN','vec4'), b=attribute('osTN','vec4'), c=attribute('pionTN','vec4');
  const X=b.xyz, Z=c.xyz, Y=cross(Z,X), p=positionGeometry, n=normalGeometry;
  // każda tafla siedzi w ramie odrobinę inaczej — odblask Słońca łamie się na szybach, zamiast iść jedną smugą
  const kol=floor(p.x.div(5.057)), rzad=floor(p.z.add(p.y.mul(.176)).div(5.08));
  const N=Fn(()=>{
    const g=vec3(0).toVar(); g.assign(X.mul(n.x).add(Y.mul(n.y)).add(Z.mul(n.z)));
    return normalize(g.add(X.mul(los(kol,rzad).sub(.5).mul(2*R.tafla))).add(Z.mul(los(rzad.add(7),kol).sub(.5).mul(2*R.tafla))));
  })();
  const mat=materialSzkla({ nazwa:'Terra Nova / szyby oranżerii', L, N, P:pozycjaWzglOka(), odcien:R.odcien, przydymienie:R.przydymienie,
    sila:R.sila, sufit:R.sufit, chropowatosc:R.chropowatosc,
    otoczenie:(odb,poz)=>{
      const v=float(0).toVar(), u=float(0).toVar(); v.assign(dot(odb,Z)); u.assign(dot(odb,X).mul(270).add(p.x));
      const arkady=smoothstep(-.77,.04,v).mul(smoothstep(.04,.31,v).oneMinus());
      // pierzeje naprzeciwko: piętra i okna, część zgaszona; odbicie przeskakuje na każdej tafli (inne pochylenie w ramie)
      const pietro=float(0).toVar(), okno=float(0).toVar(); pietro.assign(v.mul(300).add(p.z).div(6.5)); okno.assign(u.mul(1.6).div(8));
      const szum=los(floor(okno),floor(pietro)), drobno=clamp(max(fwidth(okno),fwidth(pietro)).mul(1.8),0,1);
      const pali=mix(step(.42,szum),float(.58),drobno), chlod=mix(step(.86,szum),float(.14),drobno);
      // brzegi okien miękkie: szkło w ramie nie jest lustrem, ostre kwadraty czytają się jak naklejki
      const szyba=mix(smoothstep(-.35,.75,cos(okno.sub(.5).mul(6.2832))).mul(smoothstep(-.2,.8,cos(pietro.sub(.5).mul(6.2832)))),float(.2),drobno);
      const sciana=smoothstep(-.02,.05,v).mul(smoothstep(.5,.78,v).oneMinus());
      const dzien=luminancjaWidocznosci(widocznoscMiasta(poz));
      const pierzeja=mix(vec3(1.25,.80,.42),vec3(.62,.86,1.02),chlod).mul(szyba.mul(pali)).add(vec3(.055,.06,.07)).add(vec3(.30,.27,.23).mul(dzien));
      return vec3(1,.477,.136).mul(arkady).mul(pasekTN(v.mul(125).add(p.z),38,2.1).mul(.9).add(pasekTN(u,49,9.3).mul(.5)).add(.12))
        .add(pierzeja.mul(sciana));
    } });
  const szyba=mat.fragmentNode;
  mat.fragmentNode=Fn(()=>{
    const s=vec4(0).toVar(); s.assign(szyba);
    const krokwie=max(pasekTN(p.z.add(p.y.mul(.176)),5.08,.136),pasekTN(p.x,5.057,.173));
    const rama=float(0).toVar(); rama.assign(max(pasekTN(p.x,20.23,.52),krokwie));
    const zloty=pasekTN(p.x.add(.21),20.23,.156);
    const slonce=luminancjaWidocznosci(widocznoscMiasta(pozycjaWzglOka()));
    const metal=mix(vec3(.043,.037,.021),vec3(.418,.257,.111),zloty).mul(slonce.mul(.45).add(.55));
    return vec4(mix(s.rgb,metal,rama),mix(s.a,float(1),rama));
  })();
  mat.positionNode=Fn(()=>a.xyz.add(X.mul(p.x)).add(Y.mul(p.y)).add(Z.mul(p.z)))();
  mat.side=T.FrontSide;   // poszycie jest zamkniętą bryłą: druga strona liczyłaby każdą taflę podwójnie
  return mat;
}
