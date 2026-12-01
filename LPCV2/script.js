const OVERLAY_TIERS = [2, 3, 4, 5];
window.activeTier = 1;

function getTierElement(tier) {
    return document.getElementById(`tier${tier}-content`);
}

function openTier(targetTier) {
    const activeTier = Math.min(5, Math.max(1, Number(targetTier) || 1));
    window.activeTier = activeTier;

    OVERLAY_TIERS.forEach((tier) => {
        const el = getTierElement(tier);
        if (!el) return;

        if (tier <= activeTier) {
            el.classList.remove("-translate-x-full");
            el.classList.add("translate-x-0");
        } else {
            el.classList.remove("translate-x-0");
            el.classList.add("-translate-x-full");
        }
    });

    document.querySelectorAll("[data-tier-button]").forEach((button) => {
        const selected = Number(button.dataset.tierButton) === activeTier;
        button.classList.toggle("border-sky-600", selected);
        button.classList.toggle("bg-sky-600", selected);
        button.classList.toggle("text-white", selected);
        button.classList.toggle("border-slate-300", !selected);
        button.classList.toggle("bg-white", !selected);
        button.classList.toggle("text-slate-700", !selected);
        button.setAttribute("aria-pressed", String(selected));
    });
}

function closeTier() {
    openTier(1);
}

openTier(1);