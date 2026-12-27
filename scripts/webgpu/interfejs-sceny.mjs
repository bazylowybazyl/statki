// Sceny narzędzia `interfejs-gra.mjs`: walka, podróż, pauza, rozmiary okna, koszt. S — pomocniki narzędzia.
export const sceny = (S) => {
  const { json, evaluate, czekaj, klatki, stan, warunek, zrzut, mysz, klik, klawisz, nadPolem, raport, G, IF, W, H, cdp } = S;
  const okno = async (w, h) => { await cdp.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false }); await czekaj(700); };
  const med = (a) => { const b = a.slice().sort((x, y) => x - y); return b.length ? b[b.length >> 1] : NaN; };
  return {
    /** Domyślny start przy ringu Ziemi. Jeden impuls X ma uruchomić oba skany. */
    async orbita() {
      await nadPolem();
      const numer = (await stan()).skaner.numer;
      await klawisz('x');
      const doPostepu = async (prog) => {
        const koniec = Date.now() + 30000;
        for (;;) {
          const s = (await stan()).skanPlanety;
          if (!s || s.postep >= prog || Date.now() >= koniec) return s;
          await klatki(4);
        }
      };
      const fala = await doPostepu(0.5);
      if (!warunek(fala?.id === 'earth' && fala.odkryte.length > 0, 'brak skanu orbitalnego Ziemi')) return;
      await zrzut('05-orbita-fala');
      const wynik = await doPostepu(1);
      await zrzut('06-orbita-wynik');
      raport.sceny.orbita = { fala, wynik };
      warunek((await stan()).skaner.numer > numer, 'skan orbitalny nie uruchomił skanu kontaktów');
      warunek(wynik?.postep === 1 && wynik.odkryte.length > fala.odkryte.length, 'fala nie odkryła kolejnych miejsc na południu');
    },
    /** Bitwa: swoi i wrogowie z AI, namiar, ogień z ręki, trafienia na obrysie tarczy. */
    async bitwa() {
      await evaluate(`${G}.wnetrze.F.floty({ tn: ['pancernik-tn', 'niszczyciel-tn', 'fregata-tn'], piraci: ['bellator', 'bellator', 'iron-skull'], odNowa: true }).then(() => 1)`, 60000);
      await czekaj(1500); await klawisz('Tab', 'Tab'); const p = await json(`(() => { const c = ${IF}.celNamiaru(); return c ? ${IF}.rzut(c.klucz) : null; })()`); await nadPolem(p ? Math.min(W - 80, Math.max(80, p.x)) : W / 2, p ? Math.min(H * 0.7, Math.max(60, p.y)) : H / 3);
      await zrzut('10-bitwa-start'); await mysz('mousePressed', p?.x || W / 2, p?.y || H / 3, { button: 'left', buttons: 1, clickCount: 1 }); await czekaj(5000); await zrzut('11-bitwa-ogien'); await mysz('mouseReleased', p?.x || W / 2, p?.y || H / 3, { button: 'left', clickCount: 1 });
      await czekaj(6000); await zrzut('12-bitwa-dalej'); const s = await stan(); raport.sceny.bitwa = { pas: s.pas, nakladka: s.nakladka, znaki: s.znaki.length, pomiar: s.pomiar };
      warunek(s.znaki.some((z) => z.strona === 'wrog') && s.znaki.some((z) => z.strona === 'swoj'), 'w bitwie brakuje znaków stron'); warunek(s.pas.radar[0] !== '0', 'radar nie liczy wrogów');
    },
    /** Podróż: wybór celu N, Enter, pasek postępu nad wieżyczką, przerwanie. */
    async podroz() {
      await json(`${G}.naped.wybierz('mars')`); await klawisz('n', 'KeyN'); await czekaj(400); await zrzut('20-cel-podrozy'); const a = (await stan()).pas.podroz; warunek(/^Cel: /.test(a), `nad wieżyczką nie ma celu: „${a}”`);
      await json(`${G}.naped.wybierz('luna')`); await klawisz('Enter', 'Enter'); await czekaj(2500); await zrzut('21-podroz'); const s = await stan(); raport.sceny.podroz = { pas: s.pas, naped: s.naped }; warunek(/%$/.test(s.pas.podroz) || s.pas.komunikaty.length > 0, `podróż bez śladu na pasie: ${JSON.stringify(s.pas)}`); await klawisz('Enter', 'Enter'); await czekaj(800);
    },
    async pauza() { await klawisz('Pause', 'Pause'); await czekaj(400); await zrzut('25-pauza'); warunek(await json(`!!document.querySelector('.ekr.pauza:not([hidden])')`), 'w pauzie nie ma ściągi'); await klawisz('Pause', 'Pause'); await czekaj(300); warunek(await json(`!!document.querySelector('.ekr.pauza[hidden]')`), 'ściąga została po pauzie'); },
    /** Rozmiary okna: pas mieści się w kadrze, hologram i radar na swoich miejscach. */
    async okno() {
      raport.sceny.okno = [];
      for (const [w, h] of [[1366, 768], [2560, 1440], [5120, 1440]]) {
        await okno(w, h); await nadPolem(w * 0.6, h * 0.35); await zrzut(`30-okno-${w}x${h}`);
        const q = await json(`(() => { const r = (e) => { const b = document.querySelector(e).getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom].map(Math.round); }; return { pas: r('#cockpit-ui-host canvas.pas'), radar: r('#radar3d'), holo: ${IF}.hologram()?.stan().prostokat }; })()`); raport.sceny.okno.push({ w, h, ...q });
        warunek(q.pas[3] === h && q.radar[3] <= h + 1 && q.radar[0] > 0 && q.radar[2] < w, `pas przy ${w} × ${h}: ${JSON.stringify(q)}`);
      }
      await okno(W, H);
    },
    /** Mapa układu: M, cel, cały układ, podróż z mapy, Esc. */
    async mapa() {
      await klawisz('m', 'KeyM'); await czekaj(3500); await zrzut('40-mapa'); let q = await json(`${G}.mapa.stan()`); warunek(q.otwarta && (await stan()).ekran === 'mapa', 'mapa się nie otworzyła');
      await klawisz('n', 'KeyN'); await klawisz('n', 'KeyN'); await czekaj(3500); await zrzut('41-mapa-cel'); q = await json(`${G}.mapa.stan()`); warunek(q.cel === await json(`${G}.naped.wybrany()`), 'mapa i napęd mają różne cele');
      await evaluate(`[...document.querySelectorAll('.ekr button')].find((b) => /Cały układ/.test(b.textContent))?.click()`); await czekaj(3500); await zrzut('42-mapa-uklad');
      raport.sceny.mapa = { cel: q.cel, gpuMs: (await json(`${G}.stats()`)).klatka.gpuMs, cpuMs: (await json(`${G}.stats()`)).klatka.cpuMs };
      await klawisz('Escape', 'Escape'); await czekaj(300); warunek(!(await stan()).ekran, 'Esc nie zamyka mapy');
    },
    /** Wezwania: karta przeciągnięta w pole, cała flota do gracza. */
    async wezwania() {
      await klawisz('g', 'KeyG'); await czekaj(700); await zrzut('50-wezwania'); warunek((await stan()).warstwa === 'wezwania', 'wezwania się nie otworzyły');
      const k = await json(`(() => { const r = document.querySelector('.wz-karta').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()`);
      // W R01 górna część ekranu jest nad horyzontem, w kosmosie prawą stronę może zajmować Ziemia.
      const miejsce = await json(`(() => {
        const { pole, W } = ${G}.wezwania.wnetrze();
        for (const h of [0.34, 0.54, 0.60, 0.66]) for (const u of [0.68, 0.32]) {
          const x = ${W} * u, y = ${H} * h, p = pole.naSwiat(x, y, {});
          if (p && !W.rozstaw([{ ...W.lista([1])[0], ...p, kurs: W.gracz().kurs }])[0].blad) return [x, y];
        }
      })()`);
      if (!miejsce) throw new Error('Brak wolnego miejsca w kadrze do przeciągnięcia karty');
      const [x, y] = miejsce;
      await mysz('mouseMoved', k[0], k[1]); await mysz('mousePressed', k[0], k[1], { button: 'left', buttons: 1, clickCount: 1 }); for (let i = 1; i <= 12; i++) { await mysz('mouseMoved', k[0] + (x - k[0]) * i / 12, k[1] + (y - k[1]) * i / 12, { button: 'left', buttons: 1 }); await klatki(2); }
      await zrzut('51-wezwania-niesiony'); await mysz('mouseReleased', x, y, { button: 'left', clickCount: 1 }); await czekaj(1200); await zrzut('52-wezwania-zapowiedz'); let q = await json(`${G}.wezwania.stan()`); warunek(q.okrety.some((o) => o.stan !== 'gotowy'), 'przeciągnięty okręt nie leci');
      await evaluate(`document.querySelector('.wz-flota.do')?.click()`); await czekaj(3000); await zrzut('53-wezwania-flota'); await czekaj(17000); await zrzut('54-wezwania-stoja'); q = await json(`${G}.wezwania.stan()`); raport.sceny.wezwania = q.okrety.map((o) => `${o.klucz}${o.numer} ${o.stan}`);
      warunek(q.okrety.filter((o) => o.stan === 'stoi').length >= q.okrety.length / 2, `po 20 s stoi mniej niż połowa floty: ${raport.sceny.wezwania.join(', ')}`); await klawisz('Escape', 'Escape'); await czekaj(300); warunek(!(await stan()).warstwa, 'Esc nie zamyka wezwań');
    },
    /** Uzbrojenie: ekran otwarty bez doku (`otworz(true)`), broń z listy na całą klasę. Montaż w prawdziwym doku: `dok-gra.mjs --sceny bron`. */
    async uzbrojenie() {
      warunek(await json(`${G}.uzbrojenie.otworz(true)`), 'uzbrojenie się nie otworzyło'); for (let i = 0; i < 60; i++) { const q = await json(`${G}.uzbrojenie.stan()`); if (q.gotowa && q.ikony >= 10) break; await czekaj(250); }
      await czekaj(800); await zrzut('60-uzbrojenie');
      const z = await json(`(() => { const P = ${G}.uzbrojenie.wnetrze().plan; for (const { klasa, bronie } of P.magazyn()) for (const b of bronie) { const i = P.gniazda(klasa.grupa).find((j) => P.pasuje(j, b.id) && P.teraz[j] !== b.id); if (i !== undefined) return { i, bron: b.id, klasa: klasa.id }; } return null; })()`);
      if (warunek(!!z, 'na okręcie nie ma czego zmienić')) { await evaluate(`${G}.uzbrojenie.zaloz(${z.i}, ${JSON.stringify(z.bron)}, 'klasa')`); await czekaj(900); await zrzut('61-uzbrojenie-zmiana'); }
      const u = await json(`${G}.uzbrojenie.stan()`); raport.sceny.uzbrojenie = { ...z, zmian: u.zmiany.length, gniazd: u.gniazda.length, ikony: u.ikony, blad: u.blad }; warunek(u.zmiany.length > 0, 'nowa broń nie weszła do planu');
      await klawisz('Escape', 'Escape'); await czekaj(400); warunek(!(await stan()).ekran, 'Esc nie zamyka uzbrojenia');
    },
    /** Koszt: CPU klatki z interfejsem i bez, na przemian. */
    async koszt() {
      const z = [], b = [], cz = []; await nadPolem();
      for (let i = 0; i < 8; i++) for (const wl of [true, false]) { await json(`${IF}.kokpit(${wl})`); await czekaj(500); for (let k = 0; k < 6; k++) { await klatki(6); const q = await json(`({ ms: ${G}.stats().klatka.cpuMs, p: ${wl} ? ${IF}.stan().pomiar : null })`); (wl ? z : b).push(q.ms); if (q.p) cz.push(q.p); } }
      await json(`${IF}.kokpit(true)`); raport.sceny.koszt = { zInterfejsem: med(z), bez: med(b), pasMs: med(cz.map((q) => q.pasMs)), nakladkaMs: med(cz.map((q) => q.nakladkaMs)), radarMs: med(cz.map((q) => q.radarMs)), encjeMs: med(cz.map((q) => q.encjeMs)) }; console.log(`  koszt ${JSON.stringify(raport.sceny.koszt)}`);
    }
  };
};
