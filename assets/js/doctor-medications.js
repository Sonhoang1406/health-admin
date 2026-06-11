import {
  apiRequest,
  attachLogoutHandler,
  getUserName,
  requireRole
} from './api-client.js';
import { downloadCsv, downloadXlsx } from './export-utils.js';
import {
  buildMedicationPayload,
  filterMedications,
  formatDate,
  normalizeMedication
} from './management-utils.js';

const state = {
  doctorName: '',
  medications: [],
  searchTerm: '',
  status: 'ALL',
  loading: false,
  modalMode: 'create',
  selectedMedicationId: null
};

const dom = {};

function cacheDom() {
  dom.alertStack = document.getElementById('alertStack');
  dom.sidebarName = document.getElementById('doctorSidebarName');
  dom.sidebarStatus = document.getElementById('doctorSidebarStatus');
  dom.tableMeta = document.getElementById('medicationTableMeta');
  dom.search = document.getElementById('medicationSearch');
  dom.statusFilter = document.getElementById('medicationStatusFilter');
  dom.createBtn = document.getElementById('medicationCreateBtn');
  dom.exportBtn = document.getElementById('medicationExportBtn');
  dom.exportCsvBtn = document.getElementById('medicationExportCsvBtn');
  dom.exportXlsxBtn = document.getElementById('medicationExportXlsxBtn');
  dom.reloadBtn = document.getElementById('medicationReloadBtn');
  dom.tableBody = document.getElementById('medicationTableBody');
  dom.detailModalElement = document.getElementById('medicationDetailModal');
  dom.detailBody = document.getElementById('medicationDetailBody');
  dom.formModalElement = document.getElementById('medicationFormModal');
  dom.formLabel = document.getElementById('medicationFormLabel');
  dom.form = document.getElementById('medicationForm');
  dom.submitBtn = document.getElementById('medicationSubmitBtn');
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
  dom.createBtn.disabled = isLoading;
  dom.exportBtn.disabled = isLoading;
  dom.exportCsvBtn.disabled = isLoading;
  dom.exportXlsxBtn.disabled = isLoading;
  dom.reloadBtn.disabled = isLoading;
  dom.submitBtn.disabled = isLoading;
}

function getStatusClass(status = '') {
  const normalized = String(status).toLowerCase();
  if (normalized === 'expired') return 'status-expired';
  if (normalized === 'expiring_soon') return 'status-expiring_soon';
  return 'status-available';
}

function getFilteredItems() {
  return filterMedications(state.medications, {
    searchTerm: state.searchTerm,
    status: state.status
  }).sort((left, right) => left.id - right.id);
}

function renderDetailModal(medicationId) {
  const medication = state.medications.find((item) => item.id === medicationId);
  if (!medication) {
    return;
  }

  dom.detailBody.innerHTML = `
    <div class="detail-grid">
      <div class="detail-summary-card">
        <span class="meta-label">Medication</span>
        <strong>${medication.name}</strong>
      </div>
      <div class="detail-summary-card">
        <span class="meta-label">Catalog ID</span>
        <strong>#${medication.id}</strong>
      </div>
      <div class="detail-summary-card">
        <span class="meta-label">Manufacturing date</span>
        <strong>${formatDate(medication.mfgDate)}</strong>
      </div>
      <div class="detail-summary-card">
        <span class="meta-label">Expiry date</span>
        <strong>${formatDate(medication.expDate)}</strong>
      </div>
    </div>
    <section class="detail-section">
      <h3 class="detail-section-title">Status</h3>
      <p class="detail-section-copy"><span class="status-chip ${getStatusClass(medication.inventoryStatus)}">${medication.inventoryStatus}</span></p>
    </section>
    <section class="detail-section">
      <h3 class="detail-section-title">Description</h3>
      <p class="detail-section-copy">${medication.description || 'No description available.'}</p>
    </section>
    <section class="detail-section">
      <h3 class="detail-section-title">Image URL</h3>
      <p class="detail-section-copy">${medication.imageUrl || 'No image URL provided.'}</p>
    </section>
  `;

  bootstrap.Modal.getOrCreateInstance(dom.detailModalElement).show();
}

function openFormModal(mode, medicationId = null) {
  state.modalMode = mode;
  state.selectedMedicationId = medicationId;

  const isEdit = mode === 'edit';
  const medication = state.medications.find((item) => item.id === medicationId) || null;
  dom.form.reset();
  dom.form.dataset.medicationId = medicationId || '';
  dom.formLabel.textContent = isEdit ? 'Update medication' : 'Create medication';
  dom.submitBtn.textContent = isEdit ? 'Save changes' : 'Create';
  dom.form.elements.medicationTemplate.innerHTML = `
    <option value="">Create a generated medication draft</option>
    ${state.medications.map((item) => `<option value="${item.id}" ${item.id === medicationId ? 'selected' : ''}>${item.name}</option>`).join('')}
  `;

  dom.form.elements.name.value = medication?.name || `Medication draft ${Date.now().toString().slice(-4)}`;
  dom.form.elements.imageUrl.value = medication?.imageUrl || '';
  dom.form.elements.mfgDate.value = medication?.mfgDate ? medication.mfgDate.slice(0, 10) : '';
  dom.form.elements.expDate.value = medication?.expDate ? medication.expDate.slice(0, 10) : '';
  dom.form.elements.description.value = medication?.description || 'Medication entry prepared for catalog review.';
  syncMedicationTemplate();

  bootstrap.Modal.getOrCreateInstance(dom.formModalElement).show();
}

function syncMedicationTemplate() {
  const selectedId = Number(dom.form.elements.medicationTemplate.value || 0);
  const medication = state.medications.find((item) => item.id === selectedId);

  if (!medication) {
    if (!dom.form.elements.name.value) {
      dom.form.elements.name.value = `Medication draft ${Date.now().toString().slice(-4)}`;
    }
    if (!dom.form.elements.description.value) {
      dom.form.elements.description.value = 'Medication entry prepared for catalog review.';
    }
    return;
  }

  dom.form.elements.name.value = state.modalMode === 'edit' ? medication.name : `${medication.name} copy`;
  dom.form.elements.imageUrl.value = medication.imageUrl || '';
  dom.form.elements.description.value = medication.description || 'Medication copied from an existing catalog entry.';
  if (!dom.form.elements.mfgDate.value) {
    dom.form.elements.mfgDate.value = medication.mfgDate ? medication.mfgDate.slice(0, 10) : '';
  }
  if (!dom.form.elements.expDate.value) {
    dom.form.elements.expDate.value = medication.expDate ? medication.expDate.slice(0, 10) : '';
  }
}

function render() {
  dom.sidebarName.textContent = state.doctorName || 'Doctor';
  dom.sidebarStatus.textContent = state.loading
    ? 'Refreshing medication catalog.'
    : `${state.medications.length} medications available.`;

  const items = getFilteredItems();
  dom.tableMeta.textContent = items.length ? `${items.length} matching medications` : 'No matching medications';

  if (!items.length) {
    dom.tableBody.innerHTML = `
      <tr>
        <td colspan="6"><div class="empty-state-inline">No matching medications found.</div></td>
      </tr>
    `;
    return;
  }

  dom.tableBody.innerHTML = items.map((medication) => `
    <tr data-medication-id="${medication.id}">
      <td>
        <div class="d-flex align-items-center gap-3">
          <span class="avatar-badge"><i class="fas fa-capsules"></i></span>
          <div class="entity-title">
            <span class="entity-name">${medication.name}</span>
            <span class="entity-meta">#${medication.id}</span>
          </div>
        </div>
      </td>
      <td>
        <div class="entity-title">
          <span class="entity-name">${medication.description?.slice(0, 90) || 'No description'}${medication.description?.length > 90 ? '...' : ''}</span>
          <span class="entity-meta">${medication.imageUrl ? '<span class="media-chip">Image available</span>' : 'No image available'}</span>
        </div>
      </td>
      <td>${formatDate(medication.mfgDate)}</td>
      <td>${formatDate(medication.expDate)}</td>
      <td><span class="status-chip ${getStatusClass(medication.inventoryStatus)}">${medication.inventoryStatus}</span></td>
      <td class="text-end">
        <div class="table-actions justify-content-end">
          <button class="btn btn-hm-ghost btn-sm" data-action="edit" data-id="${medication.id}" type="button">Edit</button>
        </div>
      </td>
    </tr>
  `).join('');
}

function exportMedications(format = 'csv') {
  const items = getFilteredItems();
  if (!items.length) {
    showAlert('No data available to export.', 'danger');
    return;
  }

  const rows = [
    ['ID', 'Name', 'Description', 'Manufacturing date', 'Expiry date', 'Status'],
    ...items.map((medication) => [
      medication.id,
      medication.name,
      medication.description,
      formatDate(medication.mfgDate),
      formatDate(medication.expDate),
      medication.inventoryStatus
    ])
  ];

  if (format === 'xlsx') {
    downloadXlsx('doctor-medications.xlsx', rows, { sheetName: 'Medications' });
  } else {
    downloadCsv('doctor-medications.csv', rows);
  }

  showAlert(`Data exported successfully as ${format.toUpperCase()}.`);
}

async function refreshData() {
  setLoadingState(true);

  try {
    const payload = await apiRequest('/core/appointments/medication/all');
    state.medications = (payload.data || []).map(normalizeMedication);
    render();
  } catch (error) {
    showAlert(error.message || 'Unable to load data.', 'danger');
    render();
  } finally {
    setLoadingState(false);
    render();
  }
}

async function handleSubmit(event) {
  event.preventDefault();
  setLoadingState(true);

  try {
    const formData = new FormData(dom.form);
    const formValues = Object.fromEntries(formData.entries());
    const medicationId = Number(dom.form.dataset.medicationId || 0);
    const currentMedication = state.medications.find((item) => item.id === medicationId) || {};
    const payload = buildMedicationPayload(formValues, currentMedication);
    const endpoint = state.modalMode === 'create'
      ? '/core/appointments/medication/create'
      : '/core/appointments/medication/update';
    const method = state.modalMode === 'create' ? 'POST' : 'PUT';

    await apiRequest(endpoint, {
      method,
      body: payload
    });

    bootstrap.Modal.getOrCreateInstance(dom.formModalElement).hide();
    await refreshData();
    showAlert(`${state.modalMode === 'create' ? 'Created' : 'Updated'} medication successfully.`);
  } catch (error) {
    showAlert(error.message || 'Unable to save medication.', 'danger');
  } finally {
    setLoadingState(false);
  }
}

function bindEvents() {
  attachLogoutHandler();
  dom.createBtn.addEventListener('click', () => openFormModal('create'));
  dom.exportCsvBtn.addEventListener('click', () => exportMedications('csv'));
  dom.exportXlsxBtn.addEventListener('click', () => exportMedications('xlsx'));
  dom.reloadBtn.addEventListener('click', refreshData);
  dom.search.addEventListener('input', (event) => {
    state.searchTerm = event.target.value;
    render();
  });
  dom.statusFilter.addEventListener('change', (event) => {
    state.status = event.target.value;
    render();
  });
  dom.form.elements.medicationTemplate.addEventListener('change', syncMedicationTemplate);
  dom.form.addEventListener('submit', handleSubmit);
  dom.tableBody.addEventListener('click', (event) => {
    const editButton = event.target.closest('button[data-action="edit"]');
    if (editButton) {
      openFormModal('edit', Number(editButton.dataset.id));
      return;
    }

    const row = event.target.closest('tr[data-medication-id]');
    if (row) {
      renderDetailModal(Number(row.dataset.medicationId));
    }
  });
}

async function initialize() {
  if (!requireRole(['DOCTOR'])) {
    return;
  }

  cacheDom();
  state.doctorName = getUserName() || 'Doctor';
  bindEvents();
  render();
  await refreshData();
}

document.addEventListener('DOMContentLoaded', initialize);
