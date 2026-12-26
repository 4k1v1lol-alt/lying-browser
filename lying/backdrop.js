// The moving background, in a small process of its own. The browser hides this page to pause it.
const v = document.querySelector("video");
const go = () => (document.hidden ? v.pause() : v.play().catch(() => {}));
v.addEventListener("loadeddata", () => v.classList.add("on"), { once: true });
v.src = decodeURIComponent(location.hash.slice(1));
document.addEventListener("visibilitychange", go);
go();
addEventListener("pagehide", () => { v.pause(); v.removeAttribute("src"); v.load(); });
