// Print renderer: Cargo Hold 1 di kiri dan Cargo Hold 2 di kanan.
(() => {
  const getBayNumber = (panel) => {
    const raw = panel?.dataset?.bayPanel || panel?.id?.replace('panel-', '') || '';
    const n = Number(raw);
    return Number.isFinite(n) ? n : -1;
  };

  function clonePrintPanel(sourcePanel, panelHeightClasses) {
    const clone = sourcePanel.cloneNode(true);
    clone.removeAttribute('id');
    clone.querySelectorAll('[id]').forEach((node) => node.removeAttribute('id'));
    clone.querySelectorAll('details').forEach((node) => node.remove());

    clone.classList.remove(
      'min-h-[190px]',
      'min-h-[300px]',
      'md:min-h-[310px]',
      'lg:min-h-[300px]',
      'print:h-[126mm]',
      'print:min-h-[126mm]',
      'print:max-h-[126mm]'
    );
    clone.classList.add(
      ...panelHeightClasses,
      'print:flex-none',
      'print:w-full',
      'print:min-w-0',
      'print:break-inside-avoid',
      'print:rounded',
      'print:shadow-none'
    );
    return clone;
  }

  function createHoldBox(hold, holdItems, panelHeightClasses, fillHeight = false) {
    const holdBox = document.createElement('div');
    holdBox.className = `print:flex print:min-w-0 print:flex-col print:rounded print:border print:border-slate-800 print:p-[1mm]${fillHeight ? ' print:min-h-0 print:flex-1' : ''}`;

    const holdLabel = document.createElement('div');
    holdLabel.className = 'print:flex print:shrink-0 print:items-center print:justify-between print:border-b print:border-slate-400 print:px-[1mm] print:pb-[0.5mm] print:text-[6pt] print:font-extrabold print:tracking-widest print:text-slate-900';
    holdLabel.textContent = hold.label || 'CARGO HOLD';
    holdBox.appendChild(holdLabel);

    const holdGrid = document.createElement('div');
    holdGrid.className = 'print-bay-grid print:flex print:min-h-0 print:flex-1 print:flex-col print:gap-[1mm]';
    holdBox.appendChild(holdGrid);

    holdItems.forEach(({ panel }) => {
      holdGrid.appendChild(clonePrintPanel(panel, panelHeightClasses));
    });
    return holdBox;
  }

  function buildPrintPages() {
    const landscape = window.printOrientation === 'landscape';
    const source = document.getElementById('bays');
    if (!source) return;

    document.getElementById('printPages')?.remove();
    const isTierLayout = Boolean(document.getElementById('tier1-content'));
    const tierIndexes = isTierLayout ? [1, 2, 3, 4, 5] : [null];
    const pageTiers = isTierLayout
      ? landscape
        ? [[1], [2], [3], [4], [5]]
        : [[1, 2], [3, 4], [5]]
      : [[null]];

    // Petakan nomor Bay ke Cargo Hold sesuai data yang dipakai tampilan web.
    const holdByBay = new Map();
    (typeof CARGO_HOLD_GROUPS !== 'undefined' ? CARGO_HOLD_GROUPS : []).forEach((group) => {
      group.bays.forEach((bay) => holdByBay.set(Number(bay), group));
    });

    const itemsByTier = new Map();
    tierIndexes.forEach((tierIndex) => {
      const panelSource = tierIndex
        ? document.getElementById(`tier${tierIndex}-content`)
        : source;
      const panels = Array.from(panelSource?.querySelectorAll('.bay-panel') || [])
        .sort((a, b) => getBayNumber(a) - getBayNumber(b));
      const tierItems = [];
      panels.forEach((panel) => {
        const group = holdByBay.get(getBayNumber(panel));
        if (group) tierItems.push({ panel, hold: group, tierIndex });
      });
      if (tierItems.length) itemsByTier.set(tierIndex, tierItems);
    });
    if (!itemsByTier.size) return;

    const target = document.createElement('main');
    target.id = 'printPages';
    target.className = 'hidden print:block print:w-full print:m-0 print:p-0';

    pageTiers.forEach((tierGroup) => {
      const pageItems = tierGroup.flatMap((tierIndex) => itemsByTier.get(tierIndex) || []);
      if (!pageItems.length) return;
      const page = document.createElement('section');
      page.className = 'hidden print:flex print:w-full print:box-border print:flex-col print:gap-[1mm] print:break-after-page print:px-[1mm] print:py-[1mm]';

      const header = document.getElementById('printHeader');
      if (header) {
        const headerClone = header.cloneNode(true);
        headerClone.removeAttribute('id');
        headerClone.className = 'print:flex print:h-[9mm] print:min-h-[9mm] print:max-h-[9mm] print:shrink-0 print:items-center print:justify-between print:gap-[0.5mm] print:border-b-2 print:border-slate-900 print:px-[2mm] print:pb-[0.5mm]';
        if (isTierLayout) {
          const summary = headerClone.querySelector('#printSummaryLine');
          if (summary) {
            summary.removeAttribute('id');
            const tierLabel = tierGroup
              .map((tierIndex) => `TIER ${String(tierIndex * 2).padStart(2, '0')}`)
              .join(' + ');
            summary.textContent = `${summary.textContent} · ${tierLabel}`;
          }
        }
        page.appendChild(headerClone);
      }

      const pageGrid = document.createElement('div');
      pageGrid.className = 'print:grid print:flex-1 print:min-h-0 print:grid-cols-2 print:gap-[2mm]';
      pageGrid.style.columnGap = '0';
      page.appendChild(pageGrid);

      if (tierGroup.length > 1) {
        tierGroup.forEach((tierIndex, columnIndex) => {
          const tierColumn = document.createElement('div');
          tierColumn.className = 'print:flex print:min-h-0 print:min-w-0 print:flex-col print:gap-[1mm]';
          tierColumn.style.padding = '0 1mm';
          if (columnIndex === 0) {
            tierColumn.style.borderRight = '0.25mm solid #94a3b8';
          }

          const tierLabel = document.createElement('div');
          tierLabel.className = 'print:shrink-0 print:border-b print:border-slate-300 print:px-[1mm] print:py-[0.5mm] print:text-[6pt] print:font-extrabold print:tracking-wide print:text-slate-800';
          tierLabel.textContent = `TIER ${String(tierIndex * 2).padStart(2, '0')}`;
          tierColumn.appendChild(tierLabel);

          const panelHeightClasses = ['print:h-[30mm]', 'print:min-h-[30mm]', 'print:max-h-[30mm]'];
          CARGO_HOLD_GROUPS.forEach((hold) => {
            const holdItems = (itemsByTier.get(tierIndex) || [])
              .filter((item) => item.hold.id === hold.id);
            if (holdItems.length) {
              tierColumn.appendChild(createHoldBox(hold, holdItems, panelHeightClasses, true));
            }
          });
          pageGrid.appendChild(tierColumn);
        });
      } else {
        const panelHeightClasses = landscape
          ? ['print:h-[40mm]', 'print:min-h-[40mm]', 'print:max-h-[40mm]']
          : ['print:h-[30mm]', 'print:min-h-[30mm]', 'print:max-h-[30mm]'];
        CARGO_HOLD_GROUPS.forEach((hold) => {
          const holdItems = pageItems.filter((item) => item.hold.id === hold.id);
          if (holdItems.length) {
            const holdBox = createHoldBox(hold, holdItems, panelHeightClasses);
            if (pageGrid.children.length === 0) {
              holdBox.style.borderRight = '0.25mm solid #94a3b8';
            } else if (pageGrid.children.length === 1) {
              holdBox.style.borderLeft = '0';
            }
            pageGrid.appendChild(holdBox);
          }
        });
      }

      target.appendChild(page);
    });

    document.body.appendChild(target);
  }

  window.addEventListener('beforeprint', buildPrintPages);
  window.addEventListener('afterprint', () => document.getElementById('printPages')?.remove());
  window.buildStowagePrintPreview = buildPrintPages;
})();
