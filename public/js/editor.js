// ─── Editor Module (Monaco) ─────────────────────────────────────────────

class EditorModule {
  constructor() {
    this.editor = null;
    this.openFiles = new Map(); // path → { model, viewState }
    this.activeFile = null;
    this.monacoReady = false;
    this.pendingFile = null;

    this.tabsEl = document.getElementById('editor-tabs');
    this.containerEl = document.getElementById('editor-container');

    this.initMonaco();
  }

  initMonaco() {
    require.config({
      paths: { vs: 'https://cdn.jsdelivr.net/npm/monaco-editor@0.45.0/min/vs' }
    });

    require(['vs/editor/editor.main'], () => {
      // Define custom dark theme
      monaco.editor.defineTheme('trex-dark', {
        base: 'vs-dark',
        inherit: true,
        rules: [
          { token: 'comment', foreground: '6A9955', fontStyle: 'italic' },
          { token: 'keyword', foreground: 'C586C0' },
          { token: 'string', foreground: 'CE9178' },
          { token: 'number', foreground: 'B5CEA8' },
          { token: 'type', foreground: '4EC9B0' },
        ],
        colors: {
          'editor.background': '#0a0e17',
          'editor.foreground': '#e2e8f0',
          'editor.lineHighlightBackground': '#1a223440',
          'editor.selectionBackground': '#38bdf830',
          'editorCursor.foreground': '#38bdf8',
          'editorLineNumber.foreground': '#4a5568',
          'editorLineNumber.activeForeground': '#94a3b8',
          'editor.inactiveSelectionBackground': '#38bdf815',
          'editorIndentGuide.background': '#1e293b',
          'editorIndentGuide.activeBackground': '#334155',
        }
      });

      this.editor = monaco.editor.create(this.containerEl, {
        value: '',
        language: 'plaintext',
        theme: 'trex-dark',
        fontFamily: "'JetBrains Mono', 'Fira Code', monospace",
        fontSize: 14,
        lineHeight: 22,
        minimap: { enabled: false },
        scrollBeyondLastLine: false,
        padding: { top: 12 },
        automaticLayout: true,
        wordWrap: 'on',
        tabSize: 2,
        renderWhitespace: 'selection',
        smoothScrolling: true,
        cursorBlinking: 'smooth',
        cursorSmoothCaretAnimation: 'on',
        bracketPairColorization: { enabled: true },
      });

      // Ctrl+S / Cmd+S to save
      this.editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS, () => {
        this.saveActiveFile();
      });

      // Track changes
      this.editor.onDidChangeModelContent(() => {
        if (this.activeFile) {
          const fileData = this.openFiles.get(this.activeFile);
          if (fileData) {
            fileData.modified = true;
            this.renderTabs();
          }
        }
      });

      this.monacoReady = true;

      // If a file was requested before monaco loaded
      if (this.pendingFile) {
        this.openFile(this.pendingFile);
        this.pendingFile = null;
      }
    });
  }

  async openFile(filePath) {
    if (!this.monacoReady) {
      this.pendingFile = filePath;
      return;
    }

    try {
      // Check if already open
      if (this.openFiles.has(filePath)) {
        this.switchToFile(filePath);
        return;
      }

      // Fetch file content
      const res = await fetch(`/api/file?path=${encodeURIComponent(filePath)}`);
      const data = await res.json();

      if (!res.ok) throw new Error(data.error);

      // Determine language
      const language = this.getLanguage(data.extension);

      // Create model
      const model = monaco.editor.createModel(data.content, language);

      this.openFiles.set(filePath, {
        model,
        viewState: null,
        modified: false,
        language,
      });

      this.switchToFile(filePath);
      this.renderTabs();
    } catch (err) {
      showToast(`Failed to open: ${err.message}`, 'error');
    }
  }

  switchToFile(filePath) {
    // Save current view state
    if (this.activeFile && this.openFiles.has(this.activeFile)) {
      this.openFiles.get(this.activeFile).viewState = this.editor.saveViewState();
    }

    this.activeFile = filePath;
    const fileData = this.openFiles.get(filePath);

    this.editor.setModel(fileData.model);
    if (fileData.viewState) {
      this.editor.restoreViewState(fileData.viewState);
    }
    this.editor.focus();

    this.renderTabs();
  }

  async saveActiveFile() {
    if (!this.activeFile) return;

    const fileData = this.openFiles.get(this.activeFile);
    if (!fileData) return;

    try {
      const content = fileData.model.getValue();
      const res = await fetch('/api/file', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ filePath: this.activeFile, content })
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error);
      }

      fileData.modified = false;
      this.renderTabs();
      showToast(`Saved ${this.activeFile.split('/').pop()}`, 'success');
    } catch (err) {
      showToast(`Save failed: ${err.message}`, 'error');
    }
  }

  closeFile(filePath) {
    const fileData = this.openFiles.get(filePath);
    if (!fileData) return;

    if (fileData.modified) {
      if (!confirm(`"${filePath.split('/').pop()}" has unsaved changes. Close anyway?`)) {
        return;
      }
    }

    fileData.model.dispose();
    this.openFiles.delete(filePath);

    if (this.activeFile === filePath) {
      const remaining = [...this.openFiles.keys()];
      if (remaining.length > 0) {
        this.switchToFile(remaining[remaining.length - 1]);
      } else {
        this.activeFile = null;
        this.editor.setModel(null);
      }
    }

    this.renderTabs();
  }

  renderTabs() {
    if (this.openFiles.size === 0) {
      this.tabsEl.innerHTML = '<span class="editor-placeholder">Open a file from the Files tab</span>';
      return;
    }

    this.tabsEl.innerHTML = '';

    this.openFiles.forEach((fileData, filePath) => {
      const tab = document.createElement('div');
      tab.className = `editor-tab${filePath === this.activeFile ? ' active' : ''}${fileData.modified ? ' modified' : ''}`;

      const name = filePath.split('/').pop();
      tab.innerHTML = `
        <span class="tab-name">${fileData.modified ? '● ' : ''}${name}</span>
        <span class="close-btn" data-path="${filePath}">×</span>
      `;

      tab.addEventListener('click', (e) => {
        if (e.target.classList.contains('close-btn')) {
          this.closeFile(e.target.dataset.path);
        } else {
          this.switchToFile(filePath);
        }
      });

      this.tabsEl.appendChild(tab);
    });
  }

  getLanguage(ext) {
    const langMap = {
      js: 'javascript', jsx: 'javascript', mjs: 'javascript',
      ts: 'typescript', tsx: 'typescript',
      html: 'html', htm: 'html',
      css: 'css', scss: 'scss', less: 'less',
      json: 'json', jsonc: 'json',
      md: 'markdown', mdx: 'markdown',
      py: 'python',
      rb: 'ruby',
      go: 'go',
      rs: 'rust',
      java: 'java',
      c: 'c', cpp: 'cpp', h: 'c',
      sh: 'shell', bash: 'shell', zsh: 'shell',
      yml: 'yaml', yaml: 'yaml',
      xml: 'xml', svg: 'xml',
      sql: 'sql',
      php: 'php',
      swift: 'swift',
      kt: 'kotlin',
      dart: 'dart',
      toml: 'ini',
      env: 'ini',
      dockerfile: 'dockerfile',
    };
    return langMap[ext] || 'plaintext';
  }

  layout() {
    if (this.editor) {
      this.editor.layout();
    }
  }
}

window.EditorModule = EditorModule;
