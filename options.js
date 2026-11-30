import { getSettings, normalizeBaseUrl, saveSettings } from "./settings.js";

const form = document.querySelector("#settings");
const baseUrlInput = document.querySelector("#base-url");
const tokenInput = document.querySelector("#api-token");
const status = document.querySelector("#status");

async function loadSettings() {
  const { baseUrl, token } = await getSettings();
  baseUrlInput.value = baseUrl;
  tokenInput.value = token;
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  await saveSettings({ baseUrl: baseUrlInput.value, token: tokenInput.value });
  // Show what was actually stored, so a stripped trailing slash is visible rather than
  // silently reappearing on the next load.
  baseUrlInput.value = normalizeBaseUrl(baseUrlInput.value);
  tokenInput.value = tokenInput.value.trim();
  status.textContent = "Saved.";
});

// A stale "Saved." next to edited fields would claim the new values are stored.
form.addEventListener("input", () => {
  status.textContent = "";
});

loadSettings();
