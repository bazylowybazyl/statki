// OGIEŃ I POWIETRZE — sterowanie. Raz na klatkę zamienia migawkę lotu (`fiz.atmosfera`) na wartości dla karty: pudło gazu wzdłuż
// strumienia, moc ognia i pary, żar poszycia ze stygnięciem i światła. Bez alokacji w klatce.
//
// Ogień i żar idą WYŁĄCZNIE z `s.zar` (bramka w `aerodynamika.js`): przy ziemi i w zwykłym locie na W go nie ma.
import { Vector3 } from 'three/webgpu';
import { fxRandom } from '../../fx/fxRandom.js';
import { WARIANT_INSTANCJI } from '../../rozgrzewka.js';
import { klapyModelu } from '../../../okrety-szkielet/klapy.js';
import { gazOkretu, wgrajPole, WZORZEC } from './gazTSL.js';
import { plazmaOkretu } from './plazmaTSL.js';
import { iskryOgnia } from './iskry.js';
import { poleOdleglosci, polowki } from './poleOdleglosci.js';
import { szumNiebieski } from './szumNiebieski.js';
import { krokZaru, ogienZLotu } from './stygniecie.js';

const sat = v => (v > 0 ? (v < 1 ? v : 1) : 0), ulamek = v => v - Math.floor(v);
const OGON = 3.0;                                   // długość ogona ognia w długościach okrętu przy pełnym ogniu
// Barwa światła gazu: na blasze i w siatce świateł.
export const BARWA = { plazma: new Vector3(1.0, 0.37, 0.40), ogien: new Vector3(1.6, 0.6, 0.15) };
const SWIATLA = [-0.92, -0.45, 0.05, 0.55, 1.15];   // miejsca świateł wzdłuż strumienia (−1 dziób … 1 rufa)

/** Ile pary daje lot: smugi, stożek przy prędkości dźwięku. Wilgoć jest w gęstym powietrzu, więc wysoko pary nie ma. */
export function paraLotu(s, out) {
  const wilgoc = sat((s.rho - 0.007) / 0.28) * sat((s.q - 1100) / 16500);
  const smugi = wilgoc * sat((s.mach - 0.44) / 0.38), nosnosc = sat(Math.abs(s.nosna) / 13 + Math.abs(s.alfa) * 1.6);
  out.smugi = smugi * Math.max(s.klapy * (0.45 + 0.55 * sat(Math.abs(s.nosna) / 10)), 0.25 + 0.75 * nosnosc);
  out.stozek = wilgoc * Math.exp(-((s.mach - 1.06) ** 2) / 0.030);
  return out;
}

// Dorobiona klapa (`hamulce`) nie jest częścią kadłuba: jej `o` to płyta, na której stoi. Pole dostaje ją jako prostokąt.
function policzPole(d, klapy, hamulce, komorek, gotowe) {
  const T = d.glb.trafienia, obrys = { x0: d.obrys.x0, x1: d.obrys.x1, y0: d.obrys.y0, y1: d.obrys.y1, z0: d.obrys.z0, z1: d.obrys.z1 };
  const osobne = new Set(hamulce), lista = klapy.map(k => (osobne.has(k) ? { osobna: true, h: k.h, os: k.os, m: k.m, n: k.n, dl: k.dl, szer: k.szer, kat: k.kat }
    : { o: k.o, z: k.z || [], h: k.h, os: k.os, kat: k.kat }));
  const naStronie = () => { const p = poleOdleglosci(T, obrys, lista, komorek); p.dane = polowki(p.dane); p.ziarno = szumNiebieski(); gotowe(p); };
  if (typeof Worker === 'undefined') { naStronie(); return; }
  const w = new Worker(new URL('./poleOdleglosci.worker.js', import.meta.url), { type: 'module', name: 'ogien-pole' });
  w.onmessage = ({ data }) => { w.terminate(); gotowe(data); };
  w.onerror = e => { w.terminate(); console.warn('[ogień] pole odległości bez workera: ' + (e.message || e)); naStronie(); };
  w.postMessage({ T: { pos: T.pos, tri: T.tri, triStart: T.triStart }, obrys, klapy: lista, komorek });
}

/**
 * `grupa` ma ramę płyt gracza. Zwraca `ustaw(s, czas, slonce, obraz)`: migawka lotu albo null, czas obrazu, sinus wysokości Słońca
 * i `ObrazOkretu` gracza (żar płyt). `ustaw.wlacz(false)` gasi całość (dawny wygląd z F2).
 * `opcje` ma tylko bryła spoza floty (Iglica, `dema/ladowanie-cytadeli/plazmaGry.js`): `klapy` — gotowa lista w układzie `hamulce`,
 * `komorek`, `pokladu`, `dookola` — do gazu i plazmy, `ogon` — najkrótszy ogon w długościach bryły, `iskry(d, klapy, los)` — własne miejsca startu iskier, `wielkoscIskier`, `para: false` — parę rysuje ktoś inny, `jony` 0…1 — najmniejszy udział różu.
 */
export function ogienOkretu(core, grupa, d, opcje = {}) {
  const { klapy, hamulce = [] } = opcje.klapy ? { klapy: opcje.klapy, hamulce: opcje.klapy } : klapyModelu(d);
  const gaz = gazOkretu(d.obrys, opcje), plazma = plazmaOkretu(gaz, opcje), isk = iskryOgnia(d, klapy, gaz.u, () => fxRandom.next(), opcje.iskry, opcje.wielkoscIskier);
  const o = d.obrys, f = (o.x1 - o.x0) / WZORZEC, hx = (o.x1 - o.x0) / 2, hy = (o.y1 - o.y0) / 2, hz = (o.z1 - o.z0) / 2;
  const { u } = gaz, w = new Vector3(-1, 0, 0), e = [u.e1.value, u.e2.value, u.e3.value], para = { smugi: 0, stozek: 0 };
  const zasieg = q => Math.abs(q.x) * hx + Math.abs(q.y) * hy + Math.abs(q.z) * hz;
  const bezPary = opcje.para === false;
  if (!bezPary) grupa.add(gaz.siatka);
  grupa.add(plazma.siatka, isk.siatka);
  if (!bezPary) core.warmup.add({ name: gaz.siatka.name, objects: () => [gaz.siatka], layer: 0, phase: 'loading' });
  core.warmup.add({ name: plazma.siatka.name, objects: () => [plazma.siatka], layer: 0, phase: 'loading' });
  core.warmup.add({ name: isk.siatka.name, objects: () => [isk.siatka], layer: 0, phase: 'loading', variant: WARIANT_INSTANCJI });
  // Gaz w strumieniu nie zależy od czasu, tylko od kierunku prądu i klap: w równym locie kernel stoi.
  const policzone = new Float64Array(5).fill(NaN);
  function nowyStrumien() {
    const Q = policzone, k = u.moc.value.w;
    if (Math.abs(Q[0] - w.x) + Math.abs(Q[1] - w.y) + Math.abs(Q[2] - w.z) < 0.0025 && Math.abs(Q[3] - k) < 0.004 && Q[4] === +gotowe) return false;
    Q[0] = w.x; Q[1] = w.y; Q[2] = w.z; Q[3] = k; Q[4] = +gotowe;
    return true;
  }
  let gotowe = false, wlaczony = true, styl = 'plazma', t = NaN, droga = 0, klatka = 0, zar = 0, ogien = 0, bylZar = false, P = null;
  policzPole(d, klapy, hamulce, opcje.komorek, p => { wgrajPole(gaz, p); gotowe = true; });
  const swiat = new Vector3();
  core.addFxStep?.({ name: 'ogień w atmosferze', order: 11,
    warm(ctx) { ctx.renderer.compute(gaz.kernel); },
    update(ctx) { if ((gaz.siatka.visible || plazma.siatka.visible) && grupa.visible && nowyStrumien()) ctx.renderer.compute(gaz.kernel); },
    lights(ctx) {
      if (!(ogien > 0.02) || !grupa.visible || !ctx.grid) return;
      const m = grupa.matrixWorld, a = u.zasieg.value, G = ctx.grid;
      for (let i = 0; i < SWIATLA.length; i++) {
        // pod kadłubem, bo tam jest najgorętszy gaz
        swiat.copy(u.srodek.value).addScaledVector(e[0], SWIATLA[i] * a.x);
        swiat.z -= hz + 40 * f;
        swiat.applyMatrix4(m);
        const moc = ogien * (1.25 - 0.45 * SWIATLA[i]) * (0.86 + 0.14 * Math.sin(droga * (0.021 + 0.004 * i) + i * 2.1));
        G.add(swiat.x - G.originX, swiat.y - G.originY, swiat.z, 620 * f, 6 * BARWA[styl].x * moc, 6 * BARWA[styl].y * moc, 6 * BARWA[styl].z * moc, 0.5);
      }
    } });

  function zgas() { gaz.siatka.visible = plazma.siatka.visible = isk.siatka.visible = false; ogien = 0; }
  function poszycie(obraz) {
    const Q = obraz?.partie;
    if (P && P !== Q) P.ustawZar(null);
    P = Q ?? null;
    if (!P?.ustawZar || !wlaczony || (zar < 0.002 && ogien < 0.002)) { if (bylZar) P?.ustawZar(null); bylZar = false; return; }
    bylZar = true;
    const c = u.srodek.value;
    P.ustawZar(w, zar, ogien, c.dot(w) - zasieg(w), f, 0.88 + 0.12 * Math.sin(droga * 0.031) * Math.sin(droga * 0.0173 + 1), BARWA[styl]);
  }

  function ustaw(s, czas, slonce, obraz) {
    const dt = Number.isFinite(t) ? Math.min(0.25, Math.max(0, czas - t)) : 0;
    t = czas;
    const jest = !!s && gotowe && !s.naGruncie && !s.rozbity, leci = jest && wlaczony, cel = jest ? ogienZLotu(s) : 0;
    zar = krokZaru(zar, cel, dt);
    ogien = wlaczony ? cel : 0;
    if (!leci || s.predkosc < 60) { zgas(); poszycie(obraz); return; }
    if (!bezPary) paraLotu(s, para);
    if (Math.max(ogien, para.smugi, para.stozek) < 0.004) { zgas(); poszycie(obraz); return; }
    // osie strumienia: e1 z prądem, e2 możliwie wzdłuż burty
    const x = s.przeplywX, y = s.przeplywY, z = s.przeplywZ, l = Math.sqrt(x * x + y * y + z * z);
    if (l > 0.5) w.set(x / l, y / l, z / l);
    e[0].copy(w);
    if (Math.abs(w.y) < 0.95) e[1].set(-w.x * w.y, 1 - w.y * w.y, -w.z * w.y); else e[1].set(1 - w.x * w.x, -w.y * w.x, -w.z * w.x);
    e[1].normalize();
    e[2].crossVectors(e[0], e[1]);
    u.zasieg.value.set(zasieg(e[0]) + 80 * f, zasieg(e[1]) + 140 * f, zasieg(e[2]) + 140 * f, f);
    // Plazma pulsuje jasnością w całości, a kształt promieni trzyma. Cienką warstwę widać od początku wejścia (tak jest na filmie ze Starshipa).
    const rozowa = styl === 'plazma', puls = rozowa ? 0.88 + 0.12 * Math.sin(droga * 0.017) * Math.sin(droga * 0.0061 + 1) : 1;
    u.plomien.value = rozowa ? 0 : 1;
    isk.sila.value = rozowa ? 0.2 : 1;
    u.moc.value.set(rozowa ? Math.pow(ogien, 0.75) * puls : ogien * sat(0.25 + 3 * ogien), para.smugi, para.stozek, s.klapy);
    const jony = Math.max(opcje.jony ?? 0, sat((Math.log10(1 + s.elektrony) - 17) / 3.5));
    // Ogon rośnie razem z ogniem od rufy. Sama para potrzebuje krótkiego.
    u.ogon.value.set(WZORZEC * f * Math.max(0.55 * Math.max(para.smugi, 0.3), OGON * ogien * (0.45 + 0.55 * ogien), opcje.ogon ?? 0), -0.02 * u.zasieg.value.x / f,
      0.04 + 0.96 * sat((slonce + 0.1) * 2.8), jony);
    // Gaz w obrazie płynie wolniej niż okręt leci: przy 5 km/s włókna zlewałyby się w szum.
    droga = (droga + dt * Math.min(2400, Math.max(300, 0.48 * s.predkosc)) / Math.sqrt(f)) % 1e7;
    u.fazy.value.set(ulamek(0.5 * droga / 1150), ulamek(droga / 760), ulamek(1.45 * droga / 330), ulamek(0.61803398875 * (klatka = (klatka + 1) % 4096)));
    isk.czas.value = czas % 3600;
    isk.spod.value = s.klapy * sat((s.zapas - 55) / 185);
    gaz.siatka.visible = !rozowa || Math.max(para.smugi, para.stozek) >= 0.004;
    plazma.siatka.visible = rozowa && ogien >= 0.004;
    isk.siatka.visible = ogien > 0.02;
    poszycie(obraz);
  }
  /** Poza strefą lotu: wszystko gaśnie od razu, także żar poszycia. */
  ustaw.zgas = () => { zgas(); zar = 0; if (bylZar) P?.ustawZar(null); bylZar = false; };
  ustaw.wlacz = wl => { wlaczony = !!wl; };
  /** Wygląd ognia: 'plazma' albo 'ogien' (płomienie). */
  ustaw.styl = v => { styl = v === 'ogien' ? 'ogien' : 'plazma'; };
  ustaw.plazma = plazma; ustaw.gaz = gaz; ustaw.iskry = isk; ustaw.stan = () => ({ gotowe, zar, ogien, smugi: para.smugi, stozek: para.stozek });
  return ustaw;
}
