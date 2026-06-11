import { APPOINTMENT_EXPORT, DOCTOR_SCHEDULE_EXPORT, HOST } from './constant.js';
import { apiRequest, attachLogoutHandler, downloadBlob, requireRole } from './api-client.js';
import { downloadCsv, downloadXlsx } from './export-utils.js';
import {
  APPOINTMENT_STATUSES,
  APPOINTMENT_TYPES,
  ARTICLE_CATEGORIES,
  ARTICLE_STATUSES,
  GENDERS,
  formatEnumLabel,
  buildArticlePayload,
  SPECIALIZATIONS,
  buildAppointmentPayload,
  buildRegisterPayload,
  buildUserUpdatePayload,
  computeOverview,
  filterAppointments,
  filterArticles,
  filterDoctors,
  filterPatients,
  formatDate,
  formatDateTime,
  getArticleCategoryLabel,
  getArticleStatusLabel,
  getAppointmentStatusLabel,
  getAppointmentTypeLabel,
  getGenderLabel,
  getInitials,
  getMedicationStatusLabel,
  getSpecializationLabel,
  normalizeArticle,
  normalizeAppointment,
  normalizeDoctor,
  normalizePatient,
  normalizeProvider,
  paginateItems,
  toDateTimeLocalValue
} from './management-utils.js';

const PAGE_SIZE = 8;
const VALID_TABS = ['doctors', 'patients', 'appointments', 'articles'];
const APPOINTMENT_TIME_OPTIONS = [
  '07:00',
  '08:00',
  '09:00',
  '10:00',
  '11:00',
  '13:00',
  '14:00',
  '15:00',
  '16:00',
  '17:00'
];
const APPOINTMENT_NOTE_PRESETS = [
  'First-time consultation',
  'Follow-up consultation',
  'Prescription review',
  'Lab result discussion',
  'General health check'
];
const DOCTOR_PRESETS = [
  {
    id: 'neuro-senior',
    label: 'Neurology senior',
    firstName: 'An',
    lastName: 'Nguyen',
    gender: 'MALE',
    specialization: 'NEUROLOGIST',
    experience: 12,
    qualification: 'MD',
    about: 'Specializes in neurological consultation and long-term follow-up.'
  },
  {
    id: 'pediatric-care',
    label: 'Pediatrics consultant',
    firstName: 'Linh',
    lastName: 'Tran',
    gender: 'FEMALE',
    specialization: 'PEDIATRICIAN',
    experience: 8,
    qualification: 'MD',
    about: 'Focused on child wellness, routine checkups, and family guidance.'
  },
  {
    id: 'mental-health',
    label: 'Psychology specialist',
    firstName: 'Minh',
    lastName: 'Le',
    gender: 'OTHER',
    specialization: 'PSYCHOLOGIST',
    experience: 9,
    qualification: 'PhD',
    about: 'Supports mental health screening, therapy follow-up, and care planning.'
  }
];
const PATIENT_PRESETS = [
  {
    id: 'adult-male',
    label: 'Adult male',
    firstName: 'Bao',
    lastName: 'Pham',
    gender: 'MALE'
  },
  {
    id: 'adult-female',
    label: 'Adult female',
    firstName: 'Mai',
    lastName: 'Vo',
    gender: 'FEMALE'
  },
  {
    id: 'teen-patient',
    label: 'Teen patient',
    firstName: 'Nhi',
    lastName: 'Hoang',
    gender: 'FEMALE'
  }
];
const ARTICLE_TEMPLATE_PRESETS = {
  FITNESS: [
    {
      id: 'fitness-daily-movement',
      label: 'Daily movement tips',
      title: 'Build a simple daily movement routine',
      content: 'Start with 10 minutes of walking, add light stretching, and keep one small routine you can repeat every day.'
    },
    {
      id: 'fitness-recovery',
      label: 'Exercise recovery basics',
      title: 'How to recover better after exercise',
      content: 'Balance hydration, sleep, gentle stretching, and realistic training intensity to reduce fatigue and support recovery.'
    }
  ],
  NUTRITION: [
    {
      id: 'nutrition-balanced-plate',
      label: 'Balanced plate guide',
      title: 'A practical balanced plate for busy days',
      content: 'Use a simple plate model: vegetables for volume, lean protein for recovery, and smart carbohydrates for stable energy.'
    },
    {
      id: 'nutrition-hydration',
      label: 'Hydration reminder',
      title: 'Simple hydration habits to keep energy stable',
      content: 'Drink consistently through the day, pair water breaks with meals, and watch for fatigue linked to low fluid intake.'
    }
  ],
  MENTAL_HEALTH: [
    {
      id: 'mental-stress-check',
      label: 'Stress check-in',
      title: 'A quick daily stress check-in that actually helps',
      content: 'Pause, name the main stressor, rate intensity, and choose one next action you can complete in the next 15 minutes.'
    },
    {
      id: 'mental-sleep-routine',
      label: 'Sleep support',
      title: 'Small evening habits that support better sleep',
      content: 'Reduce stimulation before bed, keep a regular schedule, and create a repeatable wind-down routine that feels calm.'
    }
  ],
  LIFESTYLE: [
    {
      id: 'lifestyle-checkup',
      label: 'Routine care reminder',
      title: 'Why regular health checkups matter',
      content: 'Routine follow-up helps detect issues earlier, supports prevention, and gives patients a clearer picture of their overall health.'
    },
    {
      id: 'lifestyle-work-balance',
      label: 'Work-life balance',
      title: 'Practical habits for a healthier weekly rhythm',
      content: 'Protect rest, set realistic priorities, and reserve time for movement, meals, and recovery during busy work weeks.'
    }
  ]
};
const TAB_EXPERIENCE = {
  doctors: {
    pageTitle: 'Doctor data coordination',
    pageSubtitle: 'Doctor profiles.'
  },
  patients: {
    pageTitle: 'Patient data coordination',
    pageSubtitle: 'Patient profiles.'
  },
  appointments: {
    pageTitle: 'Appointment coordination',
    pageSubtitle: 'Appointments.'
  },
  articles: {
    pageTitle: 'Health content coordination',
    pageSubtitle: 'Articles.'
  }
};
const appState = {
  activeTab: VALID_TABS.includes(window.location.hash.replace('#', '')) ? window.location.hash.replace('#', '') : 'doctors',
  searchTerm: '',
  filterValue: 'ALL',
  page: 1,
  loading: false,
  doctors: [],
  patients: [],
  appointments: [],
  articles: [],
  providers: [],
  lastSyncedAt: null,
  recentlyTouched: {
    doctors: [],
    patients: [],
    appointments: [],
    articles: []
  },
  selectedEntityId: null,
  modalMode: 'create',
  modalEntityType: 'doctors',
  exportingDoctorId: null,
  exportingAppointmentId: null
};

const dom = {};

function cacheDom() {
  dom.summaryGrid = document.getElementById('summaryGrid');
  dom.secondaryMetrics = document.getElementById('secondaryMetrics');
  dom.globalSearch = document.getElementById('globalSearch');
  dom.secondaryFilter = document.getElementById('secondaryFilter');
  dom.primaryActionBtn = document.getElementById('primaryActionBtn');
  dom.exportBtn = document.getElementById('exportBtn');
  dom.exportCsvBtn = document.getElementById('exportCsvBtn');
  dom.exportXlsxBtn = document.getElementById('exportXlsxBtn');
  dom.reloadBtn = document.getElementById('reloadBtn');
  dom.tableHead = document.getElementById('tableHead');
  dom.tableBody = document.getElementById('tableBody');
  dom.tableTitle = document.getElementById('tableTitle');
  dom.tableMeta = document.getElementById('tableMeta');
  dom.paginationMeta = document.getElementById('paginationMeta');
  dom.paginationList = document.getElementById('paginationList');
  dom.alertStack = document.getElementById('alertStack');
  dom.detailModal = document.getElementById('detailModal');
  dom.detailModalLabel = document.getElementById('detailModalLabel');
  dom.detailModalBody = document.getElementById('detailModalBody');
  dom.entityModal = document.getElementById('entityModal');
  dom.entityModalLabel = document.getElementById('entityModalLabel');
  dom.entityForm = document.getElementById('entityForm');
  dom.entityFormBody = document.getElementById('entityFormBody');
  dom.entityModalSubmit = document.getElementById('entityModalSubmit');
  dom.doctorExportModal = document.getElementById('doctorExportModal');
  dom.doctorExportForm = document.getElementById('doctorExportForm');
  dom.doctorExportStartDate = document.getElementById('doctorExportStartDate');
  dom.doctorExportEndDate = document.getElementById('doctorExportEndDate');
  dom.appointmentExportModal = document.getElementById('appointmentExportModal');
  dom.appointmentExportForm = document.getElementById('appointmentExportForm');
  dom.appointmentExportLanguage = document.getElementById('appointmentExportLanguage');
  dom.pageTitle = document.getElementById('pageTitle');
  dom.pageSubtitle = document.getElementById('pageSubtitle');
  dom.sidebarStatus = document.getElementById('sidebarStatus');
  dom.sidebarFocusCount = document.getElementById('sidebarFocusCount');
  dom.sidebarSyncTime = document.getElementById('sidebarSyncTime');
}

function toDateInputValue(dateValue) {
  const parsedDate = dateValue ? new Date(dateValue) : new Date();
  if (Number.isNaN(parsedDate.getTime())) {
    return '';
  }

  return new Date(parsedDate.getTime() - (parsedDate.getTimezoneOffset() * 60_000)).toISOString().slice(0, 10);
}

function getCurrentMonthRange() {
  const today = new Date();
  return {
    startDate: toDateInputValue(new Date(today.getFullYear(), today.getMonth(), 1)),
    endDate: toDateInputValue(new Date(today.getFullYear(), today.getMonth() + 1, 0))
  };
}

function slugify(value = '') {
  return String(value)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '.')
    .replace(/(^\.|\.$)/g, '');
}

function buildUpcomingDateOptions(days = 14) {
  const options = [];
  for (let index = 0; index < days; index += 1) {
    const date = new Date();
    date.setHours(0, 0, 0, 0);
    date.setDate(date.getDate() + index);
    const value = toDateInputValue(date);
    const label = new Intl.DateTimeFormat('en-US', {
      weekday: 'short',
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    }).format(date);
    options.push({ value, label });
  }
  return options;
}

function getPresetById(collection = [], presetId = '') {
  return collection.find((item) => item.id === presetId) || null;
}

function getArticleTemplateById(category, templateId) {
  const templates = ARTICLE_TEMPLATE_PRESETS[category] || [];
  return templates.find((item) => item.id === templateId) || templates[0] || null;
}

function buildIdentityValues(entityType, preset) {
  const roleLabel = entityType === 'doctors' ? 'doctor' : 'patient';
  const seed = `${Date.now()}`.slice(-6);
  const firstName = preset?.firstName || (entityType === 'doctors' ? 'Care' : 'Guest');
  const lastName = preset?.lastName || (entityType === 'doctors' ? 'Team' : 'Member');
  const base = slugify(`${firstName}.${lastName}.${seed}`) || `${roleLabel}.${seed}`;

  return {
    firstName,
    lastName,
    gender: preset?.gender || '',
    email: `${base}@healthhub.local`,
    username: base.replace(/\./g, ''),
    password: `Health${seed}!`,
    phone: `09${seed.padStart(8, '0').slice(0, 8)}`,
    avatarUrl: 'https://t4.ftcdn.net/jpg/05/49/98/39/360_F_549983970_bRCkYfk0P6PP5fKbMhZMIb07mCJ6esXL.jpg',
    specialization: preset?.specialization || '',
    experience: preset?.experience ?? '',
    qualification: preset?.qualification || '',
    about: preset?.about || ''
  };
}

function formatSyncTime(dateValue) {
  return new Intl.DateTimeFormat('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    day: '2-digit',
    month: '2-digit'
  }).format(dateValue);
}

function renderExperienceHeader(filteredItems = []) {
  const content = TAB_EXPERIENCE[appState.activeTab] || TAB_EXPERIENCE.doctors;
  const focusCount = filteredItems.length;

  dom.pageTitle.textContent = content.pageTitle;
  dom.pageSubtitle.textContent = content.pageSubtitle;
  dom.sidebarFocusCount.textContent = String(focusCount);
  dom.sidebarSyncTime.textContent = appState.lastSyncedAt
    ? new Intl.DateTimeFormat('en-US', { hour: '2-digit', minute: '2-digit' }).format(appState.lastSyncedAt)
    : '--:--';

  if (appState.loading) {
    dom.sidebarStatus.textContent = 'Refreshing data to reflect the latest state.';
    return;
  }

  if (!focusCount) {
    dom.sidebarStatus.textContent = `No ${getTabLabel(appState.activeTab).toLowerCase()} match the current filters.`;
    return;
  }

  dom.sidebarStatus.textContent = `${focusCount} ${getTabLabel(appState.activeTab).toLowerCase()} currently in scope.`;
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
  appState.loading = isLoading;
  dom.reloadBtn.disabled = isLoading;
  dom.exportBtn.disabled = isLoading;
  dom.exportCsvBtn.disabled = isLoading;
  dom.exportXlsxBtn.disabled = isLoading;
  dom.primaryActionBtn.disabled = isLoading;
  dom.entityModalSubmit.disabled = isLoading;
  document.querySelectorAll('[form="doctorExportForm"], [form="appointmentExportForm"]').forEach((button) => {
    button.disabled = isLoading;
  });
  document.querySelectorAll('.pill-tab, .sidebar-tab').forEach((button) => {
    button.disabled = isLoading;
  });
}

function getTabLabel(tab) {
  if (tab === 'doctors') return 'Doctor';
  if (tab === 'patients') return 'Patient';
  if (tab === 'articles') return 'Article';
  return 'Appointment';
}

function getTabConfig() {
  const tab = appState.activeTab;
  if (tab === 'doctors') {
    return {
      title: 'Doctor list',
      actionLabel: 'Create doctor',
      filterOptions: ['ALL', ...SPECIALIZATIONS],
      filterLabel: 'Specialization'
    };
  }

  if (tab === 'patients') {
    return {
      title: 'Patient list',
      actionLabel: 'Create patient',
      filterOptions: ['ALL', 'ACTIVE', 'INACTIVE'],
      filterLabel: 'Status'
    };
  }

  if (tab === 'articles') {
    return {
      title: 'Article list',
      actionLabel: 'Create article',
      filterOptions: ['ALL', ...ARTICLE_CATEGORIES],
      filterLabel: 'Category'
    };
  }

  return {
    title: 'Appointment list',
    actionLabel: 'Create appointment',
    filterOptions: ['ALL', ...APPOINTMENT_STATUSES],
    filterLabel: 'Status'
  };
}

function getFilteredEntities() {
  let items;

  if (appState.activeTab === 'doctors') {
    items = filterDoctors(appState.doctors, appState.searchTerm, appState.filterValue);
  } else if (appState.activeTab === 'patients') {
    items = filterPatients(appState.patients, appState.searchTerm, appState.filterValue);
  } else if (appState.activeTab === 'articles') {
    items = filterArticles(appState.articles, {
      searchTerm: appState.searchTerm,
      category: appState.filterValue
    });
  } else {
    items = filterAppointments(appState.appointments, {
      searchTerm: appState.searchTerm,
      status: appState.filterValue
    });
  }

  return prioritizeRecentlyTouched(items, appState.activeTab);
}

function prioritizeRecentlyTouched(items, entityType) {
  const recentIds = appState.recentlyTouched[entityType] || [];
  if (!recentIds.length) {
    return items;
  }

  return [...items].sort((left, right) => {
    const leftIndex = recentIds.indexOf(left.id);
    const rightIndex = recentIds.indexOf(right.id);

    if (leftIndex !== -1 || rightIndex !== -1) {
      if (leftIndex === -1) return 1;
      if (rightIndex === -1) return -1;
      return leftIndex - rightIndex;
    }

    return (right.id || 0) - (left.id || 0);
  });
}

function markEntityAsRecentlyTouched(entityType, entityId) {
  if (!entityId || !appState.recentlyTouched[entityType]) {
    return;
  }

  const nextIds = [
    entityId,
    ...appState.recentlyTouched[entityType].filter((id) => id !== entityId)
  ].slice(0, 12);

  appState.recentlyTouched[entityType] = nextIds;
  appState.selectedEntityId = entityId;
  appState.page = 1;
}

function renderSummary() {
  if (!dom.summaryGrid) {
    return;
  }

  const overview = computeOverview(appState);
  dom.summaryGrid.innerHTML = `
    <article class="metric-card">
      <span class="metric-label">Doctors</span>
      <div class="metric-value">${overview.doctorCount}</div>
      <p class="metric-copy">Total doctor profiles currently available.</p>
    </article>
    <article class="metric-card">
      <span class="metric-label">Patients</span>
      <div class="metric-value">${overview.patientCount}</div>
      <p class="metric-copy">${overview.activePatientCount} accounts currently active.</p>
    </article>
    <article class="metric-card">
      <span class="metric-label">Appointments</span>
      <div class="metric-value">${overview.appointmentCount}</div>
      <p class="metric-copy">${overview.scheduledTodayCount} appointments scheduled today.</p>
    </article>
    <article class="metric-card">
      <span class="metric-label">Articles</span>
      <div class="metric-value">${overview.articleCount}</div>
      <p class="metric-copy">Health content currently in the system.</p>
    </article>
    <article class="metric-card">
      <span class="metric-label">Completion rate</span>
      <div class="metric-value">${overview.completionRate}%</div>
      <p class="metric-copy">Calculated across all appointments.</p>
    </article>
  `;
}

function renderSecondaryMetrics(filteredItems) {
  if (appState.activeTab === 'doctors') {
    const specializedCount = filteredItems.filter((doctor) => doctor.specialization !== 'UNASSIGNED').length;
    const avgExperience = filteredItems.length
      ? Math.round(filteredItems.reduce((sum, doctor) => sum + (Number(doctor.doctorProfile.experience) || 0), 0) / filteredItems.length)
      : 0;
    dom.secondaryMetrics.innerHTML = `
      <div class="kpi-tile">
        <span class="kpi-label">Doctors with specialization</span>
        <span class="kpi-value">${specializedCount}</span>
      </div>
      <div class="kpi-tile">
        <span class="kpi-label">Average experience</span>
        <span class="kpi-value">${avgExperience} years</span>
      </div>
    `;
    return;
  }

  if (appState.activeTab === 'patients') {
    const femaleCount = filteredItems.filter((patient) => patient.gender === 'FEMALE').length;
    const maleCount = filteredItems.filter((patient) => patient.gender === 'MALE').length;
    dom.secondaryMetrics.innerHTML = `
      <div class="kpi-tile">
        <span class="kpi-label">Male</span>
        <span class="kpi-value">${maleCount}</span>
      </div>
      <div class="kpi-tile">
        <span class="kpi-label">Female</span>
        <span class="kpi-value">${femaleCount}</span>
      </div>
    `;
    return;
  }

  if (appState.activeTab === 'articles') {
    const publishedCount = filteredItems.filter((article) => article.status === 'PUBLISHED').length;
    const totalComments = filteredItems.reduce((sum, article) => sum + (article.commentCount || 0), 0);
    dom.secondaryMetrics.innerHTML = `
      <div class="kpi-tile">
        <span class="kpi-label">Published</span>
        <span class="kpi-value">${publishedCount}</span>
      </div>
      <div class="kpi-tile">
        <span class="kpi-label">Comments</span>
        <span class="kpi-value">${totalComments}</span>
      </div>
    `;
    return;
  }

  if (appState.activeTab === 'medications') {
    const availableCount = filteredItems.filter((medication) => medication.inventoryStatus === 'AVAILABLE').length;
    const expiringSoonCount = filteredItems.filter((medication) => medication.inventoryStatus === 'EXPIRING_SOON').length;
    dom.secondaryMetrics.innerHTML = `
      <div class="kpi-tile">
        <span class="kpi-label">Available</span>
        <span class="kpi-value">${availableCount}</span>
      </div>
      <div class="kpi-tile">
        <span class="kpi-label">Expiring soon</span>
        <span class="kpi-value">${expiringSoonCount}</span>
      </div>
    `;
    return;
  }

  const pendingCount = filteredItems.filter((appointment) => appointment.status === 'PENDING').length;
  const completedCount = filteredItems.filter((appointment) => appointment.status === 'COMPLETED').length;
  dom.secondaryMetrics.innerHTML = `
    <div class="kpi-tile">
      <span class="kpi-label">Pending</span>
      <span class="kpi-value">${pendingCount}</span>
    </div>
    <div class="kpi-tile">
      <span class="kpi-label">Completed</span>
      <span class="kpi-value">${completedCount}</span>
    </div>
  `;
}

function getActiveCollection() {
  if (appState.activeTab === 'doctors') return appState.doctors;
  if (appState.activeTab === 'patients') return appState.patients;
  if (appState.activeTab === 'articles') return appState.articles;
  if (appState.activeTab === 'medications') return appState.medications;
  return appState.appointments;
}

function statusChip(label, rawStatus = label) {
  const normalizedStatus = String(rawStatus || '').toLowerCase();
  return `<span class="status-chip ${normalizedStatus}">${label || 'N/A'}</span>`;
}

function renderTable(filteredItems) {
  const { title } = getTabConfig();
  const paginationState = paginateItems(filteredItems, appState.page, PAGE_SIZE);
  appState.page = paginationState.currentPage;

  dom.tableTitle.textContent = title;
  dom.tableMeta.textContent = filteredItems.length
    ? `Showing ${paginationState.pageItems.length} / ${filteredItems.length} records`
    : 'No data matches the current filters';

  if (appState.activeTab === 'doctors') {
    dom.tableHead.innerHTML = `
      <tr>
        <th>Doctor</th>
        <th>Contact</th>
        <th>Specialization</th>
        <th>Experience</th>
        <th>Rating</th>
        <th class="text-end">Actions</th>
      </tr>
    `;
    dom.tableBody.innerHTML = paginationState.pageItems.map((doctor) => `
      <tr data-entity-id="${doctor.id}">
        <td>
          <div class="d-flex align-items-center gap-3">
            <span class="avatar-badge">${getInitials(doctor.fullName)}</span>
            <div class="entity-title">
              <span class="entity-name">${doctor.fullName}</span>
              <span class="entity-meta">#${doctor.id} • ${getGenderLabel(doctor.gender)}</span>
            </div>
          </div>
        </td>
        <td>
          <div class="entity-title">
            <span class="entity-name">${doctor.email || 'N/A'}</span>
            <span class="entity-meta">${doctor.phone || 'No phone number'}</span>
          </div>
        </td>
        <td><span class="tiny-chip">${getSpecializationLabel(doctor.specialization)}</span></td>
        <td>${doctor.doctorProfile.experience ?? 'N/A'} years</td>
        <td>${doctor.doctorProfile.rating ?? 'N/A'}</td>
        <td class="text-end">
          <div class="table-actions justify-content-end">
            <button class="btn btn-hm-secondary btn-sm" data-action="export-doctor" data-id="${doctor.id}">Export schedule</button>
            <button class="btn btn-hm-ghost btn-sm" data-action="edit" data-id="${doctor.id}">Edit</button>
            <button class="btn btn-hm-danger btn-sm" data-action="delete" data-id="${doctor.id}">Delete</button>
          </div>
        </td>
      </tr>
    `).join('');
  } else if (appState.activeTab === 'patients') {
    dom.tableHead.innerHTML = `
      <tr>
        <th>Patient</th>
        <th>Contact</th>
        <th>Gender</th>
        <th>Date of birth</th>
        <th>Status</th>
        <th class="text-end">Actions</th>
      </tr>
    `;
    dom.tableBody.innerHTML = paginationState.pageItems.map((patient) => `
      <tr data-entity-id="${patient.id}">
        <td>
          <div class="d-flex align-items-center gap-3">
            <span class="avatar-badge">${getInitials(patient.fullName)}</span>
            <div class="entity-title">
              <span class="entity-name">${patient.fullName}</span>
              <span class="entity-meta">#${patient.id}</span>
            </div>
          </div>
        </td>
        <td>
          <div class="entity-title">
            <span class="entity-name">${patient.email || 'N/A'}</span>
            <span class="entity-meta">${patient.phone || 'No phone number'}</span>
          </div>
        </td>
        <td>${getGenderLabel(patient.gender)}</td>
        <td>${formatDate(patient.dateOfBirth)}</td>
        <td>${statusChip(formatEnumLabel(patient.status), patient.status)}</td>
        <td class="text-end">
          <div class="table-actions justify-content-end">
            <button class="btn btn-hm-ghost btn-sm" data-action="edit" data-id="${patient.id}">Edit</button>
            <button class="btn btn-hm-danger btn-sm" data-action="delete" data-id="${patient.id}">Delete</button>
          </div>
        </td>
      </tr>
    `).join('');
  } else if (appState.activeTab === 'articles') {
    dom.tableHead.innerHTML = `
      <tr>
        <th>Article</th>
        <th>Author</th>
        <th>Category</th>
        <th>Status</th>
        <th>Engagement</th>
        <th class="text-end">Actions</th>
      </tr>
    `;
    dom.tableBody.innerHTML = paginationState.pageItems.map((article) => `
      <tr data-entity-id="${article.id}">
        <td>
          <div class="entity-title">
            <span class="entity-name">${article.title}</span>
            <span class="entity-meta">${article.content.slice(0, 110) || 'No content'}${article.content.length > 110 ? '...' : ''}</span>
          </div>
        </td>
        <td>${article.username}</td>
        <td><span class="tiny-chip">${getArticleCategoryLabel(article.category)}</span></td>
        <td>${statusChip(getArticleStatusLabel(article.status), article.status)}</td>
        <td>
          <div class="entity-title">
            <span class="entity-name">${article.upVoteCount || 0} upvote • ${article.downVoteCount || 0} downvote</span>
            <span class="entity-meta">${article.commentCount || 0} comments • ${article.viewCount || 0} views</span>
          </div>
        </td>
        <td class="text-end">
          <div class="table-actions justify-content-end">
            <button class="btn btn-hm-ghost btn-sm" data-action="edit" data-id="${article.id}">Edit</button>
            <button class="btn btn-hm-danger btn-sm" data-action="delete" data-id="${article.id}">Delete</button>
          </div>
        </td>
      </tr>
    `).join('');
  } else if (appState.activeTab === 'medications') {
    dom.tableHead.innerHTML = `
      <tr>
        <th>Medication</th>
        <th>Description</th>
        <th>Mfg date</th>
        <th>Expiry date</th>
        <th>Status</th>
        <th class="text-end">Actions</th>
      </tr>
    `;
    dom.tableBody.innerHTML = paginationState.pageItems.map((medication) => `
      <tr data-entity-id="${medication.id}">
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
        <td>${statusChip(getMedicationStatusLabel(medication.inventoryStatus), medication.inventoryStatus)}</td>
        <td class="text-end">
          <div class="table-actions justify-content-end">
            <button class="btn btn-hm-ghost btn-sm" data-action="edit" data-id="${medication.id}">Edit</button>
          </div>
        </td>
      </tr>
    `).join('');
  } else {
    dom.tableHead.innerHTML = `
      <tr>
        <th>Appointment</th>
        <th>Patient</th>
        <th>Provider</th>
        <th>Type</th>
        <th>Time</th>
        <th>Status</th>
        <th class="text-end">Actions</th>
      </tr>
    `;
    dom.tableBody.innerHTML = paginationState.pageItems.map((appointment) => `
      <tr data-entity-id="${appointment.id}">
        <td>
          <div class="entity-title">
            <span class="entity-name">#${appointment.id} • ${appointment.doctorName}</span>
            <span class="entity-meta">${appointment.note || 'No note'}</span>
          </div>
        </td>
        <td>${appointment.patientName}</td>
        <td>${appointment.providerName}</td>
        <td><span class="tiny-chip">${appointment.appointmentTypeLabel}</span></td>
        <td>${formatDateTime(appointment.scheduledAt)}</td>
        <td>${statusChip(appointment.statusLabel, appointment.status)}</td>
        <td class="text-end">
          <div class="table-actions justify-content-end">
            <button class="btn btn-hm-secondary btn-sm" data-action="export-appointment" data-id="${appointment.id}">Export form</button>
            <button class="btn btn-hm-ghost btn-sm" data-action="edit" data-id="${appointment.id}">Edit</button>
            <button class="btn btn-hm-danger btn-sm" data-action="delete" data-id="${appointment.id}">Delete</button>
          </div>
        </td>
      </tr>
    `).join('');
  }

  if (!filteredItems.length) {
    const emptyColspan = appState.activeTab === 'medications' ? 6 : 7;
    dom.tableBody.innerHTML = `
      <tr>
        <td colspan="${emptyColspan}">
          <div class="empty-state">
            <h5 class="mb-2">No data to display</h5>
            <p class="empty-copy mb-0">Try changing the search term or create a new ${getTabLabel(appState.activeTab).toLowerCase()}.</p>
          </div>
        </td>
      </tr>
    `;
  }

  renderPagination(paginationState, filteredItems.length);
}

function renderPagination(paginationState, itemCount) {
  dom.paginationMeta.textContent = itemCount
    ? `Page ${paginationState.currentPage}/${paginationState.totalPages}`
    : '0 records';

  const buttons = [];
  for (let page = 1; page <= paginationState.totalPages; page += 1) {
    buttons.push(`
      <button class="btn ${page === paginationState.currentPage ? 'btn-hm-primary' : 'btn-hm-ghost'} btn-sm" data-page="${page}">
        ${page}
      </button>
    `);
  }
  dom.paginationList.innerHTML = buttons.join('');
}

function buildDetailSheet(entity) {
  if (!entity) {
    return `
      <div class="entity-sheet">
        <h5 class="mb-2">No data</h5>
        <p class="hint-copy mb-0">No matching record was found.</p>
      </div>
    `;
  }

  if (appState.activeTab === 'doctors') {
    return `
      <div class="entity-sheet">
        <div class="d-flex align-items-center gap-3 mb-3">
          <span class="avatar-badge">${getInitials(entity.fullName)}</span>
          <div>
            <h5 class="mb-1">${entity.fullName}</h5>
            <p class="entity-meta mb-0">${entity.email || 'N/A'}</p>
          </div>
        </div>
        <dl>
          <div><dt>Specialization</dt><dd>${getSpecializationLabel(entity.specialization)}</dd></div>
          <div><dt>Experience</dt><dd>${entity.doctorProfile.experience ?? 'N/A'} years</dd></div>
          <div><dt>Qualification</dt><dd>${entity.qualification}</dd></div>
          <div><dt>Date of birth</dt><dd>${formatDate(entity.dateOfBirth)}</dd></div>
          <div><dt>About</dt><dd>${entity.about || 'Not updated'}</dd></div>
        </dl>
      </div>
    `;
  }

  if (appState.activeTab === 'patients') {
    return `
      <div class="entity-sheet">
        <div class="d-flex align-items-center gap-3 mb-3">
          <span class="avatar-badge">${getInitials(entity.fullName)}</span>
          <div>
            <h5 class="mb-1">${entity.fullName}</h5>
            <p class="entity-meta mb-0">${entity.email || 'N/A'}</p>
          </div>
        </div>
        <dl>
        <div><dt>Status</dt><dd>${formatEnumLabel(entity.status)}</dd></div>
          <div><dt>Phone</dt><dd>${entity.phone || 'Not updated'}</dd></div>
          <div><dt>Gender</dt><dd>${getGenderLabel(entity.gender)}</dd></div>
          <div><dt>Date of birth</dt><dd>${formatDate(entity.dateOfBirth)}</dd></div>
        </dl>
      </div>
    `;
  }

  if (appState.activeTab === 'articles') {
    return `
      <div class="entity-sheet">
        <h5 class="mb-2">${entity.title}</h5>
        <p class="entity-meta mb-3">${entity.username} • ${getArticleCategoryLabel(entity.category)}</p>
        <dl>
          <div><dt>Status</dt><dd>${getArticleStatusLabel(entity.status)}</dd></div>
          <div><dt>Upvote</dt><dd>${entity.upVoteCount || 0}</dd></div>
          <div><dt>Downvote</dt><dd>${entity.downVoteCount || 0}</dd></div>
          <div><dt>Comments</dt><dd>${entity.commentCount || 0}</dd></div>
          <div><dt>Content</dt><dd>${entity.content || 'No content available'}</dd></div>
        </dl>
      </div>
    `;
  }

  if (appState.activeTab === 'medications') {
    return `
      <div class="entity-sheet">
        <h5 class="mb-2">${entity.name}</h5>
        <p class="entity-meta mb-3">#${entity.id} • ${getMedicationStatusLabel(entity.inventoryStatus)}</p>
        <dl>
          <div><dt>Manufacturing date</dt><dd>${formatDate(entity.mfgDate)}</dd></div>
          <div><dt>Expiry date</dt><dd>${formatDate(entity.expDate)}</dd></div>
          <div><dt>Image</dt><dd>${entity.imageUrl ? 'Image available' : 'No image available'}</dd></div>
          <div><dt>Description</dt><dd>${entity.description || 'No description available'}</dd></div>
        </dl>
      </div>
    `;
  }

  return `
    <div class="entity-sheet">
      <h5 class="mb-3">Appointment #${entity.id}</h5>
      <dl>
        <div><dt>Doctor</dt><dd>${entity.doctorName}</dd></div>
        <div><dt>Patient</dt><dd>${entity.patientName}</dd></div>
        <div><dt>Provider</dt><dd>${entity.providerName}</dd></div>
        <div><dt>Type</dt><dd>${entity.appointmentTypeLabel}</dd></div>
        <div><dt>Time</dt><dd>${formatDateTime(entity.scheduledAt)}</dd></div>
        <div><dt>Note</dt><dd>${entity.note || 'No note'}</dd></div>
      </dl>
    </div>
  `;
}

function openDetailModal(entityId) {
  const entity = getActiveCollection().find((item) => item.id === entityId) || null;
  if (!entity) {
    return;
  }

  appState.selectedEntityId = entityId;
  dom.detailModalLabel.textContent = `${getTabLabel(appState.activeTab)} #${entityId}`;
  dom.detailModalBody.innerHTML = buildDetailSheet(entity);
  bootstrap.Modal.getOrCreateInstance(dom.detailModal).show();
}

function renderToolbar() {
  const config = getTabConfig();
  document.querySelectorAll('.pill-tab').forEach((button) => {
    button.classList.toggle('active', button.dataset.tab === appState.activeTab);
  });
  document.querySelectorAll('.sidebar-tab').forEach((button) => {
    button.classList.toggle('active', button.dataset.tab === appState.activeTab);
  });

  dom.primaryActionBtn.innerHTML = `<i class="fas fa-plus"></i><span>${config.actionLabel}</span>`;
  dom.globalSearch.placeholder = appState.activeTab === 'articles'
    ? 'Search by title, author, category...'
    : appState.activeTab === 'medications'
      ? 'Search by medication name, description, status...'
    : appState.activeTab === 'appointments'
      ? 'Search by doctor, patient, provider, status...'
      : 'Search by name, email, status...';
  dom.secondaryFilter.innerHTML = config.filterOptions.map((option) => `
    <option value="${option}" ${option === appState.filterValue ? 'selected' : ''}>${option === 'ALL'
      ? `All ${config.filterLabel.toLowerCase()}`
      : appState.activeTab === 'doctors'
        ? getSpecializationLabel(option)
        : appState.activeTab === 'articles'
          ? getArticleCategoryLabel(option)
          : appState.activeTab === 'appointments'
            ? getAppointmentStatusLabel(option)
            : formatEnumLabel(option)}</option>
  `).join('');
}

function render() {
  const filteredItems = getFilteredEntities();
  renderExperienceHeader(filteredItems);
  renderSummary();
  renderToolbar();
  renderSecondaryMetrics(filteredItems);
  renderTable(filteredItems);
}

function openEntityModal(mode, entityType, entityId = null) {
  appState.modalMode = mode;
  appState.modalEntityType = entityType;

  const isEdit = mode === 'edit';
  const entityMap = {
    doctors: appState.doctors,
    patients: appState.patients,
    appointments: appState.appointments,
    articles: appState.articles,
    medications: appState.medications
  };
  const entity = entityMap[entityType].find((item) => item.id === entityId) || null;

  dom.entityModalLabel.textContent = `${isEdit ? 'Update' : 'Create'} ${getTabLabel(entityType).toLowerCase()}`;
  dom.entityModalSubmit.innerHTML = isEdit ? 'Save changes' : 'Create';
  dom.entityForm.dataset.entityId = entityId || '';
  dom.entityForm.dataset.entityType = entityType;
  dom.entityFormBody.innerHTML = buildFormMarkup(entityType, entity, isEdit);
  bindEntityFormEnhancements(entityType, entity, isEdit);

  const modal = bootstrap.Modal.getOrCreateInstance(dom.entityModal);
  modal.show();
}

function buildFormMarkup(entityType, entity, isEdit) {
  if (entityType === 'appointments') {
    const currentDate = entity?.scheduledAt ? toDateInputValue(entity.scheduledAt) : buildUpcomingDateOptions(1)[0]?.value || '';
    const currentTime = entity?.scheduledAt
      ? `${String(new Date(entity.scheduledAt).getHours()).padStart(2, '0')}:${String(new Date(entity.scheduledAt).getMinutes()).padStart(2, '0')}`
      : APPOINTMENT_TIME_OPTIONS[0];
    const dateOptions = buildUpcomingDateOptions(21);
    if (currentDate && !dateOptions.some((option) => option.value === currentDate)) {
      dateOptions.unshift({
        value: currentDate,
        label: `${new Intl.DateTimeFormat('en-US', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' }).format(new Date(entity.scheduledAt))} (current)`
      });
    }

    return `
      <div class="modal-form-grid two-col">
        <div>
          <label class="form-label">Doctor</label>
          <select class="form-select" name="doctorId" required>
            <option value="">Select doctor</option>
            ${appState.doctors
              .filter((doctor) => doctor.doctorEntityId)
              .map((doctor) => `<option value="${doctor.doctorEntityId}" ${doctor.doctorEntityId === entity?.doctorId ? 'selected' : ''}>${doctor.fullName}</option>`)
              .join('')}
          </select>
        </div>
        <div>
          <label class="form-label">Patient</label>
          <select class="form-select" name="userId" required>
            <option value="">Select patient</option>
            ${appState.patients.map((patient) => `<option value="${patient.id}" ${patient.id === entity?.userId ? 'selected' : ''}>${patient.fullName}</option>`).join('')}
          </select>
        </div>
        <div>
          <label class="form-label">Health provider</label>
          <select class="form-select" name="healthProviderId" required>
            <option value="">Select provider</option>
            ${appState.providers.map((provider) => `<option value="${provider.id}" ${provider.id === entity?.healthProviderId ? 'selected' : ''}>${provider.name}</option>`).join('')}
          </select>
        </div>
        <div>
          <label class="form-label">Appointment type</label>
          <select class="form-select" name="appointmentType" required>
            ${APPOINTMENT_TYPES.map((type) => `<option value="${type}" ${type === entity?.appointmentType ? 'selected' : ''}>${getAppointmentTypeLabel(type)}</option>`).join('')}
          </select>
        </div>
        <div>
          <label class="form-label">Status</label>
          <select class="form-select" name="status" required>
            ${APPOINTMENT_STATUSES.map((status) => `<option value="${status}" ${status === entity?.status ? 'selected' : ''}>${getAppointmentStatusLabel(status)}</option>`).join('')}
          </select>
        </div>
        <div>
          <label class="form-label">Appointment date</label>
          <select class="form-select" name="scheduledDate" required>
            ${dateOptions.map((option) => `<option value="${option.value}" ${option.value === currentDate ? 'selected' : ''}>${option.label}</option>`).join('')}
          </select>
        </div>
        <div>
          <label class="form-label">Time slot</label>
          <select class="form-select" name="scheduledTime" required>
            ${APPOINTMENT_TIME_OPTIONS.map((option) => `<option value="${option}" ${option === currentTime ? 'selected' : ''}>${option}</option>`).join('')}
          </select>
          <span class="field-note" data-slot-hint>Select doctor and patient to see available time slots.</span>
        </div>
      </div>
      <div class="mt-3">
        <label class="form-label">Visit note preset</label>
        <select class="form-select" name="notePreset">
          ${APPOINTMENT_NOTE_PRESETS.map((preset) => `<option value="${preset}" ${preset === entity?.note ? 'selected' : ''}>${preset}</option>`).join('')}
          ${entity?.note && !APPOINTMENT_NOTE_PRESETS.includes(entity.note) ? `<option value="${entity.note}" selected>Current note</option>` : ''}
        </select>
      </div>
      <div class="mt-3">
        <label class="form-label">Selected note</label>
        <textarea class="form-control" rows="4" name="note" readonly>${entity?.note || APPOINTMENT_NOTE_PRESETS[0]}</textarea>
      </div>
    `;
  }

  if (entityType === 'articles') {
    const currentCategory = entity?.category || ARTICLE_CATEGORIES[0];
    const templates = ARTICLE_TEMPLATE_PRESETS[currentCategory] || [];
    const currentTemplate = templates.find((item) => item.title === entity?.title && item.content === entity?.content) || null;
    return `
      <div class="modal-form-grid two-col">
        <div>
          <label class="form-label">Category</label>
          <select class="form-select" name="category" required>
            <option value="">Select category</option>
            ${ARTICLE_CATEGORIES.map((option) => `<option value="${option}" ${option === currentCategory ? 'selected' : ''}>${getArticleCategoryLabel(option)}</option>`).join('')}
          </select>
        </div>
        <div>
          <label class="form-label">Content template</label>
          <select class="form-select" name="articleTemplate" data-current-template="${currentTemplate?.id || ''}">
            ${entity?.title && entity?.content && !currentTemplate ? '<option value="__current__" selected>Keep current content</option>' : ''}
            ${(templates.length ? templates : ARTICLE_TEMPLATE_PRESETS[ARTICLE_CATEGORIES[0]]).map((option) => `<option value="${option.id}" ${option.id === currentTemplate?.id ? 'selected' : ''}>${option.label}</option>`).join('')}
          </select>
        </div>
      </div>
      <div class="mt-3">
        <label class="form-label">Title</label>
        <input class="form-control" type="text" name="title" value="${entity?.title || currentTemplate?.title || templates[0]?.title || ''}" readonly required>
      </div>
      <div class="mt-3">
        <label class="form-label">Content</label>
        <textarea class="form-control" rows="8" name="content" readonly required>${entity?.content || currentTemplate?.content || templates[0]?.content || ''}</textarea>
      </div>
      <div class="mt-3">
        <label class="form-label">Current status</label>
        <select class="form-select" name="status" disabled>
          ${ARTICLE_STATUSES.map((status) => `<option value="${status}" ${status === entity?.status ? 'selected' : ''}>${getArticleStatusLabel(status)}</option>`).join('')}
        </select>
        <span class="field-note">The status is preserved from the current content state.</span>
      </div>
    `;
  }

  if (entityType === 'medications') {
    const selectableMedications = appState.medications.slice(0, 50);
    const templateValue = entity?.id ? String(entity.id) : '';
    return `
      <div class="mt-3">
        <label class="form-label">Medication template</label>
        <select class="form-select" name="medicationTemplate">
          <option value="">Create a generated medication draft</option>
          ${selectableMedications.map((medication) => `<option value="${medication.id}" ${String(medication.id) === templateValue ? 'selected' : ''}>${medication.name}</option>`).join('')}
        </select>
      </div>
      <div class="modal-form-grid two-col">
        <div>
          <label class="form-label">Medication name</label>
          <input class="form-control" type="text" name="name" value="${entity?.name || 'Medication draft'}" readonly required>
        </div>
        <div>
          <label class="form-label">Image URL</label>
          <input class="form-control" type="url" name="imageUrl" value="${entity?.imageUrl || ''}" readonly>
        </div>
        <div>
          <label class="form-label">Manufacturing date</label>
          <input class="form-control" type="date" name="mfgDate" value="${entity?.mfgDate ? entity.mfgDate.slice(0, 10) : ''}">
        </div>
        <div>
          <label class="form-label">Expiry date</label>
          <input class="form-control" type="date" name="expDate" value="${entity?.expDate ? entity.expDate.slice(0, 10) : ''}">
        </div>
      </div>
      <div class="mt-3">
        <label class="form-label">Description</label>
        <textarea class="form-control" rows="6" name="description" readonly>${entity?.description || 'Medication entry prepared for catalog review.'}</textarea>
      </div>
      <div class="mt-3">
        <span class="field-note">Used to update existing medication information.</span>
      </div>
    `;
  }

  const presets = entityType === 'doctors' ? DOCTOR_PRESETS : PATIENT_PRESETS;
  const selectedPresetId = presets[0]?.id || '';
  const doctorFields = entityType === 'doctors' ? `
    <div class="two-col-span">
      <label class="form-label">Doctor preset</label>
      <select class="form-select" name="profilePreset">
        ${DOCTOR_PRESETS.map((option) => `<option value="${option.id}" ${option.id === selectedPresetId ? 'selected' : ''}>${option.label}</option>`).join('')}
      </select>
      <span class="field-note">Choose a preset to refresh the auto-generated doctor profile.</span>
    </div>
    <div>
      <label class="form-label">Specialization</label>
      <select class="form-select" name="specialization" required>
        <option value="">Select specialization</option>
        ${SPECIALIZATIONS.map((option) => `<option value="${option}" ${option === entity?.specialization ? 'selected' : ''}>${getSpecializationLabel(option)}</option>`).join('')}
      </select>
    </div>
    <div>
      <label class="form-label">Experience (years)</label>
      <input class="form-control" type="number" min="0" step="0.5" name="experience" value="${entity?.doctorProfile?.experience ?? ''}">
    </div>
    <div>
      <label class="form-label">Qualification</label>
      <input class="form-control" type="text" name="qualification" value="${entity?.qualification === 'N/A' ? '' : (entity?.qualification || '')}">
    </div>
    <div class="mt-3">
      <label class="form-label">About</label>
      <textarea class="form-control" rows="4" name="about" readonly>${entity?.about || ''}</textarea>
    </div>
  ` : `
    <div class="two-col-span">
      <label class="form-label">Patient preset</label>
      <select class="form-select" name="profilePreset">
        ${PATIENT_PRESETS.map((option) => `<option value="${option.id}" ${option.id === selectedPresetId ? 'selected' : ''}>${option.label}</option>`).join('')}
      </select>
      <span class="field-note">Choose a preset to refresh the auto-generated patient profile.</span>
    </div>
  `;

  return `
    <input type="hidden" name="entityType" value="${entityType}">
    <div class="modal-form-grid two-col">
      ${doctorFields}
      <div>
        <label class="form-label">Email</label>
        <input class="form-control" type="email" name="email" value="${entity?.email || ''}" readonly required>
      </div>
      <div>
        <label class="form-label">Username</label>
        <input class="form-control" type="text" name="username" value="${entity?.username || ''}" readonly required>
      </div>
      <div>
        <label class="form-label">Password ${isEdit ? '' : '<span class="text-danger">*</span>'}</label>
        <input class="form-control" type="password" name="password" value="${isEdit ? '' : ''}" readonly ${isEdit ? '' : 'required'}>
        <span class="field-note">${isEdit ? 'Leave blank to keep the current password.' : 'This password will be used for the first login.'}</span>
      </div>
      <div>
        <label class="form-label">Phone</label>
        <input class="form-control" type="text" name="phone" value="${entity?.phone || ''}" readonly>
      </div>
      <div>
        <label class="form-label">Last name</label>
        <input class="form-control" type="text" name="lastName" value="${entity?.lastName || ''}" readonly>
      </div>
      <div>
        <label class="form-label">First name</label>
        <input class="form-control" type="text" name="firstName" value="${entity?.firstName || ''}" readonly>
      </div>
      <div>
        <label class="form-label">Gender</label>
        <select class="form-select" name="gender">
          <option value="">Select gender</option>
          ${GENDERS.map((gender) => `<option value="${gender}" ${gender === entity?.gender ? 'selected' : ''}>${getGenderLabel(gender)}</option>`).join('')}
        </select>
      </div>
      <div>
        <label class="form-label">Date of birth</label>
        <input class="form-control" type="date" name="dateOfBirth" value="${entity?.dateOfBirth ? entity.dateOfBirth.slice(0, 10) : ''}">
      </div>
      <div>
        <label class="form-label">Avatar URL</label>
        <input class="form-control" type="url" name="avatarUrl" value="${entity?.avatarUrl || 'https://t4.ftcdn.net/jpg/05/49/98/39/360_F_549983970_bRCkYfk0P6PP5fKbMhZMIb07mCJ6esXL.jpg'}" readonly>
      </div>
    </div>
    <div class="mt-3">
      <label class="form-label">Address</label>
      <div class="entity-sheet">
        <div>${entity?.addresses?.[0]?.addressLine1 || 'No address available'}</div>
        <div class="entity-meta mt-1">${entity?.addresses?.[0]?.city || ''} ${entity?.addresses?.[0]?.country ? `• ${entity.addresses[0].country}` : ''}</div>
      </div>
    </div>
  `;
}

function fillReadonlyField(form, fieldName, value) {
  const field = form.elements[fieldName];
  if (field) {
    field.value = value ?? '';
  }
}

function bindAppointmentFormEnhancements(form, entity) {
  const providerField = form.elements.healthProviderId;
  const doctorField = form.elements.doctorId;
  const userField = form.elements.userId;
  const dateField = form.elements.scheduledDate;
  const timeField = form.elements.scheduledTime;
  const notePresetField = form.elements.notePreset;
  const noteField = form.elements.note;
  const slotHint = form.querySelector('[data-slot-hint]');
  const allDoctors = appState.doctors.filter((doctor) => doctor.doctorEntityId);

  const syncNote = () => {
    noteField.value = notePresetField.value || entity?.note || APPOINTMENT_NOTE_PRESETS[0];
  };

  const refreshDoctorOptions = () => {
    const providerId = Number(providerField.value || 0);
    const provider = appState.providers.find((item) => item.id === providerId);
    const linkedDoctorIds = new Set((provider?.raw?.doctors || []).map((doctor) => doctor.id).filter(Boolean));
    const availableDoctors = linkedDoctorIds.size
      ? allDoctors.filter((doctor) => linkedDoctorIds.has(doctor.doctorEntityId) || linkedDoctorIds.has(doctor.id))
      : allDoctors;
    const currentDoctorId = doctorField.value;

    doctorField.innerHTML = `
      <option value="">Select doctor</option>
      ${availableDoctors.map((doctor) => `<option value="${doctor.doctorEntityId}" ${String(doctor.doctorEntityId) === String(currentDoctorId) ? 'selected' : ''}>${doctor.fullName}</option>`).join('')}
    `;

    if (!availableDoctors.some((doctor) => String(doctor.doctorEntityId) === String(currentDoctorId))) {
      doctorField.value = availableDoctors[0]?.doctorEntityId || '';
    }
  };

  const refreshSlots = async () => {
    const doctorId = Number(doctorField.value || 0);
    const patientId = Number(userField.value || 0);
    const selectedDate = dateField.value;
    const currentValue = timeField.value;

    const busyTimes = new Set();
    if (doctorId && patientId) {
      try {
        const payload = await apiRequest(`/core/schedule/${doctorId}/busy-times/${patientId}`);
        (payload.data || []).forEach((item) => {
          const itemDate = item.time?.slice(0, 10);
          const itemTime = item.time ? item.time.slice(11, 16) : '';
          if (itemDate === selectedDate && itemTime) {
            busyTimes.add(itemTime);
          }
        });
      } catch (error) {
        slotHint.textContent = 'Unable to load busy slots right now. You can still choose a time.';
      }
    }

    timeField.innerHTML = APPOINTMENT_TIME_OPTIONS.map((option) => {
      const disabled = busyTimes.has(option);
      return `<option value="${option}" ${option === currentValue ? 'selected' : ''} ${disabled ? 'disabled' : ''}>${option}${disabled ? ' • unavailable' : ''}</option>`;
    }).join('');

    const firstAvailable = [...timeField.options].find((option) => !option.disabled);
    if (timeField.selectedOptions[0]?.disabled && firstAvailable) {
      timeField.value = firstAvailable.value;
    }

    slotHint.textContent = doctorId && patientId
      ? `${busyTimes.size} unavailable slot(s) hidden for the selected doctor and patient.`
      : 'Select doctor and patient to see available time slots.';
  };

  notePresetField.addEventListener('change', syncNote);
  providerField.addEventListener('change', () => {
    refreshDoctorOptions();
    refreshSlots();
  });
  doctorField.addEventListener('change', refreshSlots);
  userField.addEventListener('change', refreshSlots);
  dateField.addEventListener('change', refreshSlots);
  syncNote();
  refreshDoctorOptions();
  refreshSlots();
}

function bindArticleFormEnhancements(form, entity) {
  const categoryField = form.elements.category;
  const templateField = form.elements.articleTemplate;

  const syncArticle = () => {
    const templates = ARTICLE_TEMPLATE_PRESETS[categoryField.value] || [];
    if (!templates.length) {
      return;
    }

    const useCurrent = templateField.value === '__current__' && entity?.title && entity?.content;
    templateField.innerHTML = `
      ${entity?.title && entity?.content ? `<option value="__current__" ${useCurrent ? 'selected' : ''}>Keep current content</option>` : ''}
      ${templates.map((template) => `
        <option value="${template.id}" ${(!useCurrent && template.id === (templateField.value || templates[0].id)) ? 'selected' : ''}>${template.label}</option>
      `).join('')}
    `;

    if (useCurrent) {
      fillReadonlyField(form, 'title', entity.title);
      fillReadonlyField(form, 'content', entity.content);
      return;
    }

    const selectedTemplate = getArticleTemplateById(categoryField.value, templateField.value || templates[0].id);
    fillReadonlyField(form, 'title', selectedTemplate?.title || entity?.title || '');
    fillReadonlyField(form, 'content', selectedTemplate?.content || entity?.content || '');
  };

  categoryField.addEventListener('change', syncArticle);
  templateField.addEventListener('change', syncArticle);
  syncArticle();
}

function bindMedicationFormEnhancements(form, entity, isEdit) {
  const templateField = form.elements.medicationTemplate;

  const syncMedication = () => {
    const selectedId = Number(templateField.value || 0);
    const template = appState.medications.find((item) => item.id === selectedId);
    if (template) {
      fillReadonlyField(form, 'name', isEdit ? template.name : `${template.name} copy`);
      fillReadonlyField(form, 'imageUrl', template.imageUrl || '');
      fillReadonlyField(form, 'description', template.description || 'Medication copied from an existing catalog entry.');
      if (!entity?.mfgDate) fillReadonlyField(form, 'mfgDate', template.mfgDate ? template.mfgDate.slice(0, 10) : '');
      if (!entity?.expDate) fillReadonlyField(form, 'expDate', template.expDate ? template.expDate.slice(0, 10) : '');
      return;
    }

    fillReadonlyField(form, 'name', entity?.name || `Medication draft ${Date.now().toString().slice(-4)}`);
    fillReadonlyField(form, 'imageUrl', entity?.imageUrl || '');
    fillReadonlyField(form, 'description', entity?.description || 'Medication entry prepared for catalog review.');
  };

  templateField.addEventListener('change', syncMedication);
  syncMedication();
}

function bindUserFormEnhancements(form, entityType, entity, isEdit) {
  const presetField = form.elements.profilePreset;
  if (!presetField) {
    return;
  }

  const presets = entityType === 'doctors' ? DOCTOR_PRESETS : PATIENT_PRESETS;
  let initialized = false;
  const applyPreset = () => {
    const preset = getPresetById(presets, presetField.value) || presets[0];
    if (isEdit && entity?.id && !initialized) {
      initialized = true;
      fillReadonlyField(form, 'password', '');
      return;
    }

    const generated = buildIdentityValues(entityType, preset);
    fillReadonlyField(form, 'firstName', generated.firstName);
    fillReadonlyField(form, 'lastName', generated.lastName);
    fillReadonlyField(form, 'phone', generated.phone);
    fillReadonlyField(form, 'email', generated.email);
    fillReadonlyField(form, 'username', generated.username);
    fillReadonlyField(form, 'password', generated.password);
    fillReadonlyField(form, 'avatarUrl', generated.avatarUrl || 'https://t4.ftcdn.net/jpg/05/49/98/39/360_F_549983970_bRCkYfk0P6PP5fKbMhZMIb07mCJ6esXL.jpg');
    if (form.elements.gender) {
      form.elements.gender.value = generated.gender;
    }
    if (entityType === 'doctors') {
      fillReadonlyField(form, 'experience', generated.experience);
      fillReadonlyField(form, 'qualification', generated.qualification);
      fillReadonlyField(form, 'about', generated.about);
      if (form.elements.specialization) {
        form.elements.specialization.value = generated.specialization;
      }
    }
    initialized = true;
  };

  presetField.addEventListener('change', applyPreset);
  applyPreset();
}

function bindEntityFormEnhancements(entityType, entity, isEdit) {
  const form = dom.entityForm;
  if (!form) {
    return;
  }

  if (entityType === 'appointments') {
    bindAppointmentFormEnhancements(form, entity);
    return;
  }

  if (entityType === 'articles') {
    bindArticleFormEnhancements(form, entity);
    return;
  }

  if (entityType === 'medications') {
    bindMedicationFormEnhancements(form, entity, isEdit);
    return;
  }

  bindUserFormEnhancements(form, entityType, entity, isEdit);
}

function serializeForm(formElement) {
  const formData = new FormData(formElement);
  return Object.fromEntries(formData.entries());
}

function exportCurrentTable(format = 'csv') {
  const items = getFilteredEntities();
  if (!items.length) {
    showAlert('No data available to export.', 'danger');
    return;
  }

  if (appState.activeTab === 'doctors') {
    const rows = [
      ['ID', 'Full name', 'Email', 'Phone', 'Specialization', 'Experience', 'Rating'],
      ...items.map((doctor) => [
        doctor.id,
        doctor.fullName,
        doctor.email,
        doctor.phone,
        getSpecializationLabel(doctor.specialization),
        doctor.doctorProfile.experience ?? '',
        doctor.doctorProfile.rating ?? ''
      ])
    ];
    if (format === 'xlsx') {
      downloadXlsx('doctors.xlsx', rows, { sheetName: 'Doctors' });
    } else {
      downloadCsv('doctors.csv', rows);
    }
  } else if (appState.activeTab === 'patients') {
    const rows = [
      ['ID', 'Full name', 'Email', 'Phone', 'Gender', 'Date of birth', 'Status'],
      ...items.map((patient) => [
        patient.id,
        patient.fullName,
        patient.email,
        patient.phone,
        getGenderLabel(patient.gender),
        formatDate(patient.dateOfBirth),
        formatEnumLabel(patient.status)
      ])
    ];
    if (format === 'xlsx') {
      downloadXlsx('patients.xlsx', rows, { sheetName: 'Patients' });
    } else {
      downloadCsv('patients.csv', rows);
    }
  } else if (appState.activeTab === 'articles') {
    const rows = [
      ['ID', 'Title', 'Author', 'Category', 'Status', 'Views', 'Comments'],
      ...items.map((article) => [
        article.id,
        article.title,
        article.username,
        getArticleCategoryLabel(article.category),
        getArticleStatusLabel(article.status),
        article.viewCount || 0,
        article.commentCount || 0
      ])
    ];
    if (format === 'xlsx') {
      downloadXlsx('articles.xlsx', rows, { sheetName: 'Articles' });
    } else {
      downloadCsv('articles.csv', rows);
    }
  } else if (appState.activeTab === 'medications') {
    const rows = [
      ['ID', 'Medication name', 'Description', 'Manufacturing date', 'Expiry date', 'Status'],
      ...items.map((medication) => [
        medication.id,
        medication.name,
        medication.description,
        formatDate(medication.mfgDate),
        formatDate(medication.expDate),
        getMedicationStatusLabel(medication.inventoryStatus)
      ])
    ];
    if (format === 'xlsx') {
      downloadXlsx('medications.xlsx', rows, { sheetName: 'Medications' });
    } else {
      downloadCsv('medications.csv', rows);
    }
  } else {
    const rows = [
      ['ID', 'Doctor', 'Patient', 'Provider', 'Type', 'Time', 'Status', 'Note'],
      ...items.map((appointment) => [
        appointment.id,
        appointment.doctorName,
        appointment.patientName,
        appointment.providerName,
        appointment.appointmentTypeLabel,
        formatDateTime(appointment.scheduledAt),
        appointment.statusLabel,
        appointment.note
      ])
    ];
    if (format === 'xlsx') {
      downloadXlsx('appointments.xlsx', rows, { sheetName: 'Appointments' });
    } else {
      downloadCsv('appointments.csv', rows);
    }
  }

  showAlert(`Data exported successfully as ${format.toUpperCase()}.`);
}

async function fetchDoctors() {
  const payload = await apiRequest('/core/users/doctors');
  return (payload.data || []).map(normalizeDoctor).sort((left, right) => left.id - right.id);
}

async function fetchPatients() {
  const payload = await apiRequest('/core/users/patients');
  return (payload.data || []).map(normalizePatient).sort((left, right) => left.id - right.id);
}

async function fetchAppointments() {
  const payload = await apiRequest('/core/appointments/all');
  return (payload.data || []).map(normalizeAppointment).sort((left, right) => left.id - right.id);
}

async function fetchArticles() {
  const payload = await apiRequest('/core/articles/get-all');
  return (payload.data || []).map(normalizeArticle).sort((left, right) => left.id - right.id);
}

async function fetchProviders() {
  const payload = await apiRequest('/core/health-providers/all');
  return (payload.data || []).map(normalizeProvider).sort((left, right) => left.name.localeCompare(right.name));
}

async function refreshAllData() {
  setLoadingState(true);
  try {
    const [articles, doctors, patients, appointments, providers] = await Promise.all([
      fetchArticles(),
      fetchDoctors(),
      fetchPatients(),
      fetchAppointments(),
      fetchProviders()
    ]);
    appState.articles = articles;
    appState.doctors = doctors;
    appState.patients = patients;
    appState.appointments = appointments;
    appState.providers = providers;
    appState.lastSyncedAt = new Date();
    render();
  } catch (error) {
    showAlert(error.message || 'Unable to load data.', 'danger');
  } finally {
    setLoadingState(false);
  }
}

async function createOrUpdateUser(entityType, formValues, entityId) {
  const currentCollection = entityType === 'doctors' ? appState.doctors : appState.patients;
  let currentUser = currentCollection.find((item) => item.id === entityId) || {};

  if (appState.modalMode === 'create') {
    const role = entityType === 'doctors' ? 'DOCTOR' : 'USER';
    const registerPayload = buildRegisterPayload(formValues, role);
    const registerResponse = await apiRequest('/core/auth/register', {
      method: 'POST',
      includeAuth: false,
      body: registerPayload
    });
    currentUser = normalizeDoctor(registerResponse.user || currentUser);
    if (!currentUser.id && registerPayload.email) {
      const lookupPayload = await apiRequest(`/core/users/email?email=${encodeURIComponent(registerPayload.email)}`);
      currentUser = entityType === 'doctors' ? normalizeDoctor(lookupPayload.data) : normalizePatient(lookupPayload.data);
    }
    if (entityType === 'patients') {
      currentUser = normalizePatient(registerResponse.user || currentUser);
    }
  }

  const updatePayload = buildUserUpdatePayload(formValues, currentUser);
  const endpoint = entityType === 'doctors'
    ? `/core/users/update-doctor?doctorId=${currentUser.id || entityId}`
    : `/core/users/update-user?userId=${currentUser.id || entityId}`;

  const response = await apiRequest(endpoint, {
    method: 'POST',
    body: updatePayload
  });

  return response.data;
}

async function createOrUpdateAppointment(formValues, entityId) {
  const currentAppointment = appState.appointments.find((item) => item.id === entityId) || {};
  const payload = buildAppointmentPayload(formValues, currentAppointment);
  const endpoint = appState.modalMode === 'create' ? '/core/appointments/create' : '/core/appointments/update';
  const method = appState.modalMode === 'create' ? 'POST' : 'PUT';
  const response = await apiRequest(endpoint, {
    method,
    body: payload
  });

  return response.data;
}

async function createOrUpdateArticle(formValues, entityId) {
  const currentArticle = appState.articles.find((item) => item.id === entityId) || {};
  const payload = buildArticlePayload(formValues, currentArticle);
  const currentUserId = window.localStorage.getItem('userId');

  if (!currentUserId) {
    throw new Error('Unable to determine the current account.');
  }

  const endpoint = appState.modalMode === 'create'
    ? `/core/articles/create?userId=${currentUserId}`
    : `/core/articles/update?userId=${currentUserId}`;

  const response = await apiRequest(endpoint, {
    method: 'POST',
    body: payload
  });

  return response.data;
}

async function createOrUpdateMedication(formValues, entityId) {
  const currentMedication = appState.medications.find((item) => item.id === entityId) || {};
  const payload = buildMedicationPayload(formValues, currentMedication);
  const endpoint = appState.modalMode === 'create'
    ? '/core/appointments/medication/create'
    : '/core/appointments/medication/update';
  const method = appState.modalMode === 'create' ? 'POST' : 'PUT';

  const response = await apiRequest(endpoint, {
    method,
    body: payload
  });

  return response.data;
}

async function handleEntitySubmit(event) {
  event.preventDefault();
  const formValues = serializeForm(dom.entityForm);
  const entityType = dom.entityForm.dataset.entityType;
  const entityId = Number(dom.entityForm.dataset.entityId || 0);

  setLoadingState(true);
  try {
    let savedEntity;
    if (entityType === 'appointments') {
      savedEntity = await createOrUpdateAppointment(formValues, entityId);
    } else if (entityType === 'articles') {
      savedEntity = await createOrUpdateArticle(formValues, entityId);
    } else if (entityType === 'medications') {
      savedEntity = await createOrUpdateMedication(formValues, entityId);
    } else {
      savedEntity = await createOrUpdateUser(entityType, formValues, entityId);
    }

    markEntityAsRecentlyTouched(entityType, savedEntity?.id || entityId);

    bootstrap.Modal.getOrCreateInstance(dom.entityModal).hide();
    await refreshAllData();
    showAlert(`${appState.modalMode === 'create' ? 'Created' : 'Updated'} ${getTabLabel(entityType).toLowerCase()} successfully.`);
  } catch (error) {
    showAlert(error.message || 'Unable to save data.', 'danger');
  } finally {
    setLoadingState(false);
  }
}

async function deleteEntity(entityId) {
  const confirmed = window.confirm(`Delete ${getTabLabel(appState.activeTab).toLowerCase()} #${entityId}?`);
  if (!confirmed) {
    return;
  }

  setLoadingState(true);
  try {
    if (appState.activeTab === 'doctors') {
      await apiRequest(`/core/users/delete-doctor?doctorId=${entityId}`);
    } else if (appState.activeTab === 'patients') {
      await apiRequest(`/core/users/delete-user?userId=${entityId}`);
    } else if (appState.activeTab === 'articles') {
      const currentUserId = window.localStorage.getItem('userId');
      if (!currentUserId) {
        throw new Error('Unable to determine the current account.');
      }
      await apiRequest(`/core/articles/delete?userId=${currentUserId}&id=${entityId}`, { method: 'DELETE' });
    } else if (appState.activeTab === 'medications') {
      throw new Error('This item cannot be deleted from this screen yet.');
    } else {
      await apiRequest(`/core/appointments/delete/${entityId}`, { method: 'DELETE' });
    }
    await refreshAllData();
    showAlert(`Deleted ${getTabLabel(appState.activeTab).toLowerCase()} #${entityId}.`);
  } catch (error) {
    showAlert(error.message || 'Unable to delete the record.', 'danger');
  } finally {
    setLoadingState(false);
  }
}

function openDoctorScheduleExportModal(doctorId) {
  appState.exportingDoctorId = doctorId;
  const { startDate, endDate } = getCurrentMonthRange();
  dom.doctorExportStartDate.value = startDate;
  dom.doctorExportEndDate.value = endDate;
  bootstrap.Modal.getOrCreateInstance(dom.doctorExportModal).show();
}

async function exportDoctorSchedule(doctorId, { startDate, endDate }) {
  let path = `${DOCTOR_SCHEDULE_EXPORT}${doctorId}?startDate=${startDate}T00:00:00`;
  if (endDate) {
    path += `&endDate=${endDate}T23:59:59`;
  }

  const { blob, response } = await downloadBlob(path.replace(HOST, ''), { method: 'GET' });
  const blobUrl = window.URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  const disposition = response.headers.get('Content-Disposition') || '';
  const filenameMatch = disposition.match(/filename="?([^"]+)"?/);
  anchor.href = blobUrl;
  anchor.download = filenameMatch?.[1] || `doctor_schedule_${doctorId}.xlsx`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.URL.revokeObjectURL(blobUrl);
}

function openAppointmentExportModal(appointmentId) {
  appState.exportingAppointmentId = appointmentId;
  dom.appointmentExportLanguage.value = 'en';
  bootstrap.Modal.getOrCreateInstance(dom.appointmentExportModal).show();
}

async function exportAppointment(appointmentId, lang) {
  const { blob } = await downloadBlob(`${APPOINTMENT_EXPORT}${appointmentId}?lang=${lang}`.replace(HOST, ''), {
    method: 'GET'
  });
  const blobUrl = window.URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = blobUrl;
  anchor.download = `appointment_${appointmentId}.pdf`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.URL.revokeObjectURL(blobUrl);
}

async function handleDoctorExportSubmit(event) {
  event.preventDefault();
  const startDate = dom.doctorExportStartDate.value;
  const endDate = dom.doctorExportEndDate.value;

  if (!startDate) {
    showAlert('Choose a start date before exporting.', 'danger');
    return;
  }

  if (endDate && endDate < startDate) {
    showAlert('The end date must be on or after the start date.', 'danger');
    return;
  }

  setLoadingState(true);
  try {
    await exportDoctorSchedule(appState.exportingDoctorId, { startDate, endDate });
    bootstrap.Modal.getOrCreateInstance(dom.doctorExportModal).hide();
    showAlert('Doctor schedule exported successfully.');
  } catch (error) {
    showAlert(error.message || 'Doctor export failed.', 'danger');
  } finally {
    setLoadingState(false);
  }
}

async function handleAppointmentExportSubmit(event) {
  event.preventDefault();
  setLoadingState(true);

  try {
    await exportAppointment(appState.exportingAppointmentId, dom.appointmentExportLanguage.value);
    bootstrap.Modal.getOrCreateInstance(dom.appointmentExportModal).hide();
    showAlert(`Appointment form exported in ${dom.appointmentExportLanguage.value === 'vie' ? 'Vietnamese' : 'English'}.`);
  } catch (error) {
    showAlert(error.message || 'Appointment export failed.', 'danger');
  } finally {
    setLoadingState(false);
  }
}

function bindEvents() {
  dom.globalSearch.addEventListener('input', (event) => {
    appState.searchTerm = event.target.value;
    appState.page = 1;
    render();
  });

  dom.secondaryFilter.addEventListener('change', (event) => {
    appState.filterValue = event.target.value;
    appState.page = 1;
    render();
  });

  dom.primaryActionBtn.addEventListener('click', () => {
    openEntityModal('create', appState.activeTab);
  });

  dom.exportCsvBtn.addEventListener('click', () => exportCurrentTable('csv'));
  dom.exportXlsxBtn.addEventListener('click', () => exportCurrentTable('xlsx'));
  dom.reloadBtn.addEventListener('click', refreshAllData);

  document.querySelectorAll('.pill-tab, .sidebar-tab').forEach((button) => {
    button.addEventListener('click', () => {
      appState.activeTab = button.dataset.tab;
      appState.filterValue = 'ALL';
      appState.searchTerm = '';
      appState.page = 1;
      dom.globalSearch.value = '';
      dom.globalSearch.placeholder = '';
      window.location.hash = appState.activeTab;
      render();
    });
  });

  dom.paginationList.addEventListener('click', (event) => {
    const targetButton = event.target.closest('[data-page]');
    if (!targetButton) {
      return;
    }
    appState.page = Number(targetButton.dataset.page);
    render();
  });

  dom.tableBody.addEventListener('click', async (event) => {
    const targetButton = event.target.closest('[data-action]');
    const targetRow = event.target.closest('tr[data-entity-id]');

    if (!targetButton) {
      if (targetRow) {
        openDetailModal(Number(targetRow.dataset.entityId));
      }
      return;
    }

    const entityId = Number(targetButton.dataset.id);
    const action = targetButton.dataset.action;

    if (action === 'edit') {
      openEntityModal('edit', appState.activeTab, entityId);
      return;
    }

    if (action === 'delete') {
      await deleteEntity(entityId);
      return;
    }

    if (action === 'export-doctor') {
      openDoctorScheduleExportModal(entityId);
      return;
    }

    if (action === 'export-appointment') {
      openAppointmentExportModal(entityId);
    }
  });

  dom.entityForm.addEventListener('submit', handleEntitySubmit);
  dom.doctorExportForm.addEventListener('submit', handleDoctorExportSubmit);
  dom.appointmentExportForm.addEventListener('submit', handleAppointmentExportSubmit);
}

async function initialize() {
  if (!requireRole(['ADMIN'])) {
    return;
  }

  cacheDom();
  attachLogoutHandler();
  bindEvents();
  render();
  await refreshAllData();
}

document.addEventListener('DOMContentLoaded', initialize);
