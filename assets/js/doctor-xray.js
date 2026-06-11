import { attachLogoutHandler, getUserName, requireRole } from './api-client.js';

const XRAY_AI_ENDPOINT = 'https://son.ndwcdy.me/api/v1/xray/analyze';

const dom = {};

function cacheDom() {
  dom.sidebar = document.getElementById('aiWorkspaceSidebar');
  dom.alertStack = document.getElementById('alertStack');
  dom.form = document.getElementById('xrayAiForm');
  dom.input = document.getElementById('xrayImageInput');
  dom.result = document.getElementById('xrayAiResult');
  dom.submit = document.getElementById('xrayAiSubmit');
  dom.placeholder = document.getElementById('xrayAiPlaceholder');
  dom.previewImage = document.getElementById('xrayPreviewImage');
  dom.previewEmpty = document.getElementById('xrayPreviewEmpty');
  dom.selectedFile = document.getElementById('xraySelectedFile');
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
      <a class="sidebar-link" href="doctor-prescription-ai.html"><span><i class="fas fa-robot"></i>Prescription AI</span></a>
      <a class="sidebar-link active" href="doctor-xray.html"><span><i class="fas fa-x-ray"></i>X-ray</span></a>
    </div>

    <div class="sidebar-block">
      <span class="sidebar-caption">Other</span>
      <a class="sidebar-link" href="login.html" data-logout><span><i class="fas fa-sign-out-alt"></i>Log out</span></a>
    </div>

    <div class="sidebar-summary">
      <strong>${getUserName() || 'Doctor'}</strong>
      <div class="helper-text">Image analysis workspace for X-ray review.</div>
    </div>
  `;
}

function updateSelectedFileLabel(file) {
  dom.selectedFile.textContent = file?.name || 'No image selected';
}

function updatePreview() {
  const file = dom.input.files?.[0];
  updateSelectedFileLabel(file);

  if (!file) {
    dom.previewImage.hidden = true;
    dom.previewImage.removeAttribute('src');
    dom.previewEmpty.hidden = false;
    return;
  }

  const objectUrl = URL.createObjectURL(file);
  dom.previewImage.src = objectUrl;
  dom.previewImage.hidden = false;
  dom.previewEmpty.hidden = true;
  dom.previewImage.onload = () => URL.revokeObjectURL(objectUrl);
}

async function handleSubmit(event) {
  event.preventDefault();
  const file = dom.input.files?.[0];

  if (!file) {
    dom.result.innerHTML = '<div class="empty-state-inline">Choose an image first.</div>';
    return;
  }

  dom.submit.disabled = true;
  dom.placeholder.hidden = true;
  dom.result.innerHTML = '<div class="empty-state-inline">Analyzing image.</div>';

  try {
    const formData = new FormData();
    formData.append('file', file);

    const response = await fetch(XRAY_AI_ENDPOINT, {
      method: 'POST',
      body: formData
    });

    const payload = await response.json();
    if (!response.ok) {
      throw new Error(payload?.detail || payload?.message || 'Unable to analyze the image.');
    }

    dom.result.innerHTML = `
      <article class="doctor-ai-result-card">
        <strong>Result</strong>
        <p>${payload.analysis || 'No analysis content returned.'}</p>
      </article>
    `;
  } catch (error) {
    dom.result.innerHTML = `<div class="empty-state-inline">${error.message || 'Unable to analyze the image.'}</div>`;
    showAlert(error.message || 'Unable to analyze the image.', 'danger');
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
  updateSelectedFileLabel();
  dom.input.addEventListener('change', updatePreview);
  dom.form.addEventListener('submit', handleSubmit);
}

document.addEventListener('DOMContentLoaded', initialize);
