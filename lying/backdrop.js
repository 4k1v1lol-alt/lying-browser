// The moving background, in a small process of its own. The browser changes the end of the address to steer it:
// "|still" pauses it, "|light" uses the smaller copy. (Hiding the page would pause it too, but then it blinks away.)
// The title counts up while the picture really moves; the browser watches that and steps in if it stops.
let v = document.querySelector("video");
const [src] = location.hash.slice(1).split("|"), url = decodeURIComponent(src), LIGHT = url.replace(/blossom\.webm$/, "blossom-light.webm");
const has = f => location.hash.split("|").slice(1).includes(f);
let light = has("light"), beats = 0, last = -1, stuck = 0, swapping = null, was = null, slow = 0;
const go = () => (has("still") ? v.pause() : v.play().catch(() => {}));

// Changes over to another video without a gap: the new one starts underneath, at the same moment, and then takes over
function swap(to) {
  swapping?.remove();
  const n = swapping = document.createElement("video");
  n.muted = n.loop = true; n.disableRemotePlayback = true; n.className = "next";
  const ready = () => {
    if (swapping !== n) return;
    const show = () => { if (swapping !== n) return; swapping = null; const old = v; v = n; n.className = "on"; go(); setTimeout(() => { old.pause(); old.removeAttribute("src"); old.load(); old.remove(); }, 250); };
    n.addEventListener("seeked", () => n.play().then(() => n.requestVideoFrameCallback(show), show), { once: true });
    n.currentTime = Math.min(v.currentTime + 0.1, (n.duration || 1) - 0.2);
  };
  n.addEventListener("loadeddata", ready, { once: true });
  n.src = to;
  document.body.prepend(n);
}
const lighten = () => { if (!light && LIGHT !== url) { light = true; swap(LIGHT); } };

v.addEventListener("loadeddata", () => v.classList.add("on"), { once: true });
v.src = light ? LIGHT : url;
addEventListener("hashchange", () => { if (has("light")) lighten(); go(); });
addEventListener("pagehide", () => { v.pause(); v.removeAttribute("src"); v.load(); });
go();

setInterval(() => {
  if (has("still")) { stuck = 0; last = -1; was = null; document.title = "still"; return; }
  if (v.paused && !swapping) go();
  if (v.currentTime !== last) { last = v.currentTime; stuck = 0; beats++; } else if (++stuck === 4 || stuck % 120 === 0) swap(light ? LIGHT : url); // load it again
  document.title = `${beats}${light ? " light" : ""}`;
}, 1000);
// If this PC can't keep up with full HD (a fifth of the frames dropped for a while), use the lighter copy
setInterval(() => {
  const q = v.getVideoPlaybackQuality();
  if (!light && was && !v.paused && !document.hidden && q.totalVideoFrames - was.totalVideoFrames > 60) {
    slow = (q.droppedVideoFrames - was.droppedVideoFrames) / (q.totalVideoFrames - was.totalVideoFrames) > 0.2 ? slow + 1 : 0;
    if (slow === 3) lighten();
  }
  was = q;
}, 5000);
