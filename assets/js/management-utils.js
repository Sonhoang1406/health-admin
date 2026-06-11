export const SPECIALIZATIONS = ['NEUROLOGIST', 'PEDIATRICIAN', 'DIETICIAN', 'PSYCHOLOGIST'];
export const APPOINTMENT_STATUSES = ['PENDING', 'SCHEDULED', 'COMPLETED', 'CANCELLED'];
export const APPOINTMENT_TYPES = ['IN_PERSON', 'TELEMEDICINE'];
export const GENDERS = ['MALE', 'FEMALE', 'OTHER'];
export const ARTICLE_CATEGORIES = ['FITNESS', 'NUTRITION', 'MENTAL_HEALTH', 'LIFESTYLE'];
export const ARTICLE_STATUSES = ['DRAFT', 'PUBLISHED'];
export const MEDICATION_FILTERS = ['ALL', 'AVAILABLE', 'EXPIRING_SOON', 'EXPIRED'];

export function resolveApiBaseUrl({ hostname = '', storedUrl = '' } = {}) {
  const trimmedStoredUrl = storedUrl.trim();
  if (trimmedStoredUrl) {
    return trimmedStoredUrl.replace(/\/$/, '');
  }

  // Old local defaults kept for manual rollback if needed:
  // if (['localhost', '127.0.0.1'].includes(hostname)) {
  //   return 'http://localhost:8080/api/v1';
  // }
  //
  // Mobile Flutter app base URLs currently use:
  // https://son.ndwcdy.me/api/v1/core
  // Admin web keeps `/core/...` in request paths, so the shared host must stop at `/api/v1`.
  return 'https://son.ndwcdy.me/api/v1';
}

export function normalizeText(value) {
  return String(value ?? '')
    .trim()
    .toLowerCase();
}

export function formatEnumLabel(value, fallback = 'Not specified') {
  const normalizedValue = String(value ?? '').trim();
  if (!normalizedValue || normalizedValue === '-') {
    return fallback;
  }

  return normalizedValue
    .toLowerCase()
    .split('_')
    .filter(Boolean)
    .map((part) => part[0].toUpperCase() + part.slice(1))
    .join(' ');
}

export function paginateItems(items, page = 1, pageSize = 8) {
  const safePage = Math.max(page, 1);
  const totalPages = Math.max(1, Math.ceil(items.length / pageSize));
  const normalizedPage = Math.min(safePage, totalPages);
  const startIndex = (normalizedPage - 1) * pageSize;

  return {
    currentPage: normalizedPage,
    totalPages,
    pageItems: items.slice(startIndex, startIndex + pageSize)
  };
}

export function getInitials(fullName) {
  const parts = String(fullName ?? '')
    .split(/\s+/)
    .filter(Boolean);
  return parts.slice(0, 2).map((part) => part[0].toUpperCase()).join('') || 'HM';
}

export function formatDate(value) {
  if (!value) {
    return 'N/A';
  }

  const parsedDate = new Date(value);
  if (Number.isNaN(parsedDate.getTime())) {
    return 'N/A';
  }

  return new Intl.DateTimeFormat('en-US', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric'
  }).format(parsedDate);
}

export function formatDateTime(value) {
  if (!value) {
    return 'N/A';
  }

  const parsedDate = new Date(value);
  if (Number.isNaN(parsedDate.getTime())) {
    return 'N/A';
  }

  return new Intl.DateTimeFormat('en-US', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  }).format(parsedDate);
}

export function getAppointmentTypeLabel(type) {
  const normalizedType = String(type || '').trim().toUpperCase();

  if (normalizedType === 'IN_PERSON') {
    return 'Direct visit';
  }

  if (normalizedType === 'TELEMEDICINE') {
    return 'Remote consultation';
  }

  if (!normalizedType || normalizedType === '-') {
    return 'Not specified';
  }

  return formatEnumLabel(normalizedType);
}

export function getAppointmentStatusLabel(status) {
  const normalizedStatus = String(status || '').trim().toUpperCase();

  if (normalizedStatus === 'PENDING') {
    return 'Pending';
  }

  if (normalizedStatus === 'SCHEDULED') {
    return 'Scheduled';
  }

  if (normalizedStatus === 'COMPLETED') {
    return 'Completed';
  }

  if (normalizedStatus === 'CANCELLED') {
    return 'Cancelled';
  }

  if (!normalizedStatus || normalizedStatus === '-') {
    return 'Not specified';
  }

  return formatEnumLabel(normalizedStatus);
}

export function getGenderLabel(gender) {
  return formatEnumLabel(gender);
}

export function getSpecializationLabel(specialization) {
  if (String(specialization || '').trim().toUpperCase() === 'UNASSIGNED') {
    return 'Not assigned';
  }

  return formatEnumLabel(specialization);
}

export function getArticleCategoryLabel(category) {
  return formatEnumLabel(category);
}

export function getArticleStatusLabel(status) {
  return formatEnumLabel(status);
}

export function getMedicationStatusLabel(status) {
  return formatEnumLabel(status);
}

export function toDateTimeLocalValue(value) {
  if (!value) {
    return '';
  }

  const parsedDate = new Date(value);
  if (Number.isNaN(parsedDate.getTime())) {
    return '';
  }

  const offset = parsedDate.getTimezoneOffset();
  const normalized = new Date(parsedDate.getTime() - offset * 60_000);
  return normalized.toISOString().slice(0, 16);
}

export function buildRegisterPayload(formValues, role) {
  return {
    email: formValues.email.trim(),
    username: formValues.username.trim(),
    password: formValues.password,
    role
  };
}

export function buildUserUpdatePayload(formValues, currentUser = {}) {
  const payload = {
    id: currentUser.id,
    first_name: formValues.firstName.trim() || null,
    last_name: formValues.lastName.trim() || null,
    date_of_birth: formValues.dateOfBirth || null,
    gender: formValues.gender || null,
    avatar_url: formValues.avatarUrl.trim() || null,
    account: {
      username: formValues.username.trim() || currentUser.username || null,
      email: formValues.email.trim(),
      password: formValues.password?.trim() ? formValues.password : null,
      phone: formValues.phone.trim() || null
    },
    doctor_profile: null
  };

  const existingAddress = currentUser.addresses?.[0];
  if (existingAddress && (formValues.addressLine1 || formValues.city || formValues.country)) {
    payload.addresses = [{
      id: existingAddress.id,
      address_line1: formValues.addressLine1.trim() || null,
      address_line2: formValues.addressLine2.trim() || null,
      city: formValues.city.trim() || null,
      region: formValues.region.trim() || null,
      postal_code: formValues.postalCode.trim() || null,
      country: formValues.country.trim() || null,
      is_default: 1
    }];
  }

  if (formValues.entityType === 'doctors') {
    payload.doctor_profile = {
      id: currentUser.doctorProfile?.id || null,
      specialization: formValues.specialization || null,
      experience: formValues.experience ? Number(formValues.experience) : null,
      qualification: formValues.qualification.trim() || null,
      rating: currentUser.doctorProfile?.rating ?? null,
      about: formValues.about.trim() || null
    };
  }

  return payload;
}

export function buildAppointmentPayload(formValues, currentAppointment = {}) {
  const scheduledAt = formValues.scheduledAt
    || (formValues.scheduledDate && formValues.scheduledTime
      ? new Date(`${formValues.scheduledDate}T${formValues.scheduledTime}`).toISOString()
      : null);

  return {
    id: currentAppointment.id,
    note: formValues.note.trim() || null,
    user_id: Number(formValues.userId),
    doctor_id: Number(formValues.doctorId),
    health_provider_id: Number(formValues.healthProviderId),
    appointment_type: formValues.appointmentType,
    scheduled_at: scheduledAt,
    status: formValues.status
  };
}

export function buildArticlePayload(formValues, currentArticle = {}) {
  return {
    id: currentArticle.id,
    title: formValues.title.trim(),
    content: formValues.content.trim(),
    category: formValues.category,
    media: []
  };
}

export function buildMedicationPayload(formValues, currentMedication = {}) {
  return {
    id: currentMedication.id,
    name: formValues.name.trim(),
    image_url: formValues.imageUrl.trim() || null,
    description: formValues.description.trim() || null,
    mfg_date: formValues.mfgDate || null,
    exp_date: formValues.expDate || null
  };
}

export function filterDoctors(doctors, searchTerm = '', specialization = 'ALL') {
  const normalizedSearch = normalizeText(searchTerm);

  return doctors.filter((doctor) => {
    const matchesSearch = [
      doctor.fullName,
      doctor.email,
      doctor.phone,
      doctor.specialization,
      doctor.qualification,
      doctor.about
    ].some((field) => normalizeText(field).includes(normalizedSearch));

    const matchesSpecialization = specialization === 'ALL' || doctor.specialization === specialization;
    return matchesSearch && matchesSpecialization;
  });
}

export function filterPatients(patients, searchTerm = '', status = 'ALL') {
  const normalizedSearch = normalizeText(searchTerm);

  return patients.filter((patient) => {
    const matchesSearch = [
      patient.fullName,
      patient.email,
      patient.phone,
      patient.gender,
      patient.status
    ].some((field) => normalizeText(field).includes(normalizedSearch));

    const matchesStatus = status === 'ALL' || patient.status === status;
    return matchesSearch && matchesStatus;
  });
}

export function filterAppointments(appointments, { searchTerm = '', status = 'ALL' } = {}) {
  const normalizedSearch = normalizeText(searchTerm);

  return appointments.filter((appointment) => {
    const matchesSearch = [
      appointment.id,
      appointment.doctorName,
      appointment.patientName,
      appointment.providerName,
      appointment.appointmentType,
      appointment.status,
      appointment.note
    ].some((field) => normalizeText(field).includes(normalizedSearch));

    const matchesStatus = status === 'ALL' || appointment.status === status;
    return matchesSearch && matchesStatus;
  });
}

export function filterArticles(articles, { searchTerm = '', category = 'ALL' } = {}) {
  const normalizedSearch = normalizeText(searchTerm);

  return articles.filter((article) => {
    const matchesSearch = [
      article.id,
      article.title,
      article.content,
      article.username,
      article.category,
      article.status
    ].some((field) => normalizeText(field).includes(normalizedSearch));

    const matchesCategory = category === 'ALL' || article.category === category;
    return matchesSearch && matchesCategory;
  });
}

function medicationStatusMatches(medication, status) {
  if (status === 'ALL') {
    return true;
  }

  const expDate = medication.expDate ? new Date(medication.expDate) : null;
  if (!expDate || Number.isNaN(expDate.getTime())) {
    return status === 'AVAILABLE';
  }

  const today = new Date();
  const normalizedToday = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const normalizedExpDate = new Date(expDate.getFullYear(), expDate.getMonth(), expDate.getDate());
  const diffDays = Math.ceil((normalizedExpDate.getTime() - normalizedToday.getTime()) / 86_400_000);

  if (status === 'EXPIRED') {
    return diffDays < 0;
  }

  if (status === 'EXPIRING_SOON') {
    return diffDays >= 0 && diffDays <= 30;
  }

  return diffDays > 30;
}

export function filterMedications(medications, { searchTerm = '', status = 'ALL' } = {}) {
  const normalizedSearch = normalizeText(searchTerm);

  return medications.filter((medication) => {
    const matchesSearch = [
      medication.id,
      medication.name,
      medication.description,
      medication.inventoryStatus
    ].some((field) => normalizeText(field).includes(normalizedSearch));

    return matchesSearch && medicationStatusMatches(medication, status);
  });
}

export function computeOverview({ doctors, patients, appointments, articles = [], medications = [] }) {
  const today = new Date().toISOString().slice(0, 10);
  const scheduledToday = appointments.filter((appointment) => appointment.scheduledAt?.startsWith(today));
  const completedAppointments = appointments.filter((appointment) => appointment.status === 'COMPLETED');

  return {
    doctorCount: doctors.length,
    patientCount: patients.length,
    appointmentCount: appointments.length,
    articleCount: articles.length,
    medicationCount: medications.length,
    scheduledTodayCount: scheduledToday.length,
    activePatientCount: patients.filter((patient) => patient.status === 'ACTIVE').length,
    completionRate: appointments.length ? Math.round((completedAppointments.length / appointments.length) * 100) : 0
  };
}

export function normalizeArticle(rawArticle = {}) {
  return {
    id: rawArticle.id,
    title: rawArticle.title || '',
    content: rawArticle.content || '',
    category: rawArticle.category || 'LIFESTYLE',
    status: rawArticle.status || 'DRAFT',
    userId: rawArticle.userId || rawArticle.user_id || null,
    username: rawArticle.username || 'Unknown author',
    userAvatar: rawArticle.userAvatar || rawArticle.user_avatar || '',
    votes: rawArticle.votes || [],
    comments: rawArticle.comments || [],
    media: rawArticle.media || [],
    upVoteCount: rawArticle.upVoteCount ?? rawArticle.up_vote_count ?? 0,
    downVoteCount: rawArticle.downVoteCount ?? rawArticle.down_vote_count ?? 0,
    commentCount: rawArticle.commentCount ?? rawArticle.comment_count ?? 0,
    viewCount: rawArticle.viewCount ?? rawArticle.view_count ?? 0,
    raw: rawArticle
  };
}

export function normalizeMedication(rawMedication = {}) {
  const mfgDate = rawMedication.mfgDate || rawMedication.mfg_date || '';
  const expDate = rawMedication.expDate || rawMedication.exp_date || '';
  const parsedExpDate = expDate ? new Date(expDate) : null;
  const today = new Date();
  const normalizedToday = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const normalizedExpDate = parsedExpDate && !Number.isNaN(parsedExpDate.getTime())
    ? new Date(parsedExpDate.getFullYear(), parsedExpDate.getMonth(), parsedExpDate.getDate())
    : null;
  const diffDays = normalizedExpDate
    ? Math.ceil((normalizedExpDate.getTime() - normalizedToday.getTime()) / 86_400_000)
    : null;

  let inventoryStatus = 'AVAILABLE';
  if (diffDays != null && diffDays < 0) {
    inventoryStatus = 'EXPIRED';
  } else if (diffDays != null && diffDays <= 30) {
    inventoryStatus = 'EXPIRING_SOON';
  }

  return {
    id: rawMedication.id,
    name: rawMedication.name || 'Untitled medication',
    imageUrl: rawMedication.imageUrl || rawMedication.image_url || '',
    description: rawMedication.description || '',
    mfgDate,
    expDate,
    inventoryStatus,
    raw: rawMedication
  };
}

export function normalizeDoctor(rawDoctor = {}) {
  const account = rawDoctor.account || {};
  const doctorProfile = rawDoctor.doctorProfile || rawDoctor.doctor_profile || {};
  const firstName = rawDoctor.firstName || rawDoctor.first_name || '';
  const lastName = rawDoctor.lastName || rawDoctor.last_name || '';

  return {
    id: rawDoctor.id,
    doctorEntityId: doctorProfile.id || null,
    firstName,
    lastName,
    fullName: `${firstName} ${lastName}`.trim() || 'Unnamed doctor',
    email: account.email || rawDoctor.email || '',
    username: account.username || rawDoctor.username || '',
    phone: account.phone || '',
    status: String(account.status || 'ACTIVE'),
    role: account.role || 'DOCTOR',
    gender: rawDoctor.gender || '',
    dateOfBirth: rawDoctor.dateOfBirth || rawDoctor.date_of_birth || '',
    avatarUrl: rawDoctor.avatarUrl || rawDoctor.avatar_url || '',
    addresses: rawDoctor.addresses || [],
    doctorProfile: {
      id: doctorProfile.id || null,
      specialization: doctorProfile.specialization || '',
      experience: doctorProfile.experience ?? null,
      qualification: doctorProfile.qualification || '',
      rating: doctorProfile.rating ?? null,
      about: doctorProfile.about || ''
    },
    specialization: doctorProfile.specialization || 'UNASSIGNED',
    experience: doctorProfile.experience ?? 'N/A',
    qualification: doctorProfile.qualification || 'N/A',
    rating: doctorProfile.rating ?? null,
    about: doctorProfile.about || '',
    raw: rawDoctor
  };
}

export function normalizePatient(rawPatient = {}) {
  const account = rawPatient.account || {};
  const firstName = rawPatient.firstName || rawPatient.first_name || '';
  const lastName = rawPatient.lastName || rawPatient.last_name || '';

  return {
    id: rawPatient.id,
    firstName,
    lastName,
    fullName: `${firstName} ${lastName}`.trim() || 'Unnamed patient',
    email: account.email || rawPatient.email || '',
    username: account.username || rawPatient.username || '',
    phone: account.phone || '',
    status: String(account.status || 'ACTIVE'),
    role: account.role || 'USER',
    gender: rawPatient.gender || '',
    dateOfBirth: rawPatient.dateOfBirth || rawPatient.date_of_birth || '',
    avatarUrl: rawPatient.avatarUrl || rawPatient.avatar_url || '',
    addresses: rawPatient.addresses || [],
    raw: rawPatient
  };
}

export function normalizeProvider(rawProvider = {}) {
  const address = rawProvider.address || {};
  return {
    id: rawProvider.id,
    name: rawProvider.name || 'Unnamed provider',
    description: rawProvider.description || '',
    doctorCount: rawProvider.doctors?.length || 0,
    city: address.city || '',
    addressLine1: address.addressLine1 || '',
    raw: rawProvider
  };
}

export function normalizeAppointment(rawAppointment = {}) {
  const rawDoctor = rawAppointment.doctor || {};
  const rawPatient = rawAppointment.user || rawAppointment.patient || {};
  const doctor = normalizeDoctor(rawDoctor);
  const patient = normalizePatient(rawPatient);
  const provider = normalizeProvider(rawAppointment.healthProvider || rawAppointment.health_provider || {});

  return {
    id: rawAppointment.id,
    doctorId: rawDoctor.id || doctor.doctorEntityId || null,
    doctorName: `${rawDoctor.first_name || rawDoctor.firstName || ''} ${rawDoctor.last_name || rawDoctor.lastName || ''}`.trim() || doctor.fullName,
    userId: rawPatient.id || patient.id,
    patientName: patient.fullName,
    healthProviderId: provider.id,
    providerName: provider.name,
    appointmentType: rawAppointment.appointmentType || rawAppointment.appointment_type || 'IN_PERSON',
    appointmentTypeLabel: getAppointmentTypeLabel(rawAppointment.appointmentType || rawAppointment.appointment_type || 'IN_PERSON'),
    status: rawAppointment.status || 'PENDING',
    statusLabel: getAppointmentStatusLabel(rawAppointment.status || 'PENDING'),
    scheduledAt: rawAppointment.scheduledAt || rawAppointment.scheduled_at || '',
    note: rawAppointment.note || '',
    doctor,
    patient,
    provider,
    raw: rawAppointment
  };
}
