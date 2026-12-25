// KOLEJ W MIEŚCIE A, ROZSTAWIENIE (czyste, bez three): które części stoją w którym miejscu lewego pokładu, zjazdów, komór, toru głównego pod kanałem i rampy portu.
// Czyta je obraz (`src/3d/tor21/siecToru21.js`) i pole kolizji (`ringStocznia/bryly21/tor21.js`): jedno rozstawienie, więc okręt uderza dokładnie w to, co widać. Liczy się raz na trasę. Co stoi na pokładzie i pod nim, mówi `lewa21.js`; tor główny i rampę — `tunelA21.js`; nazwy części — pole `siec` opisu (`zSiecia21` w `zestaw21.js`).
//
// Element: { c (część), s (droga ringu), x, y, z (od środka ringu), kurs, kat, skala (ujemna — lustro), bok, gieta (numer miejsca w buforze gięcia albo −1), nr (zestaw świateł wnętrza),
// osw (`OSWIETLENIE`), lico (droga lica portalu), strefa (przesunięcie drogi dla karty) }.
//
// DROGA DLA KARTY. Światło platformy pada na szynę w tej samej drodze. Na lewym pokładzie i pod nim biegną obok siebie dwie albo trzy szyny, więc każda ma własną strefę: tor główny 0,
// szyna gracza `STREFA.gracz`, szyna kolejki `STREFA.kolejka`. Obie są wielokrotnością `OKRES_DROGI`, a shader odejmuje ją, gdy pyta o cień i otwory pokładu.
import { MODULY_LEWA, POKLAD_LEWY, PROFILE_ZJAZDU, bokZjazdu, zZjazdu } from '../ringStocznia/lewa21.js';
import { otworRampy21 } from '../ringStocznia/krawedziePrzerwy21.js';
import { MOST_A, WYRZUT_PORT, otworyPortu21, szynaPortu } from './tunelA21.js';
import { KLAPA_KOLEJKI, Z_TORU } from './trasa21.js';
import { OSWIETLENIE, RODZAJ, TRYB } from './stale21.js';

export const OKRES_DROGI = 5e5, STREFA = Object.freeze({ glowny: 0, gracz: 3 * OKRES_DROGI, kolejka: 4 * OKRES_DROGI });
/** Powierzchnia lewego pokładu i spód dna kanału [m]. */
export const Z_POKLADU = POKLAD_LEWY.z, DNO = -2740;
/** Pierwsze przęsło za nawą rampy portu: dalej zaczyna się komora PORTU. Przęsła iglicy, którą zejście spod Bramy schodzi na tor główny, i jej koniec. */
export const PRZESLO_KOMORY = 23, IGLICA_ZEJSCIA = Object.freeze({ od: 180, do: 191, ruch: .74 });
/** O tyle szyna odcinka leży nad szyną główną tam, gdzie na nią nachodzi [m]: rozjazd, a nie dwie powierzchnie w jednym miejscu. */
const NAD_GLOWNA = 4;
/** Koniec szyny pustych platform pod portem i liczba przęseł z bocznymi tunelami za nawą. */
const KONIEC_PUSTYCH = 9000, BOCZNYCH = 9, L = 1892;

/**
 * Wygięcie części wzdłuż krzywej `f(s, wy)` → wy[0] bok, wy[1] wysokość [m]. Środek części staje w drodze `s`, a jej końce trafiają w drogi `s` ± dl / 2; `modul` — długość modelu.
 * Zwraca pola miejsca (`wpiszMiejsce` w `luk21.js`) i skalę wzdłuż toru: na zjeździe szyna jest dłuższa od drogi po ringu.
 */
export function zegnij(o, f, s, dl, modul, wy = {}) {
  const q = [0, 0], P = (t) => { f(t, q); const a = o.kat - t / o.r, R = o.r + q[0]; return [R * Math.cos(a), R * Math.sin(a), q[1]]; };
  const norma = (d) => { const n = Math.hypot(...d); return d.map((v) => v / n); }, kierunek = (t) => { const a = P(t - 1), b = P(t + 1); return norma([b[0] - a[0], b[1] - a[1], b[2] - a[2]]); };
  const osie = (d) => { const p = Math.hypot(d[0], d[1]), c = d[0] / p, t = d[1] / p; return { lewo: [-t, c, 0], gora: [-c * d[2], -t * d[2], p] }; }, il = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const h = dl / 2, S = P(s), A = P(s - h), B = P(s + h), T = norma(B.map((v, i) => v - A[i])), O = osie(T), dA = A.map((v, i) => v - S[i]), dB = B.map((v, i) => v - S[i]), xA = -il(dA, T), xB = il(dB, T), x = (xA + xB) / 2, d = (xB - xA) / 2;      // `d` — środek cięciwy leży obok drogi `s` tam, gdzie nachylenie się zmienia
  // oś części leży wzdłuż cięciwy, więc oba końce odchodzą od niej tak samo i jedna krzywizna trafia w oba także tam, gdzie łuk szybko się zacieśnia (szczyt zjazdu)
  const kr = (os) => (il(dA, os) + il(dB, os)) / (x * x), OA = osie(kierunek(s - h)), OB = osie(kierunek(s + h));
  wy.x = S[0] + T[0] * d; wy.y = S[1] + T[1] * d; wy.z = S[2] + T[2] * d; wy.kurs = Math.atan2(T[1], T[0]); wy.kat = Math.asin(T[2]); wy.ky = kr(O.lewo); wy.kz = kr(O.gora); wy.skret = (Math.asin(il(OB.lewo, O.gora)) - Math.asin(il(OA.lewo, O.gora))) / (xA + xB); wy.skala = 2 * x / modul; return wy;
}

/**
 * Rekord elementu. Wszystkie mają te same pola w tej samej kolejności, a ułamkowe zaczynają od ułamka: gdy choć jeden (iglica, ramię, klapa) dostałby inny kształt, silnik pakowałby
 * w klatce każdą odczytaną liczbę osobno (zmierzone 44 kB śmieci na klatkę).
 */
export class Element {
  id = ''; c = null; grupa = null; szyna = null; pudlo = null; przezOtwor = false; ruchome = false; tryb = 0; gieta = -1; nr = 0; osw = 0; rodzaj = 0; strefa = 0; r = 0;
  s = .5; x = .5; y = .5; z = .5; kurs = .5; kat = .5; skala = .5; bok = .5; lico = .5; sx = .5; sy = .5; sz = .5; ck = .5; sk = .5; dl = .5; kat0 = .5; kurs0 = .5;
}

/** Numer zestawu świateł wnętrza razem z sąsiednimi przęsłami (jak `p.swiatla` w `rozklad21.js`). */
export const kodSwiatel = (nr, przed = nr, za = nr) => 8 * nr + 128 * przed + 2048 * za;

/**
 * `trasa` — z siecią, `opis` — po `zSiecia21`, `czesci` — opisy części rozkładu, `swiatla` — id części → numer zestawu linii, `pierwsze` — numer pierwszego wolnego miejsca w buforze gięcia.
 * → { elementy: { poklad, pod, rampa, ramiona }, przesla (tor główny pod miastem A), windy, windyStatkow, iglica, otwory (w pokładzie), wDnie, stopa, ileMiejsc, miejsca, braki }.
 */
export function utworzMiejscaSieci({ trasa, opis, czesci, swiatla, pierwsze }) {
  const { o, siec } = trasa, { lewa } = siec, S = opis.siec, K = o.krok, W = OSWIETLENIE, dlRampy = trasa.sKorony - trasa.sRampy, stopa = WYRZUT_PORT.korona + dlRampy, braki = new Set(), miejsca = [], odcinki = siec.stacje.map((q) => q.dane);
  const ZS = { rura: swiatla['rura-b'] ?? 0, ruraKolejki: swiatla['rura-kolejki'] ?? 0, niska: swiatla['komora-niska-a'] ?? 0, wysoka: swiatla['komora-wysoka-a'] ?? 0, tunel: swiatla['tunel-tn-serwis'] ?? 0, nawa: swiatla['tunel-tn-nawa'] ?? 0, przyRampie: swiatla['tunel-tn-przy-rampie'] ?? 0, boczne: swiatla['tunel-tn-boczne'] ?? 0 };
  const lustra = new Map();
  /** Ta sama część w lustrze: pełny model ma własną listę, bo potrzebuje odwróconej kolejności narożników; pule odwracają ją w shaderze. */
  const wLustrze = (c) => { let q = lustra.get(c.id); if (!q) lustra.set(c.id, q = { ...c, pelne: c.lustro?.pelne ?? c.pelne, pelneP: c.lustro?.pelneP ?? c.pelneP }); return q; };

  function nowy(id, s, { bok = 0, z = 0, obrot = 0, skala = 1, tryb = TRYB.prosto, nr = 0, osw = W.poklad, lico = NaN, strefa = STREFA.gracz, rodzaj = null, szyna = null } = {}) {
    const c = czesci.get(id); if (!c) { braki.add(id); return null; }
    const a = o.kat - s / o.r, R = o.r + bok, kurs = a - Math.PI / 2 + obrot, p = c.pudlo, pod = tryb === TRYB.podpora, sk = pod ? 1 : skala;
    const e = Object.assign(new Element(), { id, c: skala < 0 ? wLustrze(c) : c, s, x: R * Math.cos(a), y: R * Math.sin(a), z, kurs, kat: 0, skala, tryb, bok: bok || 2, nr, osw, lico, strefa, szyna, rodzaj: (rodzaj ?? (c.rodzaj === 'szyny' ? RODZAJ.szyny : RODZAJ.zwykly)) + nr + W.krok * osw });
    // kula wokół pudła (odsiew kadrem) i pudło w osiach części (odległości poziomów)
    const cx = (p[0] + p[3]) / 2 * sk, cy = (p[1] + p[4]) / 2, z0 = pod ? 0 : p[2], z1 = pod ? skala + 30 : p[5], c0 = Math.cos(kurs), s0 = Math.sin(kurs);
    e.sx = cx * c0 - cy * s0; e.sy = cx * s0 + cy * c0; e.sz = (z0 + z1) / 2; e.r = Math.ceil(Math.hypot((p[3] - p[0]) / 2 * sk, (p[4] - p[1]) / 2, (z1 - z0) / 2)); e.pudlo = pod ? [p[0], p[1], 0, p[3], p[4], z1] : p; e.ck = c0; e.sk = s0; return e;
  }
  /** Część wygięta po krzywej `f`. `swiat` — światła wnętrza liczą się od osi kanału (komora, tunel), inaczej od osi szyny (rura, pokład). */
  function gieta(id, s, dl, f, { swiat = false, lustro = false, ...reszta } = {}) {
    const c = czesci.get(id); if (!c) { braki.add(id); return null; }
    const e = nowy(id, s, reszta), g = zegnij(o, f, s, dl, c.dlugosc || dl), q = [0, 0], p = c.pudlo; f(s, q); e.x = g.x; e.y = g.y; e.z = g.z; e.kurs = g.kurs; e.kat = g.kat; e.skala = lustro ? -g.skala : g.skala; if (lustro) e.c = wLustrze(c);
    e.gieta = pierwsze + miejsca.length; e.tryb = TRYB.wiraz + e.gieta; e.bok = 2; e.sx = e.sy = e.sz = 0; e.r = Math.ceil(Math.hypot(Math.max(-p[0], p[3]) * g.skala, Math.max(-p[1], p[4]), Math.max(-p[2], p[5])));      // całkowite: argument ułamkowy to za każdym razem obiekt na stercie
    miejsca.push({ nr: e.gieta, roll: 0, skret: g.skret, ky: g.ky, kz: g.kz, kat: g.kat, bok: q[0], dy: swiat ? q[0] : 0, dz: swiat ? Infinity : 0 }); return e;
  }

  // ── Lewy pokład i to, co pod nim ──
  const poklad = [], pod = [], windy = [], windyStatkow = [], zajezdnia = [], nazwa = (id, odmiana) => { const w = S.odmiany[id]; return w ? w[odmiana] ?? w[0] : id; };
  const drogaGracza = (q) => { const p = PROFILE_ZJAZDU[q.profil], kres = q.bokDrogi.at(-1)[0]; return (s, wy) => { const b = bokZjazdu(q, s), n = Math.min(1, Math.max(0, (1100 - b) / 60)) * Math.min(1, Math.max(0, (kres - s) / L)); wy[0] = b; wy[1] = zZjazdu(p, s - q.szczyt) + NAD_GLOWNA * n * n * (3 - 2 * n); }; };
  const osGracza = (q) => { const p = PROFILE_ZJAZDU[q.profil]; return (s, wy) => { wy[0] = bokZjazdu(q, s); wy[1] = zZjazdu(p, s - q.szczyt); }; }, osKolejki = (q) => (s, wy) => { wy[0] = POKLAD_LEWY.kolejka; wy[1] = zZjazdu(PROFILE_ZJAZDU.kolejki, s - q.front); };
  const drogi = new Map(odcinki.map((q) => [q, { gracz: drogaGracza(q), os: osGracza(q), kolejka: osKolejki(q) }])), ostatni = (warunek) => { let w = null; for (const q of odcinki) if (warunek(q)) w = q; return w; };
  const komoraOd = (q) => q.komora[0] * K, komoraDo = (q) => (q.komora[1] + 1) * K, zestawKomory = (q) => (q.stacja ? ZS.niska : ZS.wysoka);
  /** Światło rzeczy na szynie w drodze `m`: pokład, portal, rura, komora, tunel. */
  function gdzieSwieci(q, m, dl, wykop, rura) {
    if (m + dl / 2 < wykop) return { osw: W.poklad };
    if (m >= komoraDo(q)) return { osw: W.zwykle, nr: kodSwiatel(ZS.tunel), swiat: true };
    if (m >= komoraOd(q)) return { osw: W.zwykle, nr: kodSwiatel(zestawKomory(q)), swiat: true };
    return { osw: m - dl / 2 > wykop ? W.zwykle : W.portal, nr: kodSwiatel(rura), lico: wykop };
  }
  function stawiaj(podPokladem, id, s, odmiana, zwrot, bok, dl) {
    const M = MODULY_LEWA[id]; if (M.zestaw !== 'tor') return;
    const cz = nazwa(id, odmiana), cel = podPokladem ? pod : poklad, q = podPokladem ? ostatni((w) => w.portal[1] - 2500 < s) : ostatni((w) => w.od - 60 <= s), kolejki = id === 'lacznica-szyna' || id === 'szyna-kolejki' || id === 'rura-kolejki';
    const wpisz = (e, grupa = q) => { if (e) { e.grupa = grupa; cel.push(e); } return e; };
    if (id === 'winda-gracza' || id === 'winda-statkow') {
      const statkow = id === 'winda-statkow', w = { q: Math.abs(bok) > 1 ? null : q, s, bok, strefa: statkow ? STREFA.kolejka : STREFA.gracz, a: o.kat - s / o.r, pomost: czesci.get(id + '-pomost'), klapa: czesci.get(id + '-klapa'), ruch: S.ruch[id], os: (statkow ? POKLAD_LEWY.kolejka : POKLAD_LEWY.szyna), postoj: null };
      for (const n of ['-pomost', '-klapa']) if (!czesci.has(id + n)) braki.add(id + n);
      if (!statkow) w.postoj = q.windy.reduce((a, b) => (Math.abs(b - s) < Math.abs(a - s) ? b : a)); (statkow ? windyStatkow : windy).push(w); wpisz(nowy(cz, s, { bok, strefa: w.strefa })); return;
    }
    if (kolejki && Math.abs(bok - POKLAD_LEWY.kolejka) > 1) { wpisz(nowy(cz, s, { bok, z: POKLAD_LEWY.zKolejki, strefa: STREFA.kolejka, skala: dl / (czesci.get(cz)?.dlugosc || dl) }), null); return; }      // tory postojowe zajezdni
    if (M.os === 'szyna') {
      const D = drogi.get(q), rura = id.startsWith('rura'), strefa = kolejki ? STREFA.kolejka : STREFA.gracz, wykop = kolejki ? q.wykopKolejki[1] : q.wykop[1], nrRury = kolejki ? ZS.ruraKolejki : ZS.rura;
      if (rura) { wpisz(gieta(cz, s, dl, kolejki ? D.kolejka : D.os, { nr: kodSwiatel(nrRury), osw: W.wnetrze, strefa, lustro: zwrot < 0 })); return; }
      const f = kolejki ? D.kolejka : D.gracz, plasko = s + dl / 2 <= (kolejki ? q.front : q.szczyt) + .01, sw = gdzieSwieci(q, s, dl, wykop, nrRury);
      wpisz(plasko ? nowy(cz, s, { bok, z: kolejki ? POKLAD_LEWY.zKolejki : POKLAD_LEWY.zSzyny, strefa, szyna: kolejki ? 'kolejka' : 'gracz', skala: dl / (czesci.get(cz)?.dlugosc || dl) }) : gieta(cz, s, dl, f, { ...sw, strefa, szyna: kolejki ? 'kolejka' : 'gracz' })); return;
    }
    if (id.startsWith('komora')) { wpisz(nowy(cz, s, { skala: zwrot < 0 ? -1 : 1, nr: kodSwiatel(zestawKomory(q)), osw: W.wnetrze, strefa: 0 })); return; }
    wpisz(nowy(cz, s, { bok }));      // wykop i portal: oś szyny z układu, wysokości bezwzględne
  }
  for (let k = -9; k <= o.przerwa.od; k++) { lewa.moduly(k, (...q) => stawiaj(false, ...q)); lewa.podPokladem(k, (...q) => stawiaj(true, ...q)); }
  // pylony pod szynami, które schodzą przez wysoką komorę, i wrota na końcu szyny kolejki
  for (const q of odcinki) {
    if (q.stacja) continue; const D = drogi.get(q), w = [0, 0], dno = Z_TORU - 690, nr = kodSwiatel(ZS.wysoka);
    // na wierzchu pylonu leży walec, a szyna opiera się na nim pochyłym spodem
    for (const [id, f, kres] of [['podpora-szyny', D.os, komoraDo(q)], ['podpora-kolejki', D.kolejka, q.stopaKolejki]]) { const P = S.podpory[id]; for (let s = komoraOd(q) + P.pierwsza; s < kres; s += P.co) { f(s + 1, w); const wyzej = w[1]; f(s - 1, w); const doPlyty = Math.hypot(1, (wyzej - w[1]) / 2); f(s, w); const walek = P.walek ?? 0, h = w[1] - (P.spod + walek) * doPlyty + walek + (walek ? 4 : 0) - dno; if (h < P.najnizsza) break; const e = nowy(id, s, { bok: w[0], z: dno, skala: h, tryb: TRYB.podpora, nr, osw: W.wnetrze, strefa: 0 }); if (e) { e.grupa = q; pod.push(e); } } }
    const e = nowy('wrota-kolejki', q.stopaKolejki, { bok: POKLAD_LEWY.kolejka, z: Z_TORU, nr, osw: W.wnetrze, strefa: 0 }); if (e) { e.grupa = q; pod.push(e); }
  }
  for (const w of lewa.zajezdnia) { const e = nowy('platforma-' + w.rodzaj, w.s, { bok: w.bok, z: POKLAD_LEWY.zKolejki, strefa: STREFA.kolejka, rodzaj: RODZAJ.platforma }); if (e) { e.grupa = null; zajezdnia.push(e); poklad.push(e); } }

  // ── Tor główny pod miastem A: nawa rampy portu, komory, tunel ──
  const przesla = [], przeslo = (s, ids, zestaw, { skala = 1, komora = false } = {}) => {
    const lista = ids.filter((id) => czesci.has(id) || (braki.add(id), false)).map((id) => czesci.get(id)), a = o.kat - s / o.r;
    przesla.push({ s, skala, c: Math.cos(a), t: Math.sin(a), kurs: a - Math.PI / 2, czesci: lista, szyna: lista[0], zestaw, swiatla: 0, komora, promien: 3700 });
  };
  for (let i = BOCZNYCH - 1; i >= 0; i--) przeslo(stopa - (4 + i + .5) * K, ['szyny-boczne', 'tunel-tn-boczne'], ZS.boczne);
  for (let i = 3; i >= 0; i--) przeslo(stopa - (i + .5) * K, ['szyny-boczne', 'tunel-tn-przy-rampie'], ZS.przyRampie);
  { const n = Math.max(1, Math.round((PRZESLO_KOMORY * K - stopa) / K)), dl = (PRZESLO_KOMORY * K - stopa) / n; for (let i = 0; i < n; i++) przeslo(stopa + (i + .5) * dl, ['szyny-tunel-tn', 'tunel-tn-nawa'], ZS.nawa, { skala: dl / K }); }
  for (let n = PRZESLO_KOMORY; n < o.przerwa.od; n++) { const q = odcinki.find((w) => n >= w.komora[0] && n <= w.komora[1]); przeslo((n + .5) * K, S.przesla[n] ?? ['szyny-tunel-tn'], q ? zestawKomory(q) : ZS.tunel, { komora: !!q }); }
  przesla.forEach((p, i) => { p.swiatla = kodSwiatel(p.zestaw, przesla[i - 1]?.zestaw ?? p.zestaw, przesla[i + 1]?.zestaw ?? p.zestaw); });
  const dodatki = S.dodatki.map(([id, n, x]) => nowy(id, (n + .5) * K + x, { z: Z_TORU, nr: kodSwiatel(ZS.tunel), osw: W.wnetrze, strefa: 0 })).filter(Boolean);

  // ── Rampa portu: odbicie rampy z miasta B i zjazd pustych platform w stronę R01 ──
  const rampa = [], stos = dlRampy / opis.rampa.dlugosc, naRampie = (s, wy) => { wy[0] = 0; wy[1] = szynaPortu(s, dlRampy); }, zestawRampy = (s) => kodSwiatel(s > stopa - 4 * K ? ZS.przyRampie : ZS.boczne), R = { osw: W.zwykle, strefa: 0 };
  const dodaj = (e, przezOtwor = false) => { if (e) { e.grupa = null; e.przezOtwor = przezOtwor; rampa.push(e); } };
  const kawalek = (id, s, dl) => dodaj(gieta(id, s, dl, naRampie, { ...R, nr: zestawRampy(s), rodzaj: RODZAJ.rampa, swiat: true, szyna: id.startsWith('szyny') ? 'glowny' : null }), szynaPortu(s, dlRampy) < -2400);
  for (const e of opis.rampa.elementy) {
    if (e.rama === 'os') { if (e.czesc === 'szyny-rampa') kawalek('szyny-rampa-gieta', stopa - e.x * stos, 473 * stos); else if (e.czesc === 'rampa-obudowa') kawalek(e.czesc, stopa - e.x * stos, 473 * stos); else if (e.czesc === 'rampa-czolo-poczatek') dodaj(nowy(e.czesc, stopa, { ...R, z: Z_TORU, obrot: Math.PI, nr: zestawRampy(stopa) }), true); continue; }
    const s = stopa - e.x * (e.skala ? stos : 1), nr = zestawRampy(s); if (e.czesc === 'rampa-podpora') continue;
    dodaj(nowy(e.czesc, s, { ...R, z: Z_TORU + e.z, obrot: Math.PI, skala: e.skala === 'dlugosc' ? stos : 1, nr }), e.z < 900 || e.czesc !== 'rampa-wylot');      // attyka obramienia stoi po stronie Korony, tu w stronę R01
  }
  // za Koroną szczyt jest ciasny (promień 2,7 km): obudowa ma ściany bez podziału, więc składa się z krótszych kawałków
  for (let s = stopa - opis.rampa.odcinki * opis.rampa.odcinek * stos, dl; s > KONIEC_PUSTYCH; s -= dl) { dl = 473; kawalek('szyny-rampa-gieta', s - dl / 2, dl); const n = s > WYRZUT_PORT.korona - 2700 ? 4 : s < 18500 && s > 13000 ? 2 : 1; for (let i = 0; i < n; i++) kawalek('rampa-obudowa', s - (i + .5) * dl / n, dl / n); if (s - dl <= KONIEC_PUSTYCH) dodaj(nowy('rampa-czolo-koniec', s - dl, { ...R, z: szynaPortu(s - dl, dlRampy), obrot: Math.PI, nr: zestawRampy(s) }), true); }
  for (let s = KONIEC_PUSTYCH + 700; s < stopa; s += 946) { const z = szynaPortu(s, dlRampy) - 735, h = z - (Z_TORU - 690); if (h >= 120 && z <= DNO) dodaj(nowy('rampa-podpora', s, { ...R, z: Z_TORU - 690, skala: h, tryb: TRYB.podpora, nr: zestawRampy(s) }), true); }
  const wDnie = otworyPortu21(otworRampy21(o), trasa.sKorony);
  dodaj(nowy('rampa-wylot', (wDnie[1].od + wDnie[1].do) / 2, { ...R, z: Z_TORU + 900, skala: (wDnie[1].do - wDnie[1].od) / opis.czesci['rampa-wylot'].dlugosc, nr: ZS.boczne ? kodSwiatel(ZS.boczne) : 0 }));

  // ── Iglica zejścia spod Bramy i ramiona, które ją trzymają ──
  const iglica = [], ramiona = [];
  for (let n = IGLICA_ZEJSCIA.od; n <= IGLICA_ZEJSCIA.do; n++) { const m = { nr: pierwsze + miejsca.length, roll: 0, skret: 0, ky: 0, kz: 0, kat: 0, bok: 0, dy: 0, dz: Infinity }; miejsca.push(m); iglica.push({ n, m, s: (n + .5) * K, x: .5, y: .5, z: .5, kurs: .5, skala: .5 }); }
  for (const [n, x, strona, z, kat] of S.ramiona) { const e = nowy('iglica-ramie', (n + .5) * K + x, { bok: strona * 1085, z: Z_TORU + z, obrot: strona < 0 ? Math.PI : 0, osw: W.zwykle, strefa: 0 }); if (e) { e.kat = strona < 0 ? -kat : kat; e.kat0 = e.kat; e.kurs0 = e.kurs; e.ruchome = n >= IGLICA_ZEJSCIA.od; ramiona.push(e); } }

  return { odcinki, elementy: { poklad, pod, rampa, dodatki, ramiona }, przesla, windy, windyStatkow, zajezdnia, iglica, otwory: lewa.otwory, wDnie: [...wDnie, { od: KLAPA_KOLEJKI.przeslo * K + KLAPA_KOLEJKI.od, do: KLAPA_KOLEJKI.przeslo * K + KLAPA_KOLEJKI.do }], stopa, dlRampy, miejsca, braki: [...braki], ZS, komoraOd, komoraDo, zestawKomory, drogi,
    sMostu: MOST_A.przeslo * K };
}
