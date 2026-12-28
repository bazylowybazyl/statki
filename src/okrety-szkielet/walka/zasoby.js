// NOWA GRA — ZASOBY BRONI: energia z reaktora i amunicja wyrzutni (moduł czysty rdzenia: bez three, DOM i okna).
//
// Użytkownik, 2026-12-20: „trzeba będzie zrobić system energii z reaktora”. 2026-12-25: „Terra Nova będzie wyróżniała się mniejszą
// siłą ognia i zasięgiem od Marsa, ale będzie miała większe reaktory - po to, żeby używać broni energetycznej”, a jej rakiety
// energetyczne mają „słabsze obrażenia, ale nie mają limitu amunicji”.
//
// ENERGIA: okręt ma akumulator [MJ], który ładuje reaktor [MW]. Broń energetyczna (`isEnergy` karty: lasery, plazma, rakiety
// energetyczne) i broń wbudowana w oś kadłuba (superbronie, Deimos, Grot) płaci `energyCost` karty za strzał: salwę luf, serię wiązki
// albo salwę rakiet. Działa balistyczne i zwykłe rakiety energii nie biorą. Wieża bez energii czeka: celuje dalej i strzela, gdy
// akumulator się naładuje. Ciężka broń ma pierwszeństwo (`czeka`), inaczej drobne lasery zjadałyby jej energię bez końca,
// a obrona punktowa ma własną rezerwę. Trafiony reaktor daje mniej mocy, zgaszony okręt nie ładuje nic.
// AMUNICJA: zwykłe rakiety i torpedy mają policzone salwy na wyrzutnię (`ammo` karty × `ZAPAS_SALW`), uzupełnia je dok. Reszta broni
// limitu nie ma.
//
// Rdzeń bez rozkazu (testy, narzędzia, dema) liczy walkę bez zasobów; gra włącza je nastawą `zasoby` (`bronie.js`, F2).

/**
 * Reaktor i akumulator na model. Terra Nova ma je co najmniej półtora raza większe niż okręt Marsa tej samej klasy: starcza jej na
 * ciągły ogień fabrycznych laserów. Marsowi starcza na lasery z jednej burty, a wszystkie naraz opróżniają akumulator w 12 s.
 */
export const ENERGIA_MODELI = Object.freeze({
  atlas: Object.freeze({ moc: 190, maks: 1250 }),
  'augusta-tn': Object.freeze({ moc: 1000, maks: 6500 }),         // dwa reaktory
  'supercapital-tn': Object.freeze({ moc: 200, maks: 1400 }),
  'pancernik-tn': Object.freeze({ moc: 120, maks: 800 }),
  'niszczyciel-tn': Object.freeze({ moc: 66, maks: 440 }),
  'fregata-tn': Object.freeze({ moc: 38, maks: 250 }),
  bellator: Object.freeze({ moc: 110, maks: 750 }),
  hasta: Object.freeze({ moc: 66, maks: 440 }),
  custos: Object.freeze({ moc: 38, maks: 250 }),
  frachtowiec: Object.freeze({ moc: 16, maks: 100 }),
  'jacht-tn': Object.freeze({ moc: 20, maks: 130 }),
  'olimp-mars': Object.freeze({ moc: 640, maks: 4300 }),          // superlaser bierze trzecią część akumulatora
  'supercapital-mars': Object.freeze({ moc: 125, maks: 800 }),
  'pancernik-mars': Object.freeze({ moc: 70, maks: 420 }),
  'niszczyciel-mars': Object.freeze({ moc: 42, maks: 270 }),
  'fregata-mars': Object.freeze({ moc: 24, maks: 150 }),
  'iron-skull': Object.freeze({ moc: 60, maks: 380 })
});
const DOMYSLNA = Object.freeze({ moc: 40, maks: 260 });
export const energiaModelu = (klucz) => ENERGIA_MODELI[klucz] || DOMYSLNA;

export const ZASOBY = Object.freeze({
  rezerwaPd: 0.06,        // tyle akumulatora zostaje dla laserów obrony punktowej (na okręcie, który je ma)
  mocBezRdzenia: 0.35     // tyle mocy daje reaktor tuż przed zniszczeniem
});

/** Energia i amunicja jednego okrętu. Lustro strony ma ten sam obiekt, a `energia`, `moc` i `amunicja` pisze mu migawka. */
export class ZasobyOkretu {
  /** `bronie` — tablica parametrów broni wież (`WiezeOkretu.bron`), ta sama długość i kolejność przez całe życie okrętu. */
  constructor(klucz, bronie) {
    const e = energiaModelu(klucz), n = bronie.length;
    this.mocMaks = e.moc; this.moc = e.moc;
    this.podstawa = e.maks; this.maks = e.maks; this.energia = e.maks;
    this.czeka = 0; this._czeka = 0;                 // najdroższa broń, która w poprzednim (i w tym) kroku czekała na energię
    this.rezerwa = 0;
    this.pobrane = 0;                                // suma od początku [MJ] (narzędzia, testy)
    this.koszt = new Float32Array(n);
    this.oplacone = new Float32Array(n);             // energia za ładowanie, które jeszcze nie wystrzeliło
    this.amunicja = new Int16Array(n);               // salwy w wyrzutni, −1 — bez limitu
    this.amunicjaMaks = new Int16Array(n);
    for (let i = 0; i < n; i++) this._wpisz(i, bronie[i]);
    this._granice(bronie);
  }

  _wpisz(i, B) { this.koszt[i] = B.energia; this.oplacone[i] = 0; this.amunicjaMaks[i] = this.amunicja[i] = B.amunicja; }
  /** Akumulator mieści co najmniej półtora strzału najdroższej broni: okręt z cudzą, zbyt drogą wieżą strzela rzadko, ale strzela. */
  _granice(bronie) {
    let naj = 0, pd = false;
    for (const B of bronie) { if (B.energia > naj) naj = B.energia; if (B.pd && B.energia > 0) pd = true; }
    const pelny = this.energia >= this.maks;
    this.maks = Math.max(this.podstawa, 1.5 * naj);
    this.energia = pelny ? this.maks : Math.min(this.energia, this.maks);
    this.rezerwa = pd ? ZASOBY.rezerwaPd * this.maks : 0;
  }
  /** Dok wymienił broń na gnieździe `i`. */
  zmianaBroni(i, bronie) { this._wpisz(i, bronie[i]); this._granice(bronie); }

  /** Krok fizyki: ładowanie akumulatora. `dziala` — okręt ma zasilanie, `rdzen` — zdrowie reaktora 0…1. */
  krok(dt, dziala, rdzen) {
    this.moc = dziala ? this.mocMaks * (ZASOBY.mocBezRdzenia + (1 - ZASOBY.mocBezRdzenia) * rdzen) : 0;
    const e = this.energia + this.moc * dt;
    this.energia = e > this.maks ? this.maks : e;
    this.czeka = this._czeka; this._czeka = 0;
  }

  /**
   * Zapłata za strzał wieży `i`: salwa z wyrzutni i energia. false — brakuje jednego albo drugiego, nic nie ubywa. Ładowanie
   * przerwane przed strzałem oddaje energię (`oddaj`), wystrzał ją zatwierdza (`wystrzelone`).
   */
  bierz(i) {
    if (this.amunicja[i] === 0) return false;
    const k = this.koszt[i];
    if (k > 0) {
      if (this.energia - k < this.rezerwa + (this.czeka > k ? this.czeka : 0)) { if (k > this._czeka) this._czeka = k; return false; }
      this.energia -= k; this.pobrane += k; this.oplacone[i] = k;
    }
    if (this.amunicja[i] > 0) this.amunicja[i]--;
    return true;
  }
  wystrzelone(i) { this.oplacone[i] = 0; }
  oddaj(i) { const k = this.oplacone[i]; this.oplacone[i] = 0; this.energia = Math.min(this.maks, this.energia + k); this.pobrane -= k; }
  /** Obrona punktowa i superbronie: prosto z akumulatora, także z rezerwy. `czeka` — reszta broni ma zostawić jej tę energię. */
  bierzWprost(k, czeka = false) {
    if (this.energia < k) { if (czeka && k > this._czeka) this._czeka = k; return false; }
    this.energia -= k; this.pobrane += k;
    return true;
  }
  zwroc(k) { this.energia = Math.min(this.maks, this.energia + k); this.pobrane -= k; }

  /** Dok: pełne wyrzutnie i akumulator. */
  uzupelnij() { this.amunicja.set(this.amunicjaMaks); this.energia = this.maks; }
  /** Salwy zwykłych rakiet na okręcie: [zostało, pełny zapas]; [−1, −1] — okręt ma tylko broń bez limitu. */
  salwy(out = [0, 0]) {
    let a = 0, m = 0, jest = false;
    for (let i = 0; i < this.amunicja.length; i++) if (this.amunicjaMaks[i] > 0) { jest = true; a += this.amunicja[i]; m += this.amunicjaMaks[i]; }
    out[0] = jest ? a : -1; out[1] = jest ? m : -1;
    return out;
  }
}
