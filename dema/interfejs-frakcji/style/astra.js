// Trzy coraz krótsze ostrza nawiązują do białych płyt kadłuba Aquili.
// W locie ich profil wyznacza skraj przyciemnionego szkła i wyróżnia broń w ręce.
// W menu te same białe płaszczyzny niosą tytuły i prowadzą wzrok do głównych poleceń.
import { cssWalka, walka } from './astra-walka.js';
import { miary } from './astra-rys.js';
import { cssMenu } from './astra-menu.js';
import { cssMapa, mapa } from './astra-mapa.js';
import { cssWezwania, wezwania } from './astra-wezwania.js';
import { cssDok, uzbrojenie } from './astra-dok.js';
import { oznaczenia } from './astra-oznaczenia.js';

const widoki = { walka, mapa, wezwania, uzbrojenie, oznaczenia };
const css = miary(`
.korzen{font:500 16u/1.3 "Segoe UI",system-ui,sans-serif;font-variant-numeric:tabular-nums;color:#f8faff;
 --zloty:#ffda8b;--lod:#9fefff;--mgla:#b3cbde;--atrament:#071425;--szklo:#091b30f7;--linia:#b9daef35}
.ekran{position:absolute;inset:0;font-size:16u}
.walka,.oznaczenia{--u:var(--hud)}
canvas{display:block;position:absolute;pointer-events:none}
button{transition:color .16s,background-color .16s,transform .16s,opacity .16s;touch-action:manipulation}
button:focus-visible{outline:2u solid var(--lod);outline-offset:-2u}
button:disabled{cursor:default}
img{pointer-events:none;-webkit-user-drag:none}
${cssWalka}${cssMenu}${cssMapa}${cssWezwania}${cssDok}`);

export default {
  id:'astra', zestaw:'terra-nova', nazwa:'Terra Nova · Astra', css,
  zbuduj({ korzen, S, P }) {
    let ekran, widok;
    const kontekst = { S, P, korzen };
    for (const typ of ['click','pointerdown','pointermove','pointerup','pointercancel','pointerleave','wheel']) {
      korzen.addEventListener(typ, e => {
        const przycisk = e.target.closest('button');
        if (przycisk?.disabled) return;
        if (typ === 'click') {
          przycisk?.blur();
          const d = przycisk?.dataset;
          if (d?.akcja) {
            const arg = d.nr == null ? d.id : Number(d.nr);
            S.akcja(d.akcja, arg, d.krok == null ? d.opcja : Number(d.krok));
            return;
          }
        }
        widok?.[typ]?.(e, przycisk);
      }, { passive:typ !== 'wheel' });
    }
    return {
      odswiez() {
        kontekst.u = Math.min(P.u, (P.x1 - P.x0) / 1920);
        korzen.style.setProperty('--hud', `${kontekst.u}px`);
        if (ekran !== S.ekran) {
          ekran = S.ekran;
          korzen.innerHTML = `<div class="ekran ${ekran}"></div>`;
          widok = (widoki[ekran] || walka)(kontekst, korzen.firstElementChild);
        }
        widok.odswiez();
      },
      klatka(dt) { widok.klatka(dt); }
    };
  }
};
