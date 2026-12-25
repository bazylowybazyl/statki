// MARS — wykaz znaków: prawdziwy kadr z podpisanymi znakami, a na dole ta sama strona w każdej postaci: w świecie, na radarze i na mapie.
import { B, BARWA, K, grot, klocki, klucz, kroj, namiar, skalaUI, skos, tekst, znak } from './mars-rys.js';
import { swiat } from './mars-swiat.js';

const STR = [['wrog', 'WRÓG', 'romb z białym rdzeniem'], ['swoj', 'SWÓJ', 'dwa łuki i kropka'], ['neutralny', 'NEUTRALNY', 'kwadrat']];
const NAZWA = { wrog: 'Wróg', swoj: 'Swój', neutralny: 'Neutralny' };
const POSTACI = [['blisko', (g, s) => znak(g, s, 0, 0, 14)], ['daleko', (g, s) => znak(g, s, 0, 0, 8.5)], ['namierzony', (g, s) => namiar(g, s, { x0: -16, x1: 16, y0: -9, y1: 9 }, .5)], ['uszkodzony', (g, s) => { znak(g, s, 0, -3, 13, { uszk: true }); klocki(g, -15, 18, 30, 5, .31, 4, B.plomien, { obw: 1.4 }); }],
  ['poza kadrem', (g, s) => grot(g, s, -5, 0, 0, 1.1)], ['myśliwce', (g, s) => klucz(g, s, 0, 0, 5.4, -.3)],
  ['na radarze', (g, s) => { g.fillStyle = '#0d0507'; g.strokeStyle = 'rgba(255,240,230,.5)'; g.lineWidth = 1.4; g.beginPath(); g.ellipse(0, 10, 28, 10.5, 0, 0, 7); g.fill(); g.stroke(); g.strokeStyle = BARWA[s]; g.lineWidth = 1.8; g.beginPath(); g.moveTo(0, 10); g.lineTo(0, -10); g.moveTo(-4, 10); g.lineTo(4, 10); g.stroke(); znak(g, s, 0, -12, 7); }],
  ['na mapie', (g, s) => { g.strokeStyle = '#a02239'; g.lineWidth = 1.4; g.beginPath(); g.ellipse(0, 30, 44, 30, 0, 3.7, 5.72); g.stroke(); znak(g, s, -7, 0, 9); tekst(g, '3', 8, 5.5, 16, { waga: 600 }); }]];

export function oznaczenia({ korzen, S, P }) {
  korzen.innerHTML = '<canvas></canvas>'; const c = korzen.querySelector('canvas'), W = swiat(S, P), PAS = 286, DOL = 24;   // DOL — wolny margines pod treścią
  const opis = (o, gdzie) => `${NAZWA[o.strona]}${gdzie === 'cel' ? ', namierzony' : gdzie === 'poza' ? ', poza kadrem' : gdzie === 'daleko' ? ', daleko' : ''}${o.kadlub < .4 ? ', uszkodzony' : ''}`;
  return {
    odswiez() {},
    klatka(dt) {
      const u = P.u, s = skalaUI(P), g = P.plotno(c, P.W, P.H); W.krok(dt); W.rysuj(g, { hud: (PAS + 14) * s, opis });
      // rzeczy, których kadr nie nazywa sam: myśliwce obu stron i wrak
      const podpis = (x, y, a, b) => { tekst(g, a, x, y, 15 * u, { waga: 600, obw: 3 * u }); tekst(g, b, x, y + 18 * u, 15 * u, { barwa: B.plomien, obw: 3 * u }); };
      for (const [kx, ky, f] of this.dodatki()) { const p = P.naEkran(kx, ky); f(p, podpis, u, g); }
      g.save(); g.translate(P.W / 2, P.H); g.scale(s, s); let x = -936;
      for (const [st, nazwa, ksz] of STR) {
        const w = 521, h = PAS; const f = g.createLinearGradient(0, -h, 0, 0); f.addColorStop(0, 'rgba(66,10,22,.96)'); f.addColorStop(1, 'rgba(18,5,9,.98)'); g.fillStyle = f; skos(g, x, -h, w, h); g.fill(); g.fillStyle = BARWA[st]; skos(g, x + K * (h - 5), -h, w, 5); g.fill();
        znak(g, st, x + K * 230 + 48, -206 - DOL, 25); const t = x + K * 230 + 96; kroj(g, nazwa, t, -201 - DOL, 26, { barwa: '#fff' }); tekst(g, ksz, t, -174 - DOL, 17, { barwa: '#f0cabc' });
        POSTACI.forEach(([n, r], i) => { const rz = i > 3, X = x + (rz ? 21 : 45) + 62 + (i % 4) * 124, Y = (rz ? -56 : -134) - DOL; g.save(); g.translate(X, Y); r(g, st); g.restore(); tekst(g, n, X, Y + 40, 15.5, { barwa: B.kosc, os: 'center' }); });
        x += w + 8;
      }
      const w = 199, h = PAS; g.fillStyle = 'rgba(28,8,14,.96)'; skos(g, x, -h, w, h); g.fill(); g.fillStyle = B.wrak; skos(g, x + K * (h - 5), -h, w, 5); g.fill(); znak(g, 'wrak', x + K * 230 + 38, -206 - DOL, 17); kroj(g, 'WRAK', x + K * 230 + 70, -199 - DOL, 21, { barwa: '#fff' }); tekst(g, 'złamany krzyż', x + K * 230 + 70, -174 - DOL, 16, { barwa: '#f0cabc' });
      for (const [i, r] of [[3, () => { znak(g, 'wrak', 0, 0, 11); klocki(g, -14, 18, 28, 5, .08, 4, B.plomien, { obw: 1.4 }); }], [6, (n) => POSTACI[n][1](g, 'wrak')]]) { const rz = i > 3, X = x + w / 2 + (rz ? 21 : 45), Y = (rz ? -56 : -134) - DOL; g.save(); g.translate(X, Y); r(i); g.restore(); tekst(g, rz ? 'na radarze' : 'w kadrze', X, Y + 40, 15.5, { barwa: B.kosc, os: 'center' }); } g.restore();
    },
    dodatki() {
      const M = S.id === 'mars' && !P.jasne; return [
        [M ? 3240 : 3300, M ? 790 : 860, (p, t, u, g) => { klucz(g, 'wrog', p.x, p.y, 7 * u, 2.9); t(p.x + 24 * u, p.y - 2 * u, 'Myśliwce 5', 'Wróg'); }],
        [M ? 1800 : 1900, M ? 560 : 700, (p, t, u, g) => { klucz(g, 'swoj', p.x, p.y, 7 * u, -.3); t(p.x + 24 * u, p.y - 2 * u, 'Myśliwce 6', 'Swój'); }],
        [M ? 2980 : 2960, M ? 250 : 260, (p, t, u, g) => { znak(g, 'wrak', p.x, p.y, 10 * u); t(p.x + 20 * u, p.y - 2 * u, 'Wrak', '6,1 km'); }]];
    }
  };
}
