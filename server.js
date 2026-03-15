const express = require('express');
const http = require('http');
const { WebSocketServer } = require('ws');
const path = require('path');
const fs = require('fs');
const os = require('os');

// Try to load node-pty
let pty;
try {
  pty = require('node-pty');
} catch (e) {
  console.warn('⚠️  node-pty not available. Terminal will not work.');
  console.warn('   Install build tools: npm install --global windows-build-tools');
  pty = null;
}

const app = express();
const server = http.createServer(app);

// Configuration
const PORT = process.env.PORT || 3000;
const WORKSPACE_DIR = process.env.WORKSPACE_DIR || path.join(os.homedir(), 'projects');

// Ensure workspace directory exists
if (!fs.existsSync(WORKSPACE_DIR)) {
  fs.mkdirSync(WORKSPACE_DIR, { recursive: true });
  console.log(`📁 Created workspace directory: ${WORKSPACE_DIR}`);
}

// Middleware
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// ─── File System API ──────────────────────────────────────────────────

// Resolve a safe path within the workspace
function safePath(requestedPath) {
  const resolved = path.resolve(WORKSPACE_DIR, requestedPath || '');
  if (!resolved.startsWith(WORKSPACE_DIR)) {
    throw new Error('Access denied: path outside workspace');
  }
  return resolved;
}

// GET /api/files — List directory contents
app.get('/api/files', (req, res) => {
  try {
    const dirPath = safePath(req.query.path || '');
    const entries = fs.readdirSync(dirPath, { withFileTypes: true });

    const items = entries
      .filter(e => !e.name.startsWith('.'))
      .map(entry => {
        const fullPath = path.join(dirPath, entry.name);
        const relativePath = path.relative(WORKSPACE_DIR, fullPath);
        let size = 0;
        try {
          if (entry.isFile()) {
            size = fs.statSync(fullPath).size;
          }
        } catch (e) {}

        return {
          name: entry.name,
          path: relativePath.replace(/\\/g, '/'),
          isDirectory: entry.isDirectory(),
          size
        };
      })
      .sort((a, b) => {
        if (a.isDirectory === b.isDirectory) return a.name.localeCompare(b.name);
        return a.isDirectory ? -1 : 1;
      });

    res.json({ path: path.relative(WORKSPACE_DIR, dirPath).replace(/\\/g, '/') || '.', items });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// GET /api/file — Read file content
app.get('/api/file', (req, res) => {
  try {
    const filePath = safePath(req.query.path);
    const content = fs.readFileSync(filePath, 'utf-8');
    const ext = path.extname(filePath).slice(1);
    res.json({ path: req.query.path, content, extension: ext });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// POST /api/file — Write/create file
app.post('/api/file', (req, res) => {
  try {
    const { filePath, content } = req.body;
    const absPath = safePath(filePath);
    const dir = path.dirname(absPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(absPath, content, 'utf-8');
    res.json({ success: true, path: filePath });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// DELETE /api/file — Delete file or folder
app.delete('/api/file', (req, res) => {
  try {
    const filePath = safePath(req.query.path);
    const stat = fs.statSync(filePath);
    if (stat.isDirectory()) {
      fs.rmSync(filePath, { recursive: true, force: true });
    } else {
      fs.unlinkSync(filePath);
    }
    res.json({ success: true });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// POST /api/rename — Rename file or folder
app.post('/api/rename', (req, res) => {
  try {
    const { oldPath, newPath } = req.body;
    fs.renameSync(safePath(oldPath), safePath(newPath));
    res.json({ success: true });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// POST /api/mkdir — Create directory
app.post('/api/mkdir', (req, res) => {
  try {
    const { dirPath } = req.body;
    fs.mkdirSync(safePath(dirPath), { recursive: true });
    res.json({ success: true });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// GET /api/config — Get server configuration
app.get('/api/config', (req, res) => {
  res.json({
    workspaceDir: WORKSPACE_DIR,
    platform: process.platform,
    hasPty: !!pty
  });
});

// ─── WebSocket Terminal ───────────────────────────────────────────────

const wss = new WebSocketServer({ noServer: true });

server.on('upgrade', (request, socket, head) => {
  const pathname = new URL(request.url, `http://${request.headers.host}`).pathname;

  if (pathname === '/ws/terminal') {
    wss.handleUpgrade(request, socket, head, (ws) => {
      wss.emit('connection', ws, request);
    });
  } else {
    socket.destroy();
  }
});

wss.on('connection', (ws) => {
  if (!pty) {
    ws.send(JSON.stringify({
      type: 'output',
      data: '\r\n⚠️  Terminal not available. node-pty failed to load.\r\n' +
            'Run: npm install --global windows-build-tools\r\n' +
            'Then: npm install\r\n'
    }));
    return;
  }

  // Spawn shell
  const shell = process.platform === 'win32' ? 'powershell.exe' : 'bash';
  const ptyProcess = pty.spawn(shell, [], {
    name: 'xterm-256color',
    cols: 80,
    rows: 24,
    cwd: WORKSPACE_DIR,
    env: { ...process.env, TERM: 'xterm-256color' }
  });

  // PTY → WebSocket
  ptyProcess.onData((data) => {
    try {
      ws.send(JSON.stringify({ type: 'output', data }));
    } catch (e) {}
  });

  ptyProcess.onExit(({ exitCode }) => {
    try {
      ws.send(JSON.stringify({ type: 'exit', exitCode }));
      ws.close();
    } catch (e) {}
  });

  // WebSocket → PTY
  ws.on('message', (msg) => {
    try {
      const message = JSON.parse(msg);
      switch (message.type) {
        case 'input':
          ptyProcess.write(message.data);
          break;
        case 'resize':
          ptyProcess.resize(message.cols, message.rows);
          break;
      }
    } catch (e) {
      // If not JSON, treat as raw input
      ptyProcess.write(msg.toString());
    }
  });

  ws.on('close', () => {
    ptyProcess.kill();
  });
});

// ─── Start Server ─────────────────────────────────────────────────────

server.listen(PORT, '0.0.0.0', () => {
  console.log('');
  console.log('  🦖 TRex Web IDE');
  console.log('  ────────────────────────────────');
  console.log(`  🌐 Local:     http://localhost:${PORT}`);
  console.log(`  📁 Workspace: ${WORKSPACE_DIR}`);
  console.log(`  💻 Platform:  ${process.platform}`);
  console.log(`  🔧 Terminal:  ${pty ? 'Ready (node-pty)' : '⚠️ Unavailable'}`);
  console.log('  ────────────────────────────────');
  console.log('  Open in your browser to start coding!');
  console.log('');
});
