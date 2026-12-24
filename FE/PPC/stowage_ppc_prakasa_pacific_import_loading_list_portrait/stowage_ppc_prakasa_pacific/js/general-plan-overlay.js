// General Plan overlay PPC: dimuat dan diperbarui lewat AJAX tanpa merefresh halaman.
// Ditampilkan di dalam halaman PPC saat tombol General Plan ditekan.
(() => {
  const BAY_IDS = [13, 11, 9, 7, 5, 3, 1, 'AH'];
  const ALLOWED_SLOTS = [2, 3, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16];
  const BAY_SLOTS = { AH: [4, 3], 13: [5, 6, 7, 8] };
  const SYNC_INTERVAL_MS = 3000;
  const REMOTE_API_BASE = 'https://wrench-regular-glitzy.ngrok-free.dev/api';
  const LOCAL_API_BASE = 'http://127.0.0.1:8000/api';
  const pageParams = new URLSearchParams(location.search);
  const requestedBase = pageParams.get('apiBase');
  const API_BASE = requestedBase
    ? requestedBase.replace(/\/+$/, '') + (/\/api$/.test(requestedBase.replace(/\/+$/, '')) ? '' : '/api')
    : (location.protocol === 'file:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')
      ? LOCAL_API_BASE
      : REMOTE_API_BASE;

  let overlayEl = null;
  let lastSignature = '';
  let syncInFlight = false;
  let refreshQueued = false;
  let pollTimer = null;

  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));

  const pick = (obj, keys, fallback = '') => {
    for (const key of keys) {
      const value = obj?.[key];
      if (value !== undefined && value !== null && String(value).trim() !== '') return value;
    }
    return fallback;
  };

  function fmtDate(v) {
    if (!v) return '-';
    const s = String(v).trim();
    const m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (m) return `${m[3]}-${m[2]}-${m[1]}`;
    const d = new Date(s);
    if (!Number.isNaN(d.getTime())) {
      return `${String(d.getDate()).padStart(2, '0')}-${String(d.getMonth() + 1).padStart(2, '0')}-${d.getFullYear()}`;
    }
    return s;
  }

  const normalizeSize = (v) => {
    const ft = Number(String(v ?? '').match(/\d+/)?.[0] || 20);
    if (ft === 40) return '40 FT';
    if (ft === 21) return '21 FT';
    return '20 FT';
  };

  const fromApiBay = (bay) => Number(bay) === 99 ? 'AH' : Number(bay);
  const baysEqual = (a, b) => String(a) === String(b);

  function mapPositions(positions) {
    return positions.map((p) => {
      const c = p.container || p.containers || {};
      return {
        bay: fromApiBay(p.bay),
        slot: Number(p.slot),
        size: normalizeSize(c.size_ft ?? c.feet ?? c.size),
        dir40: p.dir40 || null,
        number: String(c.container_no || c.number || '')
      };
    });
  }

  function signatureOf(positions) {
    return positions.map((p) => [
      p.id ?? '', p.container_id ?? '', p.bay ?? '', p.slot ?? '',
      p.cell_no ?? '', p.dir40 ?? '', JSON.stringify(p.container || {})
    ].join('|')).sort().join(';');
  }

  function getPartnerBayFor40Ft(record) {
    if (!record || record.size !== '40 FT' || record.bay === 'AH') return null;
    const numBay = Number(record.bay);
    if (record.dir40 === 'forward') return numBay - 2 >= 1 ? numBay - 2 : null;
    return numBay + 2 <= 11 ? numBay + 2 : null;
  }

  function getBlockingRecord(records, bay, slot) {
    if (bay === 'AH') return null;
    const numBay = Number(bay);
    const numSlot = Number(slot);
    if (numBay < 1 || numBay > 11) return null;
    return records.find((x) => {
      if (x.size !== '40 FT' || Number(x.slot) !== numSlot) return false;
      const partnerBay = getPartnerBayFor40Ft(x);
      return partnerBay !== null && Number(partnerBay) === numBay;
    }) || null;
  }

  function colorClass(size, isBlocked) {
    if (size === '40 FT') return isBlocked ? 'bg-amber-300 border-amber-500' : 'bg-amber-400 border-amber-500';
    if (size === '21 FT') return 'bg-violet-400 border-violet-500';
    return 'bg-sky-400 border-sky-500';
  }

  function resolveCell(b, slot, records, tierLabel) {
    const rec = records.find((x) => baysEqual(x.bay, b) && Number(x.slot) === Number(slot));
    const blocker = !rec ? getBlockingRecord(records, b, slot) : null;
    const active = rec || blocker;
    const filled = Boolean(active);
    const blocked = Boolean(!rec && blocker);
    const cls = filled ? colorClass(active.size, blocked) : 'bg-white border-slate-300';
    const title = filled
      ? `${active.size}${blocked ? ' (pasangan 40 FT)' : ''}${active.number ? ' - ' + active.number : ''}`
      : `Kosong (${tierLabel})`;
    const mark = blocked
      ? '<svg class="absolute inset-0 h-full w-full text-amber-800/50" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path d="M 15 15 L 85 85 M 85 15 L 15 85" fill="none" stroke="currentColor" stroke-width="8" stroke-linecap="round"/></svg>'
      : '';
    const key = filled ? `${active.size}|${blocked ? '1' : '0'}|${active.number || ''}` : '0';
    return { cls, title, mark, key };
  }

  function renderBay(b, records) {
    const slots = BAY_SLOTS[b] || ALLOWED_SLOTS;
    const has = (slot) => slots.includes(slot);
    const cell = (slot, tierLabel) => {
      if (!has(slot)) return '<div class="bay-cell"></div>';
      const state = resolveCell(b, slot, records, tierLabel);
      return `<div class="bay-cell relative border ${state.cls}" data-gp-cell="${b}-${slot}" data-gp-state="${esc(state.key)}" title="${esc(state.title)}">${state.mark}</div>`;
    };
    const label = (t) => `<div class="bay-cell flex items-center justify-center text-[10px] font-semibold text-slate-600 sm:text-xs">${t}</div>`;
    const empty = () => '<div class="bay-cell"></div>';
    const display = b === 'AH' ? 'AFTER HATCH'
      : (b === 13 ? 'BAY 13'
      : (b === 1 ? 'BAY 01'
      : `BAY (${String(b - 1).padStart(2, '0')}) ${String(b).padStart(2, '0')}`));

    if (b === 'AH') {
      return `
      <section class="flex min-w-0 flex-1 flex-col gap-1">
        <div class="mb-1 text-center text-[10px] font-bold leading-tight text-slate-800 sm:text-xs">${esc(display)}</div>
        <div class="pt-2"></div>
        <div class="grid grid-cols-5 gap-1">
          ${empty()}${empty()}${empty()}${empty()}${empty()}
        </div>
        <div class="grid grid-cols-5 gap-1">
          ${has(4) ? cell(4, '82') : empty()}${empty()}${empty()}${has(3) ? cell(3, '82') : empty()}${label('82')}
        </div>
        <div class="pt-1"></div>
        <div class="grid grid-cols-5 gap-1">
          ${empty()}${empty()}${empty()}${empty()}${empty()}
        </div>
        <div class="grid grid-cols-5 gap-1">
          ${empty()}${empty()}${empty()}${empty()}${empty()}
        </div>
        <div class="grid grid-cols-5 gap-1">
          ${label('04')}${empty()}${empty()}${label('03')}${empty()}
        </div>
      </section>`;
    }

    return `
      <section class="flex min-w-0 flex-1 flex-col gap-1">
        <div class="mb-1 text-center text-[10px] font-bold leading-tight text-slate-800 sm:text-xs">${esc(display)}</div>
        <div class="pt-2"></div>
        <div class="grid grid-cols-5 gap-1">
          ${empty()}${has(2) ? cell(2, '84') : empty()}${has(3) ? cell(3, '84') : empty()}${empty()}${label('84')}
        </div>
        <div class="grid grid-cols-5 gap-1">
          ${has(5) ? cell(5, '82') : empty()}${has(6) ? cell(6, '82') : empty()}${has(7) ? cell(7, '82') : empty()}${has(8) ? cell(8, '82') : empty()}${label('82')}
        </div>
        <div class="pt-1"></div>
        <div class="grid grid-cols-5 gap-1">
          ${has(9) ? cell(9, '04') : empty()}${has(10) ? cell(10, '04') : empty()}${has(11) ? cell(11, '04') : empty()}${has(12) ? cell(12, '04') : empty()}${label('04')}
        </div>
        <div class="grid grid-cols-5 gap-1">
          ${has(13) ? cell(13, '02') : empty()}${has(14) ? cell(14, '02') : empty()}${has(15) ? cell(15, '02') : empty()}${has(16) ? cell(16, '02') : empty()}${label('02')}
        </div>
        <div class="grid grid-cols-5 gap-1">
          ${label('04')}${label('02')}${label('01')}${label('03')}${empty()}
        </div>
      </section>`;
  }

  const STATUS_CLASSES = {
    slate: 'text-[11px] font-semibold text-slate-500',
    emerald: 'text-[11px] font-semibold text-emerald-700',
    amber: 'text-[11px] font-semibold text-amber-700',
    rose: 'text-[11px] font-semibold text-rose-700'
  };

  function setStatus(text, tone = 'emerald') {
    const status = document.getElementById('gpoStatus');
    if (!status) return;
    status.textContent = text;
    status.className = STATUS_CLASSES[tone] || STATUS_CLASSES.emerald;
  }

  function setMeta(body) {
    const plan = body?.data?.plan || body?.data?.plan_info || {};
    const voyage = pick(plan, ['voyage']) || {};
    const ship = pick(voyage?.ship, ['name']) || document.getElementById('shipName')?.value || 'PRAKASA PACIFIC';
    const voyageNo = pick(voyage, ['voyage_no', 'voyageNo', 'code']) || document.getElementById('voyage')?.value || '-';
    const dateRaw = pick(plan, ['stowage_date', 'date', 'plan_date']) || document.getElementById('stowageDate')?.value || '';
    const lp = pick(plan, ['loading_port', 'loadingPort', 'pol']) || pick(voyage, ['loading_port', 'loadingPort', 'pol']) || document.getElementById('stowageLoadingPort')?.value || '';
    const dp = pick(plan, ['destination_port', 'destinationPort', 'discharge_port', 'pod']) || pick(voyage, ['destination_port', 'destinationPort', 'discharge_port', 'pod']) || document.getElementById('stowageDestinationPort')?.value || '';
    const route = [lp, dp].filter(Boolean).join(' -> ');

    document.getElementById('gpoShip').textContent = ship || '-';
    document.getElementById('gpoVoyage').textContent = voyageNo || '-';
    document.getElementById('gpoDate').textContent = fmtDate(dateRaw);
    document.getElementById('gpoLoadingPort').textContent = lp || '-';
    document.getElementById('gpoDestinationPort').textContent = dp || '-';
    document.getElementById('gpoSubtitle').textContent = [ship, voyageNo && voyageNo !== '-' ? `Voyage ${voyageNo}` : null, route || null].filter(Boolean).join(' | ');
  }

  function computeSummary(records) {
    const real = records.filter((r) => r && r.number);
    document.getElementById('gpoCount20').textContent = real.filter((r) => r.size === '20 FT').length;
    document.getElementById('gpoCount21').textContent = real.filter((r) => r.size === '21 FT').length;
    document.getElementById('gpoCount40').textContent = real.filter((r) => r.size === '40 FT').length;
    document.getElementById('gpoCountTotal').textContent = real.length;
  }

  function renderBays(records) {
    document.getElementById('gpoBays').innerHTML = BAY_IDS.map((b) => renderBay(b, records)).join('');
  }

  // Perbarui hanya cell yang berubah warna/status tanpa menggambar ulang grid.
  function patchBays(records) {
    document.querySelectorAll('#gpoBays [data-gp-cell]').forEach((el) => {
      const [bay, slot] = el.dataset.gpCell.split('-');
      const state = resolveCell(bay, Number(slot), records, '');
      if (el.dataset.gpState === state.key) return;
      el.dataset.gpState = state.key;
      el.className = `bay-cell relative border ${state.cls}`;
      el.title = state.title;
      el.innerHTML = state.mark;
    });
  }

  function ensureOverlay() {
    if (overlayEl) return overlayEl;
    const host = document.createElement('div');
    host.id = 'generalPlanOverlay';
    // Panel mengambang tanpa backdrop: halaman PPC tetap bisa dipakai
    // untuk menaruh/mengubah kontainer sambil melihat General Plan update live.
    host.className = 'fixed inset-0 z-[220] pointer-events-none hidden items-end justify-end p-3 print:hidden';
    host.innerHTML = `
      <div class="pointer-events-auto flex max-h-[88dvh] w-[min(96vw,1120px)] flex-col overflow-hidden rounded-2xl border border-slate-300 bg-white shadow-2xl">
        <header class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3">
          <div class="min-w-0">
            <p class="text-[10px] font-bold uppercase tracking-widest text-sky-700">General Plan · Live AJAX</p>
            <h2 class="text-base font-extrabold leading-tight text-slate-900">STOWAGE PLAN CONTAINER PPC</h2>
            <p id="gpoSubtitle" class="mt-0.5 text-[11px] text-slate-500">Memuat data...</p>
          </div>
          <div class="flex items-center gap-2">
            <span class="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2 py-1 text-[10px] font-bold uppercase tracking-wide text-emerald-700">
              <span class="inline-block h-2 w-2 rounded-full bg-emerald-500"></span>Live
            </span>
            <span id="gpoStatus" class="text-[11px] font-semibold text-slate-500">Memuat...</span>
            <button type="button" id="gpoRefreshBtn" class="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50">Refresh</button>
            <button type="button" id="gpoPrintBtn" class="rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-sky-700">Cetak / PDF (Landscape)</button>
            <button type="button" id="gpoMinBtn" class="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50">Sembunyikan</button>
            <button type="button" id="gpoCloseBtn" class="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50">Tutup</button>
          </div>
        </header>
        <div id="gpoBody" class="flex-1 overflow-auto p-3 sm:p-4">
          <div class="w-full min-w-[980px]">
            <div class="mb-3 flex items-end justify-between gap-4">
              <div>
                <p class="text-[10px] font-bold uppercase tracking-widest text-slate-500">Tampilan penuh plan</p>
                <p class="text-xs text-slate-500">Cell terisi ditampilkan sebagai warna saja (tanpa nomor kontainer).</p>
              </div>
              <div class="flex items-center gap-3 text-[10px] font-semibold text-slate-600">
                <span class="inline-flex items-center gap-1.5"><span class="inline-block h-3 w-3 rounded-sm border border-sky-500 bg-sky-400"></span>20 FT</span>
                <span class="inline-flex items-center gap-1.5"><span class="inline-block h-3 w-3 rounded-sm border border-violet-500 bg-violet-400"></span>21 FT</span>
                <span class="inline-flex items-center gap-1.5"><span class="inline-block h-3 w-3 rounded-sm border border-amber-500 bg-amber-400"></span>40 FT</span>
                <span class="inline-flex items-center gap-1.5"><span class="inline-block h-3 w-3 rounded-sm border border-slate-400 bg-white"></span>Kosong</span>
              </div>
            </div>
            <div id="gpoBays" class="flex items-stretch justify-center gap-2"></div>
          </div>
        </div>
        <footer id="gpoFooter" class="border-t border-slate-200 px-4 py-3">
          <div class="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div class="space-y-1.5 text-sm text-slate-800">
              <p class="mb-2 text-[10px] font-bold uppercase tracking-widest text-slate-500">Keterangan</p>
              <div class="grid grid-cols-[160px_1fr] gap-x-2 gap-y-1">
                <span class="text-slate-500">Tanggal</span><span id="gpoDate" class="font-semibold text-slate-900">-</span>
                <span class="text-slate-500">Kode Voyage</span><span id="gpoVoyage" class="font-semibold text-slate-900">-</span>
                <span class="text-slate-500">Nama Kapal</span><span id="gpoShip" class="font-semibold text-slate-900">-</span>
                <span class="text-slate-500">Pelabuhan Awal</span><span id="gpoLoadingPort" class="font-semibold text-slate-900">-</span>
                <span class="text-slate-500">Pelabuhan Tujuan</span><span id="gpoDestinationPort" class="font-semibold text-slate-900">-</span>
              </div>
            </div>
            <div class="space-y-1.5 text-sm text-slate-800">
              <p class="mb-2 text-[10px] font-bold uppercase tracking-widest text-slate-500">Ringkasan Muatan</p>
              <div class="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <div class="rounded-lg border border-sky-200 bg-sky-50 px-3 py-2">
                  <div class="text-[10px] font-semibold uppercase text-sky-700">Jumlah 20 FT</div>
                  <div id="gpoCount20" class="text-xl font-extrabold text-sky-900">0</div>
                </div>
                <div class="rounded-lg border border-violet-200 bg-violet-50 px-3 py-2">
                  <div class="text-[10px] font-semibold uppercase text-violet-700">Jumlah 21 FT</div>
                  <div id="gpoCount21" class="text-xl font-extrabold text-violet-900">0</div>
                </div>
                <div class="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2">
                  <div class="text-[10px] font-semibold uppercase text-amber-700">Jumlah 40 FT</div>
                  <div id="gpoCount40" class="text-xl font-extrabold text-amber-900">0</div>
                </div>
                <div class="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                  <div class="text-[10px] font-semibold uppercase text-slate-700">Total Unit</div>
                  <div id="gpoCountTotal" class="text-xl font-extrabold text-slate-900">0</div>
                </div>
              </div>
              <p class="mt-2 text-[11px] text-slate-500">* Warna 40 FT tampil pada 2 bay yang terhubung (pasangan depan/belakang) pada slot yang sama.</p>
            </div>
          </div>
        </footer>
      </div>`;
    document.body.appendChild(host);

    host.querySelector('#gpoRefreshBtn').addEventListener('click', () => refreshGeneralPlanOverlay(true));
    host.querySelector('#gpoCloseBtn').addEventListener('click', closeGeneralPlanOverlay);
    host.querySelector('#gpoPrintBtn').addEventListener('click', openGeneralPlanPrint);
    host.querySelector('#gpoMinBtn').addEventListener('click', () => {
      const body = host.querySelector('#gpoBody');
      const footer = host.querySelector('#gpoFooter');
      const minimized = !body.classList.contains('hidden');
      body.classList.toggle('hidden', minimized);
      footer.classList.toggle('hidden', minimized);
      host.querySelector('#gpoMinBtn').textContent = minimized ? 'Tampilkan' : 'Sembunyikan';
      if (!minimized) refreshGeneralPlanOverlay(true);
    });

    overlayEl = host;
    return host;
  }

  function isOpen() {
    return Boolean(overlayEl && !overlayEl.classList.contains('hidden'));
  }

  function openGeneralPlanPrint() {
    const params = new URLSearchParams(location.search);
    const setIf = (k, v) => { const s = String(v ?? '').trim(); if (s) params.set(k, s); };
    setIf('shipName', document.getElementById('shipName')?.value);
    setIf('voyage', document.getElementById('voyage')?.value);
    setIf('date', document.getElementById('stowageDate')?.value);
    setIf('loadingPort', document.getElementById('stowageLoadingPort')?.value);
    setIf('destinationPort', document.getElementById('stowageDestinationPort')?.value);
    const url = new URL('ppc_all.html', location.href);
    params.forEach((value, key) => url.searchParams.set(key, value));
    window.generalPlanWindow = window.open(url.toString(), 'ppc_general_plan');
    window.generalPlanWindow?.focus();
  }

  // Dipanggil saat kontainer diletakkan/diubah/deleted maupun saat polling mendeteksi perubahan.
  async function refreshGeneralPlanOverlay(force = false) {
    if (!isOpen()) return;
    if (syncInFlight) {
      refreshQueued = true;
      return;
    }
    const planId = window.StowageAPI?.getActivePlanId?.() || Number(pageParams.get('planId')) || null;
    if (!planId) {
      setStatus('Plan aktif tidak ditemukan', 'rose');
      return;
    }
    syncInFlight = true;
    try {
      const body = window.StowageAPI?.getPositions
        ? await window.StowageAPI.getPositions(planId)
        : await (async () => {
          const response = await fetch(`${API_BASE}/plans/${planId}/positions?application_code=PPC`, { headers: { Accept: 'application/json' } });
          if (!response.ok) throw new Error(`HTTP ${response.status}`);
          return response.json();
        })();
      const positions = body?.data?.positions || [];
      const signature = signatureOf(positions);
      if (!force && signature === lastSignature) return;
      lastSignature = signature;
      const records = mapPositions(positions);
      if (document.querySelector('#gpoBays [data-gp-cell]')) {
        patchBays(records);
      } else {
        renderBays(records);
      }
      computeSummary(records);
      setMeta(body);
      setStatus(`Tersinkron live · ${records.length} posisi`);
    } catch (err) {
      console.warn('[General Plan overlay PPC]', err.message);
      setStatus('Sinkron tertunda', 'amber');
    } finally {
      syncInFlight = false;
      if (refreshQueued) {
        refreshQueued = false;
        refreshGeneralPlanOverlay();
      }
    }
  }

  function openGeneralPlanOverlay() {
    ensureOverlay();
    overlayEl.classList.remove('hidden');
    overlayEl.classList.add('flex');
    lastSignature = '';
    refreshGeneralPlanOverlay(true);
    if (!pollTimer) {
      pollTimer = window.setInterval(() => refreshGeneralPlanOverlay(), SYNC_INTERVAL_MS);
    }
  }

  function closeGeneralPlanOverlay() {
    if (!overlayEl) return;
    overlayEl.classList.add('hidden');
    overlayEl.classList.remove('flex');
    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
  }

  const planMatches = (payloadPlanId) => {
    const active = window.StowageAPI?.getActivePlanId?.() || Number(pageParams.get('planId')) || null;
    return !payloadPlanId || Number(payloadPlanId) === Number(active);
  };
  window.addEventListener('message', (e) => {
    if (['LPC_POSITIONS_UPDATED', 'PPC_POSITIONS_UPDATED'].includes(e.data?.type) && planMatches(e.data.planId)) {
      refreshGeneralPlanOverlay();
    }
  });
  window.addEventListener('storage', (e) => {
    if (e.key !== 'lpc_general_plan_sync' || !e.newValue) return;
    try {
      if (planMatches(JSON.parse(e.newValue).planId)) refreshGeneralPlanOverlay();
    } catch (_) { /* ignore */ }
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && isOpen()) refreshGeneralPlanOverlay();
  });
  window.addEventListener('focus', () => {
    if (isOpen()) refreshGeneralPlanOverlay();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && isOpen()) closeGeneralPlanOverlay();
  });

  window.openGeneralPlanOverlay = openGeneralPlanOverlay;
  window.closeGeneralPlanOverlay = closeGeneralPlanOverlay;
  window.refreshGeneralPlanOverlay = refreshGeneralPlanOverlay;
})();
