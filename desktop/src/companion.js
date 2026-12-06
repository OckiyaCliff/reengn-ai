(async function () {
  const statusEl = document.getElementById("status");
  const badge = document.getElementById("badge");
  const frameCountEl = document.getElementById("frameCount");
  const deviceLabelEl = document.getElementById("deviceLabel");
  const btnStart = document.getElementById("btnStart");
  const btnStop = document.getElementById("btnStop");
  const meta = document.getElementById("meta");

  const cfg = await window.reengnDesktop.getConfig();
  meta.textContent = `${cfg.platform} · ${cfg.studioUrl} · v${cfg.version}`;

  async function refresh() {
    const st = await window.reengnDesktop.virtualCam.status();
    frameCountEl.textContent = String(st.frames ?? 0);
    deviceLabelEl.textContent = st.device || "standby";

    if (st.running) {
      badge.textContent = "LIVE";
      badge.className = "tag";
      statusEl.textContent = `Streaming to ${st.device || "virtual camera"}${
        st.dropped ? ` · dropped=${st.dropped}` : ""
      }`;
      btnStart.disabled = true;
      btnStop.disabled = false;
    } else if (st.error) {
      badge.textContent = "ERROR";
      badge.className = "tag err";
      statusEl.textContent = st.error;
      btnStart.disabled = false;
      btnStop.disabled = true;
    } else {
      badge.textContent = "IDLE";
      badge.className = "tag warn";
      statusEl.textContent = "Idle — click Virtual Cam inside Studio when live";
      btnStart.disabled = false;
      btnStop.disabled = true;
    }
  }

  btnStart.addEventListener("click", async () => {
    statusEl.textContent = "Starting native worker…";
    const res = await window.reengnDesktop.virtualCam.start({
      width: 1280,
      height: 720,
      fps: 30,
    });
    if (!res.ok) {
      statusEl.textContent = res.error || "Failed to start";
      badge.className = "tag err";
      badge.textContent = "ERROR";
      return;
    }
    await refresh();
  });

  btnStop.addEventListener("click", async () => {
    await window.reengnDesktop.virtualCam.stop();
    await refresh();
  });

  document.getElementById("btnStudio").addEventListener("click", () => {
    window.close();
  });

  setInterval(refresh, 1000);
  refresh();
})();
