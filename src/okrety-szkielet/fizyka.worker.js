// Demo „okręt na szkielecie z płytami” — FIZYKA W WORKERZE (12-10). Ten sam `ScenaSzkieletu` co w Node i na stronie;
// strona wysyła rozkazy, worker liczy kroki i odsyła migawkę (`migawka.js`). Ciężki krok spowalnia świat, nie obraz:
// strona rysuje i interpoluje dalej z lustra (`fizykaZdalna.js`).
// Wiadomości (kolejność odpowiedzi = kolejność rozkazów; strona stosuje je po kolei):
//   { typ: 'init', surowe: { klucz: { sj, pj, ab, meta } }, opcje, ustawienia }   → { typ: 'gotowy', ms }
//   { typ: 'kroki', id, n, wejscie, rozkazy? }                                    → { typ: 'stan', id, kroki: [pakiet kroku], paczka }
//     (rozkazy — [[nazwa, ...args]] wykonane przed krokami, bez wyniku: celowanie i spust broni — `walka/walka.js`)
//   { typ: 'rozkaz', id, nazwa, args }                                            → { typ: 'wynik', id, wynik, krok, paczka }
//     (`args` wracają w wyniku, bo lustro robi to samo z tymi samymi argumentami; wielkie bufory zostają tutaj — `BEZ_ODDANIA`)
import { buforyOsrodka } from './osrodek/osrodek.js';
import { ScenaSzkieletu, daneModelu } from './scena.js';
import { planFlot, zastosujFloty } from './swiat/floty.js';
import { oddajPartie, parsujGlb } from './obraz/glb.js';
import { zbierzKrok, zbierzPaczke } from './migawka.js';
import { buforyWalki } from './walka/migawkaWalki.js';
import { buforyMysliwcow } from './mysliwce/mysliwce.js';
// AGENT (krok 2 — napęd): automat napędu gracza żyje tylko w workerze (stan na stronę — pole `naped` pakietu kroku)
import { utworzNapedSceny } from './naped/wpiecie.js';
import { punktPowrotu } from './naped/trasa.js';
import { blokadaToru, blokadaZasilania, rozkazToru, zdejmijTor } from './naped/tor.js';
import { strefaPlanety, resetLotu, orientacjaStartu } from './lotPlanetarny.js';
import { zerujHoryzont } from './horyzont.js';
import { rozkazLotu } from './aerodynamika.js';
import { wyrownajKadlub } from './obrotKadluba.js';
import { rozkazZasilania } from './naped/zasilanie.js';
import { blokadaDoku, blokadaZasilaniaDoku, rozkazDoku } from './dok/dok.js';
import { brakPaliwa } from './dok/paliwo.js';
import { ustawPierscienie } from './pierscienie/stan.js';
import { ustawMiastoSceny } from '../game/miastoB/lot.js';
// AGENT (kolizje w ringu, 2026-12-24): ściany ringu Terra Novy i statki, które w nim latają — reguła `kolizje-ringu`
import { BudowaRingu, NAZWY_SCIAN } from './ring/budowa.js';
import { ustawRuchRingu } from './ruchRingu/stan.js';
import { ustawMapeLadu } from '../game/ringSzeroki/mapa.js';
import { ustawProbe } from '../game/dzielnicaProbna/miejsce.js';

let sc = null;
let budowaRingu = new BudowaRingu();
/** Rozkazy z wielkimi buforami: argumenty nie wracają na stronę. */
const BEZ_ODDANIA = new Set(['ringPlik', 'ring', 'mapaLadu']);
const znane = { wolne: new Map(), stan: new Map() };

// wynik strzału bez obiektów silnika (okręt — indeks; pola, których strona używa)
function wynikStrzalu(w) {
  if (!w) return null;
  if (!w.traf) return { trafienie: false, msPromien: w.msPromien };
  const t = w.traf;
  return { trafienie: true, okret: sc.okrety.indexOf(w.okret), traf: { o: t.o, belka: t.belka, x: t.x, y: t.y, z: t.z, t: t.t },
    swiat: w.swiat, nSw: w.nSw, pochloniete: w.pochloniete, reszta: w.reszta, oderwaneN: w.oderwane.length, wezly: w.wezly, belkiZerwane: w.belkiZerwane || 0,
    hp: t.o >= 0 ? w.okret.stan.hp[t.o] : null, ms: w.ms, msPromien: w.msPromien, msPrawo: w.msPrawo };
}

/** Powrót na poziom ringu i planet z daleka: zwykła podróż (skok albo hipercruise), z tymi samymi blokadami co TRAVEL TO. */
const POWROT = 'poziom';
function powrotPodroza(port) {
  const b = sc.gracz.model.bodies[0].pos, z0 = sc.zStartu ?? 0, q = punktPowrotu({ x: b.x, y: b.y, z: b.z - z0 }, sc.naped.kule, port);
  const nazwa = q.port ? 'Ring Terra Novy' : 'Poziom ringu i planet', blad = ROZKAZY.naped('lec', { id: POWROT, nazwa, x: q.x, y: q.y, z: q.z || 0, kurs: q.kurs });
  return sc.naped._startPodrozy ? { wl: true, powod: '', podroz: true, nazwa } : { wl: false, powod: blad || 'napęd zajęty' };
}

const ROZKAZY = {
  // null — żadna planeta nie ma teraz danych terenu (wymiana w locie, `src/gra/planeta21/wymiana.js`)
  planeta21: (k, pole) => { sc.planeta21 = k ? strefaPlanety(k, pole) : null; return true; },
  // pierścienie planet (obiekty `pierscienieSwiata` w układzie fizyki); pusta lista — brak. Lustro robi to samo w `okrety.js`
  pierscienie: (lista) => ustawPierscienie(sc, lista),
  // miasto rozrywki na ringu (`src/game/miastoB/lot.js`): dane układu albo null
  miastoB: (dane) => ustawMiastoSceny(sc, dane),
  // ściany ringu (`ring/budowa.js`): pliki pola po jednym (rozpakowane bajty), opis ringu (`daneRingu`) albo null, wyłącznik z przełącznika
  // w grze; przeżywają reset. Pytania narzędzi: odstęp punktu świata od ściany, prześwit całego okrętu
  // ląd szerokiego ringu (`game/ringSzeroki/mapa.js`): jedna mapa po erozji, ta sama co na karcie
  mapaLadu: (m) => { ustawMapeLadu(m); sc.ring?.pole.zabudowa?.zMapaLadu(); return true; },
  // próbna dzielnica z city buildera na lądzie ringu (`game/dzielnicaProbna/miejsce.js`): bryły domów, przełącznik w F2
  probaDzielnicy: (p) => { ustawProbe(p); sc.ring?.pole.zabudowa?.zProba(); return true; },
  ringPlik: (nazwa, bajty) => budowaRingu.plik(nazwa, bajty),
  ring: (dane) => budowaRingu.zbuduj(sc, dane),
  ringWl: (wl) => budowaRingu.ustaw(sc, wl),
  ringOdstep: (x, y, z) => { const w = sc.ring?.opis(x, y, z); return w ? { ...w, sciana: w.odstep >= 399 ? 'daleko' : NAZWY_SCIAN[w.rodzaj] ?? w.rodzaj } : null; },
  ringPrzeswit: (id) => { const ok = sc.okrety.find((o) => o.id === id) ?? sc.gracz; return sc.ring && ok ? sc.ring.przeswit(ok) : null; },
  ringStan: () => ({ wl: budowaRingu.wl, zbudowany: !!budowaRingu.ring, dziala: sc.ring !== null, ms: { ...budowaRingu.ms }, licz: sc.ring ? { ...sc.ring.licz } : null,
    ruch: sc.ruchRingu ? { ...sc.ruchRingu.licz, narysowanych: sc.ruchRingu.R.stan.n, zapisow: sc.ruchRingu.R.zapisy.licz.zapisow } : null }),
  // statki w ringu (`ruchRingu/stan.js`): dane z `daneRuchuRingu` albo null; lustro robi to samo w `okrety.js`
  ruchRingu: (dane) => ustawRuchRingu(sc, dane),
  steryPlanety: co => {
    if (sc.gracz?.zniszczony) return false;
    if (co === 'poziom' && sc.naped?.reczny3D) { sc.naped.reczny3D.wyrownaj = true; return true; }
    return rozkazLotu(sc.planeta21, co, sc.lot);
  },
  zmienOkretGracza: (klucz, wyposazenie) => sc.zmienOkretGracza(klucz, wyposazenie),
  reset: (o) => { sc.reset(o || {}); return true; },
  // świat okrętów w biegu (`swiat/swiatOkretow.js`) — lustro strony wykonuje to samo z tymi samymi argumentami
  dodajOkret: (klucz, miejsce) => sc.dodajOkret(klucz, miejsce),
  usunOkret: (id) => sc.usunOkret(id),
  floty: (sklad) => {
    const plan = planFlot(sc, sklad);
    zastosujFloty(sc, plan);
    return plan;
  },
  // walka (`walka/walka.js`): cel okrętu i spust grupy
  celuj: (id, cel) => sc.walka.celuj(id, cel),
  ogien: (id, grupa, trzymaj, cel) => sc.walka.ogien(id, grupa, trzymaj, cel),
  // nastawy zasięgu broni (`walka/bronie.js`: `nastawyWalki`) — przełączniki w grze; przeżywają reset sceny
  nastawyWalki: (n) => sc.walka.ustawNastawy(n),
  // kierowanie ogniem gracza (`walka/automat.js`): grupy na automacie, cele wskazane, salwa rakiet w cele
  autoGrup: (id, maska) => sc.walka.autoGrup(id, maska),
  // obrona punktowa (`walka/obronaPunktowa.js`, przełącznik w grze): wszyscy / gracz / wrogowie / wył.; przeżywa reset
  obronaPunktowa: (tryb) => sc.walka.ustawObrone(tryb),
  // obrona punktowa okrętu jawnie (narzędzia: bierna kukła bez AI ma PD wyłączoną — `obronaAktywna`)
  obronaOkretu: (id, wl) => sc.walka.obronaOkretu(id, wl),
  celeWskazane: (id, ids) => sc.walka.celeWskazane(id, ids),
  salwaRakiet: (id) => sc.walka.salwaRakiet(id),
  // hologram namierzonego celu: część, w którą biją automat i rakiety, i okręt, którego uszkodzenia ma dostawać strona
  skupienie: (id, cel, rodzaj, nr, x, y, z) => sc.walka.skupienie(id, cel, rodzaj, nr, x, y, z),
  podglad: (id) => { sc.podglad = id ?? -1; return true; },
  // bomby (`walka/bomby.js`): zrzut bomby 'atom' | 'plazma' w cel — wynik migawką (`bomby.wynik`)
  bomba: (id, rodzaj, cel) => sc.bomby.zrzuc(id, rodzaj, cel),
  superbron: (rodzaj, cel, poziom) => sc.superbronie.uruchom(rodzaj, cel, poziom),
  // myśliwce (`mysliwce/`): z (klawisz Z), rozkaz, cele, wl, sklad, wrogNosiciele, wrogaEskadra — wynik migawką
  mysliwce: (nazwa, ...a) => sc.mysliwce.rozkaz(nazwa, ...a),
  // tarcze okrętów (`tarcze/`) — przełącznik „Tarcze” w grze; przeżywa reset sceny
  tarcze: (wl, mocne) => sc.ustawTarcze(wl, mocne),
  // tryb TARCZE gracza (dawna postawa: pole twardsze i widoczne, okręt wolniejszy) — przeżywa reset sceny
  postawaTarcz: (wl) => sc.ustawPostaweTarcz(wl),
  // obrót kadłuba gracza strzałkami (`obrotKadluba.js`): { tryb: 'dysze' | 'dawny', stabilizacja } — przełączniki w grze;
  // przeżywa reset
  obrotKadluba: (o) => sc.ustawObrot(o),
  // klawisz L — stabilizacja obrotu wł. / wył. (bez argumentu — przełącz) → stan; Home — powrót na poziom ringu i planet:
  // blisko dyszami, z daleka i znad planety podróżą (drugi raz — przerywa). `port` — brama ringu { x, y, z, kurs } → { wl, powod, podroz?, nazwa? }
  stabilizacja: (wl) => sc.przelaczStabilizacje(wl),
  powrotPlaszczyzny: (port = null) => {
    const P = sc.naped?.podroz;
    if (P?.cel.id === POWROT) { sc.naped.przerwij('powrót przerwany'); return { wl: false, powod: 'przerwany' }; }
    const w = sc.powrotDoPlaszczyzny();
    return w.podroz ? powrotPodroza(port) : w;
  },
  taranuj: (v, strona) => sc.taranuj(v, strona),
  // gracz w miejscu (x, y, z — początek modelu, układ fizyki; kurs yaw) — narzędzia nowej gry (`__gra.ustawGracza`); prędkość
  // i orientacja (macierz 3 × 3 wierszami) opcjonalne
  ustawGracza: (x, y, z, yaw = Math.PI / 2, vx = 0, vy = 0, vz = 0, R = null) => {
    if (!sc.gracz) return false;
    if (sc.tor?.T.siec?.lad) zdejmijTor(sc);
    resetLotu(sc.planeta21);
    zerujHoryzont(sc.horyzont);
    sc.lot.ped = 0;
    wyrownajKadlub(sc.lot);
    sc.lot.obrotZ = 0;
    sc.gracz.ustawPoze(x, y, z, yaw, vx, vy, vz, R || orientacjaStartu(sc.planeta21, x, y, z, yaw));
    if (R) sc.lot.poziomowanie = false;               // zadana orientacja zostaje, zamiast wracać do poziomu
    return true;
  },
  tryb: (t) => { sc.trybTaranu = t === 'bryla' ? 'bryla' : 'okret'; return sc.trybTaranu; },
  ustawKukly: (t) => sc.ustawKukly(t),
  ustawSprezystosc: (wl) => sc.ustawSprezystosc(wl),
  zgniot: (t) => sc.ustawZgniot(t),
  // zderzenia dużych okrętów i rozbicie o grunt: 'kruche' | 'sztywne' (`ZDERZENIA_KRUCHE`) — przełącznik w grze; przeżywa reset
  zderzenia: (t) => sc.ustawZderzenia(t),
  lamanie: (t) => sc.ustawLamanie(t),      // łamanie okrętów bronią (`walka/lamanie.js`) — przełącznik w grze; przeżywa reset
  // grunt i woda planety: 'ustepuje' | 'sztywny' (`osrodek/`) — przełącznik w grze; przeżywa reset
  grunt: (t) => sc.ustawGrunt(t),
  // opór powietrza nad planetą: 'nowy' | 'dawny' (`oporPowietrza.js`) — przełącznik w grze; przeżywa reset
  opor: (t) => sc.ustawOpor(t),
  // zestrzelone okręty nad planetą: 'rozpad' | 'dawne' (`spadanie.js`) — przełącznik w grze; przeżywa reset
  spadanie: (t) => sc.ustawSpadanie(t),
  stabilizatory: (t) => { sc.trybStabilizatorow = t === 'tabela' ? 'tabela' : 'mocne'; return sc.trybStabilizatorow; },
  odlamki: (wl) => { sc.zderzeniaOdlamkow = !!wl; return sc.zderzeniaOdlamkow; },
  strzelSwiat: (...a) => wynikStrzalu(sc.strzelSwiat(...a)),
  // AGENT (krok 2 — napęd): rozkazy automatu napędu (`naped/automat.js`: kule, cel, lec, warp, hiper, przerwij, stan)
  naped: (nazwa, ...a) => {
    // Hamulec musi działać także po zużyciu paliwa w locie.
    if (nazwa === 'hiper' && sc.naped?.reczny3D) return sc.naped.przelaczHiper();
    const p = sc.planeta21;
    if (p?.aktywna && p.stan.h < p.k.minSkok && (nazwa === 'lec' || nazwa === 'warp' || nazwa === 'hiper'))
      return sc.naped?._zglos('Wznieś się na ' + p.k.minSkok / 1000 + ' km, aby użyć napędu podróżnego');
    const tor = blokadaToru(sc, nazwa, a[0]) || blokadaDoku(sc, nazwa) || brakPaliwa(sc, nazwa);
    if (tor) return sc.naped?._zglos(tor);
    return sc.naped ? sc.naped.rozkaz(nazwa, ...a) : null;
  },
  // tor szybkiego ruchu (`naped/tor.js`): 'trasa' (dane z `daneToru` albo null), 'start', 'jedz', 'przerwij', a przy stacji
  // 'gracz' ({ wojskowy, reputacja }), 'zamow' i 'rezygnuj' → { ok, powod? }
  tor: (nazwa, dane) => (sc.dok?.faza && (nazwa === 'zamow' || nazwa === 'start') ? { ok: false, powod: 'Okręt trzyma dok' } : rozkazToru(sc, nazwa, dane)),
  // dok okrętu gracza (`dok/dok.js`): 'miejsca', 'dok', 'napraw', 'stopNaprawy', 'tankuj', 'stopPaliwa', 'bron', 'stopBroni', 'paliwo' → { ok, powod? }
  dok: (nazwa, dane) => rozkazDoku(sc, nazwa, dane),
  // broń zapisana przez gracza { nazwa gniazda: broń } — lustro robi to samo; przeżywa reset
  wyposazenie: (spis) => sc.ustawWyposazenie(spis),
  zasilanie: (co, wl, id) => {
    const tor = blokadaZasilania(sc, id ?? null) || blokadaZasilaniaDoku(sc, id ?? null);
    if (tor) { sc.naped?._zglos(tor); return false; }
    return rozkazZasilania(sc, co, wl, id);
  },
  // AGENT (krok 5 — AI): rozkazy AI okrętów (`ai/ai.js`: wlacz, wszystkie, kukly, ustawienia, strona)
  ai: (nazwa, ...a) => sc.ai.rozkaz(nazwa, ...a),
  // wnętrzności okrętów wł. / wył. (`wnetrznosci/`: rdzeń, silniki, śmierć) — przełącznik w grze; przeżywa reset
  wnetrznosci: (wl) => sc.wnetrznosci.ustaw(wl),
  // narzędzia (sceny `wn*` gra-zrzuty): rdzeń okrętu `id` w zero — śmierć od rdzenia w najbliższym kroku
  zniszczRdzen: (id) => { const ok = sc.okrety.find((o) => o.id === id); if (!ok || !sc.wnetrznosci.wl) return false; sc.wnetrznosci.stan(ok).hp = 0; return true; },
  strzelM: (bron, ox, oy, oz, dx, dy, dz, idx) => wynikStrzalu(sc.strzelM(bron, ox, oy, oz, dx, dy, dz, idx >= 0 ? sc.okrety[idx] : null))
};

self.onmessage = (ev) => {
  const m = ev.data;
  try {
    if (m.typ === 'init') {
      const t0 = performance.now();
      // modele z surowych plików — te same co na stronie (budowa deterministyczna: lustro strony ma identyczne struktury)
      const modele = {};
      for (const [k, r] of Object.entries(m.surowe)) { modele[k] = daneModelu(r.sj, r.pj, parsujGlb(r.ab), r.meta); oddajPartie(modele[k]); }
      sc = new ScenaSzkieletu(modele, m.opcje);
      const u = m.ustawienia || {};
      if (u.zderzeniaOdlamkow !== undefined) sc.zderzeniaOdlamkow = u.zderzeniaOdlamkow;
      if (u.sprezystosc !== undefined) sc.ustawSprezystosc(u.sprezystosc);
      sc.naped = utworzNapedSceny(sc);
      budowaRingu = new BudowaRingu();
      self.postMessage({ typ: 'gotowy', ms: performance.now() - t0 });
    } else if (m.typ === 'kroki') {
      Object.assign(sc.wejscie, m.wejscie);
      if (m.rozkazy) for (const r of m.rozkazy) { const f = ROZKAZY[r[0]]; if (f) f(...r.slice(1)); }
      const kroki = [];
      for (let i = 0; i < m.n; i++) { const dt = sc.krok(); kroki.push(zbierzKrok(sc, dt)); }
      const { paczka, transfer } = zbierzPaczke(sc, znane, false);
      for (const k of kroki) { buforyOsrodka(k.osrodek, transfer); buforyWalki(k.walka, transfer); buforyMysliwcow(k.mysliwce, transfer); }     // tablice walki i maszyn bez kopii
      self.postMessage({ typ: 'stan', id: m.id, wymus: !!m.wymus, kroki, paczka }, transfer);
    } else if (m.typ === 'rozkaz') {
      const f = ROZKAZY[m.nazwa];
      // zdarzenia walki od nowa: pakiet wyniku niesie tylko zdarzenia TEGO rozkazu (strzał testowy, pole), nie powtórkę
      // zdarzeń ostatniego kroku — strona dostałaby je drugi raz (iskry, trafienia pola, efekty broni)
      if (sc.walka) sc.walka.zerujZdarzenia();
      const wynik = f ? f(...(m.args || [])) : null;
      // stan po rozkazie (ramy i ciała — taran przestawia okręt; reszta zbiorczo, po resecie w całości)
      const krok = zbierzKrok(sc, 0, false);
      const reset = m.nazwa === 'reset' || (m.nazwa === 'floty' && wynik.odNowa);
      if (m.nazwa === 'zmienOkretGracza' && wynik) {
        znane.wolne.delete(sc.gracz.id);
        znane.stan.delete(sc.gracz.id);
        znane.wersje?.delete(sc.gracz.id);
      }
      if (reset) { znane.wolne.clear(); znane.stan.clear(); }
      const { paczka, transfer } = zbierzPaczke(sc, znane, reset);
      buforyWalki(krok.walka, transfer); buforyMysliwcow(krok.mysliwce, transfer);
      self.postMessage({ typ: 'wynik', id: m.id, nazwa: m.nazwa, args: BEZ_ODDANIA.has(m.nazwa) ? [] : m.args, wynik, krok, paczka }, transfer);
    }
  } catch (e) { self.postMessage({ typ: 'blad', id: m.id, blad: String(e?.stack || e) }); }
};
