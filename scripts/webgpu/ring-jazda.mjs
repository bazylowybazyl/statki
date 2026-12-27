// Kolejne klawisze idą przez wejście gry. Pauza zatrzymuje wyłącznie chwilę zrzutu.
// Warunki zmiany odcinka wynikają z migawki, nie z zegara komputera.
export async function jazda({js, klawisz, zdjecie, proba}) {
  const etapy = [];
  const stan = async (id, foto = true, interfejs = false) => {
    const s = await js('await h.runFrames(4); return window.__stan();');
    console.log(id, JSON.stringify(s));
    etapy.push({ kadr: id, ...s });
    if (foto) {
      if (!interfejs) await js("document.body.classList.add('bez-hud'); await h.runFrames(4); return true");
      await zdjecie(id);
      if (!interfejs) await js("document.body.classList.remove('bez-hud'); return true");
    }
    return s;
  };
  const klucz = async k => js(`h.ustaw({pauza:false,klawisze:['Key${k}']});
    await h.runFrames(12); h.ustaw({klawisze:[]}); await h.runFrames(6); return 1;`);
  const jedz = () => js("h.ustaw({pauza:false, klawisze:[]});return 1");
  const doStanu = async (warunek, limit=70) => js(`const t=h.wnetrze.fiz.czas;
    while(true) {
      const s=window.__stan(), znak=h.tor.rozjazd();
      if(${warunek}) break;
      if(h.wnetrze.fiz.czas-t>${limit} || !s.id || (!s.v && h.wnetrze.fiz.czas-t>4)) throw Error('Przejazd przerwany '+JSON.stringify(s));
      await h.runFrames(2);
    }
    h.ustaw({pauza:true}); await h.runFrames(3); return 1;`,300000);
  await klawisz('F9',120);
  await js('await h.runFrames(45);return 1');
  const f9 = await stan('f9',false);
  if (f9.stan !== 'czeka' || f9.id !== 'zjazd-na-lad') throw Error('Brak platformy na F9');
  await klucz('W');
  await doStanu("s.id==='zjazd-na-lad' && s.u>143000");
  await stan('zjazd');
  await jedz();
  await doStanu("s.id==='lad-glowny' && s.v>52000");
  await stan('glowny');
  async function wybierz(cel) {
    await jedz();
    await doStanu("znak.id==='"+cel+"' && znak.widac>.97 && !znak.zablokowany");
    await stan('tablica-'+cel, true, true);
    await klucz('E');
    if ((await stan('wybor-'+cel,false)).wyjscie !== cel) throw Error('E nie wybrało '+cel);
  }
  await wybierz('rondo');
  await doStanu("s.id==='rondo' && s.u>11000");
  await stan('rondo-jazda');
  if (proba) await jedz();
  else {
    await wybierz('odnoga');
    for (const [id,u] of [['przelecz',73000],['wejscie',89500],['luk1',99800],['obrot',109900],['luk2',119600],['wyjscie',130000],['luk3',142500],['plecy',279000],['powrot-luk',650000]]) {
      await jedz();
      await doStanu("s.id==='odnoga' && s.u>"+u);
      await stan(id);
    }
    await jedz();
  }
  await doStanu("s.id==='lad-glowny'");
  const powrot = await stan('powrot',false);
  if (powrot.czas - f9.czas > 180) throw Error('Pętla przekroczyła 3 min');
  await klucz('S');
  await doStanu("s.stan==='czeka' && !s.v");
  await stan('postoj',false);
  await klucz('S');
  await js(`const t=h.wnetrze.fiz.czas;
    while(h.wnetrze.fiz.torStan?.trzyma && h.wnetrze.fiz.czas-t<12) await h.runFrames(4);
    if(h.wnetrze.fiz.torStan?.trzyma) throw Error('Uchwyty nie puściły');
    await h.runFrames(30); return 1;`);
  await stan('zejscie',true);
  for (const [id,tor] of [['NAD_LADEM',null],['PLECY',null],['RONDO','rondo'],['STACJA',null],['KOLEJ_LADU','zjazd-na-lad']]) {
    const w=await js("h.przelaczniki.ustaw('podejscieC','"+id+"');await h.runFrames(50);return window.__stan()");
    if ((w.id ?? null) !== tor) throw Error('Po zmianie miejsca '+id+' '+JSON.stringify(w));
    await stan('start-'+id, id==='STACJA', true);
    if (id==='STACJA') {
      await klawisz('u',85,'KeyU');
      const panel = await js("await h.runFrames(40);return h.tor.panel()");
      console.log('PORT',JSON.stringify(panel?.cele));
      if(!panel?.cele?.some(q=>q.id==='lad') || !panel.cele.find(q=>q.id==='PN')?.wybrany) throw Error('Nieprawidłowe cele PORT');
      await zdjecie('port-cele');
    }
  }
  return etapy;
}
