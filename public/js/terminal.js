// ─── Terminal Module (xterm.js + WebSocket) ─────────────────────────────

class TerminalModule {
  constructor() {
    this.terminal = null;
    this.ws = null;
    this.fitAddon = null;
    this.connected = false;
    this.containerEl = document.getElementById('terminal-container');

    this.init();
  }

  init() {
    // Create xterm.js terminal
    this.terminal = new Terminal({
      fontFamily: "'JetBrains Mono', 'Fira Code', monospace",
      fontSize: 14,
      lineHeight: 1.4,
      cursorBlink: true,
      cursorStyle: 'bar',
      scrollback: 5000,
      theme: {
        background: '#0a0e17',
        foreground: '#e2e8f0',
        cursor: '#38bdf8',
        cursorAccent: '#0a0e17',
        selectionBackground: '#38bdf830',
        black: '#1e293b',
        red: '#f87171',
        green: '#34d399',
        yellow: '#fbbf24',
        blue: '#60a5fa',
        magenta: '#c084fc',
        cyan: '#22d3ee',
        white: '#e2e8f0',
        brightBlack: '#64748b',
        brightRed: '#fca5a5',
        brightGreen: '#6ee7b7',
        brightYellow: '#fde68a',
        brightBlue: '#93c5fd',
        brightMagenta: '#d8b4fe',
        brightCyan: '#67e8f9',
        brightWhite: '#f8fafc',
      },
      allowProposedApi: true,
    });

    // Fit addon
    this.fitAddon = new FitAddon.FitAddon();
    this.terminal.loadAddon(this.fitAddon);

    // Web links addon
    const webLinksAddon = new WebLinksAddon.WebLinksAddon();
    this.terminal.loadAddon(webLinksAddon);

    // Open terminal in container
    this.terminal.open(this.containerEl);

    // Handle user input
    this.terminal.onData((data) => {
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.ws.send(JSON.stringify({ type: 'input', data }));
      }
    });

    // Handle terminal resize
    this.terminal.onResize(({ cols, rows }) => {
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.ws.send(JSON.stringify({ type: 'resize', cols, rows }));
      }
    });

    // Connect to server
    this.connect();

    // Fit on window resize
    window.addEventListener('resize', () => this.fit());
  }

  connect() {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws/terminal`;

    this.terminal.writeln('\x1b[38;2;56;189;248m🦖 Connecting to terminal...\x1b[0m');

    this.ws = new WebSocket(wsUrl);

    this.ws.onopen = () => {
      this.connected = true;
      this.updateStatus(true);
      this.fit();
      this.terminal.writeln('\x1b[38;2;52;211;153m✓ Connected!\x1b[0m\r\n');
    };

    this.ws.onmessage = (event) => {
      try {
        const message = JSON.parse(event.data);
        switch (message.type) {
          case 'output':
            this.terminal.write(message.data);
            break;
          case 'exit':
            this.terminal.writeln(`\r\n\x1b[38;2;248;113;113m⚠ Shell exited with code ${message.exitCode}\x1b[0m`);
            this.terminal.writeln('\x1b[38;2;148;163;184mReconnecting in 2s...\x1b[0m');
            setTimeout(() => this.reconnect(), 2000);
            break;
        }
      } catch (e) {
        this.terminal.write(event.data);
      }
    };

    this.ws.onclose = () => {
      this.connected = false;
      this.updateStatus(false);
      this.terminal.writeln('\r\n\x1b[38;2;248;113;113m⚠ Disconnected from terminal\x1b[0m');
      this.terminal.writeln('\x1b[38;2;148;163;184mReconnecting in 3s...\x1b[0m');
      setTimeout(() => this.reconnect(), 3000);
    };

    this.ws.onerror = () => {
      this.connected = false;
      this.updateStatus(false);
    };
  }

  reconnect() {
    if (this.ws) {
      this.ws.close();
    }
    this.connect();
  }

  updateStatus(connected) {
    const dot = document.getElementById('connection-status');
    if (connected) {
      dot.className = 'status-dot connected';
      dot.title = 'Terminal connected';
    } else {
      dot.className = 'status-dot disconnected';
      dot.title = 'Terminal disconnected';
    }
  }

  fit() {
    try {
      this.fitAddon.fit();
    } catch (e) {
      // Terminal not visible yet
    }
  }

  focus() {
    if (this.terminal) {
      this.terminal.focus();
    }
  }
}

window.TerminalModule = TerminalModule;
