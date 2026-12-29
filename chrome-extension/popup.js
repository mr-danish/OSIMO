const text = {
  connected: [
    "Connected to Opensky",
    "Opensky can read and click this page.",
    "ok",
  ],
  starting: ["Connecting…", "Starting the Opensky relay.", ""],
  "no-app": [
    "Opensky isn't running",
    "Start Opensky. The extension connects by itself within a few seconds.",
    "bad",
  ],
  "no-host": [
    "Opensky isn't set up for Chrome yet",
    "Install Opensky and start it once, then press Try again.",
    "bad",
  ],
  disconnected: [
    "Not connected",
    "Press Try again. If it stays, restart Opensky.",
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
