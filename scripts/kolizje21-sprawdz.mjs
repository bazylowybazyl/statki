#!/usr/bin/env node
// SPRAWDZENIE KOLIZJI RINGU W NODE, bez karty: pole wobec tego, co naprawdę rysuje gra, w obie strony, i przekroje do obejrzenia.
//   node scripts/kolizje21-sprawdz.mjs miasto [--planeta=ziemia|p21] [--przerwa] [--palma] [--dworce] [--obrazy=.tmp/kolizje/miasto]
import fs from 'node:fs';
import path from 'node:path';
import { gunzipSync } from 'node:zlib';
import { obrazRingu, uklad21 } from './kolizje21/obraz.mjs';
import { porownaj } from './kolizje21/porownaj.mjs';
import { przekroj } from './ring21-bryly/przekroj.mjs';
import { WYNIK } from './kolizje21-miasto.mjs';
import { odczytajMiasto21, utworzMiasto21 } from '../src/game/ringStocznia/bryly21/miasto21.js';
import { rozwiniecie21 } from '../src/game/ringStocznia/dzielnice21.js';

export const plikPola = (n) => new Uint8Array(gunzipSync(fs.readFileSync(path.join(WYNIK, n))));
const arg = process.argv.slice(2), opcja = (n, d) => { const a = arg.find((q) => q === '--' + n || q.startsWith(`--${n}=`)); return a ? a.split('=')[1] ?? true : d; };
const kat = opcja('obrazy', '.tmp/kolizje/miasto'), planeta = { ziemia: 'Ziemia', p21: 'Planeta 21' }[opcja('planeta', 'ziemia')], ustaw = { przerwa: !!opcja('przerwa', false), miastoB: !!opcja('palma', false), dworce: !!opcja('dworce', false) };

if (arg.includes('miasto')) {
  const U = uklad21(planeta, ustaw), o = U.droga.orbita, u = rozwiniecie21(o), O = await obrazRingu(U), pole = utworzMiasto21({ orbita: o, montaz: U.droga.montaz, dane: odczytajMiasto21(plikPola('miasto21.bin')) }), Z = u.zespol, K = o.krok;
  const miejsca = [['ulice', 40 * K + 300, -5000, -250, 700], ['bulwar i Korona', Z * 2 + 900, -10900, 8800, 900], ['dach', Z * 2 + 3500, -15000, 8700, 600], ['ściana', Z * 2 + 1500, -13200, 4500, 700], ['okap od spodu', Z * 2 + 700, -11800, 8000, 800], ['łuk', Z * 2 + 2500, -12300, 300, 700], ['taras w połowie', Z * 2 + 20000, -14000, 1500, 900], ['pasaż techniczny', Z * 2 + 1000, -12500, 1900, 900], ['port R01', 3000, -6300, -300, 800], ['oranżerie', 60 * K, -1950, -380, 500],
    ...(o.przerwa ? [['koniec miasta A', o.przerwa.od * K - 200, -5000, -300, 700], ['początek miasta B', o.przerwa.do * K + 900, -5000, -300, 700]] : []), ...(o.miastoB ? [['przy Palma Nova', o.miastoB.uklad.s0 - 1500, -6000, -300, 800], ['strop nad Palma Nova', o.miastoB.uklad.s0 + 2000, -11500, 8300, 700]] : [])];
  for (const [nazwa, luk, bok, z, r] of miejsca) {
    const { t, nazwy } = O.trojkaty(luk, bok, z, r), f = (a, b, c) => pole.odstep(a, b, c, null), w = porownaj({ odstep: f, t, nazwy, srodek: [luk, bok, z], r, pomin: (a, b, c) => c < -842 || (Math.abs(b + 6060) < 4 && c < -420) || (o.przerwa && Math.abs(a - o.przerwa.od * K) < 3) });
    console.log(`\n${nazwa} (${t.length / 9} trójkątów)\n  widać:     `, JSON.stringify(w.widac), '\n  nie widać: ', JSON.stringify(w.niewidac), '\n  zawyża:    ', JSON.stringify(w.zawyza));
    if (kat !== 'nie') { const T = Float32Array.from(t), pl = nazwa.replace(/[^a-zA-Z0-9]+/g, '-'); przekroj(`${kat}/${pl}-x.png`, f, { os: 0, c: luk, okno: [bok - r, bok + r, z - r, z + r], trojkaty: T, szer: 1100 }); przekroj(`${kat}/${pl}-z.png`, f, { os: 2, c: z, okno: [luk - r, luk + r, bok - r, bok + r], trojkaty: T, szer: 1100 }); }
  }
}

if (arg.includes('tor')) {
  const { ukladRingu } = await import('./ring21-bryly/uklady.mjs'), { utworzTor21 } = await import('../src/game/ringStocznia/bryly21/tor21.js'), { odczytajCegly } = await import('../src/game/ringStocznia/bryly21/cegly21.js'), { czesciObrazu, trojkatyToru } = await import('./kolizje21/obrazToru.mjs'), { utworzTrase21, S_OBWODU } = await import('../src/game/tor21/trasa21.js');
  const o = ukladRingu(planeta, { przerwa: true }).droga.orbita, trasa = utworzTrase21(o, { rozjazdy: !opcja('bez-rozjazdow', false) }), pole = utworzTor21({ orbita: o, dane: odczytajCegly(plikPola('tor21.bin')), trasa }), czesci = czesciObrazu(trasa), K = o.krok, tylko = opcja('tylko');
  console.log('części w polu', pole.lista.length, 'w obrazie', czesci.length);
  const naO = (u) => { const w = trasa.poza(S_OBWODU + u, 0, 0, {}), kat = Math.atan2(w.y, w.x); let d = o.kat - kat; d -= 2 * Math.PI * Math.round((d - 480 * K / o.r) / (2 * Math.PI)); return [d * o.r, Math.hypot(w.x, w.y) - o.r, w.z]; }, O = trasa.obwod;
  const miejsca = [['Brama - łuk', 160 * K, 0, 0, 1800], ['Brama - pasy boczne', 160 * K + 300, 1550, -3500, 900], ['wyrzutnia', 158.5 * K, 0, -200, 1300], ['zejście', 172.4 * K, 900, -1700, 1500], ['Grzbiet', 214.5 * K, 0, -3400, 1500], ['Struna', 532.4 * K, 0, -3400, 1500], ['pas fabryczny', 450.5 * K, 0, -3500, 1500], ['kotwica', 239.5 * K, 0, -3000, 1500], ['Akwedukt', 800.2 * K, 0, -3900, 1500], ['Klif', 858 * K - 800, 0, -3300, 1500], ['wieża Klifu', 858 * K, -13000, 9000, 1500], ['tunel', 900.5 * K, 0, -3600, 1300], ['nawa', 985.5 * K, 0, -3500, 1300], ['rampa', trasa.sRampy + 9000, 0, -1200, 1300], ['zjazd pustych', trasa.sKorony + 3000, 0, -900, 1200], ['klapa kolejki', 153.8 * K, 0, -2700, 1100],
    ...(O ? [['łuk obwodu', ...naO(120000), 1300], ['łuk przy zwrotnicy', ...naO(60000), 1300], ['zjazd do miasta A', ...naO(O.koniec - 20000), 1300], ['łącznica', 452.5 * K, -9450, -3600, 1500]] : [])];
  for (const [nazwa, luk, bok, z, r] of miejsca) {
    if (tylko && !nazwa.includes(tylko)) continue; const { t, nazwy } = await trojkatyToru(trasa, czesci, luk, bok, z, r), f = (a, b, c) => pole.odstep(a, b, c, null), w = porownaj({ odstep: f, t, nazwy, srodek: [luk, bok, z], r });
    console.log(`\n${nazwa} (${t.length / 9} trójkątów)\n  widać:     `, JSON.stringify(w.widac), '\n  nie widać: ', JSON.stringify(w.niewidac), '\n  zawyża:    ', JSON.stringify(w.zawyza));
    if (kat !== 'nie') { const T = Float32Array.from(t, (v, i) => (i % 3 ? v : v - luk)), g = (a, b, c) => f(a + luk, b, c), pl = nazwa.replace(/[^a-zA-Z0-9]+/g, '-'); przekroj(`${kat}/tor-${pl}-x.png`, g, { os: 0, c: 0, okno: [bok - r, bok + r, z - r, z + r], trojkaty: T, szer: 1100 }); przekroj(`${kat}/tor-${pl}-z.png`, g, { os: 2, c: z, okno: [-r, r, bok - r, bok + r], trojkaty: T, szer: 1100 }); przekroj(`${kat}/tor-${pl}-y.png`, g, { os: 1, c: bok, okno: [-r, r, z - r, z + r], trojkaty: T, szer: 1100 }); }
  }
}

if (arg.includes('dworce')) {
  const { ukladRingu } = await import('./ring21-bryly/uklady.mjs'), { utworzDworce21 } = await import('../src/game/ringStocznia/bryly21/dworce21.js'), { odczytajCegly } = await import('../src/game/ringStocznia/bryly21/cegly21.js'), { bryly21, wezel21 } = await import('../src/game/dworzec21/bryly21.js'), { dworce21 } = await import('../src/game/dworzec21/miejsca21.js'), { siatkiGlb, razem } = await import('./kolizje21-miasto.mjs');
  const o = ukladRingu(planeta, { przerwa: true }).droga.orbita, L = dworce21(o), pole = utworzDworce21({ orbita: o, dane: odczytajCegly(plikPola('dworce21.bin')), dworce: L }), pamiec = new Map();
  // te same wzory co `modul(…)` w src/3d/dworzec21/dworzec21.js
  const trojkaty = async (luk, bok, z, r) => {
    const t = [], nazwy = [], w = new Float64Array(9); for (const d of L) { const m = d.rodzaj === 'miejski', R = o.r + (m ? d.bok : 0); for (const b of [...bryly21(d).map((q) => ({ ...q, R, z: m ? d.z : 0 })), ...wezel21(d, o).map((q) => ({ ...q, R: o.r }))]) {
      if (Math.abs(b.s - luk) > r + 1400 || /meble$/.test(b.czesc)) continue; if (!pamiec.has(b.czesc)) { const S = await siatkiGlb(`assets/terra-nova/dworzec21/${b.czesc}.glb`); pamiec.set(b.czesc, razem([S.poziom0, S.szklo0, S.tablice].filter(Boolean))); }
      const g = pamiec.get(b.czesc), q = o.kat - b.s / o.r, kat = q - Math.PI / 2 + (b.brzeg < 0 ? Math.PI : 0), c = Math.cos(kat), s = Math.sin(kat), X = b.R * Math.cos(q), Y = b.R * Math.sin(q);
      for (let i = 0; i < g.idx.length; i += 3) { let bl = 1e18, duzy = 0; for (let k = 0; k < 3; k++) { const v = g.idx[i + k] * 3, x = X + g.pos[v] * c - g.pos[v + 1] * s, y = Y + g.pos[v] * s + g.pos[v + 1] * c, a = Math.atan2(y, x); let dk = o.kat - a - luk / o.r; dk -= 2 * Math.PI * Math.round(dk / (2 * Math.PI)); w[3 * k] = luk + dk * o.r; w[3 * k + 1] = Math.hypot(x, y) - o.r; w[3 * k + 2] = g.pos[v + 2] + b.z; bl = Math.min(bl, (w[3 * k] - luk) ** 2 + (w[3 * k + 1] - bok) ** 2 + (w[3 * k + 2] - z) ** 2); } for (let k = 0; k < 3; k++) duzy = Math.max(duzy, Math.abs(w[k] - w[3 + k]), Math.abs(w[3 + k] - w[6 + k])); if (Math.sqrt(bl) > r + 1.8 * duzy) continue; t.push(...w); nazwy.push(b.czesc); }
    } } return { t: Float64Array.from(t), nazwy };
  };
  const C = L.find((d) => d.id === 'TN-C'), P = L.find((d) => d.id === 'PN'), M = L.find((d) => d.id === 'TN-M1'), sC = (C.od + C.do) / 2, sP = (P.od + P.do) / 2, za = (a, b, c) => (Math.abs(b) > 1500 && c < -690 && Math.abs(b) < 1700) || (Math.abs(b) > 1380 && Math.abs(b) < 2480 && c < -690) || (c < -2680 && c > -3000);
  for (const [nazwa, luk, bok, z, r] of [['Centralna, ściana miasta', sC + 300, -1250, -1500, 1200], ['Centralna, hala', sC - 500, 1950, -450, 700], ['Centralna, koniec', C.od - 300, 1300, -1500, 1200], ['Centralna, molo', sC, 3100, -500, 900], ['Centralna, kanał', sC, 0, -1200, 1500], ['Palma Nova, ściana', sP, -1300, -1300, 1200], ['Palma Nova, węzeł w nawie', sP + 700, -760, -3500, 700], ['Miejski', M.s, M.bok, M.z, 400]]) {
    const { t, nazwy } = await trojkaty(luk, bok, z, r), f = (a, b, c) => pole.odstep(a, b, c, null), w = porownaj({ odstep: f, t, nazwy, srodek: [luk, bok, z], r, pomin: nazwa === 'Miejski' ? (a, b, c) => c < -412 : za });      // dworzec miejski stoi na tarasie: ulica przy nim i bryła miasta pod nią nie należą do jego modelu
    console.log(`\n${nazwa} (${t.length / 9} trójkątów)\n  widać:     `, JSON.stringify(w.widac), '\n  nie widać: ', JSON.stringify(w.niewidac), '\n  zawyża:    ', JSON.stringify(w.zawyza));
    if (kat !== 'nie') { const T = Float32Array.from(t, (v, i) => (i % 3 ? v : v - luk)), g = (a, b, c) => f(a + luk, b, c), pl = nazwa.replace(/[^a-zA-Z0-9]+/g, '-'); przekroj(`${kat}/dw-${pl}-x.png`, g, { os: 0, c: 0, okno: [bok - r, bok + r, z - r, z + r], trojkaty: T, szer: 1100 }); przekroj(`${kat}/dw-${pl}-z.png`, g, { os: 2, c: z, okno: [-r, r, bok - r, bok + r], trojkaty: T, szer: 1100 }); }
  }
}

if (arg.includes('rozrywka')) {
  const { utworzRozrywke21, odczytajRozrywke21 } = await import('../src/game/ringStocznia/bryly21/rozrywka21.js'), { plikiZKatalogu, KATALOG } = await import('./miastoB-scena.mjs'), { ustawEgzemplarze } = await import('../src/3d/miastoB/zestawListy.js'), { STRIDE } = await import('../src/3d/miastoB/zestawPliki.js'), { odczytajMorze, przytnijGrunt } = await import('../src/game/miastoB/morzeDane.js');
  const o = uklad21(planeta, { przerwa: true, miastoB: true }).droga.orbita, U = o.miastoB.uklad, pole = utworzRozrywke21({ uklad: U, dane: odczytajRozrywke21(plikPola('rozrywka21.bin')) }), Z = await plikiZKatalogu(KATALOG), E = ustawEgzemplarze(Z.modele, Z.miejsca, U), P16 = new Uint16Array(Z.wierzcholki.buffer, Z.wierzcholki.byteOffset, Z.wierzcholki.byteLength / 2);
  const rozp = (n) => { const b = fs.readFileSync(path.join(KATALOG, n)); return new Uint8Array(b[0] === 31 ? gunzipSync(b) : b); }, morze = odczytajMorze(JSON.parse(fs.readFileSync(path.join(KATALOG, 'morze.json'), 'utf8')), rozp('morze-mapy.bin'), rozp('morze-siatki.bin')).mapy; przytnijGrunt(morze, U.granica.odleglosc);
  const naRing = (x, g, h, w, i) => { w[i] = U.s0 + x; w[i + 1] = -2160 - g; w[i + 2] = h - 419; };
  const trojkaty = (luk, bok, z, r) => {
    const t = [], nazwy = [], w = new Float64Array(9), wy = {}, a0 = luk - U.s0, g0 = -2160 - bok, h0 = z + 419, dodaj = (n) => { let bl = 1e18, duzy = 0; for (let k = 0; k < 9; k += 3) bl = Math.min(bl, (w[k] - luk) ** 2 + (w[k + 1] - bok) ** 2 + (w[k + 2] - z) ** 2); for (let k = 0; k < 3; k++) duzy = Math.max(duzy, Math.abs(w[k] - w[3 + k]), Math.abs(w[3 + k] - w[6 + k]), Math.abs(w[k] - w[6 + k])); if (Math.sqrt(bl) > r + 1.8 * duzy) return; t.push(...w); nazwy.push(n); };
    for (let i = 0; i < E.n; i++) {
      const m = Z.modele[E.model[i]], D = E.dane, e = i * 16, sk = [D[e + 8], D[e + 9], D[e + 10]]; if (m.ruch || m.czesc === 'lodzie' || m.r * Math.max(...sk) < 20) continue; U.zRamy(E.poz[i * 3], E.poz[i * 3 + 1], E.poz[i * 3 + 2], wy); if (Math.hypot(wy.x - a0, wy.g - g0, wy.h - h0) > r + E.r[i]) continue;
      const q = m.poziomy[0], pud = q.pudlo, s = [0, 1, 2].map((k) => (pud[k + 3] - pud[k]) / 65535), [qx, qy, qz, qw] = [4, 5, 6, 7].map((k) => D[e + k]);
      for (let p = q.od; p < q.od + q.ile; p += 3) { for (let k = 0; k < 3; k++) { const v = (Z.indeksy[p + k] + q.baza) * (STRIDE / 2), x = (P16[v] * s[0] + pud[0]) * sk[0], y = (P16[v + 1] * s[1] + pud[1]) * sk[1], c = (P16[v + 2] * s[2] + pud[2]) * sk[2], tx = 2 * (qy * c - qz * y), ty = 2 * (qz * x - qx * c), tz = 2 * (qx * y - qy * x); U.zRamy(x + qw * tx + qy * tz - qz * ty + D[e], y + qw * ty + qz * tx - qx * tz + D[e + 1], c + qw * tz + qx * ty - qy * tx + D[e + 2], wy); naRing(wy.x, wy.g, wy.h, w, 3 * k); } dodaj(m.id); }
    }
    // suchy grunt z rastra, który rysuje gra (oczko 12 m)
    const W = morze, i0 = Math.max(0, Math.floor((a0 - r - W.x0) / W.krok)), i1 = Math.min(W.nx - 2, Math.ceil((a0 + r - W.x0) / W.krok)), j0 = Math.max(0, Math.floor((Math.max(0, g0 - r) - W.g0) / W.krok)), j1 = Math.min(W.ny - 2, Math.ceil((g0 + r - W.g0) / W.krok));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const k = j * W.nx + i, x = W.x0 + i * W.krok, g = W.g0 + j * W.krok; if (W.brzeg[k] < 60 || W.grunt[k] < -60 || U.woda.promienZapadu(x, g) < 1.02) continue; const H = [k, k + 1, k + W.nx, k + W.nx + 1].map((v) => W.grunt[v] * .1); for (const T of [[0, 1, 3], [0, 3, 2]]) { T.forEach((v, c) => naRing(x + (v & 1) * W.krok, g + (v >> 1) * W.krok, H[v], w, 3 * c)); dodaj('grunt'); } }
    return { t: Float64Array.from(t), nazwy };
  };
  const L = (x, g, h) => [U.s0 + x, -2160 - g, h - 419];
  for (const [nazwa, p, r] of [['laguna i Manta', L(3350, 700, 200), 1100], ['wzgórza', L(12000, 8500, 700), 900], ['palma', L(16000, 5200, 250), 900], ['Zapadlisko, środek', L(9900, 900, -1300), 1500], ['Zapadlisko, mur', L(9900 - 2300, 1200, -900), 1100], ['Koło', L(10300, 1400, 1200), 1300], ['ujście od kanału', L(9900, -900, -1500), 1500], ['bastion wschodni', L(13300, -700, -500), 1200], ['Park', L(17650, 1400, 150), 900], ['Wachlarz', L(...U.dane.jedyne.filter((q) => q.id === 'wachlarz').map((q) => [q.x, q.g, 700])[0] ?? [20000, 4000, 300]), 1000], ['marina', L(22000, 1500, 80), 900], ['brzeg wschodni', L(34000, 7000, 300), 900]]) {
    const { t, nazwy } = trojkaty(...p, r), f = (a, b, c) => pole.odstep(a, b, c, null), w = porownaj({ odstep: f, t, nazwy, srodek: p, r, pomin: (a, b, c) => { const g = -2160 - b, h = c + 419, x = a - U.s0; return h < U.dane.lustroDna + 6 || (g > 0 && U.woda.poziom(x, g) !== null && h < U.grunt(x, g) + 4); } });
    console.log(`\n${nazwa} (${t.length / 9} trójkątów)\n  widać:     `, JSON.stringify(w.widac), '\n  nie widać: ', JSON.stringify(w.niewidac), '\n  zawyża:    ', JSON.stringify(w.zawyza));
    if (kat !== 'nie') { const T = Float32Array.from(t, (v, i) => (i % 3 ? v : v - p[0])), g = (a, b, c) => f(a + p[0], b, c), pl = nazwa.replace(/[^a-zA-Z0-9]+/g, '-'); przekroj(`${kat}/pn-${pl}-x.png`, g, { os: 0, c: 0, okno: [p[1] - r, p[1] + r, p[2] - r, p[2] + r], trojkaty: T, szer: 1100 }); przekroj(`${kat}/pn-${pl}-z.png`, g, { os: 2, c: p[2], okno: [-r, r, p[1] - r, p[1] + r], trojkaty: T, szer: 1100 }); }
  }
}
