# =========================================================
# SERVER CHATBOT PEMBELAJARAN BAHASA INGGRIS BERBASIS AI
# LENGKAP: LOGIN | REGISTER | CHAT | ADMIN PERSONA | ADMIN USER
# =========================================================

import json
from http.server import SimpleHTTPRequestHandler, HTTPServer
from urllib.parse import urlparse, parse_qs
import mysql.connector
from groq import Groq

# =====================
# KONFIGURASI
# =====================
PORT = 8000

DB_CONFIG = {
    "host": "localhost",
    "user": "root",
    "password": "",
    "database": "db_groq"
}

GROQ_API_KEY = "API_KEY_KAMU"
MODEL = "llama-3.1-8b-instant"

client = Groq(api_key=GROQ_API_KEY)

# =====================
# UTIL
# =====================
def get_db():
    return mysql.connector.connect(**DB_CONFIG)

def send_json(h, data, code=200):
    h.send_response(code)
    h.send_header("Content-Type", "application/json")
    h.send_header("Access-Control-Allow-Origin", "*")
    h.end_headers()
    h.wfile.write(json.dumps(data).encode())

def read_json(h):
    length = int(h.headers.get("Content-Length", 0))
    body = h.rfile.read(length) if length else b"{}"
    return json.loads(body.decode())

# =====================
# AI SETTINGS
# =====================
def get_ai_settings():
    db = get_db()
    cur = db.cursor(dictionary=True)
    cur.execute("""
        SELECT persona, temperature, max_tokens
        FROM ai_settings
        ORDER BY updated_at DESC
        LIMIT 1
    """)
    row = cur.fetchone()
    db.close()

    if not row:
        return {
            "persona": "Kamu adalah asisten pembelajaran Bahasa Inggris.",
            "temperature": 0.7,
            "max_tokens": 300
        }

    return row

def ai_reply(message):
    # 🔒 FILTER TOPIK (ENGLISH ONLY)
    forbidden = [
        "matematika", "politik", "kesehatan",
        "coding", "agama", "sejarah", "kimia", "fisika"
    ]

    if any(f in message.lower() for f in forbidden):
        return "Maaf, saya hanya dapat membantu pembelajaran Bahasa Inggris."

    # 🔹 Ambil setting AI dari database
    s = get_ai_settings()

    # 🔹 Panggil AI
    res = client.chat.completions.create(
        model=MODEL,
        messages=[
            {
                "role": "system",
                "content": s["persona"]
            },
            {
                "role": "user",
                "content": message
            }
        ],
        temperature=s["temperature"],
        max_tokens=s["max_tokens"]
    )

    return res.choices[0].message.content


# =====================
# CHAT DB
# =====================
def save_chat(email, cid, role, content, title=None):
    db = get_db()
    cur = db.cursor()
    cur.execute("""
        INSERT INTO chats (user_email, conversation_id, role, content, title)
        VALUES (%s,%s,%s,%s,%s)
    """, (email, cid, role, content, title))
    db.commit()
    db.close()

def get_conversations(email):
    db = get_db()
    cur = db.cursor(dictionary=True)
    cur.execute("""
        SELECT conversation_id,
               COALESCE(MAX(title), MIN(content)) AS title
        FROM chats
        WHERE user_email=%s
        GROUP BY conversation_id
        ORDER BY MIN(created_at) DESC
    """, (email,))
    rows = cur.fetchall()
    db.close()
    return rows

def get_history(email, cid):
    db = get_db()
    cur = db.cursor(dictionary=True)
    cur.execute("""
        SELECT role, content
        FROM chats
        WHERE user_email=%s AND conversation_id=%s
        ORDER BY id ASC
    """, (email, cid))
    rows = cur.fetchall()
    db.close()
    return rows

def delete_chat(email, cid):
    db = get_db()
    cur = db.cursor()
    cur.execute("""
        DELETE FROM chats
        WHERE user_email=%s AND conversation_id=%s
    """, (email, cid))
    db.commit()
    db.close()

# =====================
# HTTP HANDLER
# =====================
class Handler(SimpleHTTPRequestHandler):

    # ---------- GET ----------
    def do_GET(self):
        parsed = urlparse(self.path)
        path = parsed.path
        qs = parse_qs(parsed.query)

        if path == "/api/conversations":
            return send_json(self, {
                "ok": True,
                "data": get_conversations(qs["email"][0])
            })

        if path == "/api/history":
            return send_json(self, {
                "ok": True,
                "data": get_history(qs["email"][0], qs["conversation_id"][0])
            })

        if path == "/api/get-persona":
            return send_json(self, {
                "ok": True,
                "data": get_ai_settings()
            })

        if path in ["/api/users", "/api/admin/users"]:
            db = get_db()
            cur = db.cursor(dictionary=True)
            cur.execute("""
                SELECT id, name, email, role, active
                FROM users
                ORDER BY id DESC
            """)
            users = cur.fetchall()
            db.close()
            return send_json(self, {"ok": True, "data": users})

        return super().do_GET()

    # ---------- POST ----------
    def do_POST(self):
        parsed = urlparse(self.path)
        path = parsed.path
        data = read_json(self)

        print("POST PATH:", path)
        print("POST DATA:", data)

        # REGISTER
        if path == "/api/register":
            db = get_db()
            cur = db.cursor()
            cur.execute("""
                INSERT INTO users (name, email, password, role, active)
                VALUES (%s,%s,%s,'User',1)
            """, (
                data.get("name"),
                data.get("email"),
                data.get("password")
            ))
            db.commit()
            db.close()
            return send_json(self, {"ok": True})

        # LOGIN
        if path == "/api/login":
            db = get_db()
            cur = db.cursor(dictionary=True)
            cur.execute("""
                SELECT email, role, active
                FROM users
                WHERE email=%s AND password=%s
            """, (data.get("email"), data.get("password")))
            user = cur.fetchone()
            db.close()

            if not user:
                return send_json(self, {"ok": False, "error": "Login gagal"}, 401)

            if user["active"] != 1:
                return send_json(self, {"ok": False, "error": "Akun nonaktif"}, 403)

            return send_json(self, {
                "ok": True,
                "email": user["email"],
                "role": user["role"]
            })

        # CHAT
        if path == "/api/generate":
            email = data["email"]
            cid = data["conversation_id"]
            msg = data["message"]

            save_chat(email, cid, "user", msg, msg[:60])
            reply = ai_reply(msg)
            save_chat(email, cid, "assistant", reply)

            return send_json(self, {"ok": True, "reply": reply})

        # DELETE CHAT
        if path == "/api/delete-conversation":
            delete_chat(data["email"], data["conversation_id"])
            return send_json(self, {"ok": True})

# ================= ADMIN PERSONA =================
        if path.startswith("/api/save-persona"):
            print("✅ ADMIN PERSONA MASUK")

            persona = data.get("system_prompt") or data.get("persona")
            style = data.get("style", "Formal")
            temperature = float(data.get("temperature", 0.7))
            max_tokens = int(data.get("max_tokens", 300))

            db = get_db()
            cur = db.cursor()
            cur.execute("""
                INSERT INTO ai_settings (persona, gaya_jawaban, temperature, max_tokens)
                VALUES (%s,%s,%s,%s)
            """, (persona, style, temperature, max_tokens))
            db.commit()
            db.close()

            return send_json(self, {"ok": True})


        # DELETE USER (ADMIN)
        if path in ["/api/delete-user", "/api/admin/delete-user"]:
            db = get_db()
            cur = db.cursor()
            cur.execute("DELETE FROM users WHERE id=%s", (data.get("id"),))
            db.commit()
            db.close()
            return send_json(self, {"ok": True})

        return send_json(self, {"ok": False, "error": "Endpoint tidak ditemukan"}, 404)

# =====================
# RUN SERVER
# =====================
print("✅ Server berjalan di http://localhost:8000")
HTTPServer(("", PORT), Handler).serve_forever()
