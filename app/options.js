const { languageCode } = require("./languages");
const { pointerMode } = require("./input-guard");
const { places } = require("./bar-bounds");

// Settings apply one at a time, as soon as someone changes them. Each has its
// own check, so a window can't store anything else.
const flag = (value) => typeof value === "boolean";
const options = {
  voice: flag,
  autoListen: flag,
  localVoice: flag,
  slow: flag,
  shareControls: flag,
  oneWindow: flag,
  automaticUpdates: flag,
  reviewMode: (value) => ["matters", "all", "never"].includes(value),
  speed: (value) => ["", "priority", "ultrafast"].includes(value),
  pointerMode: (value) => value === pointerMode(value),
  language: (value) =>
    typeof value === "string" && languageCode(value) === value,
  preferences: (value) => typeof value === "string" && value.length <= 3000,
  // Rest as the icon and show the text box only after Type. Off keeps the
  // text box open whenever the bar is.
  iconOnly: (value) => typeof value === "boolean",
  // Remember recent requests for follow-ups.
  memory: (value) => typeof value === "boolean",
  // Read answers out loud with the computer's own voice.
  talkBack: (value) => typeof value === "boolean",
  // The voice that reads them, by its name on this computer. Empty picks one
  // that fits the language.
  talkVoice: (value) =>
    typeof value === "string" &&
    value.length <= 200 &&
    !/[\p{Cc}\p{Cf}]/u.test(value),
  // Where the icon and the bar rest.
  place: (value) => places.includes(value),
  // The microphone's id from this computer. Empty follows the system default.
  microphone: (value) =>
    typeof value === "string" &&
    value.length <= 200 &&
    !/[\p{Cc}\p{Cf}]/u.test(value),
  microphoneName: (value) =>
    typeof value === "string" &&
    value.length <= 200 &&
    !/[\p{Cc}\p{Cf}]/u.test(value),
  // The wake word. Empty turns it off.
  wakeWord: (value) =>
    typeof value === "string" &&
    value.length <= 40 &&
    !/[\p{Cc}\p{Cf}]/u.test(value),
  show: (value) => ["bar", "dock", "both"].includes(value),
  setupStep: (value) =>
    typeof value === "string" && /^[a-z]{1,20}$/.test(value),
};
function setOption(config, name, value) {
  if (!Object.hasOwn(options, name) || !options[name](value))
    throw Error("That setting couldn’t be changed.");
  const next = { ...config, [name]: value };
  // This is their own choice now, so an update leaves it alone.
  if (name === "reviewMode") next.asksLess = true;
  return next;
}
module.exports = { setOption };
