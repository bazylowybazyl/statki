// Część strony pomiaru dźwięku otoczenia: render na OfflineAudioContext, bez gry i bez karty graficznej. Woła ją `dzwiek-otoczenia-pomiar.mjs`.
// Działa też w zwykłej karcie: `(await import('/scripts/dzwiek-otoczenia-strona.js')).pomiar()` na dowolnym serwerze z korzenia repozytorium.
export async function pomiar() {
  const [P, E, B, D] = await Promise.all(['przelot3d', 'echo3d', 'blachy3d', 'dziala3d'].map((n) => import(`/src/audio/${n}.js`))), SR = 48000;
  const db = (v) => 20 * Math.log10(Math.max(1e-9, v)), los = (() => { let s = 5; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
  const plik = async (u) => new OfflineAudioContext(2, SR, SR).decodeAudioData(await (await fetch(u)).arrayBuffer());
  const cam = { position: { x: 0, y: -900, z: 700 }, prawo: [1, 0, 0] }, ucho = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 };
  /** Render z klatkami w nierównym rytmie 7–25 ms, jak na prawdziwej stronie. */
  async function render(sek, start, klatka) {
    const a = new OfflineAudioContext(2, SR * sek, SR), s = await start(a); let t = 0;
    while (t < sek - .05) { t += .007 + .018 * los(); const q = Math.ceil(t * SR / 128) * 128 / SR; if (q >= sek) break; a.suspend(q).then(() => { klatka(s, q, a); a.resume(); }).catch(() => {}); t = q; }
    return a.startRendering();
  }
  const szczyt = (b) => { let m = 0; for (let k = 0; k < 2; k++) for (const v of b.getChannelData(k)) m = Math.max(m, Math.abs(v)); return m; };
  const rms = (b, od, d) => { let s = 0, n = 0; for (let k = 0; k < 2; k++) { const x = b.getChannelData(k); for (let i = od * SR | 0; i < (od + d) * SR && i < x.length; i++) { s += x[i] * x[i]; n++; } } return Math.sqrt(s / Math.max(1, n)); };
  const wav = (b) => { const n = b.length, o = new DataView(new ArrayBuffer(44 + n * 4)), s = (p, t) => [...t].forEach((c, i) => o.setUint8(p + i, c.charCodeAt(0))); s(0, 'RIFF'); o.setUint32(4, 36 + n * 4, true); s(8, 'WAVEfmt '); o.setUint32(16, 16, true); o.setUint16(20, 1, true); o.setUint16(22, 2, true); o.setUint32(24, SR, true); o.setUint32(28, SR * 4, true); o.setUint16(32, 4, true); o.setUint16(34, 16, true); s(36, 'data'); o.setUint32(40, n * 4, true); const L = b.getChannelData(0), R = b.getChannelData(1); for (let i = 0; i < n; i++) { o.setInt16(44 + i * 4, Math.max(-1, Math.min(1, L[i])) * 32767, true); o.setInt16(46 + i * 4, Math.max(-1, Math.min(1, R[i])) * 32767, true); } let t = ''; const u = new Uint8Array(o.buffer); for (let i = 0; i < u.length; i += 32768) t += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(t); };
  const wynik = {}, probki = {};

  // 1. Ton: czysty sinus 1 kHz na statku, który mija gracza 600 m/s w odległości 300 m
  const v = 600, bok = 300, T0 = 4;
  const mijanie = (bufory, sek, ile) => render(sek, (a) => { const m = P.mikserPrzelotu(a, bufory(a)); m.glosnosc(1); return m; }, (m, t) => { for (const [i, q] of ile.entries()) { const x = q.v * (t - q.t); m.zglos(i, x, q.bok, q.z, q.v, 0, 0, -Math.sign(q.v), 0, 0, 1, q.ton, q.g, cam, ucho); } m.klatka(t + 3 + .002 * los(), cam, ucho); });
  const sinus = await mijanie((a) => { const b = a.createBuffer(1, SR, SR), d = b.getChannelData(0); for (let i = 0; i < SR; i++) d[i] = .5 * Math.sin(2 * Math.PI * 1000 * i / SR); return { main: b }; }, 8, [{ v, bok, z: 0, t: T0, ton: 1, g: .9 }]);
  { const x = sinus.getChannelData(0), hz = (od, d) => { let a = -1, b = -1, n = 0; for (let i = od * SR | 0; i < (od + d) * SR; i++) if (x[i] <= 0 && x[i + 1] > 0) { const f = i + x[i] / (x[i] - x[i + 1]); if (a < 0) a = f; else n++; b = f; } return n ? n * SR / (b - a) : 0; }, L = []; for (let t = 1.2; t < 7.4; t += .04) L.push(hz(t, .04)); let skok = 0; for (let i = 1; i < L.length; i++) skok = Math.max(skok, Math.abs(L[i] - L[i - 1])); wynik.ton = { przed: hz(1.2, .5), po: hz(6.9, .5), powinno: [1000 * (1 + v / 3400), 1000 * (1 - v / 3400)], skokNa40ms: skok }; }

  // 2. Prawdziwy silnik: frachtowiec, myśliwiec i duży okręt
  const main = await plik('/public/sounds/silniki/main.flac'), dop = await plik('/public/sounds/silniki/dopalacz.flac');
  const statki = [{ v: 420, bok: 260, z: 0, t: 3.2, ton: 1.18, g: .66 }, { v: -900, bok: 180, z: 60, t: 6.4, ton: 1.62, g: .5 }, { v: 300, bok: 700, z: -80, t: 9.5, ton: .8, g: .95 }], przelot = await mijanie(() => ({ main, dopalacz: dop }), 13, statki);
  wynik.przelot = { szczyt: db(szczyt(przelot)), mijanie: statki.map((q) => db(rms(przelot, q.t - .1, .5))), przed: statki.map((q) => db(rms(przelot, q.t - 2.4, .3))), zaDwieSekundy: statki.map((q) => db(rms(przelot, q.t + 2.2, .3))), silnikGracza: db((() => { let s = 0; const x = main.getChannelData(0); for (const q of x) s += q * q; return Math.sqrt(s / x.length); })() * .7) }; probki.przelot = wav(przelot);

  // 3. Echo kanału: krótki trzask; ściany 1140 i 1940 m → 0,67 i 1,14 s
  const m = E.miejsceEcha({ x: 50400, y: 0, z: -1100, prawo: [1, 0, 0], ring: { x: 0, y: 0, r: 50000, polowa: 1540, dno: -2700, strop: 2400, krok: 1893, wKanale: 1, ciasno: 0 }, nad: NaN, powietrze: 0 }, {});
  const echo = await render(5, (a) => { const g = a.createGain(), s = a.createBufferSource(), b = a.createBuffer(1, SR / 50, SR), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (2 * los() - 1) * .8; s.buffer = b; s.connect(g); E.podlaczEcho(a, g); s.start(1); return E.echoKontekstu(a); }, (e) => e.ustaw(m));
  wynik.echo = { pierwsze: db(rms(echo, 1.66, .06)), drugie: db(rms(echo, 2.13, .06)), miedzy: db(rms(echo, 1.9, .06)), ogon: db(rms(echo, 4.4, .4)), szczyt: db(szczyt(echo)) };

  // 4. Blacha i szkło obok dotychczasowego uderzenia
  const cisza = { fetch: (u, o) => fetch('/public' + u, o), OfflineAudioContext }, bufory = {}, blad = [];
  const blachy = await render(9, async (a) => { const M = B.mikserBlach(a, bufory, cisza); for (let i = 0; i < 400 && !M.stat.wczytano && !M.stat.blad; i++) await new Promise((r) => setTimeout(r, 20)); if (M.stat.blad) blad.push(M.stat.blad); wynik.nagran = M.stat.wczytano; M.glosnosc(1); M.plan = [[.3, B.BLACHA[0], .8, .8], [1.2, B.BLACHA[1], .8, .9], [2.2, B.BLACHA[2], .8, 1], [2.32, B.POKLAD[2], .75, .8], [3.3, B.OSIADA, .8, .8], [4.2, B.ODERWANA[2], 1, .85], [4.9, B.OBIJA[2], 1, .7], [5.6, B.SZYBA, 1, .9], [5.66, B.SZYBY, 1, .8], [5.95, B.SZKLO_SYPIE[0], 1, .9], [6.1, B.SZKLO_SYPIE[1], 1, .9]]; return M; },
    (M, t) => { while (M.plan.length && M.plan[0][0] <= t) { const [, b, ton, sila] = M.plan.shift(); M.dodaj(b, 0, 0, 0, ton, sila, cam); } if (t > 6.2 && t < 8.2) M.trwa(2, 0, 0, 0, (8.2 - t) / 2, .8 + .4 * (8.2 - t) / 2); M.klatka(cam); });
  const gl = (od, d) => { let g = 0; for (let t = od; t < od + d - .05; t += .05) g = Math.max(g, rms(blachy, t, .05)); return db(g); };
  wynik.blachy = { slaba: gl(.3, .8), srednia: gl(1.2, .9), mocna: gl(2.2, 1), osiada: gl(3.3, .8), plyta: gl(4.2, .6), szyby: gl(5.6, .3), syk: gl(6.9, .4), szczyt: db(szczyt(blachy)), blad }; probki.blachy = wav(blachy);
  return { wynik, probki };
}
