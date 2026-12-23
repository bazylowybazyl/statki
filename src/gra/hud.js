// ============================================================
// NOWA GRA — MAŁY HUD W DOM (krok 1): prędkość, kurs, wysokość nad płaszczyzną, prędkość pionowa, kl/s, stan
// (broń, kamera, kukły, pauza), jedna linia ściągi klawiszy. Kokpit — krok 4 planu.
// `odczytHud` jest czysty (test), `utworzHud` pisze do elementów strony najwyżej co `odstepMs`.
// ============================================================
import { kursNawigacyjny, yawZMacierzy } from './uklad.js';
import { sciagaKlawiszy } from './akcje.js';
import { gestoscPowietrza } from '../game/planeta21/uklad.js';

const NAZWY_BRONI = { lekka: 'Tempest (lekka)', ciezka: 'Yamato L (ciężka)', rakieta: 'rakieta' };

/** Liczby HUD z ramy obrazu gracza (rama.R — obrót, wysokość z rama.pos[2]) i prędkości ciała. */
export function odczytHud(rama, vel, zPlaszczyzny = 0, lot = null) {
  if (lot) return {
    v: Math.round(lot.predkosc ?? lot.v), kurs: Math.round(kursNawigacyjny(lot.kurs)) % 360,
    z: Math.round(lot.gaz ? lot.h : lot.nad), vz: Math.round(lot.vz)
  };
  const vxy = Math.sqrt(vel.x * vel.x + vel.y * vel.y);
  return {
    v: Math.round(vxy),
    kurs: Math.round(kursNawigacyjny(yawZMacierzy(rama.R))) % 360,
    z: Math.round(rama.pos[2] - zPlaszczyzny),
    vz: Math.round(vel.z)
  };
}

/** Linia HUD wlotu w atmosferę ciała (`wlotWCialo`) albo '' (lądowanie — w budowie). */
export function tekstWlotu(wlot) {
  if (wlot?.id === 'planeta21') return 'Planeta 21 — atmosfera';
  if (wlot?.ladowanie) return wlot.nazwa + (gestoscPowietrza(wlot) > 0 ? ' — atmosfera' : ' — strefa lądowania');
  return wlot ? `${wlot.nazwa}: wejście w atmosferę — lądowanie w budowie` : '';
}

const znak = (v) => (v > 0 ? `+${v}` : v < 0 ? `−${-v}` : '0');

export function utworzHud(doc, odstepMs = 100) {
  const $ = (id) => doc.getElementById(id);
  const el = { v: $('hud-v'), kurs: $('hud-kurs'), z: $('hud-z'), vz: $('hud-vz'), fps: $('hud-fps'), stan: $('hud-stan'), sciaga: $('hud-sciaga'), wlot: $('hud-wlot') };
  if (el.sciaga) el.sciaga.textContent = sciagaKlawiszy();
  let ost = -1e9;
  const pisz = (e, t) => { if (e && e.textContent !== t) e.textContent = t; };
  return {
    /** Co klatkę: odczyt (`odczytHud`), kl/s, stan. */
    aktualizuj(teraz, o, fps, stan) {
      if (teraz - ost < odstepMs) return;
      ost = teraz;
      if (o) { pisz(el.v, String(o.v)); pisz(el.kurs, String(o.kurs).padStart(3, '0')); pisz(el.z, znak(o.z)); pisz(el.vz, znak(o.vz)); }
      pisz(el.fps, String(Math.round(fps)));
      if (el.wlot) {
        const t = tekstWlotu(stan.wlot);
        pisz(el.wlot, t); if (el.wlot.hidden !== !t) el.wlot.hidden = !t;
      }
      pisz(el.stan, `broń: ${NAZWY_BRONI[stan.bron] || stan.bron} · kamera: ${stan.kamera === 'wolna' ? 'wolna (Alt — zablokuj)' : stan.kamera === 'powrot' ? 'wraca do zablokowanej' : 'zablokowana (Alt — wolna)'} · kukły: ${stan.kukly === 'wraki' ? 'wraki' : 'działające'}${stan.pauza ? ' · PAUZA' : ''}${stan.dodatki ? ` · ${stan.dodatki}` : ''}`);
    }
  };
}
