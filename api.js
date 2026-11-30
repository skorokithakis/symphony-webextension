// Client for Symphony's machine-facing API, documented at GET <base>/api/v1.
// Every request carries the bearer token; the service worker runs this module so the
// token never has to be handed to a content script.

import { getSettings } from "./settings.js";

// Marked so the dialog can offer its "Open settings" button instead of only text.
function missingSetting(name) {
  const error = new Error(`The Symphony ${name} is not set.`);
  error.settingsMissing = true;
  return error;
}

// Symphony refuses chunked request bodies, so every body passed to fetch is a string or
// a Blob, which makes the browser send a Content-Length header. Never pass a stream.
async function request(path, { method = "GET", headers = {}, body } = {}) {
  const { baseUrl, token } = await getSettings();
  if (!baseUrl) throw missingSetting("base URL");
  if (!token) throw missingSetting("API token");

  const response = await fetch(`${baseUrl}/api/v1${path}`, {
    method,
    headers: { Authorization: `Bearer ${token}`, ...headers },
    body,
  });

  if (!response.ok) {
    // Every API failure is a JSON {error, hint} object; the hint says what to do next,
    // so keep both instead of only the status line. A proxy in front of Symphony (for
    // example a forward-auth login page) answers with HTML instead, and parsing that
    // would hide the status behind a meaningless JSON syntax error.
    const contentType = response.headers.get("Content-Type") ?? "";
    if (!contentType.includes("application/json")) {
      throw new Error(
        `Symphony answered ${response.status} ${response.statusText} without a JSON error. ` +
          "A proxy in front of it may be rejecting the request.",
      );
    }
    const payload = await response.json();
    const error = payload.error;
    const hint = payload.hint;
    const failure = new Error(hint ? `${error} ${hint}` : error);
    failure.error = error;
    failure.hint = hint;
    throw failure;
  }

  return response.json();
}

export function listProjects() {
  return request("/projects");
}

// Always a Draft so files can be attached before Start; see uploadFile.
export function createDraftTicket({ title, description, repoUrl }) {
  return request("/tickets", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ title, description, repo_url: repoUrl }),
  });
}

export function uploadFile(ticketId, name, blob) {
  // encodeURIComponent rather than URLSearchParams: the latter writes a space as "+",
  // and only one of the two possible query decoders on the server turns that back into a
  // space. "%20" is unambiguous, and screenshot names contain spaces.
  return request(
    `/tickets/${encodeURIComponent(ticketId)}/files?name=${encodeURIComponent(name)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/octet-stream" },
      body: blob,
    },
  );
}

export function startTicket(ticketId) {
  return request(`/tickets/${encodeURIComponent(ticketId)}/start`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: "{}",
  });
}

export function deleteTicket(ticketId) {
  return request(`/tickets/${encodeURIComponent(ticketId)}`, { method: "DELETE" });
}
