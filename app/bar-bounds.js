// The bar at rest. It only grows when there is something to show.
const compact = { width: 240, height: 42 };
// Where OSIMO can rest on a display, and the room it keeps to the edge there.
const places = [
  "top",
  "top-left",
  "top-right",
  "bottom",
  "bottom-left",
  "bottom-right",
];
const edge = 7;
// At fractional scale a position can come back one point off. Nobody drags it
// by that little.
const moved = (a, b) =>
  !b || Math.abs(a.x - b.x) > 1 || Math.abs(a.y - b.y) > 1;

// Keep the bar's top center as its anchor, or the edge that somebody chose. A panel that grows near a
// display edge may have to shift, but closing it should undo that shift.
// Dragging either size establishes a new anchor on the current display.
class BarBounds {
  constructor(now = () => performance.now()) {
    this.now = now;
    this.since = -Infinity;
    this.spot = "top";
  }

  // Rest somewhere else from now on. A place they dragged it to ends here.
  rest(spot) {
    this.spot = places.includes(spot) ? spot : "top";
    this.dragged = false;
  }

  // The edge it rests at now. After a drag it hangs from where it was put.
  get resting() {
    return this.dragged ? "top" : this.spot;
  }

  // For a moment after the bar appears, X11 can report the corner of the screen.
  // Nobody can have dragged it there yet. Fit it first, in case they did before.
  appeared() {
    this.since = this.now();
  }

  // At fractional scale Electron can report a larger size than we set.
  fit(screen, reported, size = this.last ?? reported) {
    const current = this.now() - this.since < 500 ? this.last : reported;
    const { bounds, workArea } = screen.getDisplayMatching(current);
    // Electron can return a display even when the bar's screen is gone.
    if (
      current.x + current.width <= bounds.x ||
      current.y + current.height <= bounds.y ||
      current.x >= bounds.x + bounds.width ||
      current.y >= bounds.y + bounds.height
    )
      return this.place(screen.getPrimaryDisplay().workArea, null, size);
    return this.place(workArea, current, size);
  }

  // Where to open the bar on the display in use. Null keeps it where it is,
  // because the person put it there.
  open(workArea, current) {
    const { last } = this;
    if (this.dragged || !last || moved(current, last)) return null;
    return this.place(workArea, null, last);
  }

  // Where the bar hangs, for a sheet that should line up with it.
  anchor() {
    return this.last && { center: this.center, top: this.last.y };
  }

  place(area, current, size = compact) {
    const within = (value, low, high) =>
      Math.min(high, Math.max(low, Math.ceil(value)));
    const width = within(
      size.width,
      this.minWidth ?? 180,
      Math.min(area.width, 480),
    );
    const height = within(size.height, compact.height, area.height - 24);
    if (!current) {
      this.center = area.x + area.width / 2;
      this.top = area.y + 7;
      this.dragged = false;
    } else if (moved(current, this.last)) {
      this.center = current.x + (this.last?.width ?? current.width) / 2;
      this.top = current.y;
      this.dragged = true;
    }
    // At a chosen edge it keeps to that edge, whatever its size.
    const spot = this.resting;
    if (spot.endsWith("left")) this.center = area.x + edge + width / 2;
    if (spot.endsWith("right"))
      this.center = area.x + area.width - edge - width / 2;
    if (spot.startsWith("bottom"))
      this.top = area.y + area.height - edge - height;
    else if (spot !== "top") this.top = area.y + edge;
    const x = Math.max(
      area.x,
      Math.min(
        Math.round(this.center - width / 2),
        area.x + area.width - width,
      ),
    );
    const y = Math.max(
      area.y,
      Math.min(this.top, area.y + area.height - height),
    );
    this.last = { x, y, width, height };
    return this.last;
  }

  // The window of the icon, which has room around it for its buttons and cards.
  icon(area, size) {
    const spot = this.resting;
    const center = this.last ? this.center : area.x + area.width / 2;
    const top = this.last ? this.last.y : area.y + edge;
    const right = area.x + area.width - size.width;
    const x = spot.endsWith("left")
      ? area.x
      : spot.endsWith("right")
        ? right
        : Math.max(area.x, Math.min(center - size.width / 2, right));
    const y = spot.startsWith("bottom")
      ? area.y + area.height - size.height
      : Math.max(area.y, top - 6);
    return { x: Math.round(x), y: Math.round(y), ...size };
  }
}
// Windows makes no window lower than a title bar on the main display, also on a
// display with a smaller scale. The bar would get a strip below it there that
// nobody sees and that still takes clicks. Electron rounds up by one.
function trim(bar, { width, height }, scaleFactor, resize) {
  if (bar.getBounds().height <= height + 1) return;
  resize(
    bar.getNativeWindowHandle(),
    Math.ceil(width * scaleFactor),
    Math.ceil(height * scaleFactor),
  );
}
// The Dock or the taskbar took or gave back some room, for example for the icon
// of an app that just opened. Nothing on the display moved, so clicks still
// land where they should.
const onlyRoom = (metrics) =>
  Array.isArray(metrics) &&
  metrics.length > 0 &&
  metrics.every((metric) => metric === "workArea");

// macOS can report an HDR change without naming a changed metric. Compare
// the actual layout, including the primary display, before trusting that.
function geometry({ bounds, scaleFactor, rotation }) {
  const { x, y, width, height } = bounds;
  if (
    ![x, y, width, height, scaleFactor, rotation].every(Number.isFinite) ||
    width <= 0 ||
    height <= 0 ||
    scaleFactor <= 0
  )
    return null;
  return [x, y, width, height, scaleFactor, rotation].join(",");
}

function layout(screen) {
  try {
    const primary = screen.getPrimaryDisplay();
    const displays = new Map();
    for (const display of screen.getAllDisplays()) {
      const { id } = display;
      const frame = geometry(display);
      if (
        !frame ||
        !Number.isSafeInteger(id) ||
        id === -1 ||
        id === -10 ||
        displays.has(id)
      )
        return null;
      displays.set(id, frame);
    }
    if (displays.get(primary.id) !== geometry(primary)) return null;
    return { primary: primary.id, displays };
  } catch {
    return null;
  }
}

function watchDisplays(screen, mac) {
  let previous = mac && layout(screen);
  return (display, metrics) => {
    if (!mac) return onlyRoom(metrics);
    const before = previous;
    const after = (previous = layout(screen));
    if (
      !Array.isArray(metrics) ||
      (metrics.length && !onlyRoom(metrics)) ||
      !before ||
      !after ||
      before.primary !== after.primary ||
      before.displays.size !== after.displays.size ||
      !display?.bounds ||
      after.displays.get(display.id) !== geometry(display)
    )
      return false;
    for (const [id, frame] of before.displays)
      if (after.displays.get(id) !== frame) return false;
    return true;
  };
}
module.exports = { compact, places, BarBounds, trim, onlyRoom, watchDisplays };
