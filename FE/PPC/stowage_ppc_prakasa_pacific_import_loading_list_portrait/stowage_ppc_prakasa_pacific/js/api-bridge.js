
/*
 * Satu-satunya client API Stowage Plan PPC.
 * Server Laravel bisa diakses lokal (Docker) atau lewat ngrok.
 * Layout AFTER HATCH dan Tier 84/82 dipetakan ke skema API yang sama dengan LPC.
 */
(() => {
  const REMOTE_API_BASE = 'https://wrench-regular-glitzy.ngrok-free.dev/api';
  const LOCAL_API_BASE = 'http://127.0.0.1:8000/api';
  const requestedBase = new URLSearchParams(location.search).get('apiBase');
  const API_BASE = requestedBase
    ? requestedBase.replace(/\/+$/, '') + (/\/api$/.test(requestedBase.replace(/\/+$/, '')) ? '' : '/api')
    : (location.protocol === 'file:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')
      ? LOCAL_API_BASE
      : REMOTE_API_BASE;
  const PAGE_CODE = 'PPC';
  const pageParams = new URLSearchParams(location.search);
  let activeVoyageId = Number(pageParams.get('voyageId')) || null;
  let activeShipId = Number(pageParams.get('shipId')) || null;
  let activePlanId = Number(pageParams.get('planId')) || null;
  let poolLoadToken = 0;
  let planLoadToken = 0;
  let saveTimer = null;
  let saveQueue = Promise.resolve();
  let loadingPlan = false;
  let apiContainersByNumber = new Map();
  const planContainersPath = (suffix = '', planId = activePlanId) => {
    if (!planId) throw new Error('Plan aktif belum tersedia.');
    const separator = suffix.includes('?') ? '&' : '?';
    return `/plans/${planId}/containers${suffix}${separator}application_code=${PAGE_CODE}`;
  };

  // Polling sinkronisasi antar user. Route yang dipakai tetap GET /plans/{plan}/positions.
  const POLL_INTERVAL_MS = 5000;
  let pollTimer = null;
  let pollingInFlight = false;
  let lastPlanSignature = null;
  let localDirty = false;
  let saveInFlight = false;

  const IS_LOCAL_API = /^http:\/\/(127\.0\.0\.1|localhost):8000/.test(API_BASE);

  const apiRequest = async (path, options = {}) => {
    const response = await fetch(`${API_BASE}${path}`, {
      ...options,
      headers: {
        Accept: 'application/json',
        ...(IS_LOCAL_API ? {} : { 'ngrok-skip-browser-warning': 'true' }),
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        ...(options.headers || {})
      }
    });
    const raw = await response.text();
    let body;
    try { body = raw ? JSON.parse(raw) : {}; }
    catch (_) {
      throw new Error(`Respons API bukan JSON (HTTP ${response.status}, ${response.headers.get('content-type') || 'content-type tidak diketahui'}). Periksa route Laravel dan output PHP. Isi respons: ${raw.slice(0, 120)}`);
    }
    if (!response.ok || body.success === false) {
      const message = body.message || `HTTP ${response.status}`;
      const errors = body.errors ? ' ' + Object.values(body.errors).flat().join(' ') : '';
      throw new Error(message + errors);
    }
    return body;
  };

  const unwrap = (body) => Array.isArray(body?.data) ? body.data : (body?.data?.data || []);
  window.StowageAPI = {
    async getPositions(planId = activePlanId) {
      return apiRequest(`/plans/${planId}/positions?application_code=${PAGE_CODE}`);
    },
    getActivePlanId() {
      return activePlanId;
    },
    async createContainer(container) {
      const created = await apiRequest(planContainersPath(''), {
        method: 'POST',
        body: JSON.stringify({
          container_no: container.number,
          size_ft: sizeFtFromLabel(container.feet),
          container_type: container.type || 'DC',
          weight_ton: Number(String(container.weight || 0).replace(',', '.')),
          loading_port: container.loadingPort || null,
          destination_port: container.destinationPort || container.port || null,
          description: container.description || null,
          commodity: container.commodity || null,
          seal_no: container.seal || null,
          remarks: container.remarks || null,
          source: 'IMPORT'
        })
      });
      return mapApiContainer(created.data);
    },
    async importContainers(containers) {
      const payload = containers.map((container) => ({
        container_no: container.number,
        size_ft: sizeFtFromLabel(container.feet),
        container_type: container.type || 'DC',
        weight_ton: Number(String(container.weight || 0).replace(',', '.')) || 0,
        loading_port: container.loadingPort || null,
        destination_port: container.destinationPort || container.port || null,
        description: container.description || null,
        commodity: container.commodity || null,
        seal_no: container.seal || null,
        remarks: container.remarks || null
      }));
      return apiRequest(planContainersPath('/import'), {
        method: 'POST',
        body: JSON.stringify({ containers: payload })
      });
    }
  };

  const normalizeNo = (value) => String(value || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const normalizeWeightForApi = (value) => {
    const text = String(value ?? '').trim().replace(',', '.');
    if (text === '') return null;
    const number = Number(text);
    return Number.isFinite(number) ? number : null;
  };
  const normalizePortForApi = (value) => String(value ?? '').trim().toUpperCase();

  // Pemetaan khusus layout PPC -> skema Laravel yang sama dengan LPC.
  // AFTER HATCH disimpan sebagai bay 99; Tier 84/82 disimpan sebagai 10/8.
  // Tampilan tetap memakai CELL_LAYOUT dan getCellNo apa adanya.
  const PPC_AH_BAY = 99;
  const toApiBay = (bay) => String(bay) === 'AH' ? PPC_AH_BAY : Number(bay);
  const fromApiBay = (bay) => Number(bay) === PPC_AH_BAY ? 'AH' : Number(bay);
  const toApiTier = (tier) => Number(tier) === 84 ? 10 : Number(tier) === 82 ? 8 : Number(tier);

  function ensureApiToolbar() {
    if (document.getElementById('apiConnectionToolbar')) return;
    const toolbar = document.createElement('section');
    toolbar.id = 'apiConnectionToolbar';
    toolbar.className = 'api-connection-toolbar hidden flex w-full flex-col gap-2 rounded-xl border border-slate-700 bg-slate-800 p-3 shadow-sm';
    toolbar.innerHTML = `
      <div class="min-w-[170px] flex-1">
        <label for="apiShipSelect" class="mb-1 block text-[10px] font-bold uppercase tracking-wide text-slate-300">Kapal ${PAGE_CODE}</label>
        <select id="apiShipSelect" class="w-full min-w-0 rounded-lg border border-slate-600 bg-slate-900 px-3 py-2.5 text-xs font-semibold text-white focus:border-sky-400 focus:outline-none focus:ring-2 focus:ring-sky-400/30">
          <option value="">Memuat kapal...</option>
        </select>
      </div>
      <div class="min-w-[170px] flex-1">
        <label for="apiVoyageSelect" class="mb-1 block text-[10px] font-bold uppercase tracking-wide text-slate-300">Voyage ${PAGE_CODE}</label>
        <select id="apiVoyageSelect" class="w-full min-w-0 rounded-lg border border-slate-600 bg-slate-900 px-3 py-2.5 text-xs font-semibold text-white focus:border-sky-400 focus:outline-none focus:ring-2 focus:ring-sky-400/30">
          <option value="">Memuat voyage...</option>
        </select>
      </div>
      <div class="min-w-[170px] flex-1">
        <label for="apiPlanSelect" class="mb-1 block text-[10px] font-bold uppercase tracking-wide text-slate-300">Stowage Plan ${PAGE_CODE}</label>
        <select id="apiPlanSelect" class="w-full min-w-0 rounded-lg border border-slate-600 bg-slate-900 px-3 py-2.5 text-xs font-semibold text-white focus:border-sky-400 focus:outline-none focus:ring-2 focus:ring-sky-400/30" disabled>
          <option value="">Pilih voyage</option>
        </select>
      </div>
    `;
    // Voyage dan Stowage Plan adalah kontrol konfigurasi; tempatkan di sidebar kiri.
    // Workspace kanan tetap khusus untuk List Container dan Bay Content.
    const sidebarMenu = document.getElementById('sidebarMainMenu');
    const brandCard = sidebarMenu?.firstElementChild;
    if (sidebarMenu && brandCard) {
      brandCard.insertAdjacentElement('afterend', toolbar);
    } else {
      const sidebar = document.getElementById('appSidebar');
      (sidebar || document.body).prepend(toolbar);
    }
    document.getElementById('apiShipSelect').addEventListener('change', async (e) => {
      activeShipId = Number(e.target.value) || null;
      activeVoyageId = null;
      activePlanId = null;
      clearPlanContainerState();
      try {
        await loadVoyages();
        if (activeVoyageId) await loadPlansForVoyage();
      } catch (err) {
        setApiStatus(`Gagal memuat kapal ${PAGE_CODE}: ${err.message}`, true);
      }
    });
    document.getElementById('apiVoyageSelect').addEventListener('change', async (e) => {
      activeVoyageId = Number(e.target.value) || null;
      activePlanId = null;
      clearPlanContainerState();
      await loadPlansForVoyage();
    });
    document.getElementById('apiPlanSelect').addEventListener('change', async (e) => {
      activePlanId = Number(e.target.value) || null;
      clearPlanContainerState();
      if (activePlanId) await loadActivePlan();
    });
  }

  function clearPlanContainerState() {
    poolLoadToken += 1;
    planLoadToken += 1;
    loadingPlan = false;
    localDirty = false;
    window.apiContainerLoadError = null;
    records = [];
    databaseRows = [];
    apiContainersByNumber.clear();
    lastPlanSignature = null;
    if (typeof render === 'function') render(false);
    if (typeof updateSummary === 'function') updateSummary();
    if (typeof renderAvailableContainerCards === 'function') renderAvailableContainerCards();
  }

  function setApiStatus(message, isError = false) {
    // Dock PPC memakai status sinkronisasi sendiri; bridge mengisi teksnya.
    if (typeof window.setApiStatus === 'function') window.setApiStatus(message, isError);
    // Tidak menampilkan teks "Menghubungkan..." yang menetap di antarmuka.
    if (isError) {
      console.error('[Laravel API]', message);
      // Tampilkan error singkat di dock agar kegagalan update tidak terlihat seperti sukses.
      const dockStatus = document.getElementById('availableDbStatus');
      if (dockStatus) dockStatus.textContent = `Error API: ${String(message).slice(0, 90)}`;
    }
  }

  function mapApiContainer(c) {
    const size = normalizeSizeLabel(c.size_ft ?? c.feet ?? c.size);
    return {
      id: Number(c.id),
      index: Number(c.id),
      number: String(c.container_no || '').trim().toUpperCase(),
      feet: size,
      type: String(c.container_type || 'DC').toUpperCase(),
      weight: String(c.weight_ton ?? ''),
      loadingPort: String(c.loading_port || c.loadingPort || ''),
      destinationPort: String(c.destination_port || c.destinationPort || c.port || ''),
      port: String(c.destination_port || c.destinationPort || c.port || ''),
      description: c.description || '',
      commodity: c.commodity || '',
      seal: c.seal_no || '',
      remarks: c.remarks || '',
      source: c.source || 'API'
    };
  }

  async function loadContainerPool() {
    const planId = activePlanId;
    if (!planId) {
      clearPlanContainerState();
      return databaseRows;
    }

    const requestToken = ++poolLoadToken;
    window.apiContainerLoadError = null;
    // Ambil seluruh halaman paginator Laravel, bukan hanya halaman pertama.
    let page = 1;
    let lastPage = 1;
    const rows = [];
    try {
      do {
        const body = await apiRequest(planContainersPath(`?per_page=500&page=${page}`, planId));
        const pageRows = unwrap(body);
        rows.push(...pageRows.map(mapApiContainer));
        const paginator = body?.data && !Array.isArray(body.data) ? body.data : body;
        lastPage = Math.max(1, Number(paginator?.last_page || paginator?.meta?.last_page || 1));
        page += 1;
      } while (page <= lastPage && page <= 100);
    } catch (err) {
      if (requestToken === poolLoadToken && planId === activePlanId) {
        window.apiContainerLoadError = err.message;
      }
      throw err;
    }

    if (requestToken !== poolLoadToken || planId !== activePlanId) return [];

    // Deduplicate by database ID, then by normalized container number.
    const byNumber = new Map();
    rows.forEach((row) => byNumber.set(normalizeNo(row.number), row));
    databaseRows = Array.from(byNumber.values()).map((row, index) => ({ ...row, index: Number(row.index || row.id || index) }));
    apiContainersByNumber = new Map(databaseRows.map(c => [normalizeNo(c.number), c]));

    // Posisi bisa lebih cepat sampai daripada master kontainer saat load paralel.
    // Petakan ulang dengan data master terbaru agar nomor/tonase tidak kosong.
    if (records.length) {
      records = records.map(mapPosition);
      lastPlanSignature = null;
      if (typeof render === 'function') render(false);
      if (typeof updateSummary === 'function') updateSummary();
    }
    if (typeof renderAvailableContainerCards === 'function') renderAvailableContainerCards();
    if (typeof filterDatabase === 'function') filterDatabase();
    const status = document.getElementById('dbStatus');
    if (status) status.textContent = `${databaseRows.length} kontainer dimuat dari Laravel API.`;
    return databaseRows;
  }

  // Satu tombol refresh di dock memperbarui data kontainer dan pilihan voyage/plan.
  window.refreshAllLaravelData = async function () {
    if (typeof showContainerSkeleton === 'function') showContainerSkeleton();
    try {
      await loadShips();
      await loadVoyages();
      if (activeVoyageId) await loadPlansForVoyage();
    } finally {
      if (typeof hideContainerSkeleton === 'function') hideContainerSkeleton();
    }
  };

  // Semua pilihan kontainer berasal dari Laravel API.
  window.loadDatabaseFromLaravel = async function(forceRefresh = false) {
    const status = document.getElementById('dbStatus');
    if (status) status.textContent = 'Mengambil daftar kontainer dari Laravel API...';
    try {
      await loadContainerPool();
    } catch (err) {
      setApiStatus(`Gagal mengambil kontainer: ${err.message}`, true);
      if (status) status.textContent = `Gagal memuat dari API: ${err.message}`;
      throw err;
    }
  };

  window.loadDatabase = window.loadDatabaseFromLaravel;

  // Pastikan daftar sidebar selalu diambil ulang dari Laravel API.
  window.ensureSidebarDatabaseLoaded = async function(forceRefresh = false) {
    const status = document.getElementById('availableDbStatus');
    if (!forceRefresh && databaseRows.length > 0) {
      if (typeof renderAvailableContainerCards === 'function') renderAvailableContainerCards();
      return;
    }
    if (typeof showContainerSkeleton === 'function') showContainerSkeleton();
    try {
      await loadContainerPool();
      if (status) status.textContent = `${databaseRows.length} kontainer dari Laravel API`;
    } catch (err) {
      if (status) status.textContent = `API gagal: ${err.message}`;
    } finally {
      if (typeof hideContainerSkeleton === 'function') hideContainerSkeleton();
      else if (typeof renderAvailableContainerCards === 'function') renderAvailableContainerCards();
    }
  };

  async function loadShips() {
    const body = await apiRequest('/ships');
    const ships = unwrap(body);
    const select = document.getElementById('apiShipSelect');
    select.replaceChildren(...ships.map((ship) => new Option(
      `${ship.name}${ship.code ? ` · ${ship.code}` : ''}`,
      String(ship.id)
    )));
    if (!ships.length) {
      select.add(new Option('Belum ada kapal', ''));
      select.disabled = true;
      activeShipId = null;
      activeVoyageId = null;
      activePlanId = null;
      clearPlanContainerState();
      return ships;
    }

    select.disabled = false;
    const previous = activeShipId && ships.some((ship) => Number(ship.id) === Number(activeShipId));
    const currentName = document.getElementById('shipName')?.value.trim().toUpperCase();
    const preferred = ships.find((ship) => /ppc/i.test(`${ship.name || ''} ${ship.code || ''}`));
    const matchingName = ships.find((ship) => String(ship.name || '').trim().toUpperCase() === currentName);
    activeShipId = previous
      ? Number(activeShipId)
      : Number((matchingName || preferred || ships[0]).id);
    select.value = String(activeShipId);
    return ships;
  }

  async function loadVoyages() {
    const select = document.getElementById('apiVoyageSelect');
    const planSelect = document.getElementById('apiPlanSelect');
    if (!activeShipId) {
      select.replaceChildren(new Option('Pilih kapal terlebih dahulu', ''));
      select.disabled = true;
      planSelect.replaceChildren(new Option('Pilih kapal terlebih dahulu', ''));
      planSelect.disabled = true;
      activeVoyageId = null;
      activePlanId = null;
      clearPlanContainerState();
      return [];
    }

    const body = await apiRequest(`/voyages?ship_id=${encodeURIComponent(activeShipId)}`);
    const voyages = unwrap(body);
    select.replaceChildren(...voyages.map((voyage) => new Option(
      `${voyage.voyage_no} · ${voyage.loading_port || '-'} → ${voyage.destination_port || '-'}`,
      String(voyage.id)
    )));
    if (!voyages.length) {
      select.add(new Option('Belum ada voyage untuk kapal ini', ''));
      select.disabled = true;
      planSelect.replaceChildren(new Option('Pilih voyage terlebih dahulu', ''));
      planSelect.disabled = true;
      activeVoyageId = null;
      activePlanId = null;
      clearPlanContainerState();
      setApiStatus('Belum ada voyage di database. Buat voyage terlebih dahulu lewat API.', true);
      return voyages;
    }
    select.disabled = false;
    const previous = activeVoyageId && voyages.some(v => Number(v.id) === Number(activeVoyageId));
    const preferred = voyages.find(v => /ppc/i.test(`${v.voyage_no || ''} ${v.ship?.name || ''}`));
    activeVoyageId = previous ? Number(activeVoyageId) : Number((preferred || voyages[0]).id);
    select.value = String(activeVoyageId);
    const v = voyages.find(x => Number(x.id) === activeVoyageId);
    if (v) {
      if (document.getElementById('shipName')) document.getElementById('shipName').value = v.ship?.name || document.getElementById('shipName').value;
      if (document.getElementById('voyage')) document.getElementById('voyage').value = v.voyage_no || '';
      if (document.getElementById('stowageDate')) document.getElementById('stowageDate').value = v.stowage_date || '';
      if (document.getElementById('stowageLoadingPort')) document.getElementById('stowageLoadingPort').value = v.loading_port || '';
      if (document.getElementById('stowageDestinationPort')) document.getElementById('stowageDestinationPort').value = v.destination_port || '';
      if (typeof updateHeaderMeta === 'function') updateHeaderMeta();
      if (typeof updateStowageContext === 'function') updateStowageContext();
    }
    return voyages;
  }

  async function loadPlansForVoyage() {
    if (!activeVoyageId) return;
    const select = document.getElementById('apiPlanSelect');
    select.disabled = true;
    select.innerHTML = '<option value="">Memuat plan...</option>';
    try {
      const body = await apiRequest(`/voyages/${activeVoyageId}/plans?application_code=${PAGE_CODE}`);
      let plans = unwrap(body);
      if (!plans.length) {
        const created = await apiRequest(`/voyages/${activeVoyageId}/plans`, {
          method: 'POST',
          body: JSON.stringify({ application_code: PAGE_CODE, plan_name: 'Main Plan' })
        });
        plans = created.data ? [created.data] : [];
      }
      if (!plans.length) throw new Error('Voyage ini belum memiliki Stowage Plan.');
      select.innerHTML = plans.map(p => `<option value="${p.id}">${p.plan_name} · v${p.version_no} · ${p.status}</option>`).join('');
      const match = activePlanId && plans.some(p => Number(p.id) === Number(activePlanId));
      const preferred = plans.find(p => /ppc/i.test(String(p.plan_name || '')));
      const nextPlanId = match ? Number(activePlanId) : Number((preferred || plans[0]).id);
      if (nextPlanId !== activePlanId) clearPlanContainerState();
      activePlanId = nextPlanId;
      select.value = String(activePlanId);
      select.disabled = false;
      await loadActivePlan();
    } catch (err) {
      setApiStatus(`Gagal memuat plan: ${err.message}`, true);
      select.innerHTML = `<option value="">${err.message}</option>`;
    }
  }

  function mapPosition(p) {
    const relation = p.container || p.containers || {};
    const positionNumber = relation.container_no || p.container_no || p.number || '';
    const wantedId = p.container_id ?? relation.id ?? p.containerId ?? null;
    const byId = wantedId == null ? null : databaseRows.find(row => Number(row.id) === Number(wantedId));
    const byNumber = positionNumber
      ? databaseRows.find(row => normalizeNo(row.number || row.container_no) === normalizeNo(positionNumber))
      : null;
    const master = byId || byNumber || {};
    // Jangan biarkan relasi posisi yang kosong/null menimpa data master Laravel.
    const c = { ...master };
    Object.entries(relation).forEach(([key, value]) => {
      if (value !== null && value !== undefined && value !== '') c[key] = value;
    });
    const number = String(c.container_no || c.number || positionNumber || master.number || '');
    const bay = fromApiBay(p.bay);
    const slot = Number(p.slot);
    return {
      id: String(p.id),
      containerId: Number(p.container_id || c.id || master.id),
      bay,
      slot,
      cellNo: String(p.cell_no || getCellNo(bay, slot)),
      number,
      size: normalizeSizeLabel(c.size_ft ?? c.feet ?? c.size),
      type: String(c.container_type || c.type || 'DC').toUpperCase(),
      dir40: p.dir40 || null,
      port: String(c.destination_port || c.destinationPort || c.port || ''),
      destinationPort: String(c.destination_port || c.destinationPort || c.port || ''),
      loadingPort: String(c.loading_port || c.loadingPort || ''),
      weight: String(c.weight_ton ?? c.weight ?? ''),
      description: String(c.description ?? ''),
      commodity: String(c.commodity ?? ''),
      mov: Number(p.mov || 1),
      placedAt: p.placed_at || p.created_at || null
    };
  }

  // Tanda tangan posisi dipakai agar polling tidak menggambar ulang Bay bila
  // respons dari Laravel sama dengan kondisi yang sedang ditampilkan.
  function getPlanSignature(body, positions) {
    const rows = JSON.stringify(positions.map((p) => [
      p.id ?? '', p.container_id ?? '', p.bay ?? '', p.slot ?? '',
      p.cell_no ?? '', p.mov ?? '', p.dir40 ?? '', JSON.stringify(p.container ?? {})
    ].join('|')).sort());
    const explicit = body?.data?.snapshot_no ?? body?.data?.version ?? body?.data?.updated_at
      ?? body?.snapshot_no ?? body?.version ?? body?.updated_at;
    if (explicit !== undefined && explicit !== null && explicit !== '') return `v:${explicit}:${rows}`;
    return rows;
  }

  function shouldSkipPolling() {
    if (!activePlanId || loadingPlan || pollingInFlight) return true;
    if (saveTimer || saveInFlight || localDirty) return true;
    if (typeof draggedItem !== 'undefined' && draggedItem) return true;
    const bays = document.getElementById('bays');
    if (bays && bays.dataset.skeleton === '1') return true;
    return false;
  }

  async function pollActivePlan() {
    if (shouldSkipPolling()) return;
    // Tidak perlu memenuhi server saat tab tidak terlihat.
    if (document.visibilityState === 'hidden') return;

    pollingInFlight = true;
    try {
      const body = await apiRequest(`/plans/${activePlanId}/positions?application_code=${PAGE_CODE}`);
      const positions = body.data?.positions || [];
      const signature = getPlanSignature(body, positions);
      if (signature === lastPlanSignature) return;

      lastPlanSignature = signature;
      records = positions.map(mapPosition);
      if (typeof render === 'function') render(true);
      if (typeof updateSummary === 'function') updateSummary();
      if (typeof renderAvailableContainerCards === 'function') renderAvailableContainerCards();
      if (typeof window.refreshGeneralPlanOverlay === 'function') window.refreshGeneralPlanOverlay();
      setApiStatus(`Sinkron otomatis · ${records.length} posisi`);
    } catch (err) {
      // Polling berjalan terus; jangan memunculkan alert tiap beberapa detik.
      console.warn('[Stowage polling]', err.message);
    } finally {
      pollingInFlight = false;
    }
  }

  function startPlanPolling() {
    if (pollTimer) return;
    pollTimer = window.setInterval(pollActivePlan, POLL_INTERVAL_MS);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') pollActivePlan();
    });
  }

  async function loadActivePlan() {
    if (!activePlanId) {
      clearPlanContainerState();
      return;
    }

    const planId = activePlanId;
    const requestToken = ++planLoadToken;
    loadingPlan = true;
    setApiStatus('Mengambil kontainer dan posisi dari database...');
    try {
      await loadContainerPool();
      if (requestToken !== planLoadToken || planId !== activePlanId) return;
      const body = await apiRequest(`/plans/${planId}/positions?application_code=${PAGE_CODE}`);
      if (requestToken !== planLoadToken || planId !== activePlanId) return;
      const positions = body.data?.positions || [];
      lastPlanSignature = getPlanSignature(body, positions);
      localDirty = false;
      records = positions.map(mapPosition);
      if (typeof render === 'function') render(false);
      if (typeof updateSummary === 'function') updateSummary();
      if (typeof renderAvailableContainerCards === 'function') renderAvailableContainerCards();
      if (typeof window.refreshGeneralPlanOverlay === 'function') window.refreshGeneralPlanOverlay();
      setApiStatus(`Terhubung · Voyage ${activeVoyageId} · Plan ${activePlanId} · ${records.length} posisi`);
    } catch (err) {
      setApiStatus(`Gagal memuat plan: ${err.message}`, true);
    } finally {
      if (requestToken === planLoadToken) loadingPlan = false;
    }
  }

  async function ensureContainerId(record) {
    const key = normalizeNo(record.number);
    const desiredFt = sizeFtFromLabel(record.size);
    // Utamakan ID yang sudah dipegang record: nomor kontainer bisa saja baru
    // diubah di form, sehingga pencarian berdasarkan nomor tidak menemukannya.
    const knownById = record.containerId != null
      ? databaseRows.find((row) => Number(row.id) === Number(record.containerId))
      : null;
    const known = knownById || apiContainersByNumber.get(key);

    if (known) {
      const currentFt = sizeFtFromLabel(known.feet || known.size);

      // Pengaman kedua: jangan pernah mengirim PUT yang menyangkut 40 FT,
      // walau kondisi di form sudah berubah (misal dari hasil polling).
      if (
        currentFt !== desiredFt &&
        !(isSingleCellSize(currentFt) && isSingleCellSize(desiredFt))
      ) {
        throw new Error(
          `Ukuran ${currentFt} FT tidak dapat diubah menjadi ${desiredFt} FT lewat update. ` +
          'Hanya 20 FT ↔ 21 FT yang diizinkan.'
        );
      }

      // Semua field master yang bisa diedit ikut di-PUT. Sebelumnya hanya
      // type/ukuran yang dikirim, sehingga edit nomor, berat, dan pelabuhan
      // muncul lagi sebagai data lama setelah plan dimuat ulang.
      const updates = {};
      const currentType = String(known.type || 'DC').toUpperCase();
      const desiredType = String(record.type || 'DC').toUpperCase();
      const desiredNumber = String(record.number || '').trim().toUpperCase();
      const currentWeight = normalizeWeightForApi(known.weight);
      const desiredWeight = normalizeWeightForApi(record.weight);
      const currentLoadingPort = normalizePortForApi(known.loadingPort);
      const desiredLoadingPort = normalizePortForApi(record.loadingPort);
      const currentDestinationPort = normalizePortForApi(known.destinationPort || known.port);
      const desiredDestinationPort = normalizePortForApi(record.port || record.destinationPort);
      const currentCommodity = String(known.commodity || '').trim().toUpperCase();
      const desiredCommodity = String(record.commodity ?? '').trim().toUpperCase();

      if (currentType !== desiredType) updates.container_type = desiredType;
      if (currentFt !== desiredFt) updates.size_ft = desiredFt;
      if (desiredNumber && normalizeNo(known.number) !== key) {
        updates.container_no = desiredNumber;
      }
      if (currentWeight !== desiredWeight) updates.weight_ton = desiredWeight;
      if (currentLoadingPort !== desiredLoadingPort) {
        updates.loading_port = desiredLoadingPort || null;
      }
      if (currentDestinationPort !== desiredDestinationPort) {
        updates.destination_port = desiredDestinationPort || null;
      }
      if (currentCommodity !== desiredCommodity) {
        updates.commodity = desiredCommodity || null;
      }

      if (Object.keys(updates).length > 0) {
        const updated = await apiRequest(planContainersPath(`/${known.id}`), {
          method: 'PUT',
          body: JSON.stringify(updates)
        });
        const mapped = mapApiContainer(updated.data || updated);
        const savedFt = sizeFtFromLabel(mapped.feet || mapped.size);
        if (savedFt !== desiredFt) {
          throw new Error(
            `Laravel mengembalikan ${savedFt} FT untuk ${record.number}, padahal dikirim ${desiredFt} FT. ` +
            'Periksa $fillable size_ft dan validasi size_ft di ContainerController.'
          );
        }
        const savedType = String(mapped.type || 'DC').toUpperCase();
        if (savedType !== desiredType) {
          throw new Error(
            `Laravel mengembalikan type ${savedType} untuk ${record.number}, padahal dikirim ${desiredType}. ` +
            'Periksa $fillable container_type dan validasi ContainerController.'
          );
        }
        if (desiredNumber && normalizeNo(mapped.number) !== key) {
          throw new Error(
            `Laravel mengembalikan nomor ${mapped.number} untuk ${desiredNumber}. ` +
            'Periksa $fillable container_no dan validasi ContainerController.'
          );
        }
        const idx = databaseRows.findIndex((row) => Number(row.id) === Number(mapped.id));
        if (idx >= 0) databaseRows[idx] = { ...databaseRows[idx], ...mapped };
        const oldKey = normalizeNo(known.number);
        if (oldKey && oldKey !== key) apiContainersByNumber.delete(oldKey);
        apiContainersByNumber.set(key, { ...known, ...mapped });
        record.number = mapped.number;
        record.size = mapped.feet;
        record.type = mapped.type;
        record.weight = mapped.weight;
        record.loadingPort = mapped.loadingPort;
        record.destinationPort = mapped.destinationPort;
        record.port = mapped.port;
        record.containerId = Number(mapped.id);
        return Number(mapped.id);
      }
      record.containerId = Number(known.id);
      return Number(known.id);
    }

    if (record.containerId) return Number(record.containerId);

    const created = await apiRequest(planContainersPath(''), {
      method: 'POST',
      body: JSON.stringify({
        container_no: record.number,
        size_ft: sizeFtFromLabel(record.size),
        container_type: record.type || 'DC',
        weight_ton: Number(record.weight || 0),
        loading_port: record.loadingPort || null,
        destination_port: record.port || null,
        source: 'MANUAL'
      })
    });
    const c = created.data;
    if (!c?.id) throw new Error(`API tidak mengembalikan ID untuk kontainer ${record.number}`);
    const mapped = mapApiContainer(c);
    const savedFt = sizeFtFromLabel(mapped.feet || mapped.size);
    if (savedFt !== desiredFt) {
      throw new Error(
        `Laravel membuat ${savedFt} FT untuk ${record.number}, padahal dikirim ${desiredFt} FT. ` +
        'Periksa $fillable size_ft dan validasi size_ft di method store().'
      );
    }
    databaseRows.push(mapped);
    apiContainersByNumber.set(key, mapped);
    record.containerId = mapped.id;
    return mapped.id;
  }

  async function persistPositionsNow() {
    if (!activePlanId || loadingPlan) return;
    saveInFlight = true;
    try {
      const payloadPositions = [];
      for (const record of records) {
        const containerId = await ensureContainerId(record);
        let rowNo;
        let tier;
        if (String(record.bay) === 'AH') {
          // AFTER HATCH memakai dua slot dengan label Tier 82 di tampilan PPC.
          rowNo = Number(record.slot) === 4 ? 4 : 3;
          tier = 8;
        } else {
          const layout = CELL_LAYOUT[Number(record.slot)];
          if (!layout) throw new Error(`Slot ${record.slot} tidak memiliki CELL_LAYOUT.`);
          rowNo = Number(layout.row);
          tier = toApiTier(layout.tier);
        }
        payloadPositions.push({
          container_id: containerId,
          bay: toApiBay(record.bay),
          slot: Number(record.slot),
          cell_no: String(record.cellNo || getCellNo(record.bay, record.slot)),
          row_no: rowNo,
          tier,
          dir40: record.size === '40 FT' ? (record.dir40 || null) : null,
          mov: Number(record.mov || 1),
          placed_at: record.placedAt || null
        });
      }
      // Master bisa berubah ukuran (20 FT ↔ 21 FT) saat loop di atas.
      if (typeof renderAvailableContainerCards === 'function') renderAvailableContainerCards();
      const body = await apiRequest(`/plans/${activePlanId}/positions?application_code=${PAGE_CODE}`, {
        method: 'PUT',
        body: JSON.stringify({ positions: payloadPositions })
      });
      setApiStatus(`Tersimpan ke Laravel · snapshot ${body.data?.snapshot_no ?? '-'} · ${records.length} posisi`);
      localDirty = false;
      // Biarkan polling mengambil lagi kondisi kanonis setelah save berhasil.
      lastPlanSignature = null;
      notifyGeneralPlanUpdate();
      if (typeof window.refreshGeneralPlanOverlay === 'function') window.refreshGeneralPlanOverlay();
    } finally {
      saveInFlight = false;
    }
  }

  // Beri tahu General Plan (panel overlay & jendela cetak) agar langsung
  // menarik posisi lewat AJAX tanpa refresh saat kontainer diletakkan/diubah.
  function notifyGeneralPlanUpdate() {
    try {
      const gpWindow = window.generalPlanWindow;
      if (gpWindow && !gpWindow.closed) {
        gpWindow.postMessage({ type: 'PPC_POSITIONS_UPDATED', planId: activePlanId }, '*');
      }
    } catch (_) {
      // Fallback ke storage event + polling bila postMessage tidak tersedia.
    }
    try {
      localStorage.setItem('lpc_general_plan_sync', JSON.stringify({ planId: activePlanId, at: Date.now() }));
    } catch (_) {
      // localStorage mungkin tidak tersedia pada konteks file://.
    }
  }

  // Batasi debounce/save queue sebelum operasi reset agar posisi lama tidak
  // tertulis kembali ke server setelah Bay dikosongkan.
  async function waitForPendingSave() {
    if (saveTimer) {
      clearTimeout(saveTimer);
      saveTimer = null;
    }
    try {
      await saveQueue;
    } catch (_) {
      // saveQueue sudah memiliki handler .catch di window.save.
    }
    saveQueue = Promise.resolve();
  }

  // Kosongkan seluruh posisi plan aktif lewat endpoint yang sudah ada.
  window.clearBayPositions = async function () {
    if (!activePlanId) throw new Error('Plan aktif belum tersedia.');
    await waitForPendingSave();
    const body = await apiRequest(`/plans/${activePlanId}/positions?application_code=${PAGE_CODE}`, {
      method: 'PUT',
      body: JSON.stringify({ positions: [] })
    });
    records = [];
    localDirty = false;
    lastPlanSignature = null;
    if (typeof render === 'function') render(false);
    if (typeof updateSummary === 'function') updateSummary();
    if (typeof renderAvailableContainerCards === 'function') renderAvailableContainerCards();
    setApiStatus(`Bay Content dikosongkan dari plan ${activePlanId}.`);
    notifyGeneralPlanUpdate();
    if (typeof window.refreshGeneralPlanOverlay === 'function') window.refreshGeneralPlanOverlay();
    return body;
  };

  // Hapus seluruh kontainer dan posisi hanya dari plan aktif.
  window.resetAllContainers = async function () {
    await waitForPendingSave();
    const body = await apiRequest(planContainersPath('/reset'), { method: 'DELETE' });
    setApiStatus(`Semua kontainer plan ${activePlanId} dikosongkan.`);
    notifyGeneralPlanUpdate();
    if (typeof window.refreshGeneralPlanOverlay === 'function') window.refreshGeneralPlanOverlay();
    return body;
  };

  // Alias lama untuk kompatibilitas.
  window.resetImportedContainers = window.resetAllContainers;

  // Replace local-only save with a debounced API save. UI remains responsive while saving.
  function queuePersistNow() {
    saveQueue = saveQueue.then(persistPositionsNow).catch(err => {
      setApiStatus(`Gagal menyimpan ke API: ${err.message}`, true);
      // Izinkan polling mengambil kembali kondisi kanonis dari database.
      localDirty = false;
    });
    return saveQueue;
  }

  // Simpan segera untuk aksi peletakan/edit agar tidak hilang saat halaman di-refresh.
  window.saveNow = function() {
    if (typeof updateHeaderMeta === 'function') updateHeaderMeta();
    if (typeof updateStowageContext === 'function') updateStowageContext();
    if (typeof updateSummary === 'function') updateSummary();
    if (typeof renderAvailableContainerCards === 'function') renderAvailableContainerCards();
    localDirty = true;
    if (saveTimer) {
      clearTimeout(saveTimer);
      saveTimer = null;
    }
    return queuePersistNow();
  };

  window.save = function() {
    if (typeof updateHeaderMeta === 'function') updateHeaderMeta();
    if (typeof updateStowageContext === 'function') updateStowageContext();
    if (typeof updateSummary === 'function') updateSummary();
    if (typeof renderAvailableContainerCards === 'function') renderAvailableContainerCards();
    localDirty = true;
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      saveTimer = null;
      queuePersistNow();
    }, 650);
  };

  async function initializeApiBridge() {
    ensureApiToolbar();
    const requestedBase = pageParams.get('apiBase');
    document.querySelectorAll('[data-back-to-plans]').forEach((link) => {
      const url = new URL(link.href, location.href);
      if (requestedBase) url.searchParams.set('apiBase', requestedBase);
      link.href = url.href;
    });
    const runLoader = async (label, loader) => {
      try {
        return await loader();
      } catch (err) {
        setApiStatus(`Gagal memuat ${label}: ${err.message}`, true);
        return null;
      }
    };
    await runLoader('voyage dan plan', async () => {
      await loadShips();
      await loadVoyages();
      if (activeVoyageId) await loadPlansForVoyage();
      else clearPlanContainerState();
    });
  }

  // Initialize immediately so the legacy window-load handlers use the API loader.
  // Skeleton ditampilkan oleh app.js sebelum script ini berjalan. API yang selesai
  // lebih cepat tidak memotong durasi 4 detik; timer ui-state.js yang menutupnya.
  window.syncStowageNow = pollActivePlan;

  window.__stowageInitializing = true;
  initializeApiBridge().finally(() => {
    window.__stowageInitializing = false;
    if (typeof hideInitialAppSkeleton === 'function') hideInitialAppSkeleton();
    else if (typeof hideAppSkeleton === 'function') hideAppSkeleton();
    // Mulai sinkronisasi otomatis antar user setelah data awal siap.
    startPlanPolling();
  });
})();
