# OSIMO

**OSIMO (Open Source Interactive Machine Operator)** is a desktop assistant
for Windows that you control by voice. Say what you want, and OSIMO looks at
the screen and does it: it opens apps, clicks buttons, types and scrolls.

## What it does

- **An icon at the edge of the screen.** OSIMO stays as one small icon, at the
  top unless you choose another place in **Settings > Position**. The
  middle shows whether it is listening, sound bars move while you speak, and
  a ring turns while it works. Point at it for Type, Settings and Stop.
- **A wake word.** It listens all the time but only acts on what you say
  after its name: "OSIMO, open my downloads". You can rename it in
  **Settings > Voice > Wake word**.
- **Keeps listening while it works.** The AI does its work in the
  background, and the microphone stays on.
- **Answers by voice.** With **Settings > Voice > Talk back** on, OSIMO reads
  its answers out loud. When it needs to ask something, like "Did that
  work?", it asks out loud and you can answer "yes", "stop", "carry on" or
  "look again".
- **Remembers recent requests.** Follow-ups like "now close it" work for two
  hours. Turn this off in **Settings > Voice > Remember recent requests**.
- **Reads pages in Chrome.** The OSIMO page reader extension lets it find
  buttons and links on a web page directly, which is faster and more exact
  than reading pixels.
- **Fewer stops.** When the screen changes while it works, OSIMO takes a
  fresh look and carries on by itself. When a click shows nothing, it checks
  the result itself.
- **Choose your microphone** in **Settings > Voice > Microphone**, and the
  voice that answers in **Settings > Voice > Narrator voice**.

## Download

Get the newest version from the [Releases page](../../releases). Each
release has:

- `OSIMO-<version>-win-x64-Setup.exe`: the installer.
- `OSIMO-<version>-win-x64.zip`: the same app without an installer.
- `OSIMO-<version>-chrome-extension.zip`: the Chrome page reader.

## Quick start

1. Run the installer and open OSIMO.
2. Follow setup: it tries your microphone, helps you choose an AI and lets
   you practise a few requests.
3. Say "OSIMO" and then your request, for example "OSIMO, open Notepad and
   type hello".
4. Say **stop**, press **Esc**, or point at the icon and press **Stop** to
   end what it is doing.

To type instead, point at the icon and press **Type**. Press
<kbd>Ctrl</kbd> + <kbd>Space</kbd> to start or stop listening.

### Choose your AI

Choose one in setup, or change it later in **Settings > Your AI**:

| Choice                      | What it means                                                                                         |
| --------------------------- | ----------------------------------------------------------------------------------------------------- |
| **Use ChatGPT**             | Sign in with the ChatGPT account you have. Requests count toward your plan.                           |
| **Keep it on this PC**      | Free and private after one 1.9 GB download. Nothing you say or show leaves your computer.             |
| **Use an API key**          | Paste a key from OpenAI, Google, OpenRouter, Vercel, DeepSeek or TrustedRouter. You pay that company. |
| **Connect your own server** | Any server that speaks the OpenAI API, such as Ollama or LM Studio.                                   |

### Add the Chrome page reader

1. Unzip `OSIMO-<version>-chrome-extension.zip`.
2. In Chrome, open `chrome://extensions` and turn on **Developer mode**.
3. Press **Load unpacked** and choose the unzipped folder.
4. Start OSIMO once. Click the extension's icon to check that it says
   **Connected to OSIMO**.

## When it asks first

Before it sends, buys, deletes, moves or records something, OSIMO shows what
it is about to do and waits for your answer. To approve every click and
keystroke instead, choose that in **Settings > Ask before**.

## If something goes wrong

- Type **check my computer** to see what OSIMO can reach: screen, keyboard,
  microphone and the Chrome page reader. After a pause, the **Last pause**
  and **Pause code** lines say why it stopped.
- If OSIMO can't start, it shows a message and saves the reason in
  `%APPDATA%\OSIMO\startup-error.log`.

## Build from source

Use Node.js 24 and npm.

```sh
git clone <this repository's address>
cd <the folder it made>
npm ci --ignore-scripts
npm start
```

| Command         | Purpose                                     |
| --------------- | ------------------------------------------- |
| `npm run check` | Check formatting and run the offline tests. |
| `npm run dist`  | Build the installer for your platform.      |

Pushing to the `release` branch builds Windows on GitHub Actions and
publishes a release with the installer, the zip and the Chrome extension.

## Support

OSIMO is free. If it saves you time, you can
[buy me a coffee ☕](https://mughal62.gumroad.com/coffee) (from $5).

## License and credit

OSIMO is released under the [MIT license](LICENSE). It is based on
[OpenSky](https://github.com/saadkamal/opensky) by Saad Kamal and
contributors, whose license and copyright notice are kept in
[LICENSE](LICENSE) and [NOTICE](NOTICE).
