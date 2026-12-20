// Wszystkie pozycje lokalne w L. Macierz widoku modelu zawiera już przeniesienie
// początku, obrót od ziarna i skalę. Żaden shader nie odczytuje czasu systemowego.
import { CustomBlending, NodeMaterial, OneFactor, OneMinusSrcAlphaFactor, Vector3, Vector4 } from 'three/webgpu';
import {
  Fn, If, abs, atan, attribute, cameraProjectionMatrix, clamp, cos, dot, exp, float,
  length, max, mix, modelViewMatrix, normalView, positionGeometry,
  sin, smoothstep, texture, texture3D, uniform, varyingProperty, vec2, vec3, vec4
} from 'three/tsl';
import { blendAddytywnePremul } from '../../tsl/mieszanie.js';
import { ZASIEG } from './blask.js';

function material(nazwa, dodaj = false) {
  const m = new NodeMaterial();
  m.name = 'Astra / ' + nazwa;
  m.transparent = true;
  m.depthWrite = false;
  m.lights = m.fog = false;
  if (dodaj) return blendAddytywnePremul(m);
  // Przepuszczalność pyłu i emisja żaru są niezależne.
  m.blending = CustomBlending;
  m.blendSrc = OneFactor;
  m.blendDst = OneMinusSrcAlphaFactor;
  return m;
}

const rzut = p => cameraProjectionMatrix.mul(p);
const widok = p => modelViewMatrix.mul(vec4(p, 1));
const skala = () => length(modelViewMatrix.element(0).xyz);
const kwad = (p, xy) => rzut(p.add(vec4(xy.mul(skala()), 0, 0)));
const gauss = x => exp(x.mul(x).negate());
const nasyc = x => clamp(x, 0, 1);
const probka = (pole, p) => texture3D(pole, p).level(0).r;

// Zasięg jest przestrzenny. Zjawiska optyczne (dysk rozproszenia, brzeg fali i flara)
// leżą w płaszczyźnie obrazu źródła, tak samo przy widoku wzdłuż i w poprzek osi okrętu.
function luna(u, mapa) {
  const m = material('rozproszenie światła', true);
  m.depthTest = false;
  const xy = varyingProperty('vec2', 'astraXY');
  m.vertexNode = Fn(() => {
    xy.assign(positionGeometry.xy.mul(ZASIEG).mul(vec2(u.ksztalt, 1)));
    return kwad(widok(vec3(0)), xy);
  })();
  m.fragmentNode = Fn(() => {
    const promien = length(vec2(xy.x.div(u.ksztalt), xy.y));
    const swiatlo = texture(mapa, vec2(promien.div(ZASIEG), u.wiersz)).level(0).rgb.toVar();
    // Rozproszony poziomy blask obiektywu utrzymuje się dłużej niż niebieska kreska.
    // Jego wartość jest stała na całym plateau. Krawędź łuny nie kończy się na brzegu kwadu.
    const pas = gauss(xy.y.mul(1.54)).mul(gauss(xy.x.mul(.36))).mul(u.pas);
    swiatlo.addAssign(vec3(.24,.38,.72).mul(pas));
    If(u.t.lessThan(.43), () => {
      const r = length(xy).toVar();
      const f = u.fala;
      const d = r.sub(f.x).mul(f.y).toVar();
      const kolor = mix(u.barwa, vec3(1,.94,.71), f.w);
      const grzbiet = gauss(d).add(gauss(d.mul(.46)).mul(.13));
      swiatlo.mulAssign(mix(1, .32, smoothstep(f.x, f.x.add(.67), r).mul(smoothstep(.19,.41,u.t).oneMinus())));
      swiatlo.addAssign(kolor.mul(grzbiet).mul(f.z));
      swiatlo.addAssign(u.barwa.mul(.035).mul(f.z).mul(smoothstep(-2, .5, d).oneMinus()));
      // Nierówne, krótkie igły w chwili zapłonu.
      const k = atan(xy.y, xy.x.add(.00001)).add(u.ziarno).toVar();
      const groty = sin(k.mul(13).add(sin(k.mul(9)).mul(1.7))).mul(.5).add(.5);
      const dl = groty.mul(groty).mul(.30).add(.05);
      swiatlo.addAssign(u.goracy.mul(gauss(r.div(dl))).mul(2.1).mul(smoothstep(.02,.17,u.t).oneMinus()));
    });
    return vec4(swiatlo, nasyc(max(swiatlo.r, swiatlo.g)));
  })();
  return m;
}

function smuga(u) {
  const m = material('smuga obiektywu', true);
  m.depthTest = false;
  const xy = varyingProperty('vec2', 'astraFlara');
  m.vertexNode = Fn(() => {
    const p = widok(vec3(0)).toVar();
    // Cała szerokość kadru również w 32:9. Zasięg w pionie razem ze źródłem.
    const zasieg = p.z.negate().div(cameraProjectionMatrix.element(0).x).mul(2).add(abs(p.x));
    xy.assign(positionGeometry.xy.mul(vec2(zasieg.div(skala()), .22)));
    return kwad(p, xy);
  })();
  m.fragmentNode = Fn(() => {
    const rdzen = gauss(xy.y.mul(76)).mul(.15).add(gauss(xy.y.mul(19)).mul(.085));
    const spadek = float(1).div(abs(xy.x).mul(.45).add(1));
    const rgb = vec3(.24,.48,1).mul(rdzen).mul(spadek).mul(smoothstep(.24,.65,u.t).oneMinus());
    return vec4(rgb, rgb.b);
  })();
  return m;
}

function chmura(u, pole) {
  const m = material('front plazmy');
  const p = varyingProperty('vec3','astraPole');
  const zar = varyingProperty('float','astraZar');
  const dystans = varyingProperty('float','astraDystans');
  m.vertexNode = Fn(() => {
    zar.assign(attribute('zar','float'));
    p.assign(positionGeometry);
    // Fale toczą się po występach. Przesunięcie wzdłuż promienia utrzymuje ciągłość szwów.
    const przeplyw = probka(pole, p.mul(.92).add(u.ziarno).add(vec3(u.t.mul(.053),0,0)));
    const falowanie = przeplyw.sub(.5).mul(.19).add(1);
    const r = float(.135).add(smoothstep(0,.52,u.t).mul(.38)).add(u.t.mul(.058));
    const punkt = widok(p.mul(r.mul(falowanie))).toVar();
    dystans.assign(punkt.z.negate().div(skala()));
    return rzut(punkt);
  })();
  m.fragmentNode = Fn(() => {
    const q = p.mul(.92).add(u.ziarno).toVar();
    const ruch = u.t.mul(.053);
    const a = probka(pole, q.add(vec3(ruch,0,0))).toVar();
    const b = probka(pole, q.mul(2.6).add(a.mul(.18)).sub(ruch.mul(.58))).toVar();
    const c = probka(pole, q.mul(8.7).add(b.mul(.128)).add(ruch)).toVar();
    const ziarna = a.mul(.52).add(b.mul(.33)).add(c.mul(.15)).toVar();
    const brzeg = abs(normalView.z).oneMinus();
    const wlokno = abs(b.sub(.49)).mul(2.64).toVar();
    // Cienkie kieszenie zapadają się pierwsze. Garby na obwodzie dłużej utrzymują żar.
    const gestosc = ziarna.add(zar.mul(.19)).add(brzeg.mul(.08)).sub(wlokno.mul(.15)).toVar();
    const prog = u.gaz.x;
    // Przy wlocie w chmurę przed kamerą stopniowo rozrzedzamy gaz.
    const maska = smoothstep(prog.sub(.075), prog.add(.046), gestosc)
      .mul(u.gaz.y).mul(smoothstep(.12,.45,dystans)).toVar();
    const goraco = nasyc(gestosc.sub(.485).mul(2.9).add(brzeg.mul(.27)).add(c.sub(.5).mul(.52))).toVar();
    const temperatura = goraco.mul(goraco).mul(1.25).add(.102).toVar();
    const kolor = mix(u.barwa, u.goracy, goraco).mul(u.gaz.z);
    const emisja = kolor.add(u.gaz.w).mul(temperatura);
    // Przy stygnącej powierzchni pojawiają się zwęglone brzegi ubytków.
    const cien = smoothstep(4.4,9.3,u.t).mul(goraco.oneMinus()).mul(.62);
    return vec4(emisja.mul(maska), maska.mul(cien.add(.125)));
  })();
  return m;
}

function metal(u, pole) {
  const m = material('odłamki pancerza');
  const powierzchnia = varyingProperty('vec3','astraBlacha');
  const jasnosc = varyingProperty('vec3','astraRand');
  m.vertexNode = Fn(() => {
    const v = attribute('tor','vec4'), a = attribute('cechy','vec4');
    const kat = u.t.mul(a.y).add(a.x).toVar(), s = sin(kat), c = cos(kat);
    const p = positionGeometry.mul(vec3(1.52, a.z, .31)).mul(v.w).toVar();
    p.y.addAssign(p.x.mul(a.w.sub(.5)));
    p.z.addAssign(abs(p.x).mul(a.z));
    const obrot = vec3(c.mul(p.x).sub(s.mul(p.z)), p.y, s.mul(p.x).add(c.mul(p.z)));
    const o = sin(kat.mul(.74)), k = cos(kat.mul(.74));
    const xyz = vec3(k.mul(obrot.x).sub(o.mul(obrot.y)), o.mul(obrot.x).add(k.mul(obrot.y)), obrot.z);
    // Obrót ścianki i położenie względem rozżarzonej chmury. Wypalone krawędzie
    // pozostają przy swoich odłamkach również przy przelocie tuż przed kamerą.
    const n = attribute('normal','vec3');
    const nx = c.mul(n.x).sub(s.mul(n.z));
    const kier = vec3(k.mul(nx).sub(o.mul(n.y)),o.mul(nx).add(k.mul(n.y)),s.mul(n.x).add(c.mul(n.z)));
    const odbicie = nasyc(dot(kier,v.xyz).negate().div(length(v.xyz)));
    const punkt = widok(v.xyz.mul(u.t).add(xyz)).toVar();
    jasnosc.assign(vec3(a.w,odbicie,punkt.z.negate().div(skala())));
    powierzchnia.assign(positionGeometry);
    return rzut(punkt);
  })();
  m.fragmentNode = Fn(() => {
    const alfa = u.resztki.mul(smoothstep(.10,.29,jasnosc.z));
    const sadza = probka(pole, powierzchnia.mul(1.47).add(jasnosc.x)).toVar();
    const krawedz = smoothstep(.56,.86,abs(powierzchnia.x).add(sadza.mul(.19)));
    const stygnie = smoothstep(6,11.8,u.t).oneMinus();
    const zar = smoothstep(.78,1,jasnosc.x).mul(.31).add(krawedz.mul(.22))
      .add(jasnosc.y.mul(.077)).mul(stygnie).mul(sadza.mul(sadza).mul(3.2));
    return vec4(vec3(.002,.003,.004).add(u.barwa.mul(zar)).mul(alfa), alfa);
  })();
  return m;
}

function dym(u, pole) {
  const m = material('warkocze dymu');
  const xy = varyingProperty('vec2', 'astraDym');
  const param = varyingProperty('vec3', 'astraSadza');
  m.vertexNode = Fn(() => {
    const v = attribute('tor','vec4'), a = attribute('cechy','vec4');
    const wiek = a.x.mul(u.t.sub(1.66)).add(.06).toVar();
    const f = wiek.mul(2).add(a.y);
    const szum = vec3(sin(f),sin(f.mul(1.42)),cos(f)).mul(wiek.mul(.011));
    const poz = v.xyz.mul(u.t.sub(wiek)).add(szum);
    const r = wiek.mul(.019).add(v.w.mul(.54)).add(a.w.mul(.049));
    xy.assign(positionGeometry.xy);
    param.assign(vec3(a.z, a.y, smoothstep(.54,1.12,length(poz)).mul(float(.59).sub(a.x.mul(.35))).mul(sin(a.y).mul(.42).add(.75))));
    return kwad(widok(poz), xy.mul(r));
  })();
  m.fragmentNode = Fn(() => {
    const n = probka(pole, vec3(xy.mul(.34).add(param.xy), param.x.add(u.t.mul(.038))));
    const w = dot(xy,xy).add(n.sub(.5).mul(1.3));
    const a = smoothstep(.05,.81,w).oneMinus().mul(param.z).mul(u.resztki);
    return vec4(vec3(.012,.008,.007).mul(a), a);
  })();
  return m;
}

function plomienie(u) {
  const m = material('żar i iskry', true);
  const xy = varyingProperty('vec2','astraPlomien');
  const blask = varyingProperty('float','astraIskra');
  m.vertexNode = Fn(() => {
    const v = attribute('tor','vec4'), a = attribute('cechy','vec4');
    // Pierwszy wyrzut drobin znika w zalaniu. Po opadnięciu bieli widać żar na pancerzu.
    const zaplon = smoothstep(0,.055,u.t).mul(smoothstep(.12,.45,u.t).oneMinus());
    const tor = u.t.add(smoothstep(0,.42,u.t).mul(smoothstep(.45,2,u.t).oneMinus()).mul(2.14));
    const p = widok(v.xyz.mul(tor));
    // Rzut kierunku lotu. Jasna głowa na końcu smugi niezależnie od kierunku patrzenia.
    const vel = modelViewMatrix.mul(vec4(v.xyz,0));
    const kier = vel.xy.mul(p.z.negate()).add(p.xy.mul(vel.z)).toVar();
    const os = kier.div(max(.0001,length(kier)));
    xy.assign(positionGeometry.xy);
    const r = v.w.mul(1.52).add(.012);
    const ruch = os.mul(xy.x.mul(1.65).sub(.21)).add(vec2(os.y.negate(),os.x).mul(xy.y));
    const iskrzy = sin(u.t.mul(13).add(a.x)).mul(.19).add(.81);
    blask.assign(iskrzy.mul(a.z.add(.33)).mul(a.y.mul(1.24).add(.61)).mul(u.resztki.add(zaplon.mul(2))));
    return kwad(p, ruch.mul(r));
  })();
  m.fragmentNode = Fn(() => {
    const d = dot(xy,xy);
    const aureola = exp(d.mul(-5.4)).mul(.29);
    const rdzen = exp(d.mul(-44)).mul(3);
    return vec4(u.goracy.mul(rdzen).add(u.barwa.mul(aureola)).mul(blask), nasyc(blask.mul(rdzen)));
  })();
  return m;
}

export function grafy(mapa, pole) {
  // Jeden graf i jedna geometria na warstwę. Wartości bierzemy z rekordu danego wybuchu.
  const parametr = (nazwa, v = 0) => uniform(v).onObjectUpdate(({ object }) => object.astra[nazwa]);
  const u = {
    t: parametr('t'), ziarno: parametr('ziarno'), wiersz: parametr('wiersz'),
    ksztalt: parametr('ksztalt'), pas: parametr('pas'), resztki: parametr('resztki'),
    barwa: parametr('barwa', new Vector3()), goracy: parametr('goracy', new Vector3()),
    fala: parametr('fala', new Vector4()), gaz: parametr('gaz', new Vector4())
  };
  return {
    luna: luna(u, mapa), smuga: smuga(u), chmura: chmura(u, pole),
    metal: metal(u, pole), dym: dym(u, pole), ogien: plomienie(u)
  };
}
