// =========================================================================
// OVERLAY PROGRESS IMPORT LOADING LIST
// =========================================================================
let importProgressOverlay = null;

function ensureImportProgressOverlay() {
    if (importProgressOverlay?.isConnected) return importProgressOverlay;

    const overlay = document.createElement('div');
    overlay.id = 'importProgressOverlay';
    overlay.className = 'fixed inset-0 z-[300] hidden items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm print:hidden';
    overlay.setAttribute('role', 'status');
    overlay.setAttribute('aria-live', 'polite');
    overlay.innerHTML = `
        <div class="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-xl">
            <div class="mx-auto h-10 w-10 animate-spin rounded-full border-4 border-sky-100 border-t-sky-600"></div>
            <h3 class="mt-4 text-base font-extrabold text-slate-900">Import Loading List</h3>
            <p data-import-progress-text class="mt-1 text-sm text-slate-600">Membaca file Excel...</p>
            <p class="mt-3 text-xs text-slate-400">Jangan tutup halaman ini sampai proses selesai.</p>
        </div>`;
    document.body.appendChild(overlay);
    importProgressOverlay = overlay;
    return overlay;
}

function showImportProgress(message) {
    const overlay = ensureImportProgressOverlay();
    const text = overlay.querySelector('[data-import-progress-text]');
    if (text) text.textContent = message || 'Memproses file Excel...';
    overlay.classList.remove('hidden');
    overlay.classList.add('flex');
    document.body.setAttribute('aria-busy', 'true');
}

function updateImportProgress(message) {
    const overlay = ensureImportProgressOverlay();
    const text = overlay.querySelector('[data-import-progress-text]');
    if (text) text.textContent = message || 'Memproses file Excel...';
    if (overlay.classList.contains('hidden')) showImportProgress(message);
}

function hideImportProgress() {
    if (!importProgressOverlay) return;
    importProgressOverlay.classList.add('hidden');
    importProgressOverlay.classList.remove('flex');
    document.body.removeAttribute('aria-busy');
}

// =========================================================================
// LIST CONTAINER TERSEDIA DI SIDEBAR (DRAGGABLE KE SLOT BAY)
// =========================================================================
async function ensureSidebarDatabaseLoaded(forceRefresh = false) {
    const statusEl = $('availableDbStatus');

    if (!forceRefresh && databaseRows.length > 0) {
        mergeImportedContainersIntoPool();
        renderAvailableContainerCards();
        return;
    }

    if (typeof showContainerSkeleton === 'function') showContainerSkeleton();
    try {
        await loadDatabase(forceRefresh);
        mergeImportedContainersIntoPool();
        if (statusEl && databaseRows.length === 0) {
            statusEl.textContent = 'Belum ada kontainer pada plan ini. Import loading list untuk mulai.';
        }
    } finally {
        if (typeof hideContainerSkeleton === 'function') hideContainerSkeleton();
        else renderAvailableContainerCards();
    }
}

function mergeImportedContainersIntoPool() {
    // Tidak ada gabungan data lokal. Semua container harus berasal dari Laravel API.
}

function renderAvailableContainerCards() {
    const cardsEl = $('availableContainerCards');
    const statusEl = $('availableDbStatus');
    if (!cardsEl) return;
    // Skeleton sedang aktif: placeholder tidak boleh ditimpa data lama.
    if (cardsEl.dataset.skeleton === '1') return;

    if (window.apiContainerLoadError) {
        if (statusEl) statusEl.textContent = `API gagal: ${window.apiContainerLoadError}`;
        cardsEl.innerHTML = `
            <div class="rounded-xl border border-dashed border-rose-300 bg-rose-50 p-4 text-center text-xs text-rose-700">
                Gagal memuat kontainer: ${esc(window.apiContainerLoadError)}
            </div>
        `;
        return;
    }

    const loadedNumbers = new Set(
        records.map((r) => String(r.number || '').trim().toUpperCase())
    );

    const searchQuery = ($('sidebarContainerSearch')?.value || '').trim().toLowerCase();
    const clearBtn = $('clearSidebarContainerSearchBtn');
    if (clearBtn) clearBtn.classList.toggle('hidden', searchQuery === '');

    const availableRows = databaseRows.filter(
        (r) => !loadedNumbers.has(String(r.number || '').trim().toUpperCase())
    );

    const filteredRows = availableRows.filter((r) => {
        if (
            sidebarSizeFilter !== 'ALL' &&
            sizeFtFromLabel(r.feet || r.size) !== Number(sidebarSizeFilter)
        ) return false;

        if (!searchQuery) return true;
        const haystack = String(r.number || '').toLowerCase();
        return haystack.includes(searchQuery);
    });

    if (statusEl) {
        statusEl.textContent = databaseRows.length === 0
            ? 'Belum ada kontainer pada plan ini'
            : `${availableRows.length} tersedia dari ${databaseRows.length} unit`;
    }

    if (sidebarTonnageSort === 'asc' || sidebarTonnageSort === 'desc') {
        const direction = sidebarTonnageSort === 'asc' ? 1 : -1;
        filteredRows.sort((a, b) => {
            const aMissing = a.weight === null || a.weight === undefined || String(a.weight).trim() === '';
            const bMissing = b.weight === null || b.weight === undefined || String(b.weight).trim() === '';
            if (aMissing !== bMissing) return aMissing ? 1 : -1;
            if (aMissing && bMissing) return 0;
            return (Number(a.weight) - Number(b.weight)) * direction;
        });
    }

    if (filteredRows.length === 0) {
        cardsEl.innerHTML = `
            <div class="rounded-xl border border-dashed border-slate-300 bg-white p-4 text-center text-xs text-slate-500">
                ${databaseRows.length === 0 ? 'Belum ada kontainer pada plan ini. Import loading list untuk mulai.' : 'Tidak ada kontainer tersedia yang cocok.'}
            </div>
        `;
        return;
    }

    cardsEl.innerHTML = filteredRows
        .map((r) => {
            const sizeLabel = normalizeSizeLabel(r.feet || r.size);
            const is40 = sizeLabel === '40 FT';
            const is21 = sizeLabel === '21 FT';
            const cardBorder = is40
                ? 'border-amber-300 bg-amber-50/75 hover:border-amber-500'
                : is21
                    ? 'border-violet-300 bg-violet-50/75 hover:border-violet-500'
                    : 'border-sky-300 bg-sky-50/75 hover:border-sky-500';
            const badgeStyle = is40
                ? 'bg-amber-200 text-amber-950'
                : is21
                    ? 'bg-violet-200 text-violet-950'
                    : 'bg-sky-200 text-sky-950';

            return `
            <div draggable="true" data-pool-index="${r.index}"
                title="Seret (drag) kartu kontainer ini ke slot Bay"
                class="pool-container-card flex min-h-[58px] min-w-[205px] max-w-[270px] basis-[240px] shrink-0 cursor-grab items-center gap-2 rounded-lg border px-2 py-1.5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md active:cursor-grabbing ${cardBorder}">
                <span class="container-3d-preview container-list-preview" data-container-size="${esc(sizeLabel)}" aria-hidden="true"></span>
                <div class="min-w-0 flex-1">
                    <div class="flex items-center justify-between gap-1.5">
                        <span class="truncate font-mono text-xs font-black tracking-tight text-slate-900">${esc(r.number)}</span>
                        <span class="shrink-0 rounded px-1.5 py-0.5 text-[10px] font-extrabold ${badgeStyle}">${sizeLabel}</span>
                    </div>
                    <div class="mt-1 flex items-center justify-between gap-1 text-[10px] font-bold text-slate-700">
                        <span class="min-w-0 truncate">${esc(r.loadingPort || $('stowageLoadingPort')?.value || '—')} &rarr; ${esc(r.port || $('stowageDestinationPort')?.value || '—')}</span>
                        <span class="shrink-0 font-extrabold text-slate-900">${esc(formatTon(r.weight))} TON</span>
                    </div>
                </div>
            </div>
            `;
        })
        .join('');
}

$('sidebarContainerSearch')?.addEventListener('input', renderAvailableContainerCards);
$('clearSidebarContainerSearchBtn')?.addEventListener('click', () => {
    $('sidebarContainerSearch').value = '';
    renderAvailableContainerCards();
    $('sidebarContainerSearch').focus();
});

$('refreshSidebarDbBtn')?.addEventListener('click', async () => {
    const btn = $('refreshSidebarDbBtn');
    if (btn) { btn.disabled = true; btn.classList.add('is-loading'); }
    try {
        if (typeof window.refreshAllLaravelData === 'function') await window.refreshAllLaravelData();
        else await ensureSidebarDatabaseLoaded(true);
        if (typeof renderAvailableContainerCards === 'function') renderAvailableContainerCards();
    } catch (err) {
        alert('Gagal memuat ulang data Laravel: ' + err.message);
    } finally {
        if (btn) { btn.disabled = false; btn.classList.remove('is-loading'); }
    }
});

$('sidebarSizeFilterSelect')?.addEventListener('change', (e) => {
    sidebarSizeFilter = e.target.value || 'ALL';
    renderAvailableContainerCards();
});

// Drag start dari List Container di Sidebar (samakan opacity ghost drag seperti drag pada bay)
$('availableContainerCards')?.addEventListener('dragstart', (e) => {
    const card = e.target.closest('.pool-container-card[draggable="true"]');
    if (!card) {
        e.preventDefault();
        return;
    }

    const poolIndex = Number(card.dataset.poolIndex);
    const container = databaseRows.find((x) => x.index === poolIndex);
    if (!container) {
        e.preventDefault();
        return;
    }

    draggedItem = { source: 'pool', container };
    if (e.dataTransfer) {
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', 'pool:' + container.index);

        // Buat drag image solid ber-opacity penuh agar jelas & identik dengan kartu bay
        const ghost = card.cloneNode(true);
        ghost.style.width = `${card.offsetWidth}px`;
        ghost.style.opacity = '1';
        ghost.style.position = 'fixed';
        ghost.style.top = '-9999px';
        ghost.style.left = '-9999px';
        ghost.style.pointerEvents = 'none';
        document.body.appendChild(ghost);
        e.dataTransfer.setDragImage(ghost, Math.round(card.offsetWidth / 2), Math.round(card.offsetHeight / 2));
        requestAnimationFrame(() => ghost.remove());
    }

    // Pada tablet/mobile drawer, tutup backdrop sementara atau tetap terlihat saat drag ke kanan
    if (window.innerWidth < 1024) {
        closeMobileSidebar();
    }

    const spec = getDraggedSpec();
    requestAnimationFrame(() => {
        applyDragVisualHighlights(spec);
    });
});

$('availableContainerCards')?.addEventListener('dragend', () => {
    stopBayAutoScroll();
    hideTrashDropZone();
    clearDragVisualHighlights();
    draggedItem = null;
});


$('tonnageSort')?.addEventListener('change', (e) => { sidebarTonnageSort = e.target.value || 'none'; renderAvailableContainerCards(); });


// Import Loading List Excel langsung ke database Laravel.
const normImportNo = (v) => String(v ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const importKey = (v) => String(v ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
const ISO_CONTAINER_NO = /^[A-Z]{4}\d{7}$/;
const isIsoContainerNo = (v) => ISO_CONTAINER_NO.test(normImportNo(v));

function parseImportContainerNo(value) {
    const normalized = normImportNo(value);
    if (ISO_CONTAINER_NO.test(normalized)) return normalized;
    // Sebagian Loading List memberi prefix/suffix pada nomor kontainer.
    const candidate = normalized.slice(-11);
    return ISO_CONTAINER_NO.test(candidate) ? candidate : null;
}

function parseImportSize(value) {
    const match = String(value ?? '').match(/\b(20|21|40)\b/);
    if (!match) return 0;
    const ft = Number(match[1]);
    return [20, 21, 40].includes(ft) ? ft : 0;
}

function parseImportNumber(value) {
    if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
    // Format Excel umum memakai koma sebagai desimal: 23,5 -> 23.5.
    const parsed = Number(String(value ?? '').trim().replace(',', '.'));
    return Number.isFinite(parsed) ? parsed : 0;
}

function findImportSheet(wb) {
    const exact = wb.SheetNames.find((name) => name.trim().toLowerCase() === 'll');
    if (exact) return exact;
    const noContainerKeys = ['nocontainer', 'containerno', 'nomorcontainer', 'nomorkontainer'];
    return wb.SheetNames.find((name) => {
        const rows = XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, defval: '', raw: true });
        return rows.some((row) => row.some((cell) => noContainerKeys.includes(importKey(cell))));
    }) || null;
}

async function importLoadingList(file) {
    if (!window.XLSX) throw new Error('Library pembaca Excel belum termuat. Periksa koneksi lalu muat ulang.');
    if (!window.StowageAPI?.importContainers) throw new Error('Endpoint import Laravel belum tersedia. Muat ulang halaman.');

    showImportProgress('Membaca file Excel...');
    const wb = XLSX.read(await file.arrayBuffer(), { type: 'array', cellDates: false });
    updateImportProgress('Memvalidasi sheet dan baris kontainer...');
    const sheetName = findImportSheet(wb);
    if (!sheetName) throw new Error('Sheet berisi NO CONTAINER tidak ditemukan pada file Excel.');
    const rows = XLSX.utils.sheet_to_json(wb.Sheets[sheetName], { header: 1, defval: '', raw: true });
    const headerIndex = rows.findIndex((row) =>
        row.some((cell) => ['nocontainer', 'containerno', 'nomorcontainer', 'nomorkontainer'].includes(importKey(cell)))
    );
    if (headerIndex < 0) throw new Error(`Header NO CONTAINER tidak ditemukan pada sheet ${sheetName}.`);

    const headers = rows[headerIndex].map(importKey);
    const findCol = (...keys) => headers.findIndex((h) => keys.includes(h));
    const col = {
        no: findCol('nocontainer', 'containerno', 'nomorcontainer', 'nomorkontainer', 'container', 'kontainer'),
        weight: findCol('tonase', 'weight', 'berat', 'weightton', 'grossweight'),
        description: findCol('description', 'deskripsi', 'desc'),
        seal: findCol('seal', 'sealno', 'nomorseal'),
        size20: findCol('20', '20ft', '20feet', 'size20'),
        size21: findCol('21', '21ft', '21feet', 'size21'),
        size40: findCol('40', '40ft', '40feet', '40hc', '40hq', 'size40'),
        size: findCol('size', 'feet', 'ft', 'ukuran', 'ukurankontainer', 'sizecontainer', 'containersize'),
        remarks: findCol('remarks', 'remark', 'keterangan', 'catatan', 'note')
    };
    if (col.no < 0) throw new Error('Kolom NO CONTAINER tidak ditemukan.');

    const containers = [];
    let ignoredNonContainer = 0;
    let invalidSize = 0;
    const seen = new Set();

    for (const row of rows.slice(headerIndex + 1)) {
        const number = parseImportContainerNo(row[col.no]);
        if (!number) {
            if (String(row[col.no] ?? '').trim()) ignoredNonContainer++;
            continue;
        }

        const val20 = col.size20 >= 0 ? parseImportNumber(row[col.size20]) : 0;
        const val21 = col.size21 >= 0 ? parseImportNumber(row[col.size21]) : 0;
        const val40 = col.size40 >= 0 ? parseImportNumber(row[col.size40]) : 0;
        let sizeFt = val40 > 0 ? 40 : val21 > 0 ? 21 : val20 > 0 ? 20 : 0;
        if (!sizeFt && col.size >= 0) sizeFt = parseImportSize(row[col.size]);
        if (!sizeFt) { invalidSize++; continue; }
        if (seen.has(number)) continue;
        seen.add(number);

        containers.push({
            number,
            feet: `${sizeFt} FT`,
            type: 'DC',
            weight: col.weight >= 0 ? parseImportNumber(row[col.weight]) : 0,
            description: col.description >= 0 ? String(row[col.description] ?? '').trim() : '',
            seal: col.seal >= 0 ? String(row[col.seal] ?? '').trim() : '',
            remarks: col.remarks >= 0 ? String(row[col.remarks] ?? '').trim() : '',
            loadingPort: normalizePort($('stowageLoadingPort')?.value || ''),
            port: normalizePort($('stowageDestinationPort')?.value || '')
        });
    }

    if (!containers.length) {
        throw new Error(`Tidak ada kontainer valid. Sheet: ${sheetName}; header di baris ${headerIndex + 1}; baris non-kontainer: ${ignoredNonContainer}; ukuran tidak terbaca: ${invalidSize}.`);
    }

    hideImportProgress();
    const preview = `Preview Import Loading List\nSheet: ${sheetName}\nKontainer valid: ${containers.length}\nBaris non-kontainer: ${ignoredNonContainer}\nUkuran tidak valid/kosong: ${invalidSize}\n\nLanjutkan simpan ke database Laravel?`;
    if (!window.confirm(preview)) return { cancelled: true, total: containers.length };

    showImportProgress(`Menyimpan ${containers.length} kontainer ke database...`);
    const result = await window.StowageAPI.importContainers(containers);
    const counts = result.data || {};
    updateImportProgress('Menyegarkan daftar kontainer...');
    try {
        await window.loadDatabaseFromLaravel(true);
    } catch (err) {
        // Import sudah berhasil; gagal refresh daftar tidak boleh dilaporkan sebagai gagal import.
        console.warn('[Import Loading List] Refresh daftar gagal:', err);
    }
    renderAvailableContainerCards();

    const added = Number(counts.inserted || 0);
    const skipped = Number(counts.skipped_duplicates || 0);
    const failed = Number(counts.failed || 0);
    const summary = `Import selesai. Total valid: ${containers.length}; berhasil disimpan: ${added}; duplikat: ${skipped}; gagal: ${failed}; non-kontainer: ${ignoredNonContainer}; ukuran tidak valid: ${invalidSize}.`;
    if ($('availableDbStatus')) $('availableDbStatus').textContent = `${databaseRows.length} kontainer dimuat dari Laravel`;
    return { added, skipped, failed, ignoredNonContainer, invalidSize, total: containers.length, summary };
}

$('importContainerBtn')?.addEventListener('click', () => $('importContainerFile')?.click());
$('importContainerFile')?.addEventListener('change', async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (typeof showContainerSkeleton === 'function') showContainerSkeleton();
    showImportProgress('Membaca file Excel...');
    try {
        const result = await importLoadingList(file);
        if (result.cancelled) return;
        alert(result.summary);
    } catch (error) {
        alert(`Import gagal: ${error.message}`);
        console.error('[Import Loading List]', error);
    } finally {
        hideImportProgress();
        if (typeof hideContainerSkeleton === 'function') hideContainerSkeleton();
        event.target.value = '';
    }
});
