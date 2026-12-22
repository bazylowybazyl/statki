// dema/hologram-okretu/kokpit.js — kokpit gry bez łuków (`src/gra/interfejs/kokpitHologram.js`) i jeden styl odczytów tylko dla
// dema: 'maly' — same liczby bez podpisów przy hologramie obok kursora (wariant „przy celowniku”).
import { KokpitHologramu } from '../../src/gra/interfejs/kokpitHologram.js';

const CSS_DEMA = `
  .holo-odczyty.maly .vital-readout small { display: none; }
  .holo-odczyty.maly .vital-readout b { font-size: var(--fs-m); }
  .holo-odczyty.maly .vital-readout.hp b { color: #ff9a9e; }
  .holo-odczyty.maly .vital-readout.shield b { color: #9cc2ff; }
`;

export class KokpitDema extends KokpitHologramu {
  init() {
    super.init();
    const st = document.createElement('style');
    st.textContent = CSS_DEMA;
    this.shadow.appendChild(st);
    return this;
  }

  /** `styl` — 'barki' | 'obok' | 'maly'. */
  ustawOdczyty(styl) {
    super.ustawOdczyty(styl);
    this.odczyty.classList.toggle('maly', styl === 'maly');
  }
}
