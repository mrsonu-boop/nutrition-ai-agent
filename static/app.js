/* ============================================================
   NutriGenie – AI Nutrition Agent  |  Frontend JavaScript
   IBM Watsonx.ai + Granite  |  app.js
   ============================================================ */

"use strict";

// ── State ────────────────────────────────────────────────────
const state = {
  chatHistory: [],
  userProfile: {},
  familyMembers: [],
  currentTab: "chat",
};

// ── DOM ready ────────────────────────────────────────────────
document.addEventListener("DOMContentLoaded", () => {
  loadStateFromStorage();
  initNavTabs();
  initTheme();
  initChat();
  loadTips();
  populateFoodTable();
  initChatInput();
  initFamilyGrid();
  loadProfileFromState();
});

// ════════════════════════════════════════════════════════════
//  LOCAL STORAGE HELPERS
// ════════════════════════════════════════════════════════════
function saveState() {
  try {
    localStorage.setItem("ng_history", JSON.stringify(state.chatHistory.slice(-30)));
    localStorage.setItem("ng_profile", JSON.stringify(state.userProfile));
    localStorage.setItem("ng_family",  JSON.stringify(state.familyMembers));
  } catch(e) { /* quota exceeded – ignore */ }
}

function loadStateFromStorage() {
  try {
    state.chatHistory   = JSON.parse(localStorage.getItem("ng_history")  || "[]");
    state.userProfile   = JSON.parse(localStorage.getItem("ng_profile")  || "{}");
    state.familyMembers = JSON.parse(localStorage.getItem("ng_family")   || "[]");
  } catch(e) {
    state.chatHistory = []; state.userProfile = {}; state.familyMembers = [];
  }
}

// ════════════════════════════════════════════════════════════
//  NAVIGATION TABS
// ════════════════════════════════════════════════════════════
function initNavTabs() {
  document.querySelectorAll(".nav-pill[data-tab]").forEach(link => {
    link.addEventListener("click", e => {
      e.preventDefault();
      switchTab(link.dataset.tab);
    });
  });
}

function switchTab(tabId) {
  state.currentTab = tabId;

  // Activate nav link
  document.querySelectorAll(".nav-pill[data-tab]").forEach(l => {
    l.classList.toggle("active", l.dataset.tab === tabId);
  });

  // Show correct panel
  document.querySelectorAll(".tab-content-panel").forEach(p => {
    p.classList.toggle("active", p.id === `tab-${tabId}`);
  });

  // Close navbar collapse on mobile
  const collapse = document.getElementById("navMenu");
  if (collapse && collapse.classList.contains("show")) {
    bootstrap.Collapse.getInstance(collapse)?.hide();
  }
}

// ════════════════════════════════════════════════════════════
//  DARK MODE
// ════════════════════════════════════════════════════════════
function initTheme() {
  const saved = localStorage.getItem("ng_theme") || "light";
  applyTheme(saved);

  document.getElementById("themeToggle").addEventListener("click", () => {
    const current = document.documentElement.getAttribute("data-theme");
    const next = current === "dark" ? "light" : "dark";
    applyTheme(next);
    localStorage.setItem("ng_theme", next);
  });
}

function applyTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  const icon = document.getElementById("themeIcon");
  if (icon) {
    icon.className = theme === "dark" ? "bi bi-sun-fill" : "bi bi-moon-fill";
  }
}

// ════════════════════════════════════════════════════════════
//  HERO BANNER
// ════════════════════════════════════════════════════════════
function dismissHero() {
  const hero = document.getElementById("heroBanner");
  if (hero) { hero.style.display = "none"; }
  switchTab("chat");
}

// ════════════════════════════════════════════════════════════
//  CHAT INTERFACE
// ════════════════════════════════════════════════════════════
function initChat() {
  const messages = document.getElementById("chatMessages");

  // Restore or show welcome
  if (state.chatHistory.length > 0) {
    state.chatHistory.forEach(m => renderMessage(m.role, m.content, false));
    scrollToBottom();
  } else {
    messages.innerHTML = `
      <div class="text-center py-4">
        <span style="font-size:3rem;display:block;margin-bottom:.5rem;animation:float 4s ease-in-out infinite">🥗</span>
        <div style="font-weight:700;font-size:1.1rem;margin-bottom:.3rem">Welcome to NutriGenie AI!</div>
        <div style="font-size:.88rem;color:var(--text-muted);max-width:320px;margin:0 auto">
          I'm your personal nutrition coach powered by IBM Watsonx.ai + Granite.<br>
          Ask me anything about food, diet plans, or healthy Indian recipes!
        </div>
      </div>`;
  }

  // Button listeners
  document.getElementById("sendBtn").addEventListener("click", sendMessage);
  document.getElementById("clearChatBtn").addEventListener("click", clearChat);
  document.getElementById("exportChatBtn").addEventListener("click", exportChat);
}

function initChatInput() {
  const textarea = document.getElementById("chatInput");
  const counter  = document.getElementById("charCount");

  textarea.addEventListener("input", () => {
    // Auto-resize
    textarea.style.height = "auto";
    textarea.style.height = Math.min(textarea.scrollHeight, 120) + "px";
    // Char count
    counter.textContent = `${textarea.value.length}/1000`;
  });

  textarea.addEventListener("keydown", e => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  });
}

async function sendMessage() {
  const textarea = document.getElementById("chatInput");
  const sendBtn  = document.getElementById("sendBtn");
  const msg      = textarea.value.trim();

  if (!msg) return;

  // Hide quick prompts after first message
  const qp = document.getElementById("quickPrompts");
  if (qp) qp.style.display = "none";

  // Add user message to UI + state
  textarea.value = "";
  textarea.style.height = "auto";
  document.getElementById("charCount").textContent = "0/1000";

  renderMessage("user", msg, true);
  state.chatHistory.push({ role: "user", content: msg });

  sendBtn.disabled = true;

  // Typing indicator
  const typingId = showTyping();

  try {
    const response = await fetch("/api/chat", {
      method:  "POST",
      headers: { "Content-Type": "application/json" },
      body:    JSON.stringify({
        message: msg,
        history: state.chatHistory.slice(-8),
        profile: state.userProfile,
      }),
    });

    const data = await response.json();
    removeTyping(typingId);

    if (data.error) {
      renderMessage("bot", `❌ **Error:** ${data.error}`, true);
    } else {
      renderMessage("bot", data.reply, true);
      state.chatHistory.push({ role: "assistant", content: data.reply });
      if (data.model) document.getElementById("modelBadge").textContent = data.model.replace("ibm/", "");
      saveState();
    }
  } catch (err) {
    removeTyping(typingId);
    renderMessage("bot", "❌ **Connection error.** Please check your Flask server is running and API credentials are configured in `.env`.", true);
  }

  sendBtn.disabled = false;
  scrollToBottom();
}

function startChat(msg) {
  const textarea = document.getElementById("chatInput");
  textarea.value = msg;
  // Trigger input event for resize
  textarea.dispatchEvent(new Event("input"));
  switchTab("chat");
  // Small delay to let DOM update
  setTimeout(sendMessage, 100);
}

function renderMessage(role, content, animate) {
  const container = document.getElementById("chatMessages");

  // Remove welcome screen on first real message
  const welcome = container.querySelector(".text-center");
  if (welcome && role === "user") welcome.remove();

  const time = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  const isUser = role === "user";

  const bubble = document.createElement("div");
  bubble.className = `chat-bubble ${isUser ? "user" : "bot"}${animate ? "" : " no-anim"}`;

  const formattedContent = isUser
    ? escapeHtml(content).replace(/\n/g, "<br>")
    : formatBotMessage(content);

  bubble.innerHTML = `
    <div class="bubble-avatar ${isUser ? "user-avatar" : "bot-avatar"}">
      ${isUser ? "👤" : "🥗"}
    </div>
    <div>
      <div class="bubble-content">${formattedContent}</div>
      <div class="bubble-time">${time}</div>
    </div>`;

  container.appendChild(bubble);
  scrollToBottom();
}

function formatBotMessage(text) {
  // Simple markdown-like formatting
  return text
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    // Bold
    .replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>")
    // Bullet points
    .replace(/^[-•]\s(.+)/gm, "<li>$1</li>")
    .replace(/(<li>.*<\/li>)/s, m => `<ul>${m}</ul>`)
    // Numbered lists
    .replace(/^\d+\.\s(.+)/gm, "<li>$1</li>")
    // Newlines to <br>
    .replace(/\n\n/g, "</p><p>")
    .replace(/\n/g, "<br>")
    .replace(/^(.*)$/, "<p>$1</p>");
}

function escapeHtml(str) {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function showTyping() {
  const container = document.getElementById("chatMessages");
  const id = "typing_" + Date.now();
  const div = document.createElement("div");
  div.id = id;
  div.className = "chat-bubble bot typing-indicator";
  div.innerHTML = `
    <div class="bubble-avatar bot-avatar">🥗</div>
    <div class="bubble-content">
      <div class="typing-dots"><span></span><span></span><span></span></div>
    </div>`;
  container.appendChild(div);
  scrollToBottom();
  return id;
}

function removeTyping(id) {
  const el = document.getElementById(id);
  if (el) el.remove();
}

function scrollToBottom() {
  const c = document.getElementById("chatMessages");
  c.scrollTop = c.scrollHeight;
}

function clearChat() {
  if (!confirm("Clear all chat history?")) return;
  state.chatHistory = [];
  saveState();
  const messages = document.getElementById("chatMessages");
  messages.innerHTML = `
    <div class="text-center py-4">
      <span style="font-size:3rem;display:block;margin-bottom:.5rem;animation:float 4s ease-in-out infinite">🥗</span>
      <div style="font-weight:700;font-size:1.1rem;margin-bottom:.3rem">Chat cleared!</div>
      <div style="font-size:.88rem;color:var(--text-muted)">Start a new conversation with NutriGenie.</div>
    </div>`;
  document.getElementById("quickPrompts").style.display = "block";
  showToast("Chat cleared", "info", "🗑️");
}

function exportChat() {
  if (state.chatHistory.length === 0) { showToast("No messages to export", "warning", "⚠️"); return; }
  const lines = state.chatHistory.map(m =>
    `[${m.role.toUpperCase()}] ${m.content}`
  ).join("\n\n");
  const blob = new Blob([`NutriGenie Chat Export\n${"=".repeat(40)}\n\n${lines}`], { type: "text/plain" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = "nutrigenie-chat.txt"; a.click();
  URL.revokeObjectURL(url);
  showToast("Chat exported!", "success", "✅");
}

// ════════════════════════════════════════════════════════════
//  NUTRITION TIPS
// ════════════════════════════════════════════════════════════
async function loadTips() {
  const container = document.getElementById("tipsContainer");
  if (!container) return;
  container.innerHTML = `<div class="text-center py-2 text-muted"><i class="bi bi-arrow-clockwise spin"></i> Loading…</div>`;

  try {
    const res  = await fetch("/api/quick-tips");
    const data = await res.json();
    container.innerHTML = data.tips.map(t => `
      <div class="tip-item">
        <span class="tip-icon">${t.icon}</span>
        <span>${t.tip}</span>
      </div>`).join("");
  } catch {
    container.innerHTML = `<div class="text-muted small py-2">Could not load tips. Make sure the server is running.</div>`;
  }
}

// ════════════════════════════════════════════════════════════
//  QUICK BMI (sidebar)
// ════════════════════════════════════════════════════════════
async function quickBMI() {
  const weight = parseFloat(document.getElementById("quickWeight").value);
  const height = parseFloat(document.getElementById("quickHeight").value);
  const result = document.getElementById("quickBMIResult");

  if (!weight || !height || weight < 20 || height < 100) {
    result.innerHTML = `<div class="text-danger small mt-1">Please enter valid weight & height</div>`;
    return;
  }

  try {
    const res  = await fetch("/api/bmi", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ weight, height }) });
    const data = await res.json();
    if (data.error) throw new Error(data.error);

    const colors = { "Healthy Weight": "success", "Underweight": "warning", "Overweight": "warning", "Obese": "danger" };
    const cls = colors[data.category] || "secondary";
    result.innerHTML = `
      <div class="d-flex justify-content-between align-items-center mt-2">
        <span class="fw-600" style="font-size:1.3rem">${data.bmi}</span>
        <span class="badge bg-${cls}">${data.category}</span>
      </div>
      <div class="bmi-gauge mt-2"><div class="bmi-needle" style="left:${bmiToPercent(data.bmi)}%"></div></div>
      <div class="small text-muted mt-1">${data.advice}</div>`;
  } catch(e) {
    result.innerHTML = `<div class="text-danger small mt-1">${e.message}</div>`;
  }
}

function bmiToPercent(bmi) {
  // Map BMI 15-40 to 0-100%
  return Math.min(100, Math.max(0, ((bmi - 15) / 25) * 100));
}

// ════════════════════════════════════════════════════════════
//  BMI CALCULATOR (Dashboard)
// ════════════════════════════════════════════════════════════
async function calculateBMI() {
  const weight = parseFloat(document.getElementById("bmiWeight").value);
  const height = parseFloat(document.getElementById("bmiHeight").value);
  const result = document.getElementById("bmiResult");

  if (!weight || !height) { result.innerHTML = `<div class="text-danger small">Please enter weight and height.</div>`; return; }

  try {
    const res  = await fetch("/api/bmi", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ weight, height }) });
    const data = await res.json();
    if (data.error) throw new Error(data.error);

    const cls = { "Healthy Weight": "#22c55e", "Underweight": "#f59e0b", "Overweight": "#f59e0b", "Obese": "#ef4444" };
    const color = cls[data.category] || "#6b7280";

    result.innerHTML = `
      <div class="bmi-display">
        <div class="bmi-number" style="color:${color}">${data.bmi}</div>
        <div style="font-size:.8rem;color:var(--text-muted);margin:.2rem 0">BMI Score</div>
        <span class="badge" style="background:${color};padding:.3rem .8rem;border-radius:20px;font-size:.8rem">${data.category}</span>
        <div class="bmi-gauge mt-3"><div class="bmi-needle" style="left:${bmiToPercent(data.bmi)}%"></div></div>
        <div style="display:flex;justify-content:space-between;font-size:.68rem;color:var(--text-muted);margin-top:.2rem">
          <span>15 ↓</span><span>Underweight</span><span>Normal</span><span>Overweight</span><span>↑ 40</span>
        </div>
        <div style="margin-top:.75rem;padding:.6rem;background:var(--surface-2);border-radius:8px;font-size:.82rem;text-align:left">
          <strong>Advice:</strong> ${data.advice}<br>
          <strong>Healthy range:</strong> ${data.healthy_range}
        </div>
      </div>`;
  } catch(e) {
    result.innerHTML = `<div class="text-danger small">${e.message}</div>`;
  }
}

// ════════════════════════════════════════════════════════════
//  CALORIE CALCULATOR (Dashboard)
// ════════════════════════════════════════════════════════════
async function calculateCalories() {
  const fields = { weight: "calWeight", height: "calHeight", age: "calAge" };
  const vals   = {};
  for (const [k, id] of Object.entries(fields)) {
    const v = parseFloat(document.getElementById(id).value);
    if (!v) { showToast(`Please enter your ${k}`, "warning", "⚠️"); return; }
    vals[k] = v;
  }

  const payload = {
    ...vals,
    gender:   document.getElementById("calGender").value,
    activity: document.getElementById("calActivity").value,
    goal:     document.getElementById("calGoal").value,
  };

  try {
    const res  = await fetch("/api/calories", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
    const data = await res.json();
    if (data.error) throw new Error(data.error);

    document.getElementById("calorieResult").innerHTML = `
      <div class="calorie-ring">
        <div class="calorie-ring-label">${data.target.toLocaleString()}</div>
        <div class="calorie-ring-sub">kcal / day target</div>
      </div>
      <div style="font-size:.82rem">
        <div class="d-flex justify-content-between py-1 border-bottom" style="border-color:var(--border)!important">
          <span class="text-muted">BMR (base)</span><strong>${data.bmr.toLocaleString()} kcal</strong>
        </div>
        <div class="d-flex justify-content-between py-1 border-bottom" style="border-color:var(--border)!important">
          <span class="text-muted">TDEE (maintenance)</span><strong>${data.tdee.toLocaleString()} kcal</strong>
        </div>
        <div class="d-flex justify-content-between py-1">
          <span class="text-muted">Goal target</span><strong style="color:var(--primary)">${data.target.toLocaleString()} kcal</strong>
        </div>
      </div>`;

    // Show macros
    renderMacros(data);
  } catch(e) {
    document.getElementById("calorieResult").innerHTML = `<div class="text-danger small">${e.message}</div>`;
  }
}

function renderMacros(data) {
  const container = document.getElementById("macroDisplay");
  const total = data.protein_g * 4 + data.carbs_g * 4 + data.fat_g * 9;

  container.innerHTML = `
    <div class="macro-rings w-100">
      <div style="font-weight:700;font-size:.9rem;margin-bottom:.5rem">Daily Macro Targets</div>

      <div class="macro-bar-row">
        <span class="macro-label">Protein</span>
        <div class="macro-bar-track">
          <div class="macro-bar-fill protein" data-width="${(data.protein_g*4/total*100).toFixed(0)}"></div>
        </div>
        <span class="macro-value" style="color:#f59e0b">${data.protein_g}g</span>
      </div>

      <div class="macro-bar-row">
        <span class="macro-label">Carbs</span>
        <div class="macro-bar-track">
          <div class="macro-bar-fill carbs" data-width="${(data.carbs_g*4/total*100).toFixed(0)}"></div>
        </div>
        <span class="macro-value" style="color:#3b82f6">${data.carbs_g}g</span>
      </div>

      <div class="macro-bar-row">
        <span class="macro-label">Fat</span>
        <div class="macro-bar-track">
          <div class="macro-bar-fill fat" data-width="${(data.fat_g*9/total*100).toFixed(0)}"></div>
        </div>
        <span class="macro-value" style="color:#22c55e">${data.fat_g}g</span>
      </div>

      <div style="font-size:.75rem;color:var(--text-muted);margin-top:.75rem;text-align:center">
        30% Protein · 45% Carbs · 25% Fat (balanced split)
      </div>
    </div>`;

  // Animate bars after render
  requestAnimationFrame(() => {
    container.querySelectorAll(".macro-bar-fill").forEach(bar => {
      setTimeout(() => { bar.style.width = bar.dataset.width + "%"; }, 100);
    });
  });
}

// ════════════════════════════════════════════════════════════
//  FOOD TABLE (Dashboard)
// ════════════════════════════════════════════════════════════
const FOOD_DATA = [
  ["Moong Dal (cooked, 1 cup)", "240 ml", 212, "14g", "38g", "1g", "15g"],
  ["Whole Wheat Roti (1 medium)", "40g", 120, "4g", "22g", "3g", "3g"],
  ["Brown Rice (cooked, 1 cup)", "195g", 218, "5g", "46g", "2g", "4g"],
  ["White Rice (cooked, 1 cup)", "185g", 206, "4g", "45g", "0g", "1g"],
  ["Paneer (100g)", "100g", 265, "18g", "4g", "20g", "0g"],
  ["Chickpeas / Chole (cooked, 1 cup)", "164g", 269, "15g", "45g", "4g", "12g"],
  ["Rajma / Kidney Beans (cooked, 1 cup)", "177g", 225, "15g", "40g", "1g", "11g"],
  ["Idli (1 piece)", "40g", 39, "2g", "8g", "0g", "0g"],
  ["Dosa (1 medium)", "80g", 168, "4g", "30g", "4g", "1g"],
  ["Poha (cooked, 1 cup)", "200g", 220, "5g", "42g", "4g", "2g"],
  ["Dahi / Curd (1 cup)", "245g", 150, "11g", "12g", "6g", "0g"],
  ["Sprouts (mixed, 1 cup)", "104g", 62, "7g", "12g", "1g", "4g"],
  ["Palak / Spinach (cooked, 1 cup)", "180g", 41, "5g", "7g", "0g", "4g"],
  ["Banana (1 medium)", "118g", 105, "1g", "27g", "0g", "3g"],
  ["Apple (1 medium)", "182g", 95, "0g", "25g", "0g", "4g"],
  ["Almonds (25g)", "25g", 144, "5g", "6g", "12g", "3g"],
  ["Ghee (1 tsp)", "5g", 45, "0g", "0g", "5g", "0g"],
  ["Coconut (fresh, grated, 2 tbsp)", "20g", 70, "1g", "3g", "7g", "2g"],
];

function populateFoodTable() {
  const tbody = document.getElementById("foodTableBody");
  if (!tbody) return;
  tbody.innerHTML = FOOD_DATA.map(r => `
    <tr>
      <td class="fw-500">${r[0]}</td>
      <td class="text-muted">${r[1]}</td>
      <td><span style="font-weight:700;color:var(--primary)">${r[2]}</span></td>
      <td style="color:#f59e0b">${r[3]}</td>
      <td style="color:#3b82f6">${r[4]}</td>
      <td style="color:#22c55e">${r[5]}</td>
      <td>${r[6]}</td>
    </tr>`).join("");
}

// ════════════════════════════════════════════════════════════
//  MEAL PLAN
// ════════════════════════════════════════════════════════════
async function generateMealPlan() {
  const target_calories = parseInt(document.getElementById("mpCalories").value) || 2000;
  const diet_type       = document.getElementById("mpDietType").value;
  const days            = parseInt(document.getElementById("mpDays").value) || 7;
  const display         = document.getElementById("mealPlanDisplay");

  display.innerHTML = `<div class="text-center py-5 text-muted"><i class="bi bi-arrow-clockwise spin fs-3 d-block mb-2"></i>Generating your ${days}-day meal plan…</div>`;

  try {
    const res  = await fetch("/api/meal-plan", {
      method:  "POST",
      headers: { "Content-Type": "application/json" },
      body:    JSON.stringify({ target_calories, diet_type, days }),
    });
    const data = await res.json();
    if (data.error) throw new Error(data.error);

    renderMealPlan(data.plan, target_calories);
    showToast(`${days}-day meal plan generated!`, "success", "🍽️");
  } catch(e) {
    display.innerHTML = `<div class="text-center py-4"><div class="text-danger mb-2">⚠️ ${e.message}</div><p class="text-muted small">Make sure the Flask server is running.</p></div>`;
  }
}

function renderMealPlan(plan, target) {
  const display = document.getElementById("mealPlanDisplay");

  // Summary bar
  const avgCal = Math.round(plan.reduce((s, d) => s + d.total_calories, 0) / plan.length);
  const summary = `
    <div class="ng-card mb-3">
      <div class="card-body-ng d-flex flex-wrap gap-3 align-items-center">
        <div>
          <div style="font-size:.75rem;color:var(--text-muted);font-weight:600;text-transform:uppercase">Avg Daily Calories</div>
          <div style="font-size:1.4rem;font-weight:800;color:var(--primary)">${avgCal.toLocaleString()} kcal</div>
        </div>
        <div class="vr d-none d-sm-block" style="height:40px"></div>
        <div>
          <div style="font-size:.75rem;color:var(--text-muted);font-weight:600;text-transform:uppercase">Target</div>
          <div style="font-size:1.4rem;font-weight:800">${target.toLocaleString()} kcal</div>
        </div>
        <div class="ms-auto">
          <button class="btn btn-sm btn-outline-secondary" onclick="startChat('Based on this meal plan, give me tips to improve my nutrition')">
            <i class="bi bi-robot me-1"></i>AI Tips for This Plan
          </button>
        </div>
      </div>
    </div>`;

  const grid = `<div class="row g-3">${plan.map(day => renderMealDay(day)).join("")}</div>`;
  display.innerHTML = summary + grid;
}

function renderMealDay(day) {
  const isOk = day.within_target;
  const mealIcons = { breakfast: "🌅", lunch: "☀️", dinner: "🌙", snack: "🍎" };

  return `
    <div class="col-md-6 col-xl-4">
      <div class="meal-day-card">
        <div class="meal-day-header">
          <div>
            <span class="day-badge">Day ${day.day}</span>
            <span style="margin-left:.5rem;font-size:.85rem">${day.day_name}</span>
          </div>
          <span class="calorie-badge ${isOk ? "ok" : "high"}">${day.total_calories} kcal</span>
        </div>
        ${mealRow(mealIcons.breakfast, "Breakfast", day.breakfast)}
        ${mealRow(mealIcons.lunch, "Lunch", day.lunch)}
        ${mealRow(mealIcons.dinner, "Dinner", day.dinner)}
        ${mealRow(mealIcons.snack, "Snack", day.snack)}
      </div>
    </div>`;
}

function mealRow(icon, label, meal) {
  return `
    <div class="meal-row">
      <span class="meal-icon">${icon}</span>
      <div>
        <div style="font-size:.68rem;text-transform:uppercase;letter-spacing:.04em;color:var(--text-muted);font-weight:600">${label}</div>
        <div class="meal-name">${meal.name}</div>
      </div>
      <span class="meal-cal">${meal.calories} kcal</span>
    </div>`;
}

// ════════════════════════════════════════════════════════════
//  FAMILY MEMBERS
// ════════════════════════════════════════════════════════════
function addFamilyMember() {
  const name   = document.getElementById("fmName").value.trim();
  const age    = parseInt(document.getElementById("fmAge").value);
  const gender = document.getElementById("fmGender").value;
  const weight = parseFloat(document.getElementById("fmWeight").value);
  const height = parseFloat(document.getElementById("fmHeight").value);
  const goal   = document.getElementById("fmGoal").value;
  const diet   = document.getElementById("fmDiet").value;
  const conds  = document.getElementById("fmConditions").value.trim();

  if (!name) { showToast("Please enter a name", "warning", "⚠️"); return; }

  const member = { id: Date.now(), name, age, gender, weight, height, goal, diet, conditions: conds };

  // Calc BMI if possible
  if (weight && height) {
    const bmi = weight / ((height / 100) ** 2);
    member.bmi = Math.round(bmi * 10) / 10;
    if (bmi < 18.5) member.bmi_cat = "Underweight";
    else if (bmi < 25) member.bmi_cat = "Healthy";
    else if (bmi < 30) member.bmi_cat = "Overweight";
    else member.bmi_cat = "Obese";
  }

  state.familyMembers.push(member);
  saveState();
  renderFamilyGrid();

  // Reset form
  ["fmName","fmAge","fmWeight","fmHeight","fmConditions"].forEach(id => { const el = document.getElementById(id); if (el) el.value = ""; });
  showToast(`${name} added to your family!`, "success", "👨‍👩‍👧");
}

function removeFamilyMember(id) {
  state.familyMembers = state.familyMembers.filter(m => m.id !== id);
  saveState();
  renderFamilyGrid();
  showToast("Member removed", "info", "🗑️");
}

function initFamilyGrid() { renderFamilyGrid(); }

function renderFamilyGrid() {
  const grid = document.getElementById("familyMembersGrid");
  if (!grid) return;

  if (state.familyMembers.length === 0) {
    grid.innerHTML = `
      <div class="text-center py-5 text-muted">
        <div class="empty-state-icon">👨‍👩‍👧‍👦</div>
        <h5>No family members added yet</h5>
        <p>Add your family members to get personalized nutrition plans for everyone</p>
      </div>`;
    return;
  }

  const avatarMap = { male: "👨", female: "👩" };

  grid.innerHTML = `<div class="row g-3">${state.familyMembers.map(m => {
    const bmiColor = m.bmi_cat === "Healthy" ? "#22c55e" : m.bmi_cat === "Obese" ? "#ef4444" : "#f59e0b";
    return `
      <div class="col-md-6 col-xl-4">
        <div class="family-card">
          <div class="d-flex align-items-start gap-3">
            <div class="family-avatar">${avatarMap[m.gender] || "👤"}</div>
            <div class="flex-grow-1">
              <div class="d-flex justify-content-between align-items-start">
                <div class="family-name">${m.name}</div>
                <button class="btn btn-xs btn-outline-secondary" onclick="removeFamilyMember(${m.id})" title="Remove">
                  <i class="bi bi-trash3"></i>
                </button>
              </div>
              <div class="family-meta mb-2">
                ${m.age ? `${m.age} yrs · ` : ""}${m.gender} · ${m.diet || "No restriction"}
                ${m.conditions ? ` · <span class="text-danger">${m.conditions}</span>` : ""}
              </div>
              <div class="d-flex flex-wrap gap-2 mb-2">
                ${m.weight ? `<span class="badge bg-light text-dark border">${m.weight}kg</span>` : ""}
                ${m.height ? `<span class="badge bg-light text-dark border">${m.height}cm</span>` : ""}
                ${m.bmi ? `<span class="family-bmi-badge" style="background:${bmiColor}20;color:${bmiColor};border:1px solid ${bmiColor}40">BMI ${m.bmi}</span>` : ""}
              </div>
              <button class="btn btn-sm btn-primary w-100" onclick="askForMember('${m.name.replace(/'/g, "\\'")}', '${m.diet}', '${m.goal}', '${m.conditions}')">
                <i class="bi bi-robot me-1"></i>Get Nutrition Plan
              </button>
            </div>
          </div>
        </div>
      </div>`;
  }).join("")}</div>`;
}

function askForMember(name, diet, goal, conditions) {
  const q = `Give a personalized weekly nutrition plan for ${name}. Diet type: ${diet}. Goal: ${goal}. ${conditions ? `Conditions: ${conditions}.` : ""} Include Indian meal suggestions.`;
  startChat(q);
}

// ════════════════════════════════════════════════════════════
//  PROFILE
// ════════════════════════════════════════════════════════════
function loadProfileFromState() {
  const p = state.userProfile;
  if (!p || !p.name) return;

  const fields = { profileName: "name", profileAge: "age", profileWeight: "weight", profileHeight: "height", profileGender: "gender", profileActivity: "activity", profileGoal: "goal", profileDiet: "diet_type", profileAllergies: "allergies", profileConditions: "conditions" };

  for (const [id, key] of Object.entries(fields)) {
    const el = document.getElementById(id);
    if (el && p[key]) el.value = p[key];
  }
}

function saveProfile() {
  const profile = {
    name:       document.getElementById("profileName").value.trim(),
    age:        document.getElementById("profileAge").value,
    gender:     document.getElementById("profileGender").value,
    weight:     document.getElementById("profileWeight").value,
    height:     document.getElementById("profileHeight").value,
    activity:   document.getElementById("profileActivity").value,
    goal:       document.getElementById("profileGoal").value,
    diet_type:  document.getElementById("profileDiet").value,
    allergies:  document.getElementById("profileAllergies").value.trim(),
    conditions: document.getElementById("profileConditions").value.trim(),
  };

  state.userProfile = profile;
  saveState();
  showToast("Profile saved! The AI will now personalize responses for you.", "success", "✅");
}

function getPersonalizedPlan() {
  saveProfile();
  const p = state.userProfile;
  if (!p.name) { showToast("Please fill in your profile first", "warning", "⚠️"); return; }

  const q = `Create a personalized 7-day Indian meal plan for me. Here's my profile:
- Name: ${p.name}, Age: ${p.age || "not specified"}, Gender: ${p.gender || "not specified"}
- Weight: ${p.weight || "?"}kg, Height: ${p.height || "?"}cm
- Goal: ${p.goal || "general health"}, Activity: ${p.activity || "moderate"}
- Diet: ${p.diet_type || "vegetarian"}
- Allergies: ${p.allergies || "none"}
- Conditions: ${p.conditions || "none"}
Please include calorie targets, macro breakdown, and specific Indian meal suggestions.`;

  startChat(q);
}

function toggleChip(el) {
  el.classList.toggle("active");
}

// ════════════════════════════════════════════════════════════
//  TOAST NOTIFICATIONS
// ════════════════════════════════════════════════════════════
function showToast(message, type = "info", icon = "ℹ️") {
  const container = document.getElementById("toastContainer");
  const id = "toast_" + Date.now();

  const toast = document.createElement("div");
  toast.id = id;
  toast.className = `ng-toast mb-2`;
  toast.innerHTML = `<span style="font-size:1.1rem">${icon}</span><span>${message}</span>`;

  // Color coding
  const borders = { success: "#22c55e", error: "#ef4444", warning: "#f59e0b", info: "#3b82f6" };
  toast.style.borderLeft = `4px solid ${borders[type] || "#3b82f6"}`;

  container.appendChild(toast);

  // Auto remove
  setTimeout(() => {
    toast.style.opacity = "0";
    toast.style.transform = "translateX(20px)";
    toast.style.transition = "all .3s ease";
    setTimeout(() => toast.remove(), 300);
  }, 3500);
}

// ════════════════════════════════════════════════════════════
//  UTILITY
// ════════════════════════════════════════════════════════════
// Expose functions used by inline HTML onclick handlers
window.startChat          = startChat;
window.dismissHero        = dismissHero;
window.loadTips           = loadTips;
window.quickBMI           = quickBMI;
window.calculateBMI       = calculateBMI;
window.calculateCalories  = calculateCalories;
window.generateMealPlan   = generateMealPlan;
window.addFamilyMember    = addFamilyMember;
window.removeFamilyMember = removeFamilyMember;
window.askForMember       = askForMember;
window.saveProfile        = saveProfile;
window.getPersonalizedPlan= getPersonalizedPlan;
window.toggleChip         = toggleChip;
