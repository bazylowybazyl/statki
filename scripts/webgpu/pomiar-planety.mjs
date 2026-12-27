// Pomiary w pełnej grze. Obie funkcje trafiają do strony przez evaluate, bez zależności z Node.
// Bez VSync Chrome wysyła setki klatek naraz. Ograniczamy kolejkę do czterech.
export async function limitKlatek(h, przerwa, czasyCpu = true) {
  const C = window.Core3D, q = C.renderer.backend.device.queue, raf = requestAnimationFrame.bind(window), konce = [];
  window.__blGpu = [];
  C.renderer.backend.device.addEventListener('uncapturederror', e => window.__blGpu.push(e.error.message));
  let petla, ostatnia = 0;
  window.requestAnimationFrame = f => petla && petla !== f ? raf(f) : raf(async t => {
    if (petla && petla !== f) return f(t);
    if (konce.length >= 4) await konce.shift();
    const z = przerwa + ostatnia - performance.now();
    if (z > 0) await new Promise(r => setTimeout(r, z));
    ostatnia = performance.now();
    const przed = C.gpuFrameId;
    f(performance.now());
    if (C.gpuFrameId !== przed) {
      if (czasyCpu) window.__klatkaPlanety?.(przed, performance.now() - ostatnia);
      petla = f;
      konce.push(q.onSubmittedWorkDone());
    }
  });
  await h.runFrames(10);
}

/** Wykonuje się w grze. GPU obejmuje render i compute. CPU to czas wywołania pętli strony bez czekania na rAF. */
export async function pomiarPlanety(h, rundy, { id, nowy, stary, rozbieg = 10 }, czekajNaBrzeg, odczyt, ruch) {
  const C = window.Core3D, co = C.gpuTimerSampleEvery, serie = [], cpu = [], paczki = [];
  const zebrane = new Map();
  const fft = id === 'oceanFFT';
  function rozklad(a) {
    if (!a.length) return null;
    a.sort((x, y) => x - y);
    const q = p => +a[Math.floor(p * (a.length - 1))].toFixed(4);
    return { n: a.length, p10: q(0.1), mediana: q(0.5), p95: q(0.95), srednia: +(a.reduce((x, y) => x + y, 0) / a.length).toFixed(4) };
  }
  try {
    C.gpuTimerSampleEvery = 1;
    h.przelaczniki.ustaw(id, nowy);
    // Po przeniesieniu oka okna roślin i gruntu odbudowują się przez wiele klatek.
    const start = performance.now();
    while (!h.planeta21.rosliny() && performance.now() - start < 30000) await h.runFrames(4);
    await h.runFrames(150);
    // Znaczniki wracają z opóźnieniem. Paczki compute przecinające zmianę trybu odrzucamy.
    const poczatek = C.gpuFrameId;
    let licznik = C.gpuComputeSamples, granica = C._gpuClock.nextSettle;
    window.__klatkaPlanety = (nr, ms) => {
      cpu[nr - poczatek] = ms;
      if (licznik !== C.gpuComputeSamples) {
        paczki.push([granica, C._gpuClock.nextSettle, C.gpuComputeMs]);
        licznik = C.gpuComputeSamples;
        granica = C._gpuClock.nextSettle;
      }
    };
    for (let r = 0; r < rundy; r++) for (const tryb of r % 2 ? [stary, nowy] : [nowy, stary]) {
      const zmiana = C.gpuFrameId;
      h.przelaczniki.ustaw(id, tryb);
      if (czekajNaBrzeg) await czekajNaBrzeg(h);
      await h.runFrames(rozbieg);
      const od = C.gpuFrameId, f = fft && h.planeta21.ocean();
      if (h.przelaczniki.wartosc(id) !== tryb) throw Error('Nie udało się przełączyć ' + id + ' na ' + tryb);
      const przed = odczyt?.(h);
      let zmiany;
      if (ruch) zmiany = await ruch(h, 36);
      else await h.runFrames(36);
      const s = { tryb, od, do: C.gpuFrameId };
      if (odczyt) { s.przed = przed; s.po = odczyt(h); }
      if (fft) { const g = h.planeta21.ocean(); s.kroki = g.kroki - f.kroki; s.kaskady = g.kaskady; }
      if (czekajNaBrzeg || odczyt) {
        s.rozbieg = od - zmiana;
        if (czekajNaBrzeg && !h.planeta21.rosliny()) throw Error('Płaty straciły gotowość podczas pomiaru');
        // Wymiany płatów i rozbiegi między seriami mogą razem zająć ponad 1024 klatki historii zegara.
        // Pobierz wyniki bieżącej serii przed kolejną zmianą, gdy są jeszcze w pierścieniu.
        const limit = performance.now() + 10000;
        while (C.gpuFrameMsOf(s.do - 1) === -2) {
          if (performance.now() > limit || C.gpuFrameId - od >= 1016) throw Error('Spóźnione znaczniki GPU ' + id);
          await h.runFrames(4);
        }
        if (C.gpuFrameId - od >= 1024) throw Error('Przepełnienie historii zegara GPU ' + id);
        const pomiary = Array.from({ length: s.do - od }, (_, i) => C.gpuFrameMsOf(od + i));
        if (!pomiary.some(t => t > 0)) throw Error('Brak wyników GPU w serii ' + tryb);
        zebrane.set(s, pomiary);
        if (ruch) { s.zmiany = zmiany; s.klatki = pomiary; }
      }
      serie.push(s);
    }
    const limit = performance.now() + 10000;
    while (C.gpuFrameMsOf(serie.at(-1).do - 1) === -2 && performance.now() < limit) await h.runFrames(4);
    const w = { kamera: h.stats().kamera, serie };
    for (const v of [stary, nowy]) {
      const gpu = [], strona = [], compute = [];
      let kroki = 0;
      for (const s of serie) if (s.tryb === v) {
        if (fft) kroki += s.kroki;
        const start = gpu.length;
        for (let i = s.od; i < s.do; i++) {
          const t = zebrane.get(s)?.[i - s.od] ?? C.gpuFrameMsOf(i);
          if (t > 0) gpu.push(t);
          if (cpu[i - poczatek] >= 0) strona.push(cpu[i - poczatek]);
        }
        s.gpu = rozklad(gpu.slice(start));
        for (const [od, doKlatki, ms] of paczki) if (od >= s.od && doKlatki <= s.do) compute.push(ms);
      }
      w[v] = { gpu: rozklad(gpu), cpu: rozklad(strona), computePaczki: rozklad(compute) };
      if (fft) w[v].kroki = kroki;
    }
    if (w[nowy].gpu && w[stary].gpu) w.roznica = {
      mediana: +(w[nowy].gpu.mediana - w[stary].gpu.mediana).toFixed(4),
      srednia: +(w[nowy].gpu.srednia - w[stary].gpu.srednia).toFixed(4)
    };
    return w;
  } finally {
    delete window.__klatkaPlanety;
    C.gpuTimerSampleEvery = co;
    h.przelaczniki.ustaw(id, nowy);
  }
}
