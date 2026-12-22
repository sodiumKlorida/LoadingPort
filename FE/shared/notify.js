(() => {
  function showAppToast(message, type = 'info') {
    let host = document.getElementById('appToastHost');
    if (!host) {
      host = document.createElement('div');
      host.id = 'appToastHost';
      host.className = 'pointer-events-none fixed right-4 top-4 z-[500] flex w-[min(92vw,360px)] flex-col gap-2 print:hidden';
      document.body.appendChild(host);
    }
    const palette = type === 'error'
      ? { wrap: 'border-rose-200 bg-rose-50 text-rose-900', dot: 'bg-rose-600' }
      : type === 'success'
        ? { wrap: 'border-emerald-200 bg-emerald-50 text-emerald-900', dot: 'bg-emerald-600' }
        : { wrap: 'border-sky-200 bg-sky-50 text-sky-900', dot: 'bg-sky-600' };
    const toast = document.createElement('div');
    toast.className = `pointer-events-auto flex translate-x-4 items-start gap-3 rounded-xl border px-4 py-3 text-sm font-semibold opacity-0 shadow-lg transition duration-300 ease-out ${palette.wrap}`;
    toast.setAttribute('role', type === 'error' ? 'alert' : 'status');
    const close = document.createElement('button');
    close.type = 'button';
    close.className = '-mr-1 -mt-1 rounded-lg px-1.5 py-0.5 text-lg leading-none opacity-60 transition hover:opacity-100';
    close.setAttribute('aria-label', 'Tutup notifikasi');
    close.textContent = '×';
    toast.innerHTML = `<span class="mt-1 h-2.5 w-2.5 shrink-0 rounded-full ${palette.dot}"></span><p class="min-w-0 flex-1 leading-snug"></p>`;
    toast.querySelector('p').textContent = String(message ?? '');
    toast.appendChild(close);
    host.appendChild(toast);
    requestAnimationFrame(() => toast.classList.remove('translate-x-4', 'opacity-0'));
    const dismiss = () => { toast.classList.add('translate-x-4', 'opacity-0'); setTimeout(() => toast.remove(), 300); };
    close.addEventListener('click', dismiss);
    setTimeout(dismiss, 4500);
  }

  function showAppConfirm(message, options = {}) {
    const {
      title = 'Konfirmasi',
      confirmText = 'Ya, lanjutkan',
      cancelText = 'Batal',
      danger = false,
    } = options || {};
    return new Promise((resolve) => {
      const overlay = document.createElement('div');
      overlay.className = 'fixed inset-0 z-[600] flex items-center justify-center bg-slate-950/50 p-4 print:hidden';
      overlay.innerHTML = `
        <div class="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl" role="dialog" aria-modal="true">
          <h3 class="text-base font-extrabold text-slate-900"></h3>
          <p class="mt-2 whitespace-pre-line text-sm leading-relaxed text-slate-600"></p>
          <div class="mt-5 flex justify-end gap-2">
            <button type="button" data-confirm-cancel class="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-bold text-slate-700 transition hover:bg-slate-100">${cancelText}</button>
            <button type="button" data-confirm-ok class="rounded-xl px-4 py-2 text-sm font-bold text-white transition ${danger ? 'bg-rose-600 hover:bg-rose-700' : 'bg-sky-700 hover:bg-sky-800'}">${confirmText}</button>
          </div>
        </div>`;
      overlay.querySelector('h3').textContent = String(title);
      overlay.querySelector('p').textContent = String(message ?? '');
      overlay.querySelector('[data-confirm-cancel]').textContent = String(cancelText ?? 'Batal');
      overlay.querySelector('[data-confirm-ok]').textContent = String(confirmText ?? 'Ya, lanjutkan');
      const cleanup = (val) => { overlay.remove(); document.removeEventListener('keydown', onKey); resolve(val); };
      const onKey = (e) => { if (e.key === 'Escape') cleanup(false); if (e.key === 'Enter') cleanup(true); };
      overlay.addEventListener('click', (e) => { if (e.target === overlay) cleanup(false); });
      overlay.querySelector('[data-confirm-cancel]').addEventListener('click', () => cleanup(false));
      overlay.querySelector('[data-confirm-ok]').addEventListener('click', () => cleanup(true));
      document.addEventListener('keydown', onKey);
      document.body.appendChild(overlay);
      overlay.querySelector('[data-confirm-ok]').focus();
    });
  }

  window.showAppToast = showAppToast;
  window.showAppConfirm = showAppConfirm;
  window.alert = function (message) { showAppToast(message, 'error'); };
})();
