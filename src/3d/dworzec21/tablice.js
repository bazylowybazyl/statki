// TABLICE I ZEGARY DWORCA. Treść ekranów to jedna plansza rysowana na kanwie: cztery wielkie ekrany gzymsu (nazwa z godziną, dwie listy
// odjazdów, przesiadka) i po jednym pasku na tor. Rysuje się raz na minutę rozkładu i po zmianie najbliższego dworca. Miejsca ekranów są
// w siatkach `tablice` (UV: metry w stronę czytania i 0…1 w górę, czerwień: wysokość pola / 256 m).
// Wskazówki zegarów liczy piksel z trzech kątów, więc godzina na wieży, na tablicy i odjazd składu wynikają z jednego czasu gry.
import * as THREE from 'three/webgpu';
import { Discard, Fn, If, abs, attribute, clamp, cos, float, floor, fwidth, length, max, min, mix, mod, normalize, positionGeometry, select, sin, step, texture, varyingProperty, vec2, vec3, vec4, atan, fract } from 'three/tsl';
import { WYMIARY_DWORCA as W } from '../../game/dworzec21/miejsca21.js';
import { JAZDA, celKursu, fazaToru, godzina21, odjazdy21, wskazowki21 } from '../../game/dworzec21/jazda21.js';
import { createCanvas2D } from '../canvas2d.js';
import { pozycjaWzglOka } from '../slonce/cienCial.js';
import { swiatloPortu } from '../swiatloKanalu.js';
import { zeZrodel } from '../swiatloZrodel.js';
import { LUNA, smoothstep, ustawEgzemplarz } from './material.js';

/** Plansza [px]: szerokość, wysokość; pasek ekranu gzymsu; pasek toru i liczba kolumn. */
export const PLANSZA = Object.freeze({ w: 2048, h: 1984, ekran: 320, ekranow: 4, pasek: 96, paskow: 28, kolumn: 4 });
const TLO = '#020912', BURSZTYN = '#ffc987', JASNY = '#fff0d8', CYJAN = '#5fe3ea', SZARY = '#8fa6b4', KROJ = '"Bahnschrift", "Segoe UI Semibold", "Segoe UI", "DejaVu Sans", sans-serif';

function tekst(k, t, x, y, px, barwa, rowno = 'left', najszerzej = 0, grubo = 600) {
  k.font = `${grubo} ${px}px ${KROJ}`; if (najszerzej) { const s = k.measureText(t).width; if (s > najszerzej) k.font = `${grubo} ${Math.floor(px * najszerzej / s)}px ${KROJ}`; } k.textAlign = rowno; k.textBaseline = 'middle'; k.fillStyle = barwa; k.fillText(t, x, y);
}
function gwiazda(k, x, y, r, barwa) { k.fillStyle = barwa; k.beginPath(); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, q = i % 2 ? r * .34 : r; k.lineTo(x + q * Math.sin(a), y - q * Math.cos(a)); } k.closePath(); k.fill(); }

/** Rysuje całą planszę dworca `d` na chwilę `czas`. Czysta względem kanwy: test podaje własny kontekst. */
export function rysujPlansze(k, d, czas) {
  const { w, h, ekran: E } = PLANSZA, z = godzina21(czas), lista = odjazdy21(d, czas, 8); k.fillStyle = TLO; k.fillRect(0, 0, w, h);
  const linie = (y) => { k.fillStyle = '#12b6c4'; k.fillRect(0, y + 7, w, 4); k.fillRect(0, y + E - 11, w, 4); };
  // 1: nazwa i godzina
  linie(0); gwiazda(k, 150, E / 2, 92, BURSZTYN); tekst(k, d.nazwa, 290, E / 2 + 6, 172, JASNY, 'left', 1220); tekst(k, z, w - 90, E / 2 + 6, 190, BURSZTYN, 'right', 420);
  // 2 i 3: odjazdy, po cztery w dwóch rzędach
  for (let e = 0; e < 2; e++) {
    const y0 = E * (e + 1); linie(y0); tekst(k, e ? 'NASTĘPNE' : 'ODJAZDY', 60, y0 + E / 2, 84, CYJAN, 'left', 330); k.fillStyle = '#12b6c4'; k.fillRect(420, y0 + 44, 3, E - 88);
    for (let i = 0; i < 4; i++) { const o = lista[e * 4 + i]; if (!o) continue; const x = 470 + (i % 2) * 800, y = y0 + (i < 2 ? .33 : .68) * E; tekst(k, o.godzina, x, y, 92, BURSZTYN, 'left', 215); tekst(k, o.cel, x + 236, y, 84, JASNY, 'left', 395); tekst(k, String(o.peron), x + 744, y, 80, o.stoi ? CYJAN : SZARY, 'right', 90); }
  }
  // 4: przesiadka albo powitanie
  { const y0 = E * 3; linie(y0); const t = d.wezel === 'tor' ? ['SZYBKI TOR', 'ZEJŚCIE NA PLATFORMY  ·  POZIOM 1'] : ['WITAJ W DOMU', 'JEDEN RING, JEDEN DOM']; tekst(k, t[0], w / 2, y0 + E * .39, 150, JASNY, 'center', 1500); tekst(k, t[1], w / 2, y0 + E * .74, 66, BURSZTYN, 'center', 1500); gwiazda(k, 170, y0 + E / 2, 82, BURSZTYN); gwiazda(k, w - 170, y0 + E / 2, 82, BURSZTYN); }
  // paski torów: peron, godzina, kierunek
  const sz = w / PLANSZA.kolumn, wy = PLANSZA.pasek;
  for (const T of d.tory) {
    if (T.nr >= PLANSZA.paskow) break; const x = (T.nr % PLANSZA.kolumn) * sz, y = E * 4 + Math.floor(T.nr / PLANSZA.kolumn) * wy, nr = Math.ceil((czas - fazaToru(T.nr) - JAZDA.postoj) / JAZDA.odstep), odj = fazaToru(T.nr) + nr * JAZDA.odstep + JAZDA.postoj, stoi = czas >= odj - JAZDA.postoj;
    k.fillStyle = stoi ? '#0c5560' : '#0b2434'; k.fillRect(x + 6, y + 10, 74, wy - 20); tekst(k, String(T.peron), x + 43, y + wy / 2 + 3, 62, JASNY, 'center', 66); tekst(k, godzina21(odj), x + 96, y + wy / 2 + 3, 62, BURSZTYN, 'left', 146); tekst(k, celKursu(d, T, nr), x + 254, y + wy / 2 + 3, 56, JASNY, 'left', sz - 266);
  }
}
/** Odcisk treści: plansza rysuje się na nowo tylko, gdy ta liczba się zmieni (minuta rozkładu, postój składu, dworzec). */
export function stanPlanszy(d, czas) {
  let h = Math.floor((czas + 10 * 3600 + 480) / 60); for (const T of d.tory) h = (h * 31 + Math.floor((czas - fazaToru(T.nr)) / JAZDA.odstep) * 2 + ((czas - fazaToru(T.nr)) % JAZDA.odstep < JAZDA.postoj ? 1 : 0)) % 2147483647; return h;
}

export function plansza() {
  let kanwa = null; try { kanwa = createCanvas2D(PLANSZA.w, PLANSZA.h); } catch { kanwa = null; }
  const k = kanwa?.getContext?.('2d') ?? null, t = k ? new THREE.CanvasTexture(kanwa) : new THREE.DataTexture(new Uint8Array([2, 9, 18, 255]), 1, 1);
  Object.assign(t, { name: 'Dworzec • tablice', colorSpace: THREE.SRGBColorSpace, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, anisotropy: 8, flipY: false, needsUpdate: true }); let stan = null, kto = null;
  return { tekstura: t, rysunkow: 0,
    /** Zwraca, czy plansza zmieniła się w tej klatce. */
    odswiez(d, czas) { if (!k || !d) return false; const s = stanPlanszy(d, czas); if (s === stan && d === kto) return false; stan = s; kto = d; rysujPlansze(k, d, czas); t.needsUpdate = true; this.rysunkow++; return true; } };
}

/** Liczba do egzemplarza tablic: który ekran gzymsu i od którego toru zaczynają się paski tego brzegu. */
export const kodTablic = (ekran, tor) => ekran + 8 * tor;

export function materialTablic({ U, tekstura }) {
  const mat = new THREE.MeshBasicNodeMaterial(), t = texture(tekstura, vec2(0)); mat.name = 'Dworzec / tablice'; mat.map = mat.alphaMap = null;
  const vP = varyingProperty('vec3', 'vDwTbP'), vU = varyingProperty('vec4', 'vDwTbU'), vI = varyingProperty('vec4', 'vDwTbI');
  mat.positionNode = Fn(() => {
    const t0 = attribute('dw0', 'vec4'), t1 = attribute('dw1', 'vec4'), t2 = attribute('dw2', 'vec4'), n = attribute('norm4', 'vec4').xyz, E = ustawEgzemplarz(U, positionGeometry, n, t0, t2);
    vP.assign(positionGeometry); vU.assign(vec4(attribute('uv', 'vec2'), attribute('kolor', 'vec4').r.mul(256), n.x)); vI.assign(t1);
    // z daleka głębia nie rozróżnia decymetrów, więc ekran odsuwa się od ściany
    return E.poz.add(E.N.mul(length(E.poz.sub(U.oko)).mul(.0011).add(.05)));
  })();
  mat.colorNode = Fn(() => {
    const u = vU.x, v = vU.y, h = max(vU.z, 1).toVar(), px = max(fwidth(u), .001).toVar(), odl = length(pozycjaWzglOka()).toVar(), kod0 = floor(vI.w.add(.5)).toVar(), miejski = step(999, kod0).toVar(), kod = kod0.sub(miejski.mul(1000)).toVar(), tor0 = floor(kod.div(8)).toVar(), ekran = kod.sub(tor0.mul(8)).toVar(), w = PLANSZA.w, hh = PLANSZA.h, uv = vec2(0).toVar(), jest = float(0).toVar();
    const z = vP.z, hala = step(-700, z).mul(step(h, 60)).mul(miejski.oneMinus()).toVar(), poziom = step(-2000, z).add(step(-1560, z)).toVar();
    If(h.greaterThan(60), () => { const a = u.div(h.mul(w / PLANSZA.ekran)).add(.5); uv.assign(vec2(a, ekran.add(clamp(v.oneMinus(), .004, .996)).mul(PLANSZA.ekran / hh))); jest.assign(step(0, a).mul(step(a, 1))); }).Else(() => {
      // na ścianie pasek wraca co ćwierć arkady, na kładce hali każdy tor ma swój
      const okres = mix(mix(float(118.2475), 106, hala), h.mul(w / PLANSZA.kolumn / PLANSZA.pasek * 1.35), miejski).toVar(), x = mix(u, vP.y.sub(W.hala.tory[0]), hala).div(okres).toVar(), cz = floor(x.add(.5)).toVar(), c = x.sub(cz).mul(okres).mul(mix(float(1), step(0, vU.w).mul(2).sub(1), hala)).toVar();
      const a = c.div(h.mul(w / PLANSZA.kolumn / PLANSZA.pasek)).add(.5).toVar(), tor = min(tor0.add(select(miejski.greaterThan(.5), mod(cz.add(64), 2), select(hala.greaterThan(.5), clamp(cz, 0, 7), poziom.mul(3)))), PLANSZA.paskow - 1).toVar(), kol = mod(tor, PLANSZA.kolumn), rz = floor(tor.div(PLANSZA.kolumn));
      uv.assign(vec2(kol.add(clamp(a, .004, .996)).div(PLANSZA.kolumn), rz.add(clamp(v.oneMinus(), .02, .98)).mul(PLANSZA.pasek).add(PLANSZA.ekran * PLANSZA.ekranow).div(hh))); jest.assign(step(0, a).mul(step(a, 1)));
    });
    // poziom mipmapy z metrów na piksel: UV skacze między paskami i pochodna z UV robiłaby kreski
    const naMetr = select(h.greaterThan(60), float(PLANSZA.ekran), float(PLANSZA.pasek)).div(h), poz = max(px.mul(naMetr).log2(), 0).toVar(), k = t.sample(uv).level(min(poz, 6)).rgb.toVar(), daleko = smoothstep(12000, 30000, odl);
    const tlo = vec3(.0009, .003, .0075), brzeg = step(abs(v.sub(.5)), .5).mul(smoothstep(.055, .035, min(v, v.oneMinus()))).mul(step(h, 60)).mul(miejski.mul(-.6).add(1));
    const swieci = mix(tlo, k, jest).mul(1.7).add(vec3(.03, .42, .46).mul(brzeg).mul(.55)).toVar();
    return vec4(mix(swieci, vec3(.045, .036, .024), daleko.mul(.6)), 1);
  })();
  return mat;
}

// ── Zegary ──
/** Płytka wskazówek: kwadrat 2 × 2 w osiach (w prawo, w górę). Egzemplarz: zg0 = środek i promień, zg1 = kierunek w prawo, normalna. */
export function siatkaZegara() { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); return g; }

export function materialZegarow({ U, slonce, katy }) {
  const mat = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide }), vU = varyingProperty('vec3', 'vDwZgU'), vN = varyingProperty('vec3', 'vDwZgN'), vO = varyingProperty('vec2', 'vDwZgO'); mat.name = 'Dworzec / wskazówki'; mat.alphaToCoverage = true; mat.map = mat.alphaMap = null;
  mat.positionNode = Fn(() => {
    const a = attribute('zg0', 'vec4'), b = attribute('zg1', 'vec4'), prawo = vec3(b.xy, 0), n = vec3(b.zw, 0), p = positionGeometry, odl = length(a.xyz.sub(U.oko)).toVar();
    vU.assign(vec3(p.x, p.z, a.w)); vN.assign(n); vO.assign(vec2(odl, 0)); return a.xyz.add(prawo.mul(p.x.mul(a.w))).add(vec3(0, 0, p.z.mul(a.w))).add(n.mul(odl.mul(.0008).add(.35)));
  })();
  mat.colorNode = Fn(() => {
    const p = vU.xy, px = max(fwidth(p.x), fwidth(p.y)).toVar();
    // wskazówka: listwa zwężona ku końcowi, z przeciwwagą; grubość nie schodzi poniżej piksela, za to słabnie jej krycie
    const reka = (kat, dl, gr, tyl) => { const s = sin(kat), c = cos(kat), w = p.x.mul(s).add(p.y.mul(c)).toVar(), q = abs(p.x.mul(c).sub(p.y.mul(s))).toVar(), g = mix(float(gr), gr * .42, clamp(w.div(dl), 0, 1)).toVar(), gg = max(g, px.mul(.5)).toVar(); return smoothstep(gg.add(px.mul(.5)), gg.sub(px.mul(.5)), q).mul(smoothstep(float(-tyl).sub(px), float(-tyl).add(px), w)).mul(smoothstep(float(dl).add(px), float(dl).sub(px), w)).mul(min(g.div(gg), 1)); };
    // kreski: dwanaście grubych i sześćdziesiąt drobnych, które znikają, gdy schodzą poniżej piksela
    const ro = length(p).toVar(), fi = atan(p.x, p.y).toVar(), wPasie = (a, b) => smoothstep(float(a).sub(px), float(a).add(px), ro).mul(smoothstep(float(b).add(px), float(b).sub(px), ro)), bok = (n) => abs(fract(fi.mul(n / 6.2831853).add(.5)).sub(.5)).mul(6.2831853 / n).mul(ro);
    const kw = step(bok(4), .12), gr = mix(float(.026), .040, kw), godziny = max(smoothstep(gr.add(px.mul(.6)), gr.sub(px.mul(.6)), bok(12)).mul(wPasie(mix(float(.76), .68, kw), .93)), smoothstep(px.mul(.6).add(.008), float(.008).sub(px.mul(.6)), bok(60)).mul(wPasie(.88, .93)).mul(smoothstep(.02, .006, px))).toVar();
    const ciemne = max(max(max(reka(katy.x, .52, .078, .14), reka(katy.y, .80, .052, .16)), smoothstep(px.add(.095), float(.095).sub(px), length(p))), godziny).toVar(), sek = max(reka(katy.z, .86, .011, .22), smoothstep(px.add(.036), float(.036).sub(px), length(p))).toVar(), a = max(ciemne, sek).toVar();
    Discard(a.lessThan(.06)); const N = normalize(vN), E = vec3(swiatloPortu(N, vec3(slonce), float(.8), float(.5), true)).add(vec3(...LUNA).mul(.35)).add(zeZrodel(.02, 0));
    return vec4(mix(vec3(.010, .016, .036), vec3(.55, .055, .02), sek.div(max(a, .01)).mul(step(ciemne, .999))).mul(E), a);
  })();
  return mat;
}
export const katyZegarow = (U, czas, w = []) => { wskazowki21(czas, w); U.set(w[0], w[1], w[2]); };

