import { PI, TAU, ogranicz } from './astra-rys.js';

export function ziarno(n) {
  return () => {
    n=(Math.imul(n,1664525)+1013904223)>>>0;
    return n/4294967296;
  };
}
const los=ziarno(3221);
const szum=Float32Array.from({length:65536},()=>los()-.5);
function fala(x,y) {
  const i=Math.floor(x),j=Math.floor(y),a=x-i,b=y-j;
  const n=(i+256*j)&65535;
  return (szum[n]*(1-a)+szum[n+1&65535]*a)*(1-b)+(szum[n+256&65535]*(1-a)+szum[n+257&65535]*a)*b;
}
function teren(x,y) {
  return fala(4*x,4*y)+.55*fala(9*x,9*y)+.29*fala(20*x,20*y)+.18*fala(51*x,51*y)+.14*fala(109*x,109*y);
}
const gaz=['jupiter','saturn','uranus','neptune'];
const pamiec=new Map();

// Kolor skał, chmur i pasów gazu zapisujemy raz. Przy obrocie zmienia się oświetlenie każdej normalnej.
function material(c) {
  const n=192, kanwa=new OffscreenCanvas(n,n), g=kanwa.getContext('2d');
  const buf=g.createImageData(n,n), piksele=buf.data;
  const rgb=c.barwa.slice(1).match(/../g).map(h=>parseInt(h,16));
  const mapa=new Float32Array(n*n*6);
  for(let i=0;i<n*n;i++) {
    const x=(i%n+.5)*2/n-1,y=(Math.floor(i/n)+.5)*2/n-1,z=Math.sqrt(1-x*x-y*y);
    if(!z) continue;
    const a=Math.atan2(x,z), b=Math.asin(y), f=teren(a,b);
    let kolor=rgb,v=1+f*.79;
    if(gaz.includes(c.id)) {
      const t=b+.04*f+.12*x;
      v=1+f*.21+.10*Math.sin(30*t)+.06*Math.sin(53*t)+.11*fala(1,63*t);
      if(c.id==='jupiter'&&Math.hypot((x-.3)*.65,y-.36)<.118) kolor=[175,94,58];
    } else if(c.id==='earth') {
      kolor=f>.05?[91,149,106]:[40,126,207];
      v=1+.45*f;
      if(Math.abs(y)>.88+f*.15||teren(a+18*b*.1,b*3+.07*f)>.26) kolor=[218,245,251];
    } else if(c.id==='venus') v=1+.33*teren(a+.3,b*3+f*.15);
    else if(c.id==='mars'&&Math.abs(y)>.92+.09*f) kolor=[250,228,203];
    if(c.id==='sun') v=1+f*.28;
    mapa.set([x,y,z,kolor[0]*v,kolor[1]*v,kolor[2]*v],i*6);
    piksele[4*i+3]=255;
  }
  return {kanwa,g,n,buf,mapa,piksele,swiatlo:[]};
}
function powierzchnia(c,lx,ly,lz) {
  if(!pamiec.has(c.id)) pamiec.set(c.id,material(c));
  const {kanwa,g,n,buf,mapa,piksele,swiatlo}=pamiec.get(c.id);
  if(swiatlo.length&&(c.id==='sun'||Math.hypot(lx-swiatlo[0],ly-swiatlo[1],lz-swiatlo[2])<.025)) return kanwa;
  swiatlo.splice(0,3,lx,ly,lz);
  for(let i=0;i<n*n;i++) {
    const j=i*6,z=mapa[j+2];
    if(!z) continue;
    const d=mapa[j]*lx+mapa[j+1]*ly+z*lz;
    const moc=c.id==='sun'?.97+z*.27:.15+1.01*Math.sqrt(Math.max(0,d+.1));
    const brzeg=c.id==='sun'?0:(1-z)**3*(.43+.64*Math.max(d,0));
    piksele[4*i]=mapa[j+3]*moc+brzeg*97;
    piksele[4*i+1]=mapa[j+4]*moc+brzeg*169+4;
    piksele[4*i+2]=mapa[j+5]*moc+brzeg*227+13;
  }
  g.putImageData(buf,0,0);
  return kanwa;
}
export function blask(g,x,y,r,kolor) {
  const po=g.createRadialGradient(x,y,0,x,y,r);
  po.addColorStop(0,kolor+'a0');
  po.addColorStop(.26,kolor+'39');
  po.addColorStop(1,kolor+'00');
  g.fillStyle=po;
  g.fillRect(x-r,y-r,2*r,2*r);
}
function obrecz(g,c,r,przod) {
  const [a,b]=c.pierscien;
  g.save();
  g.rotate(c.pion?-1.31:-.29);
  g.scale(1,.27);
  g.strokeStyle=c.barwa;
  g.lineWidth=r*(b-a)/26;
  for(let i=0;i<27;i++) {
    g.globalAlpha=[.35,.68,.85,.58,.76][i%5]*(i===19||i===20?.07:1);
    g.beginPath();
    g.arc(0,0,r*(a+(b-a)*i/27),przod?0:PI,przod?PI:TAU);
    g.stroke();
  }
  g.restore();
}
export function kula(g,c,x,y,r,s) {
  g.save();
  g.translate(x,y);
  const a=s.x-x,b=s.y-y,d=s.z,l=Math.hypot(a,b,d)||1;
  if(c.id==='sun') {
    blask(g,0,0,r*6,'#ff9329');
    blask(g,0,0,r*2.7,'#ffca55');
    g.save();
    g.scale(1,.055);
    blask(g,0,0,r*6,'#ffe9b0');
    g.restore();
  } else blask(g,0,0,r*1.52,c.barwa);
  if(c.pierscien) obrecz(g,c,r,false);
  g.drawImage(powierzchnia(c,a/l,b/l,d/l),-r,-r,r*2,r*2);
  if(c.pierscien) obrecz(g,c,r,true);
  g.restore();
}
export function tloGwiazd(g,w,h) {
  const l=ziarno(54988);
  const t=g.createLinearGradient(0,0,w,h);
  t.addColorStop(0,'#06101c');
  t.addColorStop(.48,'#0c2036');
  t.addColorStop(1,'#020a16');
  g.fillStyle=t;
  g.fillRect(0,0,w,h);
  g.save();
  g.translate(w/2,h/2);
  g.rotate(-.43);
  g.scale(1,.46);
  g.globalAlpha=.35;
  for(let i=0;i<44;i++) blask(g,(l()-.5)*w,(l()-.5)*h,90+l()*450,i%3?'#1e5375':'#4a517e');
  g.restore();
  for(let i=0;i<w*h/500;i++) {
    const x=w*l(),y=h*l(),r=l()**5*1.3+.38;
    if(r>1.63) blask(g,x,y,r*6,'#a9cbea');
    g.globalAlpha=ogranicz(l()*.16+r*.32,0,1);
    g.fillStyle=i%4?'#dceeff':'#ffe6c1';
    g.fillRect(x,y,r,r);
  }
  g.globalAlpha=1;
}
