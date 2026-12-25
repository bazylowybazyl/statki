// KOLEJ W MIEŚCIE A, KLATKA (czyste, bez three): co z rozstawienia (`miejscaSieci21.js`) widać z tego oka i na jakich listach `rozklad21.js` ma stanąć. Szyny, wykopy,
// portale i windy na lewym pokładzie, rury i komory pod nim, tor główny pod kanałem, rampa portu, iglica zejścia, platforma gracza, goście kolejki, ich światło i cień.
//
// OKNA. Kadłub ringu jest nieprzezroczysty, więc rzeczy pod pokładem liczą się tylko wtedy, gdy oko jest pod nim albo patrzy przez otwór:
//   oko nad pokładem i w kanale     pokład do 335 km, za licem portalu pierwsze 5 km rury, tor główny przez otwory w dnie i portal Bramy
//   oko w rurze zjazdu              jej odcinek i to, co widać przez czoło komory
//   oko na torze głównym            tor główny do 215 km z komorami, rury tylko w ich komorach, odkryty tor przez portal Bramy
import { klapyWindy, pomostWindy } from '../../okrety-szkielet/naped/kolejkaPokladu.js';
import { POKLAD_LEWY, bokZjazdu, lagodnie, zZjazdu, PROFILE_ZJAZDU } from '../../game/ringStocznia/lewa21.js';
import { KLAPA_KOLEJKI, Z_TORU, nrDrogi } from '../../game/tor21/trasa21.js';
import { Element, zegnij, DNO, IGLICA_ZEJSCIA, OKRES_DROGI, STREFA, Z_POKLADU, kodSwiatel, utworzMiejscaSieci } from '../../game/tor21/miejscaSieci21.js';
import { OSWIETLENIE, PROGI_TORU, RODZAJ, TRYB, WYSOKOSC_SWIATA } from '../../game/tor21/stale21.js';
export { OKRES_DROGI, STREFA, Z_POKLADU };

/** Progi [m przy kadrze 1080 i 50°]: pełna szyna na pokładzie, koniec średniego i dalekiego poziomu, cień na pokładzie, tyle rury widać przez portal. */
export const PROGI_SIECI = Object.freeze({ szyny: 17000, sredni: 60000, koniec: 335000, cien: 40000, zaPortalem: 5000, wPortal: 15000, tunel: 215000, przedBrama: 90000,
  // Rura, komora i ich szyny widziane z pokładu przez łuk portalu: z 8 km ma on 160 px, więc pełny model kończy się tam bliżej. Próg rośnie do zwykłego na ostatnich metrach przed licem, żeby wjazd niczego nie przełączał.
  przezLuk: Object.freeze({ szyny: 8000, bryly: 6000, przed: 2000 }),
  // Rampa portu z lewego pokładu: widać ją tylko ponad krawędzią kanału, pod ostrym kątem.
  rampaZPokladu: 24000, gosc: 2000 });
/** Winda statków: drugi pomost ustępuje następnemu statkowi w bok, pod pokład [s, m]. Zajezdnia: co tyle sekund jedna platforma wyjeżdża albo zjeżdża. */
const DRUGI = Object.freeze({ wDol: .7, wBok: .8, dol: 200, bok: 380 }), ZAJEZDNIA = Object.freeze({ okres: 80, klapa: .8, jazda: 4, stoi: 36 }), W_ZAJEZDNI = Object.freeze(['kurier', 'fregata', 'jacht', 'niszczyciel', 'kurier', 'liniowiec', 'fregata']);
/** Ilu gości naraz może mieć własne miejsce w buforze gięcia (platforma i statek na zjeździe) i ile otworów pokładu zna shader. */
export const MIEJSC_GOSCI = 48, OTWOROW = 8;
/** Najdłuższa wysokość rzeczy nad pokładem, z której liczy się cień szyny [m]. */
const NAD_POKLADEM = 377;
const K_OSW = OSWIETLENIE.krok, NIC = 1e9, gladko = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

/**
 * `N` — narzędzia rozkładu: { E, D, R, PR, L, stan, wKadrze, poziomy, odleglosci, dopisz, typCewek, POLA }, `pierwsze` — pierwsze wolne miejsce w buforze gięcia.
 */
export function utworzSiecToru({ trasa, opis, czesci, swiatla, pierwsze, N }) {
  const M = utworzMiejscaSieci({ trasa, opis, czesci, swiatla, pierwsze }), { E, D, R, PR, L, stan, wKadrze, poziomy, odleglosci, dopisz, typCewek } = N, { o } = trasa, K = o.krok, sA = trasa.sA, G_ = PROGI_SIECI, P = PROGI_TORU;
  const { odcinki, elementy: W, ZS } = M, NAD = { pod: false, zamkniete: false, rura: -1, glowny: false, portal: false, blisko: false, dno: false };
  /** Elementy w porządku odcinków: pokład i to, co pod nim. `bez` — tory zajezdni i platformy na postoju. */
  const grupy = odcinki.map((q) => ({ q, poklad: W.poklad.filter((e) => e.grupa === q), rury: W.pod.filter((e) => e.grupa === q && (e.osw === OSWIETLENIE.portal || e.s < M.komoraOd(q))), komora: W.pod.filter((e) => e.grupa === q && e.osw !== OSWIETLENIE.portal && e.s >= M.komoraOd(q)), portal: q.wykop[1], portalKolejki: q.wykopKolejki[1], od: q.od - 1000, kres: M.komoraOd(q), koniecKomory: M.komoraDo(q), bokKomory: bokZjazdu(q, M.komoraOd(q)), arkada: null })), bez = W.poklad.filter((e) => e.grupa === null);
  for (const g of grupy) { const s = g.rury.filter((e) => e.id === 'rura-arkada').map((e) => e.s); if (s.length) g.arkada = [Math.min(...s), Math.max(...s)]; }
  for (const g of grupy) { g.szyny = [...g.poklad, ...g.rury, ...g.komora].filter((e) => e.szyna === 'gracz'); g.szynyKolejki = [...g.poklad, ...g.rury, ...g.komora].filter((e) => e.szyna === 'kolejka'); g.odPokladu = g.poklad.reduce((a, e) => Math.min(a, e.s), Infinity); g.doPokladu = g.poklad.reduce((a, e) => Math.max(a, e.s), -Infinity); }
  const szynyRampy = W.rampa.filter((e) => e.szyna === 'glowny');
  /** Cień i światło Słońca: kierunek ku Słońcu w scenie i tangens jego promienia, ustawia `tor21.js`. */
  const slonce = { x: 0, y: 0, z: 1, tg: .06, wzdluz: 0, bok: 0 }, OT = { d: new Float32Array(4 * OTWOROW), ile: 0 };

  // ── Oko ──
  function ustawOko() {
    const s = E.s, z = E.z, b = E.bok, ab = Math.abs(b); NAD.blisko = s > -9 * K - 1.1 * G_.koniec * 1.5 && s < sA + G_.koniec * 1.5;
    // wykop i szyb windy to jeszcze pokład: oko widzi z nich niebo
    let otwarte = false; for (let i = 0; i < M.otwory.length; i++) { const q = M.otwory[i]; if (s > q.od - 50 && s < q.do && b > q.b0 && b < q.b1) { otwarte = true; break; } }
    NAD.pod = s > -12 * K && s < sA && z > -5200 && (z < DNO - 5 && ab < 1700 || z < Z_POKLADU && b > 1240 && b < 9500 && !otwarte); NAD.rura = -1;
    if (NAD.pod) for (let i = 0; i < grupy.length; i++) { const { q, portal, kres } = grupy[i]; if (s > portal - 100 && s < kres && Math.abs(b - bokZjazdu(q, s)) < 1250 && Math.abs(z - zZjazdu(PROFILE_ZJAZDU[q.profil], s - q.szczyt)) < 1100) { NAD.rura = i; break; } }
    NAD.glowny = NAD.pod && NAD.rura < 0; const nad = z - Z_TORU, d = s - sA;
    NAD.portal = d >= 0 && d < 400000 && ab < 5000 + d * .5 && Math.abs(nad) < 4000 + d * .5;
    // z głębi tunelu, z rury zjazdu i z wykopu poniżej płyty odkrytego toru nie widać
    NAD.zamkniete = NAD.pod && (NAD.rura >= 0 || s < sA - G_.przedBrama) || otwarte && z < Z_POKLADU - 20;
    // dno kanału z jego otworami widać z samego kanału albo z góry ponad jego krawędzią
    NAD.dno = ab < 1260 || z + 560 > .74 * (ab - 1660);
    E.podMiastemA = NAD.pod; E.zamknieteA = NAD.zamkniete;
  }

  // ── Rysunek jednego elementu ──
  /** Skąd oko patrzy pod pokład [0…1]: `luk` — jak blisko jest lica portalu, przez który widać rurę (`komora` — tego, za którym od razu jest komora), `kanal` — czy stoi w kanale (1), czy nad lewym pokładem (0). 1 to zwykłe progi. */
  const SKAD = { luk: 1, komora: 1, kanal: 1 };
  function progi(e, zPokladu) {
    const szyny = e.c.rodzaj === 'szyny', q = PR.q; D.a = szyny ? (zPokladu ? G_.szyny : P.szyny) * q : Math.min(P.szyny * q, PR.a * e.c.zasieg); D.b = Math.max(D.a, zPokladu ? G_.sredni * q : szyny ? 90000 : PR.b); D.c = zPokladu ? G_.koniec * q : NIC;
    if (SKAD.luk < 1) przezLuk(szyny); if (SKAD.kanal < 1) zGory();
  }
  function przezLuk(szyny) { const a = (szyny ? G_.przezLuk.szyny : G_.przezLuk.bryly) * PR.q; if (a < D.a) D.a = a + (D.a - a) * SKAD.luk; }
  function zGory() { const b = G_.rampaZPokladu * PR.q; if (b < D.b) D.b = b + (D.b - b) * SKAD.kanal; if (D.a > D.b) D.a = D.b; }
  function rysuj(e, zPokladu) {
    const dx = e.x - E.x, dy = e.y - E.y, dz = e.z - E.z; D.x = dx + e.sx; D.y = dy + e.sy; D.z = dz + e.sz; const w = Math.sqrt(D.x * D.x + D.y * D.y + D.z * D.z); if (zPokladu && w - e.r > G_.koniec * PR.q * 1.05 || !wKadrze(e.r)) return false;
    if (e.gieta >= 0) { D.min = Math.max(0, w - e.r); D.max = w + e.r; }
    else { const zn = e.skala < 0 ? -1 : 1; D.ex = -(dx * e.ck + dy * e.sk) * zn; D.ey = dx * e.sk - dy * e.ck; D.ez = -dz; D.sk = e.tryb === TRYB.podpora ? 1 : Math.abs(e.skala); odleglosci(e.pudlo); }
    const n0 = D.min, c = e.c; R.x = e.x - E.x0; R.y = e.y - E.y0; R.z = e.z; R.kurs = e.kurs; R.s = e.s - E.s0 + e.strefa; R.kat = e.gieta >= 0 ? 0 : e.kat; R.warstwa = e.osw === OSWIETLENIE.portal ? e.lico - E.s0 + e.strefa : -1; R.xp = 0; R.skala = e.skala; R.tryb = e.tryb; R.bok = e.bok; R.rodzaj = e.rodzaj;
    progi(e, zPokladu); poziomy(c); dodatki(c, n0); return true;
  }
  function dodatki(c, n0) {
    D.od = 0; if (c.szklo && n0 < P.szklo * PR.q) { D.po = P.szklo * PR.q; dopisz(c.lSzklo); stan.trojkaty += c.szklo; }
    if (c.ekrany && n0 < PR.b) { D.po = NIC; dopisz(c.lEkrany); }
  }

  // ── Rzeczy ruchome: jeden rekord na wszystkie ──
  const X = Object.assign(new Element(), { skala: 1, kat: 0, tryb: TRYB.prosto, bok: 2, osw: OSWIETLENIE.poklad });
  /** Miejsce rzeczy ruchomej i cienia idzie przez pola: ułamkowy argument zwykłego wywołania to za każdym razem obiekt na stercie. */
  const Y = { s: .5, bok: .5, z: .5 }, C = { s: .5, bok: .5, a: .5, b: .5, dol: .5, gora: .5, moc: .5 };
  /** Część `c` ze środkiem układu na boku Y.bok i wysokości Y.z w drodze Y.s; `obrot` — o 180° wokół pionu. */
  function ruchoma(c, obrot, strefa, rodzaj = RODZAJ.zwykly) {
    if (!c) return; const s = Y.s, bok = Y.bok, z = Y.z, a = o.kat - s / o.r, r = o.r + bok, p = c.pudlo, zn = obrot ? -1 : 1, ck = Math.sin(a) * zn, sk = -Math.cos(a) * zn, cx = (p[0] + p[3]) / 2, cy = (p[1] + p[4]) / 2;
    X.c = c; X.s = s; X.x = r * Math.cos(a); X.y = r * Math.sin(a); X.z = z; X.kurs = a - Math.PI / 2 + (obrot ? Math.PI : 0); X.bok = bok || 2; X.strefa = strefa; X.rodzaj = rodzaj + K_OSW * OSWIETLENIE.poklad; X.ck = ck; X.sk = sk; X.pudlo = p;
    X.sx = cx * ck - cy * sk; X.sy = cx * sk + cy * ck; X.sz = (p[2] + p[5]) / 2; X.r = Math.ceil(Math.sqrt((p[3] - p[0]) ** 2 + (p[4] - p[1]) ** 2 + (p[5] - p[2]) ** 2) / 2); rysuj(X, true);
  }
  function skrzydla(w, otwarcie) {
    const t = gladko(otwarcie), dol = Math.min(1, otwarcie * 5);
    for (let i = 0; i < w.ruch.klapy.length; i++) { const q = w.ruch.klapy[i], d = q[0] + q[2] * t; Y.s = w.s; Y.bok = q[1] ? 2 * w.os + w.bok - d : w.bok + d; Y.z = q[3] * dol; ruchoma(w.klapa, q[1] === 1, w.strefa); }
  }
  /**
   * Klapa w dnie kanału (przęsło 153), którą z toru głównego wynurza się kolejka stacji przy Bramie. Zamyka się, gdy torem jedzie gracz: cztery skrzydła `klapa-kolejki` w poprzek kanału
   * wysuwają się z grubości dna, po dwa z każdej strony. Z tunelu widać ich spód, oświetlony wypiekiem jak strop.
   */
  const klapa = { a: 1, c: czesci.get('klapa-kolejki') ?? null, s: KLAPA_KOLEJKI.przeslo * K + (KLAPA_KOLEJKI.od + KLAPA_KOLEJKI.do) / 2 };
  function klapaWDnie(zTunelu) {
    const c = klapa.c; if (c === null || klapa.a >= .999 || Math.abs(klapa.s - E.s) > G_.sredni * PR.q) return; const { klapy, z } = opis.siec.ruch['klapa-kolejki'], a = o.kat - klapa.s / o.r, fx = Math.sin(a), fy = -Math.cos(a), p = c.pudlo, cy = (p[1] + p[4]) / 2;
    for (let i = 0; i < 4; i++) {
      const [od, , droga, wyzej] = klapy[i & 1], zn = i < 2 ? 1 : -1, w = zn * (od + droga * gladko(klapa.a)), kurs = a + (zn > 0 ? Math.PI : 0), ck = Math.cos(kurs), sk = Math.sin(kurs);      // Y skrzydła idzie od szwu w głąb kieszeni
      X.c = c; X.s = klapa.s; X.x = o.r * Math.cos(a) + fx * w; X.y = o.r * Math.sin(a) + fy * w; X.z = z + wyzej * Math.min(1, klapa.a * 5); X.kurs = kurs; X.bok = 2; X.osw = zTunelu ? OSWIETLENIE.wnetrze : OSWIETLENIE.zwykle; X.strefa = 0; X.rodzaj = zTunelu ? RODZAJ.zwykly + kodSwiatel(ZS.tunel) + K_OSW * OSWIETLENIE.wnetrze : RODZAJ.rampa; X.ck = ck; X.sk = sk; X.pudlo = p;
      X.sx = -cy * sk; X.sy = cy * ck; X.sz = (p[2] + p[5]) / 2; X.r = 1250; rysuj(X, true);
    }
    X.osw = OSWIETLENIE.poklad;
  }
  const pomost = (w, z, bok = 0) => { Y.s = w.s; Y.bok = w.bok + bok; Y.z = z; ruchoma(w.pomost, false, w.strefa); };

  /**
   * Windy gracza. `wGry` — ta, którą teraz jedzie jego platforma: droga ringu i stan 0…1 z migawki (`kolejka.winda`). Pozostałe trzymają pomost na górze, żeby szyna nie miała przerwy; tylko
   * najbliższa oku jest już opuszczona i zamknięta, bo z niej wyjedzie wezwana platforma. Gdy gracz jedzie tym odcinkiem, wszystkie są na górze.
   */
  const wGry = { s: NaN, w: 0 }, stanyGracza = M.windy.map(() => ({ w: NaN, sprzed: false }));
  function windyGracza(dt, jedzie) {
    for (let i = 0; i < M.windy.length; i++) {
      const w = M.windy[i], S = stanyGracza[i], d = Math.abs(w.s - E.s); if (d > G_.sredni * PR.q) { S.w = NaN; continue; }
      const czynna = Math.abs(w.postoj - wGry.s) < 30 && wGry.w > 0; let najblizsza = !jedzie; for (let j = 0; j < M.windy.length && najblizsza; j++) if (j !== i && M.windy[j].q === w.q && Math.abs(M.windy[j].s - E.s) < d) najblizsza = false;
      const cel = czynna ? wGry.w : najblizsza ? 0 : 1, tempo = dt / (czynna ? 1.5 : 6.7), r = cel - S.w; if (!(Math.abs(r) > tempo + .02)) S.w = cel; else S.w = Number.isNaN(S.w) ? cel : S.w + Math.sign(r) * tempo;
      skrzydla(w, klapyWindy(S.w)); if (S.w > .02) pomost(w, w.ruch.pomost * (1 - pomostWindy(S.w)));
    }
  }
  /**
   * Winda statków stacji. Pomost jedzie pod statkiem i zostaje na górze jako kawałek pokładu; gdy z dołu rusza następny statek, ten z góry schodzi pod płytę i odsuwa się w bok, a
   * nowy pomost wjeżdża na jego miejsce. Bez ruchu na szynie pomost zjeżdża, a klapy się zamykają.
   */
  const stanyWind = M.windyStatkow.map(() => ({ z: 0, statek: null, klapy: 0, stary: 9, z0: 0, bez: 9 }));
  function windyStatkow(czas, dt, goscie) {
    for (let i = 0; i < M.windyStatkow.length; i++) {
      const w = M.windyStatkow[i], S = stanyWind[i]; if (Math.abs(w.s - E.s) > G_.sredni * PR.q) { S.statek = null; S.stary = 9; S.bez = 9; continue; }
      if (!w.q) { zajezdnia(w, i, czas); continue; }
      let statek = null, naSzynie = false; for (let j = 0; j < goscie.length; j++) { const g = goscie[j]; if (Math.abs(g.y - POKLAD_LEWY.kolejka) > 5 || g.s < w.q.od - 2000 || g.s > w.q.stopaKolejki + 500) continue; naSzynie = true; if (Math.abs(g.s - w.s) < 3 && g.z < POKLAD_LEWY.zKolejki - .5) statek = g; }
      S.bez = naSzynie ? 0 : S.bez + dt; S.stary += dt;
      if (statek) { const z = statek.z - POKLAD_LEWY.zKolejki; if (z < S.z - 120 && S.z > -300 && S.klapy > .5) { S.stary = 0; S.z0 = S.z; } S.z = z; S.klapy = Math.min(1, S.klapy + dt / .5); }
      else if (S.bez > 3) { S.z = Math.max(w.ruch.pomost, S.z - 420 * dt); if (S.z <= w.ruch.pomost + 5) S.klapy = Math.max(0, S.klapy - dt / w.ruch.czasKlap); }
      else { S.z = Math.min(0, S.z + 420 * dt); S.klapy = Math.min(1, S.klapy + dt / .5); }
      skrzydla(w, S.klapy); if (S.klapy > 0 || S.z > w.ruch.pomost + 5) pomost(w, S.z);
      if (S.stary < DRUGI.wDol + DRUGI.wBok) pomost(w, S.z0 - DRUGI.dol * gladko(S.stary / DRUGI.wDol), DRUGI.bok * gladko((S.stary - DRUGI.wDol) / DRUGI.wBok));
    }
  }
  const PLATFORMY_ZAJEZDNI = W_ZAJEZDNI.map((n) => czesci.get('platforma-' + n) ?? null);
  /** Zajezdnia żyje z zegara gry, bez zapisu stanu: winda wywozi pustą platformę, ta stoi i zjeżdża na przegląd. */
  function zajezdnia(w, nr, czas) {
    const Z = ZAJEZDNIA, t0 = czas + (nr & 1) * Z.okres / 2, cykl = Math.floor(t0 / Z.okres), t = t0 - cykl * Z.okres, b = Z.klapa + Z.jazda, c = b + Z.stoi, wGore = lagodnie((t - Z.klapa) / Z.jazda), wDol = lagodnie((t - c) / Z.jazda), klapy = Math.min(1, t / Z.klapa) * (1 - Math.min(1, Math.max(0, (t - c - Z.jazda) / Z.klapa)));
    skrzydla(w, klapy); if (klapy <= 0) return; const z = w.ruch.pomost * (1 - wGore + wDol); pomost(w, z);
    Y.s = w.s; Y.bok = w.os + w.bok; Y.z = POKLAD_LEWY.zKolejki + z; ruchoma(PLATFORMY_ZAJEZDNI[(cykl * 3 + nr) % W_ZAJEZDNI.length], false, STREFA.kolejka, RODZAJ.platforma);
  }

  // ── Tor główny pod miastem ──
  function przeslaA(przezOtwor) {
    const wNawie = NAD.glowny || NAD.portal, zR = NAD.rura >= 0 ? grupy[NAD.rura].kres - 100 : -Infinity;
    for (let i = 0; i < M.przesla.length; i++) {
      const p = M.przesla[i], pol = K / 2 * p.skala, przezPortal = naWprostKomory >= 0 && p.s > grupy[naWprostKomory].kres && p.s < grupy[naWprostKomory].koniecKomory + 4000; if (NAD.rura >= 0 ? p.s < zR && !(Math.abs(p.s - E.s) < arkada) : !wNawie && !przezPortal && !(NAD.dno && przezOtwor(p.s, pol))) continue; if (Math.abs(p.s - E.s) > G_.tunel) continue;
      const x = o.r * p.c, y = o.r * p.t, dx = x - E.x, dy = y - E.y, dz = Z_TORU - E.z; D.x = dx; D.y = dy; D.z = dz; if (!wKadrze(p.promien)) continue; stan.przesla++;
      D.ex = -(dx * p.t - dy * p.c); D.ey = -(dx * p.c + dy * p.t); D.ez = -dz; D.sk = p.skala; PUDLO[0] = -K / 2; PUDLO[3] = K / 2; odleglosci(PUDLO); const n0 = D.min, n1 = D.max;
      R.x = x - E.x0; R.y = y - E.y0; R.z = Z_TORU; R.kurs = p.kurs; R.s = p.s - E.s0; R.kat = 0; R.warstwa = -2; R.xp = 0; R.skala = p.skala; R.tryb = 0; R.bok = 2;
      for (let k = 0; k < p.czesci.length; k++) {
        const c = p.czesci[k], szyny = c.rodzaj === 'szyny'; R.rodzaj = (szyny ? RODZAJ.szyny : RODZAJ.zwykly) + p.swiatla + (c.luna ? K_OSW * OSWIETLENIE.wnetrze : 0); D.min = n0; D.max = n1; D.a = szyny ? P.szyny * PR.q : Math.min(P.szyny * PR.q, PR.a * c.zasieg); D.b = szyny ? 90000 : PR.b; D.c = NIC; if (przezPortal) { SKAD.luk = SKAD.komora; przezLuk(szyny); SKAD.luk = 1; } else if (SKAD.kanal < 1) zGory(); poziomy(c);
        if (c.drzewa && n0 < D.a * (1 + P.pas)) { D.od = 0; D.po = D.a; R.od = c.drzewa[0]; R.ile = c.drzewa[1]; stan.trojkaty += 2 * c.drzewa[1]; stan.drzewa += c.drzewa[1]; dopisz(L.drzewa); }
        dodatki(c, n0);
      }
    }
  }
  /** Odcinek, przez którego portal widać komorę, albo −1. */
  let naWprostKomory = -1;
  /** [m] jak daleko widać nawę rampy przez okna rury `rura-arkada`; 0 — nie ma ich w pobliżu oka. */
  let arkada = 0;
  const PUDLO = [-K / 2, -2860, -700, K / 2, 3060, 900];

  // ── Klatka ──
  let iglicaA = 1, zmiana = true, czasP = NaN;
  /** Iglica zejścia spod Bramy: 1 — podniesiona, prowadzi ze stacji przy Bramie, 0 — leży w szynie głównej, droga z tunelu jest wolna. Najpierw odchylają się ramiona, potem opada szyna. */
  function iglicaZejscia(a) { if (Math.abs(a - iglicaA) < 1e-5) return; iglicaA = a; zmiana = true; }
  const wyIglicy = {}, osI = { z: 0, kat: 0 };
  function gnijIglice(wpisz) {
    const a = Math.min(1, iglicaA / IGLICA_ZEJSCIA.ruch); for (const q of M.iglica) { const g = zegnij(o, (s, w) => { w[0] = 0; w[1] = Z_TORU + (trasa.odcinek(0).os(s, osI).z - Z_TORU) * a; }, q.s, K, K, wyIglicy); q.x = g.x; q.y = g.y; q.z = g.z; q.kurs = g.kurs; q.skala = g.skala; Object.assign(q.m, { ky: g.ky, kz: g.kz, skret: g.skret, kat: g.kat }); wpisz(q.m); }
    const kat = Math.PI / 2 * (1 - Math.max(0, (iglicaA - IGLICA_ZEJSCIA.ruch) / (1 - IGLICA_ZEJSCIA.ruch)));
    for (const e of W.ramiona) if (e.ruchome) { e.kurs = e.kurs0 + kat; e.kat = e.kat0 * Math.cos(kat); const p = e.c.pudlo, cy = (p[1] + p[4]) / 2; e.ck = Math.cos(e.kurs); e.sk = Math.sin(e.kurs); e.sx = -cy * e.sk; e.sy = cy * e.ck; }
  }
  /** Szyna zejścia w przęśle `n` iglicy (woła ją `przeslaToru`): ustawia rekord egzemplarza; false — schowana w szynie głównej. */
  function szynaIglicy(n) { if (n < IGLICA_ZEJSCIA.od || n > IGLICA_ZEJSCIA.do || iglicaA >= 1) return 1; if (iglicaA < .003) return 0; const q = M.iglica[n - IGLICA_ZEJSCIA.od]; R.x = q.x - E.x0; R.y = q.y - E.y0; R.z = q.z; R.kurs = q.kurs; R.skala = q.skala; R.tryb = TRYB.wiraz + q.m.nr; R.warstwa = -1; return 2; }

  /** `jedzie` — czy platforma z okrętem gracza jest na odcinku zbiorczym i już ruszyła. */
  function klatka(czas, goscie, przezOtwor, jedzie = false) {
    const dt = czas - czasP; czasP = czas; const d = dt > 0 && dt < .25 ? dt : 0;
    OT.ile = 0; naWprostKomory = -1; SKAD.luk = 1; SKAD.kanal = 1; if (!NAD.blisko) return;
    if (!NAD.pod) {
      for (let i = 0; i < grupy.length; i++) {
        const g = grupy[i], od = Math.max(g.odPokladu - E.s, E.s - g.doPokladu, 0); if (od > G_.koniec * PR.q * 1.1) continue;
        // krótka rura M1…M5 od razu otwiera się na komorę: widać ją z wykopu razem z torem głównym
        SKAD.luk = gladko(1 - (g.portal - E.s) / G_.przezLuk.przed);
        if (g.kres < g.portal + G_.wPortal && Math.abs(E.bok - POKLAD_LEWY.szyna) < 1800 && E.s > g.portal - 12000 && E.s < g.portal + 500) { naWprostKomory = i; for (let j = 0; j < g.komora.length; j++) if (g.komora[j].s < g.portal + G_.wPortal + 6000) rysuj(g.komora[j], false); }
        if (naWprostKomory === i) SKAD.komora = SKAD.luk; const luk = SKAD.luk; SKAD.luk = 1; for (let j = 0; j < g.poklad.length; j++) rysuj(g.poklad[j], true); SKAD.luk = luk;
        if (od < 60000) for (let j = 0; j < g.rury.length; j++) {
          const e = g.rury[j], kolejki = e.strefa === STREFA.kolejka, lico = kolejki ? g.portalKolejki : g.portal, naWprost = Math.abs(E.bok - (kolejki ? POKLAD_LEWY.kolejka : POKLAD_LEWY.szyna)) < 1800 && E.s > lico - 12000;      // z wykopu widać rurę aż do miejsca, w którym wyprostowany zjazd chowa się za stropem
          if (E.s < lico + 6000 && e.s < lico + (naWprost ? G_.wPortal : G_.zaPortalem)) rysuj(e, false);
        }
        SKAD.luk = 1;
      }
      if (Math.abs(E.s - 14200) < G_.koniec * PR.q) for (let j = 0; j < bez.length; j++) rysuj(bez[j], true);
      windyGracza(d, jedzie); windyStatkow(czas, d, goscie); if (NAD.dno) klapaWDnie(false); otworyPrzyOku();
    } else {
      if (NAD.glowny) klapaWDnie(true);
      // z rury widać jeszcze wykop za rufą i portal, a z toru głównego wnętrza wszystkich komór na drodze
      for (let i = 0; i < grupy.length; i++) {
        const g = grupy[i], wRurze = NAD.rura === i, przed = E.s - g.kres, za = E.s - M.komoraDo(g.q);
        // przez wylot rury w czole komory widać z ukosa tylko jej koniec
        const wGlab = wRurze ? Infinity : 1500 + 2400 * Math.max(0, przed) / Math.max(40, Math.abs(E.bok - g.bokKomory)); if (wRurze || NAD.glowny && przed > -500 && za < 8000) for (let j = 0; j < g.rury.length; j++) if (g.rury[j].s > g.kres - wGlab) rysuj(g.rury[j], false);
        if (wRurze ? true : NAD.glowny && przed > -G_.tunel && za < G_.tunel) for (let j = 0; j < g.komora.length; j++) rysuj(g.komora[j], false);
        if (wRurze ? E.s < g.portal + 9000 : NAD.glowny && g.kres < g.portal + G_.wPortal && przed > 0 && za < 0 && wGlab > g.kres - g.portal) { for (let j = 0; j < g.poklad.length; j++) { const e = g.poklad[j]; if (wRurze ? Math.abs(e.s - g.portal) < 6000 : e.strefa !== STREFA.kolejka && e.s > g.q.wykop[0] && e.s < g.portal + 6000) rysuj(e, true); } otworyPrzyOku(); }
      }
    }
    if (NAD.portal) for (let i = 0; i < grupy.length; i++) { const g = grupy[i]; for (let j = 0; j < g.komora.length; j++) if (E.s - g.komora[j].s < G_.tunel) rysuj(g.komora[j], false); }
    if (NAD.glowny || NAD.portal) for (let i = 0; i < W.dodatki.length; i++) rysuj(W.dodatki[i], false);
    if (!NAD.zamkniete && Math.abs(E.s - 183 * K) < 120000) for (let i = 0; i < W.ramiona.length; i++) rysuj(W.ramiona[i], false);
    // rura pod portem ma od strony kanału okna na nawę, w której szyna powrotu wspina się na rampę
    const zOkien = NAD.rura >= 0 ? grupy[NAD.rura].arkada : null; arkada = zOkien !== null && E.s > zOkien[0] - 9000 && E.s < zOkien[1] + 3000 ? 9000 : 0;
    SKAD.kanal = NAD.pod ? 1 : 1 - gladko((E.bok - 1300) / 1000); przeslaA(przezOtwor);
    if (arkada > 0) for (let i = 0; i < W.rampa.length; i++) if (Math.abs(W.rampa[i].s - E.s) < arkada) rysuj(W.rampa[i], false);
    if (NAD.rura < 0 && Math.abs(E.s - WYRZUT.s) < (NAD.pod ? G_.tunel : 1.5e6 * PR.q)) for (let i = 0; i < W.rampa.length; i++) { const e = W.rampa[i]; if (!e.przezOtwor || NAD.pod || NAD.dno && przezOtwor(e.s, 300)) rysuj(e, false); }
  }
  const WYRZUT = { s: 24600 };
  /** Otwory pokładu najbliższe oka dla shadera: { od, lico } w drodze od początku klatki, { b0, b1 } bok. Za licem portalu wisi łuk, więc Słońce wpada tylko do niego. */
  function otworyPrzyOku() {
    for (let i = 0; i < M.otwory.length; i++) {
      const q = M.otwory[i], d = Math.max(q.od - E.s, E.s - q.do, 0); if (d > 20000) continue; let k = OT.ile < OTWOROW ? OT.ile++ : -1;
      if (k < 0) { let naj = d; for (let j = 0; j < OTWOROW; j++) { const w = Math.max(OT.d[4 * j] + E.s0 - E.s, E.s - OT.d[4 * j + 1] - E.s0, 0); if (w > naj) { naj = w; k = j; } } if (k < 0) continue; }
      OT.d[4 * k] = q.od - E.s0; OT.d[4 * k + 1] = q.lico - E.s0; OT.d[4 * k + 2] = q.b0; OT.d[4 * k + 3] = q.b1;
    }
  }

  // ── Platforma gracza i goście ──
  /** Gdzie jest droga `s` platformy: numer odcinka, opis stacji i miejsce na ringu. */
  const gdzie = { nr: 0, g: null, s: 0 };
  function odcinekDrogi(s) { const n = nrDrogi(s); gdzie.nr = n; gdzie.g = n >= 10 ? grupy.find((g) => g.q.nr === n) ?? null : null; return gdzie; }
  /** Przęsło toru głównego pod miastem w drodze ringu `s`. */
  function przesloA(s) { let a = 0, b = M.przesla.length - 1; while (a < b) { const m = (a + b + 1) >> 1; if (M.przesla[m].s - K / 2 * M.przesla[m].skala <= s) a = m; else b = m - 1; } return M.przesla[a]; }
  /**
   * Oświetlenie rzeczy jadącej w drodze `s` po szynie `kolejka` albo `gracz`: ustawia R.rodzaj (bez rodzaju powierzchni), R.warstwa i przesunięcia dla świateł wnętrza. `bok`, `z` — jej
   * początek, `pod` — o ile leży pod osią szyny. Zwraca rodzaj powierzchni z oświetleniem.
   */
  const SW = { dy: 0, dz: 0 };
  function oswietl(rodzaj, g, kolejki, s, bok, pol, nad) {
    const { q } = g, lico = kolejki ? g.portalKolejki : g.portal, kres = kolejki ? Math.min(g.kres, q.stopaKolejki + 500) : g.kres; SW.dy = 0; SW.dz = nad; R.warstwa = -1;
    if (s + pol < lico) return rodzaj + K_OSW * OSWIETLENIE.poklad;
    if (s < kres) { R.warstwa = lico - E.s0 + (kolejki ? STREFA.kolejka : STREFA.gracz); return rodzaj + kodSwiatel(kolejki ? ZS.ruraKolejki : ZS.rura) + K_OSW * OSWIETLENIE.portal; }
    SW.dy = bok; SW.dz = WYSOKOSC_SWIATA; return rodzaj + kodSwiatel(s < M.komoraDo(q) ? M.zestawKomory(q) : ZS.tunel);
  }
  /** Cień miękkiego prostokąta na płycie pokładu z pól `C`: środek (s, bok), połowy a × b, wysokość dołu i góry rzeczy nad płytą, siła. */
  function cien(g, ciagly) {
    const { s, bok, a, b, dol, gora, moc } = C, l = L.swiatlo; if (!g || slonce.z < .04 || Math.abs(s - E.s) > G_.cien) return; if (l.ile >= l.max) { l.brak++; return; }
    const h = (dol + gora) / 2, dh = (gora - dol) / 2, kx = -slonce.wzdluz / slonce.z, ky = -slonce.bok / slonce.z, S = s + kx * h, B = bok + ky * h, k = o.kat - S / o.r, r = o.r + B; D.x = r * Math.cos(k) - E.x; D.y = r * Math.sin(k) - E.y; D.z = Z_POKLADU - E.z; if (!wKadrze(Math.ceil(a + b))) return;
    const d = l.d; let i = l.ile++ * N.POLA; d[i] = D.x + E.x - E.x0; d[++i] = D.y + E.y - E.y0; d[++i] = Z_POKLADU + 1.5 + Math.sqrt(D.x * D.x + D.y * D.y + D.z * D.z) * 4e-4; d[++i] = k - Math.PI / 2; d[++i] = S - E.s0; d[++i] = 0; d[++i] = a + (ciagly ? 0 : Math.abs(kx) * dh); d[++i] = b + Math.abs(ky) * dh;
    d[++i] = g[0]; d[++i] = g[1]; d[++i] = Math.min(260, 8 + h * slonce.tg / Math.max(.2, slonce.z)); d[++i] = moc; d[++i] = 1; d[++i] = TRYB.prosto; d[++i] = ciagly ? 1 : 0; d[++i] = 3; stan.trojkaty += 2;
  }
  /** Cień szyn, kei i platform kładzie się na pokładzie w tym samym rysunku co światło. `ksztalt` — prostokąt z puli. */
  function cienie(ksztalt, platformy, ile) {
    if (!ksztalt || !NAD.blisko || NAD.pod || E.z < Z_POKLADU) return; const a = o.kat - E.s / o.r; slonce.wzdluz = slonce.x * Math.sin(a) - slonce.y * Math.cos(a); slonce.bok = slonce.x * Math.cos(a) + slonce.y * Math.sin(a);
    for (let i = 0; i < grupy.length; i++) {
      const g = grupy[i]; if (Math.max(g.odPokladu - E.s, E.s - g.doPokladu, 0) > G_.cien) continue;
      for (let j = 0; j < g.poklad.length; j++) { const e = g.poklad[j]; const gracza = e.szyna === 'gracz' && e.s < g.q.szczyt; if (e.osw !== OSWIETLENIE.poklad || !gracza && !(e.szyna === 'kolejka' && e.s < g.q.front)) continue; C.s = e.s; C.a = e.c.dlugosc / 2; C.dol = 0; C.moc = .72; if (gracza) { C.bok = POKLAD_LEWY.szyna + 37; C.b = 440; C.gora = NAD_POKLADEM; } else { C.bok = POKLAD_LEWY.kolejka + 2; C.b = 112; C.gora = 169; } cien(ksztalt, true); }
    }
    for (let i = 0; i < ile; i++) { const p = platformy[i]; if (p.cien && p.dol + Z_TORU > POKLAD_LEWY.zKolejki - 30) { C.s = p.s; C.bok = p.y; C.a = p.wzor.polowa * .9; C.b = p.wzor.szer + 60; C.dol = 160; C.gora = 160 + p.wzor.wys; C.moc = .6; cien(ksztalt, false); } }
  }

  /** Cewki pod platformą jadącą odcinkiem: fala idzie po szynach tego odcinka (`lista`), `s` — droga ringu, `pas` — numer pasa w warstwie `fala` części. */
  function falaSzyn(lista, s, polowa, m, pas, zwrot, przod = 0, tyl = 0) {
    const F = opis.fala, dal = Math.max(polowa * F.polowa + Math.max(m.tyl, m.przod) * F.koniec, przod, tyl) + 1000;
    for (let i = 0; i < lista.length; i++) {
      const e = lista[i], g = e.c.dodatki?.fala; if (!g || Math.abs(e.s - s) > dal) continue; D.x = e.x - E.x; D.y = e.y - E.y; D.z = e.z - E.z; if (!wKadrze(e.r)) continue; const l = L.swiatlo; if (l.ile >= l.max) { l.brak++; return; }
      const d = l.d; let k = l.ile++ * N.POLA; d[k] = e.x - E.x0; d[++k] = e.y - E.y0; d[++k] = e.z; d[++k] = e.kurs; d[++k] = e.s - E.s0 + e.strefa; d[++k] = (s - e.s) * (e.gieta >= 0 ? Math.abs(e.skala) * e.c.dlugosc / e.dl : 1); d[++k] = polowa; d[++k] = m.tyl;
      d[++k] = g[0]; d[++k] = g[1]; d[++k] = m.przod; d[++k] = m.pelna; d[++k] = e.skala; d[++k] = e.tryb; d[++k] = pas; d[++k] = typCewek(e.c.podzialka > 40, zwrot); stan.trojkaty += g[1] / 3;
    }
  }
  /** To samo na torze głównym pod miastem. */
  function falaPodMiastem(s, polowa, m, zwrot, przod, tyl, dodaj) {
    const F = opis.fala, dal = Math.max(polowa * F.polowa + Math.max(m.tyl, m.przod) * F.koniec, przod, tyl) + 1000; if (s - dal > sA) return;
    for (let i = 0; i < M.przesla.length; i++) { const p = M.przesla[i]; if (Math.abs(p.s - s) < dal && p.szyna?.dodatki?.fala && p.s > M.stopa) dodaj(p, s - p.s, p.szyna.dodatki.fala); }
  }
  for (const l of [W.poklad, W.pod, W.rampa]) for (const e of l) e.dl = e.gieta >= 0 ? Math.max(1, e.c.dlugosc * Math.abs(e.skala) * Math.cos(e.kat)) : 1;

  return { M, NAD, OT, slonce, grupy, wGry, stanyWind, ustawOko, klatka, cienie, iglicaZejscia, szynaIglicy, gnijIglice, odcinekDrogi, przesloA, oswietl, SW, falaSzyn, C, cienRzeczy: (g) => cien(g, false), falaPodMiastem, szynyRampy, get iglica() { return iglicaA; }, wezZmiane() { const z = zmiana; zmiana = false; return z; }, klapa,
    /** Ekrany pod miastem i na pokładzie: [{ id, nazwa, odcinek, s, bok, z, lustro }] — miejsca części, które mają tafle (`tor.ekrany` podaje siatki). */
    miejscaEkranow() { const w = []; for (const l of [W.poklad, W.pod]) for (const e of l) if (e.c.ekrany) w.push({ id: e.id, odcinek: e.grupa?.id ?? null, s: e.s, bok: e.bok === 2 ? 0 : e.bok, z: e.z, lustro: e.skala < 0 }); for (const p of M.przesla) for (const c of p.czesci) if (c.ekrany) w.push({ id: c.id, odcinek: null, s: p.s, bok: 0, z: Z_TORU, lustro: false }); return w; } };
}
