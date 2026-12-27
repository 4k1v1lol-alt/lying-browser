"use strict";
const HOSTS = ["https://www.roblox.com/*", "https://web.roblox.com/*"];
browser.runtime.onMessage.addListener(m => (m === "look" ? browser.lying.getLook() : m === "stream" ? browser.lying.getStream() : undefined));
let last = "";
browser.lying.onLook.addListener(async look => {
  const now = JSON.stringify(look);
  if (now === last) return;
  last = now;
  for (const t of await browser.tabs.query({ url: HOSTS })) browser.tabs.sendMessage(t.id, look).catch(() => {});
});

// ---- Streamer Mode ----
let script = null, turn = Promise.resolve();
const stream = s => (turn = turn.then(async () => {
  if (s.on && !script) script = await browser.contentScripts.register({ matches: ["<all_urls>"], js: [{ file: "hide.js" }], allFrames: true, matchAboutBlank: true, runAt: "document_start" });
  else if (!s.on && script) { script.unregister(); script = null; }
  await Promise.all((await browser.tabs.query({ discarded: false })).map(async t => {
    if (s.on) await browser.tabs.executeScript(t.id, { file: "/hide.js", allFrames: true, matchAboutBlank: true, runAt: "document_start" }).catch(() => {});
    await browser.tabs.sendMessage(t.id, { stream: s }).catch(() => {});
  }));
  if (s.on) await browser.lying.pagesReady();
}).catch(e => console.error("Lying stream", e)));
browser.lying.onStream.addListener(stream);
browser.lying.getStream().then(s => s.on && stream(s));
