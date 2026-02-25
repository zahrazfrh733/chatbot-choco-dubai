function requireLogin() {
  const email = localStorage.getItem("email");
  if (!email) {
    window.location.href = "login.html";
  }
}

function requireAdmin() {
  const role = localStorage.getItem("role");

  if (!role) {
    window.location.href = "login.html";
    return;
  }

  if (role !== "Admin") {
    alert("Akses ditolak. Halaman khusus Admin.");
    window.location.href = "chat.html";
  }
}