// Demo „okręt na szkielecie z płytami” — KLIENT FIZYKI W WORKERZE (strona; bez three i DOM).
//
// Strona trzyma `ScenaSzkieletu` jako LUSTRO (obraz czyta z niego jak dotąd), worker (`fizyka.worker.js`) liczy kroki.
// Odpowiedzi workera idą do KOLEJKI i strona stosuje je PO KOLEI: pakiet kroku — gdy zegar strony dojdzie do jego
// chwili (jak krok lokalny: akumulator ≥ DT), wynik rozkazu — od razu, gdy stanie na czele kolejki (po krokach wysłanych
// przed nim; np. reset nie zostanie cofnięty krokiem liczonym jeszcze przed nim).
// WYPRZEDZENIE: worker liczy do `wyprzedzenie` kroków naprzód (prośby w locie + gotowe w kolejce) — skok kosztu kroku
// do ~wyprzedzenie × 16,7 ms nie zwalnia świata; za to wejście gracza dochodzi z takim samym opóźnieniem.
// Wzór dla gry: rozkazy (wejście, taran, strzał, przełączniki) w jedną stronę, migawka w drugą, kolejność zachowana.
import { zastosujKrok, zastosujPaczke } from './migawka.js';

export class FizykaZdalna {
  /**
   * @param {Worker} worker
   * @param {object} sc — lustro (`ScenaSzkieletu` strony)
   * @param {object} haki — { przedKrokiem(), poKroku(pakiet), przedWynikiem(nazwa, wiadomosc), poWyniku(nazwa, wynik, wiadomosc), blad(tekst) }
   */
  constructor(worker, sc, haki, { wyprzedzenie = 2 } = {}) {
    this.w = worker; this.sc = sc; this.haki = haki;
    this.wyprzedzenie = wyprzedzenie;
    this.kolejka = [];          // odpowiedzi czekające na zastosowanie (po kolei)
    this.wLocie = 0;            // kroki zamówione, bez odpowiedzi
    this.gotowe = 0;            // kroki w kolejce
    this.id = 1;
    this.obietnice = new Map(); // id → resolve (rozkazy i kroki wymuszone)
    this.gotowy = false;
    this.wKolejce = [];         // rozkazy bez wyniku (celowanie, spust) — jadą z najbliższą prośbą o kroki
    this.licz = { kroki: 0, rozkazy: 0, czekania: 0, msStosowania: 0, maksKrok: 0, maksObraz: 0, maksPaczka: 0 };
    worker.onmessage = (ev) => this._odbierz(ev.data);
    worker.onerror = (e) => haki.blad?.(`worker fizyki: ${e.message || e}`);
  }

  init(surowe, opcje, ustawienia) {
    // kopia buforów GLB (strona ich dalej używa) — raz przy starcie
    this.w.postMessage({ typ: 'init', surowe, opcje, ustawienia });
  }

  _odbierz(m) {
    if (m.typ === 'gotowy') { this.gotowy = true; this.msInit = m.ms; return; }
    if (m.typ === 'blad') { this.haki.blad?.(`worker fizyki: ${m.blad}`); const r = this.obietnice.get(m.id); if (r) { this.obietnice.delete(m.id); r(null); } return; }
    if (m.typ === 'stan') { this.wLocie -= m.kroki.length; if (!m.wymus) this.gotowe += m.kroki.length; }
    this.kolejka.push(m);
    if (m.wymus || m.typ === 'wynik') this.oproznijRozkazy();
  }

  /** Zamów kroki naprzód (do `wyprzedzenie`). Woła strona raz na klatkę, gdy świat płynie. */
  zamow(wejscie) {
    while (this.wLocie + this.gotowe < this.wyprzedzenie) {
      const rozkazy = this._zabierzKolejke();
      this.w.postMessage({ typ: 'kroki', id: this.id++, n: 1, wejscie: { ...wejscie }, rozkazy });
      this.wLocie++;
    }
  }

  /**
   * Rozkaz bez wyniku, wykonany w workerze przed najbliższym krokiem (celowanie, spust broni — co klatkę taniej niż
   * `rozkaz`, który odsyła pełny stan). Kolejność zachowana.
   */
  wKrokach(nazwa, ...args) { this.wKolejce.push([nazwa, ...args]); }
  _zabierzKolejke() { if (!this.wKolejce.length) return null; const r = this.wKolejce; this.wKolejce = []; return r; }

  /** Czy na czele kolejki (po wynikach rozkazów) czeka pakiet kroku. */
  maKrok() { this.oproznijRozkazy(); const m = this.kolejka[0]; return !!m && m.typ === 'stan'; }

  /** Zastosuj JEDEN krok z czoła kolejki (przed nim — wyniki rozkazów). Zwraca czas kroku workera albo null. */
  krok() {
    if (!this.maKrok()) { this.licz.czekania++; return null; }
    const m = this.kolejka.shift();
    this.gotowe -= m.kroki.length;
    const dt = this._stan(m);
    this.oproznijRozkazy();
    return dt;
  }

  _stan(m) {
    const t0 = performance.now();
    let dt = 0;
    let t1 = t0, t2 = t0;
    for (const k of m.kroki) { this.haki.przedKrokiem?.(); zastosujKrok(this.sc, k); t1 = performance.now(); this.haki.poKroku?.(k); t2 = performance.now(); dt = k.dt; this.licz.kroki++; }
    zastosujPaczke(this.sc, m.paczka);
    const t3 = performance.now(), L = this.licz;
    L.msStosowania += t3 - t0;
    // najdłuższe części (diagnoza szczytów klatki strony): migawka kroku, obraz kroku (hak strony), paczka
    if (t1 - t0 > L.maksKrok) L.maksKrok = t1 - t0;
    if (t2 - t1 > L.maksObraz) L.maksObraz = t2 - t1;
    if (t3 - t2 > L.maksPaczka) L.maksPaczka = t3 - t2;
    const r = this.obietnice.get(m.id); if (r) { this.obietnice.delete(m.id); r(this.sc.czas); }
    return dt;
  }

  /** Wyniki rozkazów z czoła kolejki — od razu (i kroki wymuszone `krokiTeraz`). */
  oproznijRozkazy() {
    while (this.kolejka.length) {
      const m = this.kolejka[0];
      if (m.typ === 'stan' && !m.wymus) {
        // AGENT: ŚWIAT STOI (pauza, `auto(false)`): kroki policzone naprzód przed rozkazem (do `wyprzedzenie`) idą od razu,
        // gdy za nimi czeka wynik rozkazu albo krok wymuszony — inaczej nikt ich nie zdejmie (zegar strony nie płynie) i
        // reset / strzał w pauzie czekały bez końca (12-10). Świat przesuwa się wtedy o te ≤ `wyprzedzenie` kroków.
        if (!this.haki.swiatStoi?.() || !this._czekaRozkaz()) return;
        this.kolejka.shift();
        this.gotowe -= m.kroki.length;
        this._stan(m);
        continue;
      }
      this.kolejka.shift();
      if (m.typ === 'stan') { this._stan(m); continue; }
      // wynik rozkazu: hak strony przed stanem (reset lustra), potem stan po rozkazie
      this.haki.przedWynikiem?.(m.nazwa, m);
      zastosujKrok(this.sc, m.krok);
      zastosujPaczke(this.sc, m.paczka);
      this.licz.rozkazy++;
      this.haki.poWyniku?.(m.nazwa, m.wynik, m);
      const r = this.obietnice.get(m.id); if (r) { this.obietnice.delete(m.id); r(m.wynik); }
    }
  }

  _czekaRozkaz() {
    for (let i = 1; i < this.kolejka.length; i++) { const q = this.kolejka[i]; if (q.typ === 'wynik' || q.wymus) return true; }
    return false;
  }

  /** Rozkaz do workera → Promise wyniku (stosowany po krokach zamówionych wcześniej). */
  rozkaz(nazwa, ...args) {
    const id = this.id++;
    return new Promise((ok) => { this.obietnice.set(id, ok); this.w.postMessage({ typ: 'rozkaz', id, nazwa, args }); });
  }

  /** Rozkaz z buforami oddanymi workerowi bez kopii (strona traci do nich dostęp) → Promise wyniku. */
  rozkazZBuforami(bufory, nazwa, ...args) {
    const id = this.id++;
    return new Promise((ok) => { this.obietnice.set(id, ok); this.w.postMessage({ typ: 'rozkaz', id, nazwa, args }, bufory); });
  }

  /** n kroków teraz, bez zegara strony (narzędzia: `hak.krok`) → Promise czasu sceny. */
  krokiTeraz(n, wejscie) {
    const id = this.id++;
    this.wLocie += n;
    return new Promise((ok) => {
      this.obietnice.set(id, ok);
      this.w.postMessage({ typ: 'kroki', id, n, wejscie: { ...wejscie }, wymus: true, rozkazy: this._zabierzKolejke() });
    });
  }

  /** Czeka, aż wyniki rozkazów i kroki wymuszone zostaną zastosowane (narzędzia). */
  async cisza(limitMs = 20000) {
    const t0 = performance.now();
    while (this.obietnice.size > 0 && performance.now() - t0 < limitMs) await new Promise((r) => setTimeout(r, 4));
  }
}
