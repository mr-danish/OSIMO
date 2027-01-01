# OSIMO 1.4.3

## It types into text boxes again

- When the AI picked a text box from the list of controls and sent the text in
  the same call, the click went out but the text never did. OSIMO compared the
  text with the click before it and stopped with "The target changed".
- After such a stop, the AI may click the same text box again. That click was
  refused as one without an effect when the box was already selected.
- Items after the 99th on the list of controls can be clicked. The list grew to
  200 in 1.4.2, but longer numbers were turned down.

OSIMO is free. If it saves you time, you can
[buy me a coffee ☕](https://mughal62.gumroad.com/coffee) (from $5).

# OSIMO 1.4.2

## It clicks where it should

- The AI gets a sharper picture of the screen: up to 1920 pixels wide instead
  of 1024. On a large monitor, small arrows and icons had turned into dots.
- The list of exact places covers the whole page. It stopped at 48 buttons, and
  the browser's toolbar and a page's side menu could use up all of them. It now
  holds up to 200, from every part of the screen. With "Share button names" on,
  that also means that more names go to your AI.
- With the Chrome page reader, links and arrows inside a clickable row, such as
  a task in a list, are on the list too. They were left out as unclear.
- The Chrome page reader (0.3.0) reads up to 400 items on a page instead of
  150. Reload it in chrome://extensions after updating.

# OSIMO 1.4.1

- Clicks and opening apps work again when a minimized window or the taskbar is
  in front on a PC with two screens. Windows parks a minimized window outside
  every screen, and OSIMO took that for a window on the other one, so it
  refused each step.
- No text or key goes to a minimized window.
- If the window in use stays on another screen after looking again, a click may
  bring the one on the shared screen forward, also when OSIMO chose the screen.
- The timing log (turns.jsonl) now says why a step wasn't sent and the AI had
  to look again.

# OSIMO 1.4.0

## It finishes what you asked

- Clicks on text boxes, search boxes and address bars work again on Windows.
  OSIMO's check before a click skipped every text box, so it could never
  confirm one and paused with "The target changed".
- When a check fails before a click or key, the AI now gets a new picture and
  goes on, up to five times in a row, instead of ending the request.
- When nothing visible changed after the last step, OSIMO looks at the screen
  by itself and tells you what it sees, instead of asking "Did that work?" or
  saying that it couldn't confirm the result. If the request could pay, send,
  delete or move something, that look can't click or type.
- If you are typing in the window it needs, it waits until you stop for a
  moment.
- An app that starts slowly gets five seconds to show up.
- It still stops when you take over, press Stop, refuse a question, or Windows
  blocks the input.
- Every pause now logs a clear reason.

## Narrator voice

- Settings > Voice > "Narrator voice" chooses who reads answers and questions
  out loud. Choosing a voice plays it. Voices that you add in Windows show up
  in the list.

## Position

- Settings > "Position" puts the icon and the bar at the top or bottom, left,
  center or right of the screen.

# OSIMO 1.3.0

## Only the icon, in every state

- Opening OSIMO with the shortcut or the tray starts listening on the icon.
  The bar opens only when you press Type or open Settings, and closes again
  when you click away. It no longer comes back after work or while thinking.
- What OSIMO heard, replies, short notes and questions show under the top
  icon.

## Questions by voice

- When OSIMO stops to ask something, such as "Did that work?" or "Paused",
  it asks out loud and listens for the answer, without the wake word:
  - "Did that work?": say yes (it worked) or no / look again.
  - "Paused": say yes / carry on, or no / stop.
  - "Try again?": say yes or no.
- You can also type the answer, or click the buttons under the icon.

## README

- The README now describes OSIMO, with one credit line near the end, and
  no pictures.

# OSIMO 1.2.0

## Fewer pauses

- When the screen or the window changes under OSIMO, it takes a fresh look
  and carries on by itself, up to three times per request, instead of showing
  "The target changed". That now also covers the case where OSIMO lost sight
  of what its last step did.

## Keys

- "Unsupported shortcut" came from keys the AI asked for that OSIMO refused.
  OSIMO now also presses F1 to F12, the Windows key alone (Start) and with
  letters, Insert, Print Screen and ; ' ` \\.

## Only the icon

- The "Ask OSIMO" text box is gone at rest. OSIMO shows as its icon, with a
  Type button and the mic. The text box opens only after you click Type (or
  use the shortcut), and cards like replies and questions show under the
  icon. When there is nothing left to show, it goes back to the top icon.
- Settings > "Rest as the icon" turns this off if you prefer the text box.

## Memory

- OSIMO remembers your last 8 requests for two hours, also after a pause or
  a restart, so follow-ups like "now close it" work. Only the words are kept.
- Settings > Voice > "Remember recent requests" turns it off and forgets them.

## Talk back

- Settings > Voice > "Talk back" reads answers out loud with Windows' own
  voice. The microphone hears silence while OSIMO speaks, so its own voice
  never becomes a request.

# OSIMO 1.1.1

- Fixes OSIMO 1.1.0 starting with nothing on screen. The new top widget was
  set up before the bar existed, so starting stopped halfway: OSIMO's
  processes kept running, but no widget, bar or tray icon appeared.
- If starting ever fails again, OSIMO now says so in a message and saves the
  reason in `startup-error.log` in `%APPDATA%\OSIMO`.

# OSIMO 1.1.0

## One widget at the top of the screen

- OSIMO is now just its logo at the top of the screen. Point at it to see the
  buttons for typing, Settings and Stop. Click the logo to start or stop
  listening.
- The middle of the logo is a grey ring when OSIMO isn't listening and an
  amber dot when it is. Sound bars move in the middle while you speak, and a
  ring turns while the AI works. Listening stays on while it works.
- The bottom-right chip is gone; the top widget does its job. The bar opens in
  the same place when you type, and for replies and questions.
- The widget's empty parts let clicks through to what's under it, and OSIMO's
  own screenshots leave it out.

## Microphone

- Settings > Voice > Microphone lists the microphones on this PC. Pick one,
  or keep "Windows default".

## Fewer pauses

- When the screen changes under OSIMO, it now looks again by itself (twice at
  most) instead of stopping with "The target changed".
- After opening an app, it waits up to 2 seconds for that app to come to the
  front before it pauses.
- "check my computer" now shows a "Pause code" line under "Last pause", which
  says exactly where a pause came from.

## Cleaner edges

- The bar no longer has a shadow that was cut off at the window's edge, and
  windows are fully clear past their rounded corners.

# OSIMO 1.0.0

OSIMO (Open Source Interactive Machine Operator) is the new name for this
improved build of [OpenSky](https://github.com/saadkamal/opensky) by Saad Kamal
and the Opensky contributors. OpenSky is MIT licensed, and its license and
credit are kept in LICENSE and NOTICE.

## New name and look

- The app, installer, tray, Chrome extension and settings now say OSIMO.
- A new dark graphite theme with amber and violet, a new logo and sharper
  corners. The bar is a little wider and has an amber line along its top.
- OSIMO installs as its own app, next to Opensky, with its own settings.

## A wake word

- While listening, OSIMO acts only on speech that starts with its name, such
  as "OSIMO, open Notepad". Saying the name alone wakes it for 8 seconds.
- Speech without the name is ignored quietly.
- Change the name in Settings > Voice > Wake word. Leave it empty to turn the
  wake word off. It works with the speech modes that write out what you said
  (ChatGPT and on-device); live voice modes don't use it.

## Listening stays on while it works

- A small chip at the bottom right shows "Listening for OSIMO" and, while a
  request is being worked on, "Working, still listening". The microphone keeps
  listening while the AI works, and the chip never shows in screenshots or
  takes clicks.

## Pauses explain themselves

- "The target changed" now records where it came from and why, in plain
  words. Type "check my computer" and look at "Last pause".

# opensky-fast 0.9.16-fast.2

Fixes from the first test on a real PC.

## The Chrome page reader is found and used

- Chrome now starts a small real program (`opensky-chrome-host.exe`) as the
  relay, instead of a script that ran Opensky in a special mode. Opensky tells
  Chrome and Edge where it is each time Opensky starts.
- The extension keeps trying to connect by itself (every 30 seconds, and when
  you switch tabs or windows), so it connects even if Chrome was open before
  Opensky started.
- Page elements are placed with the page area Windows reports, so page zoom
  and display scaling no longer stop the reader from being used. It no longer
  needs the page itself to have the keyboard (the address bar can).
- Click the extension's icon to see if it is connected, and why not if it isn't.
- Type "check my computer" in Opensky to see a "Chrome page reader" line.
- The relay writes a short log to `%LOCALAPPDATA%\Opensky\chrome\relay.log`.

## Noise is ignored

- A sound only counts as speech if part of it is voiced like a vowel. Typing,
  taps, clicks, hiss and similar noise are dropped quietly and never become a
  request, and they can't stop work that is running.
- More of the phrases Whisper makes up from noise are dropped ("Thank you",
  "Thanks for watching", "Bye", "[Music]", "Okay" and similar).
- A request is still sent to the AI 0.3 s after you stop, but its clicks and
  keys now wait the full 1.2 s pause, so a short pause for thought never
  splits a request in two. Set `OPENSKY_EARLY_TURN=0` to turn the early send off.

## Steps after installing

1. Install `Opensky-0.9.16-fast.2-win-x64-Setup.exe` and start Opensky once.
2. In `chrome://extensions`, remove the old Opensky page reader, then
   **Load unpacked** with the folder from the new extension zip.
3. Click the extension's icon. It should say "Connected to Opensky".

# opensky-fast 0.9.16-fast.1 (earlier)

A private test copy of [OpenSky](https://github.com/saadkamal/opensky) 0.9.16
(MIT license, by Saad Kamal and Opensky contributors), changed to be faster and
pause less often with "The target changed". Based on the OpenSky audit of Dec 26, 2026.

## What changed

1. **The Windows screen helper stays running.** Plain reads of the buttons on
   screen go to the helper that is already running instead of starting a new
   program every time (`app/controls/windows.js`, `windows-helper.cs`).
2. **Small moves no longer count as "changed".** A control that moved or resized
   a little is still the same one if its ID, role, name and state match and the
   old center is still inside it. The pixel check before a click on a confirmed
   control allows 0.6% change instead of 0.3%.
3. **One quiet second look.** When a control picked by ref doesn't match, Opensky
   waits 250 ms, looks again, and finds the same control by ID (or the only one
   with the same role and name nearby) before it shows a pause.
4. **Chrome page reader extension.** The page's buttons, links and fields come
   from the page itself (10 to 50 ms) with exact places, and buttons and links
   are clicked by ref through the page. Chrome's toolbar and tabs still come
   from Windows. Without the extension nothing changes. See below to install it.
5. **More steps per AI call.** A click by ref can now be followed by up to three
   type, press or wait steps in the same call (click search box, type, Enter).
6. **Smaller pictures.** The whole-screen picture is 1024 px on its long side
   instead of 1440. Close-ups (zoom) keep full detail.
7. **Fast by default with ChatGPT.** If you never chose a speed, the ChatGPT
   sign-in uses Fast. It uses more of your plan; pick Normal in Settings to change it.
8. **More controls, read faster on Windows.** Text boxes and drop-downs are listed
   by their names (never their contents), and the list comes from one cached
   UI Automation call instead of one call per control.
9. **Ready while you talk.** The screen helper is warmed up as soon as you start
   speaking, and with fix 11 the picture is taken 0.3 s into your pause.
   GPU speech recognition is not included in this build.
10. **Timing log.** Each request adds one line to `turns.jsonl` in Opensky's
    settings folder (`%APPDATA%\Opensky`) with how long speech, picture, controls,
    AI and action took. Only times and counts, no words or pictures.
11. **Finished sentences go early.** With local speech recognition a whole
    sentence ends your turn after 0.5 s of quiet instead of 1.2 s. It is sent
    after 0.3 s, and its clicks and keys wait until you stay quiet 0.2 s more.
    If you keep talking, that request is cancelled and your words stay in one
    request. A spoken "Stop" still waits the full pause. Set
    `OPENSKY_EARLY_TURN=0` to turn off the early send.

## Install the Chrome page reader (optional)

1. Install and start Opensky once (it tells Chrome and Edge where its relay is).
2. In Chrome, open `chrome://extensions`, turn on Developer mode, choose
   **Load unpacked**, and pick the `chrome-extension` folder from the
   `Opensky-…-chrome-extension.zip` download (unzipped), or from
   `%LOCALAPPDATA%\Programs\Opensky\resources\chrome-extension`.
3. Keep Opensky running. The extension connects by itself.

Set `OPENSKY_CHROME_READER=0` to turn the page reader off in Opensky.

## Not tested yet

These were checked with the unit tests (all pass) and a Windows build on
GitHub, but not on a real Windows desktop with a microphone and Chrome.
The build is not code signed, so Windows SmartScreen may warn before it runs.
