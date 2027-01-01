const { validRegion } = require("../zoom");
const { detailRect, frameEdge } = require("../screen-sample");
const changed = "Paused · The target changed. Ask again.";

// The same edge as screen-sample.js for whole-screen pictures.
function jpeg(img, quality = 78, edge = frameEdge) {
  const { width, height } = img.getSize();
  if (Math.max(width, height) > edge)
    img = img.resize(width >= height ? { width: edge } : { height: edge });
  return "data:image/jpeg;base64," + img.toJPEG(quality).toString("base64");
}

function compositorDetail(img, box) {
  const { width, height } = img.getSize();
  const { rect, region } = detailRect(width, height, box);
  return { frame: jpeg(img), image: jpeg(img.crop(rect), 92, 1440), region };
}

function displayKey({ id, scaleFactor, rotation, bounds }) {
  const { x, y, width, height } = bounds;
  return [id, scaleFactor, rotation, x, y, width, height].join("/");
}

// `display` is the one in the picture. It can be another one by now.
function bindScreen(
  frame,
  {
    guard,
    act,
    shared,
    display = shared(),
    reviewing,
    reviewCount,
    media,
    patchMatches,
  },
) {
  const key = displayKey(display);
  const reviews = reviewCount();
  const ensureDisplay = (current) => {
    current();
    if (displayKey(shared()) !== key)
      throw require("../paused").targetChanged();
  };
  const bound = guard.bind(frame, (steps, current) => {
    const check = () => ensureDisplay(current);
    check();
    return act(steps, false, check);
  });
  // Both closures consume the same one-use observation. Never grant a late
  // zoom request access to a newer screen, even one with identical pixels.
  const read = guard.bind(frame, async (_, current, box) => {
    const check = () => {
      ensureDisplay(current);
      if (reviewing() || reviewCount() !== reviews)
        throw require("../paused").targetChanged();
    };
    check();
    if (!validRegion(box)) throw Error("Invalid region");
    const hands = guard.hands();
    const shot = await media("zoom", box);
    check();
    if (!shot?.image) throw require("../paused").targetChanged();
    // Something else is there now. The AI decides from the whole screen again.
    if (!patchMatches(frame, shot.frame, { action: "wait" }, box))
      throw Object.assign(require("../paused").targetChanged(), {
        outdated: true,
      });
    guard.saw(shot.frame, hands);
    const { width, height } = display.bounds;
    return { ...shot, bounds: { width, height } };
  });
  bound.zoom = (box) => read([], box);
  return bound;
}
module.exports = { bindScreen, jpeg, compositorDetail };
