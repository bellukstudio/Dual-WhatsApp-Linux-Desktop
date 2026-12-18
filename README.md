# Dual WhatsApp Client for Linux Desktop

![Main Interface](screenshots/1.png)

![AI Co-generated](https://img.shields.io/badge/AI%20Co--generated-blue?style=flat-square)
![Claude 3.5 Sonnet](https://img.shields.io/badge/Claude%203.5-Sonnet-blue?style=flat-square)
![Cline](https://img.shields.io/badge/Cline-blue?style=flat-square)

## What This Is

A Linux desktop application that allows you to use both Personal and Business WhatsApp accounts simultaneously. Built specifically for Linux with KDE Plasma integration, but works on other desktop environments as well.

## Features

- Personal and Business WhatsApp in one window, each with its own persistent session
- **Chat blur** (privacy): hide names, photos, previews and messages; reveal on hover or keep always hidden
- **Quick hide** button and `Ctrl+Shift+B`; optional blur whenever the window loses focus
- **App lock**: optional PIN per account (scrypt-hashed, brute-force throttled), locks when the window is hidden or after inactivity
- Unread count badges on the tabs, in the window title, and on the tray icon
- Real desktop notifications per account (the page's own notifications, allowed or denied from Settings)
- System tray: close to tray, optional minimize to tray, start on login (starts hidden)
- Remembers window size, position and maximized state; single instance only
- Optional lazy loading of the Business account to save memory
- English and Bahasa Indonesia, dark and light mode
- Links open in your default browser; the shell runs with Electron's recommended security settings

## Keyboard shortcuts

| Shortcut | Action |
| --- | --- |
| `Ctrl+1` / `Ctrl+2` | Switch to Personal / Business |
| `Ctrl+,` | Open or close Settings |
| `Ctrl+Shift+B` | Hide or show chats (quick blur) |
| `Ctrl+Shift+L` | Lock accounts that have a PIN |
| `Esc` | Close Settings or a dialog |

Shortcuts also work while focus is inside WhatsApp Web.

## Installation

Download the latest AppImage from the releases page and make it executable:

```bash
chmod +x Dual-WhatsApp-*.AppImage
```

Then simply run the AppImage to launch the application.

## Screenshots Gallery

<div style="display: grid; grid-template-columns: repeat(2, 1fr); gap: 20px; margin: 20px 0;">
    <img src="screenshots/1.png" alt="Main Interface" style="width: 100%;">
    <img src="screenshots/2.png" alt="Settings View" style="width: 100%;">
    <img src="screenshots/3.png" alt="System Tray Integration" style="width: 100%;">
    <img src="screenshots/4.png" alt="Notification Controls" style="width: 100%;">
</div>

## Usage

1. Launch the application (`npm start` or the AppImage)
2. Sign in to your Personal account in the first tab and your Business account in the second
3. Open Settings (gear icon) for notifications, blur, PINs, language and startup options
4. Closing the window keeps the app running in the tray (can be turned off in Settings)

## Development

```bash
npm install
npm start          # run
npm test           # unit tests (blur rules, PIN hashing, settings, translations)
npm run build:linux
```

If Electron complains about the SUID sandbox, run `npm start -- --no-sandbox`.
On some Wayland setups use `npm start -- --ozone-platform=x11`.

### Layout

- `app/main.js`: windows, tray, sessions, permissions, app lock, IPC
- `app/preload-ui.js`: the only bridge between the UI and the main process (context isolation on)
- `app/renderer.js`, `index.html`, `styles.css`: the UI shell
- `app/blur.js`: generates the blur CSS injected into WhatsApp Web
- `app/i18n.js`: UI strings
- `app/lib/`: settings schema and PIN logic (pure, unit-tested)

## Development Notes

The application is built using:
- Electron
- electron-store for settings persistence
- Standard web technologies (HTML, CSS, JavaScript)

Note: the screenshots above show the previous interface.

Note on the PIN lock: it keeps casual onlookers out of an open session. It is not disk encryption; anyone with access to your user account can still read the stored WhatsApp session data.

## License

ISC License
