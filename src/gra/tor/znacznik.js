// ZNACZNIK STACJI KOLEI W ŚWIECIE: napis przy miejscu, w którym platforma zabierze okręt, a gdy nie ma go w kadrze, strzałka przy krawędzi ekranu. Dzięki niemu gracz, który pierwszy raz
// widzi ring, od pierwszego kadru wie, gdzie jest kolej. `miejsceZnacznika` i `naEkranie` są czyste, DOM ma `utworzZnacznik`.
import { rzutNaEkran } from '../kamera.js';
import { nazwaMiejsca } from './opisKolei.js';
import { OBWODKA, PISMO, SKALA, U, arkuszBarw } from './wyglad.js';

export const ZNACZNIK = Object.freeze({
  dalej: 60000, blizej: 900,     // [m] od miejsca: dalej znacznika nie ma, a bliżej okręt już tam jest
  znak: Object.freeze({ s: 0, bok: 2000, z: 420 }), miejsce: Object.freeze({ bok: 2900, z: -300 }), rampa: Object.freeze({ bok: 0, z: 500 }),      // punkt nad znakiem stacji PORT, nad szyną wsiadania i nad stacją w kanale
  brzeg: 26, gora: .28, dol: .62  // [px, części wysokości] gdzie wolno stanąć strzałce: pod panelami w rogach i nad kokpitem
});
const Q = ZNACZNIK;

/**
 * Które miejsce pokazać → wy { jest, s, bok, z (w osiach ringu), nazwa, odl }. `k` — `torStan.kolejka`, `znak` — droga znaku stacji PORT, `m` — okręt { s, bok, z } w osiach ringu, `obwod` ringu.
 * Znacznika nie ma, gdy stacja już prowadzi okręt albo wiezie go platforma.
 */
export function miejsceZnacznika(k, znak, m, obwod, wy) {
  const N = k?.wezwanie?.najblizej; wy.jest = false; if (!N || k.faza || !Number.isFinite(N.s) || !k.wolno) return wy;
  const port = k.rodzaj === 'poklad' && Number.isFinite(znak) && N.nazwa === 'Stacja PORT', gdzie = k.rodzaj === 'rampa' ? Q.rampa : Q.miejsce;
  wy.s = N.s; wy.bok = gdzie.bok; wy.z = gdzie.z; wy.nazwa = nazwaMiejsca(N.nazwa); wy.wolno = !!k.wStrefie;
  let ds = wy.s - m.s; ds -= obwod * Math.round(ds / obwod); wy.odl = Math.sqrt(ds * ds + (wy.bok - m.bok) ** 2 + m.z * m.z);
  if (port) { wy.s = znak; wy.bok = Q.znak.bok; wy.z = Q.znak.z; }      // z daleka widać znak stacji, a nie szynę za kejami
  wy.jest = wy.odl < Q.dalej && wy.odl > Q.blizej; return wy;
}

/** Rzut punktu sceny na ekran. Poza kadrem i za kamerą znacznik staje przy lewej albo prawej krawędzi, nigdy na środku, gdzie leci okręt → wy { x, y, kraw (czy przy krawędzi), kat [rad] (kierunek strzałki) }. */
const _r = { x: 0, y: 0, glebia: 0, przed: false };
export function naEkranie(c, X, Y, Z, wy) {
  rzutNaEkran(c, X, Y, Z, _r); const W = c.viewW, H = c.viewH, x0 = Q.brzeg, x1 = W - Q.brzeg, y0 = H * Q.gora, y1 = H * Q.dol;
  if (_r.przed && _r.x > x0 && _r.x < x1 && _r.y > 60 && _r.y < y1) { wy.x = _r.x; wy.y = _r.y; wy.kraw = false; wy.kat = 0; return wy; }
  // za kamerą rzut wychodzi odbity: kierunek liczy się z osi kamery
  const dx = X - c.position.x, dy = Y - c.position.y, dz = Z - c.position.z, wPrawo = dx * c.prawo[0] + dy * c.prawo[1] + dz * c.prawo[2], wGore = dx * c.gora[0] + dy * c.gora[1] + dz * c.gora[2], kat = Math.atan2(-wGore, wPrawo);
  const cy = (y0 + y1) / 2, ux = Math.max(1e-3, Math.abs(Math.cos(kat)));
  wy.x = wPrawo > 0 ? x1 : x0; wy.y = Math.max(y0, Math.min(y1, cy + Math.sin(kat) / ux * (W / 2 - Q.brzeg))); wy.kraw = true; wy.kat = kat; return wy;
}

// W doku i na ekranach całego okna (mapa, uzbrojenie: `body[data-ekran]`) znacznik znika razem z resztą znaków w świecie.
const STYL = `#tor-znacznik{${SKALA};position:fixed;left:0;top:0;z-index:19;pointer-events:none;white-space:nowrap;color:#fff4ec;font:600 ${U(19)}/1.2 ${PISMO};font-stretch:75%;font-variant-numeric:tabular-nums;${OBWODKA};will-change:transform}
#tor-znacznik[hidden],body.bez-hud #tor-znacznik,body.na-torze #tor-znacznik,body.w-doku #tor-znacznik,body[data-ekran] #tor-znacznik{display:none}
#tor-znacznik div{position:absolute;bottom:calc(100% + ${U(24)});left:0;transform:translateX(-50%);text-align:center}
#tor-znacznik small{display:block;font-size:${U(17)};color:#d9b3a7}
#tor-znacznik svg{position:absolute;left:${U(-10)};top:${U(-22)};width:${U(20)};height:${U(20)};overflow:visible;filter:drop-shadow(0 0 ${U(1.5)} #0a0305) drop-shadow(0 0 ${U(2)} #0a0305)}
#tor-znacznik path{stroke:#ff9a3c}
#tor-znacznik.kraw div{bottom:auto;top:0;transform:translateY(-50%)}#tor-znacznik.lewa div{left:${U(20)};text-align:left}#tor-znacznik.prawa div{left:auto;right:${U(20)};text-align:right}
#tor-znacznik.kraw svg{top:${U(-10)}}`;

/** DOM znacznika. `pokaz(m, e, odl)` — miejsce, ekran i tekst odległości, null chowa. `strefa` dostaje prostokąt napisu, więc podpisy interfejsu nie wchodzą na niego. */
export function utworzZnacznik(doc, strefa = null) {
  const el = doc.createElement('div'); el.id = 'tor-znacznik'; el.hidden = true;
  el.innerHTML = `<style></style><svg viewBox="0 0 22 22" aria-hidden="true"><path d="M3 5l8 12 8-12" fill="none" stroke-width="3.6"/></svg><div><span>Szybka kolej</span><small></small></div>`;
  doc.body.appendChild(el); const barwy = arkuszBarw(el.querySelector('style'), STYL);
  const strzalka = el.querySelector('path'), pole = el.querySelector('div'), dol = el.querySelector('small'); let klasa = '', tekst = '', kat = NaN, w = 0, h = 0;
  const zero = () => { if (strefa) strefa.x0 = strefa.y0 = strefa.x1 = strefa.y1 = 0; };
  return { el, pokaz(m, e, odl) {
    if (!m) { if (!el.hidden) { el.hidden = true; zero(); } return; }
    if (el.hidden) { barwy(); el.hidden = false; w = 0; }
    const k = e.kraw ? `kraw ${e.x < 200 ? 'lewa' : 'prawa'}` : '', t = `${m.nazwa}, ${odl}`, a = e.kraw ? Math.round(e.kat * 57.3 - 90) : 0;
    if (k !== klasa) { el.className = klasa = k; w = 0; } if (t !== tekst) { dol.textContent = tekst = t; w = 0; } if (a !== kat) { kat = a; strzalka.setAttribute('transform', `rotate(${a} 11 11)`); }
    el.style.transform = `translate(${e.x.toFixed(1)}px,${e.y.toFixed(1)}px)`;
    if (!strefa) return;
    if (!w) { w = pole.offsetWidth || 0; h = pole.offsetHeight || 0; }      // rozmiar zmienia się tylko z tekstem
    const x0 = e.kraw ? (k.endsWith('lewa') ? e.x : e.x - w - 30) : e.x - w / 2, y0 = e.kraw ? e.y - h / 2 : e.y - h - 34; strefa.x0 = x0 - 6; strefa.x1 = x0 + w + (e.kraw ? 36 : 6); strefa.y0 = y0 - 6; strefa.y1 = y0 + h + 40;
  } };
}
