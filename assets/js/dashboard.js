import { apiRequest, requireSession } from './api-client.js';

async function fetchAnalytics() {
    try {
        if (!requireSession()) {
            return;
        }
        const data = await apiRequest('/core/analytics?startDate=2024-10-01&endDate=2025-01-05');

        
        if (data.code === 200) {
            
            const totalUsers = data.data.total_users;
            const totalArticles = data.data.articles_created;
            const totalPatient = data.data.total_patients;
            const totalDoctors = data.data.total_doctors;
            const totalAppointmentScheduled = data.data.appointments_scheduled;
            const totalAppointmentCompleted = data.data.appointments_completed;
            const totalAppointmentCancelled = data.data.appointments_cancelled;
            
            const totalAppointment = totalAppointmentScheduled + totalAppointmentCompleted + totalAppointmentCancelled;
            
            
            document.querySelector('.card-body .text-dark.h5 span').textContent = totalUsers;
             const articlesCreated = data.data.articles_created;
            const articlesCountSpan = document.getElementById('articlesCount');
            articlesCountSpan.textContent = articlesCreated;
            const patientCount = document.getElementById('totalPatient');
            patientCount.textContent = totalPatient;
            const doctorsCount = document.getElementById('totalDoctor');
            doctorsCount.textContent = totalDoctors;
            const AppointmentCount = document.getElementById('totalAppointment');
            AppointmentCount.textContent = totalAppointment;
        } else {
            console.error(data.message); 
        }
    } catch (error) {
        console.error('Error fetching analytics:', error);
   } 
}


window.addEventListener('load', fetchAnalytics);
