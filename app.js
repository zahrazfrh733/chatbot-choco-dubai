/* =========================================================
   APP.JS - FINAL (Timestamp di bawah bubble + no Invalid Date)
========================================================= */

document.addEventListener("DOMContentLoaded", () => {
  // LOGIN
  const loginBtn = document.getElementById("loginBtn");
  if (loginBtn) loginBtn.addEventListener("click", login);

  // REGISTER
  const registerBtn = document.getElementById("registerBtn");
  if (registerBtn) registerBtn.addEventListener("click", register);

  // CHAT ENTER
  const q = document.getElementById("q");
  if (q) {
    q.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        send();
      }
    });
  }

  // NEW CHAT
  const newChatBtn = document.getElementById("newChatBtn");
  if (newChatBtn) newChatBtn.addEventListener("click", newChat);

  // LOAD ARCHIVE
  if (document.getElementById("chatList")) loadConversations();

  // ADMIN PERSONA
  if (document.getElementById("persona")) loadPersona();
});

/* =========================================================
   AUTH
========================================================= */

function login() {
  const email = document.getElementById("email")?.value.trim();
  const password = document.getElementById("password")?.value.trim();
  if (!email || !password) return alert("Email dan password wajib diisi");

  fetch("/api/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  })
    .then((r) => r.json())
    .then((res) => {
      if (!res.ok) return alert(res.error || "Login gagal");
      localStorage.setItem("email", res.email);
      localStorage.setItem("role", res.role);
      window.location.href = "chat.html";
    })
    .catch(() => alert("Server tidak merespons"));
}

function register() {
  const name = document.getElementById("name")?.value.trim();
  const email = document.getElementById("email")?.value.trim();
  const password = document.getElementById("pass")?.value.trim();
  if (!name || !email || !password) return alert("Semua field wajib diisi");

  fetch("/api/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name, email, password }),
  })
    .then((r) => r.json())
    .then((res) => {
      if (!res.ok) return alert(res.error || "Gagal daftar");
      alert("Berhasil daftar. Silakan login.");
      window.location.href = "login.html";
    })
    .catch(() => alert("Server tidak merespons"));
}

function logout() {
  localStorage.clear();
  window.location.href = "login.html";
}

/* =========================================================
   CHAT (UI)
========================================================= */

function newChat() {
  const chat = document.getElementById("chat");
  if (!chat) return;

  const cid = "cid_" + Date.now();
  localStorage.setItem("conversation_id", cid);

  chat.innerHTML = "";
  appendMessage("assistant", "👋 Obrolan baru dimulai. Silakan tulis pertanyaanmu.", new Date());

  // refresh sidebar biar chat baru langsung muncul (judul biasanya ikut dari pesan pertama)
  loadConversations();
}

function send() {
  const q = document.getElementById("q");
  const chat = document.getElementById("chat");
  if (!q || !chat) return;

  const msg = q.value.trim();
  if (!msg) return;

  // pastikan send cuma jalan SEKALI
  if (send.lock) return;
  send.lock = true;

  let cid = localStorage.getItem("conversation_id");
  if (!cid) {
    cid = "cid_" + Date.now();
    localStorage.setItem("conversation_id", cid);
  }

  // USER MESSAGE
  appendMessage("user", msg, new Date());
  q.value = "";

  // SATU bubble thinking
  const thinking = appendMessage("assistant", "AI sedang berpikir...", new Date());

  fetch("/api/generate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email: localStorage.getItem("email"),
      conversation_id: cid,
      message: msg
    })
  })
    .then(r => r.json())
    .then(res => {
      // GANTI isi bubble thinking (BUKAN tambah baru)
      thinking.bubble.textContent = res.reply || "Terjadi kesalahan";
      thinking.time.textContent = formatTime(new Date());

      loadConversations();
    })
    .catch(() => {
      thinking.bubble.textContent = "Server tidak merespons";
      thinking.time.textContent = formatTime(new Date());
    })
    .finally(() => {
      send.lock = false;
      chat.scrollTop = chat.scrollHeight;
    });
}
function appendMessage(role, text, when) {
  const chat = document.getElementById("chat");
  if (!chat) return null;

  const msg = document.createElement("div");
  msg.className = `msg ${role}`;

  const bubble = document.createElement("div");
  bubble.className = `bubble ${role}`;
  bubble.textContent = text;

  const time = document.createElement("div");
  time.className = "bubble-time";
time.textContent = formatTime(when || new Date());

  msg.appendChild(bubble);
  msg.appendChild(time);
  chat.appendChild(msg);

  chat.scrollTop = chat.scrollHeight;

  return { bubble, time };
}

function updateMessage(msgObj, newText, when) {
  if (!msgObj) return;
  msgObj.bubbleEl.textContent = newText;
  msgObj.timeEl.textContent = when ? formatTime(when) : "";
}

/* =========================================================
   ARCHIVE (SIDEBAR)
========================================================= */

function loadConversations() {
  const email = localStorage.getItem("email");
  if (!email) return;

  fetch(`/api/conversations?email=${encodeURIComponent(email)}`)
    .then((r) => r.json())
    .then((res) => {
      if (!res.ok) return;

      const list = document.getElementById("chatList");
      if (!list) return;

      const activeCid = localStorage.getItem("conversation_id");
      list.innerHTML = "";

      res.data.forEach((c) => {
        const item = document.createElement("div");
        item.className = "chat-item";
        if (activeCid && activeCid === c.conversation_id) item.classList.add("active");

        // bubble judul
        const bubble = document.createElement("div");
        bubble.className = "chat-bubble";
        bubble.textContent = c.title || "Obrolan";
        bubble.onclick = () => loadHistory(c.conversation_id);

        // actions (di luar bubble)
        const actions = document.createElement("div");
        actions.className = "chat-actions";

        const del = document.createElement("span");
        del.className = "chat-delete";
        del.textContent = "🗑️ Hapus";
        del.onclick = (e) => {
          e.stopPropagation();
          if (confirm("Hapus obrolan ini?")) deleteConversation(c.conversation_id);
        };

        actions.appendChild(del);
        item.appendChild(bubble);
        item.appendChild(actions);
        list.appendChild(item);
      });
    })
    .catch(() => {
      // diam saja (opsional)
    });
}

function loadHistory(conversationId) {
  const email = localStorage.getItem("email");
  if (!email) return;

  localStorage.setItem("conversation_id", conversationId);

  fetch(
    `/api/history?email=${encodeURIComponent(email)}&conversation_id=${encodeURIComponent(conversationId)}`
  )
    .then((r) => r.json())
    .then((res) => {
      if (!res.ok) return;

      const chat = document.getElementById("chat");
      if (!chat) return;

      chat.innerHTML = "";

      res.data.forEach((m) => {
        // created_at bisa string MySQL, ISO, atau null
        const parsed = parseDate(m.created_at);
        appendMessage(m.role === "user" ? "user" : "assistant", m.content ?? "", parsed);
      });

      scrollChatToBottom();
      loadConversations(); // refresh highlight active
    })
    .catch(() => {
      // diam saja
    });
}

function deleteConversation(conversationId) {
  fetch("/api/delete-conversation", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email: localStorage.getItem("email"),
      conversation_id: conversationId,
    }),
  })
    .then((r) => r.json())
    .then((res) => {
      if (!res.ok) return alert("Gagal hapus obrolan");

      // kalau yang aktif dihapus
      if (localStorage.getItem("conversation_id") === conversationId) {
        localStorage.removeItem("conversation_id");
        const chat = document.getElementById("chat");
        if (chat) chat.innerHTML = "";
      }

      loadConversations();
    })
    .catch(() => alert("Server tidak merespons"));
}

/* =========================================================
   ADMIN PERSONA
========================================================= */

function loadPersona() {
  fetch("/api/get-persona")
    .then((r) => r.json())
    .then((res) => {
      if (!res.ok) return;
      const d = res.data || {};
      const persona = document.getElementById("persona");
      const temp = document.getElementById("temperature");
      const max = document.getElementById("max_tokens");
      if (persona) persona.value = d.persona || "";
      if (temp) temp.value = d.temperature ?? 0.7;
      if (max) max.value = d.max_tokens ?? 300;
    });
}

function savePersona() {
  fetch("/api/save-persona", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      system_prompt: document.getElementById("persona")?.value || "",
      temperature: document.getElementById("temperature")?.value || 0.7,
      max_tokens: document.getElementById("max_tokens")?.value || 300,
    }),
  })
    .then((r) => r.json())
    .then((res) => alert(res.ok ? "Persona disimpan" : "Gagal menyimpan"))
    .catch(() => alert("Server tidak merespons"));
}

/* =========================================================
   NAVIGATION
========================================================= */

function goAdminPersona() {
  window.location.href = "admin-persona.html";
}

function goAdminUser() {
  window.location.href = "admin-user.html";
}

/* =========================================================
   HELPERS (Time parsing + UI)
========================================================= */

function scrollChatToBottom() {
  const chat = document.getElementById("chat");
  if (!chat) return;
  chat.scrollTop = chat.scrollHeight;
}

/**
 * Parse aman:
 * - Date object => Date
 * - number => Date(ms)
 * - ISO string => Date
 * - MySQL DATETIME "YYYY-MM-DD HH:MM:SS" => convert to "YYYY-MM-DDTHH:MM:SS"
 */
function parseDate(input) {
  if (!input) return null;

  if (input instanceof Date) return input;

  if (typeof input === "number") {
    const d = new Date(input);
    return isNaN(d.getTime()) ? null : d;
  }

  if (typeof input === "string") {
    // MySQL: "2026-02-20 15:31:00"
    // Convert: "2026-02-20T15:31:00"
    const fixed = input.includes(" ") && !input.includes("T") ? input.replace(" ", "T") : input;
    const d = new Date(fixed);
    return isNaN(d.getTime()) ? null : d;
  }

  // fallback
  const d = new Date(input);
  return isNaN(d.getTime()) ? null : d;
}

function formatTime(dateInput) {
  const d = parseDate(dateInput);
  if (!d) return ""; // biar tidak muncul "Invalid Date"
  return d.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" });
}