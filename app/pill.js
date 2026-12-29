// What the listening chip shows. Main sends { state, detail, wake }.
const pill = document.getElementById("pill");
const state = document.getElementById("state");
const detail = document.getElementById("detail");
sky.on("ui", (name, data) => {
  if (name !== "pill") return;
  if (!data?.state) return (pill.hidden = true);
  pill.hidden = false;
  pill.classList.toggle("working", data.state === "working");
  state.textContent = data.title || "";
  detail.textContent = data.detail || "";
});
