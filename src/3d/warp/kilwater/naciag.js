// src/3d/warp/kilwater/naciag.js — ŁADOWANIE SKOKU „NACIĄG”: przebieg w czasie (moduł czysty: bez three, DOM i okna).
//
// Zgłoszenie użytkownika 2026-12-22 o poprzednim ładowaniu (wir i wiązka w przód): „jest slabym efektem - cos sie rkeci bez
// sensu do przodu wydluza”. Naciąg: przestrzeń ściąga się na kadłub — komety światła wlatują w okręt sprzed dziobu i z boków
// (`nitkiTSL.js`), dwie fale jasności schodzą po nich na burty, tło ugina się wokół kadłuba, a pod koniec na dziobie skrapla
// się czapa lotu i za nią narasta początek śladu (`brylaTSL.js`). Nic nie krąży wokół osi i nic nie wybiega przed okręt.
// W chwili kopu czapa i ślad mają dokładnie stan, od którego zaczyna lot (`KOP`), więc skok rusza bez podmiany efektu.
// Jednostki: prototyp bryły (kadłub 7,6 j.); p — postęp ładowania 0…1 (w grze 0,8 s).

const gladko = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Stan czapy i śladu w chwili kopu: moc pola, zasięg czapy od osi, koniec śladu za dziobem. */
export const KOP = Object.freeze({ wf: 0.32, czapaR: 6.0, ogon: 13.0 });
export const NACIAG = Object.freeze({
  daleko: 5.0,             // stąd fale jasności zaczynają drogę (odległość od burt)
  blisko: 0.28,            // tu kończą
  druga: 0.34,             // postęp, w którym rusza druga fala
  czapaLotu: 12.0          // zasięg czapy w locie (bez wpływu na obraz lotu)
});

/** Postęp ładowania z napięcia automatu (`G.chargeTension` = sin(p·π/2)^1,25 — odwrotność). */
export function postepLadowania(napiecie) {
  const n = Math.min(1, Math.max(0, Number(napiecie) || 0));
  return Math.asin(Math.pow(n, 0.8)) * 2 / Math.PI;
}

/**
 * Stan naciągu przy postępie p → out: `sila` całości; fale jasności `d1, a1, d2, a2` (odległość od burt, siła); `plaszcz` —
 * światło na burtach; `wf, czapaR, ogon` — czapa i ślad lotu; `zwez, zasieg, tempo` — pochylenie, zasięg i ruch komet.
 */
export function stanNaciagu(p, out = {}) {
  const N = NACIAG;
  const droga = (q) => N.blisko + (N.daleko - N.blisko) * Math.pow(1 - Math.min(1, Math.max(0, q)), 1.55);
  out.sila = gladko(0, 0.22, p);
  out.d1 = droga(p / 0.66);
  out.a1 = gladko(0, 0.24, p) * (1 - 0.85 * gladko(0.6, 0.82, p));
  out.d2 = droga((p - N.druga) / (1 - N.druga));
  out.a2 = 1.2 * gladko(N.druga, N.druga + 0.22, p);
  out.plaszcz = 0.3 * gladko(0.42, 0.66, p) + 0.7 * gladko(0.7, 1, p);
  out.wf = KOP.wf * gladko(0.38, 1, p);
  out.czapaR = 0.3 + (KOP.czapaR - 0.3) * gladko(0.32, 1, p);
  out.ogon = 0.5 + (KOP.ogon - 0.5) * gladko(0.25, 1, p);
  out.zwez = 0.7 + 1.6 * gladko(0.05, 1, p); // dalekie końce torów komet wychylają się do przodu (napływ sprzed dziobu)
  out.zasieg = 1.6 + 4.6 * gladko(0, 0.42, p) - 3.0 * gladko(0.6, 1, p);   // oddech: sięga dalej i dalej, na końcu zbiega się
  out.tempo = 2.0 + 3.6 * p * p;             // komety [okresy/s]
  return out;
}
