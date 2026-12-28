// Budowa miasta — ROBOTY W BUDOWLACH: kto stoi na półkach bazy, pracuje przy stanowisku, jedzie windą. Miejsca niesie JSON modelu budowli w polu `roboty`,
// a rysuje je ten sam zestaw co roboty na ulicach (`dema/pojazdy-miasta/pojazdy3D.js`): trzy poziomy szczegółu, ruch, światła, bez nowych rysunków i potoków.
//
//   const wBudowlach = utworzRobotyBudowli({ poj: pojazdy, partie: budynki.partie });
//   wBudowlach.klatka({ kamera, wysokosc: pikseleKadru, noc, czas });      // co klatkę, przed `pojazdy.aktualizuj`
//
// MIEJSCE to [x, y, z, kurs, numer, ruch, element | null, cień?] w układzie budowli: metry i radiany, kurs 0 to +X, z to podłoga pod stopami. NUMER jest z tabeli `ROBOTY`
// agentów; chodzący bez własnego modelu stoi na razie jako Pierścień, a ciężka maszyna się nie rysuje. RUCH: 0 stoi i rozgląda się, 1 idzie, 2 niesie, 3 pracuje,
// 4 ładuje się (bez ruchu, głowa w dół, obręcz powoli przygasa i jaśnieje). ELEMENT to nazwa części z pola `ruch` tego samego modelu: robot jedzie razem z nią, bo procesor liczy ten sam wzór co karta (`ruchTn.js`).
// Idzie tylko na części, która się przesuwa; bez niej stoi.
//
// KIEDY ICH WIDAĆ: budowla jest skończona (nie drukuje się i nie leży w gruzach), część z `element` jest widoczna w tym stanie budowli (`maska`), do miejsca nie doszedł pożar,
// a robot ma na ekranie co najmniej kilka pikseli. Próg każdego jest inny, więc z daleka tłum rzednie
// zamiast znikać naraz. Budowle bierze z rekordów partii (`zapisz` w `budynki3D.js`), bez haków: przegląd idzie co `CO_ILE` s i patrzy tylko na modele z tym polem.
// CIEŃ sylwetki kończy się miękko `ZASIEG_CIENIA` metrów od stóp, bo z półki albo tarasu padałby dalej w powietrze. Miejsce z dużą podłogą dookoła podaje większą ósmą liczbę. Bez DOM i `window`.
import * as THREE from 'three/webgpu';
import { R, REKORD, SW } from '../pojazdy-miasta/dane.js';
import { modeleRobotow, utworzRuchRobotow } from '../pojazdy-miasta/roboty.js';
import { MODEL_ROBOTA, ROBOTY } from '../../src/game/cityBuilder/agenciLiczby.js';
import { drogaOgnia, odczytajKod } from './ogienNaScianie.tsl.js';
import { RUCH_TN, fazaCzesci, fazaRuchuTn, zarejestrujRuchyTn } from './ruchTn.js';

/** Wzrost na ekranie [px], przy którym pojawia się pierwszy i ostatni robot; najwięcej naraz; jaka część puli pojazdów zostaje dla ulic. */
export const WIDOK_ROBOTOW = Object.freeze({ odPx: 4.5, doPx: 7.5, maks: 1200, dlaUlic: 0.25 });
/** Przegląd budowli [s], światło pod dachem nocą 0…1, o ile niższy próg zdejmuje robota, wolniej niż tyle [m/s] robot na części stoi. */
const CO_ILE = 0.3, LATARNIA = 0.35, ZAPAS = 0.92, IDZIE_OD = 0.12;
/** Zasięg cienia robota [m], gdy miejsce nie podaje swojego. */
const ZASIEG_CIENIA = 1.3;
/** Numer ruchu „ładuje się”. */
const LADUJE = 4;
/** Pola rekordu budowli, z których korzysta ten moduł. */
const B = Object.freeze({ x: 0, y: 1, cos: 2, sin: 3, ziarno: 4, stan: 5, zegar: 6, z: 7, scena: 9, druk: 10 });
const f32 = Math.fround, ulamek = (v) => v - Math.floor(v), gladko = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Stały los 0…1 z trzech liczb (wzór jak `hasz31` na karcie). */
function hasz(x, y, z) {
  const [a, b, c] = [x, y, z].map((v) => { const p = f32(f32(v) * f32(0.1031)); return f32(p - Math.floor(p)); }), k = f32(31.32);
  const d = f32(f32(f32(a * f32(c + k)) + f32(b * f32(b + k))) + f32(c * f32(a + k))), w = f32(f32(f32(a + d) + f32(b + d)) * f32(c + d));
  return f32(w - Math.floor(w));
}

/**
 * Ruch części `nazwa` w jednym egzemplarzu budowli: funkcja (faza, p = [x, y, z], k = [x, y]), która zmienia punkt i kierunek w miejscu. `ziarno` jest z rekordu budowli.
 * Zna ruchy z zegara miasta (`przesuw`, `obrot`, `wahadlo`) i `stoi`, także z częścią nadrzędną; dla innych i dla nieznanej nazwy zwraca null.
 */
export function ruchCzesci(raport, nazwa, ziarno) {
  const lista = Array.isArray(raport?.ruch) ? raport.ruch.filter((r) => r && typeof r === 'object') : [], od = zarejestrujRuchyTn(raport), lancuch = [];
  if (od === null) return null;
  for (let i = lista.findIndex((r) => r.nazwa === nazwa); i >= 0; i = lista[i].rodzic ? lista[i].rodzic - 1 : -1) {
    const r = lista[i], przesuw = r.typ === 'przesuw' || r.typ === 'stoi'; if ((!przesuw && r.typ !== 'obrot' && r.typ !== 'wahadlo') || lancuch.length > 4) return null;
    const cykli = r.okres > 0 ? Math.max(1, Math.round(RUCH_TN.baza / r.okres)) : 0, h = fazaCzesci(od + i + 1, ziarno);
    lancuch.push({ typ: przesuw ? 'przesuw' : r.typ, s: r.srodek, os: r.os, zakres: (r.zakres || 0) * (przesuw ? 1 : Math.PI / 180), postoj: Math.min(0.45, r.postoj || 0), h, tempo: cykli + Math.floor((h * 2 - 1) * Math.floor(cykli * RUCH_TN.rozrzut + 0.5) + 0.5) });
  }
  if (!lancuch.length) return null;
  return (faza, p, k) => {
    for (const { typ, s, os: [ox, oy, oz], zakres, postoj, h, tempo } of lancuch) {
      const cykl = ulamek(faza * tempo + h), tam = gladko(postoj, 1 - postoj, 1 - Math.abs(cykl * 2 - 1)) * zakres;
      if (typ === 'przesuw') { p[0] += ox * tam; p[1] += oy * tam; p[2] += oz * tam; continue; }
      const kat = typ === 'obrot' ? cykl * 2 * Math.PI : tam, cs = Math.cos(kat), sn = Math.sin(kat), j = 1 - cs;
      const x = p[0] - s[0], y = p[1] - s[1], z = p[2] - s[2], a = (ox * x + oy * y + oz * z) * j, kx = k[0], ky = k[1], b = (ox * kx + oy * ky) * j;
      p[0] = s[0] + x * cs + (oy * z - oz * y) * sn + ox * a; p[1] = s[1] + y * cs + (oz * x - ox * z) * sn + oy * a; p[2] = s[2] + z * cs + (ox * y - oy * x) * sn + oz * a;
      k[0] = kx * cs - oz * ky * sn + ox * b; k[1] = ky * cs + oz * kx * sn + oy * b;
    }
  };
}

/** W których wydarzeniach (bity 0…7) widać część `nazwa`: `maska` jej i części nadrzędnych; 255 — zawsze. */
function maskaCzesci(raport, nazwa) {
  const lista = Array.isArray(raport.ruch) ? raport.ruch.filter((r) => r && typeof r === 'object') : []; let m = 255;
  for (let i = lista.findIndex((r) => r.nazwa === nazwa), n = 0; i >= 0 && n < 6; i = (lista[i].rodzic || 0) - 1, n++) m &= lista[i].maska || 255; return m;
}
/** Faza części jednej budowli z pola zegara jej rekordu (`zegarBudowli` w `ruchTn.js`): bez prądu część stoi w podanym miejscu. */
const fazaBudowli = (z, faza) => (z < -0.5 ? -z - 1 : ulamek(faza - Math.max(z - 1, 0) + 1));

/** `poj` — `utworzPojazdy` z zestawem robotów, `partie` — mapa partii budynków (`utworzBudynki(…).partie`). */
export function utworzRobotyBudowli({ poj, partie }) {
  const { rek, M } = poj, pojemnosc = rek.length / REKORD, ruchy = utworzRuchRobotow({ rek, modele: M }), nr = modeleRobotow(poj.nr);
  /** Raport modelu → jego miejsca; id budowli → jej roboty; roboty na ruchomych częściach. */
  const spisy = new WeakMap(), stoja = new Map(), ruchome = [];
  const wId = new THREE.Matrix4(), oko = new THREE.Vector3(), os = new THREE.Vector3(), P3 = [0, 0, 0], K2 = [1, 0];
  const stats = { budowli: 0, robotow: 0, ruchomych: 0, ms: 0 };
  let ostatni = -1e9, przebieg = 0, nocB = -1, czasB = 0, ciasno = 1;

  /** Miejsca modelu partii, czytane raz na raport. Wpis z zepsutą liczbą albo rodzajem bez modelu odpada. */
  function miejsca(raport) {
    let lista = spisy.get(raport); if (lista) return lista;
    lista = []; spisy.set(raport, lista);
    raport.roboty.forEach((q, i) => {
      if (!Array.isArray(q) || q.length < 6 || !q.slice(0, 6).every(Number.isFinite)) return;
      const [x, y, z, kurs, numer, ruch, element = null, cien = ZASIEG_CIENIA] = q, model = nr[numer] >= 0 ? nr[numer] : ROBOTY[numer]?.jak === 'chodnik' ? nr[MODEL_ROBOTA] : -1;
      if (model >= 0) lista.push({ x, y, z, kurs, model, wzrost: M[model].pudlo[1][2], ruch: ruch === 1 && !element ? 0 : ruch, element, cien: cien >= 0 ? cien : ZASIEG_CIENIA, maska: element ? maskaCzesci(raport, element) : 255, los: hasz(i * 1.7 + 0.3, x * 3.1, y * 2.3) });
    });
    return lista;
  }
  function zdejmij(Q, i) {
    const s = Q.sloty[i]; if (s < 0) return;
    poj.usun(s); Q.sloty[i] = -1; stats.robotow--;
    if (Q.lista[i].element) { const j = ruchome.findIndex((q) => q.slot === s); if (j >= 0) ruchome.splice(j, 1); }
  }
  const zdejmijWszystkich = (Q) => { for (let i = 0; i < Q.sloty.length; i++) zdejmij(Q, i); };
  /** Punkt `P3` i kierunek `K2` z układu budowli do rekordu robota. */
  function postaw(slot, Q) {
    const o = slot * REKORD; rek[o + R.x] = Q.x + P3[0] * Q.c - P3[1] * Q.s; rek[o + R.y] = Q.y + P3[0] * Q.s + P3[1] * Q.c; rek[o + R.z] = Q.z + P3[2]; rek[o + R.kurs] = Q.obrot + Math.atan2(K2[1], K2[0]);
  }
  const zModelu = (m) => { P3[0] = m.x; P3[1] = m.y; P3[2] = m.z; K2[0] = Math.cos(m.kurs); K2[1] = Math.sin(m.kurs); };

  function przeglad(kamera, wysokosc, noc, czas) {
    przebieg++; poj.grupa.updateMatrixWorld(); wId.copy(poj.grupa.matrixWorld).invert(); oko.setFromMatrixPosition(kamera.matrixWorld).applyMatrix4(wId);
    // piksele na metr jak w `poj.aktualizuj`; w kamerze równoległej wielkość nie zależy od odległości, więc liczy się odległość od osi kadru
    const orto = kamera.isOrthographicCamera === true, sk = orto ? wysokosc * kamera.zoom / (kamera.top - kamera.bottom) : wysokosc * 0.5 * kamera.projectionMatrix.elements[5];
    const kadr = orto ? 0.6 * Math.sqrt((kamera.right - kamera.left) ** 2 + (kamera.top - kamera.bottom) ** 2) / kamera.zoom : 0;
    if (orto) os.setFromMatrixColumn(kamera.matrixWorld, 2).transformDirection(wId);
    const px = (wzrost, x, y, z) => {
      const dx = x - oko.x, dy = y - oko.y, dz = z - oko.z, q = dx * dx + dy * dy + dz * dz; if (!orto) return wzrost * sk / Math.sqrt(q + 0.1);
      const w = dx * os.x + dy * os.y + dz * os.z; return q - w * w < kadr * kadr ? wzrost * sk : 0;
    };
    // brak miejsc: próg rośnie, aż zostaną najbliżsi
    const doPuli = pojemnosc * (1 - WIDOK_ROBOTOW.dlaUlic), zajete = Math.max(stats.robotow / WIDOK_ROBOTOW.maks, poj.ile / doPuli); ciasno = zajete >= 1 ? Math.min(12, ciasno * 1.25) : zajete < 0.6 ? Math.max(1, ciasno / 1.1) : ciasno;
    for (const P of partie.values()) {
      const raport = P.lista?.size ? P.bliska?.raport : null; if (!raport?.roboty?.length || !P.zrodlo || P.pa.rek <= B.druk) continue;
      const lista = miejsca(raport), d = P.zrodlo;
      for (let n = 0; n < P.nZr; n++) {
        const o = n * P.pa.rek, id = P.ids[n], x = d[o + B.x], y = d[o + B.y], c = d[o + B.cos], s = d[o + B.sin], z = d[o + B.z]; let Q = stoja.get(id);
        // drukuje się, leży w gruzach albo został z niej szkielet: niżej schodzą z niej wszyscy; paląca się traci tylko tych, do których doszedł ogień
        const stan = d[o + B.stan], druk = d[o + B.druk], ogien = odczytajKod(stan, druk), scena = 1 << (Math.floor(d[o + B.scena] + 1e-3) & 7); if (druk > 0 || ogien?.ruina || (stan > 1.5 && !ogien)) continue;
        const poza = (m) => !(m.maska & scena) || (!!ogien && ogien.front > 0 && drogaOgnia(m.x - ogien.zrodlo[0], m.y - ogien.zrodlo[1], m.z + 1 - ogien.zrodlo[2]) * 0.86 < (ogien.front + 0.1) * ogien.zasieg);
        if (Q && (Q.lista !== lista || Q.x !== x || Q.y !== y || Q.z !== z || Q.c !== c || Q.s !== s)) { zdejmijWszystkich(Q); Q = undefined; }
        if (!Q) stoja.set(id, (Q = { lista, x, y, z, c, s, obrot: Math.atan2(s, c), ziarno: d[o + B.ziarno], sloty: new Int32Array(lista.length).fill(-1), przebieg: 0, zegar: 1 }));
        Q.przebieg = przebieg; Q.zegar = druk ? 1 : d[o + B.zegar]; Q.stoi = stan > 1.5;      // jak na karcie: przy pożarze zegar jest wspólny, a części stają
        for (let i = 0; i < lista.length; i++) {
          const m = lista[i], prog = (WIDOK_ROBOTOW.odPx + (WIDOK_ROBOTOW.doPx - WIDOK_ROBOTOW.odPx) * m.los) * ciasno, wPx = px(m.wzrost, x + m.x * c - m.y * s, y + m.x * s + m.y * c, z + m.z);
          if (Q.sloty[i] >= 0) { if (wPx < prog * ZAPAS || poza(m)) zdejmij(Q, i); continue; }
          if (wPx < prog || poza(m) || stats.robotow >= WIDOK_ROBOTOW.maks || poj.ile >= doPuli) continue;
          const slot = poj.dodaj(m.model, { ziarno: m.los, pochylenie: m.cien, swiatla: SW.pozycyjne | SW.wBudowli | (m.ruch === LADUJE ? SW.laduje : 0), latarnia: noc * LATARNIA }); if (slot < 0) continue;
          Q.sloty[i] = slot; stats.robotow++; ruchy.nowy(slot, m.los); zModelu(m);
          const jedz = m.element && ruchCzesci(raport, m.element, Q.ziarno); if (jedz) { jedz(Q.stoi ? 0 : fazaBudowli(Q.zegar, fazaRuchuTn()), P3, K2); ruchome.push({ Q, m, slot, jedz, x: NaN, y: NaN, v: 0, kurs: NaN }); }
          postaw(slot, Q); ruchy.ustaw(slot, m.ruch, czas);
        }
      }
    }
    for (const [id, Q] of stoja) if (Q.przebieg !== przebieg) { zdejmijWszystkich(Q); stoja.delete(id); }
    stats.budowli = stoja.size;
  }

  /** `wysokosc` — wysokość kadru w pikselach, `noc` 0…1, `czas` [s] ten sam co w `poj.aktualizuj`. */
  function klatka({ kamera, wysokosc, noc = 0, czas = 0 }) {
    const t0 = performance.now(), dt = Math.max(0, Math.min(0.1, czas - czasB)); czasB = czas;
    if (czas - ostatni >= CO_ILE || czas < ostatni) { ostatni = czas; przeglad(kamera, wysokosc, noc, czas); }
    if (Math.abs(noc - nocB) > 0.02) { nocB = noc; for (const Q of stoja.values()) for (const s of Q.sloty) if (s >= 0) rek[s * REKORD + R.latarnia] = noc * LATARNIA; }
    const faza = fazaRuchuTn();
    for (const q of ruchome) {
      const { Q, m, slot } = q, o = slot * REKORD; zModelu(m); q.jedz(Q.stoi ? 0 : fazaBudowli(Q.zegar, faza), P3, K2); postaw(slot, Q);
      if (m.ruch !== 1 && m.ruch !== 2) continue;
      // idzie razem z częścią: krok bierze się z przebytej drogi, więc gdy część staje, robot też staje; patrzy tam, dokąd jedzie
      const dx = rek[o + R.x] - q.x, dy = rek[o + R.y] - q.y, l = Math.sqrt(dx * dx + dy * dy); q.x = rek[o + R.x]; q.y = rek[o + R.y];
      if (l < 2 && dt > 0) { q.v += (l / dt - q.v) * Math.min(1, dt * 6); rek[o + R.obrot] = (rek[o + R.obrot] + l) % 4096; if (l > 1e-4) q.kurs = Math.atan2(dy, dx); }
      if (q.kurs === q.kurs) rek[o + R.kurs] = q.kurs;
      ruchy.ustaw(slot, m.ruch === 1 && q.v < IDZIE_OD ? 0 : m.ruch, czas);
    }
    stats.ruchomych = ruchome.length; stats.ms = performance.now() - t0; return stats;
  }
  /** Zdejmuje wszystkich. */
  function wyczysc() { for (const Q of stoja.values()) zdejmijWszystkich(Q); stoja.clear(); stats.budowli = 0; ostatni = -1e9; }
  return { klatka, wyczysc, stats };
}
