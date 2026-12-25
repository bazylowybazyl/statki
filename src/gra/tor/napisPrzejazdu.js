// NAPIS PRZEJAZDU U GÓRY EKRANU (DOM): dokąd jedzie platforma i za ile tam będzie, pod spodem miejsce z prędkością i klawisze. Treść daje `opisJazdy` (`stanToru.js`).
import { KLAWISZ, OBWODKA, PISMO, SKALA, U, arkuszBarw } from './wyglad.js';

const STYL = `
#tor-napis{${SKALA};position:fixed;left:50%;top:max(38px,${U(38)});transform:translateX(-50%);z-index:20;pointer-events:none;text-align:center;white-space:nowrap;color:#fff4ec;font:600 ${U(18)}/1.3 ${PISMO};font-stretch:75%;font-variant-numeric:tabular-nums;${OBWODKA}}
#tor-napis[hidden],body.bez-hud #tor-napis,body.na-torze #naped-panel{display:none}
#tor-napis .dokad{font-size:${U(32)};line-height:1.15}
#tor-napis .dokad b{margin-left:.35em;font-weight:600;color:#ff9a3c}#tor-napis .dokad b:empty{display:none}
#tor-napis .gdzie{color:#d9b3a7}
#tor-napis .klawisze{display:flex;justify-content:center;gap:${U(26)};margin-top:${U(8)};font-size:${U(17)}}#tor-napis .klawisze:empty{display:none}
#tor-napis kbd{${KLAWISZ(24)}}`;

/** Zwraca { el, ustaw(w) }: `w` — wynik `opisJazdy`, bez `dokad` napis znika. Przepisuje DOM tylko po zmianie treści. */
export function utworzNapisPrzejazdu(doc) {
  const el = doc.createElement('div'); el.id = 'tor-napis'; el.hidden = true;
  el.innerHTML = '<style></style><div class="dokad"><span></span><b></b></div><div class="gdzie"></div><div class="klawisze"></div>'; doc.body.appendChild(el);
  const barwy = arkuszBarw(el.querySelector('style'), STYL), dokad = el.querySelector('.dokad span'), czas = el.querySelector('.dokad b'), gdzie = el.querySelector('.gdzie'), klawisze = el.querySelector('.klawisze'); let guziki = null;
  const pisz = (e, t) => { if (e.textContent !== t) e.textContent = t; };
  return { el, ustaw(w) {
    if (el.hidden !== !w.dokad) el.hidden = !w.dokad; if (!w.dokad) return;
    barwy(); pisz(dokad, w.dokad); pisz(czas, w.czas); pisz(gdzie, w.gdzie); if (guziki === w.klawisze) return; guziki = w.klawisze;
    klawisze.replaceChildren(...w.guziki.map(([k, t]) => { const s = doc.createElement('span'), kbd = doc.createElement('kbd'); kbd.textContent = k; s.append(kbd, t); return s; }));
  } };
}
