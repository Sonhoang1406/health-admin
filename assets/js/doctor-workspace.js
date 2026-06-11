import {
  apiRequest,
  attachLogoutHandler,
  getUserId,
  getUserName,
  requireRole,
  resolveDoctorEntityId
} from './api-client.js';
import { downloadCsv, downloadXlsx } from './export-utils.js';
import { formatDateTime, normalizeAppointment } from './management-utils.js';

const state = {
  doctorId: null,
  doctorName: '',
  appointments: [],
  searchTerm: '',
  status: 'ALL',
  loading: false
};

const dom = {};

function cacheDom() {
  dom.alertStack = document.getElementById('alertStack');
  dom.sidebarName = document.getElementById('doctorSidebarName');
  dom.sidebarStatus = document.getElementById('doctorSidebarStatus');
  dom.todayCount = document.getElementById('doctorTodayCount');
  dom.upcomingCount = document.getElementById('doctorUpcomingCount');
  dom.metaToday = document.getElementById('doctorMetaToday');
  dom.metaNext = document.getElementById('doctorMetaNext');
  dom.tableMeta = document.getElementById('doctorTableMeta');
  dom.search = document.getElementById('doctorSearch');
  dom.statusFilter = document.getElementById('doctorStatusFilter');
  dom.exportBtn = document.getElementById('doctorExportBtn');
  dom.exportCsvBtn = document.getElementById('doctorExportCsvBtn');
  dom.exportXlsxBtn = document.getElementById('doctorExportXlsxBtn');
  dom.reloadBtn = document.getElementById('doctorReloadBtn');
  dom.appointmentsBody = document.getElementById('doctorAppointmentsBody');
  dom.detailModalElement = document.getElementById('detailModal');
  dom.detailModalBody = document.getElementById('detailModalBody');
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

function setLoadingState(isLoading) {
  state.loading = isLoading;
  dom.exportBtn.disabled = isLoading;
  dom.exportCsvBtn.disabled = isLoading;
  dom.exportXlsxBtn.disabled = isLoading;
  dom.reloadBtn.disabled = isLoading;
}

function getStatusClass(status = '') {
  const normalized = String(status).toLowerCase();
  if (normalized === 'completed') return 'status-completed';
  if (normalized === 'cancelled') return 'status-cancelled';
  if (normalized === 'pending') return 'status-pending';
  return 'status-scheduled';
}

function getFilteredAppointments() {
  const searchTerm = state.searchTerm.trim().toLowerCase();

  return state.appointments.filter((appointment) => {
    const matchesStatus = state.status === 'ALL' || appointment.status === state.status;
    const matchesSearch = !searchTerm || [
      appointment.patientName,
      appointment.providerName,
      appointment.note,
      appointment.appointmentType,
      appointment.status
    ].some((field) => String(field || '').toLowerCase().includes(searchTerm));

    return matchesStatus && matchesSearch;
  }).sort((left, right) => new Date(left.scheduledAt).getTime() - new Date(right.scheduledAt).getTime());
}

function getMetrics() {
  const today = new Date().toISOString().slice(0, 10);
  const todayAppointments = state.appointments.filter((appointment) => appointment.scheduledAt?.slice(0, 10) === today);
  const upcomingAppointments = state.appointments.filter((appointment) => new Date(appointment.scheduledAt).getTime() > Date.now());
  const nextAppointment = upcomingAppointments
    .slice()
    .sort((left, right) => new Date(left.scheduledAt).getTime() - new Date(right.scheduledAt).getTime())[0];

  return {
    todayCount: todayAppointments.length,
    upcomingCount: upcomingAppointments.length,
    nextLabel: nextAppointment ? formatDateTime(nextAppointment.scheduledAt) : 'None yet'
  };
}

function renderSummary() {
  const metrics = getMetrics();
  dom.sidebarName.textContent = state.doctorName || 'Doctor';
  dom.sidebarStatus.textContent = state.loading
    ? 'Refreshing data.'
    : `${state.appointments.length} appointments in view.`;
  dom.todayCount.textContent = String(metrics.todayCount);
  dom.upcomingCount.textContent = String(metrics.upcomingCount);
  dom.metaToday.textContent = `${metrics.todayCount} appointments`;
  dom.metaNext.textContent = metrics.nextLabel;
}

function renderPrescriptionDetails(prescription) {
  if (!prescription) {
    return '<div class="empty-state-inline">No prescription available.</div>';
  }

  const details = Array.isArray(prescription.details) ? prescription.details : Array.from(prescription.details || []);
  const medicationList = details.length ? details.map((detail) => `
    <div class="detail-list-item">
      <strong>${detail.medication?.name || 'Medication'}</strong>
      <span>${[detail.dosage, detail.frequency, detail.duration].filter(Boolean).join(' • ') || 'No dosage information'}</span>
      ${detail.instructions ? `<span>${detail.instructions}</span>` : ''}
    </div>
  `).join('') : '<div class="empty-state-inline">No medications in this prescription.</div>';

  return `
    <section class="detail-section">
      <h3 class="detail-section-title">Diagnosis</h3>
      <p class="detail-section-copy">${prescription.diagnosis || 'No diagnosis available.'}</p>
    </section>
    <section class="detail-section">
      <h3 class="detail-section-title">Prescription notes</h3>
      <p class="detail-section-copy">${prescription.notes || 'No notes available.'}</p>
    </section>
    <section class="detail-section">
      <h3 class="detail-section-title">Medications</h3>
      <div class="detail-list">${medicationList}</div>
    </section>
  `;
}

function openDetailModal(appointmentId) {
  const appointment = state.appointments.find((item) => item.id === appointmentId);
  if (!appointment) {
    return;
  }

  dom.detailModalBody.innerHTML = `
    <div class="detail-grid">
      <div class="detail-summary-card">
        <span class="meta-label">Patient</span>
        <strong>${appointment.patientName}</strong>
      </div>
      <div class="detail-summary-card">
        <span class="meta-label">Time</span>
        <strong>${formatDateTime(appointment.scheduledAt)}</strong>
      </div>
      <div class="detail-summary-card">
        <span class="meta-label">Provider</span>
        <strong>${appointment.providerName}</strong>
      </div>
      <div class="detail-summary-card">
        <span class="meta-label">Status</span>
        <strong>${appointment.status}</strong>
      </div>
    </div>
    <section class="detail-section">
      <h3 class="detail-section-title">Visit notes</h3>
      <p class="detail-section-copy">${appointment.note || 'No notes available.'}</p>
    </section>
    ${renderPrescriptionDetails(appointment.raw?.prescription)}
  `;

  bootstrap.Modal.getOrCreateInstance(dom.detailModalElement).show();
}

function renderAppointments() {
  const appointments = getFilteredAppointments();
  dom.tableMeta.textContent = appointments.length
    ? `${appointments.length} matching appointments`
    : 'No matching appointments';

  if (!appointments.length) {
    dom.appointmentsBody.innerHTML = `
      <tr>
        <td colspan="5">
          <div class="empty-state-inline">No matching appointments found.</div>
        </td>
      </tr>
    `;
    return;
  }

  dom.appointmentsBody.innerHTML = appointments.map((appointment) => `
    <tr data-appointment-id="${appointment.id}">
      <td>
        <div class="table-entity">
          <strong>${appointment.patientName}</strong>
          <span>${appointment.note || 'No note'}</span>
        </div>
      </td>
      <td>${formatDateTime(appointment.scheduledAt)}</td>
      <td>${appointment.providerName}</td>
      <td>${appointment.appointmentTypeLabel}</td>
      <td><span class="status-chip ${getStatusClass(appointment.status)}">${appointment.statusLabel}</span></td>
    </tr>
  `).join('');
}

function render() {
  renderSummary();
  renderAppointments();
}

function exportAppointments(format = 'csv') {
  const items = getFilteredAppointments();
  if (!items.length) {
    showAlert('No data available to export.', 'danger');
    return;
  }

  const rows = [
    ['ID', 'Patient', 'Time', 'Provider', 'Type', 'Status', 'Note'],
    ...items.map((appointment) => [
      appointment.id,
      appointment.patientName,
      formatDateTime(appointment.scheduledAt),
      appointment.providerName,
      appointment.appointmentTypeLabel,
      appointment.statusLabel,
      appointment.note
    ])
  ];

  if (format === 'xlsx') {
    downloadXlsx('my-appointments.xlsx', rows, { sheetName: 'Appointments' });
  } else {
    downloadCsv('my-appointments.csv', rows);
  }

  showAlert(`Data exported successfully as ${format.toUpperCase()}.`);
}

async function refreshDoctorData() {
  setLoadingState(true);

  try {
    const userId = Number(getUserId());
    const [summaryPayload, appointmentsPayload] = await Promise.all([
      apiRequest(`/core/users/summary/${userId}`),
      apiRequest(`/core/appointments/doctor/${state.doctorId}`)
    ]);

    const summary = summaryPayload.data || {};
    state.doctorName = [summary.firstName, summary.lastName].filter(Boolean).join(' ').trim() || getUserName() || 'Doctor';
    state.appointments = (appointmentsPayload.data || []).map(normalizeAppointment);
    render();
  } catch (error) {
    showAlert(error.message || 'Unable to load data.', 'danger');
    renderSummary();
  } finally {
    setLoadingState(false);
    renderSummary();
  }
}

function bindEvents() {
  attachLogoutHandler();
  dom.exportCsvBtn.addEventListener('click', () => exportAppointments('csv'));
  dom.exportXlsxBtn.addEventListener('click', () => exportAppointments('xlsx'));
  dom.reloadBtn.addEventListener('click', refreshDoctorData);
  dom.search.addEventListener('input', (event) => {
    state.searchTerm = event.target.value;
    renderAppointments();
  });
  dom.statusFilter.addEventListener('change', (event) => {
    state.status = event.target.value;
    renderAppointments();
  });
  dom.appointmentsBody.addEventListener('click', (event) => {
    const row = event.target.closest('tr[data-appointment-id]');
    if (row) {
      openDetailModal(Number(row.dataset.appointmentId));
    }
  });
}

async function initialize() {
  if (!requireRole(['DOCTOR'])) {
    return;
  }

  cacheDom();
  state.doctorId = await resolveDoctorEntityId();
  if (!state.doctorId) {
    showAlert('Doctor profile could not be resolved for this account.', 'danger');
    return;
  }

  state.doctorName = getUserName();
  bindEvents();
  renderSummary();
  await refreshDoctorData();
}

document.addEventListener('DOMContentLoaded', initialize);
