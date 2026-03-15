// ─── App Controller ─────────────────────────────────────────────────────

class App {
  constructor() {
    this.activeTab = 'files';
    this.fileExplorer = null;
    this.terminal = null;
    this.preview = null;

    this.init();
  }

  async init() {
    // Initialize modules
    this.fileExplorer = new FileExplorer();
    window.editorModule = new EditorModule();
    this.terminal = new TerminalModule();
    this.preview = new PreviewModule();

    // Tab switching
    document.querySelectorAll('.tab').forEach(tab => {
      tab.addEventListener('click', () => {
        this.switchTab(tab.dataset.tab);
      });
    });

    // Load server config
    try {
      const res = await fetch('/api/config');
      const config = await res.json();
      document.getElementById('workspace-path').textContent = config.workspaceDir;
    } catch (e) {}

    // Load initial directory
    this.fileExplorer.loadDirectory('');

    // Keyboard shortcuts
    document.addEventListener('keydown', (e) => {
      // Alt+1..4 to switch tabs
      if (e.altKey && e.key >= '1' && e.key <= '4') {
        e.preventDefault();
        const tabs = ['files', 'editor', 'terminal', 'preview'];
        this.switchTab(tabs[parseInt(e.key) - 1]);
      }
    });

    // Handle window resize for editor and terminal
    window.addEventListener('resize', () => {
      if (this.activeTab === 'editor') {
        window.editorModule.layout();
      }
      if (this.activeTab === 'terminal') {
        this.terminal.fit();
      }
    });
  }

  switchTab(tabName) {
    this.activeTab = tabName;

    // Update tab buttons
    document.querySelectorAll('.tab').forEach(t => {
      t.classList.toggle('active', t.dataset.tab === tabName);
    });

    // Update panels
    document.querySelectorAll('.panel').forEach(p => {
      p.classList.toggle('active', p.id === `panel-${tabName}`);
    });

    // Post-switch actions
    requestAnimationFrame(() => {
      switch (tabName) {
        case 'editor':
          window.editorModule.layout();
          break;
        case 'terminal':
          this.terminal.fit();
          this.terminal.focus();
          break;
      }
    });
  }
}

// ─── Bootstrap ──────────────────────────────────────────────────────────

document.addEventListener('DOMContentLoaded', () => {
  window.app = new App();
});
