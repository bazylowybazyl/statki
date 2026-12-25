// ZŁOMIARZE — interfejs poskładany z cudzych okrętów. Trzy głosy: FARBA z szablonu mówi, co można zrobić (klawisze, nazwy), SZKŁO bursztynowe
// mówi, ile (liczby na żywo), MARKER na taśmie dopisuje to, co wie załoga. Każdy postęp to ścieg spawu z żarem na czole.
import { walka, cssWalka } from './zlomiarze-walka.js';
import { cssPanele } from './zlomiarze-panele.js';
import { mapa, cssMapa } from './zlomiarze-mapa.js';
import { wezwania, cssWezwania } from './zlomiarze-wezwania.js';
import { uzbrojenie, cssUzbrojenie } from './zlomiarze-uzbrojenie.js';
import { oznaczenia, cssOznaczenia } from './zlomiarze-oznaczenia.js';
import { wczytaj } from './zlomiarze-blacha.js';
import { obraz } from '../dane.js';

const EKRANY = { walka, mapa, wezwania, uzbrojenie, oznaczenia };
export default {
  id: 'zlomiarze', nazwa: 'Złomiarze',
  css: `.ekran{position:absolute;inset:0;font:calc(14*var(--u))/1.3 "Lucida Console",Consolas,monospace;color:#f3e8d2;animation:wejscie .2s ease-out}
@keyframes wejscie{from{opacity:0}}
.kr{overflow:visible;display:inline-block;vertical-align:baseline}
${cssWalka}${cssPanele}${cssMapa}${cssWezwania}${cssUzbrojenie}${cssOznaczenia}`,
  zbuduj({ korzen, S, P }) {
    wczytaj(obraz(`${S.gracz.plik}-gora`)); let id = null, ekran = null, rozmiar = '';
    const otworz = () => { if (id === S.ekran) return; id = S.ekran; ekran?.el.remove(); ekran?.koniec?.(); ekran = EKRANY[id]({ korzen, S, P }); };
    const liczba = (v) => (v === undefined ? undefined : +v);
    korzen.addEventListener('click', (e) => { const b = e.target.closest('[data-a]'); if (b) S.akcja(b.dataset.a, b.dataset.s ?? liczba(b.dataset.n), b.dataset.t ?? liczba(b.dataset.m)); else ekran?.klik?.(e); });
    korzen.addEventListener('pointermove', (e) => ekran?.ruch?.(e)); korzen.addEventListener('pointerdown', (e) => ekran?.wdol?.(e)); korzen.addEventListener('pointerup', (e) => ekran?.wgore?.(e));
    korzen.addEventListener('wheel', (e) => { ekran?.kolko?.(e); }, { passive: true });
    return { odswiez() { otworz(); ekran.odswiez(); const r = `${P.W}|${P.H}|${id}`; if (r !== rozmiar) { rozmiar = r; ekran.klatka(0); } }, klatka(dt) { otworz(); ekran.klatka(dt); } };
  }
};
