import { HOST } from './constant.js';
import { getUserHome, setSessionProfile } from './api-client.js';

$(document).ready(function () {
    $('#loginButton').click(function (e) {
        e.preventDefault();

        
        let email = document.getElementById('exampleInputEmail').value;
        let password = document.getElementById('exampleInputPassword').value;

        $.ajax({
            url: `${HOST}/core/auth/login`,
            type: 'POST',
            contentType: 'application/json',
            data: JSON.stringify({
                email: email,
                password: password,
                notification_key: "stringstringstring"
            }),
            success: function (data) {
                if (data && data.access_token && data.refresh_token) {
                    checkPrivilege(data.access_token, data.refresh_token, email);
                } else {
                    alert('Login failed.');
                }
            },
            error: function () {
                alert('An error occurred during sign-in.');
            }
        });
    });

    function checkPrivilege(access_token, refresh_token, email) {
        $.ajax({
            url: `${HOST}/core/users/email`,
            type: 'GET',
            headers: {
                'Authorization': `Bearer ${access_token}`,
            },
            data: {
                email: email
            }
        }).done(function (data) {
            const role = data.data.role;
            if (role !== 'ADMIN' && role !== 'DOCTOR') {
                alert('You do not have permission to access this page.');
                window.location.href = 'login.html';
            } else {
                const persistSession = function (doctorEntityId = null) {
                    localStorage.setItem("access_token", access_token);
                    localStorage.setItem("refresh_token", refresh_token);
                    setSessionProfile({
                        id: data.data.id,
                        doctorEntityId,
                        role,
                        email: data.data.email || email,
                        name: [data.data.firstName, data.data.lastName].filter(Boolean).join(' ').trim()
                    });
                    window.location.href = getUserHome(role);
                };

                if (role === 'DOCTOR' && data.data.id) {
                    $.ajax({
                        url: `${HOST}/core/users/${data.data.id}`,
                        type: 'GET',
                        headers: {
                            'Authorization': `Bearer ${access_token}`,
                        }
                    }).done(function (detailPayload) {
                        const doctorProfile = detailPayload?.data?.doctorProfile || detailPayload?.data?.doctor_profile || {};
                        persistSession(doctorProfile?.id || null);
                    }).fail(function () {
                        persistSession();
                    });
                    return;
                }

                persistSession();
            }
        }).fail(function () {
            alert('You do not have permission to access this page.');
            window.location.href = 'login.html';
        });
    }
});
