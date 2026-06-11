import { writeFile } from 'node:fs/promises';

// Old local default kept for manual rollback if needed:
// const BASE_URL = process.env.BASE_URL || 'http://localhost:8080/api/v1/core';
const BASE_URL = process.env.BASE_URL || 'https://son.ndwcdy.me/api/v1/core';
const EMAIL = process.env.TEST_EMAIL || 'mark.johnson@example.com';
const PASSWORD = process.env.TEST_PASSWORD || '12332145';

const report = {
  baseUrl: BASE_URL,
  startedAt: new Date().toISOString(),
  passed: [],
  failed: [],
  warnings: []
};

const state = {
  accessToken: '',
  refreshToken: '',
  userId: null,
  createdDoctorId: null,
  createdPatientId: null,
  createdAppointmentId: null,
  createdArticleId: null,
  createdMedicationId: null
};

function addPassed(name, details = {}) {
  report.passed.push({ name, ...details });
}

function addFailed(name, error, details = {}) {
  report.failed.push({
    name,
    error: error instanceof Error ? error.message : String(error),
    ...details
  });
}

function addWarning(name, details = {}) {
  report.warnings.push({ name, ...details });
}

async function request(path, options = {}) {
  const headers = new Headers(options.headers || {});
  if (options.auth !== false && state.accessToken) {
    headers.set('Authorization', `Bearer ${state.accessToken}`);
  }

  let body = options.body;
  if (body !== undefined && !(body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
    body = JSON.stringify(body);
  }

  const response = await fetch(`${BASE_URL}${path}`, {
    method: options.method || 'GET',
    headers,
    body
  });

  const contentType = response.headers.get('content-type') || '';
  const payload = contentType.includes('application/json')
    ? await response.json()
    : await response.text();

  return { response, payload };
}

function expect(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

async function login() {
  const { response, payload } = await request('/auth/login', {
    method: 'POST',
    auth: false,
    body: {
      email: EMAIL,
      password: PASSWORD,
      notification_key: 'codex-live-test'
    }
  });

  expect(response.ok, `Login failed with status ${response.status}`);
  expect(payload.access_token && payload.refresh_token, 'Login response missing tokens');

  state.accessToken = payload.access_token;
  state.refreshToken = payload.refresh_token;
  state.userId = payload.user?.id;
  addPassed('auth/login', { userId: state.userId });
}

async function testRefreshToken() {
  const { response, payload } = await request('/auth/refresh-token', {
    method: 'POST',
    auth: false,
    body: {
      refresh_token: state.refreshToken
    }
  });

  expect(response.ok, `Refresh token failed with status ${response.status}`);
  expect(payload?.data?.access_token || payload?.data?.accessToken, 'Refresh token response missing new access token');
  addPassed('auth/refresh-token');
}

async function testUsersEmail() {
  const { response, payload } = await request(`/users/email?email=${encodeURIComponent(EMAIL)}`);
  expect(response.ok, `users/email failed with status ${response.status}`);
  expect(payload?.data?.role === 'ADMIN', 'users/email did not return ADMIN role');
  addPassed('users/email', { role: payload.data.role, status: payload.data.status || null });
}

async function fetchCollections() {
  const endpoints = [
    ['/users/doctors', 'users/doctors'],
    ['/users/patients', 'users/patients'],
    ['/appointments/all', 'appointments/all'],
    ['/appointments/medication/all', 'appointments/medication/all'],
    ['/health-providers/all', 'health-providers/all'],
    ['/articles/get-all', 'articles/get-all']
  ];

  const results = {};
  for (const [path, name] of endpoints) {
    const { response, payload } = await request(path);
    expect(response.ok, `${name} failed with status ${response.status}`);
    results[name] = payload?.data || [];
    addPassed(name, { count: Array.isArray(results[name]) ? results[name].length : 0 });
  }
  return results;
}

async function createDoctor() {
  const unique = Date.now();
  const email = `codex.doctor.${unique}@example.com`;
  const username = `codexdoctor${unique}`;
  const password = 'Codex123!';

  const register = await request('/auth/register', {
    method: 'POST',
    auth: false,
    body: {
      email,
      username,
      password,
      role: 'DOCTOR'
    }
  });

  expect(register.response.ok, `doctor register failed with status ${register.response.status}`);
  const doctorId = register.payload?.user?.id;
  expect(doctorId, 'doctor register did not return user id');
  state.createdDoctorId = doctorId;

  const updateBody = {
    id: doctorId,
    first_name: 'Codex',
    last_name: 'Doctor',
    date_of_birth: '1990-01-01',
    gender: 'MALE',
    avatar_url: '',
    account: {
      username,
      email,
      password: null,
      phone: '0900000001'
    },
    doctor_profile: {
      specialization: 'NEUROLOGIST',
      experience: 11,
      qualification: 'MD',
      rating: null,
      about: 'Live integration test doctor'
    }
  };

  const update = await request(`/users/update-doctor?doctorId=${doctorId}`, {
    method: 'POST',
    body: updateBody
  });

  expect(update.response.ok, `update-doctor failed with status ${update.response.status}`);
  addPassed('users/update-doctor', { doctorId });

  const doctors = await request('/users/doctors');
  const createdDoctor = (doctors.payload?.data || []).find((item) => item.id === doctorId);
  expect(createdDoctor, 'Updated doctor not found in doctors list after update');

  if (createdDoctor.first_name !== 'Codex' || createdDoctor.last_name !== 'Doctor') {
    addWarning('users/update-doctor', {
      doctorId,
      issue: 'API returned success but persisted doctor name is not the expected value',
      actual: {
        first_name: createdDoctor.first_name,
        last_name: createdDoctor.last_name
      }
    });
  }

  if (createdDoctor.doctor_profile?.specialization !== 'NEUROLOGIST') {
    addWarning('users/update-doctor', {
      doctorId,
      issue: 'API returned success but persisted specialization is not the expected value',
      actual: createdDoctor.doctor_profile?.specialization || null
    });
  }

  return { doctorId, email, username };
}

async function createPatient() {
  const unique = Date.now();
  const email = `codex.patient.${unique}@example.com`;
  const username = `codexpatient${unique}`;
  const password = 'Codex123!';

  const register = await request('/auth/register', {
    method: 'POST',
    auth: false,
    body: {
      email,
      username,
      password,
      role: 'USER'
    }
  });

  expect(register.response.ok, `patient register failed with status ${register.response.status}`);
  const patientId = register.payload?.user?.id;
  expect(patientId, 'patient register did not return user id');
  state.createdPatientId = patientId;

  const updateBody = {
    id: patientId,
    first_name: 'Codex',
    last_name: 'Patient',
    date_of_birth: '1995-05-05',
    gender: 'FEMALE',
    avatar_url: '',
    account: {
      username,
      email,
      password: null,
      phone: '0900000002'
    },
    doctor_profile: null
  };

  const update = await request(`/users/update-user?userId=${patientId}`, {
    method: 'POST',
    body: updateBody
  });

  expect(update.response.ok, `update-user failed with status ${update.response.status}`);
  addPassed('users/update-user', { patientId });

  const patients = await request('/users/patients');
  const createdPatient = (patients.payload?.data || []).find((item) => item.id === patientId);
  expect(createdPatient, 'Updated patient not found in patients list after update');

  if (createdPatient.first_name !== 'Codex' || createdPatient.last_name !== 'Patient') {
    addWarning('users/update-user', {
      patientId,
      issue: 'API returned success but persisted patient name is not the expected value',
      actual: {
        first_name: createdPatient.first_name,
        last_name: createdPatient.last_name
      }
    });
  }

  return { patientId, email, username };
}

async function createAppointment(doctorEntityId, patientId, providerId) {
  const createBody = {
    note: 'Live integration appointment',
    user_id: patientId,
    doctor_id: doctorEntityId,
    health_provider_id: providerId,
    appointment_type: 'IN_PERSON',
    scheduled_at: new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString(),
    status: 'PENDING'
  };

  const create = await request('/appointments/create', {
    method: 'POST',
    body: createBody
  });

  expect(create.response.ok, `appointments/create failed with status ${create.response.status}`);
  const appointmentId = create.payload?.data?.id;
  expect(appointmentId, 'appointments/create did not return id');
  state.createdAppointmentId = appointmentId;
  addPassed('appointments/create', { appointmentId });

  const updateBody = {
    ...createBody,
    id: appointmentId,
    note: 'Updated live integration appointment',
    appointment_type: 'TELEMEDICINE',
    status: 'SCHEDULED'
  };

  const update = await request('/appointments/update', {
    method: 'PUT',
    body: updateBody
  });

  expect(update.response.ok, `appointments/update failed with status ${update.response.status}`);
  addPassed('appointments/update', { appointmentId });

  const appointments = await request('/appointments/all');
  const updated = (appointments.payload?.data || []).find((item) => item.id === appointmentId);
  expect(updated, 'Updated appointment not found in appointments list');

  if (updated.status !== 'SCHEDULED' || updated.appointment_type !== 'TELEMEDICINE') {
    addWarning('appointments/update', {
      appointmentId,
      issue: 'API returned success but appointment values were not persisted as expected',
      actual: {
        status: updated.status,
        appointment_type: updated.appointment_type
      }
    });
  }

  return appointmentId;
}

async function createArticle() {
  const unique = Date.now();
  const create = await request(`/articles/create?userId=${state.userId}`, {
    method: 'POST',
    body: {
      title: `Codex Article ${unique}`,
      content: 'Initial live integration article body',
      category: 'LIFESTYLE',
      media: []
    }
  });

  expect(create.response.ok, `articles/create failed with status ${create.response.status}`);
  const articleId = create.payload?.data?.id;
  expect(articleId, 'articles/create did not return article id');
  state.createdArticleId = articleId;
  addPassed('articles/create', { articleId });

  const update = await request(`/articles/update?userId=${state.userId}`, {
    method: 'POST',
    body: {
      id: articleId,
      title: `Updated Codex Article ${unique}`,
      content: 'Updated live integration article body',
      category: 'MENTAL_HEALTH',
      media: []
    }
  });

  expect(update.response.ok, `articles/update failed with status ${update.response.status}`);
  addPassed('articles/update', { articleId });

  const articles = await request('/articles/get-all');
  const updated = (articles.payload?.data || []).find((item) => item.id === articleId);
  expect(updated, 'Updated article not found in articles list');

  if (updated.title !== `Updated Codex Article ${unique}` || updated.category !== 'MENTAL_HEALTH') {
    addWarning('articles/update', {
      articleId,
      issue: 'API returned success but article values were not persisted as expected',
      actual: {
        title: updated.title,
        category: updated.category
      }
    });
  }

  return articleId;
}

async function createMedication() {
  const unique = Date.now();
  const createBody = {
    name: `Codex Medication ${unique}`,
    image_url: 'https://example.com/medication.png',
    description: 'Initial live integration medication description',
    mfg_date: '2026-01-01',
    exp_date: '2027-12-31'
  };

  const create = await request('/appointments/medication/create', {
    method: 'POST',
    body: createBody
  });

  expect(create.response.ok, `appointments/medication/create failed with status ${create.response.status}`);
  const medicationId = create.payload?.data?.id;
  expect(medicationId, 'appointments/medication/create did not return medication id');
  state.createdMedicationId = medicationId;
  addPassed('appointments/medication/create', { medicationId });

  const getById = await request(`/appointments/medication/${medicationId}`);
  expect(getById.response.ok, `appointments/medication/{id} failed with status ${getById.response.status}`);
  addPassed('appointments/medication/{id}', { medicationId });

  const legacyUpdate = await request('/appointments/medication/update', {
    method: 'PUT',
    body: {
      id: medicationId,
      name: `Legacy Medication ${unique}`,
      image_url: 'https://example.com/legacy-medication.png',
      description: 'Legacy camelCase medication payload',
      mfgDate: '2026-01-15',
      expDate: '2027-11-30'
    }
  });

  if (legacyUpdate.response.ok) {
    const legacyLookup = await request(`/appointments/medication/${medicationId}`);
    const legacyRecord = legacyLookup.payload?.data || {};
    if (legacyRecord.mfg_date == null || legacyRecord.exp_date == null) {
      addWarning('legacy/appointments/medication/update camelCase', {
        medicationId,
        issue: 'API trả 200 nhưng không persist đúng ngày sản xuất/hạn dùng khi frontend gửi mfgDate/expDate',
        actual: {
          mfg_date: legacyRecord.mfg_date,
          exp_date: legacyRecord.exp_date
        }
      });
    }
  }

  const updateBody = {
    id: medicationId,
    name: `Updated Codex Medication ${unique}`,
    image_url: 'https://example.com/updated-medication.png',
    description: 'Updated live integration medication description',
    mfg_date: '2026-02-01',
    exp_date: '2028-01-31'
  };

  const update = await request('/appointments/medication/update', {
    method: 'PUT',
    body: updateBody
  });

  expect(update.response.ok, `appointments/medication/update failed with status ${update.response.status}`);
  addPassed('appointments/medication/update', { medicationId });

  const medications = await request('/appointments/medication/all');
  const updated = (medications.payload?.data || []).find((item) => item.id === medicationId);
  expect(updated, 'Updated medication not found in medication list');

  if (updated.name !== updateBody.name || updated.image_url !== updateBody.image_url || updated.exp_date !== updateBody.exp_date) {
    addWarning('appointments/medication/update', {
      medicationId,
      issue: 'API returned success but medication values were not persisted as expected',
      actual: {
        name: updated.name,
        image_url: updated.image_url,
        exp_date: updated.exp_date
      }
    });
  }

  addWarning('appointments/medication/delete', {
    medicationId,
    issue: 'Backend does not expose a delete API for medication, so the live test cannot clean up this created record'
  });

  return medicationId;
}

async function testExports(existingDoctorId, existingAppointmentId) {
  const doctorExport = await request(`/schedule/export/${existingDoctorId}?startDate=2024-11-01T00:00:00&endDate=2024-11-30T00:00:00`);
  if (!doctorExport.response.ok) {
    addFailed('schedule/export/{doctorId}', new Error(`status ${doctorExport.response.status}`));
  } else {
    addPassed('schedule/export/{doctorId}', {
      status: doctorExport.response.status,
      contentType: doctorExport.response.headers.get('content-type')
    });
  }

  const appointmentExport = await request(`/appointments/export/${existingAppointmentId}?lang=en`);
  if (!appointmentExport.response.ok) {
    addFailed('appointments/export/{id}', new Error(`status ${appointmentExport.response.status}`));
  } else {
    addPassed('appointments/export/{id}', {
      status: appointmentExport.response.status,
      contentType: appointmentExport.response.headers.get('content-type')
    });
  }
}

async function probeLegacyFrontendBehavior(collections) {
  const unique = Date.now();
  const doctorEmail = `legacy.doctor.${unique}@example.com`;
  const doctorUsername = `legacydoctor${unique}`;
  const patientEmail = `legacy.patient.${unique}@example.com`;
  const patientUsername = `legacypatient${unique}`;

  const registerDoctor = await request('/auth/register', {
    method: 'POST',
    auth: false,
    body: { email: doctorEmail, username: doctorUsername, password: 'Codex123!', role: 'DOCTOR' }
  });
  const registerPatient = await request('/auth/register', {
    method: 'POST',
    auth: false,
    body: { email: patientEmail, username: patientUsername, password: 'Codex123!', role: 'USER' }
  });

  const legacyDoctorId = registerDoctor.payload?.user?.id;
  const legacyPatientId = registerPatient.payload?.user?.id;
  let cleanupAppointmentId = null;

  try {
    const legacyDoctorUpdate = await request(`/users/update-doctor?doctorId=${legacyDoctorId}`, {
      method: 'POST',
      body: {
        id: legacyDoctorId,
        firstName: 'Legacy',
        lastName: 'Doctor',
        account: { username: doctorUsername, email: doctorEmail, phone: '0900999991' },
        doctorProfile: { specialization: 'NEUROLOGIST', experience: 1, qualification: 'MD', about: 'legacy payload' }
      }
    });

    if (legacyDoctorUpdate.response.ok) {
      const doctors = await request('/users/doctors');
      const found = (doctors.payload?.data || []).find((item) => item.id === legacyDoctorId);
      if (found && (found.first_name !== 'Legacy' || found.doctor_profile == null)) {
        addWarning('legacy/users/update-doctor camelCase', {
          issue: 'API trả 200 nhưng dữ liệu không được persist đúng khi frontend gửi camelCase',
          actual: found
        });
      }
    }

    const legacyPatientUpdate = await request(`/users/update-user?userId=${legacyPatientId}`, {
      method: 'POST',
      body: {
        id: legacyPatientId,
        firstName: 'Legacy',
        lastName: 'Patient',
        gender: 'FEMALE',
        account: { username: patientUsername, email: patientEmail, phone: '0900999992' }
      }
    });

    if (legacyPatientUpdate.response.ok) {
      const patients = await request('/users/patients');
      const found = (patients.payload?.data || []).find((item) => item.id === legacyPatientId);
      if (found && found.first_name !== 'Legacy') {
        addWarning('legacy/users/update-user camelCase', {
          issue: 'API trả 200 nhưng dữ liệu không được persist đúng khi frontend gửi camelCase',
          actual: found
        });
      }
    }

    const legacyAddressUpdate = await request(`/users/update-doctor?doctorId=${legacyDoctorId}`, {
      method: 'POST',
      body: {
        id: legacyDoctorId,
        first_name: 'Legacy',
        last_name: 'Doctor',
        account: { username: doctorUsername, email: doctorEmail, phone: '0900999991' },
        addresses: [{ address_line1: 'Legacy address', city: 'HCM', country: 'Vietnam', is_default: 1 }],
        doctor_profile: { specialization: 'NEUROLOGIST', experience: 1, qualification: 'MD', about: 'legacy payload' }
      }
    });

    if (!legacyAddressUpdate.response.ok) {
      addWarning('legacy/users/update-doctor with addresses on new account', {
        issue: 'Backend trả lỗi khi gửi addresses cho doctor mới tạo',
        status: legacyAddressUpdate.response.status,
        details: legacyAddressUpdate.payload
      });
    }

    const firstDoctor = collections['users/doctors']?.[0];
    const firstPatient = collections['users/patients']?.[0];
    const firstProvider = collections['health-providers/all']?.[0];

    const legacyAppointmentCreate = await request('/appointments/create', {
      method: 'POST',
      body: {
        note: 'legacy appointment payload',
        userId: firstPatient?.id,
        doctorId: firstDoctor?.id,
        healthProviderId: firstProvider?.id,
        appointmentType: 'IN_PERSON',
        scheduledAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
        status: 'PENDING'
      }
    });

    if (!legacyAppointmentCreate.response.ok) {
      addWarning('legacy/appointments/create camelCase', {
        issue: 'Backend không nhận payload camelCase và doctor user id như frontend cũ đang gửi',
        status: legacyAppointmentCreate.response.status,
        details: legacyAppointmentCreate.payload
      });
    } else {
      cleanupAppointmentId = legacyAppointmentCreate.payload?.data?.id || null;
    }
  } finally {
    if (cleanupAppointmentId) {
      await request(`/appointments/delete/${cleanupAppointmentId}`, { method: 'DELETE' });
    }
    if (legacyDoctorId) {
      await request(`/users/delete-doctor?doctorId=${legacyDoctorId}`);
    }
    if (legacyPatientId) {
      await request(`/users/delete-user?userId=${legacyPatientId}`);
    }
  }
}

async function cleanup() {
  const cleanupSteps = [];

  if (state.createdAppointmentId) {
    cleanupSteps.push(request(`/appointments/delete/${state.createdAppointmentId}`, { method: 'DELETE' })
      .then(({ response }) => {
        if (response.ok) {
          addPassed('cleanup/appointments/delete', { appointmentId: state.createdAppointmentId });
        } else {
          addFailed('cleanup/appointments/delete', new Error(`status ${response.status}`));
        }
      })
      .catch((error) => addFailed('cleanup/appointments/delete', error)));
  }

  if (state.createdArticleId) {
    cleanupSteps.push(request(`/articles/delete?userId=${state.userId}&id=${state.createdArticleId}`, { method: 'DELETE' })
      .then(({ response }) => {
        if (response.ok) {
          addPassed('cleanup/articles/delete', { articleId: state.createdArticleId });
        } else {
          addFailed('cleanup/articles/delete', new Error(`status ${response.status}`));
        }
      })
      .catch((error) => addFailed('cleanup/articles/delete', error)));
  }

  if (state.createdDoctorId) {
    cleanupSteps.push(request(`/users/delete-doctor?doctorId=${state.createdDoctorId}`)
      .then(({ response }) => {
        if (response.ok) {
          addPassed('cleanup/users/delete-doctor', { doctorId: state.createdDoctorId });
        } else {
          addFailed('cleanup/users/delete-doctor', new Error(`status ${response.status}`));
        }
      })
      .catch((error) => addFailed('cleanup/users/delete-doctor', error)));
  }

  if (state.createdPatientId) {
    cleanupSteps.push(request(`/users/delete-user?userId=${state.createdPatientId}`)
      .then(({ response }) => {
        if (response.ok) {
          addPassed('cleanup/users/delete-user', { patientId: state.createdPatientId });
        } else {
          addFailed('cleanup/users/delete-user', new Error(`status ${response.status}`));
        }
      })
      .catch((error) => addFailed('cleanup/users/delete-user', error)));
  }

  await Promise.all(cleanupSteps);
}

async function run() {
  try {
    await login();
    await testRefreshToken();
    await testUsersEmail();
    const collections = await fetchCollections();
    const providerId = collections['health-providers/all']?.[0]?.id;
    const doctorEntityId = collections['users/doctors']?.find((item) => item.doctor_profile?.id)?.doctor_profile?.id;
    const exportDoctorId = collections['users/doctors']?.[0]?.id;
    const exportAppointmentId = collections['appointments/all']?.[0]?.id;

    expect(providerId, 'No health provider available for appointment create test');
    expect(doctorEntityId, 'No doctor entity id available for appointment create test');
    expect(exportDoctorId, 'No existing doctor available for export test');
    expect(exportAppointmentId, 'No existing appointment available for export test');

    await probeLegacyFrontendBehavior(collections);
    const { doctorId } = await createDoctor();
    const { patientId } = await createPatient();
    const doctorsAfterCreate = await request('/users/doctors');
    const createdDoctor = (doctorsAfterCreate.payload?.data || []).find((item) => item.id === doctorId);
    const createdDoctorEntityId = createdDoctor?.doctor_profile?.id;
    expect(createdDoctorEntityId, 'Created doctor missing doctor_profile.id after compatible update');
    await createAppointment(createdDoctorEntityId, patientId, providerId);
    await createArticle();
    await createMedication();
    await testExports(exportDoctorId, exportAppointmentId);
  } catch (error) {
    addFailed('test-run', error);
  } finally {
    await cleanup();
    report.finishedAt = new Date().toISOString();
    await writeFile('tests/live-crud-report.json', JSON.stringify(report, null, 2));
    console.log(JSON.stringify(report, null, 2));
    if (report.failed.length > 0) {
      process.exitCode = 1;
    }
  }
}

await run();
