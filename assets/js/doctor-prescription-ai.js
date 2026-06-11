import { apiRequest, attachLogoutHandler, getUserName, requireRole } from './api-client.js';
import { normalizeMedication } from './management-utils.js';

const PRESCRIPTION_AI_ENDPOINT = '/proxy/openai/chat/';
const state = {
  medications: [],
  selectedMedicines: []
};

const dom = {};

function cacheDom() {
  dom.sidebar = document.getElementById('aiWorkspaceSidebar');
  dom.alertStack = document.getElementById('alertStack');
  dom.form = document.getElementById('prescriptionAiForm');
  dom.select = document.getElementById('prescriptionMedicationSelect');
  dom.addButton = document.getElementById('prescriptionAddMedicineBtn');
  dom.selectedMedicines = document.getElementById('prescriptionSelectedMedicines');
  dom.input = document.getElementById('prescriptionMedicines');
  dom.result = document.getElementById('prescriptionAiResult');
  dom.submit = document.getElementById('prescriptionAiSubmit');
  dom.placeholder = document.getElementById('prescriptionAiPlaceholder');
  dom.selectionCount = document.getElementById('prescriptionSelectionCount');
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
      <a class="sidebar-link" href="medical-chatbot.html"><span><i class="fas fa-comment-medical"></i>Medical Chatbot</span></a>
      <a class="sidebar-link active" href="doctor-prescription-ai.html"><span><i class="fas fa-robot"></i>Prescription AI</span></a>
      <a class="sidebar-link" href="doctor-xray.html"><span><i class="fas fa-x-ray"></i>X-ray</span></a>
    </div>

    <div class="sidebar-block">
      <span class="sidebar-caption">Other</span>
      <a class="sidebar-link" href="login.html" data-logout><span><i class="fas fa-sign-out-alt"></i>Log out</span></a>
    </div>

    <div class="sidebar-summary">
      <strong>${getUserName() || 'Doctor'}</strong>
      <div class="helper-text">Medication interaction review workspace.</div>
    </div>
  `;
}

function updateSelectionCount() {
  const count = state.selectedMedicines.length;
  dom.selectionCount.textContent = count === 1 ? '1 medicine selected' : `${count} medicines selected`;
}

async function parseJsonResponse(response) {
  const rawText = await response.text();
  if (!rawText.trim()) {
    return {};
  }

  try {
    return JSON.parse(rawText);
  } catch (error) {
    throw new Error(`Unexpected AI response: ${rawText.slice(0, 160)}`);
  }
}

function renderRiskList(risks = []) {
  dom.placeholder.hidden = true;
  if (!risks.length) {
    dom.result.innerHTML = '<div class="empty-state-inline">No notable risks detected.</div>';
    return;
  }

  dom.result.innerHTML = risks.map((risk) => `
    <article class="doctor-ai-result-card">
      <strong>${risk.name || 'Risk'}</strong>
      <span>${Array.isArray(risk.medicines) ? risk.medicines.join(', ') : ''}</span>
      <p>${risk.risk || 'No description available.'}</p>
      <p>${risk.recommendation || 'No recommendation available.'}</p>
    </article>
  `).join('');
}

function syncMedicinePreview() {
  dom.input.value = state.selectedMedicines.join('\n');
  updateSelectionCount();
}

function renderMedicationOptions() {
  const selectedNames = new Set(state.selectedMedicines);
  const availableOptions = state.medications.filter((medication) => !selectedNames.has(medication.name));

  dom.select.innerHTML = `
    <option value="">Select a medicine</option>
    ${availableOptions.map((medication) => `
      <option value="${medication.name}">${medication.name}</option>
    `).join('')}
  `;

  dom.addButton.disabled = !availableOptions.length;
}

function renderSelectedMedicines() {
  if (!state.selectedMedicines.length) {
    dom.selectedMedicines.innerHTML = '<div class="empty-state-inline">No medicines selected yet.</div>';
    syncMedicinePreview();
    renderMedicationOptions();
    return;
  }

  dom.selectedMedicines.innerHTML = state.selectedMedicines.map((medicine) => `
    <button class="doctor-selected-chip" type="button" data-medicine="${medicine}">
      <span>${medicine}</span>
      <i class="fas fa-times"></i>
    </button>
  `).join('');

  syncMedicinePreview();
  renderMedicationOptions();
}

function addSelectedMedicine() {
  const selectedValue = dom.select.value.trim();
  if (!selectedValue) {
    showAlert('Select a medicine before adding it.', 'danger');
    return;
  }

  if (!state.selectedMedicines.includes(selectedValue)) {
    state.selectedMedicines.push(selectedValue);
  }

  renderSelectedMedicines();
}

function removeSelectedMedicine(name) {
  state.selectedMedicines = state.selectedMedicines.filter((medicine) => medicine !== name);
  renderSelectedMedicines();
}

async function loadMedications() {
  dom.select.disabled = true;
  dom.addButton.disabled = true;

  try {
    const payload = await apiRequest('/core/appointments/medication/all');
    state.medications = (payload.data || [])
      .map(normalizeMedication)
      .filter((medication) => medication.name)
      .sort((left, right) => left.name.localeCompare(right.name));
    renderSelectedMedicines();
  } catch (error) {
    state.medications = [];
    dom.selectedMedicines.innerHTML = `<div class="empty-state-inline">${error.message || 'Unable to load medicines.'}</div>`;
    showAlert(error.message || 'Unable to load medicines.', 'danger');
  } finally {
    dom.select.disabled = false;
    renderMedicationOptions();
  }
}

async function handleSubmit(event) {
  event.preventDefault();
  const medicines = state.selectedMedicines.slice();

  if (!medicines.length) {
    dom.result.innerHTML = '<div class="empty-state-inline">Select at least one medicine.</div>';
    return;
  }

  dom.submit.disabled = true;
  dom.result.innerHTML = '<div class="empty-state-inline">Analyzing.</div>';

  try {
    const response = await fetch(PRESCRIPTION_AI_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ medicines })
    });

    const payload = await parseJsonResponse(response);
    if (!response.ok) {
      throw new Error(payload?.detail || payload?.message || 'Unable to analyze right now.');
    }

    renderRiskList(payload.risks || []);
  } catch (error) {
    dom.result.innerHTML = `<div class="empty-state-inline">${error.message || 'Unable to analyze right now.'}</div>`;
    showAlert(error.message || 'Unable to analyze right now.', 'danger');
  } finally {
    dom.submit.disabled = false;
  }
}

function initialize() {
  if (!requireRole(['DOCTOR'])) {
    return;
  }

  cacheDom();
  renderSidebar();
  attachLogoutHandler();
  renderSelectedMedicines();
  loadMedications();
  dom.addButton.addEventListener('click', addSelectedMedicine);
  dom.selectedMedicines.addEventListener('click', (event) => {
    const button = event.target.closest('[data-medicine]');
    if (!button) {
      return;
    }
    removeSelectedMedicine(button.dataset.medicine);
  });
  dom.form.addEventListener('submit', handleSubmit);
}

document.addEventListener('DOMContentLoaded', initialize);
