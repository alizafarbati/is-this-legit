// ============================================================
//  Is This Legit? — options.js
//  Persists the settings that background.js reads from
//  chrome.storage.local (same keys, same defaults).
// ============================================================

const DEFAULTS = {
  itl_backend_url: 'http://localhost:3001',
  itl_api_key: '',
  itl_severity_threshold: 40,
  itl_auto_scan: true,
  itl_show_notifications: true,
};

const form = document.getElementById('options-form');
const status = document.getElementById('status');
const fields = {
  backendUrl: document.getElementById('backendUrl'),
  apiKey: document.getElementById('apiKey'),
  severityThreshold: document.getElementById('severityThreshold'),
  autoScan: document.getElementById('autoScan'),
  showNotifications: document.getElementById('showNotifications'),
};

function setStatus(message, isError = false) {
  status.textContent = message;
  status.classList.toggle('error', isError);
}

function normalizeUrl(value) {
  const trimmed = value.trim().replace(/\/+$/, '');
  return trimmed || DEFAULTS.itl_backend_url;
}

function render(settings) {
  fields.backendUrl.value = settings.itl_backend_url || DEFAULTS.itl_backend_url;
  fields.apiKey.value = settings.itl_api_key || '';
  fields.severityThreshold.value =
    settings.itl_severity_threshold ?? DEFAULTS.itl_severity_threshold;
  fields.autoScan.checked = settings.itl_auto_scan !== false;
  fields.showNotifications.checked = settings.itl_show_notifications !== false;
}

function load() {
  chrome.storage.local.get(Object.keys(DEFAULTS), (settings) => {
    if (chrome.runtime.lastError) {
      setStatus(chrome.runtime.lastError.message, true);
      return;
    }
    render(settings);
  });
}

form.addEventListener('submit', (event) => {
  event.preventDefault();

  const threshold = Number(fields.severityThreshold.value);
  if (!Number.isFinite(threshold) || threshold < 0 || threshold > 100) {
    setStatus('Warning threshold must be a number between 0 and 100.', true);
    return;
  }

  const payload = {
    itl_backend_url: normalizeUrl(fields.backendUrl.value),
    itl_api_key: fields.apiKey.value.trim(),
    itl_severity_threshold: Math.round(threshold),
    itl_auto_scan: fields.autoScan.checked,
    itl_show_notifications: fields.showNotifications.checked,
  };

  chrome.storage.local.set(payload, () => {
    if (chrome.runtime.lastError) {
      setStatus(chrome.runtime.lastError.message, true);
      return;
    }
    setStatus('Saved.');
  });
});

document.getElementById('reset').addEventListener('click', () => {
  chrome.storage.local.set(DEFAULTS, () => {
    if (chrome.runtime.lastError) {
      setStatus(chrome.runtime.lastError.message, true);
      return;
    }
    render(DEFAULTS);
    setStatus('Defaults restored.');
  });
});

load();
