// CIEŃ SŁOŃCA NA LEWEJ STRONIE RINGU: keje, hale, maszty, doki, bramy i zaparkowane statki rzucają go na pokład i na siebie, w stronę, z której
// Słońce naprawdę świeci w tym miejscu ringu (na 30% obwodu zza rufy, na 30% od dziobu).
//
// WYSOKOŚCI. Jeden rysunek z puli zrzuca bryły wzdłuż promieni Słońca na płaszczyznę pokładu: teksel trzyma największą i najmniejszą wysokość nad
// pokładem, na której promień trafia w bryłę. Między nimi bryła liczy się jako pełna: brama i dok zasłaniają od ziemi po szczyt, a łuk tylko tam, gdzie jest.
// WIDOCZNOŚĆ. Z wysokości powstaje gotowy ułamek tarczy Słońca widoczny z pokładu: 20 promieni na teksel, rozstawionych po tarczy, obróconych w
// szachownicę 2 × 2, którą odczyt uśrednia. Nad Ziemią Słońce ma 6,7° promienia, więc cień dachu hali rozmywa się na 90 m, a cień burty statku na kilka.
//
// POD POKŁADEM mapa nie ma nic do powiedzenia, a tam wisi mur. Na nim cień rzucają dwie rzeczy znane z układu, więc liczą się wprost (`przyMurze`): najbliższa
// wieża od strony Słońca, jako walec, i okap, który biegnie nad maszynami. Reszta zacienienia jest w wypieku modeli.
//
// Okno 16 × 9,4 km stoi przy oku i jest liczone od nowa dopiero, gdy oko odjedzie albo Słońce się obróci: kopia z tyłu w pięciu klatkach (rysunek i
// cztery pasy), potem zamiana. Bryły stoją, więc poza lotem karta nie robi tu nic.
import * as THREE from 'three/webgpu';
import { Break, Fn, If, Loop, abs, clamp, cos, dot, float, fract, int, length, max, mix, renderGroup, screenCoordinate, sin, sqrt, step, texture, uniform, uniformArray, varyingProperty, vec2, vec4 } from 'three/tsl';
import { compileAsyncNaCelu } from '../rozgrzewka.js';
import { POKLAD_LEWY } from '../../game/ringStocznia/lewa21.js';
import { RODZAJE_WIEZ as WIEZE } from '../../game/ringStocznia/wieze21.js';
import { ATRAPA_POZYCJI, wierzcholekPuli } from './material.js';

export const OKNO_CIENIA = Object.freeze({ szer: 16000, b0: 1300, b1: 10700, nx: 1536, ny: 1152, vx: 1536, vy: 1152, pasy: 4, odjazd: 1300, kat: Math.cos(.35 * Math.PI / 180), promieni: 20 });
const O = OKNO_CIENIA, WYS = O.b1 - O.b0, SRODEK = (O.b0 + O.b1) / 2;
/** Wysokości, na których promień sprawdza mapę [m]: co 1,55 raza, od burty małego statku do szczytu bramy G. */
const WYSOKOSCI = Array.from({ length: 16 }, (_, i) => 5 * 1.55 ** i), PASMO = [.80, 1.26];
/** Drugi kanał mapy trzyma najniższe trafienie jako NAJWYZEJ − wysokość / 2, bo rysunek zbiera maksimum; puste miejsce ma zero w obu. */
const NAJWYZEJ = 2048;
/** Dolna krawędź okapu nad maszynami muru: jak daleko wystaje przed lico i na jakiej wysokości (`okap` w `scripts/blender/wieze21/mur.py`). */
const OKAP = Object.freeze({ y: 92, z: -1080 });
/** Miejsca próbek dla brył: [kąt, promień m] szukania zasłony i [kąt, ułamek promienia plamy] pomiaru. */
const SZUKA = [[0, 0], ...Array.from({ length: 7 }, (_, i) => [i * 2 * Math.PI / 7, i & 1 ? 46 : 18])], MIERZY = Array.from({ length: 14 }, (_, i) => [i * 2.39996323, Math.sqrt((i + .5) / 14)]);
const wspolny = (v, n) => uniform(v).setName(n).setGroup(renderGroup);

export function utworzCien({ Z, U, alfa, para, max: najwiecej }) {
  const cele = [0, 1].map((i) => {
    const w = new THREE.RenderTarget(O.nx, O.ny, { type: THREE.HalfFloatType, format: THREE.RGFormat, depthBuffer: false, stencilBuffer: false, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter, generateMipmaps: false, samples: 0 }), v = new THREE.RenderTarget(O.vx, O.vy, { type: THREE.UnsignedByteType, format: THREE.RedFormat, depthBuffer: false, stencilBuffer: false, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter, generateMipmaps: false, samples: 0 });
    w.texture.name = 'Lewa strona • wysokości ' + i; v.texture.name = 'Lewa strona • Słońce na pokładzie ' + i; v.scissorTest = true; return { w, v };
  });
  // Kopia czytana przez materiały (`przod`) i liczona (`tyl`): okno (środek drogi, nic, 1 / szerokość, 1 / wysokość), kierunek (przesunięcie rzutu na metr wysokości).
  const P = { okno: wspolny(new THREE.Vector2(0, 0), 'lewaCienOkno'), rzut: wspolny(new THREE.Vector2(0, 0), 'lewaCienRzut'), stozek: wspolny(Math.tan(alfa) / .7, 'lewaCienStozek'), jest: wspolny(0, 'lewaCienJest'), nr: wspolny(0, 'lewaCienNr') }, T = { srodek: uniform(0), rzut: uniform(new THREE.Vector2()), os: uniform(new THREE.Vector2(1, 0)), stozek: uniform(new THREE.Vector2()) };
  const W = cele.map((c) => texture(c.w.texture, vec2(0))), V = cele.map((c) => texture(c.v.texture, vec2(0)));
  const uv = (q, srodek) => vec2(q.x.sub(srodek).div(O.szer).add(.5), q.y.sub(SRODEK).div(WYS).add(.5));      // wiersz 0 = mały bok: rysunek odwraca oś Y (niżej)

  /** Próbka z kopii, którą czytają teraz materiały. */
  const zPrzodu = (T2, m) => { const w = float(0).toVar(); If(P.nr.lessThan(.5), () => { w.assign(T2[0].sample(m).level(0).r); }).Else(() => { w.assign(T2[1].sample(m).level(0).r); }); return w; };
  /** Ułamek tarczy widoczny z pokładu w q = (droga względem początku siatki, bok). Poza oknem 1. */
  function naPokladzie(q) {
    const m = uv(q, P.okno.x).toVar(), S = float(1).toVar(), brzeg = clamp(float(.5).sub(abs(m.x.sub(.5))).mul(14), 0, 1).mul(step(0, m.y)).mul(step(m.y, 1)).mul(P.jest).toVar();
    const d = vec2(.5 / O.vx, .5 / O.vy); If(brzeg.greaterThan(0), () => { S.assign(mix(float(1), zPrzodu(V, m.add(d)).add(zPrzodu(V, m.sub(d))).add(zPrzodu(V, m.add(vec2(d.x, d.y.negate())))).add(zPrzodu(V, m.add(vec2(d.x.negate(), d.y)))).mul(.25), brzeg)); });
    return S;
  }
  /**
   * To samo dla punktu bryły m = (droga, bok, wysokość), n — normalna w osiach ringu. Najpierw szuka, jak wysoko nad punktem jest to, co go zasłania, potem
   * mierzy ułamek zasłonięty w plamie tarczy na tej wysokości: maszt obok daje ostry brzeg, brama 3 km wyżej ledwie półcień. Punkt pod pokładem (mur) widzi w
   * mapie tylko to, co stoi nad pokładem, a gdy Słońce świeci od strony planety, zasłania go sam ring.
   */
  function naBryle(m, n) {
    const p = m.add(n.mul(5)).toVar(), h = p.z.sub(POKLAD_LEWY.z).toVar(), nad = max(h, -5).toVar(), S = step(h, -8).mul(step(P.rzut.y, 0)).mul(P.jest).oneMinus().toVar(), q = p.xy.sub(P.rzut.mul(h)).toVar(), c = uv(q, P.okno.x).toVar(), brzeg = clamp(float(.5).sub(abs(c.x.sub(.5))).mul(14), 0, 1).mul(step(.002, c.y)).mul(step(c.y, .998)).mul(P.jest).toVar();
    If(brzeg.greaterThan(0), () => {
      const ile = float(0).toVar(), suma = float(0).toVar(), prog = nad.add(8).toVar(); for (const [a, r] of SZUKA) { const z = zPrzodu(W, uv(q.add(vec2(Math.cos(a) * r, Math.sin(a) * r)), P.okno.x)).toVar(), jest = step(prog, z).toVar(); ile.addAssign(jest); suma.addAssign(z.sub(h).mul(jest)); }
      If(ile.greaterThan(.5), () => {
        const r = clamp(suma.div(ile).mul(P.stozek), 5, 320).toVar(), zaslania = float(0).toVar(); for (const [a, u] of MIERZY) zaslania.addAssign(clamp(zPrzodu(W, uv(q.add(vec2(Math.cos(a) * u, Math.sin(a) * u).mul(r)), P.okno.x)).sub(nad).sub(6).div(8), 0, 1));
        S.mulAssign(mix(float(1), zaslania.div(MIERZY.length).oneMinus(), brzeg));
      });
    });
    return S;
  }

  const kat = Math.tan(alfa), miekko = (x, a) => { const t = clamp(x.div(a.mul(2)).add(.5), 0, 1); return t.mul(t).mul(float(3).sub(t.mul(2))); };
  /**
   * Ułamek Słońca w punkcie muru m = (droga, bok, wysokość): `wieza` — (droga osi, bok osi; ujemny dla mniejszej wieży, 0 bez wieży), `y` — odległość od lica, `ku` — kierunek
   * od lica w osiach ringu, `lico` — 1 na elementach pod okapem.
   */
  function przyMurze(m, wieza, y, ku, lico) {
    const S = float(1).toVar(), r = P.rzut, dl = max(length(r), 1e-3).toVar(), kier = r.div(dl).toVar(), v = vec2(wieza.x, abs(wieza.y)).sub(m.xy).toVar(), a = dot(v, kier).toVar(), wbok = abs(v.x.mul(kier.y).sub(v.y.mul(kier.x))).toVar(), mala = step(wieza.y, 0).toVar(), R = mix(float(WIEZE.rog.rk), WIEZE.mur.rk, mala), gora = mix(float(WIEZE.rog.podloga), WIEZE.mur.podloga, mala);
    const wyzej = max(a, 0).div(dl).toVar(), pol = max(length(vec2(a, wyzej)).mul(kat), 6).toVar(); S.mulAssign(miekko(R.sub(wbok), pol).mul(miekko(gora.sub(m.z.add(wyzej)), pol)).mul(step(0, a)).mul(step(1, abs(wieza.y))).oneMinus());
    const doOkapu = max(float(OKAP.z).sub(m.z), 0).toVar(), wystaje = y.add(dot(r, ku).mul(doOkapu)).toVar(); S.mulAssign(miekko(float(OKAP.y).sub(wystaje), max(doOkapu.mul(kat).mul(1.3), 3)).mul(step(m.z, OKAP.z)).mul(step(y, OKAP.y)).mul(lico).oneMinus());
    return mix(float(1), S, P.jest);
  }

  // ── Rysunek wysokości ──
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', ATRAPA_POZYCJI); g.setAttribute('para', para); g.setDrawRange(0, 192); g.instanceCount = 0; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9);
  const rysunek = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide }), wierzcholek = wierzcholekPuli(Z, U), vH = varyingProperty('float', 'vLeCienH');
  Object.assign(rysunek, { name: 'Lewa strona / wysokości do cienia', transparent: true, depthTest: false, depthWrite: false, forceSinglePass: true, fog: false, toneMapped: false, map: null, alphaMap: null, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquationAlpha: THREE.MaxEquation, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor });
  rysunek.vertexNode = Fn(() => { const w = wierzcholek(), m = w.m.toVar(), h = m.z.sub(POKLAD_LEWY.z).toVar(), q = uv(m.xy.sub(T.rzut.mul(h)), T.srodek); vH.assign(h); return vec4(q.x.mul(2).sub(1), float(1).sub(q.y.mul(2)), .5, 1); })();
  rysunek.fragmentNode = Fn(() => vec4(max(vH, 0), float(NAJWYZEJ).sub(clamp(vH, 0, 2 * NAJWYZEJ).mul(.5)), 0, 1))();
  const bryly = new THREE.Mesh(g, rysunek), scena = new THREE.Scene(), kamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); bryly.name = rysunek.name; bryly.frustumCulled = false; bryly.matrixAutoUpdate = false; scena.matrixWorldAutoUpdate = false; scena.add(bryly);

  // ── Widoczność z pokładu ──
  const kroki = uniformArray(WYSOKOSCI.map((h, i) => new THREE.Vector2(h, 0))).setName('lewaCienKroki'), quady = cele.map((c, nr) => {
    const m = new THREE.MeshBasicNodeMaterial({ depthTest: false, depthWrite: false }); Object.assign(m, { name: 'Lewa strona / Słońce na pokładzie ' + nr, fog: false, toneMapped: false, map: null, alphaMap: null });
    m.fragmentNode = Fn(() => {
      const px = screenCoordinate.xy.toVar(), t = vec2(px.x.div(O.vx), px.y.div(O.vy)).toVar(), widac = float(0).toVar(), obrot = px.x.floor().mod(2).add(px.y.floor().mod(2).mul(2)).mul(.25 * 2.39996323 / (2 * Math.PI)).toVar(), mapa = W[nr], bok = vec2(T.os.y.negate(), T.os.x);
      Loop({ start: int(0), end: int(O.promieni), type: 'int', condition: '<', name: 'nrPromienia' }, ({ nrPromienia: i }) => {
        const r = sqrt(float(i).add(.5).div(O.promieni)), a = float(i).mul(2.39996323).add(obrot.mul(2 * Math.PI)).toVar(), d = T.os.mul(cos(a).mul(r).mul(T.stozek.x)).add(bok.mul(sin(a).mul(r).mul(T.stozek.y))).div(vec2(O.szer, WYS)).toVar(), jest = float(1).toVar();
        Loop({ start: int(0), end: int(WYSOKOSCI.length), type: 'int', condition: '<', name: 'nrKroku' }, ({ nrKroku: j }) => {
          // pas wysokości wokół kroku: strop hali zasłania tylko promienie, które przechodzą przez niego na jego wysokości, a nie całą kolumnę pod sobą
          const h = kroki.element(j).x.toVar(), z = mapa.sample(t.add(d.mul(h))).level(0).rg.toVar();
          If(z.x.greaterThan(h.mul(PASMO[0])).and(float(NAJWYZEJ).sub(z.y).mul(2).lessThan(h.mul(PASMO[1]))), () => { jest.assign(0); Break(); });
        });
        widac.addAssign(jest);
      });
      return vec4(widac.div(O.promieni), 0, 0, 1);
    })();
    return new THREE.QuadMesh(m);
  });

  const stan = { srodek: NaN, kierunek: [0, 0, 1], przod: 0, faza: -1, liczone: 0, kawalki: 0 }, praca = { srodek: 0, rzut: [0, 0], L: [0, 0, 1] }, tlo = new THREE.Color(); let gotowy = false, lista = null, poczatek = 0;
  function doCelu(renderer, f) {
    const cel = renderer.getRenderTarget(), auto = renderer.autoClear, alfaTla = renderer.getClearAlpha(); renderer.getClearColor(tlo);
    try { renderer.setClearColor(0x000000, 0); f(); } finally { renderer.setRenderTarget(cel); renderer.autoClear = auto; renderer.setClearColor(tlo, alfaTla); }
  }
  function rysujWysokosci(renderer, nr) { renderer.autoClear = true; renderer.setRenderTarget(cele[nr].w); renderer.render(scena, kamera); }
  function rysujPas(renderer, nr, pas) { const c = cele[nr].v, h = O.vy / O.pasy; c.scissor.set(0, pas * h, O.vx, h); renderer.autoClear = false; renderer.setRenderTarget(c); quady[nr].render(renderer); }

  /**
   * Raz na klatkę, z pozycji oka: `sOka` — droga oka po ringu [m, bez zawijania], `L` — kierunek ku Słońcu w osiach ringu (droga, bok, góra), `s0` — początek
   * siatek. Oddaje true, gdy trzeba przygotować listę brył (`ustawListe`).
   */
  function pilnuj(sOka, L, s0) {
    poczatek = s0; P.okno.value.set(stan.srodek - s0, 0); P.jest.value = Number.isFinite(stan.srodek) && gotowy ? 1 : 0; T.srodek.value = praca.srodek - s0;
    if (!gotowy || stan.faza >= 0) return false;
    if (Math.abs(sOka - stan.srodek) < O.odjazd && L[0] * stan.kierunek[0] + L[1] * stan.kierunek[1] + L[2] * stan.kierunek[2] > O.kat) return false;
    const z = Math.max(.05, L[2]), poziom = Math.hypot(L[0], L[1]), tg = Math.tan(alfa); praca.srodek = Math.round(sOka / (O.szer / O.nx)) * (O.szer / O.nx); praca.L = [L[0], L[1], L[2]]; praca.rzut = [L[0] / z, L[1] / z]; T.srodek.value = praca.srodek - s0;
    T.rzut.value.set(L[0] / z, L[1] / z); if (poziom > 1e-4) T.os.value.set(L[0] / poziom, L[1] / poziom); else T.os.value.set(1, 0); T.stozek.value.set(tg / (z * z), tg / z);      // plama tarczy na pokładzie jest elipsą wydłużoną wzdłuż światła
    stan.faza = 0; return true;
  }
  const krok = { name: 'lewa strona ringu: cień Słońca', czynny: true,
    update(ctx) {
      const r = ctx?.renderer; if (!gotowy || !r || stan.faza < 0) return; const nr = 1 - stan.przod;
      doCelu(r, () => { if (stan.faza === 0) rysujWysokosci(r, nr); else rysujPas(r, nr, stan.faza - 1); });
      if (stan.faza++ < O.pasy) return;
      stan.przod = nr; stan.srodek = praca.srodek; stan.kierunek = praca.L; stan.faza = -1; stan.liczone++; P.nr.value = nr; P.okno.value.set(stan.srodek - poczatek, 0); P.jest.value = 1; P.rzut.value.set(praca.rzut[0], praca.rzut[1]); P.stozek.value = Math.tan(alfa) / Math.max(.05, praca.L[2]);
    } };
  /** Pod kurtyną: pipeline'y obu rysunków. Potem pierwsze okno liczy się w biegu. */
  async function przygotuj(renderer) {
    const cel = renderer.getRenderTarget(), n = g.instanceCount, czekam = [];
    try { g.instanceCount = 2; for (const [i, c] of cele.entries()) { renderer.setRenderTarget(c.w); if (!i) czekam.push(compileAsyncNaCelu(renderer, scena, kamera)); renderer.setRenderTarget(c.v); czekam.push(compileAsyncNaCelu(renderer, quady[i], quady[i].camera)); } } finally { renderer.setRenderTarget(cel); g.instanceCount = n; }
    await Promise.all(czekam); gotowy = true;
  }
  return { krok, naPokladzie, naBryle, przyMurze, pilnuj, przygotuj, stan, cele, uniformy: P, praca, siatka: bryly,
    /** Lista brył okna jest w buforze `para`: tyle kawałków narysować. */
    ustawListe(ile) { lista = ile; g.instanceCount = Math.min(ile, najwiecej); stan.kawalki = ile; },
    get gotowy() { return gotowy; }, get lista() { return lista; },
    dispose() { for (const c of cele) { c.w.dispose(); c.v.dispose(); } g.dispose(); rysunek.dispose(); for (const q of quady) q.material.dispose(); } };
}
/** Wzór z shadera na procesorze (test, podgląd): ułamek tarczy widoczny z pokładu w (s, b); `pole(s, b)` → [najwyższe, najniższe] trafienie promienia. */
export function widocznoscCpu(pole, s, b, L, alfa, promieni = OKNO_CIENIA.promieni, obrot = 0) {
  const z = L[2], poziom = Math.hypot(L[0], L[1]), os = poziom > 1e-4 ? [L[0] / poziom, L[1] / poziom] : [1, 0], tg = Math.tan(alfa), st = [tg / (z * z), tg / z]; let widac = 0;
  for (let i = 0; i < promieni; i++) {
    const r = Math.sqrt((i + .5) / promieni), a = i * 2.39996323 + obrot * 2 * Math.PI, u = Math.cos(a) * r * st[0], v = Math.sin(a) * r * st[1], ds = os[0] * u - os[1] * v, db = os[1] * u + os[0] * v; let jest = 1;
    for (const h of WYSOKOSCI) { const [gora, dol] = pole(s + ds * h, b + db * h); if (gora > h * PASMO[0] && dol < h * PASMO[1]) { jest = 0; break; } }
    widac += jest;
  }
  return widac / promieni;
}
