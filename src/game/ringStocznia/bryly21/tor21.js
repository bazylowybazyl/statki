// POLE BRYŁ TORU SZYBKIEGO RUCHU na ringu Terra Novy (czyste: bez three, DOM i okna; liczy je worker fizyki). Umowa: KONTRAKT-kolizje-ringu.md.
//
// Co tu stoi: wszystko z `assets/terra-nova/tor21/tor21.json`, co się nie rusza — wyrzutnia, Brama A, zejście, Struna, pas fabryczny, Akwedukt, Klif, tunel,
// nawa, rampa i zjazd pustych platform z jarzmami stacji w mieście B, pasy od planety, obwód z łącznicami, most powrotu. Platformy i statki należą do ruchu. Iglice zwrotnicy i mostu
// leżą na starcie w szynach, jak w obrazie, i wtedy ich nie ma; podnoszą je `iglica(true)` (droga na obwód), `iglicaMostu(true)` (powrót z miasta B) i `iglicaPortu(true)` (zjazd na tor do portu).
// Iglica zejścia spod Bramy jest odwrotnie: na starcie podniesiona, opuszcza ją `iglicaZejscia(false)`, gdy platforma jedzie tunelem pod miastem.
// Z koleją w mieście A (`orbita.tunelA`) dochodzi wszystko, co stawia `miejscaSieci21.js`: szyny, wykopy, portale, windy i zajezdnia na lewym pokładzie, rury i komory pod nim, tor główny
// pod kanałem i rampa portu. Ten sam moduł czyta obraz, więc kolizje i rysunek nie mogą się rozjechać. Pomosty wind gracza jeżdżą: `windyGracza`.
// Miejsca części są te same co w `src/3d/tor21/rozklad21.js` i `luk21.js` (pilnuje ich `tests/kolizje21Pole.test.mjs`), kształty z `tor21.bin`.
//
//   const pole = utworzTor21({ orbita, dane: odczytajCegly(bajty), rozjazdy: true });   // null, gdy ring nie ma przerwy na tor
//   pole.zbierz(Q);  pole.odstep(luk, bok, z, out);  pole.wPoblizu(luk, bok, z)          // jak w `miasto21.js`
import { IGLICA, KLAPA_KOLEJKI, MOST_POWROTU, RAMIE_PRZESEL, ZA_KONCEM, Z_TORU, utworzTrase21 } from '../../tor21/trasa21.js';
import { utworzTraseSieci21 } from '../../tor21/siec21.js';
import { IGLICA_ZEJSCIA, utworzMiejscaSieci } from '../../tor21/miejscaSieci21.js';
import { lewaOrbity21 } from '../lewa21.js';
import { PYT, pytajCegly } from './cegly21.js';
import { PEWNE_MIASTA, RODZAJ_MIASTA21 as R } from './miasto21.js';

const { sin, cos, sqrt, abs, floor, round } = Math;
export const TRYB_TORU = Object.freeze({ prosto: 0, rampa: 1, podpora: 2, wiraz: 3 });
const T = TRYB_TORU, H = 700, DROGA_LACZNIC = 4e6, KRATA = 4000, gladko = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
/** Słup rampy: stopa do 60 m i głowica od 740 m zostają, trzon się rozciąga (shader `ustawienie`). */
const STOPA = 60, GLOWICA = 740, WZOR_SLUPA = 1000;

/**
 * Miejsca wszystkich części na ringu: [{ nazwa, tryb, s, z, skala, obrot }] stojące w osiach ringu i [{ …, x, y, z, kurs, kat, roll, skret, ky, kz }] na
 * łuku obwodu (względem środka ringu). `opis` — nagłówek `tor21.bin`.
 */
export function miejscaToru21(opis, trasa) {
  const S = trasa.siec ? opis.siec : null; if (S) opis = { ...opis, ...S.tor };      // z koleją w mieście A: otwarta Brama, rozstawione podpory zejścia, tunel pod wyrzutnią
  const { o } = trasa, K = o.krok, w = [], O = trasa.obwod;
  const prosto = (nazwa, s, z = 0, skala = 1, tryb = T.prosto, obrot = 0) => w.push({ nazwa, tryb, s, z: Z_TORU + z, skala, obrot });
  for (const n in opis.przesla) for (const id of opis.przesla[n]) if (O || !opis.obwodowe.includes(id)) { prosto(id, (+n + .5) * K, opis.wysokosci[n]?.[id] ?? 0, 1, id === 'szyny-zejscie' ? T.rampa : T.prosto); if (S && id === 'szyny-zejscie' && +n >= IGLICA_ZEJSCIA.od && +n <= IGLICA_ZEJSCIA.do) w[w.length - 1].zejscie = true; }
  for (const q of Object.values(opis.czola)) for (const id of q.czesci) { prosto(id, q.przeslo * K); if (/srodek/.test(id)) prosto(id + ':przejscie', q.przeslo * K); }
  // rampa z miejscami z Blendera przeskalowanymi do jej długości na tej planecie, jej odbicie za Koroną i klapa kolejki
  const RA = opis.rampa, st = (trasa.sKorony - trasa.sRampy) / RA.dlugosc, poza = { z: 0, kat: 0 };
  for (const e of RA.elementy) {
    if (e.czesc === 'rampa-czolo-koniec') continue;
    const x = e.x * (e.rama === 'os' || e.skala ? st : 1); let skala = e.rama === 'os' || e.skala === 'dlugosc' ? st : 1, tryb = e.rama === 'os' ? T.rampa : T.prosto;
    if (e.czesc === 'rampa-podpora') { trasa.os(trasa.sRampy + x, poza); skala = poza.z - 735 - (Z_TORU - 690); tryb = T.podpora; if (skala < 120 || poza.z - 735 > -2740) continue; }
    prosto(e.czesc, trasa.sRampy + x, e.z, skala, tryb);
    if (tryb !== T.rampa && e.czesc !== 'rampa-koniec-nawy') prosto(e.czesc, 2 * trasa.sKorony - trasa.sRampy - x, e.z, skala, tryb, e.czesc === 'rampa-wylot' ? Math.PI : 0);
  }
  { const dl = RA.odcinek * st; let s = trasa.sRampy + RA.odcinki * dl; for (; s < trasa.sPustych + 9000; s += dl) { prosto('szyny-rampa', s + dl / 2, 0, st, T.rampa); prosto('rampa-obudowa', s + dl / 2, 0, st, T.rampa); } prosto('rampa-czolo-koniec', s, 0, 1, T.rampa); }
  prosto('rampa-wylot', KLAPA_KOLEJKI.przeslo * K + (KLAPA_KOLEJKI.od + KLAPA_KOLEJKI.do) / 2, 900, (KLAPA_KOLEJKI.do - KLAPA_KOLEJKI.od) / RA.dlugoscWylotu);
  if (trasa.powrot) prosto('wyrzutnia-jarzma', trasa.sKorony, -Z_TORU);      // stacja przy Koronie: te same jarzma co w wyrzutni
  if (O) obwod(opis.obwod, trasa, w);
  if (trasa.powrot) most(trasa.powrot, trasa.powrot.wMostu, K, w, 'most');
  if (S) { most(trasa.siec.powrot, 0, K, w, 'mostA'); siecToru(opis, S, trasa, w); }
  return w;
}

/** Kolej w mieście A: rozstawienie obrazu przepisane na osie pola. Skrzydeł wind nie ma, bo nad szybem jest zawsze zamknięty pokład, a klapa w dnie kanału jest otwarta. */
function siecToru(opis, S, trasa, w) {
  const czesci = new Map(Object.entries(S.czesci).map(([id, c]) => [id, { id, ...c }])), M = utworzMiejscaSieci({ trasa, opis: { ...opis, siec: S.siec, czesci: S.czesci }, czesci, swiatla: {}, pierwsze: 0 }), { o } = trasa, r = o.r;
  const wpisz = (nazwa, q, inne) => w.push({ nazwa, tryb: T.wiraz, siec: true, x: q.x, y: q.y, z: q.z, kurs: q.kurs, kat: q.kat ?? 0, roll: 0, skala: q.skala ?? 1, ky: 0, kz: 0, skret: 0, ...inne });
  for (const e of [...M.elementy.poklad, ...M.elementy.pod, ...M.elementy.rampa, ...M.elementy.dodatki, ...M.elementy.ramiona]) { const m = e.gieta >= 0 ? M.miejsca[e.gieta] : null, slup = e.id.includes('podpora'); wpisz(e.id, e, { ...(m ? { ky: m.ky, kz: m.kz, skret: m.skret } : null), ...(slup ? { slup: e.skala, skala: 1 } : null), ...(e.ruchome ? { zejscie: true } : null) }); }
  for (const p of M.przesla) for (const c of p.czesci) wpisz(c.id, { x: r * p.c, y: r * p.t, z: Z_TORU, kurs: p.kurs, skala: p.skala });
  for (const [lista, id] of [[M.windy, 'winda-gracza-pomost'], [M.windyStatkow, 'winda-statkow-pomost']]) lista.forEach((q, i) => { const a = q.a, R = r + q.bok; wpisz(id, { x: R * cos(a), y: R * sin(a), z: 0, kurs: a - Math.PI / 2 }, id === 'winda-gracza-pomost' ? { winda: i, postoj: q.postoj, odcinek: q.q.nr } : null); });
}

/** Osie części z pozy drogi → [w lewo, w górę]. */
const osie = (p, v) => { const ck = cos(p.kat), sk = sin(p.kat), ca = cos(p.kurs), sa = sin(p.kurs), cr = cos(p.przechyl), sr = sin(p.przechyl), gx = -ca * sk, gy = -sa * sk; v[0] = -sa * cr + gx * sr; v[1] = ca * cr + gy * sr; v[2] = ck * sr; v[3] = gx * cr + sa * sr; v[4] = gy * cr - ca * sr; v[5] = ck * cr; };
/** Część wygięta wzdłuż drogi: krzywizna i skręcenie na metr z poz w odległości `H` przed nią (`C`) i za nią (`B`). */
function wygieta(A, B, C, skala) {
  const a = new Float64Array(6), b = new Float64Array(6), c = new Float64Array(6); osie(A, a); osie(B, b); osie(C, c); const h = H * H, kx = (C.x - 2 * A.x + B.x) / h, ky = (C.y - 2 * A.y + B.y) / h, kz = (C.z - 2 * A.z + B.z) / h, lg = (p, q) => p[0] * q[3] + p[1] * q[4] + p[2] * q[5];
  return { tryb: T.wiraz, skala, ky: kx * a[0] + ky * a[1] + kz * a[2], kz: kx * a[3] + ky * a[4] + kz * a[5], skret: (Math.asin(lg(c, a)) - Math.asin(lg(b, a))) / (2 * H), x: A.x, y: A.y, z: A.z, kurs: A.kurs, kat: A.kat, roll: A.przechyl };
}

/** Most między pasem głównym i wielkim pasem powrotnym: szyna i, na stałym środku, kil. Części leżą osią X w stronę rosnącej drogi ringu (jak `luk21.js`). `P` — droga powrotu, `od` — jej metr, w którym most się zaczyna. */
function most(P, od, K, w, znak) {
  const ile = round(MOST_POWROTU.koniec / K), dl = MOST_POWROTU.koniec / ile, poza = (u) => { const p = P.poza(u, 0, 0, {}); p.kurs -= Math.PI; p.kat = -p.kat; p.przechyl = -p.przechyl; return p; };
  for (let i = 0; i < ile; i++) {
    const x = (i + .5) * dl, u = od + x, ruchoma = P.iglica(x - dl / 2) || P.iglica(x + dl / 2), A = poza(u), B = poza(u + H), C = poza(u - H), q = wygieta(A, B, C, dl / K * sqrt((C.x - B.x) ** 2 + (C.y - B.y) ** 2 + (C.z - B.z) ** 2) / (2 * H));
    w.push({ ...q, nazwa: 'wiraz-szyna', [znak]: ruchoma }); if (!ruchoma) w.push({ ...q, nazwa: 'wiraz-kil' });
  }
}

/** Łuk nad planetą, zjazd do miasta A ze słupami i łącznice: poza środka części, krzywizna i skręcenie na metr (jak `luk21.js`). */
function obwod(wzor, trasa, w) {
  const O = trasa.obwod, o = trasa.o, K = o.krok, L = trasa.lacznice, A = {}, B = {}, C = {}, lista = [];
  const ile = round(O.uPowrotu / K), dl = O.uPowrotu / ile, n = wzor.luk.length; for (let i = 0; i < ile; i++) lista.push({ u: (i + .5) * dl, skala: dl / K, ids: wzor.luk[i < ile / 2 ? i : n - ile + i] });
  const ile2 = floor((O.koniec - O.uZjazdu) / K), m = wzor.zjazd.length; for (let i = -ZA_KONCEM.przesel; i < ile2; i++) lista.push({ u: O.koniec - (i + .5) * K, skala: 1, ids: wzor.zjazd[Math.max(0, Math.min(i, m - 1))], zjazd: true });
  for (const q of wzor.lacznice ?? []) if (L.srodki.some((x) => abs(x - (q.srodek + .5) * K) < 1)) for (let k = -RAMIE_PRZESEL; k <= RAMIE_PRZESEL; k++) lista.push({ u: DROGA_LACZNIC + (q.srodek + .5 + k) * K, s: (q.srodek + .5 + k) * K, skala: 1, ids: q.przesla[k + RAMIE_PRZESEL], boczna: true });
  const lacznica = (s, wy) => { const V = L.R; V[0] = s; L.gdzie(); const kat = o.kat - s / o.r, r = o.r + V[1], x = sqrt(1 + V[3] * V[3]); wy.x = r * cos(kat); wy.y = r * sin(kat); wy.z = Z_TORU + V[2]; wy.kurs = kat - Math.PI / 2 + Math.atan(V[3]); wy.kat = Math.atan(V[4] / x); wy.przechyl = 0; };
  for (const e of lista) {
    const za = !e.boczna && e.u > O.koniec, u = e.boczna ? e.s : za ? e.u : Math.max(H, Math.min(O.koniec - H, e.u));
    if (e.boczna) { lacznica(u, A); lacznica(u - H, B); lacznica(u + H, C); e.skala = sqrt((1 + (lacznica(e.s, {}), L.R[1]) / o.r) ** 2 + L.R[3] ** 2 + L.R[4] ** 2); } else if (za) { O.pozaPustej(u, 0, A); O.pozaPustej(u - H, 0, B); O.pozaPustej(u + H, 0, C); } else { O.poza(u, 0, 0, A); O.poza(u - H, 0, 0, B); O.poza(u + H, 0, 0, C); }
    const q = { ...wygieta(A, B, C, e.skala), iglica: !e.zjazd && !e.boczna && e.u - K / 2 < IGLICA };
    if (!e.boczna && u !== e.u) O.poza(e.u, 0, 0, A); Object.assign(q, { x: A.x, y: A.y, z: A.z, kurs: A.kurs, kat: A.kat, roll: A.przechyl }); for (const id of e.ids) w.push({ ...q, nazwa: id });
    if (e.zjazd && wzor.podpora) { const wys = A.z - Z_TORU - wzor.podpora.gora - wzor.podpora.dol; if (wys > wzor.podpora.najnizszy) w.push({ nazwa: wzor.podpora.czesc, tryb: T.wiraz, slup: wys, skala: 1, ky: 0, kz: 0, skret: 0, x: A.x, y: A.y, z: Z_TORU + wzor.podpora.dol, kurs: A.kurs, kat: 0, roll: 0 }); }
  }
}

export function utworzTor21({ orbita: o, dane, rozjazdy = true, trasa = null }) {
  if (!o.przerwa) return null;
  trasa ??= o.tunelA && rozjazdy && dane.opis.siec ? utworzTraseSieci21(o, { lewa: lewaOrbity21(o) }) : utworzTrase21(o, { rozjazdy }); const { opis, pola } = dane, lista = miejscaToru21(opis, trasa).filter((e) => pola[e.nazwa]), n = lista.length, K = o.krok, r = o.r;
  const pole = lista.map((e) => pola[e.nazwa]), tryb = Uint8Array.from(lista, (e) => e.tryb), czolo = Uint8Array.from(lista, (e) => (/^(brama|klif)-/.test(e.nazwa) ? R.czolo : R.tor));
  /** Okno gęstszego pola tej samej części (`:przejscie`) w jej osiach, bez brzegu pudła. */
  const okno = lista.map((e) => { const P = pola[e.nazwa + ':przejscie']; return P ? P.dane.okno : null; });
  /** Y0, Y1 — zasięg w poprzek toru (na łuku bez granic). Na element 20 liczb: 0 s, 1 z, 2 skala, 3 zwrot (±1), 4 wydłużenie słupa | łuk: 5–7 środek, 8–16 osie (przód, lewo, góra), 17 skręcenie, 18–19 krzywizny. */
  const E = new Float64Array(20 * n), Y0 = new Float64Array(n).fill(-1e9), Y1 = new Float64Array(n).fill(1e9), srodek = (opis.pierwsze + opis.koniec) / 2 * K, N0 = floor(srodek / K) - 700, NB = 1400;
  lista.forEach((e, i) => {
    const q = 20 * i; E[q + 2] = e.skala; E[q + 4] = e.tryb === T.podpora ? e.skala - WZOR_SLUPA : e.slup ? e.slup - WZOR_SLUPA : NaN;
    if (e.tryb !== T.wiraz) { E[q] = e.s; E[q + 1] = e.z; E[q + 3] = e.obrot ? -1 : 1; if (e.tryb === T.podpora) E[q + 2] = 1; Y0[i] = e.obrot ? -pole[i].y1 : pole[i].y0; Y1[i] = e.obrot ? -pole[i].y0 : pole[i].y1; return; }
    const ck = cos(e.kat), sk = sin(e.kat), c = cos(e.kurs), s = sin(e.kurs), cr = cos(e.roll), sr = sin(e.roll), gx = -c * sk, gy = -s * sk;
    E[q + 5] = e.x; E[q + 6] = e.y; E[q + 7] = e.z; E[q + 8] = c * ck; E[q + 9] = s * ck; E[q + 10] = sk; E[q + 11] = -s * cr + gx * sr; E[q + 12] = c * cr + gy * sr; E[q + 13] = ck * sr; E[q + 14] = gx * cr + s * sr; E[q + 15] = gy * cr - c * sr; E[q + 16] = ck * cr; E[q + 17] = e.skret; E[q + 18] = e.ky; E[q + 19] = e.kz;
  });
  // ── Kto może być bliżej niż PEWNE: po przęsłach (przy ringu) i po kracie luk × bok (łuk daleko od ringu) ──
  const kosze = Array.from({ length: NB }, () => []), krata = new Map(), rog = [0, 0, 0], dalekie = new Map();
  const naRing = (x, y) => { const kat = Math.atan2(y, x); let d = o.kat - kat - srodek / r; d -= 2 * Math.PI * round(d / (2 * Math.PI)); rog[0] = srodek + d * r; rog[1] = sqrt(x * x + y * y) - r; };
  for (let i = 0; i < n; i++) {
    const P = pole[i], q = 20 * i, sk = E[q + 2]; let a0 = 1e18, a1 = -1e18, b0 = 1e18, b1 = -1e18; const Z = PEWNE_MIASTA + 60;
    if (tryb[i] !== T.wiraz) { const x0 = E[q + 3] > 0 ? P.x0 : -P.x1, x1 = E[q + 3] > 0 ? P.x1 : -P.x0; a0 = E[q] + x0 * sk - Z; a1 = E[q] + x1 * sk + Z; b0 = b1 = 0; }
    else for (const x of [P.x0, 0, P.x1]) for (const y of [P.y0, P.y1]) for (const z of [P.z0, P.z1]) { const u = x * sk; naRing(E[q + 5] + u * E[q + 8] + y * E[q + 11] + z * E[q + 14], E[q + 6] + u * E[q + 9] + y * E[q + 12] + z * E[q + 15]); a0 = Math.min(a0, rog[0] - Z); a1 = Math.max(a1, rog[0] + Z); b0 = Math.min(b0, rog[1] - Z); b1 = Math.max(b1, rog[1] + Z); }
    if (lista[i].siec) { Y0[i] = b0 + Z - 40; Y1[i] = b1 - Z + 40; }      // pod lewym pokładem stoi obok siebie kilka rur: bok odrzuca większość z nich od razu
    if (b1 > -7000) for (let k = Math.max(0, floor(a0 / K) - N0); k <= Math.min(NB - 1, floor(a1 / K) - N0); k++) kosze[k].push(i);
    if (b0 < -6000) for (let b = floor(b0 / KRATA); b <= floor(b1 / KRATA); b++) for (let a = floor(a0 / KRATA); a <= floor(a1 / KRATA); a++) { const g = (a + 4096) * 256 + b + 128; if (!krata.has(g)) krata.set(g, []); krata.get(g).push(i); }
  }
  const od = new Int32Array(NB + 1); kosze.forEach((w, k) => { od[k + 1] = od[k] + w.length; }); const spis = Int32Array.from(kosze.flat()); for (const [g, w] of krata) dalekie.set(g, Int32Array.from(w));

  const G = new Float64Array(3), V = new Float64Array(12), rampa = { s0: trasa.sRampy, dl: trasa.sKorony - trasa.sRampy, a: trasa.sA, da: trasa.sZejscia - trasa.sA };
  /** Wysokość szyny nad osią pasów w drodze V[6] → V[7], nachylenie → V[8] (wzór shadera, jak `trasa.osPustej`). */
  function szyna() {
    const s = V[6], R_ = rampa, g = (s - R_.s0) / R_.dl, e = g - 1, d = (s - R_.a) / R_.da; V[7] = (gladko(g) + 1 - gladko(d) - gladko(e)) * -Z_TORU;
    V[8] = ((g > 0 && g < 1 ? g * (1 - g) : 0) / R_.dl - (e > 0 && e < 1 ? e * (1 - e) : 0) / R_.dl - (d > 0 && d < 1 ? d * (1 - d) : 0) / R_.da) * -6 * Z_TORU;
  }
  /** Element `i`: punkt w osiach modelu (zostaje w V[0…2]), potem pole i normalna z powrotem w osie ringu. V[3], V[4] — miejsce względem środka ringu, V[5] — kąt. */
  function element(Q, i) {
    if (V[10] - Y1[i] >= Q[3] || Y0[i] - V[10] >= Q[3] || (zwrotnica[i] !== 0 && STAN[zwrotnica[i]] === 0)) return; const P = pole[i], q = 20 * i, t = tryb[i], sk = E[q + 2]; let x, y, z, zw = 1, c = 1, s = 0, tw = 1, tz = 0;
    if (t !== T.wiraz) {
      zw = E[q + 3]; const kat = (V[9] - E[q]) / r; x = (r + V[10]) * (kat - kat * kat * kat / 6) * zw; y = V[10] * zw; z = V[11] - E[q + 1];      // obraz gnie model do łuku ringu, więc `bok` jest wprost osią y
      if (t === T.rampa) { let u = x; for (let k = 0; k < 3; k++) { V[6] = E[q] + u; szyna(); const l = sqrt(1 + V[8] * V[8]); c = 1 / l; s = V[8] * c; z = (V[11] - E[q + 1] - V[7]) * c + (u - x) * s; u = x + z * s; } x = u; }
      x /= sk;
    } else {
      const dx = V[3] - E[q + 5], dy = V[4] - E[q + 6], dz = V[11] - E[q + 7]; x = dx * E[q + 8] + dy * E[q + 9] + dz * E[q + 10]; const Y = dx * E[q + 11] + dy * E[q + 12] + dz * E[q + 13], Z = dx * E[q + 14] + dy * E[q + 15] + dz * E[q + 16];
      if (abs(x) > 5000 || abs(Y) > 6000 || abs(Z) > 6000) return; const ky = E[q + 18], kz = E[q + 19]; y = Y; z = Z;
      if (ky !== 0 || kz !== 0) { const X = x; for (let k = 0; k < 2; k++) { y = Y - ky * x * x / 2; z = Z - kz * x * x / 2; x = X / (1 - ky * y - kz * z); } }
      const d = E[q + 17] * x; tw = cos(d); tz = sin(d); const w = y * tw + z * tz; z = z * tw - y * tz; y = w; x /= sk;
    }
    // słup: trzon rozciągnięty między stopą i głowicą
    let rz = 1; const h = E[q + 4]; if (h === h) { if (z > GLOWICA + h) z -= h; else if (z > STOPA) { rz = 1 + h / (GLOWICA - STOPA); z = STOPA + (z - STOPA) / rz; } }
    const m = Math.min(1, sk < 0 ? -sk : sk, rz), naj = Q[3];
    // to samo co `odPudla`, wpisane w miejscu: funkcja tej długości nie wchłania już wywołania, a liczba wracająca z niego to za każdym razem obiekt na stercie
    { const ox = x < P.x0 ? P.x0 - x : x > P.x1 ? x - P.x1 : 0, oy = y < P.y0 ? P.y0 - y : y > P.y1 ? y - P.y1 : 0, oz = z < P.z0 ? P.z0 - z : z > P.z1 ? z - P.z1 : 0, o2 = ox * ox + oy * oy + oz * oz; if (o2 > 0 ? naj <= 0 || o2 * m * m >= naj * naj : -m >= naj) return; }
    V[0] = PYT[0] = x; V[1] = PYT[1] = y; V[2] = PYT[2] = z; pytajCegly(P, G); let d = PYT[3] * m; if (d >= Q[3]) return;
    // środek czoła ma w przejściu drugie, gęstsze pole: tam rzadkie mówi tylko o ścianach spoza okna
    const w0 = okno[i]; if (w0 !== null && y > w0.y0 && y < w0.y1 && z > w0.z0 && z < w0.z1) { const w = Math.min(y - w0.y0, w0.y1 - y, z - w0.z0, w0.z1 - z); if (d < w) { d = w; if (d >= Q[3]) return; } }
    let gx = G[0] / sk, gy = G[1], gz = G[2] / rz, a, b, g;
    if (t !== T.wiraz) { if (t === T.rampa) { const w = gx * c - gz * s; gz = gx * s + gz * c; gx = w; } a = gx * zw; b = gy * zw; g = gz; }
    else { const w = gy * tw - gz * tz; gz = gy * tz + gz * tw; gy = w; const wx = gx * E[q + 8] + gy * E[q + 11] + gz * E[q + 14], wy = gx * E[q + 9] + gy * E[q + 12] + gz * E[q + 15]; g = gx * E[q + 10] + gy * E[q + 13] + gz * E[q + 16]; const ca = cos(V[5]), sa = sin(V[5]); a = wx * sa - wy * ca; b = wx * ca + wy * sa; }
    const l = sqrt(a * a + b * b + g * g), w = l > 1e-9 ? 1 / l : 0; Q[3] = d; Q[4] = a * w; Q[5] = b * w; Q[6] = g * w; Q[7] = czolo[i];
  }

  /** Rzeczy, które się chowają: numer stanu części (0 — zawsze stoi) i stany: iglica zwrotnicy, iglice mostu z miasta B, iglice mostu do portu, iglica zejścia, pomosty wind gracza od `WINDA`. */
  const WINDA = 5, windy = lista.filter((e) => e.winda !== undefined).sort((a, b) => a.winda - b.winda), STAN = new Uint8Array(WINDA + windy.length).fill(1, WINDA - 1); STAN[0] = 1;
  const zwrotnica = Uint8Array.from(lista, (e) => (e.iglica ? 1 : e.most ? 2 : e.mostA ? 3 : e.zejscie ? 4 : e.winda !== undefined ? WINDA + e.winda : 0)), POSTOJ = Float64Array.from(windy, (e) => e.postoj);
  const T21 = {
    /** Iglica zwrotnicy: true — podniesiona, prowadzi na obwód; false — schowana, nad pasem głównym nic nie stoi. */
    iglica(stan) { STAN[1] = stan ? 1 : 0; },
    /** Obie iglice mostu powrotu z miasta B, tak samo. */
    iglicaMostu(stan) { STAN[2] = stan ? 1 : 0; },
    /** Obie iglice mostu, którym powrót do portu schodzi na tor główny pod miastem A. */
    iglicaPortu(stan) { STAN[3] = stan ? 1 : 0; },
    /** Szyna zejścia spod Bramy (przęsła 180…191) z ramionami: podniesiona prowadzi ze stacji przy Bramie, opuszczona zwalnia drogę z tunelu. */
    iglicaZejscia(stan) { STAN[4] = stan ? 1 : 0; },
    get podniesiona() { return STAN[1] === 1; }, get mostPodniesiony() { return STAN[2] === 1; }, get mostPortuPodniesiony() { return STAN[3] === 1; }, get zejsciePodniesione() { return STAN[4] === 1; },
    /**
     * Pomosty wind gracza z kawałkiem szyny, jak w obrazie (`siecToru21.js: windyGracza`): najbliższa okrętowi winda odcinka jest opuszczona i zamknięta, pozostałe trzymają szynę.
     * GDZIE: [droga gracza po ringu, miejsce windy w ruchu albo NaN, jej stan 0…1], `jedzie` — platforma z graczem jest już na odcinku.
     */
    GDZIE: new Float64Array(3),
    windyGracza(jedzie) {
      const G = T21.GDZIE; for (let i = 0; i < windy.length; i++) {
        let gora = jedzie; if (!gora) { const d = abs(POSTOJ[i] - G[0]); for (let j = 0; j < windy.length && !gora; j++) gora = j !== i && windy[j].odcinek === windy[i].odcinek && abs(POSTOJ[j] - G[0]) < d; }
        STAN[WINDA + i] = abs(POSTOJ[i] - G[1]) < 30 && G[2] > 0 ? (G[2] > .5 ? 1 : 0) : gora ? 1 : 0;
      }
    },
    windy: windy.length, pomost: (i) => STAN[WINDA + i] === 1,
    pas: Object.freeze({ bokOd: -200000, bokDo: 13000, zOd: -190000, zDo: 10000 }), lista, trasa,
    zbierz(Q) {
      const luk = Q[0] - o.obwod * round((Q[0] - srodek) / o.obwod), k = floor(luk / K) - N0; if (k < 0 || k >= NB) return; const bok = Q[1], z = Q[2]; if (bok > 13000 || z > 10000) return;
      V[9] = luk; V[10] = bok; V[11] = z; V[5] = o.kat - luk / r; V[3] = (r + bok) * cos(V[5]); V[4] = (r + bok) * sin(V[5]);
      for (let m = od[k], e = od[k + 1]; m < e; m++) element(Q, spis[m]);
      if (bok < -6400) { const w = dalekie.get((floor(luk / KRATA) + 4096) * 256 + floor(bok / KRATA) + 128); if (w !== undefined) for (let m = 0; m < w.length; m++) element(Q, w[m]); }
    },
    wPoblizu(luk, bok, z) {
      const s = luk - o.obwod * round((luk - srodek) / o.obwod), k = floor(s / K) - N0; if (k < 0 || k >= NB || bok > 13000 || z > 10000) return false; if (bok > -23000 && od[k + 1] > od[k]) return true;
      return dalekie.has((floor(s / KRATA) + 4096) * 256 + floor(bok / KRATA) + 128);
    }
  };
  /** Narzędzia: części najbliższe punktowi [{ nazwa, d, p: miejsce w osiach części }], od najbliższej. */
  T21.kto = (luk, bok, z, ile = 4) => { const Q = new Float64Array(8), w = [], s = luk - o.obwod * round((luk - srodek) / o.obwod); V[9] = s; V[10] = bok; V[11] = z; V[5] = o.kat - s / r; V[3] = (r + bok) * cos(V[5]); V[4] = (r + bok) * sin(V[5]); for (let i = 0; i < n; i++) { Q[3] = PEWNE_MIASTA; element(Q, i); if (Q[3] < PEWNE_MIASTA) w.push({ nazwa: lista[i].nazwa, d: Q[3], p: [V[0], V[1], V[2]] }); } return w.sort((a, b) => a.d - b.d).slice(0, ile); };
  const Q0 = new Float64Array(8);
  T21.odstep = (luk, bok, z, out) => { Q0[0] = luk; Q0[1] = bok; Q0[2] = z; Q0[3] = PEWNE_MIASTA; Q0[4] = Q0[5] = Q0[6] = Q0[7] = 0; T21.zbierz(Q0); if (out) { out.n[0] = Q0[4]; out.n[1] = Q0[5]; out.n[2] = Q0[6]; out.rodzaj = Q0[7]; } return Q0[3]; };
  return T21;
}
