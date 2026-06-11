import { resolveApiBaseUrl } from './management-utils.js';

const hostname = typeof window !== 'undefined' ? window.location.hostname : '';
const storedUrl = typeof window !== 'undefined' ? window.localStorage.getItem('api_base_url') || '' : '';

export const HOST = resolveApiBaseUrl({ hostname, storedUrl });
export const DOCTOR_SCHEDULE_EXPORT = `${HOST}/core/schedule/export/`;
export const APPOINTMENT_EXPORT = `${HOST}/core/appointments/export/`;
