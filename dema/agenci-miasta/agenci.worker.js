// dema/agenci-miasta/agenci.worker.js
//
// MIASTO W OSOBNYM WĄTKU: gospodarka gry i agenci liczą się tutaj, strona dostaje tylko migawki do rysowania (jak fizyka okrętów w grze).
// Strona wysyła: { co: 'miasto' | 'predkosc' | 'przewin' | 'krok' | 'droga' | 'kto' | 'budynek', … }; wątek oddaje: 'miasto' (raz na miasto),
// Pożary są włączone od razu, bez dnia ostrzeżenia, a { co: 'podpal', nr } podpala budynek.
// 'drogi' (po zamknięciu drogi), 'ruch' (co krok jazdy), 'liczby' (dwa razy na sekundę), 'opis' i 'opisBudynku' (na pytanie).
import { wczytajMiasto } from '../../src/game/cityBuilder/miastoBudowy.js';
import { usunDroge } from '../../src/game/cityBuilder/grafBudowy.js';
import { podsumowanie } from '../../src/game/cityBuilder/gospodarkaBudowy.js';
import { BUDOWLE } from '../../src/game/cityBuilder/budowleBudowy.js';
import { AGENCI } from '../../src/game/cityBuilder/agenciLiczby.js';
import { GDZIE, nazwisko } from '../../src/game/cityBuilder/agenciPodroze.js';
import { utworzAgentow, krokAgentow } from '../../src/game/cityBuilder/agenciMiasta.js';
import { obciazenie, opisAgenta, stanRuchu } from '../../src/game/cityBuilder/agenciOpis.js';
import { POLA } from '../../src/game/cityBuilder/agenciBufor.js';
import { podpal, plonie } from '../../src/game/cityBuilder/pozaryMiasta.js';
import { zasiedl } from './ludzie.js';
import { sieciOsiedli } from './osiedla.js';
import { dojsciaBudynkow } from '../../src/game/cityBuilder/osiedleGrunt.js';

let miasto = null, G = null, M = null, baza = null, zamkniete = [], predkosc = 1, zegar = 0, ostatnio = 0, sledzony = 0, budynek = -1, krokMiasta = null, msKroku = 0, msGosp = 0, krokow = 0, krokFilmu = 0, start = 0;
/** Dane budynków do rysunku i kliknięć. */
const daneBudynkow = () => G.B.map((b, i) => (b ? { nr: i, id: b.id, typ: b.typ, kl: b.kl, x: b.x, y: b.y, r: b.r } : null));

/** Drogi, ścieżki, place i podjazdy osiedli do rysunku. */
const osiedlaDoRysunku = (sieci) => miasto.stan.strefy.map((s) => sieci(s.klucz)).filter(Boolean).map((D) => ({ odcinki: D.odcinki.filter((o) => o.klasa !== 'podjazd' && o.klasa !== 'prog').map((o) => ({ pkt: o.pkt, szer: o.szer, chodnik: o.chodnik || 0, sciezka: o.rodzaj !== 'droga' })), place: D.place.map((q) => [q.x, q.y, q.r]), dojscia: dojsciaBudynkow(D).map((q) => [...q.A, ...q.B, q.szer, q.co === 'auto' ? 1 : 0]) }));

async function otworz({ nazwa, ludzi, od }) {
  const t0 = performance.now(), r = await fetch(new URL(`./miasta/${nazwa}.json`, import.meta.url));
  if (!r.ok) throw new Error(`nie ma pliku miasta ${nazwa}`);
  miasto = wczytajMiasto(await r.text()); zamkniete = [];
  baza = { wezly: miasto.stan.wezly, krawedzie: miasto.stan.krawedzie, ronda: miasto.stan.ronda };
  ({ G, krok: krokMiasta } = zasiedl(miasto, ludzi, { rezydencji: { srednie: 3, duze: 8 }[nazwa] || 0 })); G.pozaryCzynne = true; G.pozary.ostrzezenie = G.czas - AGENCI.doba; const sieci = sieciOsiedli(miasto); M = utworzAgentow({ czas: G.czas, siecOsiedla: sieci }); krokAgentow(M, 0, G, miasto); start = M.polnoc; sledzony = 0; budynek = -1; msKroku = msGosp = krokow = 0;
  if (od) przewin(od * AGENCI.doba);
  const typy = new Map(miasto.stan.strefy.map((s) => [s.klucz, s.typ]));
  self.postMessage({
    co: 'miasto', nazwa, ludzi, drogi: baza, cytadela: miasto.stan.cytadela, osiedla: osiedlaDoRysunku(sieci), ms: Math.round(performance.now() - t0), budynki: daneBudynkow(),
    bryly: [...miasto.stan.budynki.map((b) => { const nr = G.mapa.get(b.id); return [b.x, b.y, b.obrot, b.dl, b.gl, G.B[nr]?.grupa === 'patrycjusze' ? 'rezydencja' : typy.get(b.strefa), nr]; }), ...(miasto.stan.budowle || []).map((b) => [b.x, b.y, b.obrot, BUDOWLE[b.rodzaj].dl, BUDOWLE[b.rodzaj].gl, b.rodzaj, G.mapa.get(b.id)])]
  });
  migawka(); liczby();
}

/** Kawałek czasu gry w stałych krokach jazdy; gospodarka idzie co sekundę. */
function idz(dt, zMigawka) {
  zegar += dt;
  while (zegar >= AGENCI.krok - 1e-9) {
    zegar -= AGENCI.krok;
    const a = performance.now(); krokMiasta(AGENCI.krok);
    const b = performance.now(); krokAgentow(M, AGENCI.krok, G, miasto);
    const c = performance.now(); msGosp += b - a; msKroku += c - b; krokow++;
    if (zMigawka) migawka();
  }
}
/** Przewija do pory doby `t` [s] bez rysowania. */
function przewin(t) { const ile = (((t - (M.czas - M.polnoc)) % AGENCI.doba) + AGENCI.doba) % AGENCI.doba; idz(ile, false); zegar = 0; }

/** Kopia bufora agentów: strona dostaje dokładnie to, co dostanie obraz 3D w grze. */
function migawka() {
  const B = M.bufor, n = B.n, d = { co: 'ruch', czas: M.czas, polnoc: M.polnoc, n, teraz: B.teraz.slice(0, n * POLA), swiatla: swiatla(), woda: M.gasza.filter((q) => q.leje).map((q) => [q.dysza[0], q.dysza[1], q.cel[0], q.cel[1]]), ogien: G.pozary.lista.map((q) => ({ id: q.id, x: q.x, y: q.y, r: q.r, sila: q.sila, spalone: q.spalone, ruina: q.ruina, faza: q.faza })) }, tab = [d.teraz.buffer];
  for (const k of ['klasa', 'grupa', 'cel', 'gdzie', 'ukryty', 'numer', 'rodzaj', 'ladunek']) { d[k] = B[k].slice(0, n); tab.push(d[k].buffer); }
  self.postMessage(d, tab);
}
/** Które łączniki mają zielone (bity) — do rysunku świateł. */
const swiatla = () => M.S.skrz.map((K) => (K.fazy ? (M.A.swZmiana[K.id] ? -1 : M.A.swFaza[K.id]) : -2));

function liczby() {
  const r = stanRuchu(M), p = podsumowanie(G), o = new Float32Array(M.S.odcinki.length * 2);
  obciazenie(M, o);
  let suma = 0, n = 0;
  for (const b of G.B) if (b) { suma += b.sumaMin; n += b.zatrudnieni; }
  self.postMessage({ co: 'liczby', ruch: r, ludnosc: p.ludnosc, zadowolenie: p.zadowolenie, dojazd: n ? suma / n : 0, bezPracy: p.bezrobotni, odlatuja: p.odlatuja, uwagi: p.uwagi, obciazenie: o, msKroku: krokow ? msKroku / krokow : 0, msGosp: krokow ? msGosp / krokow : 0, dzien: Math.round((M.polnoc - start) / AGENCI.doba) + 1, zamkniete: zamkniete.length, sluzby: G.sluzby ? { szpital: G.sluzby.szpital?.minut ?? null } : null, zapas: G.dostawy ? G.dostawy.srednio : null });
  msKroku = msGosp = krokow = 0;
  if (sledzony) opis();
  if (budynek >= 0) opisBudynku();
}

function opis() { const o = opisAgenta(M, G, sledzony); self.postMessage({ co: 'opis', opis: o, nr: sledzony }); if (!o) sledzony = 0; }
/** Kto mieszka i pracuje w budynku, gdzie teraz są i skąd dojeżdżają. */
function opisBudynku() {
  const b = G.B[budynek], P = M.P;
  if (!b) { self.postMessage({ co: 'opisBudynku', opis: null }); return; }
  const gdzie = [0, 0, 0, 0], pary = new Map(), osoby = [];
  for (let g = 0; g < P.n; g++) {
    const dom = P.dom[g] === budynek, praca = P.praca[g] === budynek;
    if (!dom && !praca) continue;
    gdzie[P.gdzie[g]] += P.osob[g];
    const inny = dom ? P.praca[g] : P.dom[g];
    pary.set(inny, (pary.get(inny) || 0) + P.osob[g]);
    if (osoby.length < 4) osoby.push(nazwisko({ dom: P.dom[g], praca: P.praca[g], nr: P.nr[g] }));
  }
  const ogien = G.pozary.lista.find((q) => q.id === b.id);
  self.postMessage({ co: 'opisBudynku', opis: { ogien: ogien ? { plonie: plonie(ogien), sila: ogien.sila, spalone: ogien.spalone, wozy: ogien.wozy, wDrodze: ogien.droga.length, ruina: ogien.ruina, faza: ogien.faza } : null, nr: budynek, typ: b.grupa === 'patrycjusze' ? 'rezydencja' : b.typ, kl: b.kl, roboty: b.roboty || 0, zapas: G.dostawy?.zapas.get(b.id) ?? -1, wozy: P.sluzby.zajete.get(b.id) || 0, x: b.x, y: b.y, mieszka: b.mieszka, mieszkan: b.m, pracuje: b.pracuje, etaty: b.p, zadowolenie: b.m > 0 ? Math.round(b.zad) : null, minuty: b.zatrudnieni ? b.sumaMin / b.zatrudnieni : null, gdzie: { dom: gdzie[GDZIE.dom], doPracy: gdzie[GDZIE.doPracy], praca: gdzie[GDZIE.praca], doDomu: gdzie[GDZIE.doDomu] }, osoby, pary: [...pary].sort((a, c) => c[1] - a[1]).slice(0, 40).map(([nr, osob]) => ({ x: G.B[nr].x, y: G.B[nr].y, osob, typ: G.B[nr].typ })) } });
}

/** Zamyka albo otwiera drogę pod punktem: domy zostają, znika tylko przejazd. */
function droga({ x, y }) {
  const i = zamkniete.findIndex((q) => Math.hypot(q.x - x, q.y - y) < 60 || (q.odc && q.odc.some(([ax, ay, bx, by]) => { const dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(ax + dx * t - x, ay + dy * t - y) < 25; })));
  if (i >= 0) zamkniete.splice(i, 1); else zamkniete.push({ x, y });
  let st = { ...miasto.stan, ...baza };
  const klucz = (s, k) => { const A = s.wezly[k.a], B = s.wezly[k.b]; return [A.x, A.y, B.x, B.y]; };
  for (const q of zamkniete) {
    const r = usunDroge(st, q.x, q.y, 40);
    if (r.blad) { zamkniete.splice(zamkniete.indexOf(q), 1); self.postMessage({ co: 'blad', tekst: r.blad }); continue; }
    const zostaly = new Set(r.stan.krawedzie.map((k) => klucz(r.stan, k).join()));
    q.odc = st.krawedzie.map((k) => klucz(st, k)).filter((k) => !zostaly.has(k.join()));
    st = { ...st, wezly: r.stan.wezly, krawedzie: r.stan.krawedzie, ronda: r.ronda || st.ronda };
  }
  miasto.stan.wezly = st.wezly; miasto.stan.krawedzie = st.krawedzie; miasto.stan.ronda = st.ronda;
  self.postMessage({ co: 'drogi', drogi: { wezly: st.wezly, krawedzie: st.krawedzie, ronda: st.ronda }, zamkniete: zamkniete.map((q) => ({ x: q.x, y: q.y, odc: q.odc })) });
}

const obsluga = {
  miasto: otworz,
  predkosc: ({ v }) => { predkosc = v; },
  przewin: ({ t }) => { przewin(t); migawka(); liczby(); },
  krok: () => { idz(AGENCI.krok, true); if (++krokFilmu % 5 === 0) liczby(); },
  droga,
  kto: ({ nr }) => { sledzony = nr; budynek = -1; if (nr) opis(); },
  podpal: ({ nr }) => { podpal(G, G.B[nr]); if (budynek >= 0) opisBudynku(); },
  budynek: ({ nr }) => { budynek = nr; sledzony = 0; if (nr >= 0) opisBudynku(); }
};
self.onmessage = async ({ data }) => { try { await obsluga[data.co](data); } catch (e) { self.postMessage({ co: 'blad', tekst: String(e?.stack || e) }); } };

let doLiczb = 0;
setInterval(() => {
  const t = performance.now(), dt = Math.min(0.12, (t - ostatnio) / 1000);
  ostatnio = t;
  if (!M) return;
  try { if (predkosc > 0) idz(dt * predkosc, true); } catch (e) { predkosc = 0; self.postMessage({ co: 'blad', tekst: String(e?.stack || e) }); }
  if ((doLiczb += dt) >= 0.5) { doLiczb = 0; liczby(); }
}, 25);
