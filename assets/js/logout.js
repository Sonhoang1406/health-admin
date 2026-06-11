async function logout(){
    localStorage.removeItem("refresh_token");
    localStorage.removeItem("access_token");
    localStorage.removeItem("userId");
    window.location.href = 'login.html';
}
