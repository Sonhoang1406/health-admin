import {
  apiRequest,
  attachLogoutHandler,
  getUserId,
  getUserName,
  requireRole,
  resolveDoctorEntityId
} from './api-client.js';
import { downloadCsv, downloadXlsx } from './export-utils.js';
import { formatDateTime, getAppointmentStatusLabel, getAppointmentTypeLabel } from './management-utils.js';

const state = {
  doctorId: null,
  doctorName: '',
  schedules: [],
  searchTerm: '',
  status: 'ALL',
  startDate: '',
  endDate: '',
  loading: false
};

const dom = {};

function cacheDom() {
  dom.alertStack = document.getElementById('alertStack');
  dom.sidebarName = document.getElementById('doctorSidebarName');
  dom.sidebarStatus = document.getElementById('doctorSidebarStatus');
  dom.tableMeta = document.getElementById('scheduleTableMeta');
  dom.search = document.getElementById('scheduleSearch');
  dom.statusFilter = document.getElementById('scheduleStatusFilter');
  dom.startDate = document.getElementById('scheduleStartDate');
  dom.endDate = document.getElementById('scheduleEndDate');
  dom.resetDateBtn = document.getElementById('scheduleDateResetBtn');
  dom.exportBtn = document.getElementById('scheduleExportBtn');
  dom.exportCsvBtn = document.getElementById('scheduleExportCsvBtn');
  dom.exportXlsxBtn = document.getElementById('scheduleExportXlsxBtn');
  dom.reloadBtn = document.getElementById('scheduleReloadBtn');
  dom.tableBody = document.getElementById('scheduleTableBody');
}

function toDateInputValue(dateValue) {
  const parsedDate = dateValue ? new Date(dateValue) : new Date();
  if (Number.isNaN(parsedDate.getTime())) {
    return '';
  }

  return new Date(parsedDate.getTime() - (parsedDate.getTimezoneOffset() * 60_000)).toISOString().slice(0, 10);
}

function setDefaultDateRange() {
  const today = new Date();
  state.startDate = toDateInputValue(new Date(today.getFullYear(), today.getMonth(), 1));
  state.endDate = toDateInputValue(new Date(today.getFullYear(), today.getMonth() + 1, 0));
  dom.startDate.value = state.startDate;
  dom.endDate.value = state.endDate;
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

function normalizeScheduleItem(rawSchedule = {}) {
  const examinationType = rawSchedule.examinationType || rawSchedule.examination_type || '';
  const appointmentStatus = rawSchedule.appointmentStatus || rawSchedule.appointment_status || 'PENDING';
  return {
    id: rawSchedule.id,
    startTime: rawSchedule.startTime || rawSchedule.start_time || '',
    patientName: rawSchedule.patientName || rawSchedule.patient_name || 'No patient assigned',
    examinationType,
    examinationTypeLabel: getAppointmentTypeLabel(examinationType),
    appointmentStatus,
    appointmentStatusLabel: getAppointmentStatusLabel(appointmentStatus),
    note: rawSchedule.note || ''
  };
}

function getStatusClass(status = '') {
  const normalized = String(status).toLowerCase();
  if (normalized === 'completed') return 'status-completed';
  if (normalized === 'cancelled') return 'status-cancelled';
  if (normalized === 'pending') return 'status-pending';
  return 'status-scheduled';
}

function getFilteredSchedules() {
  const searchTerm = state.searchTerm.trim().toLowerCase();
  return state.schedules.filter((item) => {
    const matchesStatus = state.status === 'ALL' || item.appointmentStatus === state.status;
    const itemDate = item.startTime ? item.startTime.slice(0, 10) : '';
    const matchesStartDate = !state.startDate || (itemDate && itemDate >= state.startDate);
    const matchesEndDate = !state.endDate || (itemDate && itemDate <= state.endDate);
    const matchesSearch = !searchTerm || [
      item.patientName,
      item.note,
      item.examinationType
    ].some((field) => String(field || '').toLowerCase().includes(searchTerm));
    return matchesStatus && matchesStartDate && matchesEndDate && matchesSearch;
  }).sort((left, right) => new Date(left.startTime).getTime() - new Date(right.startTime).getTime());
}

function render() {
  const items = getFilteredSchedules();
  dom.sidebarName.textContent = state.doctorName || 'Doctor';
  dom.sidebarStatus.textContent = state.loading
    ? 'Refreshing data.'
    : `${items.length} shifts in view.`;
  dom.tableMeta.textContent = items.length ? `${items.length} matching shifts` : 'No matching shifts';

  if (!items.length) {
    dom.tableBody.innerHTML = `
      <tr>
        <td colspan="5"><div class="empty-state-inline">No matching shifts found.</div></td>
      </tr>
    `;
    return;
  }

  dom.tableBody.innerHTML = items.map((item) => `
    <tr>
      <td>${formatDateTime(item.startTime)}</td>
      <td>${item.patientName}</td>
      <td>${item.examinationTypeLabel}</td>
      <td><span class="status-chip ${getStatusClass(item.appointmentStatus)}">${item.appointmentStatusLabel}</span></td>
      <td>${item.note || 'No note'}</td>
    </tr>
  `).join('');
}

function exportSchedules(format = 'csv') {
  const items = getFilteredSchedules();
  if (!items.length) {
    showAlert('No data available to export.', 'danger');
    return;
  }

  const rows = [
    ['ID', 'Time', 'Patient', 'Type', 'Status', 'Note'],
    ...items.map((item) => [
      item.id,
      formatDateTime(item.startTime),
      item.patientName,
      item.examinationTypeLabel,
      item.appointmentStatusLabel,
      item.note
    ])
  ];

  if (format === 'xlsx') {
    downloadXlsx('doctor-schedule.xlsx', rows, { sheetName: 'Schedule' });
  } else {
    downloadCsv('doctor-schedule.csv', rows);
  }

  showAlert(`Data exported successfully as ${format.toUpperCase()}.`);
}

async function refreshData() {
  setLoadingState(true);

  try {
    const userId = Number(getUserId());
    const [summaryPayload, schedulePayload] = await Promise.all([
      apiRequest(`/core/users/summary/${userId}`),
      apiRequest(`/core/schedule/doctor/${state.doctorId}`)
    ]);

    const summary = summaryPayload.data || {};
    state.doctorName = [summary.firstName, summary.lastName].filter(Boolean).join(' ').trim() || getUserName() || 'Doctor';
    state.schedules = (schedulePayload.data || []).map(normalizeScheduleItem);
    render();
  } catch (error) {
    showAlert(error.message || 'Unable to load data.', 'danger');
    render();
  } finally {
    setLoadingState(false);
    render();
  }
}

function bindEvents() {
  attachLogoutHandler();
  dom.exportCsvBtn.addEventListener('click', () => exportSchedules('csv'));
  dom.exportXlsxBtn.addEventListener('click', () => exportSchedules('xlsx'));
  dom.reloadBtn.addEventListener('click', refreshData);
  dom.search.addEventListener('input', (event) => {
    state.searchTerm = event.target.value;
    render();
  });
  dom.statusFilter.addEventListener('change', (event) => {
    state.status = event.target.value;
    render();
  });
  dom.startDate.addEventListener('change', (event) => {
    state.startDate = event.target.value;
    if (state.endDate && state.startDate && state.endDate < state.startDate) {
      state.endDate = state.startDate;
      dom.endDate.value = state.endDate;
    }
    render();
  });
  dom.endDate.addEventListener('change', (event) => {
    state.endDate = event.target.value;
    if (state.startDate && state.endDate && state.endDate < state.startDate) {
      showAlert('The end date must be on or after the start date.', 'danger');
      state.endDate = state.startDate;
      dom.endDate.value = state.endDate;
    }
    render();
  });
  dom.resetDateBtn.addEventListener('click', () => {
    state.startDate = '';
    state.endDate = '';
    dom.startDate.value = '';
    dom.endDate.value = '';
    render();
  });
}

async function initialize() {
  if (!requireRole(['DOCTOR'])) {
    return;
  }

  cacheDom();
  setDefaultDateRange();
  state.doctorId = await resolveDoctorEntityId();
  if (!state.doctorId) {
    showAlert('Doctor profile could not be resolved for this account.', 'danger');
    return;
  }

  state.doctorName = getUserName();
  bindEvents();
  render();
  await refreshData();
}

document.addEventListener('DOMContentLoaded', initialize);
