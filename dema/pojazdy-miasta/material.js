// dema/pojazdy-miasta/material.js
//
// POJAZDY MIASTA — jeden graf materiału (three r183 WebGPU, TSL) dla wszystkich modeli i poziomów. Rekord egzemplarza
// i tabela części siedzą w buforach storage; numer pierwszego rekordu partii (`userData.baza`) przychodzi uniformem
// obiektu, więc 45 siatek dzieli jeden materiał, jeden potok karty i jedną wysyłkę danych na klatkę.
// Wierzchołek: koła toczą się i skręcają, gondole pochylają, wirniki kręcą, potem poza pojazdu (przechył, pochylenie,
// kurs, miejsce). Barwa, połysk i światła wynikają z trzech bajtów wierzchołka i liczą się w wierzchołku.
// Szyby są przezroczyste w tym samym rysunku: siatka ma je na końcu, a mieszanie (jeden, 1 − krycie) nie osłabia odbić.
import * as THREE from 'three/webgpu';
import {
  Fn, If, abs, atan, attribute, clamp, cos, cross, dot, float, floor, fract, fwidth, instanceIndex, length, max, min, mix, mod, modelViewMatrix, normalLocal, normalView, normalize, output,
  positionGeometry, positionViewDirection, pow, property, sin, smoothstep, sqrt, step, storage, uint, uniform, uniformArray, varyingProperty, vec2, vec3, vec4
} from 'three/tsl';
import { EMISJA, KROK_MODELU, MAKS_CZESCI, MAKS_RUCHOW, MATERIALY, POSWIATA, POWIERZCHNIE, REKORD, SWIATLA } from './dane.js';

const ZNAK = [vec3(...EMISJA.znak[0]), EMISJA.znak[1], EMISJA.znak[2]];
const v4 = (a, b, c, d) => new THREE.Vector4(a, b, c, d);
/** 1, gdy liczba całkowita `x` równa się `k`. */
const rowne = (x, k) => step(k - 0.5, x).mul(step(x, k + 0.5));
const bit = (s, k) => fract(floor(s.div(2 ** k).add(0.001)).mul(0.5)).mul(2.0).round();
/** Barwa sRGB zapakowana w liczbę 0xRRGGBB → liniowo. */
const rozpakuj = (h) => { const c = vec3(floor(h.div(65536)), floor(h.div(256)).mod(256), h.mod(256)).div(255); return pow(max(c, vec3(1e-4)), vec3(2.2)); };
const obrY = (p, c, s) => vec3(p.x.mul(c).add(p.z.mul(s)), p.y, p.z.mul(c).sub(p.x.mul(s)));
const obrZ = (p, c, s) => vec3(p.x.mul(c).sub(p.y.mul(s)), p.x.mul(s).add(p.y.mul(c)), p.z);
/** Wektor obrócony kwaternionem. */
const obrQ = (q, v) => { const t = cross(q.xyz, v).mul(2.0); return v.add(t.mul(q.w)).add(cross(q.xyz, t)); };
const obrX = (p, c, s) => vec3(p.x, p.y.mul(c).sub(p.z.mul(s)), p.y.mul(s).add(p.z.mul(c)));

/**
 * @param {{ rekordy: THREE.StorageBufferAttribute, czesci: THREE.StorageBufferAttribute, klatki: THREE.StorageBufferAttribute, pojemnosc: number, ileModeli: number }} o
 * @returns {{ material: THREE.MeshPhysicalNodeMaterial, U: object, poza: Function }}
 */
export function utworzMaterialPojazdow({ rekordy, czesci, klatki, pojemnosc, ileModeli }) {
  const U = {
    uNoc: uniform(0), uCzas: uniform(0), uLatarnia: uniform(new THREE.Color(1.0, 0.72, 0.44)), uMocLatarni: uniform(0.60),
    uBrud: uniform(0.5), uMocSwiatel: uniform(1),
    // niebo w odbiciu lakieru i szkła: barwy sceny (bez niego zostaje rozmyta mapa otoczenia bez linii horyzontu)
    uZenit: uniform(new THREE.Color(0.16, 0.29, 0.56)), uHoryzont: uniform(new THREE.Color(0.56, 0.68, 0.80)), uZiemia: uniform(new THREE.Color(0.075, 0.075, 0.072)), uOdbicie: uniform(1.3), uMiasto: uniform(0.60)
  };
  const uBaza = uniform(0, 'uint').onObjectUpdate(({ object }) => object.userData.baza | 0);
  const REK = storage(rekordy, 'vec4', pojemnosc * REKORD / 4).toReadOnly().setName('pojazdyRekordy');
  const CZ = storage(czesci, 'vec4', ileModeli * KROK_MODELU).toReadOnly().setName('pojazdyCzesci'), KL = storage(klatki, 'vec4', klatki.count).toReadOnly().setName('pojazdyKlatki');
  const uPow = uniformArray(MATERIALY.map((n) => v4(...POWIERZCHNIE[n][0], POWIERZCHNIE[n][1])), 'vec4').setName('pojazdyPow');
  const uPar = uniformArray(MATERIALY.map((n) => v4(POWIERZCHNIE[n][2], POWIERZCHNIE[n][3], POWIERZCHNIE[n][4], POWIERZCHNIE[n][5] ?? 0)), 'vec4').setName('pojazdyPar');
  const uEmi = uniformArray(SWIATLA.map((n) => (EMISJA[n] ? v4(...EMISJA[n][0], EMISJA[n][3]) : v4(0, 0, 0, 0))), 'vec4').setName('pojazdyEmi');
  const uMoc = uniformArray(SWIATLA.map((n) => (EMISJA[n] ? v4(EMISJA[n][1], EMISJA[n][2], 0, 0) : v4(0, 0, 0, 0))), 'vec4').setName('pojazdyMoc');

  const D = attribute('dane', 'vec4');                                     // materiał, światło, część, ton (bajty)
  const NA = attribute('normal', 'vec4');                                  // normalna, światło otoczenia z poświatą własnych pasów (`pakujJasnosc`)

  // ── wierzchołek ──
  const idx = instanceIndex.add(uBaza).mul(uint(REKORD / 4));
  const vKol = varyingProperty('vec3', 'vPjKol'), vPar = varyingProperty('vec4', 'vPjPar'), vEmi = varyingProperty('vec3', 'vPjEmi'), vInf = varyingProperty('vec4', 'vPjInf'), vNor = varyingProperty('vec3', 'vPjNor'), vWn = varyingProperty('float', 'vPjWn'), vWir = varyingProperty('vec4', 'vPjWir'), vDet = varyingProperty('vec4', 'vPjDet'), vSil = varyingProperty('float', 'vPjSil');
  /** Położenie wierzchołka w układzie miasta; po drodze ustawia normalną i dane fragmentu. */
  const poza = Fn(() => {
    const r0 = REK.element(idx).toVar(), r1 = REK.element(idx.add(uint(1))).toVar(), r2 = REK.element(idx.add(uint(2))).toVar(), r3 = REK.element(idx.add(uint(3))).toVar();
    const mat = floor(D.x.add(0.5)).toVar(), sw = floor(D.y.add(0.5)).toVar(), ton = D.w.div(255.0).toVar();
    const nm = uint(r3.w.add(0.5)).mul(uint(KROK_MODELU)).toVar(), nc = nm.add(uint(D.z.add(0.5)).mul(uint(2))).toVar();
    const c0 = CZ.element(nc).toVar(), c1 = CZ.element(nc.add(uint(1))).toVar(), rodz = c0.w;
    const p = positionGeometry.sub(c0.xyz).toVar(), n = NA.xyz.toVar(), jw = floor(NA.w.mul(32767.0).add(0.5)).toVar(), aoW = floor(jw.div(256.0)).div(127.0).toVar(), poswiata = jw.sub(floor(jw.div(256.0)).mul(256.0)).div(255.0).toVar();
    // wirnik: położenie na tarczy (0…1 od osi), rozpęd i to, czy to łopata (1) czy smuga (2); na szybie pierwsza liczba to przyciemnienie
    const jLop = rowne(mat, MATERIALY.indexOf('lopata')), jSmu = rowne(mat, MATERIALY.indexOf('smuga')); const jWir = jLop.add(jSmu); vWir.assign(vec4(mix(ton, p.x.mul(c1.z), jWir), p.y.mul(c1.z).mul(jWir), smoothstep(0.12, 0.42, r3.x).mul(jWir), jLop.add(jSmu.mul(2.0))));
    // ciężka maszyna: rodzaj zabrudzenia (1 magazyn, 2 budowa, 3 huta) i numer kości, a w ułamku mnożnik brudu tej części
    const zuz = c1.y.mul(step(5.5, rodz)).toVar(); vWir.assign(mix(vWir, vec4(ton, zuz, D.z.add(clamp(c0.x, 0.0, 3.8).mul(0.25)), 0), step(0.5, zuz)));
    // toczenie: droga / promień; wirnik: kąt z rekordu wokół własnej osi; skręt przednich kół albo obrót działka na dachu (`wychyl` części = 1); pochylenie gondoli
    const kolo = rowne(rodz, 1).add(rowne(rodz, 2)), wir = rowne(rodz, 4), gon = rowne(rodz, 3).add(wir), skr = rowne(rodz, 1).add(rowne(rodz, 5));
    const aw = r1.z.mul(c1.x).mul(wir).toVar(), cw = cos(aw).toVar(), sW = sin(aw).toVar(); p.assign(obrZ(p, cw, sW)); n.assign(obrZ(n, cw, sW));
    const ay = r1.z.mul(c1.x).mul(kolo).add(r3.y.mul(c1.y).mul(gon)).toVar(), cy = cos(ay).toVar(), sy = sin(ay).toVar(); p.assign(obrY(p, cy, sy)); n.assign(obrY(n, cy, sy));
    const nrRuchu = floor(r1.w.add(0.5)).toVar(), as = mix(r1.w, r3.y, c1.y).mul(skr).toVar(), cs = cos(as).toVar(), ss = sin(as).toVar(); p.assign(obrZ(p, cs, ss)); n.assign(obrZ(n, cs, ss));
    p.addAssign(c0.xyz);
    // KOŚĆ robota: miejsce i obrót z tabeli klatek. Ruch chodu idzie z przebytej drogi, reszta z czasu; przy zmianie ruchu oba się mieszają
    If(rodz.greaterThan(5.5), () => {
      const przed = floor(r3.y.add(0.0002)).toVar(), faza = r3.y.sub(przed).toVar();
      const klatka = (nr, T, Q) => {
        const e = vec4(0).toVar(); e.assign(CZ.element(nm.add(uint(MAKS_CZESCI * 2)).add(uint(nr.add(0.5)))));
        // ruch z podanej fazy idzie raz, od pierwszej klatki do ostatniej
        const f = mix(fract(mix(U.uCzas.add(r3.z.mul(61.0)), r1.z, min(e.w, 1.0)).mul(e.z)).mul(e.y), faza.mul(e.y.sub(1.0)), step(1.5, e.w)).toVar(), i0 = floor(f).toVar(), i1 = mod(i0.add(1.0), e.y).toVar(), u = f.sub(i0).toVar(), baza = e.x.add(c1.x).toVar();
        const a = uint(baza.add(i0.mul(c1.w)).add(0.5)).toVar(), b = uint(baza.add(i1.mul(c1.w)).add(0.5)).toVar();
        T.assign(mix(KL.element(a), KL.element(b), u)); Q.assign(normalize(mix(KL.element(a.add(uint(1))), KL.element(b.add(uint(1))), u)));
      };
      const T = vec4(0).toVar(), Q = vec4(0).toVar(); klatka(nrRuchu, T, Q);
      If(r3.x.lessThan(0.999), () => { const T2 = vec4(0).toVar(), Q2 = vec4(0).toVar(); klatka(przed, T2, Q2); T.assign(mix(T2, T, r3.x)); Q.assign(normalize(mix(Q2.mul(step(0.0, dot(Q, Q2)).mul(2.0).sub(1.0)), Q, r3.x))); });
      p.assign(obrQ(Q, positionGeometry.mul(T.w)).add(T.xyz)); n.assign(obrQ(Q, NA.xyz));
    });
    // lampy robocze ciężkiej maszyny nocą: jedno światło z przodu u góry, w dół i przed siebie (miejsce i moc w ostatnim wpisie ruchów)
    const lam = CZ.element(nm.add(uint(MAKS_CZESCI * 2 + MAKS_RUCHOW - 1))).toVar(), dLam = lam.xyz.sub(p).toVar(), dL2 = dot(dLam, dLam).add(0.3).toVar(), kLam = dLam.div(sqrt(dL2)).toVar();
    const oswietl = max(dot(n, kLam), 0.0).mul(smoothstep(0.05, 0.75, dot(kLam, vec3(-0.5, 0, 0.866)))).mul(lam.w).div(dL2.mul(0.045).add(1.0)).mul(step(0.5, zuz)).toVar();
    // kurz osiada od ziemi w górę, a otarcia mają swoją wielkość: u ciężkiego mecha jedno i drugie w skali maszyny
    const wSkali = mix(float(1), max(c1.z, 1.0), step(5.5, rodz)).toVar(), zLok = p.z.div(wSkali).toVar();
    // poza: przechył wokół osi podłużnej, pochylenie (nos w górę), kurs, miejsce; chodzący stoi prosto także na stoku (nachylenie bierze tylko jego cień)
    const lezy = float(1).sub(step(5.5, rodz).mul(step(0.5, c1.z))).toVar(), cr = cos(r1.y.mul(lezy)).toVar(), sr = sin(r1.y.mul(lezy)).toVar(), cp = cos(r1.x.mul(lezy)).toVar(), sp = sin(r1.x.mul(lezy)).negate().toVar(), ck = cos(r0.w).toVar(), sk = sin(r0.w).toVar();
    p.assign(obrZ(obrY(obrX(p, cr, sr), cp, sp), ck, sk)); n.assign(obrZ(obrY(obrX(n, cr, sr), cp, sp), ck, sk));
    normalLocal.assign(n); vNor.assign(n);

    // barwa i powierzchnia
    const im = uint(mat), pw = uPow.element(im).toVar(), pr = uPar.element(im).toVar();
    const jLak = rowne(mat, MATERIALY.indexOf('lakier')).add(rowne(mat, MATERIALY.indexOf('barwny'))).toVar(), jCer = rowne(mat, MATERIALY.indexOf('ceramika')).add(rowne(mat, MATERIALY.indexOf('tkaninaDol'))).add(rowne(mat, MATERIALY.indexOf('pancerz'))).add(rowne(mat, MATERIALY.indexOf('pancerzSzary'))).toVar(), jTka = rowne(mat, MATERIALY.indexOf('tkanina')), jCia = rowne(mat, MATERIALY.indexOf('cialo'));
    const kol = mix(mix(pw.xyz, rozpakuj(r2.x), jLak.add(jTka)), rozpakuj(r2.y), jCer).mul(mix(float(1), fract(r3.z.mul(7.7)).mul(-0.80).add(1.12), jCia)).mul(mix(vec3(1), vec3(0.66, 0.685, 0.72), rowne(mat, MATERIALY.indexOf('pancerzSzary')))).toVar(); vKol.assign(kol);
    // jasny lakier jest bezmetaliczny, ciemny ma drobinę metalu
    const jas = dot(kol, vec3(0.2126, 0.7152, 0.0722)); vPar.assign(vec4(pw.w, pr.x.add(jLak.mul(0.38).mul(float(1).sub(smoothstep(0.04, 0.42, jas)))), pr.y, pr.z));

    // światła: sygnał egzemplarza dla rodzaju światła
    const bity = r2.z, t = U.uCzas.add(r3.z.mul(7.31)).toVar(), mig = step(0.5, fract(t.mul(1.45))).toVar();
    const f = fract(t.mul(1.25)).toVar(), blA = step(f, 0.10).add(step(0.17, f).mul(step(f, 0.27))), blB = step(0.5, f).mul(step(f, 0.60)).add(step(0.67, f).mul(step(f, 0.77)));
    const poz = bit(bity, 0), gl = bit(bity, 1), wn = bit(bity, 6).toVar();
    // ładowanie: obręcz oddycha, każdy robot w swojej chwili (pełna liczba oddechów na godzinę, bo co godzinę zegar się zawija)
    const dech = mix(float(1), sin(t.mul(2 * Math.PI * 660 / 3600)).mul(0.32).add(0.68), bit(bity, 10)).toVar();
    const S = (n) => rowne(sw, SWIATLA.indexOf(n));
    const sygnal = S('dzienne').add(S('tylne')).add(S('akcent')).add(S('pulpit')).add(S('nawL')).add(S('nawP')).add(S('znak').mul(dech)).mul(poz)
      .add(S('glowne').mul(gl)).add(S('stop').mul(bit(bity, 2))).add(S('kierL').mul(bit(bity, 3)).mul(mig)).add(S('kierP').mul(bit(bity, 4)).mul(mig))
      .add(S('sygA').mul(blA).add(S('sygB').mul(blB)).mul(bit(bity, 5))).add(S('wnetrze').mul(wn)).add(S('naped').mul(r3.x.mul(0.75).add(0.25)))
      .add(S('tablica').mul(bit(bity, 7))).add(S('cofania').mul(bit(bity, 8))).add(S('strob').mul(step(fract(t.mul(0.8)), 0.05)).mul(poz)).add(S('zar')).add(S('luk').mul(sin(t.mul(61.0)).mul(sin(t.mul(37.0).add(1.3))).mul(0.45).add(0.75))).toVar();
    const isw = uint(sw), em = uEmi.element(isw), mo = uMoc.element(isw);
    const swieci = em.xyz.mul(mix(mo.y, mo.x, U.uNoc).mul(sygnal).add(em.w)).mul(ton).mul(U.uMocSwiatel).mul(mix(float(1), float(0.68), S('znak').mul(U.uNoc).mul(step(0.5, zuz))));
    // wnętrze nocą: ciepłe światło kabiny na fotelach i boczkach, przez pełną szybę dalszych poziomów lekka poświata
    const jWn = rowne(mat, MATERIALY.indexOf('skora')).add(rowne(mat, MATERIALY.indexOf('tapicerka'))), jSp = rowne(mat, MATERIALY.indexOf('szybaPelna'));
    vWn.assign(jWn); const zSuf = clamp(NA.z.mul(0.55).add(0.45), 0.12, 1.0).mul(aoW.mul(aoW).mul(0.85).add(0.15));
    vEmi.assign(swieci.add(kol.mul(vec3(1.0, 0.78, 0.52)).mul(jWn.mul(0.34)).mul(zSuf).add(vec3(0.030, 0.023, 0.015).mul(jSp)).mul(wn).mul(U.uNoc))
      // własne pasy światła doświetlają to, co je widzi: obręcz głowę i barki, listwa pokład i koła
      .add(kol.mul(ZNAK[0]).mul(mix(float(ZNAK[2]), float(ZNAK[1]), U.uNoc)).mul(poswiata.mul(poswiata).mul(POSWIATA)).mul(poz.mul(dech))));
    vWir.assign(vec4(vWir.xyz, mix(vWir.w, min(oswietl.mul(aoW).mul(gl).mul(U.uNoc), 4.0).mul(0.12), step(0.5, zuz))));      // światło lamp roboczych na własnych blachach
    vInf.assign(vec4(aoW, zLok, r2.w, r3.z));
    // drobny szczegół: miejsce na części (każda część ma swój kawałek szumu) i wypukłość krawędzi
    vDet.assign(vec4(positionGeometry.div(wSkali).add(vec3(D.z.mul(0.731), D.z.mul(0.417), r3.z.mul(3.7))), ton.mul(float(1).sub(rowne(mat, MATERIALY.indexOf('farba')).mul(step(0.5, zuz)))))); vSil.assign(pr.w.mul(step(sw, 0.5)));
    return p.add(r0.xyz);
  });

  const m = new THREE.MeshPhysicalNodeMaterial();
  m.name = 'pojazdy miasta'; m.map = null; m.alphaMap = null;
  m.transparent = true; m.depthWrite = true; m.side = THREE.FrontSide;
  // odbicie na szybie zostaje pełne, przyciemnia się tylko to, co za nią
  m.blending = THREE.CustomBlending; m.blendEquation = THREE.AddEquation; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor; m.blendSrcAlpha = THREE.OneFactor; m.blendDstAlpha = THREE.OneMinusSrcAlphaFactor;
  m.positionNode = poza();

  // ── fragment ──
  /** Szum wartości 0…1 w kratce trzech wymiarów. */
  const szum = Fn(([q]) => {
    const i = floor(q).toVar(), f = q.sub(i).toVar(), w = f.mul(f).mul(float(3).sub(f.mul(2.0))).toVar();
    const h = (x, y, z) => { const k = fract(i.add(vec3(x, y, z)).mul(vec3(0.1031, 0.1030, 0.0973))).toVar(); k.addAssign(dot(k, k.yzx.add(33.33))); return fract(k.x.add(k.y).mul(k.z)); };
    return mix(mix(mix(h(0, 0, 0), h(1, 0, 0), w.x), mix(h(0, 1, 0), h(1, 1, 0), w.x), w.y), mix(mix(h(0, 0, 1), h(1, 0, 1), w.x), mix(h(0, 1, 1), h(1, 1, 1), w.x), w.y), w.z);
  });
  // DROBNY SZCZEGÓŁ (roboty z bliska): (otarcie krawędzi, zmiana szorstkości, kurz w zagłębieniach). Liczy go barwa, reszta materiału czyta.
  const albedo = property('vec3', 'pjAlbedo'), drobne = property('vec4', 'pjDrobne'), mech = step(0.5, vWir.y).mul(step(vWir.w, 0.5));      // czwarta liczba: goły metal spod farby
  const ao = vInf.x, brud = float(1).sub(smoothstep(0.12, 0.78, vInf.y)).mul(vInf.w.mul(0.6).add(0.4)).mul(U.uBrud).mul(step(0.25, vPar.w.sub(0.5)).mul(0.5)).mul(float(1).sub(mech));
  const nv = clamp(dot(normalView, positionViewDirection), 0.0, 1.0);
  const barwa = Fn(() => {
    // lakier ciemnieje ku krawędziom sylwetki, zagłębienia zbierają cień
    const k = float(1).sub(nv), kr = mix(float(1), float(0.72), k.mul(k).mul(vPar.z)), kol = vKol.mul(kr).toVar();
    drobne.assign(vec4(0)); const pix = max(max(fwidth(vDet.x), fwidth(vDet.y)), fwidth(vDet.z)).toVar(), sila = vSil.mul(float(1).sub(smoothstep(0.004, 0.011, pix))).toVar();
    If(sila.mul(float(1).sub(mech)).greaterThan(0.01), () => {
      const q = vDet.xyz, n1 = szum(q.mul(52.0)).toVar(), n2 = szum(q.mul(235.0)).toVar(), blisko = float(1).sub(smoothstep(0.0012, 0.0034, pix)).toVar();
      const rysy = smoothstep(0.80, 0.94, szum(vec3(q.x.mul(70.0).add(q.z.mul(24.0)), q.y.mul(70.0), q.z.mul(900.0).sub(q.x.mul(310.0))))).mul(smoothstep(0.52, 0.80, n1)).mul(blisko).toVar();
      const otarte = smoothstep(0.56, 0.80, vDet.w.mul(vDet.w).mul(n1.mul(1.05).add(0.22)).add(n2.sub(0.5).mul(0.34))).mul(sila).toVar(), kurz = float(1).sub(ao).mul(n1.mul(0.7).add(0.3)).mul(sila).mul(0.8).toVar();
      drobne.assign(vec4(otarte, n1.mul(0.55).add(n2.mul(0.45)).sub(0.5).mul(0.30).add(rysy.mul(0.16)).mul(sila), kurz, 0));
      kol.assign(mix(kol, vec3(0.105, 0.108, 0.112), otarte.mul(mix(float(0.35), float(0.88), smoothstep(0.08, 0.35, dot(vKol, vec3(0.3333))))))); kol.mulAssign(float(1).sub(rysy.mul(0.10)).mul(n1.sub(0.5).mul(0.05).add(1.0))); kol.assign(mix(kol, vec3(0.105, 0.094, 0.080), kurz.mul(0.34)));
    });
    // CIĘŻKA MASZYNA W PRACY: brud zawodu od stóp, w zagłębieniach i w smugach, farba odpryśnięta do podkładu i do stali, smar przy sworzniach,
    // w hucie sadza i barwne naloty od żaru. Duże plamy widać z kamery gry, drobne odpryski tylko z bliska.
    If(mech.greaterThan(0.5), () => {
      const kosc = floor(vWir.z.add(0.004)).toVar(), ileB = vWir.z.sub(kosc).mul(4.0).toVar(), q = vDet.xyz.add(vec3(kosc.mul(0.37), 0, 0)).toVar(), bud = rowne(vWir.y, 2).toVar(), hut = rowne(vWir.y, 3).toVar(), metal = step(0.5, vPar.y).toVar(), wGl = float(1).sub(ao).toVar(), doGory = clamp(vNor.z, 0.0, 1.0).toVar();
      const p1 = szum(q.mul(4.2)).toVar(), dal = float(1).sub(smoothstep(0.008, 0.026, pix)).toVar(), p2 = mix(float(0.45), szum(q.mul(vec3(22.0, 22.0, 2.4))), dal).toVar(), z1 = float(1).sub(smoothstep(0.004, 0.012, pix)).toVar();
      const n1 = mix(float(0.5), szum(q.mul(30.0)), z1).toVar(), n2 = mix(float(0.5), szum(q.mul(135.0)), float(1).sub(smoothstep(0.0016, 0.0045, pix))).toVar();
      const dol = float(1).sub(smoothstep(0.03, mix(float(0.50), float(0.95), bud), vInf.y)).toVar();
      const brudny = clamp(dol.mul(p1.mul(1.15).add(n1.mul(0.35)).sub(0.12)).mul(mix(float(0.62), float(0.95), bud)).add(wGl.mul(p1.mul(0.55).add(n1.mul(0.35)).add(0.10)).mul(0.80)).add(smoothstep(0.58, 0.86, p2).mul(mix(float(0.20), float(0.42), hut)).mul(float(1).sub(doGory.mul(0.7)))).add(doGory.mul(smoothstep(0.46, 0.80, p1.mul(0.75).add(n1.mul(0.25)))).mul(mix(float(0.14), float(0.40), hut))).add(max(ileB.sub(1.0), 0.0).mul(p1.mul(0.42).add(0.10))).mul(ileB), 0.0, 0.90).toVar();
      // farba schodzi z krawędzi, a na dole i na częściach roboczych także z płaskich miejsc
      const zdarte = vDet.w.mul(n1.mul(0.56).add(p1.mul(0.82)).sub(0.04)).add(n2.sub(0.5).mul(0.30)).add(smoothstep(0.70, 0.90, szum(q.mul(13.0))).mul(smoothstep(0.42, 0.72, p1)).mul(dol.mul(0.5).add(0.34)).mul(n1.add(0.35)).mul(z1)).mul(step(0.001, vSil)).toVar();
      const podklad = smoothstep(0.47, 0.55, zdarte).mul(float(1).sub(metal)).toVar(), stal = smoothstep(0.60, 0.68, zdarte).mul(float(1).sub(metal)).toVar();
      const ryski = smoothstep(0.74, 0.92, szum(vec3(q.x.mul(46.0).add(q.z.mul(17.0)), q.y.mul(46.0), q.z.mul(520.0).sub(q.x.mul(190.0))))).mul(smoothstep(0.40, 0.70, n1)).mul(float(1).sub(smoothstep(0.0012, 0.0034, pix))).toVar();
      const olej = smoothstep(0.62, 0.92, wGl.mul(0.85).add(p1.mul(0.45)).add(p2.mul(0.12))).mul(mix(float(0.30), float(0.90), metal)).toVar();
      // blacha po blasze różni się odrobinę tonem, a lakier na dużej płycie nie jest równy
      kol.mulAssign(fract(kosc.mul(0.618)).sub(0.5).mul(0.07).add(p1.sub(0.5).mul(0.12)).add(n1.sub(0.5).mul(0.05)).add(1.0));
      const nN = p1.mul(0.55).add(szum(q.mul(9.5)).mul(0.45)).toVar(), nalot = hut.mul(smoothstep(0.86, 0.96, vPar.y)).mul(smoothstep(0.48, 0.58, nN)).toVar(), tN = clamp(nN.sub(0.50).mul(4.2), 0.0, 1.0);
      kol.assign(mix(kol, kol.mul(mix(mix(vec3(1.25, 0.96, 0.58), vec3(0.88, 0.66, 0.74), smoothstep(0.15, 0.50, tN)), vec3(0.58, 0.72, 1.02), smoothstep(0.50, 0.90, tN))), nalot.mul(0.62)));
      kol.assign(mix(kol, vec3(0.100, 0.096, 0.092), podklad.mul(0.90))); kol.assign(mix(kol, vec3(0.40, 0.405, 0.415), stal)); kol.mulAssign(float(1).sub(ryski.mul(mix(float(0.22), float(0.45), metal))));
      kol.assign(mix(kol, mix(mix(vec3(0.088, 0.082, 0.074), vec3(0.205, 0.150, 0.092), bud), vec3(0.042, 0.036, 0.032), hut), brudny.mul(float(1).sub(stal.mul(0.55))))); kol.assign(mix(kol, vec3(0.016, 0.014, 0.012), olej.mul(0.78)));
      drobne.assign(vec4(clamp(podklad.add(brudny.mul(0.6)), 0.0, 1.0), n1.mul(0.55).add(n2.mul(0.45)).sub(0.5).mul(0.26).add(0.07).add(ryski.mul(0.14)).add(float(0.36).sub(vPar.x).mul(stal)).add(float(0.20).sub(vPar.x).mul(olej)), brudny.mul(float(1).sub(olej)), stal));
    });
    albedo.assign(mix(vKol, kol, mech));
    return mix(kol, vec3(0.150, 0.136, 0.116), brud).mul(mix(mix(float(0.55), float(1.0), ao), ao.mul(ao).mul(1.25).min(1.0), vWn));
  })();
  // krycie: łopaty rozpędzonego wirnika bledną, zostaje krążek z dziewięcioma smugami
  const krycie = Fn(() => {
    const jl = step(0.5, vWir.w).mul(step(vWir.w, 1.5)), js = step(1.5, vWir.w), r = length(vWir.xy), fi = atan(vWir.y, vWir.x.add(step(abs(vWir.x), 1e-5).mul(1e-4)));
    const f = fract(fi.mul(9 / (Math.PI * 2)).add(r.mul(0.34))), sm = f.mul(float(1).sub(f)).mul(4.0).mul(0.13).add(0.27).mul(smoothstep(0.22, 0.34, r)).mul(vWir.z), szk = step(vPar.w, 0.75);
    return mix(mix(mix(vPar.w, float(0.90), vWir.x.mul(szk)), mix(float(1), float(0.015), vWir.z), jl), sm, js);
  })();
  m.colorNode = vec4(barwa.mul(mix(float(1), krycie, step(0.5, vWir.w))), krycie);
  m.opacityNode = krycie;
  m.roughnessNode = clamp(vPar.x.add(brud.mul(0.8)).add(drobne.y).add(drobne.x.mul(0.16)).add(drobne.z.mul(0.20)), 0.02, 1.0);
  m.metalnessNode = max(vPar.y.mul(float(1).sub(drobne.z.mul(mech).mul(0.85))), drobne.w);
  m.clearcoatNode = vPar.z.mul(float(1).sub(brud)).mul(float(1).sub(drobne.x)).mul(float(1).sub(drobne.z.mul(0.7))).mul(mix(float(1), float(0.40), mech));      // lakier maszyn jest półmatowy
  m.clearcoatRoughnessNode = clamp(drobne.y.mul(0.55).add(0.045), 0.03, 0.4);
  m.iorNode = mix(float(1.85), float(1.5), step(0.75, vPar.w));
  m.aoNode = ao;
  // światło latarni nocą: z góry, barwa ulicy, z miękkim błyskiem na lakierze; za dnia linia horyzontu w połysku
  m.emissiveNode = Fn(() => {
    // kierunki w układzie miasta (grupa pojazdów może wisieć obrócona na planecie)
    const N = vNor.normalize().toVar(), V = positionViewDirection.transformDirection(modelViewMatrix).toVar(), H = N.mul(dot(N, V).mul(2.0)).sub(V), nz = N.z;
    const zGory = clamp(nz.mul(0.80).add(0.20), 0.035, 1.0), blask = smoothstep(0.86, 0.985, H.z).mul(vPar.z).mul(0.10);
    const szk = step(vPar.w, 0.75), f = float(1).sub(clamp(dot(N, V), 0.0, 1.0)), f4 = f.mul(f).mul(f).mul(f), fr = mix(f4.mul(f).mul(0.90), f4.mul(0.80), szk).add(mix(float(0.085), float(0.080), szk)), gl = max(vPar.z, szk);
    // zabudowa na horyzoncie: nierówna krawędź z dwóch fal kierunku odbicia
    const l = H.xy.length().max(0.001), kx = H.x.div(l), ky = H.y.div(l), linia = sin(kx.mul(5.0).add(ky.mul(3.0))).mul(0.028).add(sin(kx.mul(2.5).sub(ky.mul(7.0)).add(1.7)).mul(0.020)).add(0.085);
    // obłoki: dwie fale kierunku odbicia; na mocno giętej blasze (zmiana kierunku większa niż piksel) gasną do średniej
    const zm = max(max(fwidth(H.x), fwidth(H.y)), fwidth(H.z)), o1 = sin(H.x.mul(6.3).add(sin(H.y.mul(4.7).add(H.x.mul(2.9))).mul(1.4))).mul(0.5).add(0.5), o2 = sin(H.y.mul(11.3).sub(H.x.mul(5.1)).add(o1.mul(2.0))).mul(0.5).add(0.5);
    const oblok = mix(smoothstep(0.34, 0.94, o1.mul(0.64).add(o2.mul(0.36))), float(0.36), smoothstep(0.08, 0.30, zm)).mul(smoothstep(0.10, 0.32, H.z)).mul(float(1).sub(U.uNoc)).mul(mix(float(0.50), float(0.16), szk));
    const niebo = mix(U.uZiemia, mix(mix(U.uHoryzont, U.uZenit, smoothstep(0.05, 0.62, H.z)), U.uHoryzont.mul(1.35), oblok), smoothstep(linia.sub(0.022), linia.add(0.022), H.z));
    // nocą w szkle i lakierze suną oświetlone okna fasad: komórki kierunku odbicia nad horyzontem; na mocno giętej blasze (komórka
    // mniejsza od piksela) zostaje ich średnia jasność
    const kat = atan(ky, kx.add(step(abs(kx), 1e-5).mul(1e-4))).mul(5.2).toVar(), pion = H.z.mul(15.0).toVar(), drobne = smoothstep(0.12, 0.50, max(fwidth(kat), fwidth(pion))), kom = floor(vec2(kat, pion)).toVar(), q = fract(vec2(kat, pion)), los = fract(sin(kom.x.mul(12.9898).add(kom.y.mul(78.233))).mul(43758.5453));
    const okno = mix(step(0.60, los).mul(smoothstep(0.10, 0.20, q.x)).mul(float(1).sub(smoothstep(0.80, 0.90, q.x))).mul(smoothstep(0.16, 0.28, q.y)).mul(float(1).sub(smoothstep(0.72, 0.84, q.y))), float(0.17), drobne).mul(smoothstep(0.02, 0.07, H.z)).mul(float(1).sub(smoothstep(0.42, 0.60, H.z)));
    const miasto = mix(vec3(1.0, 0.72, 0.42), vec3(0.66, 0.82, 1.0), step(0.90, los)).mul(okno.mul(0.95)).add(vec3(0.050, 0.041, 0.032).mul(float(1).sub(smoothstep(0.30, 0.75, H.z)))).mul(U.uNoc).mul(U.uMiasto);
    const odb = niebo.add(miasto).mul(fr).mul(gl).mul(U.uOdbicie).mul(mix(float(0.25), float(1), ao));
    return odb.add(vEmi).add(albedo.mul(vec3(1.0, 0.93, 0.80)).mul(vWir.w.div(0.12)).mul(mech)).add(albedo.mul(zGory).mul(mix(float(0.35), float(1), ao)).add(vec3(blask)).mul(U.uLatarnia).mul(vInf.z).mul(U.uMocLatarni).mul(U.uNoc).mul(vPar.w));
  })();
  // odblask słońca na szkle i lakierze ma górną granicę: poświata zostaje przy prawdziwych światłach
  m.outputNode = vec4(min(output.rgb, vEmi.add(vec3(1.02))), output.a);
  return { material: m, U, uBaza };
}
