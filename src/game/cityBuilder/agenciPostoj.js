// City builder — AGENCI, POSTÓJ: wóz na sygnale stoi przed budynkiem, załoga pracuje, a straż leje wodę. Czysty JS, bez three, DOM i Math.random.
//
// Wóz staje przy krawężniku (`agenciJazda.js`) albo na drodze osiedla przed podjazdem (`agenciOsiedla.js`) i widać go tam, dopóki nie skończy pracy. STRAŻ (użytkownik
// 2026-12-28: „potrzebe zeby dzialal straz pozarna”): troje z załogi wysiada, potem z działka na dachu idzie woda i dopiero od tej chwili ogień słabnie (`wozNaMiejscu`
// w `pozaryMiasta.js`). Wóz stoi, aż ognia nie ma (`mozeWracac`), załoga wsiada i wóz odjeżdża. Losowe zgłoszenie, karetka i policja mają postój na czas (`postoj`).
//
// DLA OBRAZU ognia (`M.gasza`, tylko do odczytu, ta sama lista przez cały czas): { pozar — numer wpisu w `G.pozary.lista`, budynek — id, numer — wozu do kliknięcia, slot —
// miejsce w buforze, x, y, kurs — środek wozu, z — wysokość albo NaN na gruncie, dysza — wylot lufy [x, y, metry nad gruntem], os — [x, y] jej osi, kat — obrót działka od przodu wozu
// [rad], cel — [x, y] środka budynku, leje, od — chwila zmiany `leje` }. Obraz obraca lufę przez `celujDzialko`, bo on wie, w które okno leci woda.
import { AGENCI, POJAZDY, KLASA, GRUPA, MODEL_LUDZI, ILE_LUDZI, los01 } from './agenciLiczby.js';
import { zajmij, zwolnij, wpisz, GDZIE_JEST, CZYNNOSC, SW } from './agenciBufor.js';
import { mozeWracac, wozNaMiejscu, wozOdjechal } from './pozaryMiasta.js';
import { coRobiNaBudowie, naStanowisku, maKontener } from './agenciBudowa.js';

const C = AGENCI.postoj;
/** Etapy postoju. */
export const ETAP_WOZU = Object.freeze({ wysiada: 0, pracuje: 1, wsiada: 2, zawraca: 3, odjezdza: 4 });
const E = ETAP_WOZU;
const obrot = (a, b, u) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * u;

/**
 * Wóz podróży `d` stanął w pozie `q` = { x, y, z, kurs, ulica — { e, s, lat } przy krawężniku albo null }: dopisuje postój do `M.postoje`. `b` — budynek, do którego przyjechał.
 */
export function postaw(M, d, typ, droga, q, b) {
  const p = { dane: d, typ, droga, x: q.x, y: q.y, z: q.z ?? NaN, kurs: q.kurs, ulica: q.ulica || null, etap: E.pracuje, t: 0, tz: 0, zaloga: [], gasi: false, zgloszony: !!d.pozar, plan: null, zlecenie: null, widok: null };
  M.postoje.push(p);
  if (d.sluzba !== 'straz' || !b || (d.pozar && mozeWracac(M.G, d.pozar))) return p;     // karetka i policja; straż, która przyjechała po wszystkim
  const P = POJAZDY[typ], h = P.dl / 2, c = Math.cos(p.kurs), s = Math.sin(p.kurs);
  // Załoga stoi po prawej, od krawężnika, bo lewą stroną wóz omijają auta. Skrajni są 1,7 m od zderzaka, żeby nie wpaść na załogę wozu, który stanął w tym samym rzędzie.
  const miejsca = [[h + 1.7, -1.8], [-1.2, -1.75], [-h - 1.7, -1.8]];
  p.etap = E.wysiada;
  for (let k = 0; k < C.zaloga; k++) {
    const [u, v] = miejsca[k % 3], ziarno = Math.floor(los01(d.dom, d.nr + k, 197) * 4294967295) >>> 0, numer = ++M.nr;
    const z = { numer, nr: k, slot: M.bufor ? zajmij(M.bufor, { klasa: KLASA.pieszy, grupa: GRUPA.sluzby, cel: 4, model: MODEL_LUDZI + (ziarno % ILE_LUDZI), ziarno, numer }) : -1, od: [1.8, -1.55], doo: [u, v], l: 0 };
    z.l = Math.sqrt((z.doo[0] - z.od[0]) ** 2 + (z.doo[1] - z.od[1]) ** 2);
    p.tz = Math.max(p.tz, z.l / C.krok); p.zaloga.push(z);
  }
  p.widok = { pozar: d.pozar || 0, budynek: b.id, numer: d.numer, slot: d.slot, x: p.x, y: p.y, z: p.z, kurs: p.kurs, os: [p.x + c * C.dysza[0], p.y + s * C.dysza[0]], kat: 0, dysza: [0, 0, C.dysza[2]], cel: [b.x, b.y], leje: false, od: M.czas };
  wylot(p.widok);
  if (d.pozar) M.gasza.push(p.widok);
  return p;
}
function wylot(w) { const k = w.kurs + w.kat; w.dysza[0] = w.os[0] + Math.cos(k) * C.dysza[1]; w.dysza[1] = w.os[1] + Math.sin(k) * C.dysza[1]; }
/**
 * Tylko dla OBRAZU, co klatkę: obraca działko wozu `w` z listy `gasza` ku punktowi (x, y), a bez punktu z powrotem do przodu; `dt` — sekundy gry. `w.kat` i `w.dysza` idą za lufą.
 * Zwraca, czy lufa już tam patrzy. Gaszenia to nie zmienia: ogień słabnie od `leje`.
 */
export function celujDzialko(w, dt, x = null, y = 0) {
  const wprost = (a) => Math.atan2(Math.sin(a), Math.cos(a)), d = wprost((x === null ? 0 : Math.atan2(y - w.os[1], x - w.os[0]) - w.kurs) - w.kat), ile = C.obrotLufy * dt;
  w.kat = wprost(w.kat + Math.max(-ile, Math.min(ile, d))); wylot(w);
  return Math.abs(d) <= ile + 0.03;
}
function dalej(p, etap) { p.etap = etap; p.t = 0; }
function woda(M, p, leje) { if (p.widok && p.widok.leje !== leje) { p.widok.leje = leje; p.widok.od = M.czas; } }
/** Załoga wsiadła albo wóz znika: miejsca w buforze i woda są wolne. */
function sprzatnij(M, p) {
  for (const z of p.zaloga) if (z.slot >= 0) zwolnij(M.bufor, z.slot);
  p.zaloga.length = 0;
  const i = p.widok ? M.gasza.indexOf(p.widok) : -1; if (i >= 0) M.gasza.splice(i, 1);
}
/** Koniec pracy na miejscu: woda przestaje lecieć, a pożar dowiaduje się, że wozu już nie ma. */
function koniecPracy(M, G, p) { woda(M, p, false); p.gasi = false; if (p.zgloszony) { p.zgloszony = false; wozOdjechal(G, p.dane.pozar, p.dane.stacja); } }

/**
 * Krok postojów o `dt` s. `zaplanuj(p)` — którędy wóz wróci: { obrot — czy musi zawrócić } albo null; `odjedz(p)` — rusza: zlecenie, na które jeszcze czeka na miejsce na pasie,
 * albo null, gdy już jedzie.
 */
export function krokPostojow(M, G, dt, zaplanuj, odjedz) {
  const l = M.postoje;
  for (let i = l.length - 1; i >= 0; i--) {
    const p = l[i], d = p.dane;
    p.t += dt;
    if (d.budowa && naStanowisku(M, p, dt)) continue;
    if (p.etap === E.wysiada) {
      if (p.t < p.tz) continue;
      dalej(p, E.pracuje);
      if (d.pozar && !mozeWracac(G, d.pozar)) { p.gasi = true; woda(M, p, true); wozNaMiejscu(G, d.pozar, d.stacja); }
    } else if (p.etap === E.pracuje) {
      if (d.pozar ? !mozeWracac(G, d.pozar) || p.t < C.najkrocej : !d.budowa && p.t < d.postoj) continue;
      koniecPracy(M, G, p);
      dalej(p, E.wsiada);
    } else if (p.etap === E.wsiada) {
      if (p.widok && p.widok.kat) celujDzialko(p.widok, dt);                   // przed odjazdem lufa wraca do przodu
      if (p.zaloga.length && p.t < p.tz) continue;
      sprzatnij(M, p);
      p.plan = zaplanuj(p);
      if (p.plan && p.plan.obrot) { p.zKursu = p.kurs; dalej(p, E.zawraca); } else dalej(p, E.odjezdza);
    } else if (p.etap === E.zawraca) {
      const u = Math.min(1, p.t / C.obrot); p.kurs = p.zKursu + Math.PI * u * u * (3 - 2 * u);
      if (u >= 1) dalej(p, E.odjezdza);
    } else if (p.zlecenie) { if (p.zlecenie.koniec) l.splice(i, 1); } else if (!(p.zlecenie = odjedz(p))) l.splice(i, 1);
  }
}

/** Pozy stojących wozów i załóg do bufora. */
export function wypelnijPostoje(M) {
  const B = M.bufor;
  for (const p of M.postoje) {
    const d = p.dane, c = Math.cos(p.kurs), s = Math.sin(p.kurs), b = M.G.B[d.dokad];
    if (p.zlecenie && p.zlecenie.koniec) continue;                             // już go prowadzi jazda
    wpisz(B, d.slot, p.ulica ? GDZIE_JEST.ulica : GDZIE_JEST.osiedle, p.x, p.y, p.z, p.kurs, p.droga, 0, SW.pozycyjne | (d.budowa || (d.staje && p.etap < E.zawraca) ? SW.kierL | SW.kierP : d.sygnal && p.etap < E.zawraca ? SW.sygnal : 0));   // ciężarówka miga awaryjnymi
    if (d.budowa) B.ladunek[d.slot] = maKontener(M, d.budowa) ? 1 : 0;
    for (const z of p.zaloga) {
      // wysiada i wsiada marszem między drzwiami a swoim miejscem
      const u = p.etap === E.wysiada ? Math.min(1, (p.t * C.krok) / z.l) : p.etap === E.wsiada ? Math.max(0, 1 - (p.t * C.krok) / z.l) : 1, x = z.od[0] + (z.doo[0] - z.od[0]) * u, y = z.od[1] + (z.doo[1] - z.od[1]) * u, idzie = p.etap !== E.pracuje && u > 0 && u < 1;
      const kier = Math.atan2(z.doo[1] - z.od[1], z.doo[0] - z.od[0]) + p.kurs, wx = p.x + c * x - s * y, wy = p.y + s * x + c * y, doOgnia = b ? Math.atan2(b.y - wy, b.x - wx) : kier;
      if (p.etap === E.wsiada && u <= 0) { B.ukryty[z.slot] = 1; continue; }   // już w środku
      const marsz = p.etap === E.wsiada ? kier + Math.PI : kier, kurs = idzie ? marsz : obrot(kier, doOgnia, Math.min(1, p.etap === E.pracuje ? 1 : Math.max(0, p.t - z.l / C.krok) / 0.6));
      wpisz(B, z.slot, GDZIE_JEST.chodnik, wx, wy, p.z, kurs, (p.etap === E.wsiada ? 2 - u : u) * z.l, idzie ? CZYNNOSC.idzie : p.etap === E.pracuje && z.nr < 2 ? CZYNNOSC.pracuje : CZYNNOSC.stoi, 0);
    }
  }
}

/**
 * Kto mija stojący wóz na chodniku albo na drodze osiedla, obchodzi go łukiem, zamiast przez niego przejść: przesuwa w bok pozę `o` = [x, y, …, kurs w o[3]].
 * Pieszy idzie między wozem a budynkiem, a auto drugą połową drogi.
 */
export function omin(M, o, pieszy) {
  for (const p of M.postoje) {
    if (pieszy && p.dane.budowa?.v) { zDrogi(o, p.x, p.y, p.kurs, p.dane.budowa.v); continue; }
    const dx = o[0] - p.x, dy = o[1] - p.y;
    if (dx * dx + dy * dy > 500) continue;
    const c = Math.cos(p.kurs), s = Math.sin(p.kurs), u = Math.abs(dx * c + dy * s), w = dy * c - dx * s, P = POJAZDY[p.typ], bok = P.szer / 2 + (pieszy ? (!p.zaloga.length ? 0.6 : p.ulica ? 1.8 : 1.1) : 1.3), od = P.dl / 2 + (pieszy ? (p.zaloga.length ? 2.4 : 0.8) : 3), ile = pieszy ? 4 : 8;
    if (Math.abs(w) >= bok || u > od + ile) continue;
    const cel = p.ulica ? -bok : pieszy ? (w >= 0 ? bok : -bok) : bok, f = Math.min(1, Math.max(0, 1 - (u - od) / ile)), d = (cel - w) * f * f * (3 - 2 * f);
    o[0] -= s * d; o[1] += c * d;
  }
  if (pieszy) for (const w of M.naChodniku) zDrogi(o, w.x, w.y, w.kurs, w.v);
}
/** Wóz na budowę jedzie chodnikiem z prędkością `v` (ujemna: cofa): pieszy w pozie `o` schodzi mu z drogi pod ścianę, tym wcześniej, im wóz jest szybszy. */
function zDrogi(o, x, y, kurs, v) {
  const c = Math.cos(kurs), s = Math.sin(kurs), dx = o[0] - x, dy = o[1] - y, u = dx * c + dy * s, bok = 2, w = dy * c - dx * s, ile = 4 + 2.5 * Math.max(0, u > 0 ? v : -v), poza = Math.abs(u) - 6;
  if (Math.abs(w) >= bok || poza > ile) return;
  const f = Math.min(1, Math.max(0, 1 - poza / ile)), d = (-bok - w) * f * f * (3 - 2 * f);
  o[0] -= s * d; o[1] += c * d;
}

/** Co robi teraz wóz `p`: zdanie do karty. */
export function coRobiPostoj(p) {
  const d = p.dane;
  if (d.budowa) return coRobiNaBudowie(d.budowa);
  if (d.staje) return p.etap > E.pracuje ? 'Odjeżdża spod bramy' : d.odbiera ? 'Czeka na towar' : 'Czeka na rozładunek';
  if (p.etap === E.wysiada) return 'Załoga wysiada';
  if (p.etap === E.pracuje) return d.sluzba === 'szpital' ? 'Pomaga choremu' : d.sluzba === 'policja' ? 'Interweniuje' : p.gasi ? 'Gasi pożar' : d.pozar ? 'Dojechał, gdy ognia już nie było' : 'Sprawdza zgłoszenie';
  return p.etap === E.wsiada && p.zaloga.length ? 'Załoga wsiada' : 'Wyjeżdża z powrotem';
}
