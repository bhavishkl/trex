# 🦖 TRex Web IDE

A personal web IDE with a tabbed interface — File Explorer, Code Editor (Monaco), Terminal, and Live Preview. Designed to be accessed remotely from your phone while the server runs on your laptop at home.

## Quick Start

```bash
cd trex
npm install
npm start
```

Open **http://localhost:3000** in your browser.

## Configuration

| Environment Variable | Default | Description |
|---|---|---|
| `PORT` | `3000` | Server port |
| `WORKSPACE_DIR` | `~/projects` | Root directory for the file explorer |

Example:
```bash
WORKSPACE_DIR=C:\Users\kodli\projects PORT=3000 npm start
```

## Tabs

| Tab | Shortcut | Description |
|---|---|---|
| **Files** | `Alt+1` | Browse & manage project files |
| **Editor** | `Alt+2` | Monaco code editor with syntax highlighting |
| **Terminal** | `Alt+3` | Real shell — run `gemini`, `npm`, `git`, etc. |
| **Preview** | `Alt+4` | Preview your web app in an iframe |

## Remote Access (Phone from Office)

### Option 1: Cloudflare Tunnel (Recommended — Free)

1. Install [cloudflared](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/)
2. Run:
   ```bash
   cloudflared tunnel --url http://localhost:3000
   ```
3. You'll get a public URL like `https://random-name.trycloudflare.com`
4. Open that URL on your phone 📱

### Option 2: ngrok

1. Install [ngrok](https://ngrok.com/download)
2. Run:
   ```bash
   ngrok http 3000
   ```
3. Open the generated URL on your phone

### Option 3: Tailscale (Private VPN)

1. Install [Tailscale](https://tailscale.com/) on both laptop and phone
2. Access via your laptop's Tailscale IP: `http://100.x.x.x:3000`

## Tech Stack

- **Backend:** Node.js + Express + WebSocket + node-pty
- **Editor:** Monaco Editor (same as VS Code)
- **Terminal:** xterm.js
- **UI:** Vanilla HTML/CSS/JS, mobile-first dark theme
