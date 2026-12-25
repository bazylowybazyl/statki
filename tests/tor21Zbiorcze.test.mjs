// Odcinki zbiorcze kolei i powrót do portu wobec tego, co stoi dookoła: kadłub ringu, dno kanału, modele lewego pokładu, otwory, szlaki kanału. Duża Ziemia i Planeta 21, bez karty.
// Umowa: docs/nowa-gra/KONTRAKT-lewa-strona-i-kolej.md, punkty 5, 6 i 16. Ten sam pomiar na prawdziwych trójkątach ringu zrobiono skryptem spoza repozytorium.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MODULY_LEWA, POKLAD_LEWY } from '../src/game/ringStocznia/lewa21.js';
import { korpusOrbity21, planOrbity21 } from '../src/game/ringStocznia/orbita21.js';
import { otworRampy21 } from '../src/game/ringStocznia/krawedziePrzerwy21.js';
import { planPromow21 } from '../src/game/ringStocznia/ruchPromow21.js';
import { wymiaryStoczni } from '../src/game/ringStocznia/ukladStoczni.js';
import { OBJAZD_RAMPY, objazdWyrzutni21 } from '../src/game/tor21/objazd21.js';
import { ustawPrzerwe21 } from '../src/game/tor21/przerwa21.js';
import { utworzTraseSieci21 } from '../src/game/tor21/siec21.js';
import { Z_TORU } from '../src/game/tor21/trasa21.js';
import { WYRZUT_PORT, otworyPortu21, szynaPortu } from '../src/game/tor21/tunelA21.js';

const M = wymiaryStoczni(undefined, 'C'), PROFIL = { poklad: -842, polKanalu: 1540, dno: -2700, spod: -4350 };
const RINGI = [['Ziemia', 6371000], ['Planeta 21', 5675000]].map(([nazwa, R]) => { const o = planOrbity21({ R, x: 0, y: 0 }, { x: 1.5e8, y: 9.5e6, R: 7e6 }, M).orbita; ustawPrzerwe21(o); return { nazwa, o, T: utworzTraseSieci21(o) }; });
const wWielokacie = (w, x, y) => { let c = false; for (let i = 0, j = w.length - 1; i < w.length; j = i++) { const [a, b] = w[i], [d, e] = w[j]; if ((b > y) !== (e > y) && x < (d - a) * (y - b) / (e - b) + a) c = !c; } return c; };
/** Skrajnia platformy z okrętem i kamerą, i obudowa rury [m od osi]. */
const SKRAJNIA = { bok: 1000, dol: -450, gora: 700 }, OBUDOWA = { bok: 1180, dol: -690, gora: 780 };
const rogi = (p) => [[-p.bok, p.dol], [p.bok, p.dol], [-p.bok, p.gora], [p.bok, p.gora], [0, p.gora], [-p.bok / 2, p.gora], [p.bok, 0]];

for (const { nazwa, o, T } of RINGI) {
  const S = T.siec, K = o.krok, L = S.lewa, w = {};
  const profil = korpusOrbity21(PROFIL, o.r, { ...o, przerwa: null }, 0).profil.map(([y, z]) => [y, z]);

  test(`${nazwa}: za portalem cała skrajnia i obudowa rury są w kadłubie, a pod dno kanału wchodzą dopiero głębiej niż −2800`, () => {
    for (const q of S.stacje) { let zapas = 1e9;
      for (let u = q.dane.portal[1] + 120; u < q.dl; u += 60) { q.os(u, w); const y = q.bok(u); for (const p of [SKRAJNIA, OBUDOWA]) for (const [b, h] of rogi(p)) assert.ok(wWielokacie(profil, y + b, w.z + h), `${q.id}: km ${(u / 1e3).toFixed(2)}, bok ${(y + b).toFixed(0)}, z ${(w.z + h).toFixed(0)}`); if (y - 1000 < 1674) zapas = Math.min(zapas, -2705 - w.z - SKRAJNIA.gora); }
      assert.ok(zapas > 190, `${q.id}: pod płytami dna ${zapas.toFixed(0)} m`);
    }
    for (let s = S.powrot.sMostu - S.powrot.uStopy + 10; s < T.sA; s += 900) { S.powrot.os(S.powrot.zRingu(s), w); assert.ok(Math.abs(w.z - Z_TORU) < 2 || s < S.powrot.sMostu - S.powrot.uStopy + 900); }
  });

  test(`${nazwa}: na pokładzie i w wykopie droga platformy (±550 m) omija maszty, halę, znak, keję i parkingi`, () => {
    for (const q of S.stacje) { const d = q.dane, rzeczy = [];
      for (let k = Math.floor(d.od / K) - 1; k <= Math.ceil(d.portal[1] / K); k++) L.moduly(k, (id, s, odm, zw, bok, dl) => { const m = MODULY_LEWA[id]; if (m.zestaw === 'poklad' || id === 'Pochylnia' || id === 'winda-statkow') rzeczy.push([id, s - dl / 2, s + dl / 2, m.bok[0] + bok, m.bok[1] + bok, m.z[0], m.z[1]]); });
      assert.ok(rzeczy.length > 20); let blisko = 1e9;
      for (let u = d.slot0 - 945; u < d.wykop[1]; u += 40) { q.os(u, w); for (const [id, a, b, y0, y1, z0, z1] of rzeczy) { if (u < a || u > b || z0 > w.z + 650 || z1 < w.z - 838) continue; const y = q.bok(u), odl = Math.max(y0 - y, y - y1); blisko = Math.min(blisko, odl); assert.ok(odl >= 550, `${q.id}: ${id} ${odl.toFixed(0)} m od osi na km ${(u / 1e3).toFixed(2)}`); } }
      assert.ok(blisko < 700, 'coś przy szynie stoi, więc pomiar działa'); assert.equal(q.bok(d.slot0), POKLAD_LEWY.szyna); q.os(d.slot0, w); assert.ok(Math.abs(w.z) < .05 && Math.abs(w.kat) < 1e-4);
      // od miejsca wsiadania do szczytu jest płasko pod całą platformą
      for (const s of [d.slot0, d.slot1]) for (const e of [-985, 905]) { q.os(s + e, w); assert.ok(w.z > -12, `${q.id}: koniec platformy Aquili nad szyną o ${(-w.z).toFixed(0)} m`); }
    }
  });

  test(`${nazwa}: rampa portu to odbita rampa z miasta B, a jej otwory w dnie mieszczą skrajnię`, () => {
    const P = S.powrot, dl = T.sKorony - T.sRampy, a = {}; for (let x = 0; x < dl; x += 50) { T.os(T.sKorony - x, a); P.os(P.zRingu(WYRZUT_PORT.korona + x), w); assert.ok(Math.abs(a.z - w.z) < 1e-6 && Math.abs(a.kat - w.kat) < 1e-9, `${x} m od Korony`); }
    const rampaB = otworRampy21(o), [r, pustych] = otworyPortu21(rampaB, T.sKorony); assert.ok(Math.abs(r.do - r.od - rampaB.do + rampaB.od) < 1e-6); if (nazwa === 'Ziemia') { assert.ok(Math.abs(r.od - 31340) < 15 && Math.abs(r.do - 36660) < 15, `${r.od} … ${r.do}`); assert.ok(Math.abs(pustych.od - 18470) < 30 && Math.abs(pustych.do - 20440) < 30, `${pustych.od} … ${pustych.do}`); }
    assert.ok(pustych.od > 17970, 'dalej w stronę R01 dno należy do modelu portu');
    for (let s = 12000; s < 39000; s += 20) { const z = szynaPortu(s, dl), h = (szynaPortu(s + 5, dl) - szynaPortu(s - 5, dl)) / 10, c = 1 / Math.sqrt(1 + h * h), gora = s > WYRZUT_PORT.korona ? SKRAJNIA.gora : 60; for (const [d, x] of [[-450, s + 450 * h * c], [gora, s - gora * h * c]]) { const zz = z + d * c; if (zz > -2705 && zz < -2631) assert.ok([r, pustych].some((q) => x > q.od && x < q.do), `przez dno na km ${(x / 1e3).toFixed(2)}`); } }
  });

  test(`${nazwa}: szlaki kanału przechodzą nad rampą portu, pod sklepieniami R01 i hali C, a bez tunelu lecą jak dotąd`, () => {
    const q = { ...o, tunelA: true }, wy = {}, P = S.powrot, dl = T.sKorony - T.sRampy, szlaki = [...planPromow21(o).map((l) => [l.bok, l.z, 40]), [705, -1110, 75], [-705, -1110, 75]]; let najwyzej = 0;
    for (const [bok, z, pol] of szlaki) { let bylo = null;
      for (let s = 5000; s < 60000; s += 50) {
        assert.equal(objazdWyrzutni21(q, s, bok, wy), true); const h = z + wy.gora; assert.ok(wy.bok === 0 && wy.kurs === 0); if (bylo !== null) assert.ok(Math.abs(wy.gora - bylo) < 22, 'szlak wznosi się łagodnie'); bylo = wy.gora; najwyzej = Math.max(najwyzej, h);
        // nad skrajnią okrętu na rampie, a za Koroną nad pustą platformą i nad okrętem, który odlatuje kanałem
        if (s > WYRZUT_PORT.korona - 400 && s < WYRZUT_PORT.korona + dl) { P.os(P.zRingu(s), w); assert.ok(h - pol > w.z + SKRAJNIA.gora || h + pol < w.z - 840, `bok ${bok}, km ${(s / 1e3).toFixed(1)}: statek na ${h.toFixed(0)}, szyna ${w.z.toFixed(0)}`); } else if (s > 11000 && s < WYRZUT_PORT.korona) { const r = szynaPortu(s, dl); assert.ok(h - pol > r + 100 || h + pol < r - 840, `za Koroną, bok ${bok}, km ${(s / 1e3).toFixed(1)}: ${h.toFixed(0)}, szyna ${r.toFixed(0)}`); }
        if (s < 14900 || s > 39900) assert.ok(h + pol < 1100, `km ${(s / 1e3).toFixed(1)}: pod sklepieniem ${h.toFixed(0)}`); if (s < OBJAZD_RAMPY.od || s > OBJAZD_RAMPY.do) assert.equal(wy.gora, 0);
        objazdWyrzutni21(o, s, bok, wy); assert.equal(wy.gora, 0);
      }
      const a = {}, b = {}; for (let s = 260000; s < 305000; s += 500) assert.deepEqual([objazdWyrzutni21(q, s, bok, a), a], [objazdWyrzutni21(o, s, bok, b), b], 'objazd wyrzutni przy Bramie bez zmian');
    }
    assert.ok(najwyzej > 800 && najwyzej < 1100);
  });
}
