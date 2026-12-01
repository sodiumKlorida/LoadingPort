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
  const requestedShipId = Number(params.get('shipId')) || null;
  const requestedVoyageId = Number(params.get('voyageId')) || null;
  const $ = (id) => document.getElementById(id);
  const state = {
    ships: [],
    voyages: [],
    voyageId: null,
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

  function showEmpty(message) {
    $('plansList').innerHTML = `<div class="rounded-xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">${escapeHtml(message)}</div>`;
    $('pagination').classList.add('hidden');
    $('resultSummary').textContent = message;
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
    url.searchParams.set('shipId', $('shipSelect').value);
    url.searchParams.set('voyageId', String(state.voyageId));
    url.searchParams.set('planId', String(plan.id));
    if (requestedApiBase) url.searchParams.set('apiBase', requestedApiBase);
    return url.href;
  }

  function renderPlans() {
    if (!state.plans.length) {
      showEmpty('Belum ada plan untuk voyage ini. Gunakan tombol Plan Baru untuk membuat riwayat pertama.');
      return;
    }

    $('plansList').innerHTML = state.plans.map((plan) => `
      <article class="flex flex-col gap-4 rounded-xl border border-slate-200 p-4 transition hover:border-sky-300 hover:shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div class="min-w-0">
          <div class="flex flex-wrap items-center gap-2">
            <h3 class="truncate text-base font-extrabold">${escapeHtml(plan.plan_name)}</h3>
            <span class="rounded-full px-2.5 py-1 text-[10px] font-bold ${statusClass(plan.status)}">${escapeHtml(plan.status)}</span>
            <span class="rounded-full bg-sky-50 px-2.5 py-1 text-[10px] font-bold text-sky-800">v${escapeHtml(plan.version_no)}</span>
          </div>
          <p class="mt-1 text-sm text-slate-600">${escapeHtml($('voyageSelect').selectedOptions[0]?.textContent || '')}</p>
          <p class="mt-1 text-xs text-slate-500">Dibuat ${escapeHtml(formatDate(plan.created_at))} · Diperbarui ${escapeHtml(formatDate(plan.updated_at))}</p>
          <p class="mt-1 text-xs font-semibold text-slate-700">${Number(plan.positions_count || 0)} container · ${Number(plan.snapshots_count || 0)} riwayat simpan</p>
        </div>
        <div class="flex shrink-0 flex-wrap gap-2">
          <button type="button" data-action="preview" data-id="${Number(plan.id)}" class="rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold hover:bg-slate-50">Monitoring</button>
          <button type="button" data-action="edit" data-id="${Number(plan.id)}" class="rounded-lg border border-sky-300 px-3 py-2 text-xs font-bold text-sky-800 hover:bg-sky-50">Edit</button>
          <a href="${escapeHtml(appUrl(plan))}" class="rounded-lg bg-sky-700 px-3 py-2 text-xs font-bold text-white hover:bg-sky-800">Buka plan</a>
          <button type="button" data-action="delete" data-id="${Number(plan.id)}" class="rounded-lg border border-rose-200 px-3 py-2 text-xs font-bold text-rose-700 hover:bg-rose-50">Hapus</button>
        </div>
      </article>
    `).join('');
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
    if (!state.voyageId) {
      showEmpty('Pilih kapal dan voyage untuk melihat riwayat plan.');
      return;
    }

    state.page = page;
    const query = new URLSearchParams({
      application_code: appCode,
      page: String(page),
      search: $('planSearch').value.trim(),
      created_from: $('dateFrom').value,
      created_to: $('dateTo').value
    });
    setStatus('Memuat riwayat plan…');
    try {
      const response = await apiRequest(`/voyages/${state.voyageId}/plans?${query}`);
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

  async function loadVoyages(preferredVoyageId = null) {
    const shipId = Number($('shipSelect').value) || null;
    const select = $('voyageSelect');
    select.replaceChildren();
    state.voyages = [];
    state.voyageId = null;
    $('newPlanButton').disabled = true;
    if (!shipId) {
      select.add(new Option('Pilih kapal terlebih dahulu', ''));
      select.disabled = true;
      showEmpty('Pilih kapal untuk melanjutkan.');
      return;
    }

    select.add(new Option('Memuat voyage…', ''));
    select.disabled = true;
    try {
      const response = await apiRequest(`/voyages?ship_id=${encodeURIComponent(shipId)}`);
      state.voyages = Array.isArray(response.data) ? response.data : [];
      select.replaceChildren();
      if (!state.voyages.length) {
        select.add(new Option('Belum ada voyage untuk kapal ini', ''));
        showEmpty('Kapal ini belum memiliki voyage.');
        return;
      }

      state.voyages.forEach((voyage) => {
        select.add(new Option(
          `${voyage.voyage_no} · ${voyage.loading_port || '—'} → ${voyage.destination_port || '—'}`,
          String(voyage.id)
        ));
      });
      const preferred = state.voyages.find((voyage) => Number(voyage.id) === Number(preferredVoyageId));
      state.voyageId = Number((preferred || state.voyages[0]).id);
      select.value = String(state.voyageId);
      select.disabled = false;
      $('newPlanButton').disabled = false;
      await loadPlans(1);
    } catch (error) {
      select.replaceChildren(new Option('Gagal memuat voyage', ''));
      showEmpty('Daftar voyage gagal dimuat.');
      setStatus(error.message, true);
    }
  }

  async function loadShips() {
    const select = $('shipSelect');
    const response = await apiRequest('/ships');
    state.ships = Array.isArray(response.data) ? response.data : [];
    select.replaceChildren();
    if (!state.ships.length) {
      select.add(new Option('Belum ada kapal', ''));
      select.disabled = true;
      showEmpty('Belum ada kapal di database.');
      return;
    }
    state.ships.forEach((ship) => {
      select.add(new Option(`${ship.name}${ship.code ? ` · ${ship.code}` : ''}`, String(ship.id)));
    });
    const preferred = state.ships.find((ship) => Number(ship.id) === requestedShipId);
    select.value = String((preferred || state.ships[0]).id);
    await loadVoyages(requestedVoyageId);
  }

  function openPlanDialog(plan = null) {
    state.editingPlan = plan;
    $('planDialogTitle').textContent = plan ? 'Edit Detail Plan' : 'Buat Plan Baru';
    $('planDialogDescription').textContent = plan
      ? 'Perbarui nama dan status plan ini.'
      : 'Plan akan dibuat untuk voyage yang sedang dipilih.';
    $('planName').value = plan?.plan_name || '';
    $('planStatus').value = plan?.status || 'DRAFT';
    $('planStatusField').classList.toggle('hidden', !plan);
    $('planFormError').classList.add('hidden');
    $('planFormError').textContent = '';
    $('planDialog').showModal();
    $('planName').focus();
  }

  function openPreview(plan) {
    $('previewTitle').textContent = `${plan.plan_name} · v${plan.version_no}`;
    $('previewDetails').innerHTML = [
      ['Status', plan.status],
      ['Kapal', $('shipSelect').selectedOptions[0]?.textContent || '—'],
      ['Voyage', $('voyageSelect').selectedOptions[0]?.textContent || '—'],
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
    const planName = $('planName').value.trim();
    if (!planName) {
      $('planFormError').textContent = 'Nama plan wajib diisi.';
      $('planFormError').classList.remove('hidden');
      return;
    }

    const isEditing = Boolean(state.editingPlan);
    const url = isEditing
      ? `/plans/${state.editingPlan.id}`
      : `/voyages/${state.voyageId}/plans`;
    const payload = {
      application_code: appCode,
      plan_name: planName
    };
    if (isEditing) payload.status = $('planStatus').value;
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

  async function deletePlan(plan) {
    if (!confirm(`Hapus plan "${plan.plan_name}" versi ${plan.version_no}? Posisi dan snapshot plan ini juga akan dihapus.`)) return;
    try {
      await apiRequest(`/plans/${plan.id}?application_code=${appCode}`, { method: 'DELETE' });
      await loadPlans(state.page);
    } catch (error) {
      setStatus(error.message, true);
    }
  }

  function bindEvents() {
    $('shipSelect').addEventListener('change', () => loadVoyages());
    $('voyageSelect').addEventListener('change', () => {
      state.voyageId = Number($('voyageSelect').value) || null;
      $('newPlanButton').disabled = !state.voyageId;
      loadPlans(1);
    });
    $('newPlanButton').addEventListener('click', () => openPlanDialog());
    $('planForm').addEventListener('submit', savePlan);
    $('cancelPlanDialog').addEventListener('click', () => $('planDialog').close());
    $('closePreviewDialog').addEventListener('click', () => $('previewDialog').close());
    $('previewDone').addEventListener('click', () => $('previewDialog').close());
    $('previousPage').addEventListener('click', () => loadPlans(state.page - 1));
    $('nextPage').addEventListener('click', () => loadPlans(state.page + 1));
    $('resetFilters').addEventListener('click', () => {
      $('planSearch').value = '';
      $('dateFrom').value = '';
      $('dateTo').value = '';
      loadPlans(1);
    });
    ['dateFrom', 'dateTo'].forEach((id) => $(id).addEventListener('change', () => loadPlans(1)));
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
    $('gateSubtitle').textContent = 'Monitoring dan pengelolaan plan berdasarkan kapal dan voyage.';
    $('gateAppBadge').textContent = appLabel;
    bindEvents();
    try {
      await loadShips();
    } catch (error) {
      showEmpty('Daftar kapal gagal dimuat.');
      setStatus(error.message, true);
    }
  }

  initialize();
})();
