// Turning a capture into a ticket. The service worker runs this module, so the API
// client, the token and the base URL never reach a page: a page's CSP and its own
// JavaScript cannot interfere with the request.

import { createDraftTicket, deleteTicket, listRepos, startTicket, uploadFile } from "./api.js";
import { getSettings } from "./settings.js";

// One key holding every origin, so the dialog can look up "the repo I used last time on
// this site" without a storage round trip per origin.
const LAST_REPO_KEY = "lastRepoByOrigin";

// Anything that comes back to the dialog. API errors carry the strings the API sent;
// everything else (a dead network, a bug) only has a message.
export function errorPayload(error) {
  return {
    error: error.error ?? error.message,
    hint: error.hint ?? "",
    ...(error.settingsMissing ? { settings: true } : {}),
  };
}

export async function dialogData(origin) {
  const [repos, lastRepoByOrigin] = await Promise.all([listRepos(), readLastRepos()]);
  return { repos: repos.repos, lastRepo: lastRepoByOrigin[origin] ?? null };
}

export async function sendTicket({
  origin,
  imageDataUrl,
  selector,
  pageTitle,
  pageUrl,
  comment,
  repo,
  start,
}) {
  const { baseUrl } = await getSettings();

  // Decoded before the Draft exists, so a corrupt capture fails without leaving a ticket
  // behind.
  const screenshot = await (await fetch(imageDataUrl)).blob();

  const draft = await createDraftTicket({
    title: buildTitle(pageTitle, pageUrl),
    description: buildDescription({ comment, selector, pageTitle, pageUrl }),
    repo,
  });
  const draftLink = {
    ticketId: draft.id,
    ticketUrl: `${baseUrl}/tickets/${encodeURIComponent(draft.id)}`,
  };

  try {
    await uploadFile(draft.id, "screenshot.png", screenshot);
  } catch (error) {
    try {
      await deleteTicket(draft.id);
    } catch (deleteError) {
      // The upload error is what the user needs; the surviving draft is the extra fact,
      // and the dialog turns its link into a line they can act on.
      console.error(`Symphony could not delete the draft ${draft.id}:`, deleteError);
      return { ok: false, ...errorPayload(error), draft: draftLink };
    }
    throw error;
  }

  // Stored as soon as the ticket exists, so a failed Start does not forget the repo the
  // user picked for this site.
  await rememberRepo(origin, repo);

  if (!start) return { ok: true, ...draftLink, started: false };

  try {
    await startTicket(draft.id);
    return { ok: true, ...draftLink, started: true };
  } catch (error) {
    // The Draft is real and usable, and the dialog offers its link instead of letting
    // Send file a second ticket.
    return { ok: false, ...errorPayload(error), draft: draftLink };
  }
}

function buildTitle(pageTitle, pageUrl) {
  return `Issue on ${pageTitle.trim() || new URL(pageUrl).host}`;
}

function buildDescription({ comment, selector, pageTitle, pageUrl }) {
  const lines = [
    comment,
    "",
    `Page: ${pageTitle.trim() || new URL(pageUrl).host}`,
    `URL: ${pageUrl}`,
  ];
  if (selector) lines.push(`Element: ${selector}`);
  return lines.join("\n");
}

async function readLastRepos() {
  const stored = await chrome.storage.local.get(LAST_REPO_KEY);
  return stored[LAST_REPO_KEY] ?? {};
}

async function rememberRepo(origin, repoUrl) {
  const lastRepoByOrigin = await readLastRepos();
  lastRepoByOrigin[origin] = repoUrl;
  await chrome.storage.local.set({ [LAST_REPO_KEY]: lastRepoByOrigin });
}
