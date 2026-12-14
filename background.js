const ICONS = {
  on: { 16: "icons/on-16.png", 32: "icons/on-32.png", 48: "icons/on-48.png", 128: "icons/on-128.png" },
  off: { 16: "icons/off-16.png", 32: "icons/off-32.png", 48: "icons/off-48.png", 128: "icons/off-128.png" }
};

async function isEnabled() {
  const { enabled } = await chrome.storage.local.get({ enabled: true });
  return enabled;
}

async function render(enabled) {
  await chrome.action.setIcon({ path: enabled ? ICONS.on : ICONS.off });
  await chrome.action.setTitle({ title: enabled ? "Rewind 2015: On" : "Rewind 2015: Off" });
  await chrome.declarativeNetRequest.updateEnabledRulesets(
    enabled ? { enableRulesetIds: ["google_light"] } : { disableRulesetIds: ["google_light"] }
  );
}

chrome.runtime.onInstalled.addListener(async () => {
  const stored = await chrome.storage.local.get("enabled");
  if (stored.enabled === undefined) await chrome.storage.local.set({ enabled: true });
  render(await isEnabled());
});

chrome.runtime.onStartup.addListener(async () => {
  render(await isEnabled());
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && changes.enabled) render(changes.enabled.newValue);
});

chrome.commands.onCommand.addListener(async (command) => {
  if (command === "toggle-rewind") await chrome.storage.local.set({ enabled: !(await isEnabled()) });
});
