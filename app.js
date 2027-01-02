/* Karhutla Indonesia 2024 — Kelompok KPK
   MapLibre GL (peta) + Chart.js (grafik). Satu pengatur waktu menggerakkan semua tampilan. */
(() => {
  'use strict';

  /* ---------------- Konstanta ---------------- */
  const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  const BLN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const YEAR = 2024, NDAYS = 366, ND1 = NDAYS + 1;
  const FRP_BINS = [[0, 5], [5, 10], [10, 20], [20, 50], [50, 100], [100, Infinity]];
  const FRP_LABELS = ['< 5', '5–10', '10–20', '20–50', '50–100', '≥ 100'];
  const FRP_COLORS = ['#f5a66b', '#f08a4b', '#e86a2a', '#d9501a', '#b83a10', '#7f230a'];
  const RAMP = ['#ece9e4', '#fbe0c9', '#f7bd91', '#f0925a', '#de6327', '#b8410f', '#7f230a'];
  const C = { ink: '#1a1a1a', text2: '#57534d', muted: '#78736b', bar: '#d9d5ce', barDim: '#efede9', ember: '#e8611a', grid: 'rgba(26,26,26,0.06)' };
  const MONO = '"Geist Mono", ui-monospace, Menlo, Consolas, monospace';
  const SANS = '"Geist", system-ui, -apple-system, sans-serif';
  const INDO = [[94.5, -11.5], [141.5, 6.5]];
  const BASE_TICK = 120; // ms per hari pada kecepatan 1×
  const ISLANDS = ['Sumatera', 'Jawa', 'Kalimantan', 'Sulawesi', 'Bali & Nusa Tenggara', 'Maluku & Papua'];
  const ISLAND_COLORS = ['#9c3a12', '#57534d', '#e8611a', '#f4c7a1', '#c98a5a', '#d9d5ce'];
  const islandOf = name => {
    if (/^Kalimantan/.test(name)) return 2;
    if (/^Sulawesi|Gorontalo/.test(name)) return 3;
    if (/Jawa|Jakarta|Banten|Yogyakarta/.test(name)) return 1;
    if (/Bali|Nusa Tenggara/.test(name)) return 4;
    if (/Maluku|Papua/.test(name)) return 5;
    return 0; // Aceh, Sumatera, Riau, Kepri, Jambi, Babel, Bengkulu, Lampung
  };
  const ROWH = 46;

  const monthOfDoy = new Uint8Array(NDAYS), monthStart = [], monthEnd = [];
  for (let m = 0; m < 12; m++) {
    const s = (Date.UTC(YEAR, m, 1) - Date.UTC(YEAR, 0, 1)) / 864e5;
    const e = (Date.UTC(YEAR, m + 1, 1) - Date.UTC(YEAR, 0, 1)) / 864e5 - 1;
    monthStart.push(s); monthEnd.push(e);
    for (let d = s; d <= e; d++) monthOfDoy[d] = m;
  }
  const dateOf = d => new Date(Date.UTC(YEAR, 0, 1 + d));
  const fmtDate = d => { const t = dateOf(d); return `${t.getUTCDate()} ${BULAN[t.getUTCMonth()]}`; };
  const fmtShort = d => { const t = dateOf(d); return `${t.getUTCDate()} ${BLN[t.getUTCMonth()]}`; };
  const fmtN = n => Math.round(n).toLocaleString('id-ID');
  const fmt1 = n => n.toLocaleString('id-ID', { maximumFractionDigits: 1 });
  const pct = (a, b) => b ? fmt1(100 * a / b) + '%' : '0%';
  const $ = id => document.getElementById(id);

  /* ---------------- State ---------------- */
  const state = { m0: 0, m1: 11, prov: -1, conf: 'all', dn: 'all', view: 'points', day: null, playing: false, speed: 1 };
  let D, N, P, PROV, PROV_ISLAND, GEO, ALLP, map, mapReady = false, timer = null;
  const charts = {};
  let pre = null;   // prefix sum per provinsi per hari
  let S = null;     // agregat statis untuk filter aktif
  let lastProvCnt = [];

  // Data dimuat dari data/hotspots.js dan data/provinsi.js (variabel global),
  // jadi index.html tetap jalan walau dibuka langsung tanpa server.
  new Promise((ok, fail) => {
    const hot = window.KARHUTLA_HOTSPOTS, geo = window.KARHUTLA_PROVINSI;
    hot && geo ? ok([hot, geo]) : fail(new Error('file data/hotspots.js atau data/provinsi.js tidak ditemukan'));
  }).then(([hot, geo]) => {
    D = hot; GEO = geo; N = hot.lat.length; PROV = hot.meta.provinces; P = PROV.length;
    ALLP = Array.from({ length: P }, (_, i) => i);
    PROV_ISLAND = PROV.map(islandOf);
    initFilters(); initNav(); initCharts(); initCalendar(); initRace(); initPlayer(); initMap(); initReveal();
    recompute(); render(true); countUpIntro();
  }).catch(err => { $('hero-lede').textContent = 'Gagal memuat data: ' + err.message; console.error(err); });

  /* ---------------- Agregasi ---------------- */
  const range = () => [monthStart[state.m0], monthEnd[state.m1]];
  const dayEnd = () => { const [d0, d1] = range(); return state.day == null ? d1 : Math.min(d1, Math.max(d0, state.day)); };
  const provList = () => state.prov >= 0 ? [state.prov] : ALLP;
  function okAttr(i) {
    if (state.conf === 'high' && D.conf[i] !== 1) return false;
    if (state.dn === 'day' && D.dn[i] !== 0) return false;
    if (state.dn === 'night' && D.dn[i] !== 1) return false;
    return true;
  }
  function recompute() {
    const cnt = new Int32Array(P * NDAYS), nig = new Int32Array(P * NDAYS);
    for (let i = 0; i < N; i++) {
      if (!okAttr(i)) continue;
      const k = D.prov[i] * NDAYS + D.doy[i];
      cnt[k]++; if (D.dn[i] === 1) nig[k]++;
    }
    const pc = new Int32Array(P * ND1);
    for (let p = 0; p < P; p++) { let r = 0; for (let d = 0; d < NDAYS; d++) { r += cnt[p * NDAYS + d]; pc[p * ND1 + d + 1] = r; } }
    pre = { cnt, nig, pc };

    const [d0, d1] = range();
    const daily = new Array(NDAYS).fill(0), nightM = new Array(12).fill(0), allM = new Array(12).fill(0);
    for (const p of provList()) for (let d = 0; d < NDAYS; d++) {
      const k = p * NDAYS + d; daily[d] += cnt[k]; allM[monthOfDoy[d]] += cnt[k]; nightM[monthOfDoy[d]] += nig[k];
    }
    const bins = new Array(FRP_BINS.length).fill(0);
    let night = 0, tot = 0;
    for (let i = 0; i < N; i++) {
      const d = D.doy[i];
      if (d < d0 || d > d1 || (state.prov >= 0 && D.prov[i] !== state.prov) || !okAttr(i)) continue;
      tot++; if (D.dn[i] === 1) night++;
      const f = D.frp[i];
      for (let b = 0; b < FRP_BINS.length; b++) if (f >= FRP_BINS[b][0] && f < FRP_BINS[b][1]) { bins[b]++; break; }
    }
    S = { daily, monthly: allM, nightPct: allM.map((v, m) => v ? 100 * nightM[m] / v : 0), bins, night, tot };
  }
  const sumP = (p, a, b) => b < a ? 0 : pre.pc[p * ND1 + b + 1] - pre.pc[p * ND1 + a];

  /* ---------------- Render ---------------- */
  function render(full) {
    const [d0, d1] = range();
    const de = dayEnd();
    const anim = state.day != null;

    let tot = 0; for (const p of provList()) tot += sumP(p, d0, de);
    let pk = d0; for (let d = d0; d <= de; d++) if (S.daily[d] > S.daily[pk]) pk = d;
    const mCnt = new Array(12).fill(0);
    for (let d = d0; d <= de; d++) mCnt[monthOfDoy[d]] += S.daily[d];
    let pm = state.m0; for (let m = state.m0; m <= state.m1; m++) if (mCnt[m] > mCnt[pm]) pm = m;
    const provCnt = ALLP.map(p => sumP(p, d0, de));
    lastProvCnt = provCnt;
    const ranked = ALLP.slice().sort((a, b) => provCnt[b] - provCnt[a] || a - b);
    const provSum = provCnt.reduce((a, b) => a + b, 0);

    // Judul hero
    const where = state.prov >= 0 ? `di ${PROV[state.prov]}` : 'di Indonesia';
    const periode = (state.m0 === 0 && state.m1 === 11) ? '2024' : state.m0 === state.m1 ? `${BULAN[state.m0]} 2024` : `${BULAN[state.m0]}–${BULAN[state.m1]} 2024`;
    $('hero-title').innerHTML = anim
      ? `Hingga ${fmtDate(de)}, satelit menangkap <span class="num">${fmtN(tot)}</span> titik api ${where}`
      : `Sepanjang ${periode}, satelit menangkap <span class="num">${fmtN(tot)}</span> titik api ${where}`;

    // KPI
    $('k-total-label').textContent = anim ? `Titik panas s.d. ${fmtShort(de)}` : 'Total titik panas';
    $('k-total').textContent = fmtN(tot);
    $('k-total-sub').textContent = state.prov >= 0 ? `${periode} · ${PROV[state.prov]}` : periode;
    $('k-peak').textContent = tot ? fmtShort(pk) : '–';
    $('k-peak-sub').textContent = tot ? `${fmtN(S.daily[pk])} titik dalam sehari` : 'belum ada titik panas';
    $('k-month').textContent = tot ? BULAN[pm] : '–';
    $('k-month-sub').textContent = tot ? `${fmtN(mCnt[pm])} titik · ${pct(mCnt[pm], tot)} dari total` : '';
    if (state.prov >= 0) {
      const r = ranked.indexOf(state.prov) + 1;
      $('k-prov-label').textContent = 'Provinsi dipilih';
      $('k-prov').textContent = PROV[state.prov];
      $('k-prov-sub').textContent = `peringkat ${r} dari ${P} · ${pct(provCnt[state.prov], provSum)} nasional`;
    } else {
      $('k-prov-label').textContent = 'Provinsi terbanyak';
      $('k-prov').textContent = provSum ? PROV[ranked[0]] : '–';
      $('k-prov-sub').textContent = provSum ? `${fmtN(provCnt[ranked[0]])} titik · ${pct(provCnt[ranked[0]], provSum)} dari total` : '';
    }

    // Grafik harian dan bulanan
    charts.daily._peak = tot ? pk : null;
    charts.daily._de = anim ? de : null;
    const curM = monthOfDoy[de];
    charts.month.data.datasets[0].backgroundColor = S.monthly.map((_, m) => {
      if (m < state.m0 || m > state.m1) return C.barDim;
      if (anim) return m === curM ? C.ember : (m < curM ? C.bar : C.barDim);
      return m === pm ? C.ember : C.bar;
    });

    const isl = new Array(ISLANDS.length).fill(0);
    provCnt.forEach((c, p) => { isl[PROV_ISLAND[p]] += c; });
    charts.island.data.datasets[0].data = isl;
    const selIsl = state.prov >= 0 ? PROV_ISLAND[state.prov] : -1;
    charts.island.data.datasets[0].backgroundColor = ISLAND_COLORS.map((c, k) => selIsl < 0 || k === selIsl ? c : c + '55');
    charts.island._total = isl.reduce((a, b) => a + b, 0);
    charts.island._isl = isl;

    if (full) {
      charts.island.update();
      charts.daily.data.datasets[0].data = S.daily;
      charts.daily.data.datasets[1].data = S.daily.map((_, d) => { let t = 0, n = 0; for (let k = Math.max(0, d - 3); k <= Math.min(NDAYS - 1, d + 3); k++) { t += S.daily[k]; n++; } return t / n; });
      charts.daily.update();
      charts.month.data.datasets[0].data = S.monthly;
      charts.month.update();
      charts.frp.data.datasets[0].data = S.bins; charts.frp.update();
      let nm = state.m0; for (let m = state.m0; m <= state.m1; m++) if (S.nightPct[m] > S.nightPct[nm]) nm = m;
      charts.dn.data.datasets[0].data = S.nightPct;
      charts.dn.data.datasets[0].backgroundColor = S.nightPct.map((_, m) => m < state.m0 || m > state.m1 ? C.barDim : (m === nm ? C.ember : C.bar));
      charts.dn.update();
      renderStory(tot, pk, mCnt, pm, provCnt, ranked, provSum);
      updateScope();
    } else {
      charts.daily.draw();
      charts.month.update('none');
      charts.island.update('none');
    }

    renderCalendar(de, full);
    renderRace(provCnt, ranked, de);
    renderMap(de);
    renderPlayer(de);
  }

  function renderStory(tot, pk, mCnt, pm, provCnt, ranked, provSum) {
    const months = []; for (let m = state.m0; m <= state.m1; m++) months.push(m);
    // Lede + bar porsi
    const share = $('share');
    if (!tot) { $('hero-lede').textContent = 'Tidak ada titik panas untuk kombinasi filter ini. Coba longgarkan filternya.'; share.hidden = true; }
    else {
      const k = Math.min(3, months.length);
      const top = months.slice().sort((a, b) => mCnt[b] - mCnt[a]).slice(0, k).sort((a, b) => a - b);
      const topSum = top.reduce((s, m) => s + mCnt[m], 0);
      const names = top.map(m => BULAN[m]);
      const joined = names.length > 1 ? names.slice(0, -1).join(', ') + ' dan ' + names[names.length - 1] : names[0];
      let lede;
      if (months.length >= 3) lede = `Api tidak muncul merata sepanjang tahun. ${joined} saja menyumbang <strong>${pct(topSum, tot)}</strong> dari semua titik panas. `;
      else lede = `Pada periode ini, hari terparah jatuh pada <strong>${fmtDate(pk)}</strong>. `;
      lede += state.prov >= 0
        ? `${PROV[state.prov]} menyumbang <strong>${pct(provCnt[state.prov], provSum)}</strong> titik panas nasional.`
        : `Provinsi dengan titik terbanyak adalah <strong>${PROV[ranked[0]]}</strong>.`;
      $('hero-lede').innerHTML = lede;
      share.hidden = months.length < 3;
      $('share-fill').style.width = (100 * topSum / tot).toFixed(1) + '%';
      $('share-label').textContent = `${top.map(m => BLN[m]).join(', ')} · ${pct(topSum, tot)}`;
    }

    // 01 Kapan
    if (tot) {
      const inRange = months.filter(m => mCnt[m] >= 0);
      const minM = inRange.slice().sort((a, b) => mCnt[a] - mCnt[b])[0];
      let t = `Puncaknya pada <strong>${fmtDate(pk)}</strong>, dengan ${fmtN(S.daily[pk])} titik panas dalam satu hari. <strong>${BULAN[pm]}</strong> jadi bulan terparah dengan ${pct(mCnt[pm], tot)} dari total.`;
      if (months.length > 1 && minM !== pm) t += ` Bulan paling sepi adalah ${BULAN[minM]}, hanya ${fmtN(mCnt[minM])} titik.`;
      $('ans-kapan').innerHTML = t;
    } else $('ans-kapan').textContent = 'Tidak ada titik panas pada periode ini.';

    // 02 Di mana
    if (state.prov >= 0) {
      const r = ranked.indexOf(state.prov) + 1;
      $('ans-dimana').innerHTML = `<strong>${PROV[state.prov]}</strong> berada di peringkat ${r} dari ${P} provinsi, dengan ${fmtN(provCnt[state.prov])} titik panas atau ${pct(provCnt[state.prov], provSum)} dari total nasional.`;
    } else if (provSum) {
      const [a, b, c] = ranked;
      const isl = new Array(ISLANDS.length).fill(0); provCnt.forEach((v, p) => { isl[PROV_ISLAND[p]] += v; });
      const ti = isl.indexOf(Math.max(...isl));
      $('ans-dimana').innerHTML = `<strong>${PROV[a]}</strong> paling banyak dengan ${fmtN(provCnt[a])} titik (${pct(provCnt[a], provSum)}). Bersama ${PROV[b]} dan ${PROV[c]}, tiga provinsi ini menyumbang <strong>${pct(provCnt[a] + provCnt[b] + provCnt[c], provSum)}</strong> dari seluruh titik panas. Dilihat per pulau, ${ISLANDS[ti]} menyumbang ${pct(isl[ti], provSum)}.`;
    } else $('ans-dimana').textContent = 'Tidak ada titik panas pada periode ini.';

    // 03 Seberapa besar
    if (S.tot) {
      const small = S.bins[0] + S.bins[1], big = S.bins[4] + S.bins[5];
      $('ans-besar').innerHTML = `Kebanyakan api tergolong kecil: <strong>${pct(small, S.tot)}</strong> titik punya kekuatan panas di bawah 10 MW. Api besar di atas 50 MW hanya ${pct(big, S.tot)}. Sebanyak ${pct(S.night, S.tot)} titik tertangkap pada malam hari, artinya api itu masih menyala saat satelit melintas dini hari.`;
    } else $('ans-besar').textContent = 'Tidak ada titik panas pada periode ini.';
  }

  /* ---------------- Count-up angka saat halaman dibuka ---------------- */
  function countUpIntro() {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const els = [$('k-total'), document.querySelector('#hero-title .num')].filter(Boolean);
    const targets = els.map(el => parseInt(el.textContent.replace(/\D/g, ''), 10) || 0);
    const t0 = performance.now(), dur = 1400;
    const step = now => {
      const t = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - t, 3);
      if (state.day != null) return; // berhenti kalau animasi waktu sudah diputar
      els.forEach((el, i) => { el.textContent = fmtN(targets[i] * e); });
      if (t < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  /* ---------------- Filter ---------------- */
  function initFilters() {
    const m0 = $('f-m0'), m1 = $('f-m1'), pv = $('f-prov');
    BULAN.forEach((b, i) => { m0.add(new Option(b, i)); m1.add(new Option(b, i)); });
    m0.value = 0; m1.value = 11;
    PROV.map((n, i) => [n, i]).sort((a, b) => a[0].localeCompare(b[0])).forEach(([n, i]) => pv.add(new Option(n, i)));
    m0.onchange = () => { state.m0 = +m0.value; if (state.m0 > state.m1) state.m1 = state.m0; apply(); };
    m1.onchange = () => { state.m1 = +m1.value; if (state.m1 < state.m0) state.m0 = state.m1; apply(); };
    pv.onchange = () => { state.prov = +pv.value; apply(); zoomToProv(); };
    $('f-conf').onchange = e => { state.conf = e.target.value; apply(); };
    $('f-dn').onchange = e => { state.dn = e.target.value; apply(); };
    $('f-reset').onclick = () => { Object.assign(state, { m0: 0, m1: 11, prov: -1, conf: 'all', dn: 'all' }); apply(); zoomToProv(); };
    if (window.matchMedia('(max-width: 760px)').matches) $('filters').open = false;
  }
  function syncControls() {
    $('f-m0').value = state.m0; $('f-m1').value = state.m1; $('f-prov').value = state.prov;
    $('f-conf').value = state.conf; $('f-dn').value = state.dn;
  }
  function apply() { stopAnim(); syncControls(); recompute(); render(true); }
  function setProv(p) { state.prov = state.prov === p ? -1 : p; apply(); zoomToProv(); }
  function setMonth(m) {
    if (state.m0 === m && state.m1 === m) { state.m0 = 0; state.m1 = 11; } else { state.m0 = state.m1 = m; }
    apply();
  }
  function updateScope() {
    const per = (state.m0 === 0 && state.m1 === 11) ? 'Jan–Des' : state.m0 === state.m1 ? BULAN[state.m0] : `${BLN[state.m0]}–${BLN[state.m1]}`;
    $('scope-text').textContent = `${per} · ${state.prov >= 0 ? PROV[state.prov] : 'Semua provinsi'}`;
  }

  /* ---------------- Navbar: indikator meluncur + scroll spy ---------------- */
  function moveIndicator(container, indicator, el) {
    if (!el) return;
    indicator.style.width = el.offsetWidth + 'px';
    indicator.style.transform = `translateX(${el.offsetLeft}px)`;
  }
  function initNav() {
    const links = [...document.querySelectorAll('.nav-links a')];
    const ind = $('nav-indicator'), box = $('nav-links');
    const setActive = id => {
      links.forEach(a => a.classList.toggle('active', a.dataset.sec === id));
      const a = links.find(x => x.dataset.sec === id);
      moveIndicator(box, ind, a);
      if (a && box.scrollWidth > box.clientWidth) box.scrollTo({ left: a.offsetLeft - box.clientWidth / 2 + a.offsetWidth / 2, behavior: 'smooth' });
    };
    let lock = 0;
    links.forEach(a => a.addEventListener('click', () => { setActive(a.dataset.sec); lock = Date.now() + 900; }));
    const io = new IntersectionObserver(es => {
      if (Date.now() < lock) return;
      es.forEach(e => { if (e.isIntersecting) setActive(e.target.id); });
    }, { rootMargin: '-40% 0px -55% 0px' });
    document.querySelectorAll('main > section').forEach(s => io.observe(s));
    window.addEventListener('resize', () => moveIndicator(box, ind, links.find(a => a.classList.contains('active'))));
    document.fonts && document.fonts.ready.then(() => setActive('ringkasan'));
    setActive('ringkasan');
    $('scope').onclick = () => {
      $('filters').open = true;
      document.getElementById('ringkasan').scrollIntoView({ behavior: 'smooth' });
      setTimeout(() => $('f-prov').focus({ preventScroll: true }), 500);
    };
  }
  function initReveal() {
    const els = document.querySelectorAll('.block .block-head, .block .card');
    if (!('IntersectionObserver' in window)) return;
    els.forEach((el, i) => { el.classList.add('reveal'); el.style.transitionDelay = (i % 3) * 50 + 'ms'; });
    const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -40px 0px' });
    els.forEach(el => io.observe(el));
  }

  /* ---------------- Tooltip ---------------- */
  const tip = () => $('tip');
  function showTip(html, x, y) {
    const t = tip(); t.innerHTML = html; t.hidden = false;
    const w = t.offsetWidth, h = t.offsetHeight;
    t.style.left = Math.min(window.innerWidth - w - 8, Math.max(8, x - w / 2)) + 'px';
    t.style.top = Math.max(8, y - h - 12) + 'px';
  }
  const hideTip = () => { tip().hidden = true; };

  /* ---------------- Grafik ---------------- */
  function initCharts() {
    Chart.defaults.color = C.muted;
    Chart.defaults.font.family = MONO;
    Chart.defaults.font.size = 11;
    Chart.defaults.borderColor = C.grid;
    Chart.defaults.scale.border = { display: false };
    Chart.defaults.animation.duration = 300;
    Chart.defaults.animation.easing = 'easeOutQuart';
    Chart.defaults.transitions.resize = { animation: { duration: 0 } };
    Chart.defaults.plugins.legend.display = false;
    Object.assign(Chart.defaults.plugins.tooltip, {
      backgroundColor: C.ink, titleColor: '#fff', bodyColor: '#fff', padding: 10, cornerRadius: 10, displayColors: false,
      titleFont: { family: SANS, size: 13, weight: '500' }, bodyFont: { family: MONO, size: 12 }
    });

    const legendLabels = { usePointStyle: true, pointStyle: 'rectRounded', boxWidth: 10, boxHeight: 10, padding: 16, color: C.text2, font: { family: SANS, size: 13 } };
    const timeOverlay = {
      id: 'timeOverlay',
      beforeDatasetsDraw(chart) {
        const { ctx, chartArea: a, scales: { x } } = chart;
        const [d0, d1] = range();
        ctx.save(); ctx.fillStyle = 'rgba(255,255,255,0.78)';
        const xl = x.getPixelForValue(d0) - 2, xr = x.getPixelForValue(d1) + 2;
        if (xl > a.left) ctx.fillRect(a.left, a.top, xl - a.left, a.bottom - a.top);
        if (xr < a.right) ctx.fillRect(xr, a.top, a.right - xr, a.bottom - a.top);
        ctx.restore();
      },
      afterDatasetsDraw(chart) {
        const { ctx, chartArea: a, scales: { x } } = chart;
        if (chart._de != null) {
          const px = x.getPixelForValue(chart._de) + 2;
          ctx.save();
          ctx.fillStyle = 'rgba(255,255,255,0.72)'; ctx.fillRect(px, a.top, a.right - px, a.bottom - a.top);
          ctx.strokeStyle = C.ink; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(px, a.top); ctx.lineTo(px, a.bottom); ctx.stroke();
          ctx.restore();
          return;
        }
        const pk = chart._peak;
        const el = pk != null && chart.getDatasetMeta(0).data[pk];
        if (!el) return;
        ctx.save();
        ctx.fillStyle = 'rgba(232,97,26,0.18)'; ctx.beginPath(); ctx.arc(el.x, el.y - 10, 8, 0, 7); ctx.fill();
        ctx.fillStyle = C.ember; ctx.beginPath(); ctx.arc(el.x, el.y - 10, 4.5, 0, 7); ctx.fill();
        const label = `${fmtShort(pk)} · ${fmtN(chart.data.datasets[0].data[pk])} titik`;
        ctx.font = `500 12px ${SANS}`; ctx.fillStyle = C.ink; ctx.textBaseline = 'middle';
        const right = el.x + 16 + ctx.measureText(label).width < a.right;
        ctx.textAlign = right ? 'left' : 'right';
        ctx.fillText(label, right ? el.x + 16 : el.x - 16, el.y - 10);
        ctx.restore();
      }
    };

    charts.daily = new Chart($('c-daily'), {
      data: {
        labels: Array.from({ length: NDAYS }, (_, d) => fmtShort(d)),
        datasets: [
          { type: 'bar', label: 'Per hari', data: [], backgroundColor: C.bar, hoverBackgroundColor: C.text2, barPercentage: 1, categoryPercentage: 0.86, order: 2 },
          { type: 'line', label: 'Rata-rata 7 hari', data: [], borderColor: C.ember, borderWidth: 2.25, pointRadius: 0, pointHoverRadius: 4, pointHoverBackgroundColor: C.ember, tension: 0.35, order: 1 }
        ]
      },
      options: {
        maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        layout: { padding: { top: 24 } },
        scales: {
          x: { grid: { display: false }, ticks: { autoSkip: false, maxRotation: 0, callback: v => dateOf(v).getUTCDate() === 1 ? BLN[dateOf(v).getUTCMonth()] : '' } },
          y: { beginAtZero: true, ticks: { maxTicksLimit: 5, callback: v => fmtN(v) } }
        },
        plugins: {
          // Legend bisa diklik untuk menyembunyikan/menampilkan batang harian atau garis rata-rata
          legend: { display: true, position: 'top', align: 'end', labels: legendLabels },
          tooltip: { callbacks: { title: it => `${fmtDate(it[0].dataIndex)} ${YEAR}`, label: it => `${it.dataset.label}: ${fmtN(it.parsed.y)} titik` } }
        },
        onClick: (e, els) => { if (els.length) setMonth(monthOfDoy[els[0].index]); }
      },
      plugins: [timeOverlay]
    });

    const smallBar = (id, labels, extra) => new Chart($(id), {
      type: 'bar',
      data: { labels, datasets: [{ data: [], backgroundColor: C.bar, hoverBackgroundColor: C.text2, borderRadius: 6, barPercentage: 0.64 }] },
      options: Object.assign({ maintainAspectRatio: false, scales: { x: { grid: { display: false } }, y: { beginAtZero: true, ticks: { maxTicksLimit: 4, callback: v => fmtN(v) } } } }, extra)
    });
    charts.month = smallBar('c-month', BLN, {
      plugins: { tooltip: { callbacks: { title: it => BULAN[it[0].dataIndex], label: it => `${fmtN(it.parsed.y)} titik panas` } } },
      onClick: (e, els) => { if (els.length) setMonth(els[0].index); },
      onHover: (e, els) => { e.native.target.style.cursor = els.length ? 'pointer' : 'default'; }
    });
    charts.frp = smallBar('c-frp', FRP_LABELS, {
      plugins: { tooltip: { callbacks: { title: it => `FRP ${it[0].label} MW`, label: it => { const t = it.dataset.data.reduce((a, b) => a + b, 0); return `${fmtN(it.parsed.y)} titik (${pct(it.parsed.y, t)})`; } } } }
    });
    charts.frp.data.datasets[0].backgroundColor = FRP_COLORS;
    // Doughnut: porsi titik panas per pulau besar (legend bisa diklik)
    const donutCenter = {
      id: 'donutCenter',
      afterDraw(chart) {
        const m = chart.getDatasetMeta(0).data[0]; if (!m) return;
        const { ctx } = chart;
        const shown = (chart._isl || []).reduce((s, v, k) => s + (chart.getDataVisibility(k) ? v : 0), 0);
        ctx.save(); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillStyle = C.ink; ctx.font = `500 28px ${SANS}`; ctx.fillText(fmtN(shown), m.x, m.y - 8);
        ctx.fillStyle = C.muted; ctx.font = `13px ${SANS}`; ctx.fillText('titik panas', m.x, m.y + 18);
        ctx.restore();
      }
    };
    charts.island = new Chart($('c-island'), {
      type: 'doughnut',
      data: { labels: ISLANDS, datasets: [{ data: [], backgroundColor: ISLAND_COLORS, borderColor: '#fff', borderWidth: 3, hoverOffset: 8, borderRadius: 4 }] },
      options: {
        maintainAspectRatio: false, cutout: '66%', layout: { padding: 8 },
        plugins: {
          legend: { display: true, position: 'bottom', labels: Object.assign({}, legendLabels, { pointStyle: 'circle', padding: 12 }) },
          tooltip: { callbacks: { label: it => { const t = chart_total(it.chart); return `${fmtN(it.parsed)} titik (${pct(it.parsed, t)})`; } } }
        }
      },
      plugins: [donutCenter]
    });
    const chart_total = ch => (ch._isl || []).reduce((s, v, k) => s + (ch.getDataVisibility(k) ? v : 0), 0);

    charts.dn = smallBar('c-dn', BLN.map(b => b[0]), {
      scales: { x: { grid: { display: false } }, y: { beginAtZero: true, ticks: { maxTicksLimit: 4, callback: v => v + '%' } } },
      plugins: { tooltip: { callbacks: { title: it => BULAN[it[0].dataIndex], label: it => `${fmt1(it.parsed.y)}% tertangkap malam hari` } } }
    });
  }

  /* ---------------- Kalender (calendar heatmap) ---------------- */
  const CAL = { step: 17, size: 14, left: 30, top: 22, cells: [] };
  function initCalendar() {
    const ns = 'http://www.w3.org/2000/svg';
    const W = CAL.left + 53 * CAL.step, H = CAL.top + 7 * CAL.step;
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', 'Kalender jumlah titik panas per hari sepanjang 2024');
    ['Sen', '', 'Rab', '', 'Jum', '', ''].forEach((t, i) => {
      if (!t) return; const tx = document.createElementNS(ns, 'text');
      tx.setAttribute('x', 0); tx.setAttribute('y', CAL.top + i * CAL.step + 11); tx.textContent = t; svg.appendChild(tx);
    });
    for (let m = 0; m < 12; m++) {
      const tx = document.createElementNS(ns, 'text');
      tx.setAttribute('x', CAL.left + Math.floor(monthStart[m] / 7) * CAL.step); tx.setAttribute('y', 12); tx.textContent = BLN[m]; svg.appendChild(tx);
    }
    for (let d = 0; d < NDAYS; d++) { // 1 Jan 2024 = Senin
      const r = document.createElementNS(ns, 'rect');
      r.setAttribute('x', CAL.left + Math.floor(d / 7) * CAL.step); r.setAttribute('y', CAL.top + (d % 7) * CAL.step);
      r.setAttribute('width', CAL.size); r.setAttribute('height', CAL.size); r.setAttribute('rx', 3);
      r.setAttribute('class', 'day'); r.dataset.d = d; r.setAttribute('fill', RAMP[0]);
      svg.appendChild(r); CAL.cells.push(r);
    }
    svg.addEventListener('mousemove', e => {
      const r = e.target.closest && e.target.closest('rect.day'); if (!r) { hideTip(); return; }
      const d = +r.dataset.d; showTip(`<b>${fmtDate(d)} ${YEAR}</b><br>${fmtN(S.daily[d])} titik panas`, e.clientX, e.clientY);
    });
    svg.addEventListener('mouseleave', hideTip);
    svg.addEventListener('click', e => { const r = e.target.closest && e.target.closest('rect.day'); if (r) { hideTip(); setMonth(monthOfDoy[+r.dataset.d]); } });
    $('calendar').appendChild(svg);
    $('cal-legend').innerHTML = '<span>Sedikit</span>' + RAMP.slice(1).map(c => `<i style="background:${c}"></i>`).join('') + '<span>Banyak</span>';
  }
  let calMax = 1;
  function renderCalendar(de, full) {
    const [d0, d1] = range();
    if (full) { calMax = 1; for (let d = d0; d <= d1; d++) calMax = Math.max(calMax, S.daily[d]); }
    for (let d = 0; d < NDAYS; d++) {
      const v = S.daily[d], cell = CAL.cells[d];
      const inR = d >= d0 && d <= d1;
      let fill = RAMP[0];
      if (v > 0 && d <= de) fill = RAMP[Math.min(6, 1 + Math.floor(Math.sqrt(v / calMax) * 5.999))];
      if (cell._f !== fill) { cell.setAttribute('fill', fill); cell._f = fill; }
      const op = inR ? 1 : 0.35;
      if (cell._o !== op) { cell.setAttribute('fill-opacity', op); cell._o = op; }
    }
  }

  /* ---------------- Bar chart race ---------------- */
  const raceRows = [];
  function initRace() {
    const box = $('race');
    for (let p = 0; p < P; p++) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'race-row'; b.dataset.p = p; b.setAttribute('role', 'listitem');
      b.innerHTML = `<span class="rk"></span><span class="nm"></span><span class="track"><span class="bar"></span><span class="val"></span></span>`;
      b.style.transform = `translateY(${10 * ROWH}px)`; b.style.opacity = 0;
      b.onclick = () => setProv(p);
      box.appendChild(b);
      raceRows.push({ el: b, rk: b.querySelector('.rk'), nm: b.querySelector('.nm'), bar: b.querySelector('.bar'), val: b.querySelector('.val') });
    }
    $('race-play').onclick = () => state.playing ? pauseAnim() : startAnim();
  }
  function renderRace(provCnt, ranked, de) {
    let shown = ranked.slice(0, 10);
    if (state.prov >= 0 && !shown.includes(state.prov)) shown = [...shown.slice(0, 9), state.prov];
    const max = Math.max(1, ...shown.map(p => provCnt[p]));
    const lead = ranked[0];
    $('race').style.setProperty('--race-dur', state.playing ? Math.round(BASE_TICK / state.speed * 2.5) + 'ms' : '500ms');
    for (let p = 0; p < P; p++) {
      const R = raceRows[p], pos = shown.indexOf(p);
      if (pos < 0) { R.el.style.transform = `translateY(${10 * ROWH}px)`; R.el.style.opacity = 0; R.el.tabIndex = -1; continue; }
      R.el.style.transform = `translateY(${pos * ROWH}px)`; R.el.style.opacity = 1; R.el.tabIndex = 0;
      R.rk.textContent = ranked.indexOf(p) + 1;
      const isLead = p === lead && provCnt[p] > 0;
      R.nm.innerHTML = PROV[p] + (isLead && state.prov < 0 ? '<i class="ember" aria-hidden="true"></i>' : '');
      R.el.classList.toggle('lead', isLead && state.prov < 0);
      R.el.classList.toggle('sel', p === state.prov);
      const r = 0.84 * provCnt[p] / max;
      R.bar.style.transform = `scaleX(${Math.max(0.004, r).toFixed(4)})`;
      R.val.textContent = fmtN(provCnt[p]);
      R.val.style.transform = `translateX(${(r * R.bar.parentElement.clientWidth).toFixed(1)}px)`;
      R.el.setAttribute('aria-label', `${PROV[p]}, ${fmtN(provCnt[p])} titik panas`);
    }
    const [d0, d1] = range();
    $('race-stamp').textContent = state.day != null ? fmtShort(de) : (state.m0 === state.m1 ? BLN[state.m0] : `${BLN[state.m0]}–${BLN[state.m1]}`);
  }

  /* ---------------- Pemutar animasi ---------------- */
  function initPlayer() {
    $('play').onclick = () => state.playing ? pauseAnim() : startAnim();
    $('exit').onclick = () => stopAnim(true);
    $('slider').addEventListener('input', e => { pauseAnim(); state.day = +e.target.value; render(false); });
    document.querySelectorAll('.speed button').forEach(b => b.onclick = () => {
      state.speed = +b.dataset.speed;
      document.querySelectorAll('.speed button').forEach(x => x.classList.toggle('active', x === b));
      if (state.playing) { clearInterval(timer); timer = setInterval(tick, BASE_TICK / state.speed); }
    });
  }
  function startAnim() {
    const [d0, d1] = range();
    if (state.day == null || state.day >= d1) state.day = d0;
    state.playing = true;
    clearInterval(timer); timer = setInterval(tick, BASE_TICK / state.speed);
    render(false);
  }
  function tick() {
    const [, d1] = range();
    state.day += 1;
    if (state.day >= d1) { state.day = d1; pauseAnim(); }
    render(false);
  }
  function pauseAnim() {
    clearInterval(timer); timer = null;
    if (!state.playing) return;
    state.playing = false;
    render(false);
  }
  function stopAnim(rerender) {
    clearInterval(timer); timer = null; state.playing = false;
    const was = state.day != null; state.day = null;
    if (rerender && was) render(true);
  }
  function renderPlayer(de) {
    const [d0, d1] = range();
    const anim = state.day != null;
    const s = $('slider');
    s.min = d0; s.max = d1; s.value = de;
    s.style.setProperty('--p', (d1 > d0 ? 100 * (de - d0) / (d1 - d0) : 100) + '%');
    ['play', 'race-play'].forEach(id => $(id).classList.toggle('playing', state.playing));
    $('play').setAttribute('aria-label', state.playing ? 'Jeda animasi' : 'Putar animasi');
    $('race-play-label').textContent = state.playing ? 'Jeda' : (anim ? 'Lanjutkan' : 'Putar balapan');
    $('exit').hidden = !anim;
    if (!anim) {
      $('player-date').textContent = 'Putar untuk melihat api hari demi hari';
      $('player-count').textContent = '';
    } else {
      let w = 0; for (let d = Math.max(d0, de - 6); d <= de; d++) w += S.daily[d];
      $('player-date').textContent = `${fmtDate(de)} ${YEAR}`;
      $('player-count').textContent = `${fmtN(w)} titik dalam 7 hari terakhir`;
    }
  }

  /* ---------------- Peta ---------------- */
  function initMap() {
    const feats = new Array(N);
    for (let i = 0; i < N; i++) feats[i] = { type: 'Feature', geometry: { type: 'Point', coordinates: [D.lon[i], D.lat[i]] }, properties: { i, d: D.doy[i], p: D.prov[i], c: D.conf[i], n: D.dn[i], f: D.frp[i] } };
    map = new maplibregl.Map({
      container: 'map',
      // Peta dasar OpenFreeMap: gratis, tanpa API key, tanpa registrasi
      style: 'https://tiles.openfreemap.org/styles/positron',
      bounds: INDO, fitBoundsOptions: { padding: mapPad() },
      maxBounds: [[78, -25], [158, 20]], attributionControl: { compact: true }, dragRotate: true
    });
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
    let userMoved = false;
    map.on('dragstart', () => { userMoved = true; });
    map.on('wheel', () => { userMoved = true; });
    const fitIndo = () => { if (!userMoved && state.prov < 0 && state.view !== '3d') map.fitBounds(INDO, { padding: mapPad(), duration: 0 }); };
    new ResizeObserver(() => { map.resize(); fitIndo(); }).observe(document.querySelector('.map-card'));
    map.on('load', () => {
      fitIndo();
      map.addSource('prov', { type: 'geojson', data: GEO });
      map.addSource('pts', { type: 'geojson', data: { type: 'FeatureCollection', features: feats } });
      map.addSource('grid', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
      // Lapisan provinsi diletakkan di bawah label nama tempat dari peta dasar
      const firstLabel = (map.getStyle().layers.find(l => l.type === 'symbol') || {}).id;
      map.addLayer({ id: 'prov-land', type: 'fill', source: 'prov', paint: { 'fill-color': '#fbfaf8', 'fill-opacity': 0.35 } }, firstLabel);
      map.addLayer({ id: 'prov-fill', type: 'fill', source: 'prov', paint: {
        'fill-color': ['interpolate', ['linear'], ['coalesce', ['feature-state', 'v'], 0], 0, '#f6f3ee', 0.02, '#fbe0c9', 0.15, '#f7bd91', 0.4, '#f0925a', 0.7, '#de6327', 1, '#b8410f'],
        'fill-opacity': 0 } }, firstLabel);
      map.addLayer({ id: 'prov-line', type: 'line', source: 'prov', paint: {
        'line-color': ['case', ['boolean', ['feature-state', 'sel'], false], C.ink, 'rgba(26,26,26,0.2)'],
        'line-width': ['case', ['boolean', ['feature-state', 'sel'], false], 2, 0.6] } }, firstLabel);
      map.addLayer({ id: 'heat', type: 'heatmap', source: 'pts', layout: { visibility: 'none' }, paint: {
        'heatmap-weight': ['interpolate', ['linear'], ['get', 'f'], 0, 0.045, 50, 0.2],
        'heatmap-intensity': ['interpolate', ['linear'], ['zoom'], 3, 0.45, 6, 0.9, 9, 1.8],
        'heatmap-radius': ['interpolate', ['linear'], ['zoom'], 3, 5, 6, 10, 9, 18],
        'heatmap-color': ['interpolate', ['linear'], ['heatmap-density'], 0, 'rgba(255,255,255,0)', 0.15, '#fbd9bd', 0.4, '#f5a46a', 0.65, '#e5682a', 0.85, '#b83a10', 1, '#7f230a'],
        'heatmap-opacity': 0.92 } });
      map.addLayer({ id: 'pts-old', type: 'circle', source: 'pts', layout: { visibility: 'none' }, paint: {
        'circle-color': '#c98a63', 'circle-opacity': 0.22,
        'circle-radius': ['interpolate', ['linear'], ['zoom'], 4, 1.1, 8, 3] } });
      map.addLayer({ id: 'pts', type: 'circle', source: 'pts', paint: {
        'circle-color': ['step', ['get', 'f'], FRP_COLORS[0], 5, FRP_COLORS[1], 10, FRP_COLORS[2], 20, FRP_COLORS[3], 50, FRP_COLORS[4], 100, FRP_COLORS[5]],
        'circle-radius': ['interpolate', ['linear'], ['zoom'], 4, 1.6, 7, 3.2, 10, 6],
        'circle-opacity': 0.9, 'circle-stroke-color': 'rgba(255,255,255,0.6)', 'circle-stroke-width': ['interpolate', ['linear'], ['zoom'], 4, 0, 7, 0.6] } });
      map.addLayer({ id: 'grid3d', type: 'fill-extrusion', source: 'grid', layout: { visibility: 'none' }, paint: {
        'fill-extrusion-color': ['interpolate', ['linear'], ['get', 'r'], 0, '#fbe0c9', 0.1, '#f7bd91', 0.3, '#f0925a', 0.6, '#de6327', 1, '#8a2a0c'],
        'fill-extrusion-height': ['get', 'h'], 'fill-extrusion-opacity': 0.92 } });

      map.on('click', 'pts', e => {
        const i = e.features[0].properties.i, f = D.frp[i];
        const size = f < 10 ? 'kecil' : f < 50 ? 'sedang' : 'besar';
        new maplibregl.Popup({ maxWidth: '280px', offset: 8 }).setLngLat(e.lngLat).setHTML(
          `<div class="pop-title">${fmtDate(D.doy[i])} ${YEAR}, ${String(D.hr[i]).padStart(2, '0')}.xx WIB</div>` +
          row('Provinsi', PROV[D.prov[i]]) + row('Kekuatan panas', `${fmt1(f)} MW (api ${size})`) +
          row('Waktu', D.dn[i] ? 'malam hari' : 'siang hari') + row('Keyakinan satelit', D.conf[i] ? 'tinggi' : 'nominal') +
          row('Koordinat', `${D.lat[i].toFixed(3)}, ${D.lon[i].toFixed(3)}`)).addTo(map);
        e.originalEvent._handled = true;
      });
      map.on('click', 'prov-land', e => { if (!e.originalEvent._handled) setProv(e.features[0].id); });
      map.on('mousemove', 'prov-land', e => {
        map.getCanvas().style.cursor = 'pointer';
        if (state.view !== 'choro' && state.view !== '3d') return;
        const f = e.features[0];
        showTip(`<b>${f.properties.name}</b><br>${fmtN(lastProvCnt[f.id] || 0)} titik panas`, e.originalEvent.clientX, e.originalEvent.clientY);
      });
      map.on('mouseleave', 'prov-land', () => { map.getCanvas().style.cursor = ''; hideTip(); });
      map.on('mouseenter', 'pts', () => { map.getCanvas().style.cursor = 'pointer'; });
      mapReady = true;
      applyView(); render(false);
    });

    const modes = [...document.querySelectorAll('.map-modes button')];
    const segInd = document.querySelector('.seg-indicator');
    const place = () => moveIndicator(null, segInd, modes.find(b => b.classList.contains('active')));
    modes.forEach(b => b.onclick = () => {
      modes.forEach(x => x.classList.toggle('active', x === b));
      state.view = b.dataset.view; place(); applyView(); render(false);
    });
    place(); window.addEventListener('resize', place);
    document.fonts && document.fonts.ready.then(place);
  }
  function mapPad() { const m = window.innerWidth < 760; return m ? { top: 110, bottom: 150, left: 12, right: 12 } : { top: 72, bottom: 104, left: 24, right: 24 }; }
  const row = (k, v) => `<div class="pop-row"><span>${k}</span><span>${v}</span></div>`;

  function attrFilter() {
    const f = [];
    if (state.prov >= 0) f.push(['==', ['get', 'p'], state.prov]);
    if (state.conf === 'high') f.push(['==', ['get', 'c'], 1]);
    if (state.dn !== 'all') f.push(['==', ['get', 'n'], state.dn === 'night' ? 1 : 0]);
    return f;
  }
  const dayFilter = (a, b) => ['all', ['>=', ['get', 'd'], a], ['<=', ['get', 'd'], b], ...attrFilter()];

  function applyView() {
    if (!mapReady) return;
    const v = state.view;
    map.setLayoutProperty('pts', 'visibility', v === 'points' ? 'visible' : 'none');
    map.setLayoutProperty('heat', 'visibility', v === 'heat' ? 'visible' : 'none');
    map.setLayoutProperty('grid3d', 'visibility', v === '3d' ? 'visible' : 'none');
    map.setPaintProperty('prov-fill', 'fill-opacity', v === 'choro' ? 0.92 : 0);
    if (v === '3d' && state.prov < 0) map.easeTo({ center: [117.5, -2.6], zoom: map.getZoom() + 0.35, pitch: 55, bearing: -12, duration: 900 });
    else if (v === '3d') map.easeTo({ pitch: 55, bearing: -12, duration: 900 });
    else if (map.getPitch() > 0) { map.easeTo({ pitch: 0, bearing: 0, duration: 500 }); setTimeout(zoomToProv, 520); }
  }

  function renderMap(de) {
    if (!mapReady) return;
    const [d0] = range();
    const anim = state.day != null;
    map.setLayoutProperty('pts-old', 'visibility', anim && state.view === 'points' ? 'visible' : 'none');
    if (anim) {
      map.setFilter('pts', dayFilter(Math.max(d0, de - 6), de));
      map.setFilter('pts-old', dayFilter(d0, de - 7));
    } else map.setFilter('pts', dayFilter(d0, de));
    map.setFilter('heat', dayFilter(d0, de));

    const max = Math.max(1, ...lastProvCnt);
    lastProvCnt.forEach((c, i) => map.setFeatureState({ source: 'prov', id: i }, { v: c / max, sel: i === state.prov }));
    if (state.view === '3d') buildGrid(d0, de);
    drawLegend(max);
  }

  function buildGrid(d0, de) {
    const cells = new Map();
    for (let i = 0; i < N; i++) {
      const d = D.doy[i];
      if (d < d0 || d > de || (state.prov >= 0 && D.prov[i] !== state.prov) || !okAttr(i)) continue;
      const k = Math.floor(D.lon[i] * 4) * 1000 + Math.floor(D.lat[i] * 4);
      cells.set(k, (cells.get(k) || 0) + 1);
    }
    let max = 1; cells.forEach(v => { if (v > max) max = v; });
    const feats = [];
    cells.forEach((v, k) => {
      const gx = Math.round(k / 1000), gy = k - gx * 1000;
      const x0 = gx / 4 + 0.02, y0 = gy / 4 + 0.02, x1 = (gx + 1) / 4 - 0.02, y1 = (gy + 1) / 4 - 0.02;
      feats.push({ type: 'Feature', properties: { r: v / max, h: 3000 + 320000 * Math.pow(v / max, 0.7) }, geometry: { type: 'Polygon', coordinates: [[[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]]] } });
    });
    map.getSource('grid').setData({ type: 'FeatureCollection', features: feats });
    buildGrid.max = max;
  }

  function drawLegend(max) {
    const el = $('legend'), anim = state.day != null;
    const grad = cs => `<div class="bar" style="background:linear-gradient(90deg,${cs.join(',')})"></div>`;
    if (state.view === 'points') {
      el.innerHTML = 'Kekuatan panas api (MW)' + grad(FRP_COLORS) + '<div class="ends"><span>kecil</span><span>besar</span></div>' +
        (anim ? '<div class="ends" style="margin-top:6px"><span>terang = 7 hari terakhir</span></div>' : '');
    } else if (state.view === 'heat') {
      el.innerHTML = 'Kepadatan titik panas' + grad(['#fbd9bd', '#f5a46a', '#e5682a', '#b83a10', '#7f230a']) + '<div class="ends"><span>jarang</span><span>padat</span></div>';
    } else if (state.view === 'choro') {
      el.innerHTML = 'Titik panas per provinsi' + grad(['#f6f3ee', '#fbe0c9', '#f7bd91', '#f0925a', '#de6327', '#b8410f']) + `<div class="ends"><span>0</span><span>${fmtN(max)}</span></div>`;
    } else {
      el.innerHTML = 'Tinggi kolom = jumlah titik<br><span style="color:var(--muted)">per kotak ±28 km</span>' + grad(['#fbe0c9', '#f0925a', '#de6327', '#8a2a0c']) + `<div class="ends"><span>1</span><span>${fmtN(buildGrid.max || 1)}</span></div>`;
    }
  }

  function zoomToProv() {
    if (!mapReady) return;
    if (state.prov < 0) { map.fitBounds(INDO, { padding: mapPad(), duration: 700 }); return; }
    let x0 = 180, y0 = 90, x1 = -180, y1 = -90;
    const walk = c => { if (typeof c[0] === 'number') { x0 = Math.min(x0, c[0]); x1 = Math.max(x1, c[0]); y0 = Math.min(y0, c[1]); y1 = Math.max(y1, c[1]); } else c.forEach(walk); };
    walk(GEO.features[state.prov].geometry.coordinates);
    map.fitBounds([[x0, y0], [x1, y1]], { padding: { top: 90, bottom: 130, left: 60, right: 60 }, duration: 800 });
  }
})();
