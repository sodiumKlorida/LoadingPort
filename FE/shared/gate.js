(() => {
  const params = new URLSearchParams(location.search);
  const appCode = String(params.get('app') || '').toUpperCase();
  const appPaths = {
    PPC: 'PPC/stowage_ppc_prakasa_pacific_import_loading_list_portrait/stowage_ppc_prakasa_pacific/index.html',
    LPC: 'LPCV2/index.html'
  };
  const appViewPaths = {
    'LPC:bay': 'LPCV2/bay/index.html'
  };
  const appLabel = appCode === 'PPC' ? 'PPC · Prakasa Pacific' : 'LPC · Loading Port';
  const requestedApiBase = params.get('apiBase');
  const localApi = location.protocol === 'file:' || ['localhost', '127.0.0.1'].includes(location.hostname);
  const apiBase = requestedApiBase
    ? `${requestedApiBase.replace(/\/+$/, '')}${/\/api$/.test(requestedApiBase.replace(/\/+$/, '')) ? '' : '/api'}`
    : localApi
      ? 'http://127.0.0.1:8000/api'
      : 'https://wrench-regular-glitzy.ngrok-free.dev/api';
  const $ = (id) => document.getElementById(id);
  const state = {
    page: 1,
    lastPage: 1,
    total: 0,
    plans: [],
    editingPlan: null,
    searchTimer: null
  };

  const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[character]);

  async function apiRequest(path, options = {}) {
    const response = await fetch(`${apiBase}${path}`, {
      ...options,
      headers: {
        Accept: 'application/json',
        ...(localApi ? {} : { 'ngrok-skip-browser-warning': 'true' }),
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        ...(options.headers || {})
      }
    });
    const raw = await response.text();
    let body;
    try {
      body = raw ? JSON.parse(raw) : {};
    } catch {
      throw new Error(`Respons server tidak valid (HTTP ${response.status}).`);
    }
    if (!response.ok || body.success === false) {
      const details = body.errors ? ` ${Object.values(body.errors).flat().join(' ')}` : '';
      throw new Error(`${body.message || `HTTP ${response.status}`}${details}`);
    }
    return body;
  }

  function setStatus(message, isError = false) {
    const status = $('gateStatus');
    status.textContent = message;
    status.className = `text-sm ${isError ? 'text-rose-700' : 'text-slate-600'}`;
  }

  function showToast(message, type = 'success') {
    if (typeof window.showAppToast === 'function') {
      window.showAppToast(message, type);
      return;
    }
    let host = $('gateToastHost');
    if (!host) {
      host = document.createElement('div');
      host.id = 'gateToastHost';
      host.className = 'pointer-events-none fixed right-4 top-4 z-[500] flex w-[min(92vw,360px)] flex-col gap-2 print:hidden';
      document.body.appendChild(host);
    }
    const palette = type === 'error'
      ? { wrap: 'border-rose-200 bg-rose-50 text-rose-900', dot: 'bg-rose-600' }
      : type === 'info'
        ? { wrap: 'border-sky-200 bg-sky-50 text-sky-900', dot: 'bg-sky-600' }
        : { wrap: 'border-emerald-200 bg-emerald-50 text-emerald-900', dot: 'bg-emerald-600' };
    const toast = document.createElement('div');
    toast.className = `pointer-events-auto flex translate-x-4 items-start gap-3 rounded-xl border px-4 py-3 text-sm font-semibold opacity-0 shadow-lg transition duration-300 ease-out ${palette.wrap}`;
    toast.innerHTML = `<span class="mt-1 h-2.5 w-2.5 shrink-0 rounded-full ${palette.dot}"></span><p class="min-w-0 flex-1 leading-snug">${escapeHtml(message)}</p><button type="button" aria-label="Tutup notifikasi" class="-mr-1 -mt-1 rounded-lg px-1.5 py-0.5 text-lg leading-none opacity-60 transition hover:opacity-100">&times;</button>`;
    host.appendChild(toast);
    requestAnimationFrame(() => toast.classList.remove('translate-x-4', 'opacity-0'));
    const dismiss = () => { toast.classList.add('translate-x-4', 'opacity-0'); setTimeout(() => toast.remove(), 300); };
    toast.querySelector('button')?.addEventListener('click', dismiss);
    setTimeout(dismiss, 4500);
  }

  function showEmpty(message) {
    $('plansList').innerHTML = `<div class="rounded-xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">${escapeHtml(message)}</div>`;
    $('pagination').classList.add('hidden');
    $('resultSummary').textContent = message;
  }

  function syncDatePlaceholder(input) {
    const hasValue = Boolean(input.value);
    input.dataset.empty = String(!hasValue);
    input.parentElement.querySelector('[data-date-placeholder]').hidden = hasValue;
  }

  function formatDate(value) {
    if (!value) return '-';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '-';
    return new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short' }).format(date);
  }

  function statusClass(status) {
    if (status === 'PUBLISHED') return 'bg-emerald-100 text-emerald-800';
    if (status === 'ARCHIVED') return 'bg-slate-200 text-slate-700';
    return 'bg-amber-100 text-amber-800';
  }

  function appUrl(plan, targetApp = appCode, view = '') {
    const target = appViewPaths[`${targetApp}:${view}`] || appPaths[targetApp] || appPaths[appCode];
    const url = new URL(target, location.href);
    if (plan.voyage?.ship_id) url.searchParams.set('shipId', String(plan.voyage.ship_id));
    url.searchParams.set('voyageId', String(plan.voyage_id));
    url.searchParams.set('planId', String(plan.id));
    if (requestedApiBase) url.searchParams.set('apiBase', requestedApiBase);
    if (view) url.searchParams.set('view', view);
    return url.href;
  }


  function iconButton({ action, id, label, toneClass, iconSvg, extraAttrs = '' }) {
    return `
      <div class="group relative">
        <button type="button" data-action="${action}" data-id="${Number(id)}" aria-label="${escapeHtml(label)}" title="${escapeHtml(label)}" ${extraAttrs}
          class="inline-flex h-9 w-9 items-center justify-center rounded-lg border ${toneClass} transition focus:outline-none focus:ring-2 focus:ring-sky-300">
          ${iconSvg}
        </button>
        <span class="pointer-events-none absolute bottom-full left-1/2 z-20 mb-2 -translate-x-1/2 whitespace-nowrap rounded-md bg-slate-900 px-2 py-1 text-[10px] font-semibold text-white opacity-0 shadow transition group-hover:opacity-100 group-focus-within:opacity-100">${escapeHtml(label)}</span>
      </div>`;
  }

  function renderPlans() {
    if (!state.plans.length) {
      showEmpty('Belum ada plan. Gunakan tombol Plan Baru untuk membuat plan pertama.');
      return;
    }

    $('plansList').innerHTML = state.plans.map((plan) => {
      const loadingListCount = Number(plan.containers_count || 0);
      const loadingListBadge = loadingListCount > 0
        ? `<span class="rounded-full bg-emerald-100 px-2.5 py-1 text-[10px] font-bold text-emerald-800">Ada loading list · ${loadingListCount} kontainer</span>`
        : '<span class="rounded-full bg-slate-100 px-2.5 py-1 text-[10px] font-bold text-slate-600">Belum ada loading list</span>';
      const planId = Number(plan.id);
      const openPlanTierUrl = escapeHtml(appUrl(plan, appCode, 'tier'));
      const openPlanBayUrl = escapeHtml(appUrl(plan, appCode, 'bay'));
      const openPlanControl = appCode === 'LPC'
        ? `
            <div class="group relative" data-open-plan-dropdown>
              <button type="button" data-action="toggle-open-plan" data-id="${planId}" aria-label="Buka plan" title="Buka plan" aria-haspopup="true" aria-expanded="false"
                class="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-sky-700 bg-sky-700 text-white transition hover:bg-sky-800 focus:outline-none focus:ring-2 focus:ring-sky-300">
                <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14"/></svg>
              </button>
              <span class="pointer-events-none absolute bottom-full left-1/2 z-20 mb-2 -translate-x-1/2 whitespace-nowrap rounded-md bg-slate-900 px-2 py-1 text-[10px] font-semibold text-white opacity-0 shadow transition group-hover:opacity-100 group-focus-within:opacity-100">Buka plan</span>
              <div data-plan-menu="open-plan" class="absolute right-0 top-full z-30 mt-1 hidden w-36 rounded-xl border border-slate-200 bg-white p-1 shadow-lg">
                <a href="${openPlanTierUrl}" class="flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-xs font-bold text-slate-700 transition hover:bg-sky-50 hover:text-sky-800">
                  <span>Tier</span>
                  <span class="rounded-full bg-sky-100 px-1.5 py-0.5 text-[9px] font-extrabold text-sky-700">Default</span>
                </a>
                <a href="${openPlanBayUrl}" class="block rounded-lg px-2.5 py-2 text-xs font-bold text-slate-700 transition hover:bg-sky-50 hover:text-sky-800">Bay</a>
              </div>
            </div>`
        : `
            <div class="group relative">
              <a href="${escapeHtml(appUrl(plan, appCode, 'bay'))}" aria-label="Buka plan" title="Buka plan"
                class="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-sky-700 bg-sky-700 text-white transition hover:bg-sky-800 focus:outline-none focus:ring-2 focus:ring-sky-300">
                <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14"/></svg>
              </a>
              <span class="pointer-events-none absolute bottom-full left-1/2 z-20 mb-2 -translate-x-1/2 whitespace-nowrap rounded-md bg-slate-900 px-2 py-1 text-[10px] font-semibold text-white opacity-0 shadow transition group-hover:opacity-100 group-focus-within:opacity-100">Buka plan</span>
            </div>`;

      return `
        <article class="flex flex-col gap-4 rounded-xl border border-slate-200 p-4 transition hover:border-sky-300 hover:shadow-sm sm:flex-row sm:items-center sm:justify-between">
          <div class="min-w-0">
            <div class="flex flex-wrap items-center gap-2">
              <h3 class="truncate text-base font-extrabold">${escapeHtml(plan.voyage?.voyage_no || plan.plan_name)}</h3>
              <span class="rounded-full px-2.5 py-1 text-[10px] font-bold ${statusClass(plan.status)}">${escapeHtml(plan.status)}</span>
              ${loadingListBadge}
            </div>
            <p class="mt-1 text-sm text-slate-600">${escapeHtml(plan.voyage?.loading_port || '-')} → ${escapeHtml(plan.voyage?.destination_port || '-')} · ${escapeHtml(plan.voyage?.stowage_date || '-')}</p>
            <p class="mt-1 text-xs text-slate-500">Dibuat ${escapeHtml(formatDate(plan.created_at))} · Diperbarui ${escapeHtml(formatDate(plan.updated_at))}</p>
            <p class="mt-1 text-xs font-semibold text-slate-700">${Number(plan.positions_count || 0)} container · ${Number(plan.snapshots_count || 0)} riwayat simpan</p>
          </div>
          <div class="flex shrink-0 flex-wrap items-center gap-2">
            ${iconButton({
              action: 'preview', id: planId, label: 'Monitoring',
              toneClass: 'border-slate-300 text-slate-700 hover:bg-slate-50',
              iconSvg: '<svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"/></svg>'
            })}
            ${iconButton({
              action: 'edit', id: planId, label: 'Edit',
              toneClass: 'border-sky-300 text-sky-800 hover:bg-sky-50',
              iconSvg: '<svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"/></svg>'
            })}
          
            ${openPlanControl}
            ${iconButton({
              action: 'export-baplie', id: planId, label: 'Export BAPLIE',
              toneClass: 'border-emerald-200 text-emerald-800 hover:bg-emerald-50',
              iconSvg: '<svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/></svg>'
            })}
            ${iconButton({
              action: 'delete', id: planId, label: 'Hapus',
              toneClass: 'border-rose-200 text-rose-700 hover:bg-rose-50',
              iconSvg: '<svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg>'
            })}
          </div>
        </article>
      `;
    }).join('');
  }

  function renderPagination(paginator) {
    state.page = Number(paginator.current_page || 1);
    state.lastPage = Number(paginator.last_page || 1);
    state.total = Number(paginator.total || 0);
    $('resultSummary').textContent = `${state.total} plan ditemukan`;
    $('pagination').classList.toggle('hidden', state.lastPage <= 1);
    $('paginationSummary').textContent = `${paginator.from || 0}-${paginator.to || 0} dari ${state.total}`;
    $('previousPage').disabled = state.page <= 1;
    $('nextPage').disabled = state.page >= state.lastPage;
  }

  async function loadPlans(page = 1) {
    state.page = page;
    const query = new URLSearchParams({
      application_code: appCode,
      page: String(page),
      search: $('planSearch').value.trim(),
      stowage_date_from: $('dateFrom').value,
      stowage_date_to: $('dateTo').value
    });
    setStatus('Memuat riwayat plan...');
    try {
      const response = await apiRequest(`/plans?${query}`);
      const paginator = response.data || {};
      state.plans = Array.isArray(paginator.data) ? paginator.data : [];
      renderPlans();
      renderPagination(paginator);
      setStatus('');
    } catch (error) {
      state.plans = [];
      showEmpty('Riwayat plan gagal dimuat.');
      setStatus(error.message, true);
    }
  }

  function openPlanDialog(plan = null) {
    state.editingPlan = plan;
    $('planDialogTitle').textContent = plan ? 'Edit Detail Plan' : 'Buat Plan Baru';
    $('planDialogDescription').textContent = plan
      ? 'Perbarui nama dan status plan ini.'
      : 'Isi kode voyage, tanggal, dan rute pelabuhan untuk plan susunan kontainer.';
    $('planName').value = plan?.plan_name || '';
    $('planNameField').classList.toggle('hidden', !plan);
    $('planName').required = Boolean(plan);
    $('newVoyageFields').classList.toggle('hidden', Boolean(plan));
    ['voyageCode', 'voyageDate', 'loadingPort', 'destinationPort'].forEach((id) => {
      $(id).required = !plan;
    });
    $('voyageCode').value = '';
    $('voyageDate').value = '';
    $('loadingPort').value = '';
    $('destinationPort').value = '';
    $('planStatus').value = plan?.status || 'DRAFT';
    $('planStatusField').classList.toggle('hidden', !plan);
    $('planFormError').classList.add('hidden');
    $('planFormError').textContent = '';
    $('planDialog').showModal();
    $(plan ? 'planName' : 'voyageCode').focus();
  }

  async function fetchPlanContainerStats(planId) {
    const response = await apiRequest(`/plans/${planId}/positions?application_code=${encodeURIComponent(appCode)}`);
    const positions = Array.isArray(response?.data?.positions) ? response.data.positions : [];
    const stats = { total: 0, ft20: 0, ft21: 0, ft40: 0 };
    const seen = new Set();
    positions.forEach((position) => {
      const container = position.container || {};
      const key = container.id != null ? `id:${container.id}` : `no:${container.container_no || ''}:${container.size_ft || ''}:${position.cell_no || ''}`;
      if (seen.has(key)) return;
      seen.add(key);
      stats.total += 1;
      const size = Number(container.size_ft);
      if (size === 20) stats.ft20 += 1;
      else if (size === 21) stats.ft21 += 1;
      else if (size === 40) stats.ft40 += 1;
    });
    return stats;
  }

  async function openPreview(plan) {
    const voyage = plan.voyage || {};
    $('previewTitle').textContent = `${voyage.voyage_no || plan.plan_name}`;
    const rows = [
      ['Status', plan.status],
      ['Kapal', voyage.ship?.name || '-'],
      ['Tanggal', voyage.stowage_date || '-'],
      ['Rute', `${voyage.loading_port || '-'} -> ${voyage.destination_port || '-'}`],
      ['Container', Number(plan.positions_count || 0)],
      ['Riwayat simpan', Number(plan.snapshots_count || 0)],
      ['Total kontainer termuat', 'Memuat...'],
      ['20ft termuat', 'Memuat...'],
      ['21ft termuat', 'Memuat...'],
      ['40ft termuat', 'Memuat...'],
      ['Terakhir diperbarui', formatDate(plan.updated_at)]
    ];
    const renderRows = (items) => {
      $('previewDetails').innerHTML = items.map(([label, value]) => `
        <div class="rounded-xl bg-slate-50 p-3">
          <p class="text-[10px] font-bold uppercase tracking-wide text-slate-500">${escapeHtml(label)}</p>
          <p class="mt-1 break-words font-semibold text-slate-900">${escapeHtml(value)}</p>
        </div>
      `).join('');
    };
    renderRows(rows);
    $('previewDialog').showModal();
    try {
      const stats = await fetchPlanContainerStats(plan.id);
      rows[6][1] = stats.total;
      rows[7][1] = stats.ft20;
      rows[8][1] = stats.ft21;
      rows[9][1] = stats.ft40;
      renderRows(rows);
    } catch (error) {
      rows[6][1] = '-';
      rows[7][1] = '-';
      rows[8][1] = '-';
      rows[9][1] = '-';
      renderRows(rows);
      showToast(`Gagal memuat statistik kontainer: ${error.message}`, 'error');
    }
  }

  async function savePlan(event) {
    event.preventDefault();
    const isEditing = Boolean(state.editingPlan);
    const url = isEditing ? `/plans/${state.editingPlan.id}` : '/plans';
    const payload = isEditing
      ? { application_code: appCode, plan_name: $('planName').value.trim(), status: $('planStatus').value }
      : {
          application_code: appCode,
          voyage_no: $('voyageCode').value.trim(),
          stowage_date: $('voyageDate').value,
          loading_port: $('loadingPort').value.trim(),
          destination_port: $('destinationPort').value.trim()
        };
    if (isEditing && !payload.plan_name) {
      $('planFormError').textContent = 'Nama plan wajib diisi.';
      $('planFormError').classList.remove('hidden');
      return;
    }
    $('savePlanButton').disabled = true;
    $('planFormError').classList.add('hidden');
    try {
      await apiRequest(url, { method: isEditing ? 'PUT' : 'POST', body: JSON.stringify(payload) });
      $('planDialog').close();
      await loadPlans(isEditing ? state.page : 1);
      showToast(isEditing ? 'Plan berhasil diperbarui.' : 'Plan baru berhasil dibuat.');
    } catch (error) {
      $('planFormError').textContent = error.message;
      $('planFormError').classList.remove('hidden');
    } finally {
      $('savePlanButton').disabled = false;
    }
  }

  function formatTime(value) {
    if (!value) return '';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) {
      const match = String(value).match(/(\d{2}):(\d{2})/);
      return match ? `${match[1]}:${match[2]}` : '';
    }
    const hh = String(date.getHours()).padStart(2, '0');
    const mm = String(date.getMinutes()).padStart(2, '0');
    return `${hh}:${mm}`;
  }

  function formatWeight(value) {
    if (value === null || value === undefined || value === '') return '';
    const raw = String(value).trim().replace(',', '.');
    if (raw === '') return '';
    const n = Number(raw);
    if (!Number.isFinite(n)) return String(value).trim();
    return parseFloat(n.toFixed(3));
  }

  function safeFileName(value) {
    return String(value || 'export').trim().replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, '_').slice(0, 120) || 'export';
  }

  async function exportBaplie(plan) {
    if (typeof XLSX === 'undefined') {
      showToast('Library Excel belum siap. Muat ulang halaman lalu coba lagi.', 'error');
      return;
    }
    const planLabel = `"${plan.plan_name || plan.voyage?.voyage_no || 'Plan'}"`;
    setStatus(`Menyiapkan export BAPLIE untuk ${planLabel}...`);
    try {
      const response = await apiRequest(`/plans/${plan.id}/positions?application_code=${encodeURIComponent(appCode)}`);
      const data = response.data || {};
      const voyage = data.voyage || plan.voyage || {};
      const positions = Array.isArray(data.positions) ? data.positions : [];
      const formatCellNo = (p) => {
        const raw = String(p.cell_no || '').trim();
        if (raw) {
          if (/^AH/i.test(raw)) {
            const m = raw.match(/^AH(\d+)(\d{2})$/i);
            if (m) return 'AH' + String(m[1]).padStart(2, '0') + String(m[2]).padStart(2, '0');
            const digits = raw.replace(/\D/g, '');
            if (digits.length === 4) return 'AH' + digits;
            if (digits.length === 3) return 'AH0' + digits;
            return raw.toUpperCase();
          }
          if (/^\d+$/.test(raw)) {
            if (raw.length === 6) return raw;
            const bayNum = Number(p.bay);
            if (Number.isFinite(bayNum) && String(bayNum).length > 0) {
              const bayStr = String(Math.trunc(bayNum));
              if (raw.startsWith(bayStr)) {
                const rest = raw.slice(bayStr.length);
                if (rest.length === 2) return bayStr.padStart(2, '0') + rest[0].padStart(2, '0') + rest[1].padStart(2, '0');
                if (rest.length === 3) return bayStr.padStart(2, '0') + rest[0].padStart(2, '0') + rest.slice(1).padStart(2, '0');
                if (rest.length === 4) return bayStr.padStart(2, '0') + rest.slice(0, 2).padStart(2, '0') + rest.slice(2).padStart(2, '0');
              }
            }
            if (raw.length === 5) return raw.padStart(6, '0');
            if (raw.length === 4) return raw[0].padStart(2, '0') + raw[1].padStart(2, '0') + raw.slice(2).padStart(2, '0');
            if (raw.length === 3) return raw[0].padStart(2, '0') + raw[1].padStart(2, '0') + raw[2].padStart(2, '0');
            return raw.padStart(6, '0');
          }
          return raw;
        }
        const bay = Number(p.bay);
        const slot = Number(p.slot);
        if (!Number.isFinite(bay) || !Number.isFinite(slot)) return '';
        return String(bay).padStart(2, '0') + String(slot).padStart(4, '0');
      };
      const rows = positions.slice().sort((a, b) => {
        const bay = Number(a.bay || 0) - Number(b.bay || 0);
        if (bay !== 0) return bay;
        const slot = Number(a.slot || 0) - Number(b.slot || 0);
        if (slot !== 0) return slot;
        return Number(a.id || 0) - Number(b.id || 0);
      }).map((p) => {
        const container = p.container || {};
        const loadPort = String(container.loading_port || voyage.loading_port || '');
        const dischPort = String(container.destination_port || voyage.destination_port || '');
        return {
          time: formatTime(p.placed_at || p.created_at || p.updated_at),
          stowage_location: formatCellNo(p),
          kode_container: String(container.container_no || ''),
          size: container.size_ft ?? '',
          type: String(container.container_type || ''),
          weight: formatWeight(container.weight_ton),
          comodity: String(container.commodity || ''),
          loadport: loadPort,
          dischport: dischPort,
          origport: String(container.origin_port || loadPort),
          fdischport: String(container.final_discharge_port || dischPort)
        };
      });
      const headerRows = [
        ['Tanggal Kegiatan', voyage.stowage_date || ''],
        ['Kode Voyage', voyage.voyage_no || plan.plan_name || ''],
        ['Nama Kapal', (voyage.ship && voyage.ship.name) || ''],
        [],
        ['TIME', 'STOWAGE LOCATION', 'KODE CONTAINER', 'SIZE', 'TYPE', 'WEIGHT (TON)', 'COMODITY', 'LOADPORT', 'DISCHPORT', 'ORIGPORT', 'FDISCHPORT']
      ];
      const dataRows = rows.map((r) => [r.time, r.stowage_location, r.kode_container, r.size, r.type, r.weight, r.comodity, r.loadport, r.dischport, r.origport, r.fdischport]);
      const aoa = headerRows.concat(dataRows.length ? dataRows : [['', '', '', '', '', '', '', '', '', '', '']]);
      const ws = XLSX.utils.aoa_to_sheet(aoa);
      ws['!cols'] = [{ wch: 10 }, { wch: 18 }, { wch: 18 }, { wch: 8 }, { wch: 10 }, { wch: 14 }, { wch: 18 }, { wch: 10 }, { wch: 10 }, { wch: 10 }, { wch: 10 }];
      ws['!merges'] = [
        { s: { r: 0, c: 1 }, e: { r: 0, c: 10 } },
        { s: { r: 1, c: 1 }, e: { r: 1, c: 10 } },
        { s: { r: 2, c: 1 }, e: { r: 2, c: 10 } }
      ];
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'BAPLIE');
      const voyageNo = safeFileName(voyage.voyage_no || plan.plan_name || `plan-${plan.id}`);
      const datePart = safeFileName(voyage.stowage_date || new Date().toISOString().slice(0, 10));
      const fileName = `BAPLIE_${appCode}_${voyageNo}_${datePart}.xlsx`;
      XLSX.writeFile(wb, fileName);
      showToast(`Export BAPLIE berhasil: ${fileName}`);
      setStatus('');
    } catch (error) {
      console.error('Failed to export BAPLIE:', error);
      showToast(`Gagal export BAPLIE ${planLabel}: ${error.message}`, 'error');
      setStatus(`Gagal export BAPLIE: ${error.message}`, true);
    }
  }

  async function deletePlan(plan) {
    const message = `Hapus plan "${plan.plan_name}"? Posisi dan snapshot plan ini juga akan dihapus.`;
    const ok = (typeof window.showAppConfirm === 'function'
      ? await window.showAppConfirm(message, { title: 'Hapus plan', confirmText: 'Hapus', cancelText: 'Batal', danger: true })
      : confirm(message));
    if (!ok) return;
    const planLabel = `Plan "${plan.plan_name}"`;
    try {
      await apiRequest(`/plans/${plan.id}?application_code=${appCode}`, { method: 'DELETE' });
      await loadPlans(state.page);
      showToast(`${planLabel} berhasil dihapus.`);
    } catch (error) {
      setStatus(error.message, true);
      showToast(`Gagal menghapus ${planLabel}: ${error.message}`, 'error');
    }
  }

  function bindEvents() {
    $('newPlanButton').addEventListener('click', () => openPlanDialog());
    $('planForm').addEventListener('submit', savePlan);
    $('cancelPlanDialog').addEventListener('click', () => $('planDialog').close());
    $('closePreviewDialog').addEventListener('click', () => $('previewDialog').close());
    $('previewDone').addEventListener('click', () => $('previewDialog').close());
    $('previousPage').addEventListener('click', () => loadPlans(state.page - 1));
    $('nextPage').addEventListener('click', () => loadPlans(state.page + 1));
    $('resetFilters').addEventListener('click', () => {
      $('planSearch').value = '';
      ['dateFrom', 'dateTo'].forEach((id) => {
        const input = $(id);
        input.value = '';
        syncDatePlaceholder(input);
      });
      loadPlans(1);
    });
    ['dateFrom', 'dateTo'].forEach((id) => {
      const input = $(id);
      syncDatePlaceholder(input);
      input.addEventListener('input', () => syncDatePlaceholder(input));
      input.addEventListener('change', () => {
        syncDatePlaceholder(input);
        loadPlans(1);
      });
    });
    $('planSearch').addEventListener('input', () => {
      clearTimeout(state.searchTimer);
      state.searchTimer = setTimeout(() => loadPlans(1), 250);
    });
    const closeOpenPlanMenus = () => {
      $('plansList').querySelectorAll('[data-plan-menu="open-plan"]').forEach((menu) => {
        const button = menu.closest('[data-open-plan-dropdown]')?.querySelector('[data-action="toggle-open-plan"]');
        menu.classList.add('hidden');
        button?.setAttribute('aria-expanded', 'false');
      });
    };

    $('plansList').addEventListener('click', (event) => {
      const button = event.target.closest('button[data-action]');
      if (!button) return;
      const plan = state.plans.find((item) => Number(item.id) === Number(button.dataset.id));
      if (!plan) return;
      if (button.dataset.action === 'toggle-open-plan') {
        const menu = button.parentElement.querySelector('[data-plan-menu="open-plan"]');
        const isHidden = menu?.classList.contains('hidden');
        closeOpenPlanMenus();
        if (menu && isHidden) {
          menu.classList.remove('hidden');
          button.setAttribute('aria-expanded', 'true');
        }
        return;
      }
      closeOpenPlanMenus();
      if (button.dataset.action === 'preview') openPreview(plan);
      if (button.dataset.action === 'edit') openPlanDialog(plan);
      if (button.dataset.action === 'export-baplie') exportBaplie(plan);
      if (button.dataset.action === 'delete') deletePlan(plan);
    });

    document.addEventListener('click', (event) => {
      if (!event.target.closest('[data-plan-menu="open-plan"]') && !event.target.closest('[data-action="toggle-open-plan"]')) {
        closeOpenPlanMenus();
      }
    });

    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') closeOpenPlanMenus();
    });
  }

  async function initialize() {
    if (!appPaths[appCode]) {
      $('gateTitle').textContent = 'Gate tidak dikenali';
      $('gateSubtitle').textContent = 'Kembali ke halaman pemilihan vessel dan pilih PPC atau LPC.';
      showEmpty('Parameter app harus bernilai PPC atau LPC.');
      setStatus('Tautan gate tidak valid.', true);
      return;
    }
    document.title = `Riwayat Plan ${appCode}`;
    $('gateTitle').textContent = `Riwayat Stowage Plan ${appCode}`;
    $('gateSubtitle').textContent = 'Riwayat plan untuk kapal yang dipilih dari halaman awal.';
    $('gateAppBadge').textContent = appLabel;
    bindEvents();
    await loadPlans(1);
  }

  initialize();
})();
