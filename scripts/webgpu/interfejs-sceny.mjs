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
    /** Hologram namierzonego celu: T, krótki klik w wieżę skupia ogień, przytrzymany lewy przycisk strzela, Gungnir tnie wzdłuż narysowanej linii (Atlas). */
    async hologramCelu() {
      const h = async () => (await stan()).hologramCelu, wys = (typ, x, y, o = {}) => mysz(typ, x, y, { button: 'left', buttons: 1, clickCount: 1, ...o });
      const id = await evaluate(`(() => { const p = ${G}.walka.okrety().find((o) => o.gracz).pozycja; return ${G}.walka.dodajOkret('pancernik-mars', { x: p[0] + 900, y: p[1] + 2300, z: p[2] + 40, kurs: 0.3, strona: 'piraci' }); })()`, 60000);
      await czekaj(2500); await evaluate(`${IF}.namierz(${id})`); await czekaj(900);
      // Bellator ma w grze wariant z grodziami, inny niż w lekkiej grze
      if ((await stan()).okrety.some((o) => o.klucz === 'bellator')) { await evaluate(`${IF}.namierz('bellator')`); await czekaj(1200); warunek((await h()).model === 'bellator', 'brak hologramu Bellatora'); await zrzut('14-hologram-bellator'); await evaluate(`${IF}.namierz(${id})`); await czekaj(900); }
      let q = await h(); raport.sceny.hologramCelu = { ms: q?.ms, bryly: q?.bryly, brylyMB: q?.brylyMB, strefa: q?.strefa };
      if (!warunek(q?.widac && q.model === 'pancernik-mars', `hologramu celu nie widać: ${JSON.stringify(q).slice(0, 300)}`)) return;
      await zrzut('15-hologram-celu');
      // menu: zakładka zmienia kropki, kafel daje ogień w cały typ i nie strzela, drugi klik zdejmuje
      const klikMenu = async (p) => { await mysz('mouseMoved', p[0], p[1]); await czekaj(150); await wys('mousePressed', p[0], p[1]); await wys('mouseReleased', p[0], p[1], { buttons: 0 }); await czekaj(400); return h(); };
      q = await klikMenu(q.menu.zakladki[2]); warunek(q.menu.kat === 2, `zakładka Obrona nie działa: ${JSON.stringify(q.menu)}`); await zrzut('15b-hologram-obrona'); q = await klikMenu(q.menu.zakladki[0]);
      const kafel = q.menu.kafle.find((k) => k.ile > 1 && k.zywe); q = await klikMenu(kafel.xy); warunek(q.skup?.typ === kafel.t && !(await json(`${G}.walka.spust`)), `kafel ${kafel.nazwa} nie wskazał typu: ${JSON.stringify(q.skup)}`); await zrzut('15c-hologram-typ');
      q = await klikMenu(kafel.xy); warunek(!q.skup, 'drugi klik w kafel nie zdjął wskazania');
      const wDzialach = new Set(q.menu.kafle.map((k) => k.nazwa)), w = q.czesci.find((c) => c.rodzaj === 1 && c.zyje && !c.zaslania && wDzialach.has(c.nazwa)); await mysz('mouseMoved', w.x, w.y); await czekaj(300); await zrzut('16-hologram-czesc');
      await wys('mousePressed', w.x, w.y); await wys('mouseReleased', w.x, w.y, { buttons: 0 }); await czekaj(500); q = await h();
      warunek(q.skup?.rodzaj === 1, `klik nie wskazał wieży: ${JSON.stringify(q.skup)}`); warunek(!(await json(`${G}.walka.spust`)), 'krótki klik wystrzelił');
      await wys('mousePressed', w.x, w.y); await czekaj(700); warunek(await json(`${G}.walka.spust`), 'przytrzymany przycisk nie strzela'); await wys('mouseReleased', w.x, w.y, { buttons: 0 }); await czekaj(400); await zrzut('17-hologram-ogien');
      if ((await h()).widac) {
        const s = (await h()).strefa, x = (s.x0 + s.x1) / 2, y = (s.y0 + s.y1) / 2, kat = (await h()).kat, pr = { button: 'right', buttons: 2, clickCount: 1 };
        await mysz('mouseMoved', x, y); await mysz('mousePressed', x, y, pr); for (let i = 1; i <= 8; i++) await mysz('mouseMoved', x + 30 * i, y + 4 * i, pr); await mysz('mouseReleased', x + 240, y + 32, { ...pr, buttons: 0 }); await czekaj(400);
        const po = await h(); warunek(po.kat[2] && Math.abs(po.kat[0] - kat[0]) > 1, `prawy przycisk nie obrócił hologramu: ${kat} → ${po.kat}`); await zrzut('17b-hologram-obrot');
        await mysz('mouseMoved', x, y); await mysz('mousePressed', x, y, pr); await mysz('mouseReleased', x, y, { ...pr, buttons: 0 }); await czekaj(1500); warunek(!(await h()).kat[2], 'klik prawym nie oddał widoku');
      }
      if (S.okret === 'atlas' && (await h()).widac) {
        await klawisz('8'); const s = (await h()).strefa, cx = (s.x0 + s.x1) / 2, cy = (s.y0 + s.y1) / 2; await mysz('mouseMoved', cx - 40, cy + 26); await czekaj(200); await wys('mousePressed', cx - 40, cy + 26);
        for (let i = 1; i <= 8; i++) await wys('mouseMoved', cx - 40 + 10 * i, cy + 26 - 6 * i); await czekaj(200); const li = (await h()).linia, kl = li ? Math.atan2(li[3] - li[1], li[2] - li[0]) : NaN, kr = Math.atan2(-48, 80);
        warunek(Math.abs(kl - kr) < 0.12, `cięcie nie leży wzdłuż narysowanej linii: ${(kl * 57.3).toFixed(0)}° zamiast ${(kr * 57.3).toFixed(0)}°`); await zrzut('18-hologram-ciecie'); await wys('mouseReleased', cx + 40, cy - 22, { buttons: 0 });
        await czekaj(600); const g = await json(`${G}.walka.superbron()`); warunek(g.faza === 'ladowanie' && g.kx ** 2 + g.ky ** 2 + g.kz ** 2 > 0.9, `Gungnir nie ładuje cięcia z linii: ${JSON.stringify([g.faza, g.wynik, g.kx, g.ky, g.kz])}`); await czekaj(5200); await zrzut('19-hologram-rozpad');
      }
    },
    /** Podróż: wybór celu N, Enter, pasek postępu nad wieżyczką, przerwanie. */
    async podroz() {
      await json(`${G}.naped.wybierz('mars')`); await klawisz('n', 'KeyN'); await czekaj(400); await zrzut('20-cel-podrozy'); const a = (await stan()).pas.podroz; warunek(/^Cel: /.test(a), `nad wieżyczką nie ma celu: „${a}”`);
      await json(`${G}.naped.wybierz('luna')`); await klawisz('Enter', 'Enter'); await czekaj(2500); await zrzut('21-podroz'); const s = await stan(); raport.sceny.podroz = { pas: s.pas, naped: s.naped }; warunek(/%$/.test(s.pas.podroz) || s.pas.komunikaty.length > 0, `podróż bez śladu na pasie: ${JSON.stringify(s.pas)}`); await klawisz('Enter', 'Enter'); await czekaj(800);
    },
    async pauza() { await klawisz('Pause', 'Pause'); await czekaj(400); await zrzut('25-pauza'); warunek(await json(`!!document.querySelector('.ekr.pauza:not([hidden])')`), 'w pauzie nie ma ściągi'); await klawisz('Pause', 'Pause'); await czekaj(300); warunek(await json(`!!document.querySelector('.ekr.pauza[hidden]')`), 'ściąga została po pauzie'); },
    /** Makieta układu z pauzy: radar i okręt przeniesione myszą, zapis, Esc cofa, przywrócenie układu z projektu. */
    async uklad() {
      const U = `${IF}.uklad()`, u = () => json(`${U}.stan()`), wez = { button: 'left', buttons: 1, clickCount: 1 }, srodek = (p) => [(p[0] + p[2]) / 2, (p[1] + p[3]) / 2];
      const przenies = async (x0, y0, x1, y1) => { await mysz('mouseMoved', x0, y0); await mysz('mousePressed', x0, y0, wez); for (let i = 1; i <= 6; i++) await mysz('mouseMoved', x0 + (x1 - x0) * i / 6, y0 + (y1 - y0) * i / 6, wez); await mysz('mouseReleased', x1, y1, { ...wez, buttons: 0 }); await czekaj(250); };
      const guzik = async (s) => { const p = await json(`(() => { const r = document.querySelector('${s}').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`); await klik(...p); await czekaj(400); };
      await evaluate(`${U}.U.przywroc()`); await klawisz('Pause', 'Pause'); await czekaj(300); await guzik('.ekr.pauza [data-opcja=uklad]'); let q = await u(); warunek(q.otwarta && (await stan()).ekran === 'uklad', 'guzik w pauzie nie otworzył makiety'); await zrzut('26-uklad');
      const p0 = q.miejsca.radar, [x, y] = srodek(p0); await przenies(x, y, (p0[2] - p0[0]) / 2 + 3, y); q = await u(); warunek(q.miejsca.radar[0] === 0 && Math.abs(q.miejsca.radar[3] - H) < 1, `radar nie doskoczył do rogu: ${q.miejsca.radar}`);
      const o0 = q.miejsca.okret; await przenies(o0[0] + 5, o0[1] + 5, o0[0] - (o0[2] - o0[0]) * 0.4, o0[1] - (o0[3] - o0[1]) * 0.4); q = await u(); warunek(Math.abs(q.uklad.el.okret?.k - 1.4) < 0.06, `róg nie powiększył okrętu: ${JSON.stringify(q.uklad.el.okret)}`); await zrzut('27-uklad-zmieniony');
      await guzik('.uklad [data-co=zapisz]'); await klawisz('Pause', 'Pause'); await nadPolem(); await czekaj(700); await zrzut('28-uklad-w-grze');
      const g = await json(`(() => { const r = document.querySelector('#radar3d').getBoundingClientRect(), h = ${IF}.hologram()?.stan().prostokat; return { radar: [r.left, r.bottom], holo: h && [h.x, h.y, h.w], zapis: localStorage.getItem('hullfall.gra.ukladInterfejsu') }; })()`), zapisany = JSON.stringify(q.uklad);
      raport.sceny.uklad = { ...g, miejsca: q.miejsca }; warunek(!(await stan()).ekran && g.radar[0] < 20 && Math.abs(g.radar[1] - H) < 2 && !!g.zapis, `w grze radar nie stoi tam, gdzie na makiecie: ${JSON.stringify(g)}`); warunek(!g.holo || (g.holo[0] > q.miejsca.okret[0] - 2 && g.holo[0] < q.miejsca.okret[2]), 'hologram okrętu nie poszedł za pasem');
      await klawisz('Pause', 'Pause'); await czekaj(300); await guzik('.ekr.pauza [data-opcja=uklad]'); await przenies(...srodek(q.miejsca.lot), W / 2, H / 3); warunek(!!(await u()).uklad.el.lot, 'lot się nie przeniósł'); await klawisz('Escape', 'Escape'); await czekaj(300); q = await u(); warunek(!q.otwarta && !q.uklad.el.lot && JSON.stringify(Object.keys(q.uklad.el).sort()) === JSON.stringify(Object.keys(JSON.parse(zapisany).el).sort()), 'Esc nie cofnął zmian na makiecie');
      await guzik('.ekr.pauza [data-opcja=uklad]'); await guzik('.uklad [data-co=wszystko]'); await guzik('.uklad [data-co=zapisz]'); q = await u(); warunek(!q.zmieniony && JSON.stringify(q.miejsca.radar) === JSON.stringify(p0), 'przywrócenie nie wróciło do układu z projektu'); await klawisz('Pause', 'Pause'); await czekaj(300);
    },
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
