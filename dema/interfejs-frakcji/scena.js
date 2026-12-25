// STAN POKAZU — jeden dla trzech stylów: co gracz wybrał, co się ładuje, kto gdzie leci. Styl tylko czyta `S` i woła `S.akcja(nazwa, …)`,
// dzięki temu każda propozycja robi dokładnie to samo i różni się samym wyglądem. Czas płynie w `krok(dt)`; losowości nie ma.
import { ZESTAWY, GNIAZDA, KADRY, OKRETY, CELE, cialo, naTekst, odlegloscOd } from './dane.js';

export const EKRANY = Object.freeze([['walka', 'Lot i walka'], ['mapa', 'Mapa'], ['wezwania', 'Wezwania'], ['uzbrojenie', 'Uzbrojenie'], ['oznaczenia', 'Oznaczenia']]);
export const STRONY = Object.freeze(['wrog', 'swoj', 'neutralny']);
const STRONA = { piraci: 'wrog', tn: 'swoj', neutralny: 'neutralny', gracz: 'gracz' };
const KLASA = { 'supercapital-tn': 'aquila', 'supercapital-mars': 'mars', 'iron-skull': 'skull', bellator: 'bellator', hasta: 'hasta', custos: 'custos', 'pancernik-mars': 'm31', 'niszczyciel-mars': 'm07', 'fregata-mars': 'm14', frachtowiec: 'frachtowiec', atlas: null };

export class Scena {
  constructor(id) {
    const Z = ZESTAWY[id];
    Object.assign(this, { id, Z, t: 0, ekran: 'walka', wersja: 0, gracz: OKRETY[Z.gracz], najechany: null });
    this.kadlub = .86; this.tarcza = .62; this.tarczaHp = 10452; this.v = 412; this.vMax = 700; this.wys = 64; this.pion = 12; this.kurs = 212; this.tryb = 'bojowy';
    this.bronie = Z.bronie.map((b) => b && { ...b, laduje: 0, wybrana: b.k === '2' });
    this.systemy = { skan: 0, mysliwce: 'w hangarach', tarcze: false, hiper: false, warp: 0 };
    
    // kontakty: miejsca z prawdziwego kadru gry; `x, y` i `pole` w pikselach kadru 5120 × 1440
    this.kontakty = ((KADRY[Z.kadr] || KADRY.tn)?.okrety || []).filter((o) => o.strona !== 'gracz' && o.odl < 9000 && KLASA[o.model]).map((o, i) => ({ nr: i + 1, ...o, strona: STRONA[o.strona], okret: OKRETY[KLASA[o.model]], typ: KLASA[o.model],
      kadlub: [1, .74, .31, .92, .55, .88, .97, 1, 1][i % 9], tarcza: [.8, .35, 0, 1, .5, .12, .9, .66, 0][i % 9], km: o.odl / 1000, dz: [0, 120, -80, 240, 393, -160, 60, -310, 0][i % 9] }));
    this.cel = this.kontakty.find((k) => k.strona === 'wrog')?.nr ?? null;
    const swoj = this.kontakty.find((k) => k.strona === 'swoj' && k.kadlub < .8), n = this.celOkret;
    this.komunikaty = [['12:41:07', `${swoj?.okret.nazwa ?? 'Bellator'}: trafienie w napęd`, 'zle'], ['12:41:03', 'Tarcza wróciła do 62%', 'info'], ['12:40:55', `Namierzony: ${n?.okret.nazwa ?? 'cel'}`, 'info']];
    // mapa
    this.cele = CELE; this.miejsce = 'mars'; if (id === 'mars') this.miejsce = 'saturn'; if (id === 'zlomiarze') this.miejsce = 'start';
    this.podroz = null;
    // wezwania: ile sztuk każdego typu gracz zaznaczył; `lot` — wezwane, w drodze [{ okret, za, razem }]
    this.zaznaczone = Z.rezerwa.map((r) => (r.gotowe > 1 ? 1 : 0)); this.gotowe = Z.rezerwa.map((r) => r.gotowe); this.lot = []; this.punkt = 'przy-mnie'; this.skrzydlo = Z.zGracza.map(([o, rozkaz, kadlub, tarcza]) => ({ okret: OKRETY[o], typ: o, rozkaz, kadlub, tarcza }));
    // uzbrojenie: gniazda okrętu gracza [{ i, grupa, x, y, gora, bron }]
    this.gniazda = GNIAZDA[Z.model].map(([grupa, x, y, gora], i) => ({ i, grupa, x, y, gora, bron: Z.dok.find((g) => g.id === grupa)?.bronie[0].id ?? null }));
    this.fabryczne = this.gniazda.map((g) => g.bron); this.grupa = 2; this.gniazdo = null; this.nowa = Z.dok.find((g) => g.id === 2).bronie[1].id; this.wymiana = null;
  }
  // ---- odczyty, z których korzystają style
  get celOkret() { return this.kontakty.find((k) => k.nr === this.cel) || null; }
  get broniWRece() { return this.bronie.filter((b) => b && (b.tryb === 'reka' || (b.tryb === 'celownik' && b.wybrana))); }
  /** Zasięg broni w ręce [km] i czy cel jest poza nim. */
  get zasieg() { return Math.max(0, ...this.broniWRece.map((b) => b.zasieg)); }
  /** 0…1: 1 = gotowa. */
  gotowosc(b) { return b.laduje > 0 ? 1 - b.laduje / b.cykl : 1; }
  /** Stan broni słowem: 'AUTO' | 'RĘKA' | 'SALWA' | 'GOTOWA' | '12 s'. */
  napisBroni(b) { if (b.laduje > 1.5) return `${Math.ceil(b.laduje)} s`; return b.tryb === 'auto' ? 'AUTO' : b.tryb === 'reka' ? 'RĘKA' : b.tryb === 'salwa' ? 'SALWA' : 'GOTOWA'; }
  get wybraneIle() { return this.zaznaczone.reduce((a, b) => a + b, 0); }
  get gotoweIle() { return this.gotowe.reduce((a, b) => a + b, 0); }
  /** Najdłuższy przylot zaznaczonych [s]. */
  get przylot() { return Math.max(0, ...this.Z.rezerwa.map((r, i) => (this.zaznaczone[i] ? r.przylot : 0))); }
  /** Odległość celu podróży od gracza, tekstem. */
  odleglosc(id) { return odlegloscOd(this.id, id); }
  grupaDoku(id = this.grupa) { return this.Z.dok.find((g) => g.id === id); }
  /** Grupy, które ten okręt naprawdę ma: [{ id, nazwa, ile }]. */
  get grupy() { return this.Z.dok.map((g) => ({ ...g, ile: this.gniazda.filter((q) => q.grupa === g.id).length })).filter((g) => g.ile); }
  bron(id) { for (const g of this.Z.dok) for (const b of g.bronie) if (b.id === id) return b; return null; }
  /** Gniazda, które zmieni przycisk „Zamień”. */
  get doZamiany() { return this.gniazda.filter((g) => g.grupa === this.grupa && g.bron !== this.nowa && (this.gniazdo === null || g.i === this.gniazdo)); }
  /** Suma okrętu dla podanego uzbrojenia: { sila [obr./s], moc [MW], zasieg [km największy działa i baterii] }; `poZmianie` — z nową bronią. */
  bilans(poZmianie = false) { const z = new Set(poZmianie ? this.doZamiany.map((g) => g.i) : []); let sila = 0, moc = 0, zasieg = 0; for (const g of this.gniazda) { const b = this.bron(z.has(g.i) ? this.nowa : g.bron); if (!b) continue; moc += b.moc; if (g.grupa !== 4) sila += b.sila; if (g.grupa < 3) zasieg = Math.max(zasieg, b.zasieg); } return { sila, moc, zasieg }; }
  get cena() { return this.doZamiany.length * (this.bron(this.nowa)?.cena || 0); }
  get czasWymiany() { const n = this.doZamiany.length; return !n ? 0 : this.grupa === 2 ? 14 + n * 21.6 : 14 + Math.ceil(n / 5) * 14.4; }

  // ---- to, co robi gracz
  akcja(co, a, b) {
    const W = { ekran: () => { this.ekran = a; }, najedz: () => { if (this.najechany === a) return false; this.najechany = a; },
      bron: () => { const q = this.bronie.find((x) => x?.k === a); if (!q) return false; if (q.tryb === 'auto' || q.tryb === 'reka') { q.tryb = q.tryb === 'auto' ? 'reka' : 'auto'; this.wpis(`${q.nazwa}: ${q.tryb === 'auto' ? 'strzelają same' : 'w twojej ręce'}`); } else if (q.tryb === 'salwa' || q.tryb === 'punkt') { if (q.laduje > 0) return false; q.laduje = q.cykl; this.wpis(`${q.nazwa}: ${q.tryb === 'salwa' ? `salwa z ${q.zywe} wyrzutni` : 'wystrzelona'}`); } else for (const x of this.bronie) if (x) x.wybrana = x === q && !x.wybrana; },
      strzal: () => { for (const q of this.broniWRece) if (!(q.laduje > 0)) { q.laduje = q.cykl; if (q.tryb === 'celownik') q.wybrana = false; } },
      system: () => { const s = this.systemy; if (a === 'skan') s.skan = 1.8; else if (a === 'tarcze' || a === 'hiper') s[a] = !s[a]; else if (a === 'warp') s.warp = s.warp ? 0 : .01; else if (a === 'mysliwce') s.mysliwce = { 'w hangarach': 'eskorta', eskorta: 'atak', atak: 'powrót', powrót: 'eskorta' }[s.mysliwce]; else this.ekran = a; },
      cel: () => { this.cel = this.cel === a ? null : a; }, nastepnyCel: () => { const L = this.kontakty.filter((k) => k.strona === 'wrog'); this.cel = L[(L.findIndex((k) => k.nr === this.cel) + 1) % L.length]?.nr ?? null; },
      miejsce: () => { this.miejsce = a; }, nastepneMiejsce: () => { const i = this.cele.indexOf(this.miejsce); this.miejsce = this.cele[(i + (a || 1) + this.cele.length) % this.cele.length]; },
      lec: () => { this.podroz = this.podroz ? null : { cel: this.miejsce, t: 0 }; this.wpis(this.podroz ? `Kurs: ${cialo(this.miejsce).nazwa}` : 'Podróż przerwana'); },
      ile: () => { this.zaznaczone[a] = Math.max(0, Math.min(this.gotowe[a], this.zaznaczone[a] + b)); }, wszystkie: () => { const pelne = this.zaznaczone.every((n, i) => n === this.gotowe[i]); this.zaznaczone = this.gotowe.map((n) => (pelne ? 0 : n)); }, punkt: () => { this.punkt = a; },
      wezwij: () => { if (!this.wybraneIle) return false; this.Z.rezerwa.forEach((r, i) => { for (let k = 0; k < this.zaznaczone[i]; k++) this.lot.push({ typ: r.okret, okret: OKRETY[r.okret], za: r.przylot + k * .8, razem: r.przylot + k * .8 }); this.gotowe[i] -= this.zaznaczone[i]; this.zaznaczone[i] = 0; }); this.wpis(`Wezwane okręty: ${this.lot.length}`); },
      wezwijWszystkie: () => { this.zaznaczone = this.gotowe.slice(); return this.akcja('wezwij'); }, odwolaj: () => { for (const l of this.lot) this.oddaj(l.typ); this.lot = []; }, rozkaz: () => { this.skrzydlo[a].rozkaz = b; },
      grupa: () => { this.grupa = a; this.gniazdo = null; const g = this.grupaDoku(), teraz = this.gniazda.find((q) => q.grupa === a)?.bron; this.nowa = (g.bronie.find((q) => q.id !== teraz) || g.bronie[0]).id; }, nowa: () => { this.nowa = a; },
      gniazdo: () => { const g = this.gniazda[a]; if (g.grupa !== this.grupa) this.akcja('grupa', g.grupa); this.gniazdo = this.gniazdo === a ? null : a; }, zamien: () => { const L = this.doZamiany; if (!L.length || this.wymiana) return false; this.wymiana = { lista: L.map((g) => g.i), bron: this.nowa, t: 0, razem: Math.min(9, 2.5 + L.length * .7), gotowe: 0 }; },
      fabryczne: () => { this.gniazda.forEach((g, i) => { g.bron = this.fabryczne[i]; }); } };
    if (!W[co] || W[co]() === false) return false;
    this.wersja++; return true;
  }
  oddaj(typ) { const i = this.Z.rezerwa.findIndex((r) => r.okret === typ); if (i >= 0) this.gotowe[i]++; }
  wpis(t, ton = 'info') { const s = 41 * 60 + 12 + Math.floor(this.t); this.komunikaty.unshift([`12:${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`, t, ton]); this.komunikaty.length = Math.min(4, this.komunikaty.length); this.wersja++; }

  krok(dt) {
    this.t += dt; const t = this.t;
    for (const b of this.bronie) if (b) { if (b.laduje > 0) { b.laduje = Math.max(0, b.laduje - dt); if (!b.laduje) this.wersja++; } else if (b.tryb === 'reka' && t % 9 < dt) b.laduje = b.cykl; else if (b.tryb === 'auto' && b.cykl > .5 && t % 2.4 < dt) b.laduje = b.cykl; }
    this.v = 412 + 60 * Math.sin(t * .23); this.pion = Math.round(12 * Math.sin(t * .31)); this.wys = Math.round(64 + 38 * Math.sin(t * .155)); this.kurs = (212 + 9 * Math.sin(t * .12) + 360) % 360; this.tarcza = .62 + .05 * Math.sin(t * .4); this.tarczaHp = Math.round(16857 * this.tarcza);
    const s = this.systemy; if (s.skan > 0) s.skan = Math.max(0, s.skan - dt); if (s.warp > 0 && s.warp < 1) s.warp = Math.min(1, s.warp + dt / 6);
    if (this.podroz) { this.podroz.t += dt / 24; if (this.podroz.t >= 1) { this.podroz = null; this.wersja++; } }
    for (let i = this.lot.length - 1; i >= 0; i--) { const l = this.lot[i]; l.za -= dt; if (l.za <= 0) { this.lot.splice(i, 1); if (this.skrzydlo.length < 9) this.skrzydlo.push({ okret: l.okret, typ: l.typ, rozkaz: 'eskorta', kadlub: 1, tarcza: 1 }); this.wpis(`${l.okret.nazwa} na miejscu`, 'dobre'); } }
    const w = this.wymiana; if (w) { w.t += dt; const n = Math.min(w.lista.length, Math.floor(w.t / w.razem * w.lista.length + 1e-6)); while (w.gotowe < n) { this.gniazda[w.lista[w.gotowe++]].bron = w.bron; this.wersja++; } if (w.t >= w.razem) { this.wymiana = null; this.gniazdo = null; this.wpis(`Nowa broń na miejscu: ${this.bron(w.bron).nazwa}`, 'dobre'); } }
  }
}
export { naTekst };
