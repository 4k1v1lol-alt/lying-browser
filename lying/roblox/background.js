"use strict";
const HOSTS = ["https://www.roblox.com/*", "https://web.roblox.com/*"];
browser.runtime.onMessage.addListener(m => (m === "look" ? browser.lying.getLook() : undefined));
let last = "";
browser.lying.onLook.addListener(async look => {
  const now = JSON.stringify(look);
  if (now === last) return;
  last = now;
  for (const t of await browser.tabs.query({ url: HOSTS })) browser.tabs.sendMessage(t.id, look).catch(() => {});
});
