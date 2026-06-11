import {
  attachLogoutHandler,
  getUserId,
  getUserName,
  getUserRole,
  requireRole
} from './api-client.js';

const CHATBOT_ENDPOINT = '/proxy/health-ai/chat-bot/';
const CHATBOT_HEALTH_ENDPOINT = '/proxy/health-ai/chat-bot/health';

const state = {
  role: '',
  loading: false,
  online: null,
  suggestions: [
    'What symptoms should make a fever concerning?',
    'What questions should I ask before taking antibiotics?',
    'What are common signs of dehydration?',
    'What should I monitor after a telemedicine consultation?'
  ]
};

const dom = {};

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function buildSessionId() {
  const role = state.role || 'user';
  const userId = getUserId() || 'guest';
  return `admin-web-${role.toLowerCase()}-${userId}`;
}

function cacheDom() {
  dom.sidebar = document.getElementById('chatbotSidebar');
  dom.alertStack = document.getElementById('alertStack');
  dom.status = document.getElementById('chatbotPageStatus');
  dom.messages = document.getElementById('chatbotPageMessages');
  dom.suggestions = document.getElementById('chatbotPageSuggestions');
  dom.form = document.getElementById('chatbotPageForm');
  dom.input = document.getElementById('chatbotPageInput');
  dom.send = document.getElementById('chatbotPageSend');
  dom.healthBtn = document.getElementById('chatbotHealthBtn');
}

function showAlert(message, type = 'success') {
  const alert = document.createElement('div');
  alert.className = `alert alert-${type} alert-dismissible fade show`;
  alert.role = 'alert';
  alert.innerHTML = `
    <strong>${type === 'danger' ? 'Error' : 'Notice'}</strong> ${message}
    <button type="button" class="btn-close" data-bs-dismiss="alert" aria-label="Close"></button>
  `;
  dom.alertStack.prepend(alert);
  window.setTimeout(() => {
    if (!alert.isConnected) {
      return;
    }
    const alertInstance = bootstrap.Alert.getOrCreateInstance(alert);
    alertInstance.close();
  }, 4000);
}

function renderSidebar() {
  if (state.role === 'DOCTOR') {
    dom.sidebar.classList.add('doctor-sidebar');
    dom.sidebar.innerHTML = `
      <div class="d-flex align-items-center gap-3">
        <div class="brand-mark"><i class="fas fa-stethoscope"></i></div>
        <div>
          <div class="brand-title">HealthHub Doctor</div>
          <div class="brand-subtitle">Clinical workspace</div>
        </div>
      </div>

      <div class="sidebar-block">
        <span class="sidebar-caption">Work</span>
        <a class="sidebar-link" href="doctor-workspace.html"><span><i class="fas fa-calendar-check"></i>Appointments</span></a>
        <a class="sidebar-link" href="doctor-schedule.html"><span><i class="fas fa-clock"></i>Schedule</span></a>
        <a class="sidebar-link" href="doctor-medications.html"><span><i class="fas fa-capsules"></i>Medications</span></a>
      </div>

      <div class="sidebar-block">
        <span class="sidebar-caption">AI</span>
        <a class="sidebar-link active" href="medical-chatbot.html"><span><i class="fas fa-comment-medical"></i>Medical Chatbot</span></a>
        <a class="sidebar-link" href="doctor-prescription-ai.html"><span><i class="fas fa-robot"></i>Prescription AI</span></a>
        <a class="sidebar-link" href="doctor-xray.html"><span><i class="fas fa-x-ray"></i>X-ray</span></a>
      </div>

      <div class="sidebar-block">
        <span class="sidebar-caption">Other</span>
        <a class="sidebar-link" href="login.html" data-logout><span><i class="fas fa-sign-out-alt"></i>Log out</span></a>
      </div>

      <div class="sidebar-summary">
        <strong>${escapeHtml(getUserName() || 'Doctor')}</strong>
        <div class="helper-text">Dedicated health chat workspace.</div>
      </div>
    `;
    return;
  }

  dom.sidebar.innerHTML = `
    <div class="d-flex align-items-center gap-3">
      <div class="brand-mark">
        <i class="fas fa-heartbeat"></i>
      </div>
      <div>
        <div class="brand-title">HealthHub Admin</div>
        <div class="brand-subtitle">Care operations control center</div>
      </div>
    </div>

    <div class="sidebar-block">
      <span class="sidebar-caption">Overview</span>
      <a class="sidebar-link" href="dashboard.html">
        <span><i class="fas fa-chart-line"></i>Dashboard</span>
      </a>
    </div>

    <div class="sidebar-block">
      <span class="sidebar-caption">Detail screens</span>
      <a class="sidebar-link" href="doctors.html"><span><i class="fas fa-user-md"></i>Doctors</span></a>
      <a class="sidebar-link" href="patients.html"><span><i class="fas fa-user-injured"></i>Patients</span></a>
      <a class="sidebar-link" href="appointment.html"><span><i class="fas fa-calendar-check"></i>Appointments</span></a>
      <a class="sidebar-link" href="articles.html"><span><i class="fas fa-newspaper"></i>Articles</span></a>
      <a class="sidebar-link" href="medications.html"><span><i class="fas fa-pills"></i>Medications</span></a>
    </div>

    <div class="sidebar-block">
      <span class="sidebar-caption">AI</span>
      <a class="sidebar-link active" href="medical-chatbot.html">
        <span><i class="fas fa-comment-medical"></i>Medical Chatbot</span>
      </a>
    </div>

    <div class="sidebar-block">
      <span class="sidebar-caption">Other</span>
      <a class="sidebar-link" href="login.html" data-logout>
        <span><i class="fas fa-sign-out-alt"></i>Log out</span>
      </a>
    </div>

    <div class="sidebar-summary">
      <strong>${escapeHtml(getUserName() || 'Admin')}</strong>
      <div class="helper-text">Dedicated health chat workspace.</div>
    </div>
  `;
}

function appendMessage(content, role = 'assistant') {
  const row = document.createElement('article');
  row.className = `chatbot-page-row ${role}`;
  row.innerHTML = `
    <div class="chatbot-page-row-inner">
      <div class="chatbot-page-badge">${role === 'user' ? 'You' : 'HealthBot'}</div>
      <div class="chatbot-page-bubble">${escapeHtml(content).replaceAll('\n', '<br>')}</div>
    </div>
  `;
  dom.messages.append(row);
  dom.messages.scrollTop = dom.messages.scrollHeight;
}

function autoResizeInput() {
  dom.input.style.height = 'auto';
  dom.input.style.height = `${Math.min(dom.input.scrollHeight, 220)}px`;
}

function updateSendState() {
  dom.send.disabled = state.loading || !dom.input.value.trim();
}

function setLoading(isLoading) {
  state.loading = isLoading;
  dom.input.disabled = isLoading;
  dom.healthBtn.disabled = isLoading;
  updateSendState();
}

function updateStatusLabel() {
  const statusText = state.online == null
    ? 'Checking local AI service'
    : state.online
      ? 'Local AI service online'
      : 'Local AI service unavailable';

  dom.status.textContent = statusText;
  dom.status.dataset.online = state.online == null ? 'unknown' : String(state.online);
}

function renderSuggestions() {
  dom.suggestions.innerHTML = state.suggestions.map((suggestion) => `
    <button class="chatbot-suggestion-chip" type="button" data-suggestion="${escapeHtml(suggestion)}">
      ${escapeHtml(suggestion)}
    </button>
  `).join('');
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

async function sendMessage() {
  const message = dom.input.value.trim();
  if (!message || state.loading) {
    return;
  }

  appendMessage(message, 'user');
  dom.input.value = '';
  autoResizeInput();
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

function initialize() {
  state.role = getUserRole();
  if (!requireRole(['DOCTOR'])) {
    return;
  }

  cacheDom();
  renderSidebar();
  attachLogoutHandler();
  renderSuggestions();
  updateStatusLabel();
  checkHealth();

  appendMessage(`Hello ${getUserName() || 'there'}. Ask a health-related question and I will provide advisory guidance based on the local chat bot service.`);

  dom.healthBtn.addEventListener('click', checkHealth);
  dom.suggestions.addEventListener('click', (event) => {
    const button = event.target.closest('[data-suggestion]');
    if (!button || state.loading) {
      return;
    }
    dom.input.value = button.dataset.suggestion || '';
    autoResizeInput();
    updateSendState();
    dom.input.focus();
  });
  dom.input.addEventListener('input', () => {
    autoResizeInput();
    updateSendState();
  });
  dom.input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      if (dom.input.value.trim() && !state.loading) {
        sendMessage();
      }
    }
  });
  dom.form.addEventListener('submit', (event) => {
    event.preventDefault();
    sendMessage();
  });

  autoResizeInput();
  updateSendState();
}

document.addEventListener('DOMContentLoaded', initialize);
