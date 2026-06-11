import test from 'node:test';
import assert from 'node:assert/strict';

import {
  buildAppointmentPayload,
  buildArticlePayload,
  buildMedicationPayload,
  buildRegisterPayload,
  buildUserUpdatePayload,
  computeOverview,
  filterAppointments,
  filterArticles,
  filterDoctors,
  filterMedications,
  normalizeArticle,
  normalizeAppointment,
  normalizeDoctor,
  normalizeMedication,
  normalizePatient,
  paginateItems,
  resolveApiBaseUrl
} from '../assets/js/management-utils.js';

test('resolveApiBaseUrl prefers stored value and normalizes slash', () => {
  assert.equal(
    resolveApiBaseUrl({ hostname: 'localhost', storedUrl: 'http://example.com/api/' }),
    'http://example.com/api'
  );
});

test('resolveApiBaseUrl chooses deployed default in local environment', () => {
  assert.equal(resolveApiBaseUrl({ hostname: 'localhost' }), 'https://son.ndwcdy.me/api/v1');
});

test('normalizeDoctor handles camelCase and snake_case payloads', () => {
  const doctor = normalizeDoctor({
    id: 9,
    first_name: 'An',
    last_name: 'Nguyen',
    account: { email: 'an@example.com', phone: '0123', status: 'ACTIVE' },
    doctor_profile: { specialization: 'NEUROLOGIST', experience: 5, qualification: 'MD' }
  });

  assert.equal(doctor.fullName, 'An Nguyen');
  assert.equal(doctor.specialization, 'NEUROLOGIST');
  assert.equal(doctor.phone, '0123');
});

test('normalizeAppointment extracts nested relations', () => {
  const appointment = normalizeAppointment({
    id: 12,
    doctor: { id: 1, firstName: 'Lan', lastName: 'Tran', account: { email: 'lan@example.com' } },
    user: { id: 2, firstName: 'Minh', lastName: 'Le', account: { email: 'minh@example.com' } },
    health_provider: { id: 3, name: 'Central Clinic' },
    appointment_type: 'IN_PERSON',
    status: 'SCHEDULED'
  });

  assert.equal(appointment.doctorName, 'Lan Tran');
  assert.equal(appointment.patientName, 'Minh Le');
  assert.equal(appointment.providerName, 'Central Clinic');
});

test('filterDoctors filters by search and specialization', () => {
  const doctors = [
    { fullName: 'Lan Tran', email: 'lan@example.com', phone: '', specialization: 'NEUROLOGIST', qualification: '', about: '' },
    { fullName: 'Minh Le', email: 'minh@example.com', phone: '', specialization: 'DIETICIAN', qualification: '', about: '' }
  ];

  const filtered = filterDoctors(doctors, 'lan', 'NEUROLOGIST');
  assert.equal(filtered.length, 1);
  assert.equal(filtered[0].fullName, 'Lan Tran');
});

test('filterAppointments filters by status and search term', () => {
  const appointments = [
    { id: 1, doctorName: 'Lan Tran', patientName: 'A', providerName: 'X', appointmentType: 'IN_PERSON', status: 'PENDING', note: '' },
    { id: 2, doctorName: 'Minh Le', patientName: 'B', providerName: 'Y', appointmentType: 'TELEMEDICINE', status: 'COMPLETED', note: 'follow-up' }
  ];

  const filtered = filterAppointments(appointments, { searchTerm: 'follow', status: 'COMPLETED' });
  assert.equal(filtered.length, 1);
  assert.equal(filtered[0].id, 2);
});

test('filterArticles filters by category and keyword', () => {
  const articles = [
    { id: 1, title: 'Mental wellness', content: 'breathing practice', username: 'admin', category: 'MENTAL_HEALTH', status: 'PUBLISHED' },
    { id: 2, title: 'Fitness basics', content: 'stretching', username: 'admin', category: 'FITNESS', status: 'DRAFT' }
  ];

  const filtered = filterArticles(articles, { searchTerm: 'breathing', category: 'MENTAL_HEALTH' });
  assert.equal(filtered.length, 1);
  assert.equal(filtered[0].id, 1);
});

test('paginateItems returns current page safely', () => {
  const result = paginateItems([1, 2, 3, 4, 5], 4, 2);
  assert.equal(result.currentPage, 3);
  assert.deepEqual(result.pageItems, [5]);
});

test('buildRegisterPayload includes role and trimmed values', () => {
  const payload = buildRegisterPayload({
    email: ' user@example.com ',
    username: ' admin-user ',
    password: 'secret'
  }, 'DOCTOR');

  assert.deepEqual(payload, {
    email: 'user@example.com',
    username: 'admin-user',
    password: 'secret',
    role: 'DOCTOR'
  });
});

test('buildUserUpdatePayload creates doctor profile and address payload', () => {
  const payload = buildUserUpdatePayload({
    entityType: 'doctors',
    email: 'doctor@example.com',
    username: 'doctor1',
    password: '',
    phone: '0987',
    firstName: 'Lan',
    lastName: 'Tran',
    dateOfBirth: '1990-02-03',
    gender: 'FEMALE',
    avatarUrl: '',
    addressLine1: '123 Street',
    addressLine2: '',
    city: 'HCM',
    region: '',
    postalCode: '',
    country: 'VN',
    specialization: 'PSYCHOLOGIST',
    experience: '7',
    qualification: 'MD',
    about: 'Careful'
  }, {
    id: 11,
    doctorProfile: { id: 4, rating: 4.5 },
    addresses: [{ id: 9 }]
  });

  assert.equal(payload.account.password, null);
  assert.equal(payload.addresses[0].city, 'HCM');
  assert.equal(payload.addresses[0].id, 9);
  assert.equal(payload.first_name, 'Lan');
  assert.equal(payload.doctor_profile.specialization, 'PSYCHOLOGIST');
  assert.equal(payload.doctor_profile.rating, 4.5);
});

test('buildAppointmentPayload normalizes ids and datetime', () => {
  const payload = buildAppointmentPayload({
    note: 'Check-up',
    userId: '3',
    doctorId: '8',
    healthProviderId: '5',
    appointmentType: 'IN_PERSON',
    scheduledAt: '2026-03-25T10:30',
    status: 'SCHEDULED'
  }, { id: 12 });

  assert.equal(payload.id, 12);
  assert.equal(payload.user_id, 3);
  assert.equal(payload.doctor_id, 8);
  assert.equal(payload.health_provider_id, 5);
  assert.match(payload.scheduled_at, /^2026-03-25T/);
});

test('buildArticlePayload returns expected create update body', () => {
  const payload = buildArticlePayload({
    title: ' Healthy habits ',
    content: ' Sleep enough ',
    category: 'LIFESTYLE'
  }, { id: 7 });

  assert.deepEqual(payload, {
    id: 7,
    title: 'Healthy habits',
    content: 'Sleep enough',
    category: 'LIFESTYLE',
    media: []
  });
});

test('buildMedicationPayload preserves backend field names', () => {
  const payload = buildMedicationPayload({
    name: ' Paracetamol 500mg ',
    imageUrl: ' https://example.com/paracetamol.png ',
    description: ' Giảm đau hạ sốt ',
    mfgDate: '2026-01-01',
    expDate: '2027-01-01'
  }, { id: 21 });

  assert.deepEqual(payload, {
    id: 21,
    name: 'Paracetamol 500mg',
    image_url: 'https://example.com/paracetamol.png',
    description: 'Giảm đau hạ sốt',
    mfg_date: '2026-01-01',
    exp_date: '2027-01-01'
  });
});

test('buildUserUpdatePayload omits addresses for users without existing address ids', () => {
  const payload = buildUserUpdatePayload({
    entityType: 'patients',
    email: 'patient@example.com',
    username: 'patient1',
    password: '',
    phone: '',
    firstName: 'A',
    lastName: 'B',
    dateOfBirth: '',
    gender: '',
    avatarUrl: '',
    addressLine1: 'Will be ignored',
    addressLine2: '',
    city: 'HCM',
    region: '',
    postalCode: '',
    country: 'VN'
  }, { id: 1, addresses: [] });

  assert.equal('addresses' in payload, false);
});

test('normalizeArticle keeps counters and author fields', () => {
  const article = normalizeArticle({
    id: 3,
    title: 'Nutrition guide',
    content: 'Eat vegetables',
    category: 'NUTRITION',
    status: 'PUBLISHED',
    userId: 9,
    username: 'editor',
    upVoteCount: 12,
    downVoteCount: 1,
    commentCount: 4,
    viewCount: 99
  });

  assert.equal(article.username, 'editor');
  assert.equal(article.upVoteCount, 12);
  assert.equal(article.commentCount, 4);
});

test('normalizeMedication derives inventory status from expiry date', () => {
  const medication = normalizeMedication({
    id: 4,
    name: 'Amoxicillin',
    image_url: 'https://example.com/a.png',
    description: 'Kháng sinh',
    mfgDate: '2025-01-01',
    expDate: '2999-12-31'
  });

  assert.equal(medication.name, 'Amoxicillin');
  assert.equal(medication.imageUrl, 'https://example.com/a.png');
  assert.equal(medication.inventoryStatus, 'AVAILABLE');
});

test('filterMedications filters by keyword and derived status', () => {
  const medications = [
    normalizeMedication({ id: 1, name: 'Vitamin C', description: 'Tăng đề kháng', expDate: '2999-01-01' }),
    normalizeMedication({ id: 2, name: 'Expired A', description: 'Old batch', expDate: '2000-01-01' })
  ];

  const filtered = filterMedications(medications, { searchTerm: 'expired', status: 'EXPIRED' });
  assert.equal(filtered.length, 1);
  assert.equal(filtered[0].id, 2);
});

test('computeOverview derives totals from normalized collections', () => {
  const overview = computeOverview({
    doctors: [normalizeDoctor({ id: 1 }), normalizeDoctor({ id: 2 })],
    patients: [
      normalizePatient({ id: 1, account: { status: 'ACTIVE' } }),
      normalizePatient({ id: 2, account: { status: 'INACTIVE' } })
    ],
    appointments: [
      normalizeAppointment({ id: 1, status: 'COMPLETED' }),
      normalizeAppointment({ id: 2, status: 'PENDING' })
    ],
    articles: [
      normalizeArticle({ id: 1, title: 'A' }),
      normalizeArticle({ id: 2, title: 'B' })
    ],
    medications: [
      normalizeMedication({ id: 1, name: 'Med A' }),
      normalizeMedication({ id: 2, name: 'Med B' })
    ]
  });

  assert.equal(overview.doctorCount, 2);
  assert.equal(overview.patientCount, 2);
  assert.equal(overview.appointmentCount, 2);
  assert.equal(overview.articleCount, 2);
  assert.equal(overview.medicationCount, 2);
  assert.equal(overview.activePatientCount, 1);
  assert.equal(overview.completionRate, 50);
});
