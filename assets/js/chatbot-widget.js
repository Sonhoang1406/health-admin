import { getUserId, getUserName, getUserRole, requireSession } from './api-client.js';

const CHATBOT_ENDPOINT = '/proxy/health-ai/chat-bot/';
const CHATBOT_HEALTH_ENDPOINT = '/proxy/health-ai/chat-bot/health';
const ALLOWED_ROLES = new Set(['ADMIN', 'DOCTOR']);

const state = {
  loading: false,
  open: false,
  online: null,
  collapsed: false
};

let elements = null;

function buildSessionId() {
  const role = getUserRole() || 'user';
  const userId = getUserId() || 'guest';
  return `admin-web-${role.toLowerCase()}-${userId}`;
}

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function appendMessage(content, role = 'assistant') {
  const item = document.createElement('article');
  item.className = `chatbot-message ${role}`;
  item.innerHTML = `
    <span class="chatbot-message-role">${role === 'user' ? 'You' : 'HealthBot'}</span>
    <div class="chatbot-message-body">${escapeHtml(content).replaceAll('\n', '<br>')}</div>
  `;
  elements.messages.append(item);
  elements.messages.scrollTop = elements.messages.scrollHeight;
}

function setLoading(isLoading) {
  state.loading = isLoading;
  elements.send.disabled = isLoading;
  elements.input.disabled = isLoading;
  elements.input.placeholder = isLoading
    ? 'HealthBot is preparing a reply...'
    : 'Ask a health-related question';
}

function updateStatusLabel() {
  if (!elements) {
    return;
  }

  const statusText = state.online == null
    ? 'Checking local AI service'
    : state.online
      ? 'Local AI service online'
      : 'Local AI service unavailable';

  elements.status.textContent = statusText;
  elements.status.dataset.online = state.online == null ? 'unknown' : String(state.online);
}

async function checkHealth() {
  try {
    const response = await fetch(CHATBOT_HEALTH_ENDPOINT);
    state.online = response.ok;
  } catch {
    state.online = false;
  }
  updateStatusLabel();
}

function togglePanel(forceOpen = !state.open) {
  if (state.collapsed) {
    return;
  }
  state.open = forceOpen;
  elements.panel.hidden = !forceOpen;
  elements.button.setAttribute('aria-expanded', String(forceOpen));
  if (forceOpen) {
    elements.input.focus();
    if (state.online == null) {
      checkHealth();
    }
  }
}

function updateCollapsedState() {
  elements.wrapper.classList.toggle('is-collapsed', state.collapsed);
  elements.panel.hidden = state.collapsed || !state.open;
  elements.button.hidden = state.collapsed;
  elements.toggle.setAttribute('aria-expanded', String(!state.collapsed));
  elements.toggle.setAttribute('aria-label', state.collapsed ? 'Expand HealthBot' : 'Collapse HealthBot');
  elements.toggle.innerHTML = state.collapsed
    ? '<i class="fas fa-plus"></i>'
    : '<i class="fas fa-minus"></i>';
}

function toggleCollapsed(forceCollapsed = !state.collapsed) {
  state.collapsed = forceCollapsed;
  if (state.collapsed) {
    state.open = false;
  }
  updateCollapsedState();
}

async function sendMessage() {
  const message = elements.input.value.trim();
  if (!message || state.loading) {
    return;
  }

  appendMessage(message, 'user');
  elements.input.value = '';
  setLoading(true);

  try {
    const response = await fetch(CHATBOT_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        message,
        session_id: buildSessionId()
      })
    });

    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(payload?.detail || payload?.message || 'Unable to reach the chat bot right now.');
    }

    state.online = true;
    updateStatusLabel();
    appendMessage(payload.response || 'No response returned from the chat bot.');
  } catch (error) {
    state.online = false;
    updateStatusLabel();
    showAlert(error.message || 'Unable to reach the chat bot right now.', 'danger');
  } finally {
    setLoading(false);
  }
}

function renderWidget() {
  const wrapper = document.createElement('div');
  wrapper.className = 'chatbot-widget';
  wrapper.innerHTML = `
    <button class="chatbot-dock-toggle" type="button" aria-expanded="true" aria-label="Collapse HealthBot" title="Collapse HealthBot">
      <i class="fas fa-minus"></i>
    </button>
    <button class="chatbot-launcher" type="button" aria-expanded="false" aria-controls="chatbotPanel" aria-label="Open HealthBot" title="Open HealthBot">
      <i class="fas fa-comment-medical"></i>
      <span class="chatbot-launcher-label">HealthBot</span>
    </button>
    <section class="chatbot-panel" id="chatbotPanel" hidden>
      <header class="chatbot-header">
        <div>
          <strong>HealthBot</strong>
          <div class="chatbot-subtitle">Advisory support for admin and doctor screens</div>
        </div>
        <button class="chatbot-close" type="button" aria-label="Close chat bot">
          <i class="fas fa-times"></i>
        </button>
      </header>
      <div class="chatbot-status" data-online="unknown">Checking local AI service</div>
      <div class="chatbot-messages"></div>
      <form class="chatbot-form">
        <textarea class="chatbot-input" rows="3" placeholder="Ask a health-related question"></textarea>
        <div class="chatbot-actions">
          <span class="chatbot-footnote">Advisory only. Not authoritative medical advice.</span>
          <button class="btn btn-hm-primary btn-sm chatbot-send" type="submit">Send</button>
        </div>
      </form>
    </section>
  `;

  document.body.append(wrapper);
  elements = {
    wrapper,
    toggle: wrapper.querySelector('.chatbot-dock-toggle'),
    button: wrapper.querySelector('.chatbot-launcher'),
    panel: wrapper.querySelector('.chatbot-panel'),
    close: wrapper.querySelector('.chatbot-close'),
    status: wrapper.querySelector('.chatbot-status'),
    messages: wrapper.querySelector('.chatbot-messages'),
    form: wrapper.querySelector('.chatbot-form'),
    input: wrapper.querySelector('.chatbot-input'),
    send: wrapper.querySelector('.chatbot-send')
  };

  appendMessage(`Hello ${getUserName() || 'there'}. Ask a health-related question and I will provide advisory guidance based on the local chat bot service.`);

  updateCollapsedState();
  elements.toggle.addEventListener('click', () => toggleCollapsed());
  elements.button.addEventListener('click', () => togglePanel());
  elements.close.addEventListener('click', () => togglePanel(false));
  elements.form.addEventListener('submit', (event) => {
    event.preventDefault();
    sendMessage();
  });
}

function initialize() {
  if (!document.body.classList.contains('management-page')) {
    return;
  }

  if (!requireSession()) {
    return;
  }

  const role = getUserRole();
  if (!ALLOWED_ROLES.has(role)) {
    return;
  }

  renderWidget();
}

document.addEventListener('DOMContentLoaded', initialize);
function showAlert(message, type = 'success') {
  let alertStack = document.getElementById('alertStack');
  if (!alertStack) {
    alertStack = document.createElement('div');
    alertStack.id = 'alertStack';
    alertStack.className = 'alert-stack';
    document.body.append(alertStack);
  }

  const alert = document.createElement('div');
  alert.className = `alert alert-${type} alert-dismissible fade show`;
  alert.role = 'alert';
  alert.innerHTML = `
    <strong>${type === 'danger' ? 'Error' : 'Notice'}</strong> ${message}
    <button type="button" class="btn-close" data-bs-dismiss="alert" aria-label="Close"></button>
  `;
  alertStack.prepend(alert);
  window.setTimeout(() => {
    if (!alert.isConnected) {
      return;
    }
    const alertInstance = bootstrap.Alert.getOrCreateInstance(alert);
    alertInstance.close();
  }, 4000);
}
