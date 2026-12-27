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
// If this PC can't keep up with full HD (a fifth of the frames dropped), use the lighter copy
let was = null, slow = 0;
if (/blossom\.webm$/.test(v.src)) var check = setInterval(() => {
  const q = v.getVideoPlaybackQuality();
  if (was && !v.paused && !document.hidden && q.totalVideoFrames - was.totalVideoFrames > 60) {
    slow = (q.droppedVideoFrames - was.droppedVideoFrames) / (q.totalVideoFrames - was.totalVideoFrames) > 0.2 ? slow + 1 : 0;
    if (slow === 3) { clearInterval(check); v.src = v.src.replace("blossom.webm", "blossom-light.webm"); go(); }
  }
  was = q;
}, 5000);
