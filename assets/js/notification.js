import { apiRequest, attachLogoutHandler, requireRole } from './api-client.js';

function showAlert(message, type = 'success') {
    const alertStack = document.getElementById('alertStack');
    if (!alertStack) {
        window.alert(message);
        return;
    }

    const alert = document.createElement('div');
    alert.className = `alert alert-${type} alert-dismissible fade show`;
    alert.role = 'alert';
    alert.innerHTML = `
        <strong>${type === 'danger' ? 'Error' : 'Notice'}</strong> ${message}
        <button type="button" class="btn-close" data-bs-dismiss="alert" aria-label="Close"></button>
    `;
    alertStack.prepend(alert);
    window.setTimeout(() => {
        if (!alert.isConnected) {
            return;
        }
        const alertInstance = bootstrap.Alert.getOrCreateInstance(alert);
        alertInstance.close();
    }, 4000);
}

$(document).ready(function () {
    if (!requireRole(['ADMIN'])) {
        return;
    }

    attachLogoutHandler();
    $('#notificationForm').on('submit', function (e) {
        e.preventDefault();
        const title = $('#title').val();
        const body = $('#body').val();
        const scheduleTime = $('#scheduleTime').val();
        const isTest = $('#testNotification').is(':checked');

        const formatDate = (date) => {
            const pad = (num) => (num < 10 ? '0' + num : num);
            return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
        };

        let sendTime;
        if (isTest) {
            sendTime = new Date(new Date().getTime() + 10 * 1000);
        } else {
            sendTime = new Date(scheduleTime);
        }

        sendTime.setHours(sendTime.getHours() - 7);
        const formattedSendTime = formatDate(sendTime);
        console.log(formattedSendTime);

        if (!isTest && !scheduleTime) {
            showAlert('Please provide a valid schedule time.', 'danger');
            return;
        }

        const payload = { 
            title, 
            data: {}, 
            body, 
            token: ''
        };

        
        apiRequest(`/push-notification/schedule?sendTime=${encodeURIComponent(formattedSendTime)}`, {
            method: 'POST',
            body: payload
        }).then(function () {
                showAlert('Notification scheduled successfully!');
            }).catch(function () {
                showAlert('Failed to schedule notification.', 'danger');
        });
    });
});
