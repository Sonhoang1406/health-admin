import { HOST } from './constant.js';

function getStoredToken(key) {
  return window.localStorage.getItem(key);
}

function clearAuthData() {
  window.localStorage.removeItem('access_token');
  window.localStorage.removeItem('refresh_token');
  window.localStorage.removeItem('userId');
  window.localStorage.removeItem('doctorEntityId');
  window.localStorage.removeItem('userRole');
  window.localStorage.removeItem('userEmail');
  window.localStorage.removeItem('userName');
}

function storeAuthData(authData = {}) {
  if (authData.access_token || authData.accessToken) {
    window.localStorage.setItem('access_token', authData.access_token || authData.accessToken);
  }

  if (authData.refresh_token || authData.refreshToken) {
    window.localStorage.setItem('refresh_token', authData.refresh_token || authData.refreshToken);
  }

  if (authData.user?.id) {
    window.localStorage.setItem('userId', String(authData.user.id));
  }
}

async function parseResponse(response) {
  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    return response.json();
  }

  return response.text();
}

async function refreshSession() {
  const refreshToken = getStoredToken('refresh_token');
  if (!refreshToken) {
    return null;
  }

  const response = await fetch(`${HOST}/core/auth/refresh-token`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      refresh_token: refreshToken
    })
  });

  if (!response.ok) {
    return null;
  }

  const payload = await response.json();
  if (payload?.data) {
    storeAuthData(payload.data);
    return payload.data;
  }

  return null;
}

function buildHeaders({ includeAuth = true, extraHeaders = {} } = {}) {
  const headers = new Headers(extraHeaders);
  if (includeAuth) {
    const token = getStoredToken('access_token');
    if (token) {
      headers.set('Authorization', `Bearer ${token}`);
    }
  }
  return headers;
}

async function ensureAccessToken() {
  const accessToken = getStoredToken('access_token');
  if (accessToken) {
    return accessToken;
  }

  const refreshedSession = await refreshSession();
  if (refreshedSession) {
    return getStoredToken('access_token');
  }

  return null;
}

export function redirectToLogin() {
  clearAuthData();
  window.location.href = 'login.html';
}

export function setSessionProfile(profile = {}) {
  if (profile.id) {
    window.localStorage.setItem('userId', String(profile.id));
  }

  if (profile.doctorEntityId) {
    window.localStorage.setItem('doctorEntityId', String(profile.doctorEntityId));
  }

  if (profile.role) {
    window.localStorage.setItem('userRole', String(profile.role));
  }

  if (profile.email) {
    window.localStorage.setItem('userEmail', String(profile.email));
  }

  if (profile.name) {
    window.localStorage.setItem('userName', String(profile.name));
  }
}

export function getUserId() {
  return window.localStorage.getItem('userId');
}

export function getDoctorEntityId() {
  return window.localStorage.getItem('doctorEntityId');
}

export function getUserRole() {
  return window.localStorage.getItem('userRole');
}

export function getUserName() {
  return window.localStorage.getItem('userName') || '';
}

export function getUserEmail() {
  return window.localStorage.getItem('userEmail') || '';
}

export function getUserHome(role = getUserRole()) {
  if (role === 'DOCTOR') {
    return 'doctor-workspace.html';
  }

  if (role === 'ADMIN') {
    return 'dashboard.html';
  }

  return 'login.html';
}

export function redirectToRoleHome() {
  window.location.href = getUserHome();
}

function getErrorMessage(payload, response) {
  if (payload?.message) {
    return payload.message;
  }

  if (typeof payload === 'string' && payload) {
    return payload;
  }

  return `Request failed with status ${response.status}`;
}

export async function apiRequest(path, options = {}, retry = true) {
  const {
    method = 'GET',
    body,
    includeAuth = true,
    headers = {},
    raw = false
  } = options;

  if (includeAuth) {
    const token = await ensureAccessToken();
    if (!token) {
      redirectToLogin();
      throw new Error('Session expired');
    }
  }

  const requestHeaders = buildHeaders({ includeAuth, extraHeaders: headers });
  const fetchOptions = {
    method,
    headers: requestHeaders
  };

  if (body !== undefined) {
    requestHeaders.set('Content-Type', 'application/json');
    fetchOptions.body = JSON.stringify(body);
  }

  const response = await fetch(`${HOST}${path}`, fetchOptions);

  if (response.status === 401 && retry && includeAuth) {
    const refreshedSession = await refreshSession();
    if (refreshedSession) {
      return apiRequest(path, options, false);
    }
    redirectToLogin();
  }

  if (raw) {
    if (!response.ok) {
      throw new Error(`Request failed with status ${response.status}`);
    }
    return response;
  }

  const payload = await parseResponse(response);
  if (!response.ok) {
    throw new Error(getErrorMessage(payload, response));
  }

  return payload;
}

export async function downloadBlob(path, options = {}) {
  const response = await apiRequest(path, { ...options, raw: true });
  const blob = await response.blob();
  return {
    blob,
    response
  };
}

export function requireSession() {
  const accessToken = getStoredToken('access_token');
  const refreshToken = getStoredToken('refresh_token');

  if (!accessToken && !refreshToken) {
    redirectToLogin();
    return false;
  }

  return true;
}

export function requireRole(allowedRoles = []) {
  if (!requireSession()) {
    return false;
  }

  const role = getUserRole();
  if (allowedRoles.includes(role)) {
    return true;
  }

  if (role === 'ADMIN' || role === 'DOCTOR') {
    redirectToRoleHome();
    return false;
  }

  redirectToLogin();
  return false;
}

export function attachLogoutHandler(selector = '[data-logout]') {
  document.querySelectorAll(selector).forEach((link) => {
    link.addEventListener('click', (event) => {
      event.preventDefault();
      redirectToLogin();
    });
  });
}

export async function resolveDoctorEntityId() {
  const role = getUserRole();
  if (role !== 'DOCTOR') {
    return Number(getUserId()) || null;
  }

  const storedDoctorId = Number(getDoctorEntityId());
  if (storedDoctorId) {
    return storedDoctorId;
  }

  const userId = Number(getUserId());
  if (!userId) {
    return null;
  }

  const payload = await apiRequest(`/core/users/${userId}`);
  const directDoctorProfile = payload?.data?.doctorProfile || payload?.data?.doctor_profile || {};
  const doctorEntityId = Number(directDoctorProfile?.id);
  if (doctorEntityId) {
    window.localStorage.setItem('doctorEntityId', String(doctorEntityId));
    return doctorEntityId;
  }

  const doctorsPayload = await apiRequest('/core/users/doctors');
  const doctors = Array.isArray(doctorsPayload?.data) ? doctorsPayload.data : [];
  const currentEmail = getUserEmail().trim().toLowerCase();
  const matchedDoctor = doctors.find((doctor) => {
    const candidateEmail = String(doctor?.account?.email || doctor?.email || '').trim().toLowerCase();
    return Number(doctor?.id) === userId || (currentEmail && candidateEmail === currentEmail);
  });
  const fallbackDoctorProfile = matchedDoctor?.doctorProfile || matchedDoctor?.doctor_profile || {};
  const fallbackDoctorEntityId = Number(fallbackDoctorProfile?.id);
  if (fallbackDoctorEntityId) {
    window.localStorage.setItem('doctorEntityId', String(fallbackDoctorEntityId));
    return fallbackDoctorEntityId;
  }

  return null;
}
