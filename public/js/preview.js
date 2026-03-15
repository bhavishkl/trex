// ─── Preview Module ─────────────────────────────────────────────────────

class PreviewModule {
  constructor() {
    this.iframe = null;
    this.urlInput = document.getElementById('preview-url');
    this.container = document.getElementById('preview-container');

    this.bindEvents();
  }

  bindEvents() {
    // Go button
    document.getElementById('preview-go').addEventListener('click', () => this.navigate());

    // Enter key in URL bar
    this.urlInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') this.navigate();
    });

    // Refresh button
    document.getElementById('preview-refresh').addEventListener('click', () => this.refresh());

    // Back button
    document.getElementById('preview-back').addEventListener('click', () => this.goBack());
  }

  navigate(url) {
    const targetUrl = url || this.urlInput.value.trim();
    if (!targetUrl) {
      showToast('Enter a URL to preview', 'info');
      return;
    }

    // Add protocol if missing
    let finalUrl = targetUrl;
    if (!finalUrl.startsWith('http://') && !finalUrl.startsWith('https://')) {
      finalUrl = 'http://' + finalUrl;
    }

    this.urlInput.value = finalUrl;

    // Remove empty state and create iframe
    this.container.innerHTML = '';
    this.iframe = document.createElement('iframe');
    this.iframe.src = finalUrl;
    this.iframe.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-forms allow-popups allow-modals');
    this.container.appendChild(this.iframe);
  }

  refresh() {
    if (this.iframe) {
      this.iframe.src = this.iframe.src;
    }
  }

  goBack() {
    if (this.iframe && this.iframe.contentWindow) {
      try {
        this.iframe.contentWindow.history.back();
      } catch (e) {
        // Cross-origin restriction
      }
    }
  }
}

window.PreviewModule = PreviewModule;
