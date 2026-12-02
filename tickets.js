// Turning a capture into a ticket. The service worker runs this module, so the API
// client, the token and the base URL never reach a page: a page's CSP and its own
// JavaScript cannot interfere with the request.

import { createDraftTicket, deleteTicket, listProjects, startTicket, uploadFile } from "./api.js";
import { getSettings } from "./settings.js";

// One key holding every origin, so the dialog can look up "the project I used last time on
// this site" without a storage round trip per origin. The key string stays "lastRepoByOrigin"
// (Symphony's old name for projects) so that stored choices survive this rename; changing it
// would silently empty everyone's dialog selection.
const LAST_PROJECT_KEY = "lastRepoByOrigin";

// One value for every site, unlike the project: whether to start the agent straight away is
// a working habit, not something tied to the site's repository.
const LAST_START_KEY = "lastStartNow";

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
  const [projects, lastProjectByOrigin, storedStart] = await Promise.all([
    listProjects(),
    readLastProjects(),
    chrome.storage.local.get(LAST_START_KEY),
  ]);
  return {
    projects: projects.projects,
    lastProject: lastProjectByOrigin[origin] ?? null,
    // Unticked until the user has chosen otherwise, so no agent starts by default.
    lastStart: storedStart[LAST_START_KEY] ?? false,
  };
}

export async function sendTicket({
  origin,
  imageDataUrl,
  selector,
  pageTitle,
  pageUrl,
  comment,
  repoUrl,
  start,
}) {
  const { baseUrl } = await getSettings();

  // Decoded before the Draft exists, so a corrupt capture fails without leaving a ticket
  // behind.
  const screenshot = await (await fetch(imageDataUrl)).blob();

  const draft = await createDraftTicket({
    title: buildTitle(pageTitle, pageUrl),
    description: buildDescription({ comment, selector, pageTitle, pageUrl }),
    repoUrl,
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

  // Stored as soon as the ticket exists, so a failed Start does not forget the project the
  // user picked for this site, or their Start now choice.
  await rememberProject(origin, repoUrl);
  await chrome.storage.local.set({ [LAST_START_KEY]: start });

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

async function readLastProjects() {
  const stored = await chrome.storage.local.get(LAST_PROJECT_KEY);
  return stored[LAST_PROJECT_KEY] ?? {};
}

async function rememberProject(origin, repoUrl) {
  const lastProjectByOrigin = await readLastProjects();
  lastProjectByOrigin[origin] = repoUrl;
  await chrome.storage.local.set({ [LAST_PROJECT_KEY]: lastProjectByOrigin });
}
