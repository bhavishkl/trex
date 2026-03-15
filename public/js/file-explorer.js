// ─── File Explorer Module ───────────────────────────────────────────────

class FileExplorer {
  constructor() {
    this.currentPath = '';
    this.selectedItem = null;
    this.treeEl = document.getElementById('file-tree');
    this.breadcrumbEl = document.getElementById('breadcrumb');

    this.bindEvents();
  }

  bindEvents() {
    document.getElementById('btn-refresh').addEventListener('click', () => this.loadDirectory(this.currentPath));
    document.getElementById('btn-new-file').addEventListener('click', () => this.promptNewFile());
    document.getElementById('btn-new-folder').addEventListener('click', () => this.promptNewFolder());

    // Context menu
    this.treeEl.addEventListener('contextmenu', (e) => this.showContextMenu(e));
    document.addEventListener('click', () => this.hideContextMenu());

    // Long press for mobile context menu
    let longPressTimer;
    this.treeEl.addEventListener('touchstart', (e) => {
      longPressTimer = setTimeout(() => {
        e.preventDefault();
        this.showContextMenu(e);
      }, 500);
    });
    this.treeEl.addEventListener('touchend', () => clearTimeout(longPressTimer));
    this.treeEl.addEventListener('touchmove', () => clearTimeout(longPressTimer));
  }

  async loadDirectory(dirPath = '') {
    try {
      this.treeEl.innerHTML = '<div style="display:flex;justify-content:center;padding:40px"><div class="loading-spinner"></div></div>';

      const res = await fetch(`/api/files?path=${encodeURIComponent(dirPath)}`);
      const data = await res.json();

      if (!res.ok) throw new Error(data.error);

      this.currentPath = data.path === '.' ? '' : data.path;
      this.renderTree(data.items);
      this.renderBreadcrumb();
    } catch (err) {
      this.treeEl.innerHTML = `<div class="file-tree-empty"><span class="empty-icon">⚠️</span><span>${err.message}</span></div>`;
      showToast(err.message, 'error');
    }
  }

  renderTree(items) {
    if (items.length === 0) {
      this.treeEl.innerHTML = '<div class="file-tree-empty"><span class="empty-icon">📂</span><span>Empty directory</span></div>';
      return;
    }

    this.treeEl.innerHTML = '';

    // Add parent directory entry if not at root
    if (this.currentPath) {
      const parentEl = this.createFileItem({
        name: '..',
        isDirectory: true,
        path: this.getParentPath(this.currentPath)
      }, true);
      this.treeEl.appendChild(parentEl);
    }

    items.forEach(item => {
      const el = this.createFileItem(item);
      this.treeEl.appendChild(el);
    });
  }

  createFileItem(item, isParent = false) {
    const el = document.createElement('div');
    el.className = 'file-item';
    el.dataset.path = item.path;
    el.dataset.isDir = item.isDirectory;

    const icon = isParent ? '⬆️' : this.getFileIcon(item);
    const size = (!isParent && !item.isDirectory && item.size !== undefined) ? this.formatSize(item.size) : '';

    el.innerHTML = `
      <span class="file-icon">${icon}</span>
      <span class="file-name">${item.name}</span>
      ${size ? `<span class="file-size">${size}</span>` : ''}
    `;

    el.addEventListener('click', () => {
      if (item.isDirectory) {
        this.loadDirectory(item.path);
      } else if (!isParent) {
        this.openFile(item);
      }
    });

    return el;
  }

  getFileIcon(item) {
    if (item.isDirectory) return '📁';

    const ext = item.name.split('.').pop().toLowerCase();
    const iconMap = {
      js: '🟨', jsx: '⚛️', ts: '🔷', tsx: '⚛️',
      html: '🌐', css: '🎨', scss: '🎨', less: '🎨',
      json: '📋', md: '📝', txt: '📄',
      py: '🐍', rb: '💎', go: '🐹', rs: '🦀',
      java: '☕', c: '⚙️', cpp: '⚙️', h: '⚙️',
      sh: '🔧', bash: '🔧', zsh: '🔧',
      yml: '⚙️', yaml: '⚙️', toml: '⚙️',
      svg: '🖼️', png: '🖼️', jpg: '🖼️', gif: '🖼️',
      env: '🔒', lock: '🔒',
      gitignore: '🚫',
    };

    return iconMap[ext] || '📄';
  }

  formatSize(bytes) {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
  }

  getParentPath(currentPath) {
    const parts = currentPath.split('/');
    parts.pop();
    return parts.join('/');
  }

  renderBreadcrumb() {
    const parts = this.currentPath ? this.currentPath.split('/') : [];
    let html = '<span class="breadcrumb-item" data-path="">~/projects</span>';

    let accumulated = '';
    parts.forEach(part => {
      accumulated += (accumulated ? '/' : '') + part;
      html += `<span class="breadcrumb-sep">/</span><span class="breadcrumb-item" data-path="${accumulated}">${part}</span>`;
    });

    this.breadcrumbEl.innerHTML = html;

    this.breadcrumbEl.querySelectorAll('.breadcrumb-item').forEach(item => {
      item.addEventListener('click', () => {
        this.loadDirectory(item.dataset.path);
      });
    });
  }

  openFile(item) {
    // Switch to editor tab and open the file
    window.app.switchTab('editor');
    window.editorModule.openFile(item.path);
  }

  showContextMenu(e) {
    e.preventDefault();
    const fileItem = e.target.closest('.file-item');
    if (!fileItem) return;

    const menu = document.getElementById('context-menu');
    const touch = e.touches ? e.touches[0] : e;

    menu.style.left = touch.clientX + 'px';
    menu.style.top = touch.clientY + 'px';
    menu.classList.remove('hidden');

    // Store target for actions
    this._contextTarget = fileItem.dataset.path;
    this._contextIsDir = fileItem.dataset.isDir === 'true';

    // Bind actions
    menu.querySelectorAll('.ctx-item').forEach(item => {
      item.onclick = () => this.handleContextAction(item.dataset.action);
    });
  }

  hideContextMenu() {
    document.getElementById('context-menu').classList.add('hidden');
  }

  handleContextAction(action) {
    this.hideContextMenu();
    switch (action) {
      case 'open':
        if (this._contextIsDir) {
          this.loadDirectory(this._contextTarget);
        } else {
          this.openFile({ path: this._contextTarget });
        }
        break;
      case 'rename':
        this.promptRename(this._contextTarget);
        break;
      case 'delete':
        this.promptDelete(this._contextTarget);
        break;
      case 'new-file':
        this.promptNewFile();
        break;
      case 'new-folder':
        this.promptNewFolder();
        break;
    }
  }

  promptNewFile() {
    showDialog('New File', 'Enter file name:', '', async (name) => {
      if (!name) return;
      const filePath = this.currentPath ? `${this.currentPath}/${name}` : name;
      try {
        await fetch('/api/file', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ filePath, content: '' })
        });
        showToast(`Created ${name}`, 'success');
        this.loadDirectory(this.currentPath);
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  }

  promptNewFolder() {
    showDialog('New Folder', 'Enter folder name:', '', async (name) => {
      if (!name) return;
      const dirPath = this.currentPath ? `${this.currentPath}/${name}` : name;
      try {
        await fetch('/api/mkdir', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ dirPath })
        });
        showToast(`Created ${name}/`, 'success');
        this.loadDirectory(this.currentPath);
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  }

  promptRename(oldPath) {
    const oldName = oldPath.split('/').pop();
    showDialog('Rename', 'Enter new name:', oldName, async (newName) => {
      if (!newName || newName === oldName) return;
      const parts = oldPath.split('/');
      parts[parts.length - 1] = newName;
      const newPath = parts.join('/');
      try {
        await fetch('/api/rename', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ oldPath, newPath })
        });
        showToast(`Renamed to ${newName}`, 'success');
        this.loadDirectory(this.currentPath);
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  }

  promptDelete(filePath) {
    const name = filePath.split('/').pop();
    if (confirm(`Delete "${name}"? This cannot be undone.`)) {
      fetch(`/api/file?path=${encodeURIComponent(filePath)}`, { method: 'DELETE' })
        .then(res => res.json())
        .then(() => {
          showToast(`Deleted ${name}`, 'success');
          this.loadDirectory(this.currentPath);
        })
        .catch(err => showToast(err.message, 'error'));
    }
  }
}

// ─── Dialog Helper ──────────────────────────────────────────────────────

function showDialog(title, label, defaultValue, onSubmit) {
  const overlay = document.createElement('div');
  overlay.className = 'dialog-overlay';
  overlay.innerHTML = `
    <div class="dialog">
      <h3>${title}</h3>
      <label style="font-size:13px;color:var(--text-secondary);display:block;margin-bottom:8px">${label}</label>
      <input type="text" id="dialog-input" value="${defaultValue}" autofocus>
      <div class="dialog-actions">
        <button class="dialog-btn secondary" id="dialog-cancel">Cancel</button>
        <button class="dialog-btn primary" id="dialog-submit">OK</button>
      </div>
    </div>
  `;

  document.body.appendChild(overlay);

  const input = overlay.querySelector('#dialog-input');
  input.focus();
  input.select();

  const close = () => overlay.remove();

  overlay.querySelector('#dialog-cancel').addEventListener('click', close);
  overlay.querySelector('#dialog-submit').addEventListener('click', () => {
    onSubmit(input.value.trim());
    close();
  });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      onSubmit(input.value.trim());
      close();
    }
    if (e.key === 'Escape') close();
  });
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) close();
  });
}

// ─── Toast Helper ───────────────────────────────────────────────────────

let toastContainer;
function showToast(message, type = 'info') {
  if (!toastContainer) {
    toastContainer = document.createElement('div');
    toastContainer.className = 'toast-container';
    document.body.appendChild(toastContainer);
  }

  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.textContent = message;
  toastContainer.appendChild(toast);

  setTimeout(() => {
    toast.style.animation = 'toastOut 300ms ease forwards';
    setTimeout(() => toast.remove(), 300);
  }, 3000);
}

// Export globally
window.FileExplorer = FileExplorer;
window.showDialog = showDialog;
window.showToast = showToast;
