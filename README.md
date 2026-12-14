# HFS Power Control

A plugin for [HFS3](https://github.com/rejetto/hfs) that adds a **Shutdown / Cancel shutdown** toggle button to the Options panel. Click once to schedule a delayed shutdown; the button then switches to cancel.

## Features

- Delayed shutdown with a configurable countdown (default 60s)
- Toggle button: **Shutdown** → **Cancel shutdown** → back
- State survives page reloads and reopening the Options panel (held by the plugin process)
- Inline SVG icon — no external font or icon pack required
- No external dependencies; uses only Node built-ins
- Visible to admins only, with a server-side admin check

## Requirements

- HFS 3.4.0+ (plugin API 13.72+). Older versions will refuse to load the plugin.
- Shutdown is performed with `shutdown.exe` on Windows, and `shutdown(8)` on Linux/macOS (the latter needs root or a sudoers/polkit rule for the HFS service account).

## Installation

1. Copy the whole `power-control` folder into your HFS `plugins` directory (next to `hfs.exe` on Windows).
2. Restart HFS (or reload plugins).
3. Open the admin panel → Plugins → **power-control**, turn on **Enable power control**, optionally adjust **Countdown**.
4. Reload the browser. The button appears in the Options panel under **Admin panel**.

> HFS allows localhost admin access without login by default. In that state the button is hidden, because it follows the same visibility rule as the **Admin panel** link (`adminUrl`). Log in with an admin account to see it.

## Configuration

| Option | Default | Description |
|---|---|---|
| Enable power control | off | Master switch. Nothing is added to the UI while off. |
| Countdown | 60 | Seconds before shutdown. Cancel works during this window. |

## Files

| File | Role |
|---|---|
| `plugin.js` | Backend: admin check, process-level state, `shutdown.exe` / `shutdown(8)`, audit log |
| `public/main.js` | Frontend: Options-panel toggle button and status recovery |
| `public/style.css` | Styling that matches HFS's own dialog buttons |
| `hfs-lang-zh.json` | Chinese translation (other languages fall back to the built-in English strings) |

## REST endpoints

Registered through HFS's `customRest` API and protected by the admin session:

| Endpoint | Action |
|---|---|
| `powerctl_status` | Returns the current scheduled state |
| `powerctl_shutdown` | Schedules a shutdown after `delay` seconds |
| `powerctl_cancel` | Cancels a pending shutdown |

## Notes

- If HFS runs as a Windows service, the service account may lack `SeShutdownPrivilege`; in that case the action returns `powerctl_exec_failed`.
- The scheduled flag lives in the HFS plugin process. Restarting HFS resets it — by then the system countdown has normally already finished.

## License

MIT
