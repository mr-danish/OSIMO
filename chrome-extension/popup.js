const text = {
  connected: [
    "Connected to OSIMO",
    "OSIMO can read and click this page.",
    "ok",
  ],
  starting: ["Connecting…", "Starting the OSIMO relay.", ""],
  "no-app": [
    "OSIMO isn't running",
    "Start OSIMO. The extension connects by itself within a few seconds.",
    "bad",
  ],
  "no-host": [
    "OSIMO isn't set up for Chrome yet",
    "Install OSIMO and start it once, then press Try again.",
    "bad",
  ],
  disconnected: [
    "Not connected",
    "Press Try again. If it stays, restart OSIMO.",
    "bad",
  ],
};
async function show() {
  const { state = "starting", detail = "" } = await chrome.storage.session.get([
    "state",
    "detail",
  ]);
  const [title, help, tone] = text[state] || text.disconnected;
  document.getElementById("title").textContent = title;
  document.getElementById("help").textContent = help;
  document.getElementById("detail").textContent = detail;
  document.getElementById("dot").className = tone;
}
document.getElementById("retry").addEventListener("click", async () => {
  await chrome.runtime.sendMessage({ type: "retry" }).catch(() => {});
  setTimeout(show, 1500);
});
chrome.storage.session.onChanged.addListener(show);
show();
