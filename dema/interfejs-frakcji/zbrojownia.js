// ZBROJOWNIA — stan ekranu uzbrojenia: magazyn gracza, sklep portu i broń na gniazdach. Zasada ze starej stacji: broń przeciąga się z listy na gniazdo,
// zdjęta wraca do magazynu. Zasięgi, siła, pobór mocy, ceny, czas i to, co pasuje na gniazdo, liczą funkcje gry.
import { NASTAWY_GRY, bronOkretu, lotBroni } from '/src/okrety-szkielet/walka/bronie.js';
import { MAGAZYN, cenaBroni, czasWymiany, pasuje, silaBroni } from '/src/okrety-szkielet/dok/uzbrojenie.js';
import { weaponPowerMW } from '/src/data/shipClasses.js';

/** Klasy gniazd: `grupa` — numer grupy w grze, `klawisz` — czym się z nich strzela. */
export const KLASY = Object.freeze([{ id: 'main', grupa: 1, nazwa: 'MAIN', opis: 'działa', klawisz: '1' }, { id: 'special', grupa: 2, nazwa: 'SPECIAL', opis: 'bateria główna', klawisz: '2' }, { id: 'missile', grupa: 3, nazwa: 'MISSILE', opis: 'rakiety', klawisz: '3' }, { id: 'aux', grupa: 4, nazwa: 'AUX', opis: 'obrona punktowa', klawisz: '' }]);
export const klasaGrupy = (g) => KLASY.find((k) => k.grupa === g);
const NAZWY = { railgun_mk2: 'Tempest Mk\u00a0II', lance_rail_m: 'Lanca', helios_laser: 'Helios', heavy_autocannon: 'Heavy Autocannon', vulcan_minigun: 'Vulcan', special_yamato_cannon: 'Yamato', special_valkyrie_railgun: 'Valkyrie Railgun', special_plasma_gatling: 'Plasma Gatling', special_goliath_autocannon: 'Goliath',
  missile_rack: 'Cruise Rack', fast_missile_rack: 'Fast Rack', grad_launcher: 'Grad', ciws_mk1: 'CIWS Mk\u00a0I', laser_pd_mk1: 'Helios PD', mars_phobos: 'Phobos', mars_valkyrie: 'Valkyrie', mars_hydra: 'Hydra', mars_pd: 'Laser PD', mars_flak: 'Flak' };
const _karty = new Map();
/** Karta broni: { id, nazwa, rozmiar, zasieg [km], sila [obr./s], moc [MW], cena [kr] }. */
export function karta(id) { if (!_karty.has(id)) { const B = bronOkretu(id); _karty.set(id, { id, nazwa: NAZWY[id] || B.nazwa, rozmiar: B.rozmiar === 'Capital' ? 'C' : B.rozmiar, zasieg: Math.round(lotBroni(B, NASTAWY_GRY).zasieg / 100) / 10, sila: Math.round(silaBroni(id)), moc: Math.round(weaponPowerMW(id)), cena: cenaBroni(id) }); } return _karty.get(id); }

/** Co leży w magazynie gracza na początku pokazu (reszta jest w sklepie). */
const ZAPAS = { lance_rail_m: 4, heavy_autocannon: 2, special_valkyrie_railgun: 1, special_goliath_autocannon: 2, grad_launcher: 2, laser_pd_mk1: 4 };

export class Zbrojownia {
  /** `d` — dane modelu okrętu, `F` — jego gniazda z fabryczną bronią (`wiezeModelu`). */
  constructor(d, F) { this.d = d; this.F = F; this.teraz = F.map((f) => f.bron); this.plan = this.teraz.slice(); this.kupione = F.map(() => false); this.magazyn = new Map(Object.entries(ZAPAS)); this.kredyty = 240000; this.naraz = 'jedno'; this.dawne = []; this.uwaga = ''; this.wersja = 0; }
  gniazda(grupa) { return this.F.map((f, i) => i).filter((i) => this.F[i].grupa === grupa); }
  pasuje(i, id) { return pasuje(this.F[i], id); }
  get zmiany() { return this.plan.map((b, i) => i).filter((i) => this.plan[i] !== this.teraz[i]); }
  /** Bronie do listy: `skad` 'magazyn' | 'sklep', `klasa` — id klasy albo 'wszystko'. */
  lista(skad, klasa = 'wszystko') {
    const w = []; for (const k of KLASY) { if (klasa !== 'wszystko' && klasa !== k.id) continue; const G = this.gniazda(k.grupa); if (!G.length) continue;
      const id = skad === 'sklep' ? MAGAZYN[k.grupa].filter((q) => G.some((i) => this.pasuje(i, q))) : [...this.magazyn].filter(([q, n]) => n > 0 && G.some((i) => this.pasuje(i, q))).map(([q]) => q); if (id.length) w.push({ klasa: k, bronie: id.map((q) => ({ ...karta(q), ile: this.magazyn.get(q) || 0 })) }); } return w;
  }
  /** Bliźniacze gniazdo po drugiej burcie (ta sama grupa, ten sam pokład, y z przeciwnym znakiem). */
  para(i) { const f = this.F[i]; let n = -1, d = 30; this.F.forEach((q, j) => { if (j === i || q.grupa !== f.grupa || q.gora !== f.gora) return; const e = Math.hypot(q.p[0] - f.p[0], q.p[1] + f.p[1], q.p[2] - f.p[2]); if (e < d) { d = e; n = j; } }); return n; }
  /** Gniazda, które zmieni upuszczenie broni `id` na gniazdo `i`, zależnie od wyboru „naraz”. */
  objete(i, id) { const L = this.naraz === 'klasa' ? [i, ...this.gniazda(this.F[i].grupa).filter((j) => j !== i)] : this.naraz === 'para' && this.para(i) >= 0 ? [i, this.para(i)] : [i]; return L.filter((j) => this.pasuje(j, id) && this.plan[j] !== id); }
  _zapamietaj() { this.dawne.push({ plan: this.plan.slice(), kupione: this.kupione.slice(), magazyn: new Map(this.magazyn) }); if (this.dawne.length > 40) this.dawne.shift(); this.uwaga = ''; this.wersja++; }
  _oddaj(i) { const b = this.plan[i]; if (b && !this.kupione[i]) this.magazyn.set(b, (this.magazyn.get(b) || 0) + 1); this.kupione[i] = false; this.plan[i] = null; }
  /** Broń `id` na gniazdo `i` (i bliźniacze albo cała klasa). → gniazda, które naprawdę ją dostały */
  zaloz(i, id, skad) {
    const L = this.objete(i, id); if (!L.length) return []; this._zapamietaj(); const w = [];
    for (const j of L) { if (skad === 'magazyn') { if (!(this.magazyn.get(id) > 0)) { this.uwaga = `W magazynie nie ma więcej: ${karta(id).nazwa}`; break; } this.magazyn.set(id, this.magazyn.get(id) - 1); } this._oddaj(j); this.plan[j] = id; this.kupione[j] = skad === 'sklep'; w.push(j); }
    return w;
  }
  zdejmij(i) { if (!this.plan[i]) return false; this._zapamietaj(); this._oddaj(i); return true; }
  /** Broń z gniazda `a` na gniazdo `b`: zamieniają się miejscami, gdy obie pasują. */
  przeloz(a, b) { const x = this.plan[a], y = this.plan[b]; if (a === b || !x || !this.pasuje(b, x) || (y && !this.pasuje(a, y))) return false; this._zapamietaj(); this.plan[a] = y; this.plan[b] = x; [this.kupione[a], this.kupione[b]] = [this.kupione[b], this.kupione[a]]; return true; }
  /** Pierwsze gniazdo na dwuklik: puste, a jak nie ma pustych, pierwsze z inną bronią. */
  pierwsze(id) { const L = this.F.map((f, i) => i).filter((i) => this.pasuje(i, id) && this.plan[i] !== id); return L.find((i) => !this.plan[i]) ?? L[0] ?? -1; }
  cofnij() { const s = this.dawne.pop(); if (!s) return false; Object.assign(this, s); this.uwaga = ''; this.wersja++; return true; }
  odNowa() { if (!this.zmiany.length) return false; this._zapamietaj(); for (const i of this.zmiany) this._oddaj(i); this.plan.forEach((b, i) => { if (!b) { const t = this.teraz[i]; if (t) { this.plan[i] = t; this.magazyn.set(t, Math.max(0, (this.magazyn.get(t) || 0) - 1)); } } }); return true; }
  get koszt() { return this.zmiany.reduce((s, i) => s + (this.kupione[i] ? karta(this.plan[i]).cena : 0), 0); }
  get czas() { const z = this.zmiany; return z.length ? Math.round(czasWymiany({ d: this.d }, z)) : 0; }
  /** Suma okrętu dla listy broni: siła [obr./s] bez obrony punktowej, moc [MW], najdalszy strzał dział [km]. */
  bilans(L) { let sila = 0, moc = 0, zasieg = 0; L.forEach((id, i) => { if (!id) return; const k = karta(id), g = this.F[i].grupa; moc += k.moc; if (g !== 4) sila += k.sila; if (g < 3) zasieg = Math.max(zasieg, k.zasieg); }); return { sila, moc, zasieg }; }
  zatwierdz() { if (!this.zmiany.length || this.koszt > this.kredyty) return false; this.kredyty -= this.koszt; this.teraz = this.plan.slice(); this.kupione.fill(false); this.dawne = []; this.uwaga = ''; this.wersja++; return true; }
}
