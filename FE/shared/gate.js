(() => {
  const params = new URLSearchParams(location.search);
  const appCode = String(params.get('app') || '').toUpperCase();
  const appPaths = {
    PPC: 'PPC/stowage_ppc_prakasa_pacific_import_loading_list_portrait/stowage_ppc_prakasa_pacific/index.html',
    LPC: 'LPCV2/index.html'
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
    let host = $('gateToastHost');
    if (!host) {
      host = document.createElement('div');
      host.id = 'gateToastHost';
      host.className = 'pointer-events-none fixed right-4 top-4 z-[500] flex w-[min(92vw,360px)] flex-col gap-2 print:hidden';
      document.body.appendChild(host);
    }

    const palette = type === 'error'
      ? { wrap: 'border-rose-200 bg-rose-50 text-rose-900', dot: 'bg-rose-600' }
      : { wrap: 'border-emerald-200 bg-emerald-50 text-emerald-900', dot: 'bg-emerald-600' };

    const toast = document.createElement('div');
    toast.className = `pointer-events-auto flex translate-x-4 items-start gap-3 rounded-xl border px-4 py-3 text-sm font-semibold opacity-0 shadow-lg transition duration-300 ease-out ${palette.wrap}`;
    toast.setAttribute('role', type === 'error' ? 'alert' : 'status');
    toast.innerHTML = `
      <span class="mt-1 h-2.5 w-2.5 shrink-0 rounded-full ${palette.dot}"></span>
      <p class="min-w-0 flex-1 leading-snug">${escapeHtml(message)}</p>
      <button type="button" aria-label="Tutup notifikasi" class="-mr-1 -mt-1 rounded-lg px-1.5 py-0.5 text-lg leading-none opacity-60 transition hover:opacity-100">×</button>
    `;
    host.appendChild(toast);
    requestAnimationFrame(() => toast.classList.remove('translate-x-4', 'opacity-0'));

    const dismiss = () => {
      toast.classList.add('translate-x-4', 'opacity-0');
      setTimeout(() => toast.remove(), 300);
    };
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
    if (!value) return '—';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '—';
    return new Intl.DateTimeFormat('id-ID', {
      dateStyle: 'medium',
      timeStyle: 'short'
    }).format(date);
  }

  function statusClass(status) {
    if (status === 'PUBLISHED') return 'bg-emerald-100 text-emerald-800';
    if (status === 'ARCHIVED') return 'bg-slate-200 text-slate-700';
    return 'bg-amber-100 text-amber-800';
  }

  function appUrl(plan) {
    const url = new URL(appPaths[appCode], location.href);
    if (plan.voyage?.ship_id) url.searchParams.set('shipId', String(plan.voyage.ship_id));
    url.searchParams.set('voyageId', String(plan.voyage_id));
    url.searchParams.set('planId', String(plan.id));
    if (requestedApiBase) url.searchParams.set('apiBase', requestedApiBase);
    return url.href;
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

      return `
        <article class="flex flex-col gap-4 rounded-xl border border-slate-200 p-4 transition hover:border-sky-300 hover:shadow-sm sm:flex-row sm:items-center sm:justify-between">
          <div class="min-w-0">
            <div class="flex flex-wrap items-center gap-2">
              <h3 class="truncate text-base font-extrabold">${escapeHtml(plan.voyage?.voyage_no || plan.plan_name)}</h3>
              <span class="rounded-full px-2.5 py-1 text-[10px] font-bold ${statusClass(plan.status)}">${escapeHtml(plan.status)}</span>
              <span class="rounded-full bg-sky-50 px-2.5 py-1 text-[10px] font-bold text-sky-800">v${escapeHtml(plan.version_no)}</span>
              ${loadingListBadge}
            </div>
            <p class="mt-1 text-sm text-slate-600">${escapeHtml(plan.voyage?.loading_port || '—')} → ${escapeHtml(plan.voyage?.destination_port || '—')} · ${escapeHtml(plan.voyage?.stowage_date || '—')}</p>
            <p class="mt-1 text-xs text-slate-500">Dibuat ${escapeHtml(formatDate(plan.created_at))} · Diperbarui ${escapeHtml(formatDate(plan.updated_at))}</p>
            <p class="mt-1 text-xs font-semibold text-slate-700">${Number(plan.positions_count || 0)} container · ${Number(plan.snapshots_count || 0)} riwayat simpan</p>
          </div>
          <div class="flex shrink-0 flex-wrap gap-2">
            <button type="button" data-action="preview" data-id="${Number(plan.id)}" class="rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold hover:bg-slate-50">Monitoring</button>
            <button type="button" data-action="edit" data-id="${Number(plan.id)}" class="rounded-lg border border-sky-300 px-3 py-2 text-xs font-bold text-sky-800 hover:bg-sky-50">Edit</button>
            <a href="${escapeHtml(appUrl(plan))}" class="rounded-lg bg-sky-700 px-3 py-2 text-xs font-bold text-white hover:bg-sky-800">Buka plan</a>
            <button type="button" data-action="export-baplie" data-id="${Number(plan.id)}" class="rounded-lg border border-emerald-200 px-3 py-2 text-xs font-bold text-emerald-800 hover:bg-emerald-50">Export Baplie</button>
            <button type="button" data-action="delete" data-id="${Number(plan.id)}" class="rounded-lg border border-rose-200 px-3 py-2 text-xs font-bold text-rose-700 hover:bg-rose-50">Hapus</button>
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
    $('paginationSummary').textContent = `${paginator.from || 0}–${paginator.to || 0} dari ${state.total}`;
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
    setStatus('Memuat riwayat plan…');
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

  function openPreview(plan) {
    const voyage = plan.voyage || {};
    $('previewTitle').textContent = `${voyage.voyage_no || plan.plan_name} · v${plan.version_no}`;
    $('previewDetails').innerHTML = [
      ['Status', plan.status],
      ['Kapal', voyage.ship?.name || '—'],
      ['Tanggal', voyage.stowage_date || '—'],
      ['Rute', `${voyage.loading_port || '—'} → ${voyage.destination_port || '—'}`],
      ['Container', Number(plan.positions_count || 0)],
      ['Riwayat simpan', Number(plan.snapshots_count || 0)],
      ['Terakhir diperbarui', formatDate(plan.updated_at)]
    ].map(([label, value]) => `
      <div class="rounded-xl bg-slate-50 p-3">
        <p class="text-[10px] font-bold uppercase tracking-wide text-slate-500">${escapeHtml(label)}</p>
        <p class="mt-1 break-words font-semibold text-slate-900">${escapeHtml(value)}</p>
      </div>
    `).join('');
    $('previewDialog').showModal();
  }

  async function savePlan(event) {
    event.preventDefault();
    const isEditing = Boolean(state.editingPlan);
    const url = isEditing
      ? `/plans/${state.editingPlan.id}`
      : '/plans';
    const payload = isEditing
      ? {
          application_code: appCode,
          plan_name: $('planName').value.trim(),
          status: $('planStatus').value
        }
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
      await apiRequest(url, {
        method: isEditing ? 'PUT' : 'POST',
        body: JSON.stringify(payload)
      });
      $('planDialog').close();
      await loadPlans(isEditing ? state.page : 1);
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
    return String(value || 'export')
      .trim()
      .replace(/[\\/:*?"<>|]+/g, '-')
      .replace(/\s+/g, '_')
      .slice(0, 120) || 'export';
  }

  async function exportBaplie(plan) {
    if (typeof XLSX === 'undefined') {
      showToast('Library Excel belum siap. Muat ulang halaman lalu coba lagi.', 'error');
      return;
    }

    const planLabel = `"${plan.plan_name || plan.voyage?.voyage_no || 'Plan'}" v${plan.version_no || '-'}`;
    setStatus(`Menyiapkan export BAPLIE untuk ${planLabel}...`);
    try {
      const response = await apiRequest(`/plans/${plan.id}/positions?application_code=${encodeURIComponent(appCode)}`);
      const data = response.data || {};
      const voyage = data.voyage || plan.voyage || {};
      const positions = Array.isArray(data.positions) ? data.positions : [];

      const rows = positions
        .slice()
        .sort((a, b) => {
          const bay = Number(a.bay || 0) - Number(b.bay || 0);
          if (bay !== 0) return bay;
          const slot = Number(a.slot || 0) - Number(b.slot || 0);
          if (slot !== 0) return slot;
          return Number(a.id || 0) - Number(b.id || 0);
        })
        .map((p) => {
          const container = p.container || {};
          return {
            time: formatTime(p.placed_at || p.created_at || p.updated_at),
            stowage_location: String(p.cell_no || ''),
            kode_container: String(container.container_no || ''),
            size: container.size_ft ?? '',
            type: String(container.container_type || ''),
            weight: formatWeight(container.weight_ton)
          };
        });

      const headerRows = [
        ['Tanggal Kegiatan', voyage.stowage_date || ''],
        ['Kode Voyage', voyage.voyage_no || plan.plan_name || ''],
        ['Nama Kapal', (voyage.ship && voyage.ship.name) || ''],
        [],
        ['TIME', 'STOWAGE LOCATION', 'KODE CONTAINER', 'SIZE', 'TYPE', 'WEIGHT (TON)']
      ];
      const dataRows = rows.map((r) => [r.time, r.stowage_location, r.kode_container, r.size, r.type, r.weight]);
      const aoa = headerRows.concat(dataRows.length ? dataRows : [['', '', '', '', '', '']]);
      const ws = XLSX.utils.aoa_to_sheet(aoa);
      ws['!cols'] = [
        { wch: 10 }, { wch: 18 }, { wch: 18 }, { wch: 8 }, { wch: 10 }, { wch: 14 }
      ];
      ws['!merges'] = [
        { s: { r: 0, c: 1 }, e: { r: 0, c: 5 } },
        { s: { r: 1, c: 1 }, e: { r: 1, c: 5 } },
        { s: { r: 2, c: 1 }, e: { r: 2, c: 5 } }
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
    if (!confirm(`Hapus plan "${plan.plan_name}" versi ${plan.version_no}? Posisi dan snapshot plan ini juga akan dihapus.`)) return;
    const planLabel = `Plan "${plan.plan_name}" v${plan.version_no}`;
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
    $('plansList').addEventListener('click', (event) => {
      const button = event.target.closest('button[data-action]');
      if (!button) return;
      const plan = state.plans.find((item) => Number(item.id) === Number(button.dataset.id));
      if (!plan) return;
      if (button.dataset.action === 'preview') openPreview(plan);
      if (button.dataset.action === 'edit') openPlanDialog(plan);
      if (button.dataset.action === 'export-baplie') exportBaplie(plan);
      if (button.dataset.action === 'delete') deletePlan(plan);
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
