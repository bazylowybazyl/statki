// ============================================================
// NOWA GRA — PLAN UZBROJENIA (moduł czysty: bez three i DOM): co gracz ustawił na gniazdach, zanim naciśnie ZAMONTUJ, i kolejka
// rozkazów dla doku. Co pasuje na gniazdo, siłę, cenę i czas liczy rdzeń (`okrety-szkielet/dok/uzbrojenie.js`), a zasięg scena
// (`fiz.walka.lot`, zmienia go F2), więc ekran obiecuje dokładnie to, co zrobi dok.
//
// Gniazdo nigdy nie jest puste: „zdjęcie” broni cofa zaplanowaną zmianę. Magazyn doku ma każdą broń z `MAGAZYN` i fabryczną broń
// okrętu, bez liczby sztuk. Cena jest tylko pokazana, nic nie jest pobierane.
// ============================================================
import { MAGAZYN, cenaBroni, czasWymiany, pasuje, poborBroni, silaBroni } from '../../okrety-szkielet/dok/uzbrojenie.js';
import { bronOkretu } from '../../okrety-szkielet/walka/bronie.js';
import { wiezeModelu, wiezeNaOkrecie } from '../../okrety-szkielet/walka/gniazda.js';
import { energiaModelu } from '../../okrety-szkielet/walka/zasoby.js';

/** Klasy gniazd: `grupa` — numer grupy broni w grze, `klawisz` — czym się z niej strzela. */
export const KLASY = Object.freeze([
  Object.freeze({ id: 'main', grupa: 1, nazwa: 'MAIN', opis: 'działa', klawisz: '1' }), Object.freeze({ id: 'special', grupa: 2, nazwa: 'SPECIAL', opis: 'bateria główna', klawisz: '2' }),
  Object.freeze({ id: 'missile', grupa: 3, nazwa: 'MISSILE', opis: 'rakiety', klawisz: '3' }), Object.freeze({ id: 'aux', grupa: 4, nazwa: 'AUX', opis: 'obrona punktowa', klawisz: '' })
]);
export const klasaGrupy = (g) => KLASY.find((k) => k.grupa === g);

/** Krótkie nazwy broni z doku (karta gry ma dłuższe); reszta nazywa się tak jak karta. */
const NAZWY = Object.freeze({ railgun_mk2: 'Tempest Mk\u00a0II', helios_laser: 'Helios', vulcan_minigun: 'Vulcan', special_yamato_cannon: 'Yamato', special_valkyrie_railgun: 'Valkyrie Railgun', special_plasma_gatling: 'Plasma Gatling',
  special_goliath_autocannon: 'Goliath', missile_rack: 'Cruise Rack', fast_missile_rack: 'Fast Rack', grad_launcher: 'Grad', ciws_mk1: 'CIWS Mk\u00a0I', laser_pd_mk1: 'Helios PD' });
export const nazwaBroni = (id) => NAZWY[id] ?? bronOkretu(id)?.nazwa.replace(/\s*\(Special\)$/, '') ?? id;
/** „Laser PD ×4, Flak ×3”: lista broni od najliczniejszej, najwyżej `ile` rodzajów. */
export function sklad(bronie, ile = 3) { const M = new Map(); for (const b of bronie) M.set(b, (M.get(b) || 0) + 1); return [...M].sort((a, b) => b[1] - a[1]).slice(0, ile).map(([b, n]) => `${nazwaBroni(b)} ×${n}`).join(', '); }

/** Karta broni: { id, nazwa, rozmiar, zasieg [km], sila [obr./s], moc [MW przy ciągłym ogniu, 0 — nie bierze energii], cena [kr] }; `lot(B)` — zasięg po nastawach gry. */
export function karta(id, lot) {
  const B = bronOkretu(id);
  return { id, nazwa: nazwaBroni(id), rozmiar: B.rozmiar === 'Capital' ? 'C' : B.rozmiar, zasieg: Math.round(lot(B).zasieg / 100) / 10, sila: Math.round(silaBroni(id)), moc: Math.round(10 * poborBroni(id)) / 10, cena: cenaBroni(id) };
}

const COFNIEC = 40;
export class PlanUzbrojenia {
  /** `ok` — okręt gracza z lustra; `F` to jego gniazda fabryczne, `teraz` broń, którą ma dziś, `plan` ta, którą chce mieć. */
  constructor(ok, lot) { this.ok = ok; this.lot = lot; this.F = wiezeModelu(ok.d); this.teraz = wiezeNaOkrecie(ok).map((w) => w.bron); this.plan = this.teraz.slice(); this.naraz = 'jedno'; this.dawne = []; }
  /** Okręt mógł się zmienić od ostatniego razu: nowa broń na gnieździe, gniazdo zniszczone albo naprawione. Reszta planu zostaje. */
  odswiez() {
    const D = wiezeNaOkrecie(this.ok), nowe = D.map((w, i) => w.bron !== this.teraz[i]);
    for (let i = 0; i < D.length; i++) { if (!this.zywe(i) || (nowe[i] && this.plan[i] === this.teraz[i])) this.plan[i] = D[i].bron; this.teraz[i] = D[i].bron; }
    if (nowe.some(Boolean)) this.dawne.length = 0;
  }

  karta(id) { return karta(id, this.lot); }
  zywe(i) { return this.ok.stan.stan[this.F[i].o] === 0; }
  get zniszczone() { return this.F.reduce((n, f, i) => n + (this.zywe(i) ? 0 : 1), 0); }
  gniazda(grupa) { const L = []; this.F.forEach((f, i) => { if (f.grupa === grupa) L.push(i); }); return L; }
  /** Czy broń `id` da się dziś osadzić na gnieździe `i`. */
  pasuje(i, id) { return this.zywe(i) && pasuje(this.F[i], id); }
  get zmiany() { const L = []; for (let i = 0; i < this.plan.length; i++) if (this.plan[i] !== this.teraz[i]) L.push(i); return L; }
  /** Magazyn doku: [{ klasa, bronie: [karta] }]; broń fabryczna tego okrętu stoi pierwsza. `klasa` — id klasy albo 'wszystko'. */
  magazyn(klasa = 'wszystko') {
    const w = [];
    for (const k of KLASY) {
      const G = klasa === 'wszystko' || klasa === k.id ? this.gniazda(k.grupa) : []; if (!G.length) continue;
      const id = [...new Set([...G.map((i) => this.F[i].bron), ...MAGAZYN[k.grupa]])].filter((q) => G.some((i) => pasuje(this.F[i], q)));
      w.push({ klasa: k, bronie: id.map((q) => this.karta(q)) });
    }
    return w;
  }

  /** Bliźniacze gniazdo po drugiej burcie (ta sama grupa, ten sam pokład, y z przeciwnym znakiem) albo −1. */
  para(i) {
    const f = this.F[i]; let n = -1, d = 30;
    this.F.forEach((q, j) => { if (j === i || q.grupa !== f.grupa || q.gora !== f.gora) return; const x = q.p[0] - f.p[0], y = q.p[1] + f.p[1], z = q.p[2] - f.p[2], e = Math.sqrt(x * x + y * y + z * z); if (e < d) { d = e; n = j; } });
    return n;
  }
  /** Gniazda, które zmieni upuszczenie broni `id` na gniazdo `i`, zależnie od `naraz`: 'jedno' | 'para' | 'klasa'. */
  objete(i, id, naraz = this.naraz) {
    const p = naraz === 'para' ? this.para(i) : -1, L = naraz === 'klasa' ? [i, ...this.gniazda(this.F[i].grupa).filter((j) => j !== i)] : p >= 0 ? [i, p] : [i];
    return L.filter((j) => this.pasuje(j, id) && this.plan[j] !== id);
  }
  _zapamietaj() { this.dawne.push(this.plan.slice()); if (this.dawne.length > COFNIEC) this.dawne.shift(); }
  /** Broń `id` na gniazdo `i` i te, które są z nim objęte → gniazda, które naprawdę ją dostały. */
  zaloz(i, id, naraz = this.naraz) { const L = this.objete(i, id, naraz); if (L.length) { this._zapamietaj(); for (const j of L) this.plan[j] = id; } return L; }
  /** Broń z gniazda `a` na gniazdo `b`: zamieniają się miejscami, gdy obie pasują. */
  przeloz(a, b) { const x = this.plan[a], y = this.plan[b]; if (a === b || x === y || !this.pasuje(b, x) || !this.pasuje(a, y)) return false; this._zapamietaj(); this.plan[a] = y; this.plan[b] = x; return true; }
  /** Cofa zaplanowaną zmianę na gnieździe. */
  zdejmij(i) { if (this.plan[i] === this.teraz[i]) return false; this._zapamietaj(); this.plan[i] = this.teraz[i]; return true; }
  /** Pierwsze gniazdo z inną bronią, na które `id` pasuje (dwuklik na karcie), albo −1. */
  pierwsze(id) { return this.F.findIndex((f, i) => this.pasuje(i, id) && this.plan[i] !== id); }
  cofnij() { const p = this.dawne.pop(); if (!p) return false; this.plan = p; this.odswiez(); return true; }      // gniazdo mogło przepaść od tamtej chwili
  odNowa() { if (!this.zmiany.length) return false; this._zapamietaj(); this.plan = this.teraz.slice(); return true; }

  /** Moc reaktora okrętu [MW]: tyle broni może strzelać bez przerwy. */
  get reaktor() { return this.ok.walka?.zasoby?.mocMaks ?? energiaModelu(this.ok.d.klucz).moc; }
  /** Suma okrętu dla listy broni: siła [obr./s] i moc [MW] bez obrony punktowej, najdalszy strzał dział i baterii [km]. Jacht ma samą obronę, więc liczy ją. */
  bilans(L) { const w = { sila: 0, moc: 0, zasieg: 0 }, sama = this.F.every((f) => f.grupa === 4); L.forEach((id, i) => { const k = this.karta(id), g = this.F[i].grupa; if (g !== 4 || sama) { w.sila += k.sila; w.moc += k.moc; } if (g < 3 || sama) w.zasieg = Math.max(w.zasieg, k.zasieg); }); return w; }
  /** Rozkazy dla doku: jeden na każdą nową broń, bo dok bierze jedną broń na listę gniazd → [{ bron, gniazda, czas [s] }]. */
  rozkazy() { const M = new Map(); for (const i of this.zmiany) { const b = this.plan[i]; if (!M.has(b)) M.set(b, []); M.get(b).push(i); } return [...M].map(([bron, gniazda]) => ({ bron, gniazda, czas: czasWymiany(this.ok, gniazda) })); }
  get koszt() { return this.zmiany.reduce((s, i) => s + cenaBroni(this.plan[i]), 0); }
  get czas() { return this.rozkazy().reduce((s, r) => s + r.czas, 0); }
}

/**
 * Rozkazy wymiany jeden po drugim: dok przyjmuje następny dopiero, gdy poprzedni zniknie z migawki (`dokStan.wymiana`), i nie w trakcie naprawy.
 * Okręt, który przestał stać w doku, kasuje resztę.
 */
export class KolejkaMontazu {
  constructor() { this.L = []; this.nr = 0; this.stan = this.odmowa = ''; }
  get trwa() { return this.L.length > 0; }
  zacznij(rozkazy) { this.L = rozkazy; this.nr = 0; this.stan = this.odmowa = ''; }
  przerwij() { this.L = []; this.nr = 0; this.stan = ''; }
  /** Raz na krok fizyki. `st` — `fiz.dokStan`; `wyslij(rozkaz)` → Promise { ok, powod }; odmowa pomija ten rozkaz, a powód zostaje w `odmowa`. */
  krok(st, wyslij) {
    if (!this.trwa) return;
    if (st?.faza !== 'stoi') { this.przerwij(); return; }
    if (this.stan === 'wyslany') return;
    if (st.wymiana) { this.stan = 'praca'; return; }
    if (this.stan === 'przyjety' || st.naprawa?.trwa) return;       // przyjęty, ale migawka jeszcze go nie niesie
    if (this.nr >= this.L.length) { this.przerwij(); return; }
    const L = this.L, r = L[this.nr++]; this.stan = 'wyslany';
    wyslij(r).then((w) => { if (this.L !== L) return; this.stan = w?.ok ? 'przyjety' : ''; if (!w?.ok) this.odmowa = `${nazwaBroni(r.bron)}: ${w?.powod ?? 'dok nie odpowiada'}`; })
      .catch(() => { if (this.L !== L) return; this.przerwij(); this.odmowa = 'dok nie odpowiada'; });
  }
  /** Dla panelu doku: który rozkaz z ilu, ile zajmą następne [s] i ile całości za nami; `postep` — ułamek bieżącej wymiany. */
  opis(postep = 0) {
    if (!this.trwa) return null;
    let za = 0, przed = 0, teraz = 0; this.L.forEach((r, i) => { if (i < this.nr - 1) za += r.czas; else if (i === this.nr - 1) teraz = r.czas; else przed += r.czas; });
    return { nr: Math.max(1, this.nr), ile: this.L.length, czas: przed, postep: (za + teraz * postep) / (za + teraz + przed) };
  }
}
