// Starts and stops recording. The offscreen document holds the tab's stream
// and the samples; rcy's popup (panel.html) shows and slices what was
// recorded. Opening the popup on a tab is what lets rcy hear that tab
// (Chrome grants tabCapture to the tab an extension was invoked on), and the
// popup records the tab it was opened on.

async function state() {
  return (await chrome.storage.session.get("rec")).rec || null;
}

async function ensureOffscreen() {
  if (!(await chrome.offscreen.hasDocument())) {
    await chrome.offscreen.createDocument({
      url: "offscreen.html",
      reasons: ["USER_MEDIA"],
      justification: "Capture the tab's audio while rcy records it",
    });
  }
}

async function start(tabId) {
  if (await state()) return;
  const tab = await chrome.tabs.get(tabId);
  let streamId;
  try {
    streamId = await chrome.tabCapture.getMediaStreamId({ targetTabId: tabId });
  } catch (e) {
    throw new Error(`Chrome won't let rcy hear this page yet: open rcy from the toolbar on this page, then Record. (${e.message})`);
  }
  await ensureOffscreen();
  const reply = await chrome.runtime.sendMessage({ target: "offscreen", type: "start", streamId, sampleRate: 44100 });
  if (!reply || !reply.ok) throw new Error(reply ? reply.error : "the recorder did not answer");
  await chrome.storage.session.set({ rec: { tabId, title: tab.title, startedAt: Date.now() } });
  chrome.action.setBadgeBackgroundColor({ color: "#ff6b5e" });
  chrome.action.setBadgeText({ text: "REC" });
}

async function stop() {
  const rec = await state();
  if (!rec) return;
  // Cleared first, so no status read during the save still reports recording.
  await chrome.storage.session.remove("rec");
  chrome.action.setBadgeText({ text: "" });
  const reply = await chrome.runtime.sendMessage({ target: "offscreen", type: "stop", title: rec.title });
  if (!reply || !reply.ok) throw new Error(reply ? reply.error : "the recorder did not answer");
  chrome.runtime.sendMessage({ target: "panel", type: "recorded" }).catch(() => {});
}

chrome.commands.onCommand.addListener(async (command, tab) => {
  if (command !== "toggle-recording") return;
  chrome.action.openPopup().catch(() => {});
  if (await state()) await stop();
  else await start(tab.id).catch((e) => chrome.runtime.sendMessage({ target: "panel", type: "error", error: e.message }).catch(() => {}));
});

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg.target !== "background") return false;
  (async () => {
    try {
      if (msg.type === "status") {
        const rec = await state();
        let wave = null;
        if (rec) {
          const r = await chrome.runtime.sendMessage({ target: "offscreen", type: "wave", since: msg.since || 0 });
          wave = r && r.ok ? r : null;
        }
        sendResponse({ ok: true, rec, wave });
      } else if (msg.type === "start") {
        await start(msg.tabId);
        sendResponse({ ok: true });
      } else if (msg.type === "stop") {
        await stop();
        sendResponse({ ok: true });
      }
    } catch (e) {
      sendResponse({ ok: false, error: String(e && e.message ? e.message : e) });
    }
  })();
  return true;
});

// Stop when the recorded tab closes; the take is kept.
chrome.tabs.onRemoved.addListener(async (tabId) => {
  const rec = await state();
  if (rec && rec.tabId === tabId) await stop();
});
