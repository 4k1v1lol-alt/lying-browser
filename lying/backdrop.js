// The moving background, in a small process of its own. The browser adds "|still" to the address to pause
// it. (Hiding the page would pause it too, but then the picture blinks away each time.)
const v = document.querySelector("video");
const [src] = location.hash.slice(1).split("|");
const go = () => (location.hash.endsWith("|still") ? v.pause() : v.play().catch(() => {}));
v.addEventListener("loadeddata", () => v.classList.add("on"), { once: true });
v.src = decodeURIComponent(src);
addEventListener("hashchange", go);
addEventListener("pagehide", () => { v.pause(); v.removeAttribute("src"); v.load(); });
go();
