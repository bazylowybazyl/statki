// ============================================================
// KOKPIT SPRZED 2026-12-25 (tylko demo `dema/hologram-okretu.html`; gra ma pas walki — `src/gra/interfejs/`): kokpit starej gry (`src/ui/cockpitUI.js` — kopuła z radarem, łuki, paski,
// karta celu, wyniki skanu) z PRAWDZIWYMI danymi Atlasa (decyzja użytkownika 2026-12-13: „kokpit na start — dzisiejszy,
// kopuła z radarem, podpięty do nowej gry” — „ok”).
//
// `KokpitGry` to podklasa bez globali starej gry tam, gdzie kokpit ich szukał:
//  - wybór i namiar celu (klik w radar, w listę kontaktów, przycisk „Cel”) idą do haków z konstruktora, nie do
//    `window.CockpitBridge`; opis celu — z encji interfejsu (`describeTarget`);
//  - Alt NIE przełącza trybu interfejsu (Alt nowej gry = wolna kamera / tryb dowodzenia — plan § 4), panele „na żądanie”
//    zostają zamknięte (kopuła — przód okrętu; pełny radar 360° — przycisk H-UP / N-UP i kółko nad tarczą działają);
//  - odczyty: lewy bark — KADŁUB (zapas nośności), PRĘDKOŚĆ; prawy — TARCZA (HP pola z rdzenia `tarcze/`),
//    WYSOKOŚĆ nad płaszczyzną startu; karta celu — KADŁUB / TARCZA, w podpisie „SZKIELET %” (belki)
//    z prędkością pionową w miejscu biegu; łuk prędkości = v / v_max, łuk „obrotów” = |v pion| / v_max pionu;
//    nad kopułą linia KURS · KAMERA · CZĘŚCI; sloty: broń 1 / 2 / 3 (Tempest, Yamato Capital, rakieta — broń w ręku świeci)
//    i SKAN X; reszta slotów starej gry ukryta (wróci z systemami).
// `daneKokpitu` (czyste, `kokpitDane.js`) składa trzy obiekty wejścia `CockpitUI.update(ship, systems, environment)` z encji gracza
// i stanu modułów (napęd `window.__gra.naped`, walka `window.__gra.walka` — opcjonalne, brak nie psuje kokpitu).
// ============================================================
import { CockpitUI } from '../../src/ui/cockpitUI.js';
import { formatLocalDistance } from '../../src/config/units.js';
import { UKRYTE_SLOTY, znak } from './kokpitDane.js';

/** Klawisze, które przyciski kokpitu mogą wysłać (te same akcje co klawisz w nowej grze). */
const KLAWISZE_PRZYCISKOW = new Set(['KeyX', 'Digit1', 'Digit2', 'Digit3', 'Minus']);
/** Przyciski kokpitu starej gry bez akcji w nowej grze. */
const PRZYCISKI_BEZ_AKCJI = Object.freeze(['pbMap', 'scStab', 'scAuto', 'pbShip', 'pbComm', 'pbMissions', 'rotaryKnob', 'modeTrack']);

const CSS_GRY = `
  /* CZYTELNOŚĆ NA JASNYM TLE (tarcza Słońca z blaskiem, jasna strona planety — prośba prowadzącego 2026-12-14): napisy
     bez podkładu dostają ciemny OBRYS z ośmiu przesunięć (grubość rośnie ze skalą kokpitu) i miękki cień — czytelne
     i na czarnym niebie, i na białej tarczy. Bez przygaszania obrazu pod interfejsem i bez zmiany układu. */
  :host {
    --o: max(1px, calc(1.1 * var(--u))); --o-: calc(-1 * var(--o));
    --obrys: var(--o) 0 0 #000, var(--o-) 0 0 #000, 0 var(--o) 0 #000, 0 var(--o-) 0 #000, var(--o) var(--o) 0 #000,
      var(--o-) var(--o-) 0 #000, var(--o) var(--o-) 0 #000, var(--o-) var(--o) 0 #000, 0 0 calc(5 * var(--u)) rgba(0, 0, 0, .85);
  }
  .feed-zone, .feed-line, .vital-readout, .drive-readout, .drive-value b, .drive-value b.cue, .drive-value b.danger, .gear-readout,
  .slot, .slot-key, .slot-auto, .key-hints, .radar-top, .gra-linia { text-shadow: var(--obrys); }
  .czas-supernovy { color: #e3c2ff; font-variant-numeric: tabular-nums; }
  .czas-hexlance { color: #92deff; font-variant-numeric: tabular-nums; }
  .czas-gungnira { color: #74ffc4; font-variant-numeric: tabular-nums; }
  .slot.on .slot-icon { text-shadow: var(--obrys), 0 0 10px rgba(34, 211, 106, .7); }
  .slot.w-reku .slot-icon, .slot.w-reku .slot-name { text-shadow: var(--obrys); }
  /* przygaszenie spokoju (broń bez wrogów, odczyty kadłuba w spoczynku) słabsze niż w starej grze: przezroczystość gasi
     też obrys, a na białej tarczy przygaszony napis znikał */
  .app.calm:not(.pointer) .slot-bar.weapons { opacity: .72; }
  .vital-readout.calm { opacity: .78; }
  #vitalHpValue::after { content: '%'; }
  .gra-linia { position: absolute; left: 50%; bottom: calc(100% + 4px * var(--s, 1)); transform: translateX(-50%); display: flex; gap: calc(14px * var(--s, 1));
    white-space: nowrap; font: 600 calc(11px * var(--s, 1)) Consolas, "Courier New", monospace; letter-spacing: .06em; color: #cfe3f2; pointer-events: none; }
  .tone-neutral { color: #7fb4ff; }
  /* przyciski bez akcji w nowej grze (CIC, Stab, Auto, Statek, łączność, misje, pokrętło trybu) — wyszarzone */
  .bez-akcji { opacity: .32; filter: grayscale(1); pointer-events: none; cursor: default; }
  /* prawa kolumna (karta celu, wyniki skanu) pod panelem celów podróży kroku 2 (prawy górny róg; wysokość panelu
     w zmiennej --pod-napedem hosta — ResizeObserver w modul.js) */
  .hud-col.right { top: max(calc(16 * var(--u)), var(--pod-napedem, 0px)); max-height: calc(100% - max(calc(16 * var(--u)), var(--pod-napedem, 0px)) - 110 * var(--u)); }
  .gra-linia .wolna { color: #ffd27a; } .gra-linia .czesci { color: #ff8a6a; } .gra-linia .pd-wyl { color: #ff8a6a; } .gra-linia .stab-wyl { color: #ffd27a; } .gra-linia:empty { display: none; }
  .slot.w-reku .slot-icon, .slot.w-reku .slot-name { color: #ffb070; filter: drop-shadow(0 0 5px rgba(255, 140, 60, .9)); }
`;

/** Kokpit nowej gry. haki: { wybierz(encja), przelaczNamiar(encja|null), opis(encja) → opis karty }. */
export class KokpitGry extends CockpitUI {
  constructor(haki = {}) {
    super();
    this.haki = haki;
    this.liniaGry = null;
    this._opis = {};
  }

  /** Alt należy do kamery / trybu dowodzenia nowej gry — kokpit go nie słucha. */
  bindPointerModeKey() {}

  /**
   * Klawisze przycisków muszą pokrywać się z akcjami nowej gry (− zasilanie, X skan, 1 / 2 / 3 broń).
   * Pozostałe skróty mogłyby uruchomić inne akcje, np. B wybiera teraz cel podróży.
   */
  dispatchGameKey(code, key) {
    if (KLAWISZE_PRZYCISKOW.has(code)) super.dispatchGameKey(code, key);
  }

  init() {
    super.init();
    const sh = this.shadow;
    const st = document.createElement('style');
    st.textContent = CSS_GRY;
    sh.appendChild(st);
    // odczyty barków: KADŁUB / TARCZA, WYSOKOŚĆ zamiast obrotów
    const lab = (id, t) => { const el = this.els[id]?.querySelector('small'); if (el) el.textContent = t; };
    lab('roHp', 'KADŁUB');
    lab('roShield', 'TARCZA');
    const rpmBox = this.els.spRpm?.closest('.drive-readout');
    if (rpmBox) {
      const small = rpmBox.querySelector('small'); if (small) small.textContent = 'WYSOKOŚĆ';
      const unit = rpmBox.querySelector('.drive-unit'); if (unit) unit.textContent = 'J.';
    }
    // pole biegu: prędkość pionowa (obroty starej gry piszą liczbę do `spRpm` — nadpisuje ją wysokość w `aktualizujGre`;
    // pusta pamięć tekstu biegu = kokpit nie chowa pola przy jednym biegu)
    if (this.els.spGearWrap) { this.els.spGearWrap.hidden = false; this.els.spGearWrap.textContent = ''; }
    this.cache.gearText = '';
    this.els.spMode?.remove();
    for (const t of this.telltaleEls) t.element.hidden = !['boost', 'warp'].includes(t.definition.id);
    for (const s of this.slots) if (UKRYTE_SLOTY.has(s.definition.key)) s.button.hidden = true;
    // przyciski bez akcji w nowej grze: wyszarzone i wyłączone (do trybu wskaźnika / CIC / łączności)
    for (const id of PRZYCISKI_BEZ_AKCJI) {
      const el = this.els[id];
      if (!el) continue;
      el.classList.add('bez-akcji');
      if ('disabled' in el) el.disabled = true;
      el.title = 'Jeszcze nie w nowej grze';
    }
    const hints = sh.querySelector('.key-hints');
    if (hints) hints.innerHTML = '<span><kbd>1</kbd><kbd>2</kbd>Auto / ręka</span><span><kbd>3</kbd>Salwa</span><span><kbd>4</kbd>Hexlance<b class="czas-hexlance"></b></span><span><kbd>5</kbd><kbd>6</kbd>Bomby</span><span><kbd>7</kbd>Supernova<b class="czas-supernovy"></b></span><span><kbd>8</kbd>Gungnir<b class="czas-gungnira"></b></span><span><kbd>C</kbd>+LPM Cele</span><span><kbd>X</kbd>Skan</span><span><kbd>L</kbd>Stabilizacja</span><span><kbd>Home</kbd>Do płaszczyzny</span><span><kbd>T</kbd>Namierz / zwolnij</span><span><kbd>Tab</kbd>Następny cel</span><span><kbd>H</kbd>Ukryj interfejs</span><span><kbd>P</kbd>Wydajność</span><span><kbd>Pause</kbd>Pauza</span>';
    this.hexlance = hints?.querySelector('.czas-hexlance');
    this.gungnir = hints?.querySelector('.czas-gungnira');
    this.supernova = hints?.querySelector('.czas-supernovy');
    // linia nad kopułą: kurs, kamera, części, napęd
    const linia = document.createElement('div');
    linia.className = 'gra-linia';
    this.els.cluster?.appendChild(linia);
    this.liniaGry = { el: linia, kurs: span(linia), kamera: span(linia), czesci: span(linia, 'czesci'), naped: span(linia), cele: span(linia, 'cele'), pd: span(linia, 'pd'), stab: span(linia, 'stab') };
    // wpisy startowe starej gry (Alt, łączność, CapsLock) nie dotyczą nowej gry
    this.logs.length = 0;
    this.renderFeed();
    this.log('Kokpit — dane okrętu z fizyki szkieletu. X skan · T cel · Tab następny.', 'ok');
    const skanHint = sh.querySelector('#scanPanel .panel-hint');
    if (skanHint) skanHint.innerHTML = '<kbd>T</kbd> namierz · <kbd>Tab</kbd> następny';
    return this;
  }

  /** Dane z `daneKokpitu` (wołane rzadziej niż klatka). */
  aktualizujGre(d, czasSupernovy = 0, superbron = null) {
    this.update(d.ship, d.sys, d.env);
    if (this.hexlance && this.gungnir) {
      const mars = superbron?.rodzaj === 'deimos';
      this.hexlance.parentElement.hidden = !superbron;
      this.gungnir.parentElement.hidden = !superbron || mars;
      if (this._mars !== mars) {
        this._mars = mars;
        this.hexlance.previousSibling.nodeValue = mars ? 'Deimos' : 'Hexlance';
        this.hexlance.style.color = mars ? '#ff8570' : '';
      }
      const h = Math.ceil(superbron?.deimos || superbron?.hexlance || 0), g = Math.ceil(superbron?.gungnir || 0);
      if (this._czasHexlance !== h) {
        this._czasHexlance = h; pisz(this.hexlance, h ? ` · ${h} s` : '');
      }
      if (this._czasGungnira !== g) {
        this._czasGungnira = g; pisz(this.gungnir, g ? ` · ${g} s` : '');
      }
    }
    const sekundy = Math.ceil(czasSupernovy);
    if (sekundy !== this._sekundySupernovy) {
      this._sekundySupernovy = sekundy;
      pisz(this.supernova, sekundy > 0 ? ` · ${sekundy} s` : '');
    }
    const l = this.liniaGry, o = d.linia;
    if (!l) return;
    pisz(l.kurs, o.kurs);
    pisz(l.kamera, o.kamera); l.kamera.classList.toggle('wolna', o.kamera === 'KAMERA WOLNA');
    pisz(l.czesci, o.czesci); l.czesci.hidden = !o.czesci;
    pisz(l.naped, o.naped); l.naped.hidden = !o.naped;
    pisz(l.cele, o.cele || ''); l.cele.hidden = !o.cele;
    // obrona punktowa: „PD 19/19” (żywe / wszystkie lufy CIWS), wyłączona albo w skoku — na czerwono
    pisz(l.pd, o.pd || ''); l.pd.hidden = !o.pd; l.pd.classList.toggle('pd-wyl', !!o.pdWyl);
    // stabilizacja obrotu (L) i powrót do płaszczyzny gry (Home); wyłączona — na żółto
    pisz(l.stab, o.stab || ''); l.stab.hidden = !o.stab; l.stab.classList.toggle('stab-wyl', !!o.stabWyl);
    if (this.els.spRpm && this.els.spRpm.textContent !== o.wys) this.els.spRpm.textContent = o.wys;
    if (this.els.spGearWrap && this.els.spGearWrap.textContent !== o.pion) this.els.spGearWrap.textContent = o.pion;
    // broń w ręku świeci; znaczek slotu: AUTO / RĘKA (działa i bateria), SALWA (rakiety — klawisz 3)
    for (const s of this.slots) {
      const t = s.definition.type, w = t ? d.env.weaponHud[t] : null;
      if (!w) continue;
      s.button.classList.toggle('w-reku', !!w.wReku);
      const zn = s._znak || (s._znak = s.button.querySelector('.slot-auto'));
      if (!zn) continue;
      const txt = !d.walkaJest ? '' : w.auto ? 'AUTO' : w.wReku ? 'RĘKA' : t === 'missile' ? 'SALWA' : '';
      if (s._znakTxt !== txt) { s._znakTxt = txt; zn.textContent = txt; zn.style.display = txt ? 'block' : 'none'; }
    }
  }

  selectContact(contact) {
    this.selectedContact = contact;
    this.haki.wybierz?.(contact?.entity || null);
    this.renderContacts(true);
  }

  lockCurrentTarget() {
    const e = this.target || this.selectedContact?.entity || null;
    if (!this.haki.przelaczNamiar?.(e)) this.pushAlert(e ? 'Cel poza zasięgiem namiaru' : 'Brak wybranego celu', { tone: 'warn', duration: 1.4 });
  }

  /** Lista kontaktów (skan, overview): strona z encji interfejsu (neutralny frachtowiec nie jest „WRG”). */
  getOverviewContacts() {
    const lista = super.getOverviewContacts();
    for (const c of lista) {
      const e = c.entity;
      if (!e || c.type === 'station' || c.type === 'asteroid') continue;
      c.type = e.strona === 'wrog' && !e.isWreck ? 'hostile' : (e.strona === 'gracz' || e.strona === 'sojusznik') ? 'friendly' : 'neutral';
    }
    return lista;
  }

  /** Wiersz kontaktu: neutralny ma kod NEU (stara gra znała tylko wroga, sojusznika, stację i asteroidę). */
  buildContactRow(contact, index) {
    const row = super.buildContactRow(contact, index);
    if (contact.type === 'neutral' && row.firstChild) { row.firstChild.textContent = 'NEU'; row.firstChild.className = 'tone-neutral'; }
    return row;
  }

  describeTarget(target) {
    return this.haki.opis ? this.haki.opis(target) : super.describeTarget(target);
  }

  updateTargetLive(info) {
    super.updateTargetLive(info);
    const refs = this.targetRefs;
    if (!refs) return;
    const meta = `${formatLocalDistance(info.distance)} · Δz ${znak(info.dz || 0)} j.`;
    if (refs.meta.textContent !== meta) refs.meta.textContent = meta;
  }

  buildTargetCard(target, info) {
    super.buildTargetCard(target, info);

    const hint = this.els.targetBody?.querySelector('.panel-hint');
    if (hint) hint.innerHTML = '<kbd>T</kbd> zwolnij · <kbd>Tab</kbd> następny';
  }
}

function span(root, cls = '') { const s = document.createElement('span'); if (cls) s.className = cls; root.appendChild(s); return s; }
function pisz(el, t) { if (el && el.textContent !== t) el.textContent = t; }
