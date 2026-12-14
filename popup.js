const toggle = document.getElementById("toggle");
const status = document.getElementById("status");
const shortcut = document.getElementById("shortcut");

function show(enabled) {
  toggle.checked = enabled;
  document.body.classList.toggle("off", !enabled);
  status.textContent = enabled ? "On: YouTube and Google look like 2015" : "Off: sites look the way they do today";
}

chrome.storage.local.get({ enabled: true }, ({ enabled }) => show(enabled));

toggle.addEventListener("change", () => {
  show(toggle.checked);
  chrome.storage.local.set({ enabled: toggle.checked });
});

chrome.commands.getAll((commands) => {
  const command = commands.find((c) => c.name === "toggle-rewind");
  if (command && command.shortcut) shortcut.textContent = command.shortcut;
  else shortcut.textContent = "not set";
});
