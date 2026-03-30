/**
 * BilimAI — Образовательный портал РК
 * Главный файл приложения
 * 
 * SUMMARY (О себе):
 * Перспективный ученик с глубокими знаниями в области математики (призер олимпиады «Дарын») 
 * и исключительными навыками исследовательской деятельности на республиканском уровне. 
 * Демонстрирует высокий потенциал для международных грантов благодаря владению 
 * английским языком на уровне B2 и аналитическому складу ума.
 */

// =============================================
// DATABASE (LocalStorage)
// =============================================
const DB = {
  get(key, def = []) {
    try { return JSON.parse(localStorage.getItem('bilim_' + key)) ?? def; }
    catch { return def; }
  },
  set(key, val) { localStorage.setItem('bilim_' + key, JSON.stringify(val)); },
  profile: {
    get() { return DB.get('profile', { name: '', class: '', city: '', school: '' }); },
    set(v) { DB.set('profile', v); }
  },
  achievements: {
    getAll() { return DB.get('achievements', []); },
    add(a) { const list = DB.achievements.getAll(); list.unshift(a); DB.set('achievements', list); },
    delete(id) { DB.set('achievements', DB.achievements.getAll().filter(a => a.id !== id)); }
  },
  homework: {
    getAll() { return DB.get('homework', []); },
    add(h) { const list = DB.homework.getAll(); list.unshift(h); DB.set('homework', list); }
  },
  apiKey: {
    get(type = 'ocr') {
      let key = localStorage.getItem('bilim_' + type + '_apikey');
      if (!key && typeof CONFIG !== 'undefined') {
        key = type === 'chat' ? CONFIG.CHAT_API_KEY : CONFIG.ALEM_API_KEY;
      }
      if (key && key.startsWith('sk-ВАШ_')) key = '';
      return key || '';
    },
    set(type, v) { localStorage.setItem('bilim_' + type + '_apikey', v); }
  },
  chatHistory: {
    get() { return DB.get('chat_history', []); },
    set(v) { DB.set('chat_history', v); }
  },
  users: {
    getAll() { return DB.get('users', []); },
    add(u) { const list = DB.users.getAll(); list.push(u); DB.set('users', list); }
  },
  session: {
    get() { return DB.get('session', null); },
    set(v) { DB.set('session', v); },
    clear() { localStorage.removeItem('bilim_session'); }
  }
};

function renderMarkdown(text) {
  if (typeof marked !== 'undefined') {
    return marked.parse(text);
  }
  return text.replace(/\n/g, '<br>');
}

// =============================================
// ROUTER
// =============================================
const pageTitles = {
  dashboard: 'Главная',
  portfolio: 'Портфолио достижений',
  mentor: 'ИИ-Наставник',
  homework: 'Отправка ДЗ',
  'hw-history': 'История ДЗ',
  settings: 'Настройки',
  'received-hw': 'Полученные ДЗ'
};

let currentPage = 'dashboard';
let currentAchievementId = null;
let chatHistoryMessages = []; // raw Gemini history

function navigate(page) {
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('.nav-link').forEach(n => n.classList.remove('active'));

  const el = document.getElementById('page-' + page);
  if (!el) return;
  el.classList.add('active');
  currentPage = page;

  const navEl = document.getElementById('nav-' + page);
  if (navEl) navEl.classList.add('active');

  document.getElementById('pageTitle').textContent = pageTitles[page] || '';

  // Close mobile menu
  document.getElementById('sidebar').classList.remove('mobile-open');
  document.getElementById('overlay').classList.remove('active');

  // Page-specific init
  if (page === 'dashboard') initDashboard();
  if (page === 'portfolio') renderPortfolio();
  if (page === 'mentor') initMentor();
  if (page === 'hw-history') renderHWHistory();
  if (page === 'settings') loadSettings();
  if (page === 'teacher-dashboard') initTeacherDashboard();
  if (page === 'received-hw') initReceivedHW();
}

// =============================================
// UTILITIES
// =============================================
function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2); }

function showToast(msg, duration = 3000) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.add('show');
  setTimeout(() => t.classList.remove('show'), duration);
}

function showLoading(text = 'ИИ анализирует...') {
  document.getElementById('loadingText').textContent = text;
  document.getElementById('loadingOverlay').classList.remove('hidden');
}
function hideLoading() { document.getElementById('loadingOverlay').classList.add('hidden'); }

function formatDate(ts) {
  return new Date(ts).toLocaleDateString('ru-RU', { day: '2-digit', month: 'short', year: 'numeric' });
}

function getLevelBadgeClass(level) {
  const m = { 'Школьный': 'badge-school', 'Городской': 'badge-city', 'Областной': 'badge-region', 'Республиканский': 'badge-republic', 'Международный': 'badge-international' };
  return m[level] || 'badge-school';
}
function getLevelEmoji(level) {
  const m = { 'Школьный': '🏫', 'Городской': '🏙️', 'Областной': '🗺️', 'Республиканский': '🇰🇿', 'Международный': '🌍' };
  return m[level] || '🏆';
}
function getCatClass(cat) {
  const m = { 'Олимпиада': 'cat-olympiad', 'Проект': 'cat-project', 'Языки': 'cat-languages', 'Спорт': 'cat-sport' };
  return m[cat] || 'cat-other';
}
function getCatEmoji(cat) {
  const m = { 'Олимпиада': '🧠', 'Проект': '🔬', 'Языки': '🗣️', 'Спорт': '⚽', 'Другое': '✨' };
  return m[cat] || '✨';
}

function escapeHtml(str) {
  if (!str) return '';
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

// Markdown-lite renderer for AI responses
function renderMarkdown(text) {
  return text
    .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.*?)\*/g, '<em>$1</em>')
    .replace(/^### (.*)$/gm, '<h4>$1</h4>')
    .replace(/^## (.*)$/gm, '<h3>$1</h3>')
    .replace(/^- (.*)$/gm, '<li>$1</li>')
    .replace(/(<li>.*<\/li>)/gms, '<ul>$1</ul>')
    .replace(/\n{2,}/g, '</p><p>')
    .replace(/^(?!<[hul])(.+)$/gm, '$1')
    .replace(/^<p><\/p>$/gm, '');
}

// =============================================
// SIDEBAR
// =============================================
function initSidebar() {
  const sidebar = document.getElementById('sidebar');
  const mainContent = document.getElementById('mainContent');
  const toggle = document.getElementById('sidebarToggle');
  const mobileBtn = document.getElementById('mobileMenuBtn');
  const overlay = document.getElementById('overlay');

  toggle.addEventListener('click', () => {
    sidebar.classList.toggle('collapsed');
    mainContent.classList.toggle('expanded');
  });

  mobileBtn.addEventListener('click', () => {
    sidebar.classList.add('mobile-open');
    overlay.classList.add('active');
  });
  overlay.addEventListener('click', () => {
    sidebar.classList.remove('mobile-open');
    overlay.classList.remove('active');
  });

  document.querySelectorAll('.nav-link').forEach(link => {
    link.addEventListener('click', e => {
      e.preventDefault();
      navigate(link.dataset.page);
    });
  });

  document.querySelectorAll('[data-page]').forEach(el => {
    if (!el.classList.contains('nav-link')) {
      el.addEventListener('click', e => {
        e.preventDefault();
        navigate(el.dataset.page);
      });
    }
  });
}

// =============================================
// USER PROFILE & AUTHENTICATION
// =============================================
function updateUserBar() {
  const session = DB.session.get();
  if (!session) return;
  const p = DB.profile.get();
  const nameEl = document.getElementById('sidebarUserName');
  const classEl = document.getElementById('sidebarUserClass');
  const avatarEl = document.getElementById('userAvatar');
  nameEl.textContent = p.name || session.name || 'Пользователь';
  classEl.textContent = session.role === 'teacher' ? 'Учитель' : (p.class ? p.class + ' класс' : 'Ученик');
  avatarEl.textContent = (p.name || session.name || '?')[0].toUpperCase();

  // Update coins display if counter exists
  const coinsEl = document.getElementById('sidebarUserCoins');
  if (coinsEl) coinsEl.textContent = session.coins || 0;
}

function handleLogin(e) {
  e.preventDefault();
  const em = document.getElementById('logEmail').value.trim();
  const pw = document.getElementById('logPass').value;
  const users = DB.users.getAll();
  const u = users.find(x => x.email === em && x.password === pw);
  if (!u) {
    showToast('❌ Неверный email или пароль');
    return;
  }
  DB.session.set(u);
  // Restore profile based on login
  DB.profile.set({ name: u.name, class: u.class || '', city: '', school: '' });
  window.location.reload();
}

function handleRegister(e) {
  e.preventDefault();
  const name = document.getElementById('regName').value.trim();
  const email = document.getElementById('regEmail').value.trim();
  const pass = document.getElementById('regPass').value;
  const role = document.getElementById('regRole').value;
  const cls = document.getElementById('regClass').value;
  const invite = document.getElementById('regInvite').value.trim();

  if (role === 'teacher' && invite !== 'BILIM_PRO_2026') {
    showToast('❌ Неверный код доступа для регистрации учителя');
    return;
  }

  const users = DB.users.getAll();
  if (users.find(x => x.email === email)) {
    showToast('❌ Этот email уже зарегистрирован');
    return;
  }
  const newUser = {
    id: uid(),
    name, email, password: pass, role, class: role === 'student' ? cls : null,
    coins: 100, dateCreated: Date.now()
  };
  DB.users.add(newUser);
  DB.session.set(newUser);
  DB.profile.set({ name: newUser.name, class: newUser.class || '', city: '', school: '' });
  window.location.reload();
}

function logout() {
  DB.session.clear();
  window.location.reload();
}

function rewardUser(userId, amount, message) {
  const users = DB.users.getAll();
  const idx = users.findIndex(u => u.id === userId);
  if (idx === -1) return;

  users[idx].coins = (users[idx].coins || 0) + amount;
  DB.users.set(users); // Sync DB

  // If current session is this user, update session too
  const sess = DB.session.get();
  if (sess && sess.id === userId) {
    sess.coins = users[idx].coins;
    DB.session.set(sess);
    updateUserBar();
  }

  if (message) showToast(`💰 ${message} (+${amount} коинов)`);
}

// =============================================
// DASHBOARD
// =============================================
let categoryChartInst = null;

function initDashboard() {
  const profile = DB.profile.get();
  const welcomeEl = document.getElementById('dashWelcome');
  welcomeEl.textContent = profile.name
    ? `Привет, ${profile.name.split(' ')[1] || profile.name}! Добро пожаловать на вашу панель.`
    : 'Добро пожаловать! Заполните профиль в Настройках.';

  const achievements = DB.achievements.getAll().filter(a => a.userId === profile.id || a.userId === DB.session.get()?.id);
  const hwList = DB.homework.getAll();

  const sess = DB.session.get();
  const messagesContainer = document.getElementById('studentMessages');
  if (messagesContainer) {
      if (sess && sess.role === 'student') {
          const myHWs = hwList.filter(h => h.studentId === sess.id);
          const unreadCount = myHWs.filter(h => h.status === 'Teacher_Verified' && !h.seenByStudent).length;
          
          if (unreadCount > 0) {
             const unreadHWs = myHWs.filter(h => h.status === 'Teacher_Verified' && !h.seenByStudent);
             messagesContainer.innerHTML = unreadHWs.map(h => `
               <div class="card" style="border-left: 4px solid #10B981; margin-bottom: 12px; background: #ECFDF5;">
                 <div style="display:flex; justify-content:space-between; align-items:flex-start;">
                    <div>
                      <h3 style="color: #065F46; font-size:16px; margin-bottom:4px;">📩 Новое сообщение от учителя!</h3>
                      <p style="font-size:14px; color:#064E3B; margin-bottom:8px;">
                        Ваша работа по предмету <strong>${escapeHtml(h.subject)}</strong> успешно проверена.
                      </p>
                      <div style="background: white; padding: 12px; border-radius: 8px; font-size:14px; border: 1px solid #D1FAE5;">
                        <div style="font-weight:bold; color:var(--primary); font-size:18px; margin-bottom:4px;">Оценка: ${h.score}/${h.scale}</div>
                        <div><strong>Комментарий:</strong> ${escapeHtml(h.comment || 'Нет комментария')}</div>
                      </div>
                    </div>
                    <button class="btn btn-primary btn-sm" onclick="markHwAsSeen('${h.id}')" style="margin-left: 16px;">Понятно</button>
                 </div>
               </div>
             `).join('');
             messagesContainer.style.display = 'block';
          } else {
             messagesContainer.style.display = 'none';
          }
      } else {
          messagesContainer.style.display = 'none';
      }
  }

  // Stats
  document.getElementById('statTotal').textContent = achievements.length;
  document.getElementById('statRepublic').textContent = achievements.filter(a =>
    a.level === 'Республиканский' || a.level === 'Международный'
  ).length;
  document.getElementById('statHW').textContent = hwList.length;

  const scores = hwList.filter(h => h.score).map(h => parseFloat(h.score));
  document.getElementById('statAvgScore').textContent = scores.length
    ? (scores.reduce((a, b) => a + b, 0) / scores.length).toFixed(1)
    : '—';

  // Category chart
  const cats = ['Олимпиада', 'Проект', 'Языки', 'Спорт', 'Другое'];
  const colors = ['#2563EB', '#10B981', '#F59E0B', '#8B5CF6', '#94A3B8'];
  const counts = cats.map(c => achievements.filter(a => a.category === c).length);

  const ctx = document.getElementById('categoryChart').getContext('2d');
  if (categoryChartInst) categoryChartInst.destroy();

  if (achievements.length === 0) {
    // Empty chart placeholder
    categoryChartInst = new Chart(ctx, {
      type: 'doughnut',
      data: {
        labels: ['Нет данных'],
        datasets: [{ data: [1], backgroundColor: ['#E2E8F0'], borderWidth: 0 }]
      },
      options: { plugins: { legend: { display: false } }, cutout: '70%' }
    });
  } else {
    categoryChartInst = new Chart(ctx, {
      type: 'doughnut',
      data: {
        labels: cats,
        datasets: [{
          data: counts,
          backgroundColor: colors,
          borderWidth: 2,
          borderColor: '#fff',
          hoverOffset: 6
        }]
      },
      options: {
        cutout: '68%',
        plugins: {
          legend: { display: false }, tooltip: {
            callbacks: { label: ctx => ` ${ctx.label}: ${ctx.raw}` }
          }
        },
        animation: { animateRotate: true, duration: 600 }
      }
    });
  }

  // Legend
  const legend = document.getElementById('chartLegend');
  legend.innerHTML = cats.map((c, i) => `
    <div class="legend-item">
      <div class="legend-dot" style="background:${colors[i]}"></div>
      <span class="legend-label">${c}</span>
      <span class="legend-val">${counts[i]}</span>
    </div>
  `).join('');

  // Deadlines
  renderDeadlines();

  // Recent achievements
  const recentEl = document.getElementById('recentAchievements');
  const recent = achievements.slice(0, 5);
  if (!recent.length) {
    recentEl.innerHTML = '<div class="empty-state">Добавьте первое достижение!</div>';
  } else {
    recentEl.innerHTML = recent.map(a => `
      <div class="achievement-mini" onclick="openViewAchievement('${a.id}')">
        <div class="ach-mini-icon" style="background:${getCatBgColor(a.category)}">${getCatEmoji(a.category)}</div>
        <div class="ach-mini-info">
          <div class="ach-mini-title">${escapeHtml(a.title)}</div>
          <div class="ach-mini-meta">${a.category} · ${a.year}</div>
        </div>
        <span class="level-badge ${getLevelBadgeClass(a.level)}">${a.level}</span>
      </div>
    `).join('');
  }
}

function getCatBgColor(cat) {
  const m = { 'Олимпиада': '#EFF6FF', 'Проект': '#F0FDF4', 'Языки': '#FFF7ED', 'Спорт': '#F5F3FF', 'Другое': '#F8FAFC' };
  return m[cat] || '#F8FAFC';
}

const DEADLINES = [
  { name: 'Олимпиада Дарын (математика)', date: new Date(2025, 3, 15), type: 'Городской', urgent: false },
  { name: 'Республиканская олимпиада по физике', date: new Date(2025, 4, 1), type: 'Республиканский', urgent: false },
  { name: 'Зерде — конкурс проектов', date: new Date(2025, 2, 25), type: 'Областной', urgent: true },
  { name: 'ЕНТ репетиционный экзамен', date: new Date(2025, 5, 10), type: 'Республиканский', urgent: false },
  { name: 'Конкурс эссе на английском языке', date: new Date(2025, 3, 5), type: 'Городской', urgent: true },
];

function renderDeadlines() {
  const list = document.getElementById('deadlinesList');
  const months = ['Янв', 'Фев', 'Мар', 'Апр', 'Май', 'Июн', 'Июл', 'Авг', 'Сен', 'Окт', 'Ноя', 'Дек'];
  list.innerHTML = DEADLINES.map(d => `
    <div class="deadline-item ${d.urgent ? 'deadline-urgent' : ''}">
      <div class="deadline-date-badge">
        <div class="deadline-day">${d.date.getDate()}</div>
        <div class="deadline-month">${months[d.date.getMonth()]}</div>
      </div>
      <div class="deadline-info">
        <h4>${escapeHtml(d.name)}</h4>
        <p>${d.type}${d.urgent ? ' · 🔥 Скоро!' : ''}</p>
      </div>
    </div>
  `).join('');
}

// =============================================
// PORTFOLIO
// =============================================
function renderPortfolio() {
  let achievements = DB.achievements.getAll();
  const sess = DB.session.get();
  if (sess) {
      achievements = achievements.filter(a => a.userId === sess.id || !a.userId);
  }
  
  const year = document.getElementById('filterYear').value;
  const cls = document.getElementById('filterClass').value;
  const cat = document.getElementById('filterCategory').value;
  const lvl = document.getElementById('filterLevel').value;
  const q = document.getElementById('filterSearch').value.toLowerCase().trim();

  if (year !== 'all') achievements = achievements.filter(a => a.year === year);
  if (cls !== 'all') achievements = achievements.filter(a => a.studentClass === cls);
  if (cat !== 'all') achievements = achievements.filter(a => a.category === cat);
  if (lvl !== 'all') achievements = achievements.filter(a => a.level === lvl);
  if (q) achievements = achievements.filter(a =>
    a.title.toLowerCase().includes(q) ||
    (a.skills || '').toLowerCase().includes(q) ||
    (a.place || '').toLowerCase().includes(q)
  );

  const grid = document.getElementById('achievementsGrid');
  if (!achievements.length) {
    grid.innerHTML = `<div class="empty-state full-width">
      <div class="empty-icon">🏆</div>
      <p>Достижений не найдено.<br/>Попробуйте изменить фильтры или добавьте новое достижение!</p>
    </div>`;
    return;
  }

  grid.innerHTML = achievements.map(a => `
    <div class="achievement-card" onclick="openViewAchievement('${a.id}')">
      <div class="ach-card-top">
        <div class="ach-emoji">${getCatEmoji(a.category)}</div>
        <div class="ach-card-meta">
          <div class="ach-card-title">${escapeHtml(a.title)}</div>
          <div class="ach-badges">
            <span class="level-badge ${getLevelBadgeClass(a.level)}">${getLevelEmoji(a.level)} ${a.level}</span>
            <span class="level-badge ${getCatClass(a.category)}">${a.category}</span>
          </div>
        </div>
      </div>
      ${a.image ? `<img class="ach-card-image" src="${a.image}" alt="Диплом" loading="lazy"/>` : ''}
      <div class="ach-card-year">${a.studentClass ? a.studentClass + ' класс · ' : ''}${a.year}</div>
      ${a.place ? `<div class="ach-badges"><span class="level-badge badge-city">🥇 ${escapeHtml(a.place)}</span></div>` : ''}
      ${a.skills ? `<div class="ach-card-skills">${escapeHtml(a.skills)}</div>` : ''}
    </div>
  `).join('');
}

// Populate year filter
function populateYearFilter() {
  const select = document.getElementById('filterYear');
  const achYear = document.getElementById('achYear');
  const years = [];
  const curYear = new Date().getFullYear();
  for (let y = curYear; y >= curYear - 10; y--) years.push(`${y}-${y + 1}`);
  const opts = years.map(y => `<option value="${y}">${y}</option>`).join('');
  select.innerHTML = '<option value="all">Все годы</option>' + opts;
  achYear.innerHTML = '<option value="">Выберите...</option>' + opts;
}

// =============================================
// ACHIEVEMENT MODAL (Add)
// =============================================
let achImageData = null;

function openAddAchievement() {
  document.getElementById('modalAchievement').classList.remove('hidden');
  document.getElementById('achTitle').value = '';
  document.getElementById('achCategory').value = '';
  document.getElementById('achLevel').value = '';
  document.getElementById('achYear').value = '';
  document.getElementById('achClass').value = DB.profile.get().class || '';
  document.getElementById('achPlace').value = '';
  document.getElementById('achSkills').value = '';
  document.getElementById('achPreview').classList.add('hidden');
  document.getElementById('achDropContent').classList.remove('hidden');
  achImageData = null;
}

function closeAddAchievement() {
  document.getElementById('modalAchievement').classList.add('hidden');
}

function saveAchievement() {
  const title = document.getElementById('achTitle').value.trim();
  const cat = document.getElementById('achCategory').value;
  const level = document.getElementById('achLevel').value;
  const year = document.getElementById('achYear').value;
  if (!title || !cat || !level || !year) {
    showToast('⚠️ Заполните обязательные поля (*)');
    return;
  }
  const a = {
    id: uid(),
    userId: DB.session.get()?.id,
    title,
    category: cat,
    level,
    year,
    studentClass: document.getElementById('achClass').value,
    place: document.getElementById('achPlace').value.trim(),
    skills: document.getElementById('achSkills').value.trim(),
    image: achImageData || null,
    date: Date.now()
  };
  DB.achievements.add(a);

  // Reward for diploma
  const sess = DB.session.get();
  if (sess.role === 'student') {
    rewardUser(sess.id, 50, 'Новое достижение!');
  }

  closeAddAchievement();
  showToast('✅ Достижение добавлено!');
  renderPortfolio();
  if (currentPage === 'dashboard') initDashboard();
}

// =============================================
// ACHIEVEMENT MODAL (View)
// =============================================
function openViewAchievement(id) {
  const a = DB.achievements.getAll().find(x => x.id === id);
  if (!a) return;
  currentAchievementId = id;

  document.getElementById('viewAchTitle').textContent = a.title;
  document.getElementById('viewAchBody').innerHTML = `
    <div class="hw-form" style="gap:12px">
      ${a.image ? `<img src="${a.image}" style="width:100%;border-radius:8px;max-height:280px;object-fit:contain" alt="Диплом"/>` : ''}
      <div class="ach-badges">
        <span class="level-badge ${getLevelBadgeClass(a.level)}">${getLevelEmoji(a.level)} ${a.level}</span>
        <span class="level-badge ${getCatClass(a.category)}">${getCatEmoji(a.category)} ${a.category}</span>
      </div>
      <table style="width:100%;font-size:13px;border-collapse:collapse">
        ${row('📅 Учебный год', a.year)}
        ${row('🎓 Класс', a.studentClass || '—')}
        ${row('🥇 Место / Результат', a.place || '—')}
        ${row('📆 Дата добавления', formatDate(a.date))}
      </table>
      ${a.skills ? `<div class="result-section"><h4>💡 Полученные навыки</h4><p>${escapeHtml(a.skills)}</p></div>` : ''}
    </div>
  `;
  document.getElementById('modalViewAchievement').classList.remove('hidden');
}

function row(label, val) {
  return `<tr><td style="padding:6px 0;color:#64748b;width:160px">${label}</td><td style="padding:6px 0;font-weight:600">${escapeHtml(String(val))}</td></tr>`;
}

function closeViewAchievement() {
  document.getElementById('modalViewAchievement').classList.add('hidden');
  currentAchievementId = null;
}

function deleteAchievement() {
  if (!currentAchievementId) return;
  if (!confirm('Удалить это достижение?')) return;
  DB.achievements.delete(currentAchievementId);
  closeViewAchievement();
  renderPortfolio();
  if (currentPage === 'dashboard') initDashboard();
  showToast('🗑️ Достижение удалено');
}

// =============================================
// FILE INPUTS
// =============================================
function setupFileDrop(dropZoneId, inputId, previewId, contentId, onLoad) {
  const zone = document.getElementById(dropZoneId);
  const input = document.getElementById(inputId);
  const preview = document.getElementById(previewId);
  const content = document.getElementById(contentId);

  zone.addEventListener('click', () => input.click());
  zone.addEventListener('dragover', e => { e.preventDefault(); zone.classList.add('drag-over'); });
  zone.addEventListener('dragleave', () => zone.classList.remove('drag-over'));
  zone.addEventListener('drop', e => {
    e.preventDefault();
    zone.classList.remove('drag-over');
    const file = e.dataTransfer.files[0];
    if (file) processFile(file, preview, content, onLoad);
  });
  input.addEventListener('change', () => {
    const file = input.files[0];
    if (file) processFile(file, preview, content, onLoad);
  });
}

function processFile(file, preview, content, onLoad) {
  if (file.size > 10 * 1024 * 1024) { showToast('⚠️ Файл слишком большой (макс 10 МБ)'); return; }
  const reader = new FileReader();
  reader.onload = e => {
    const data = e.target.result;
    if (file.type.startsWith('image/')) {
      preview.src = data;
      preview.classList.remove('hidden');
      content.classList.add('hidden');
    }
    if (onLoad) onLoad(data, file);
  };
  reader.readAsDataURL(file);
}

// =============================================
// ALEM PLUS (DEEPSEEK) API
// =============================================
async function callGemini(prompt, history = [], systemPrompt = '', type = 'chat') {
  const key = DB.apiKey.get(type);
  if (!key) throw new Error(`API ключ для ${type === 'chat' ? 'чата' : 'OCR'} не настроен.`);

  let baseUrl, modelName;
  if (type === 'chat') {
    baseUrl = typeof CONFIG !== 'undefined' && CONFIG.CHAT_BASE_URL ? CONFIG.CHAT_BASE_URL : 'https://api.openai.com/v1';
    modelName = typeof CONFIG !== 'undefined' && CONFIG.CHAT_MODEL ? CONFIG.CHAT_MODEL : 'gpt-4o';
  } else {
    baseUrl = typeof CONFIG !== 'undefined' && CONFIG.ALEM_BASE_URL ? CONFIG.ALEM_BASE_URL : 'https://api.alem.plus/v1';
    modelName = typeof CONFIG !== 'undefined' && CONFIG.ALEM_MODEL ? CONFIG.ALEM_MODEL : 'deepseek-ocr';
  }

  // Убираем дублирование /chat/completions
  if (baseUrl.endsWith('/chat/completions')) {
      baseUrl = baseUrl.replace('/chat/completions', '');
  }

  // Собираем сообщения в формате OpenAI
  const messages = [];
  if (systemPrompt) {
    messages.push({ role: 'system', content: systemPrompt });
  }
  
  // Добавляем историю
  history.forEach(h => {
    let role = h.role === 'model' || h.role === 'assistant' ? 'assistant' : 'user';
    let content = h.parts ? h.parts[0].text : (h.content || '');
    messages.push({ role, content });
  });

  messages.push({ role: 'user', content: prompt });

  const res = await fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers: { 
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${key}`
    },
    body: JSON.stringify({
      model: modelName,
      messages: messages,
      temperature: 0.7,
      max_tokens: 2048
    })
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error?.message || 'Ошибка API');
  return data.choices?.[0]?.message?.content || '(пустой ответ)';
}

async function callGeminiVision(base64Image, prompt, type = 'ocr') {
  const key = DB.apiKey.get(type);
  if (!key) throw new Error('API ключ для OCR не настроен.');

  let baseUrl = typeof CONFIG !== 'undefined' && CONFIG.ALEM_BASE_URL ? CONFIG.ALEM_BASE_URL : 'https://api.alem.plus/v1';
  const modelName = typeof CONFIG !== 'undefined' && CONFIG.ALEM_MODEL ? CONFIG.ALEM_MODEL : 'deepseek-ocr';

  // Убираем дублирование /chat/completions
  if (baseUrl.endsWith('/chat/completions')) {
      baseUrl = baseUrl.replace('/chat/completions', '');
  }

  const res = await fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers: { 
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${key}`
    },
    body: JSON.stringify({
      model: modelName,
      messages: [
        {
          role: 'user',
          content: [
            { type: 'text', text: prompt },
            { type: 'image_url', image_url: { url: base64Image } }
          ]
        }
      ],
      temperature: 0,
      max_tokens: 2048
    })
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error?.message || 'Ошибка Vision API');
  return data.choices?.[0]?.message?.content || '(пустой ответ)';
}

// =============================================
// AI MENTOR
// =============================================
const MENTOR_SYSTEM_PROMPT = `Ты — ИИ-Наставник BilimAI, эксперт по системе образования Казахстана. 
Твоя роль:
1. АНАЛИЗ ПОРТФОЛИО: Когда ученик спрашивает о портфолио или гранте, анализируй предоставленные данные о достижениях и давай конкретные рекомендации: каких грамот не хватает, в каких олимпиадах нужно участвовать, чтобы получить образовательный грант.
2. МЕТОД СОКРАТА: По вопросам учёбы (математика, физика, история, казахский язык и др.) НИКОГДА не давай готовый ответ сразу. Вместо этого задавай наводящие вопросы, чтобы ученик сам пришёл к решению. Говори что-то вроде: "Отличный вопрос! А что ты уже знаешь об этой теме?" или "Подумай: если... то что произойдёт?"
3. ГРАНТЫ В РК: Знаешь требования к грантам Болашак, КБТУ, Назарбаев Университет, НАО "Центр развития одарённых детей". Понимаешь требования олимпиады Дарын.
4. СТИЛЬ: Тёплый, мотивирующий, как хороший репетитор. Используй казахские и русские слова (сәлем, жарайсың). Структурируй ответы с заголовками и списками.
5. ЯЗЫК: Отвечай на том языке, на котором пишет ученик (русский или казахский).`;

const TEACHER_SYSTEM_PROMPT = `Ты — ИИ-Помощник (Методист) для учителей Казахстана.
Твоя роль:
1. ПОМОЩЬ В ПРЕПОДАВАНИИ: Помогай составлять поурочные планы (КСП, ССП) по обновленной программе содержания образования РК.
2. ОЦЕНИВАНИЕ: Помогай составлять рубрики оценивания, дескрипторы для СОР и СОЧ.
3. ПОДБОР МАТЕРИАЛОВ: Советуй интересные форматы уроков, способы мотивации учеников.
4. СТИЛЬ: Профессиональный, вежливый, как опытный коллега-завуч. Используй русский и казахский языки по выбору собеседника.`;

function buildPortfolioContext() {
  const sess = DB.session.get();
  let achievements = DB.achievements.getAll();
  if (sess) achievements = achievements.filter(a => a.userId === sess.id || !a.userId);
  const profile = DB.profile.get();
  if (!achievements.length) return 'Пока нет добавленных достижений.';

  const lines = [`Профиль: ${profile.name || 'Имя не указано'}, ${profile.class || '?'} класс, ${profile.city || '?'}`, ''];
  const byLevel = {};
  achievements.forEach(a => {
    if (!byLevel[a.level]) byLevel[a.level] = [];
    byLevel[a.level].push(a);
  });
  Object.entries(byLevel).forEach(([level, list]) => {
    lines.push(`**${level} уровень (${list.length} шт.):**`);
    list.forEach(a => lines.push(`  - ${a.title} (${a.category}, ${a.year})${a.place ? ', ' + a.place : ''}`));
    lines.push('');
  });
  return lines.join('\n');
}

function initMentor() {
  updateMentorSidebar();

  const session = DB.session.get();
  const isTeacher = session && session.role === 'teacher';

  const messages = document.getElementById('chatMessages');
  if (messages.children.length === 0) {
    const key = DB.apiKey.get();
    
    let welcomeText = isTeacher 
      ? 'Здравствуйте! Я ваш ИИ-Методист и помощник учителя. Чем могу помочь на уроках?'
      : 'Здравствуйте! Я ваш ИИ-наставник BilimAI. Чем я могу помочь вам сегодня в учебе?';

    document.querySelector('#page-mentor h1').textContent = isTeacher ? 'ИИ-Методист 🤖' : 'ИИ-Наставник 🤖';
    document.querySelector('#page-mentor .page-subtitle').textContent = isTeacher 
      ? 'Ваш персональный помощник: КСП, СОР/СОЧ, рубрики и идеи для уроков.'
      : 'Эксперт по образованию Казахстана. Анализирует ваше портфолио и помогает двигаться к гранту!';

    const promptsContainer = document.getElementById('quickPrompts');
    if (isTeacher && promptsContainer) {
       promptsContainer.innerHTML = `
         <button class="quick-btn" data-prompt="Помоги составить дескрипторы для СОР">📝 Дескрипторы</button>
         <button class="quick-btn" data-prompt="Идеи для интерактивного урока">💡 Идеи урока</button>
         <button class="quick-btn" data-prompt="Как мотивировать класс?">🎯 Мотивация</button>
       `;
       document.querySelectorAll('.quick-btn').forEach(btn => {
          btn.addEventListener('click', () => {
            document.getElementById('chatInput').value = btn.dataset.prompt;
            sendChatMessage();
          });
       });
    }

    if (!key) {
      const msg = addChatMessage('assistant', `👋 ${welcomeText}<br><br>⚠️ **Для работы мне нужен API ключ.** Пожалуйста, перейдите в <a href="#" id="linkToSettings">Настройки</a> и вставьте ваш Alem Plus (DeepSeek) API Key.`, true);
      msg.querySelector('#linkToSettings').onclick = (e) => { e.preventDefault(); navigate('settings'); };
    } else {
      addChatMessage('assistant', welcomeText);
    }
  }
}

function updateMentorSidebar() {
  const session = DB.session.get();
  const isTeacher = session && session.role === 'teacher';

  let achievements = DB.achievements.getAll();
  if (session) achievements = achievements.filter(a => a.userId === session.id || !a.userId);

  const summaryEl = document.getElementById('mentorPortfolioSummary');
  if (!achievements.length) {
    summaryEl.innerHTML = '<p class="text-muted">Достижения не найдены. Добавьте их в Портфолио!</p>';
  } else {
    const byLevel = {};
    achievements.forEach(a => { if (!byLevel[a.level]) byLevel[a.level] = 0; byLevel[a.level]++; });
    summaryEl.innerHTML = Object.entries(byLevel).map(([l, c]) =>
      `<div class="legend-item" style="margin-bottom:6px">
        <span class="level-badge ${getLevelBadgeClass(l)}">${getLevelEmoji(l)}</span>
        <span style="flex:1;font-size:12px">${l}</span>
        <strong style="font-size:13px">${c}</strong>
      </div>`
    ).join('');
  }

  const tipsEl = document.getElementById('grantTips');
  
  if (isTeacher) {
      document.querySelector('.portfolio-summary h3').textContent = '📋 Ваши сертификаты';
      const gt = document.querySelector('.grant-tips h3');
      if(gt) gt.textContent = '💡 Подсказки для вас';
      tipsEl.innerHTML = '<p class="text-muted" style="font-size:13px; line-height:1.4;">ИИ поможет автоматизировать рутинные задачи: проверку домашних заданий, составление КСП и ССП!</p>';
  } else {
      document.querySelector('.portfolio-summary h3').textContent = '📋 Ваше портфолио';
      const gt = document.querySelector('.grant-tips h3');
      if(gt) gt.textContent = '💡 Советы по гранту';
      
      const hasRepublic = achievements.filter(a => a.level === 'Республиканский' || a.level === 'Международный').length;
      const hasOlympiad = achievements.filter(a => a.category === 'Олимпиада').length;
      const tips = [];
      if (!hasRepublic) tips.push('⚠️ Нет республиканских/международных наград');
      if (!hasOlympiad) tips.push('⚠️ Нет олимпиадных достижений');
      if (achievements.length < 3) tips.push('💡 Рекомендуется минимум 3-5 достижений');
      if (hasRepublic >= 2 && hasOlympiad >= 1) tips.push('✅ Хорошая база для гранта!');
      tipsEl.innerHTML = tips.length
        ? tips.map(t => `<p style="font-size:12px;margin-bottom:6px">${t}</p>`).join('')
        : '<p class="text-muted">Добавьте достижения для анализа</p>';
  }
}

function addChatMessage(role, content, isHTML = false) {
  const messages = document.getElementById('chatMessages');
  const profile = DB.profile.get();
  const userInitial = profile.name ? profile.name[0].toUpperCase() : '?';

  const div = document.createElement('div');
  div.className = `chat-message ${role}`;

  const avatar = role === 'user'
    ? `<div class="message-avatar">${userInitial}</div>`
    : `<div class="message-avatar">🤖</div>`;

  const bubbleContent = isHTML ? content : `<p>${escapeHtml(content)}</p>`;
  div.innerHTML = `${avatar}<div class="message-bubble">${bubbleContent}</div>`;
  messages.appendChild(div);
  messages.scrollTop = messages.scrollHeight;
  return div;
}

function addTypingIndicator() {
  const messages = document.getElementById('chatMessages');
  const div = document.createElement('div');
  div.className = 'chat-message assistant';
  div.id = 'typing-indicator';
  div.innerHTML = `
    <div class="message-avatar">🤖</div>
    <div class="message-bubble">
      <div class="typing-dots">
        <div class="typing-dot"></div>
        <div class="typing-dot"></div>
        <div class="typing-dot"></div>
      </div>
    </div>`;
  messages.appendChild(div);
  messages.scrollTop = messages.scrollHeight;
}

function removeTypingIndicator() {
  const el = document.getElementById('typing-indicator');
  if (el) el.remove();
}

async function sendChatMessage() {
  const input = document.getElementById('chatInput');
  const btn = document.getElementById('chatSendBtn');
  const text = input.value.trim();
  if (!text) return;

  input.value = '';
  input.style.height = 'auto';
  btn.disabled = true;

  // Hide quick prompts
  document.getElementById('quickPrompts').style.display = 'none';

  addChatMessage('user', text);
  chatHistoryMessages.push({ role: 'user', parts: [{ text }] });

  addTypingIndicator();

  try {
    const sess = DB.session.get();
    const isTeacher = sess && sess.role === 'teacher';
    const portfolioCtx = buildPortfolioContext();
    
    let systemWithContext;
    if (isTeacher) {
        systemWithContext = TEACHER_SYSTEM_PROMPT;
    } else {
        systemWithContext = MENTOR_SYSTEM_PROMPT + '\n\n--- ПОРТФОЛИО УЧЕНИКА ---\n' + portfolioCtx;
    }
    
    const historyWithoutLast = chatHistoryMessages.slice(0, -1);
    const response = await callGemini(text, historyWithoutLast, systemWithContext);
    removeTypingIndicator();
    const rendered = `<p>${renderMarkdown(response)}</p>`;
    addChatMessage('assistant', rendered, true);
    chatHistoryMessages.push({ role: 'model', parts: [{ text: response }] });
    DB.chatHistory.set(chatHistoryMessages.slice(-20));
  } catch (err) {
    removeTypingIndicator();
    addChatMessage('assistant', `❌ Ошибка: ${err.message}`, true);
  } finally {
    btn.disabled = false;
    input.focus();
  }
}

// =============================================
// HOMEWORK CHECK
// =============================================
let hwImageData = null;
let hwImageMime = 'image/jpeg';
let lastHWEntryId = null;

function appealHomework() {
  if (!lastHWEntryId) { showToast('⚠️ Сначала проверьте работу'); return; }
  const list = DB.homework.getAll();
  const idx = list.findIndex(h => h.id === lastHWEntryId);
  if (idx === -1) return;
  if (list[idx].appealed) { showToast('Апелляция уже отправлена 🚩'); return; }
  list[idx].appealed = true;
  DB.set('homework', list);
  const btn = document.getElementById('hwAppealBtn');
  if (btn) { btn.textContent = '🚩 Апелляция отправлена'; btn.disabled = true; }
  renderHWHistory();
  showToast('📩 Апелляция отправлена учителю! Он проверит работу вручную.');
}

const HW_FEEDBACK_PROMPT = (subject, topic, scale, ocrText) => `
Роль: Ты — эксперт-педагог и ИИ-ассистент платформы BilimAI. Твоя задача — проверить загруженное домашнее задание по предмету "${subject}" по теме "${topic || 'не указана'}".

Распознанный текст с работы:
${ocrText}

Инструкция по анализу:
1. Распознавание: используй текст выше и само изображение.
2. Проверка: сравни решение с правилами школьной программы.
3. Оценивание по ${scale}-балльной шкале:
${scale === '10' || scale === 10
    ? '   10-9: Решено верно, логика соблюдена.\n   8-7: Есть мелкие недочёты или описки.\n   6-5: Грубые ошибки в расчётах или логике.\n   Ниже 5: Задание не выполнено или полностью неверно.'
    : '   5: Решено верно, логика соблюдена.\n   4: Есть мелкие недочёты.\n   3: Грубые ошибки в расчётах или логике.\n   1-2: Задание не выполнено или полностью неверно.'}

Ответь СТРОГО в следующем JSON формате (без markdown-блоков, только чистый JSON):
{
  "score": <число от 1 до ${scale}>,
  "verdict": "<Краткая фраза: Отлично, Хорошо, Нужно доработать, Слабо, Не выполнено>",
  "comment": "<Подробно распиши за что снижен балл, укажи конкретную ошибку. Если всё верно — похвали за конкретный приём в решении>",
  "advice": "<Напиши какое правило или главу в учебнике нужно повторить, чтобы в следующий раз результат был лучше>",
  "ocr_corrected": "<Откорректированный текст работы>"
}

Стиль: поддерживающий, конструктивный. Используй русский язык (или казахский, если задание на нём). Если почерк абсолютно неразборчив — укажи это в comment и попроси перефотографировать.
`;

function renderHWHistory() {
  const sess = DB.session.get();
  let list = DB.homework.getAll();

  if (sess && sess.role === 'student') {
    list = list.filter(h => h.studentId === sess.id);
  }

  const fSubj = document.getElementById('filterHwSubject');
  const fStat = document.getElementById('filterHwStatus');

  if (fSubj && fSubj.value !== 'all') {
    if (fSubj.value === 'Языки') {
      list = list.filter(h => h.subject.toLowerCase().includes('язык') || h.subject.toLowerCase().includes('литература'));
    } else if (fSubj.value === 'История') {
      list = list.filter(h => h.subject.toLowerCase().includes('история'));
    } else {
      list = list.filter(h => h.subject === fSubj.value);
    }
  }

  if (fStat && fStat.value !== 'all') {
    list = list.filter(h => h.status === fStat.value);
  }

  const countEl = document.getElementById('hwHistoryCount');
  const listEl = document.getElementById('hwHistoryList');
  if (countEl) countEl.textContent = list.length;
  if (!listEl) return;

  if (!list.length) {
    listEl.innerHTML = `<div class="empty-state"><div class="empty-icon">📂</div><p>Пока нет проверенных работ</p></div>`;
    return;
  }
  listEl.innerHTML = list.map(h => {
    let statusBadge = '';
    if (h.status === 'Новое') statusBadge = '<div class="verdict-badge verdict-warn" style="font-size:10px;margin-bottom:4px;">📤 Отправлено учителю</div>';
    else if (h.status === 'Teacher_Verified') statusBadge = '<div class="verdict-badge verdict-great" style="font-size:10px;margin-bottom:4px;">✅ Проверено учителем</div>';

    return `
    <div class="hw-history-card" onclick="showHWHistoryItem('${h.id}')">
      ${h.image
        ? `<img class="hw-history-img" src="${h.image}" alt="Работа" />`
        : `<div class="hw-history-no-img">📄</div>`}
      <div class="hw-history-info">
        ${statusBadge}
        <div class="hw-history-subject">${escapeHtml(h.subject)}</div>
        <div class="hw-history-topic">${escapeHtml(h.topic || '—')} · ${formatDate(h.date)}</div>
        ${h.verdict ? `<div class="verdict-badge ${h.score / h.scale >= 0.8 ? 'verdict-great' : h.score / h.scale >= 0.6 ? 'verdict-good' : h.score / h.scale >= 0.4 ? 'verdict-warn' : 'verdict-bad'}" style="margin-top:4px;font-size:11px;padding:2px 10px">${escapeHtml(h.verdict)}</div>` : ''}
      </div>
      <div class="hw-score-badge">${h.score || '?'}/${h.scale || 5}</div>
    </div>
  `}).join('');
}

function showHWHistoryItem(id) {
  const hws = DB.homework.getAll();
  const h = hws.find(x => x.id === id);
  if (!h) return;
  
  if (h.status === 'Teacher_Verified' && !h.seenByStudent) {
      h.seenByStudent = true;
      DB.set('homework', hws);
  }

  document.getElementById('hwResult').classList.remove('hidden');
  document.getElementById('resultScore').textContent = h.score || '?';
  document.getElementById('resultScoreMax').textContent = '/' + (h.scale || 5);
  document.getElementById('resultSubject').textContent = h.subject;
  document.getElementById('resultTopic').textContent = h.topic || '';
  document.getElementById('resultComment').textContent = h.comment || '';
  document.getElementById('resultAdvice').textContent = h.advice || '';
  document.getElementById('resultOCR').textContent = h.ocrText || '—';

  // Scroll to result
  document.getElementById('hwResult').scrollIntoView({ behavior: 'smooth' });
}

async function submitHomework() {
  const subject = document.getElementById('hwSubject').value;
  const topic = document.getElementById('hwTopic').value.trim();
  const scale = document.getElementById('hwGradeScale').value;
  const teacherId = document.getElementById('hwTeacher').value;

  if (!subject) { showToast('⚠️ Выберите предмет'); return; }
  if (!teacherId) { showToast('⚠️ Выберите учителя'); return; }
  if (!hwImageData) { showToast('⚠️ Загрузите фото работы'); return; }

  showLoading('Отправка работы учителю...');

  try {
    // Save to DB directly, no AI
    const entry = {
      id: uid(),
      studentId: DB.session.get().id,
      teacherId: teacherId,
      status: 'Новое',
      subject, topic,
      image: hwImageData,
      ocrText: '',
      score: null,
      scale: parseInt(scale),
      verdict: '',
      comment: '',
      advice: '',
      appealed: false,
      date: Date.now()
    };
    DB.homework.add(entry);

    // Clear form
    document.getElementById('hwSubject').value = '';
    document.getElementById('hwTopic').value = '';
    document.getElementById('hwFileInput').value = '';
    hwImageData = null;
    document.getElementById('hwPreview').classList.add('hidden');
    document.getElementById('dropZoneContent').style.display = 'block';

    renderHWHistory();
    showToast('✅ Работа успешно отправлена учителю!');

    // Always update dashboard counter
    initDashboard();
  } catch (err) {
    showToast('❌ ' + err.message);
  } finally {
    hideLoading();
  }
}

// =============================================
// SETTINGS
// =============================================
function loadSettings() {
  const p = DB.profile.get();
  document.getElementById('settingName').value = p.name || '';
  document.getElementById('settingClass').value = p.class || '';
  document.getElementById('settingCity').value = p.city || '';
  document.getElementById('settingSchool').value = p.school || '';
  document.getElementById('settingApiKey').value = DB.apiKey.get();
}

function saveProfile() {
  const p = {
    name: document.getElementById('settingName').value.trim(),
    class: document.getElementById('settingClass').value,
    city: document.getElementById('settingCity').value.trim(),
    school: document.getElementById('settingSchool').value.trim(),
  };
  DB.profile.set(p);
  updateUserBar();
  showToast('✅ Профиль сохранён!');
}

function saveApiKey() {
  const key = document.getElementById('settingApiKey').value.trim();
  DB.apiKey.set(key);
  const statusEl = document.getElementById('apiStatus');
  if (key) {
    statusEl.textContent = '✅ Ключ сохранён';
    statusEl.className = 'api-status success';
    showToast('✅ API ключ сохранён!');
  } else {
    statusEl.textContent = '⚠️ Ключ не указан';
    statusEl.className = 'api-status error';
  }
}

// =============================================
// EXPORT DATA
// =============================================
function exportData() {
  const data = {
    profile: DB.profile.get(),
    achievements: DB.achievements.getAll(),
    homework: DB.homework.getAll().map(h => ({ ...h, image: undefined })),
    exportDate: new Date().toISOString()
  };
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `BilimAI_export_${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  showToast('📥 Данные экспортированы!');
}

function clearAllData() {
  if (!confirm('Вы уверены? Все данные (профиль, достижения, история ДЗ) будут удалены!')) return;
  ['bilim_profile', 'bilim_achievements', 'bilim_homework', 'bilim_chat_history'].forEach(k => localStorage.removeItem(k));
  showToast('🗑️ Все данные удалены');
  location.reload();
}

// =============================================
// TEACHER DASHBOARD
// =============================================
// =============================================
// TEACHER DASHBOARD & ACTIONS
// =============================================
function initTeacherDashboard() {
  const session = DB.session.get();
  document.getElementById('tdashWelcome').textContent = 'Добро пожаловать, ' + (session.name || 'Учитель') + '!';
  const hws = DB.homework.getAll();
  const myHWs = hws.filter(h => h.teacherId === session.id);

  document.getElementById('statTAppeals').textContent = myHWs.filter(h => h.appealed).length;
  document.getElementById('statTotalHWs').textContent = myHWs.length;
}

function initReceivedHW() {
  const session = DB.session.get();
  const hws = DB.homework.getAll();
  const myHWs = hws.filter(h => h.teacherId === session.id);
  const pending = myHWs.filter(h => h.status === 'Новое');

  const listEl = document.getElementById('teacherHWList');
  if (pending.length === 0) {
    listEl.innerHTML = `<div class="empty-state">Нет новых работ для проверки 📫</div>`;
    return;
  }

  const users = DB.users.getAll();

  listEl.innerHTML = pending.map(h => {
    const student = users.find(u => u.id === h.studentId) || { name: 'Неизвестный ученик', class: '?' };
    return `
      <div class="card" style="padding:16px; margin-bottom:16px; border:1px solid #E5E7EB;">
        <div style="display:flex; justify-content:space-between; margin-bottom:12px;">
          <div>
            <div style="font-weight:700; font-size:15px;">${escapeHtml(student.name)} <span style="font-weight:400; color:#6B7280; font-size:12px;">(${escapeHtml(student.class)})</span></div>
            <div style="font-size:13px; color:#4B5563; margin-top:2px;">${escapeHtml(h.subject)}: ${escapeHtml(h.topic || '—')}</div>
          </div>
          <div style="text-align:right">
            <div style="font-size:20px; font-weight:800; color:var(--primary); line-height:1;">${h.score}/${h.scale}</div>
            <div style="font-size:11px; color:#6B7280; margin-top:4px;">${formatDate(h.date)}</div>
          </div>
        </div>
        
        <div style="margin-bottom:12px;">
          <h4 style="margin:0 0 8px 0; font-size:14px; color:#374151;">Комментарий или помощь ИИ</h4>
          <div style="display:flex; gap:16px;">
            ${h.image ? `<img src="${h.image}" style="width:100px; height:100px; object-fit:cover; border-radius:8px; cursor:pointer;" onclick="window.open('${h.image}')">` : ''}
            <div style="flex:1;">
              <button class="btn btn-outline btn-sm" style="margin-bottom:8px;" onclick="teacherAskAI('${h.id}')" id="btnAskAI_${h.id}">🤖 Попросить ИИ проверить</button>
              <div id="aiResult_${h.id}" style="display:${h.verdict ? 'block' : 'none'}; background:#F9FAFB; padding:10px; border-radius:8px; font-size:13px;">
                <p style="margin:0 0 6px 0;" id="aiVerdict_${h.id}"><strong>🤖 Оценка ИИ:</strong> ${h.verdict}</p>
                <p style="margin:0; color:#4B5563; line-height:1.4;" id="aiComment_${h.id}">${escapeHtml(h.comment)}</p>
              </div>
            </div>
          </div>
        </div>

        <div style="margin-top:12px; border-top:1px solid #E5E7EB; padding-top:12px;">
          <h4 style="margin:0 0 8px 0; font-size:14px; color:#374151;">Ваша проверка</h4>
          <div class="form-row" style="margin-bottom:8px; align-items:flex-end;">
            <div class="form-group" style="flex:0 0 100px; margin-bottom:0;">
              <label style="font-size:12px; margin-bottom:4px;">Оценка (из ${h.scale})</label>
              <input type="number" id="tGrade_${h.id}" class="form-control" value="${h.score}" max="${h.scale}" min="1" style="padding:6px 10px; font-size:14px;">
            </div>
            <div class="form-group" style="flex:1; margin-bottom:0;">
              <label style="font-size:12px; margin-bottom:4px;">Комментарий ученику</label>
              <input type="text" id="tComment_${h.id}" class="form-control" placeholder="Напишите свой комментарий..." value="${escapeHtml(h.comment || '')}" style="padding:6px 10px; font-size:14px;">
            </div>
          </div>
          <button class="btn btn-primary btn-sm" onclick="teacherCompleteCheck('${h.id}')" style="width:100%;">✅ Завершить проверку</button>
        </div>
      </div>
    `;
  }).join('');
}

window.teacherAskAI = async function (id) {
  if (!DB.apiKey.get()) { showToast('⚠️ Укажите API ключ Gemini в Настройках'); return; }

  const hws = DB.homework.getAll();
  const hw = hws.find(h => h.id === id);
  if (!hw || !hw.image) return;

  const btn = document.getElementById('btnAskAI_' + id);
  btn.disabled = true;
  btn.textContent = '⏳ ИИ проверяет...';

  try {
    const ocrText = await callGeminiVision(hw.image, `Внимательно прочитай текст и формулы с фото. Перепиши текстом без комментариев.`, "ocr");
    const feedbackPrompt = HW_FEEDBACK_PROMPT(hw.subject, hw.topic, hw.scale, ocrText);
    const feedbackRaw = await callGemini(feedbackPrompt, [], "Ты — эксперт по проверке домашних заданий в школах РК.", "ocr");

    let feedback = {};
    try {
      const jsonMatch = feedbackRaw.match(/\{[\s\S]*\}/);
      if (jsonMatch) feedback = JSON.parse(jsonMatch[0]);
    } catch {
      feedback = { score: '?', comment: feedbackRaw, advice: '', ocr_corrected: ocrText };
    }

    // Update UI directly
    document.getElementById('aiResult_' + id).style.display = 'block';
    document.getElementById('aiVerdict_' + id).innerHTML = `<strong>🤖 Оценка ИИ:</strong> ${feedback.verdict || 'Проверено'}`;
    document.getElementById('aiComment_' + id).textContent = feedback.comment || feedbackRaw;

    // Auto-fill grade
    const gradeInput = document.getElementById('tGrade_' + id);
    if (gradeInput && feedback.score) {
      gradeInput.value = feedback.score;
    }

    // Auto-fill comment
    const commentInput = document.getElementById('tComment_' + id);
    if (commentInput && feedback.comment) {
      commentInput.value = feedback.comment;
    }

    btn.textContent = '🤖 ИИ проверил';
    showToast('✅ ИИ оценил работу!');
  } catch (err) {
    showToast('❌ Ошибка ИИ: ' + err.message);
    btn.disabled = false;
    btn.textContent = '🤖 Попросить ИИ проверить';
  }
};

window.teacherCompleteCheck = function (id) {
  const hws = DB.homework.getAll();
  const idx = hws.findIndex(h => h.id === id);
  if (idx > -1) {
    const gradeInp = document.getElementById('tGrade_' + id);
    const commentInp = document.getElementById('tComment_' + id);

    hws[idx].score = gradeInp ? gradeInp.value : hws[idx].score;
    let tComment = commentInp ? commentInp.value.trim() : '';

    if (tComment) {
      hws[idx].verdict = 'Проверено учителем';
      hws[idx].comment = tComment;
    }

    hws[idx].status = 'Teacher_Verified';
    hws[idx].appealed = false;

    DB.set('homework', hws);

    // Reward student for checked work
    rewardUser(hws[idx].studentId, 20, 'Работа проверена');

    initReceivedHW();
    showToast('✅ Проверка завершена! Оценка и сообщение отправлены ученику.');
  }
};

window.markHwAsSeen = function(id) {
  const hws = DB.homework.getAll();
  const h = hws.find(x => x.id === id);
  if (h) {
      h.seenByStudent = true;
      DB.set('homework', hws);
      initDashboard();
  }
};


// =============================================
// INIT
// =============================================
document.addEventListener('DOMContentLoaded', () => {
  // Check Auth
  const session = DB.session.get();
  if (!session) {
    document.body.classList.add('show-auth');
    document.getElementById('loginForm').addEventListener('submit', handleLogin);
    document.getElementById('registerForm').addEventListener('submit', handleRegister);
    document.getElementById('toggleToReg').addEventListener('click', e => {
      e.preventDefault();
      document.getElementById('loginCard').classList.add('hidden');
      document.getElementById('registerCard').classList.remove('hidden');
    });
    document.getElementById('toggleToLog').addEventListener('click', e => {
      e.preventDefault();
      document.getElementById('registerCard').classList.add('hidden');
      document.getElementById('loginCard').classList.remove('hidden');
    });
    document.getElementById('regRole').addEventListener('change', e => {
      document.getElementById('regClassGroup').style.display = e.target.value === 'teacher' ? 'none' : 'block';
      document.getElementById('regInviteGroup').style.display = e.target.value === 'teacher' ? 'block' : 'none';
    });
    return; // Don't init main app if not logged in
  }

  // Populate teacher dropdown for homework upload
  const teacherSelect = document.getElementById('hwTeacher');
  if (teacherSelect) {
    const teachers = DB.users.getAll().filter(u => u.role === 'teacher');
    teacherSelect.innerHTML = teachers.length
      ? teachers.map(t => `<option value="${t.id}">${escapeHtml(t.name)}</option>`).join('')
      : '<option value="">Нет зарегистрированных учителей</option>';
  }

  // Hide specific UI elements per role
  if (session.role === 'teacher') {
    document.querySelectorAll('.student-only').forEach(el => el.classList.add('hidden'));
    navigate('teacher-dashboard');
  } else {
    document.querySelectorAll('.teacher-only').forEach(el => el.classList.add('hidden'));
    navigate('dashboard');
  }

  document.getElementById('logoutBtn').addEventListener('click', logout);

  populateYearFilter();

  // Sidebar
  initSidebar();
  updateUserBar();

  // Load chat history
  chatHistoryMessages = DB.chatHistory.get();

  // Portfolio filters
  ['filterYear', 'filterClass', 'filterCategory', 'filterLevel'].forEach(id => {
    document.getElementById(id).addEventListener('change', renderPortfolio);
  });
  document.getElementById('filterSearch').addEventListener('input', renderPortfolio);

  // HW History filters
  const fHwSubj = document.getElementById('filterHwSubject');
  const fHwStat = document.getElementById('filterHwStatus');
  if (fHwSubj) fHwSubj.addEventListener('change', renderHWHistory);
  if (fHwStat) fHwStat.addEventListener('change', renderHWHistory);

  // Achievement modal
  document.getElementById('addAchievementBtn').addEventListener('click', openAddAchievement);
  document.getElementById('addAchievementBtnTop').addEventListener('click', openAddAchievement);

  const predictBtn = document.getElementById('predictGrantBtn');
  if (predictBtn) predictBtn.addEventListener('click', predictGrantChances);

  document.getElementById('verifyPortfolioBtn').addEventListener('click', showVerificationModal);
  document.getElementById('closeVerifyModal').addEventListener('click', () => document.getElementById('modalVerify').classList.add('hidden'));
  document.getElementById('closeVerifyBtn').addEventListener('click', () => document.getElementById('modalVerify').classList.add('hidden'));

  document.getElementById('closeAchModal').addEventListener('click', closeAddAchievement);
  document.getElementById('cancelAchModal').addEventListener('click', closeAddAchievement);
  document.getElementById('saveAchievementBtn').addEventListener('click', saveAchievement);
  document.getElementById('closeViewAchModal').addEventListener('click', closeViewAchievement);
  document.getElementById('closeViewAchBtn').addEventListener('click', closeViewAchievement);
  document.getElementById('deleteAchBtn').addEventListener('click', deleteAchievement);

  // Achievement file drop
  setupFileDrop('achDropZone', 'achFileInput', 'achPreview', 'achDropContent', (data) => {
    achImageData = data;
  });

  // Close modal on overlay click
  document.getElementById('modalAchievement').addEventListener('click', e => {
    if (e.target === e.currentTarget) closeAddAchievement();
  });
  document.getElementById('modalViewAchievement').addEventListener('click', e => {
    if (e.target === e.currentTarget) closeViewAchievement();
  });

  // Chat
  const chatInput = document.getElementById('chatInput');
  const chatSendBtn = document.getElementById('chatSendBtn');
  chatSendBtn.addEventListener('click', sendChatMessage);
  chatInput.addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendChatMessage(); }
  });
  chatInput.addEventListener('input', () => {
    chatInput.style.height = 'auto';
    chatInput.style.height = Math.min(chatInput.scrollHeight, 120) + 'px';
  });

  // Quick prompts
  document.querySelectorAll('.quick-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.getElementById('chatInput').value = btn.dataset.prompt;
      sendChatMessage();
    });
  });

  // Homework
  setupFileDrop('hwDropZone', 'hwFileInput', 'hwPreview', 'dropZoneContent', (data, file) => {
    hwImageData = data;
    hwImageMime = file.type || 'image/jpeg';
  });
  document.getElementById('hwSubmitBtn').addEventListener('click', submitHomework);
  let elAppHW = document.getElementById('hwAppealBtn');
  if(elAppHW) elAppHW.addEventListener('click', appealHomework);

  // Settings
  let elSaveProf = document.getElementById('saveProfileBtn');
  if(elSaveProf) elSaveProf.addEventListener('click', saveProfile);
  let elExp = document.getElementById('exportDataBtn');
  if(elExp) elExp.addEventListener('click', exportData);
  let elClearData = document.getElementById('clearDataBtn');
  if(elClearData) elClearData.addEventListener('click', clearAllData);
  let elSaveApi = document.getElementById('saveApiKeyBtn');
  if(elSaveApi) elSaveApi.addEventListener('click', saveApiKey);

  navigate('dashboard');

  // Убираем старые демо достижения
  let currentAchs = DB.achievements.getAll();
  const filteredAchs = currentAchs.filter(a => a.userId);
  if (currentAchs.length !== filteredAchs.length) {
    DB.set('achievements', filteredAchs);
  }
});

// =============================================
// DEMO DATA (first run)
// =============================================
// Removed Demo Data Function

// =============================================
// AI GRANT PREDICTOR
// =============================================
async function predictGrantChances() {
  const resultDiv = document.getElementById('grantPredictionResult');
  const contentDiv = document.getElementById('grantPredictionContent');
  const btn = document.getElementById('predictGrantBtn');

  const achievements = DB.achievements.getAll();
  if (achievements.length === 0) {
    showToast('⚠️ Сначала добавьте достижения в портфолио');
    return;
  }

  showLoading('ИИ анализирует шансы на грант...');
  btn.disabled = true;

  try {
    const portfolioCtx = buildPortfolioContext();
    const prompt = `
      На основе следующего портфолио ученика, оцени его шансы на получение государственного образовательного гранта в топовые вузы Казахстана (Назарбаев Университет, КБТУ, МУИТ, Астана IT Университет).
      
      Портфолио:
      ${portfolioCtx}
      
      Требования:
      1. Дай оценку в процентах для каждого вуза.
      2. Объясни, почему именно такая оценка.
      3. Дай конкретные рекомендации: каких именно наград или уровней (городской/республиканский) не хватает для 100% уверенности.
      
      Формат ответа: Используй заголовки и списки. Будь честным, но мотивирующим.
    `;

    const response = await callGemini(prompt, [], "Ты — эксперт по грантам и поступлению в вузы Казахстана. Твоя задача — давать точные и полезные прогнозы на основе портфолио.", "ocr");

    resultDiv.classList.remove('hidden');
    contentDiv.innerHTML = `
      <h3 style="margin-bottom: 8px; font-size: 16px; font-weight: 700;">🔮 AI Прогноз на грант</h3>
      <div style="font-size: 14px; line-height: 1.6; color: var(--text-secondary);">
        ${renderMarkdown(response)}
      </div>
      <button class="btn btn-outline btn-sm" style="margin-top:12px;" onclick="document.getElementById('grantPredictionResult').classList.add('hidden')">Закрыть</button>
    `;

    resultDiv.scrollIntoView({ behavior: 'smooth' });
  } catch (err) {
    showToast('❌ Ошибка: ' + err.message);
  } finally {
    hideLoading();
    btn.disabled = false;
  }
}

// =============================================
// QR VERIFICATION
// =============================================
function showVerificationModal() {
  const sess = DB.session.get();
  if (!sess) return;

  const modal = document.getElementById('modalVerify');
  const qrImg = document.getElementById('qrImage');
  const urlDiv = document.getElementById('verifyUrl');

  // Generating a fake but unique-looking verification URL
  const verifyHash = btoa(JSON.stringify({ id: sess.id, ts: Date.now() })).substring(0, 16);
  const verifyUrl = `https://bilimai.edu.kz/verify/${verifyHash}`;

  qrImg.src = `https://api.qrserver.com/v1/create-qr-code/?size=150x150&data=${encodeURIComponent(verifyUrl)}`;
  urlDiv.textContent = verifyUrl;

  modal.classList.remove('hidden');
}

// =============================================
// SETTINGS
// =============================================
function loadSettings() {
  const p = DB.profile.get();
  document.getElementById('settingName').value = p.name || '';
  document.getElementById('settingClass').value = p.class || '';
  document.getElementById('settingCity').value = p.city || '';
  document.getElementById('settingSchool').value = p.school || '';

  document.getElementById('settingApiKey').value = localStorage.getItem('bilim_ocr_apikey') || '';
  document.getElementById('settingChatKey').value = localStorage.getItem('bilim_chat_apikey') || '';
}

function saveProfile() {
  const name = document.getElementById('settingName').value.trim();
  const cls = document.getElementById('settingClass').value;
  const city = document.getElementById('settingCity').value.trim();
  const school = document.getElementById('settingSchool').value.trim();

  if (!name) {
    showToast('⚠️ Пожалуйста, введите имя');
    return;
  }

  DB.profile.set({ name, class: cls, city, school });
  updateUserBar();
  showToast('✅ Профиль сохранен!');
}

function saveApiKey() {
  const ocrKey = document.getElementById('settingApiKey').value.trim();
  const chatKey = document.getElementById('settingChatKey').value.trim();
  
  if (ocrKey) DB.apiKey.set('ocr', ocrKey);
  if (chatKey) DB.apiKey.set('chat', chatKey);

  showToast('✅ API ключи сохранены!');
}
