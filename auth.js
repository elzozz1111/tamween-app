/* auth.js - Google Identity Services sign-in, session, shop-code registration */

const GOOGLE_CLIENT_ID = "1067892431392-r2099fod05og58850uao5s6397l3qd2f.apps.googleusercontent.com";

const SESSION_KEY = "tamween_session";
const ACTIVITY_KEY = "tamween_activity";
const INACTIVITY_LIMIT = 12 * 60 * 60 * 1000; // 12 hours

let session = { token: null, expiry: 0, role: null, name: null, email: null };

function loadGisScript() {
  return new Promise(function (resolve, reject) {
    const s = document.createElement("script");
    s.src = "https://accounts.google.com/gsi/client";
    s.async = true; s.defer = true;
    s.onload = resolve; s.onerror = reject;
    document.head.appendChild(s);
  });
}

function tokenExpiry(token) {
  try {
    const part = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    return JSON.parse(atob(part)).exp * 1000;
  } catch (e) { return 0; }
}

function saveSession() { localStorage.setItem(SESSION_KEY, JSON.stringify(session)); }
function touchActivity() { localStorage.setItem(ACTIVITY_KEY, String(Date.now())); }

async function initAuth() {
  await loadGisScript();
  google.accounts.id.initialize({ client_id: GOOGLE_CLIENT_ID, callback: onGoogleCredential });

  // 12h inactivity guard
  const last = parseInt(localStorage.getItem(ACTIVITY_KEY) || "0", 10);
  if (last && Date.now() - last > INACTIVITY_LIMIT) localStorage.removeItem(SESSION_KEY);

  const saved = localStorage.getItem(SESSION_KEY);
  if (saved) {
    try { session = JSON.parse(saved); } catch (e) { session = { token: null }; }
    if (session.token && session.expiry > Date.now() + 60 * 1000) {
      const res = await apiCall("login", { idToken: session.token });
      if (res.success) { onAuthSuccess(res); startSessionKeeper(); return; }
      session = { token: null };
      if (res.error !== "SHOP_CODE_REQUIRED") showLoginError(res.ar || "انتهت الجلسة، سجّل الدخول مرة أخرى.");
    } else {
      session = { token: null };
    }
  }
  showLogin();
  renderGoogleButton();
}

function renderGoogleButton() {
  const box = document.getElementById("gButton");
  box.innerHTML = "";
  google.accounts.id.renderButton(box, {
    theme: "filled_blue", size: "large", shape: "rectangular",
    text: "signin_with", locale: "ar", width: 300
  });
}

function onGoogleCredential(resp) {
  session.token = resp.credential;
  session.expiry = tokenExpiry(resp.credential);
  saveSession(); touchActivity();
  finishLogin({});
}

async function finishLogin(extra) {
  const payload = Object.assign({ idToken: session.token }, extra);
  const res = await apiCall("login", payload);
  if (res.success) { onAuthSuccess(res); startSessionKeeper(); return; }
  if (res.error === "SHOP_CODE_REQUIRED") { showShopCodeBox(); return; }
  showLoginError(res.ar || "تعذر تسجيل الدخول.");
}

function submitShopCode() {
  const code = document.getElementById("shopCodeInput").value.trim();
  if (!code) { showLoginError("اكتب كود المحل أولاً."); return; }
  finishLogin({ shopCode: code });
}

/* Silent refresh when the token is close to expiry */
function startSessionKeeper() {
  setInterval(function () {
    touchActivity();
    if (session.token && session.expiry - Date.now() < 5 * 60 * 1000) {
      try { google.accounts.id.prompt(); } catch (e) { /* ignore */ }
    }
  }, 60 * 1000);
}

/* ---- Login screen helpers ---- */
function showLogin(msg) {
  document.getElementById("loginScreen").classList.remove("hidden");
  document.getElementById("appShell").classList.add("hidden");
  if (msg) showLoginError(msg);
}
function showLoginError(msg) {
  const el = document.getElementById("loginError");
  el.textContent = msg || "";
  el.classList.toggle("hidden", !msg);
}
function showShopCodeBox() {
  document.getElementById("shopCodeBox").classList.remove("hidden");
  showLoginError("أول دخول لهذا البريد: اكتب كود المحل لإتمام التسجيل.");
}
function onAuthSuccess(res) {
  session.role = res.role; session.name = res.name || ""; session.email = res.email || "";
  saveSession(); touchActivity();
  document.getElementById("loginScreen").classList.add("hidden");
  document.getElementById("appShell").classList.remove("hidden");
  document.getElementById("userName").textContent = session.name || session.email;
  document.getElementById("userRole").textContent = (session.role === "owner") ? "صاحب المحل" : "كاشير";
  onAuthReady(); // hook in ui.js
}
function logout() {
  localStorage.removeItem(SESSION_KEY);
  session = { token: null, expiry: 0, role: null, name: null, email: null };
  try { google.accounts.id.disable(); } catch (e) { }
  location.reload();
}
