import { apiRequest, attachLogoutHandler, requireRole } from './api-client.js';
import {
  computeOverview,
  normalizeArticle,
  normalizeAppointment,
  normalizeDoctor,
  normalizeMedication,
  normalizePatient
} from './management-utils.js';

const dom = {};

function cacheDom() {
  dom.summaryGrid = document.getElementById('summaryGrid');
  dom.dashboardStatus = document.getElementById('dashboardStatus');
  dom.dashboardSyncTime = document.getElementById('dashboardSyncTime');
  dom.dashboardSystemStatus = document.getElementById('dashboardSystemStatus');
  dom.dashboardSyncLabel = document.getElementById('dashboardSyncLabel');
  dom.alertStack = document.getElementById('alertStack');
}

function formatSyncTime(dateValue) {
  return new Intl.DateTimeFormat('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    day: '2-digit',
    month: '2-digit'
  }).format(dateValue);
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

function renderSummary(overview) {
  dom.summaryGrid.innerHTML = `
    <article class="metric-card">
      <span class="metric-label">Doctors</span>
      <div class="metric-value">${overview.doctorCount}</div>
      <p class="metric-copy">Total doctor profiles.</p>
    </article>
    <article class="metric-card">
      <span class="metric-label">Patients</span>
      <div class="metric-value">${overview.patientCount}</div>
      <p class="metric-copy">${overview.activePatientCount} active accounts.</p>
    </article>
    <article class="metric-card">
      <span class="metric-label">Appointments</span>
      <div class="metric-value">${overview.appointmentCount}</div>
      <p class="metric-copy">${overview.scheduledTodayCount} appointments scheduled today.</p>
    </article>
    <article class="metric-card">
      <span class="metric-label">Articles</span>
      <div class="metric-value">${overview.articleCount}</div>
      <p class="metric-copy">Published content currently in the system.</p>
    </article>
    <article class="metric-card">
      <span class="metric-label">Completed</span>
      <div class="metric-value">${overview.completionRate}%</div>
      <p class="metric-copy">Appointment completion rate.</p>
    </article>
  `;
}

async function fetchDashboardData() {
  const [articlesPayload, doctorsPayload, patientsPayload, appointmentsPayload] = await Promise.all([
    apiRequest('/core/articles/get-all'),
    apiRequest('/core/users/doctors'),
    apiRequest('/core/users/patients'),
    apiRequest('/core/appointments/all')
  ]);

  return {
    articles: (articlesPayload.data || []).map(normalizeArticle),
    doctors: (doctorsPayload.data || []).map(normalizeDoctor),
    patients: (patientsPayload.data || []).map(normalizePatient),
    appointments: (appointmentsPayload.data || []).map(normalizeAppointment)
  };
}

async function initialize() {
  if (!requireRole(['ADMIN'])) {
    return;
  }

  cacheDom();
  attachLogoutHandler();
  dom.dashboardSystemStatus.textContent = 'Loading';
  dom.dashboardStatus.textContent = 'Loading overview data.';

  try {
    const snapshot = await fetchDashboardData();
    const overview = computeOverview(snapshot);
    const now = new Date();

    renderSummary(overview);
    dom.dashboardSystemStatus.textContent = 'Ready';
    dom.dashboardStatus.textContent = 'Choose an area to manage.';
    dom.dashboardSyncTime.textContent = new Intl.DateTimeFormat('en-US', {
      hour: '2-digit',
      minute: '2-digit'
    }).format(now);
    dom.dashboardSyncLabel.textContent = formatSyncTime(now);
  } catch (error) {
    dom.dashboardSystemStatus.textContent = 'Error';
    dom.dashboardStatus.textContent = 'Unable to load overview data.';
    showAlert(error.message || 'Unable to load the dashboard.', 'danger');
  }
}

document.addEventListener('DOMContentLoaded', initialize);
