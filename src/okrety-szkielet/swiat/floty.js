// Bitwy testowe (klawisz [). Worker wybiera miejsca dla CAŁEJ grupy przed zmianą sceny. Lustro
// dostaje gotowy plan, bo nie ma kul napędu, a gracz może już być dwa kroki dalej.
import { AI_OKRETOW } from '../../data/aiOkretow.js';
import { wolnePrzyRingu } from '../ring/miejsce.js';

// Budżet poligonu z zapasem na okręty dodawane skrótami (pula płyt, 131 072 obiekty).
export const LIMIT_FLOT = Object.freeze({ okrety: 60, obiekty: 120000 });

function wolne(x, y, z, r, zajete, kule) {
  for (const p of zajete) {
    if ((x - p.x) ** 2 + (y - p.y) ** 2 + (z - p.z) ** 2 < (r + p.r + 250) ** 2) return false;
  }
  for (const k of kule) {
    const R = Math.max(k.R + (k.atm || 0), k.ring || 0) + AI_OKRETOW.kule.zapas + r;
    if ((x - k.x) ** 2 + (y - k.y) ** 2 + (z - k.z) ** 2 < R * R) return false;
  }
  return true;
}

/** Swoi przed graczem, wrogowie naprzeciw. Szukamy od osi na obie burty,
 * potem w kolejnych szeregach. Odstępy uwzględniają również poprzednie posiłki. */
function miejsce(d, strona, p, kurs, zajete, kule, ring) {
  const swoj = strona === 'tn', c = Math.cos(kurs), s = Math.sin(kurs);
  const r = d.promien, krok = 1050;
  // w kanale ringu obok siebie mieszczą się dwa albo trzy okręty, więc szyk rośnie w głąb
  const rzedow = ring?.wPoblizu(p) ? 44 : 10;
  for (let rzad = 0; rzad < rzedow; rzad++) {
    const przod = swoj ? 2400 - rzad * krok : 7900 + rzad * krok;
    // Najpierw bliskie szeregi, żeby skrzydła dużej floty były w zasięgu wzroku wroga.
    const szerokosc = 4 + Math.floor(rzad / 2);
    for (let i = 0; i <= 2 * szerokosc; i++) {
      const bok = (i % 2 ? 1 : -1) * Math.ceil(i / 2) * krok;
      const x = p.x + c * przod - s * bok, y = p.y + s * przod + c * bok;
      if (!wolne(x, y, p.z, r, zajete, kule) || (ring && !wolnePrzyRingu(ring, d, x, y, p.z, kurs))) continue;
      zajete.push({ x, y, z: p.z, r });
      return { x, y, z: p.z, kurs: swoj ? kurs : kurs + Math.PI, strona, ai: true, dzialajacy: true };
    }
  }
  return null;
}

/** tn, piraci — listy kluczy modeli. Przy odNowa ta sama poza startowa i ziarna co po F9. */
export function planFlot(sc, { tn = [], piraci = [], odNowa = false }) {
  if (!sc.gracz || !Array.isArray(tn) || !Array.isArray(piraci) || !(tn.length + piraci.length)) return { blad: 'Brak okrętów do przywołania.' };
  const g = sc.gracz, rama = g.model.ramaM;
  const p = odNowa ? { ...sc.uklad.gracz, z: 0 } : { x: rama.o[0], y: rama.o[1], z: rama.o[2] };
  let kurs = odNowa ? p.kurs : Math.atan2(rama.R[3], rama.R[0]);
  const zajete = [{ ...p, r: g.d.promien }];
  let obiekty = g.d.M.n;
  if (!odNowa) for (const ok of sc.kukly) {
    if (ok.kuklaResetu) continue;
    const q = ok.model.ramaM.o;
    zajete.push({ x: q[0], y: q[1], z: q[2], r: ok.d.promien });
    obiekty += ok.d.M.n;
  }
  if (zajete.length - 1 + tn.length + piraci.length > LIMIT_FLOT.okrety) return { blad: `Limit to ${LIMIT_FLOT.okrety} okrętów poza graczem. Zmniejsz flotę lub użyj F9.` };
  const dodaj = [], kule = sc.naped?.kule || [];
  // Przy dziobie skierowanym w planetę rozwijamy szyk z drugiej strony gracza.
  if (!wolne(p.x + Math.cos(kurs) * 7900, p.y + Math.sin(kurs) * 7900, p.z, 1000, [], kule)) kurs += Math.PI;
  for (const strona of ['tn', 'piraci']) {
    for (const model of (strona === 'tn' ? tn : piraci)) {
      if (!Object.hasOwn(sc.modele, model)) return { blad: 'Brak danych wybranego okrętu.' };
      const d = sc.modele[model];
      obiekty += d.M.n;
      if (obiekty > LIMIT_FLOT.obiekty) return { blad: 'Za dużo płyt kadłubów. Zmniejsz liczbę ciężkich modeli.' };
      const m = miejsce(d, strona, p, kurs, zajete, kule, sc.ring);
      if (!m) return { blad: 'Brak miejsca na całą flotę. Odleć od przeszkód lub zmniejsz skład.' };
      dodaj.push({ model, miejsce: m });
    }
  }
  return { odNowa, dodaj };
}

/** Zmiana listy w workerze i lustrze przed włożeniem jednej wspólnej migawki. */
export function zastosujFloty(sc, plan) {
  if (plan.blad) return;
  if (plan.odNowa) sc.reset();
  // Kukły startowe są wrogie dla TN, nawet gdy stoją bez AI. Nie mogą ściągać ognia z bitwy.
  for (let i = sc.kukly.length - 1; i >= 0; i--) {
    const ok = sc.kukly[i];
    if (ok.kuklaResetu) sc.usunOkret(ok.id);
  }
  for (const w of plan.dodaj) sc.dodajOkret(w.model, w.miejsce);
}
