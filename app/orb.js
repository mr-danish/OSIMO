// OSIMO's widget, at the edge of the screen chosen in Settings. It is only the logo until you
// point at it. The middle of the logo shows whether OSIMO is listening, sound
// bars move while you speak, and a ring turns while the AI works. Pointing at
// it shows the buttons for typing, settings and stop. It never takes the
// keyboard, and OSIMO's own screenshots leave it out.
const $ = (id) => document.getElementById(id);
const widget = $("widget");
const bars = [...document.querySelectorAll(".bars rect")];
let state = {};
let floor = 0,
  speaking = 0,
  over = false;

sky.on("ui", (name, data) => {
  if (name === "orb") return show(data || {});
  if (name === "level") return level(data);
  if (name === "orb-away") return pointAt(false);
});

function show(next) {
  state = next;
  widget.classList.toggle("listening", !!state.listening);
  widget.classList.toggle("working", !!state.working);
  widget.classList.toggle("hidden", !!state.hidden);
  // It opens away from the edge it rests at.
  const place = state.place || "top";
  widget.classList.toggle("low", place.startsWith("bottom"));
  widget.classList.toggle("at-left", place.endsWith("left"));
  widget.classList.toggle("at-right", place.endsWith("right"));
  $("stop").hidden = !(state.working || state.listening);
  $("orb").title = state.listening ? state.stopTitle : state.listenTitle;
  $("type").title = state.typeTitle || $("type").title;
  $("settings").title = state.settingsTitle || $("settings").title;
  $("stop").title = state.stopTitle || $("stop").title;
  $("caption").textContent = state.caption || "";
  // A question waits here; say the answer, or click it.
  const card = state.card;
  $("card").hidden = !card;
  widget.classList.toggle("asking", !!card);
  if (card) {
    $("card-title").textContent = card.title;
    $("card-text").textContent = card.text;
    for (const side of ["left", "right"]) {
      const button = $("card-" + side);
      button.hidden = !card[side];
      button.textContent = card[side]?.label ?? "";
      button.onclick = () => sky.send("orb", "act:" + card[side].act);
    }
  }
  widget.classList.toggle("said", !!state.said);
  if (!state.listening) quiet();
}

// Sound bars follow the microphone. The quietest recent level is the room,
// so only speech above it moves them.
function level(value) {
  if (!state.listening || !Number.isFinite(value)) return;
  floor = floor ? Math.min(value, floor * 1.02 + 1) : value;
  const loud = value > Math.max(floor * 2.2, 260);
  speaking = loud ? 8 : Math.max(0, speaking - 1);
  widget.classList.toggle("speaking", speaking > 0);
  const strength = Math.min(
    1,
    Math.log10(1 + value / Math.max(floor, 1)) / 1.2,
  );
  bars.forEach((bar, i) => {
    const wobble =
      0.55 + 0.45 * Math.abs(Math.sin(performance.now() / 120 + i));
    const height = 6 + Math.round(22 * strength * wobble);
    bar.setAttribute("height", height);
    bar.setAttribute("y", 32 - height / 2);
  });
}
function quiet() {
  speaking = 0;
  widget.classList.remove("speaking");
}

// Clicks pass through the empty parts of this window to whatever is under it.
function pointAt(on) {
  if (on === over) return;
  over = on;
  widget.classList.toggle("open", on);
  sky.send("orb", on ? "over" : "away");
}
document.addEventListener("mousemove", (event) => {
  const target = document.elementFromPoint(event.clientX, event.clientY);
  pointAt(!!target?.closest("#tray, #caption, #card"));
});
document.addEventListener("mouseleave", () => pointAt(false));

$("orb").onclick = () => sky.send("orb", state.listening ? "stop" : "listen");
$("type").onclick = () => sky.send("orb", "type");
$("settings").onclick = () => sky.send("orb", "settings");
$("stop").onclick = () => sky.send("orb", "stop");
