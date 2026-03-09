// ── auth.js — Login page logic ────────────────────────────────
import { db } from "./firebase-config.js";
import {
  collection, getDocs, query, where,
  addDoc, serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";

// ── Simple SHA-256 hash (for password storage) ─────────────────
async function hashPassword(password) {
  const msgBuffer = new TextEncoder().encode(password);
  const hashBuffer = await crypto.subtle.digest("SHA-256", msgBuffer);
  const hashArray  = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map(b => b.toString(16).padStart(2, "0")).join("");
}

// ── Check if admin account exists, create it if not ────────────
async function ensureAdminExists() {
  const snap = await getDocs(query(collection(db, "users"), where("role", "==", "admin")));
  if (snap.empty) {
    // Create default admin account on first run
    const hash = await hashPassword("admin123");
    await addDoc(collection(db, "users"), {
      username:   "admin",
      password:   hash,
      role:       "admin",
      fullName:   "Administrator",
      createdAt:  serverTimestamp(),
      active:     true
    });
    console.log("Default admin account created: admin / admin123");
  }
}

// ── Login ──────────────────────────────────────────────────────
window.doLogin = async function() {
  const btn      = document.getElementById("loginBtn");
  const errEl    = document.getElementById("loginError");
  const username = document.getElementById("loginUsername").value.trim().toLowerCase();
  const password = document.getElementById("loginPassword").value;

  if (!username || !password) {
    showError("Please enter both username and password.");
    return;
  }

  btn.textContent = "Signing in…";
  btn.disabled    = true;
  errEl.classList.remove("show");

  try {
    await ensureAdminExists();

    const hash = await hashPassword(password);
    const snap = await getDocs(
      query(collection(db, "users"),
            where("username", "==", username),
            where("password", "==", hash),
            where("active",   "==", true))
    );

    if (snap.empty) {
      showError("Invalid username or password.");
      btn.textContent = "Sign In →";
      btn.disabled    = false;
      return;
    }

    const userDoc  = snap.docs[0];
    const userData = userDoc.data();

    // Save session to sessionStorage
    sessionStorage.setItem("libra_user", JSON.stringify({
      id:       userDoc.id,
      username: userData.username,
      fullName: userData.fullName,
      role:     userData.role
    }));

    // Log login event
    await addDoc(collection(db, "login_logs"), {
      userId:    userDoc.id,
      username:  userData.username,
      fullName:  userData.fullName,
      role:      userData.role,
      loginAt:   serverTimestamp(),
      userAgent: navigator.userAgent
    });

    // Redirect to app
    window.location.href = "index.html";

  } catch(e) {
    showError("Connection error. Check Firebase config.");
    console.error(e);
    btn.textContent = "Sign In →";
    btn.disabled    = false;
  }
};

function showError(msg) {
  const el = document.getElementById("loginError");
  el.textContent = msg;
  el.classList.add("show");
}

// Auto-redirect if already logged in
const existing = sessionStorage.getItem("libra_user");
if (existing) window.location.href = "index.html";
