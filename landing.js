// Sleepy Hallows landing page interactions (externalized for strict CSP: script-src 'self').
(() => {
  const v = document.getElementById("devVideo");
  const btn = document.getElementById("devPlay");
  if (v && btn) {
    btn.addEventListener("click", () => {
      btn.classList.add("is-hidden");
      v.play().catch(() => {});
    });
    v.addEventListener("play", () => btn.classList.add("is-hidden"));
    v.addEventListener("ended", () => btn.classList.remove("is-hidden"));
  }

  // Live poll countdown on the unified Realm Council Poll section (Monday Dec 14, 2026 8:00 AM PST)
  const cdEl = document.getElementById("homePollCountdown");
  if (cdEl) {
    const closeMs = Date.parse("2026-12-14T16:00:00Z");
    const tick = () => {
      const diff = closeMs - Date.now();
      if (diff <= 0) {
        cdEl.textContent = "Voting Closed";
        return;
      }
      const s = Math.floor(diff / 1000);
      const d = Math.floor(s / 86400);
      const h = Math.floor((s % 86400) / 3600);
      const m = Math.floor((s % 3600) / 60);
      cdEl.textContent = "Closes in " + d + "d " + h + "h " + m + "m";
    };
    tick();
    setInterval(tick, 30000);
  }
})();
