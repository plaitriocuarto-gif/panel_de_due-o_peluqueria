'use strict';

/* ==========================================================================
   CONSTANTS
   ========================================================================== */
const DEMO_PASSWORD = 'admin123';

const STORAGE_KEYS = {
  loggedIn:       'plait_admin_logged_in',
  email:          'plait_admin_email',
  professionals:  'plait_professionals',
  services:       'plait_services',
  blocked:        'plait_blocked_periods',
  weeklyHours:    'plait_weekly_hours',
  seeded:         'plait_seeded',
};

const DAY_NAMES_SHORT = ['Dom','Lun','Mar','Mié','Jue','Vie','Sáb'];

const AVATAR_COLORS = [
  '#2563eb', '#8b5cf6', '#10b981', '#f59e0b',
  '#ef4444', '#ec4899', '#06b6d4', '#84cc16',
];

const MONTHS_ES = [
  'Enero','Febrero','Marzo','Abril','Mayo','Junio',
  'Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'
];

/* ==========================================================================
   STORAGE LAYER
   ========================================================================== */
const DB = {
  get(key)       { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } },
  set(key, val)  { localStorage.setItem(key, JSON.stringify(val)); },
  remove(key)    { localStorage.removeItem(key); },

  getProfessionals()   { return this.get(STORAGE_KEYS.professionals)  || []; },
  getServices()        { return this.get(STORAGE_KEYS.services)        || []; },
  getBlocked()         { return this.get(STORAGE_KEYS.blocked)         || []; },

  saveProfessionals(d) { this.set(STORAGE_KEYS.professionals, d); },
  saveServices(d)      { this.set(STORAGE_KEYS.services, d);       },
  saveBlocked(d)       { this.set(STORAGE_KEYS.blocked, d);        },

  getWeeklyHours()     { return this.get(STORAGE_KEYS.weeklyHours) || {}; },
  getWeeklyHoursForProf(profId) {
    const all = this.getWeeklyHours();
    return all[profId] ? JSON.parse(JSON.stringify(all[profId])) : getDefaultWeeklyHours();
  },
  saveWeeklyHoursForProf(profId, days) {
    const all = this.getWeeklyHours();
    all[profId] = days;
    this.set(STORAGE_KEYS.weeklyHours, all);
  },
};

/* ==========================================================================
   UTILITIES
   ========================================================================== */
const uid = () => '_' + Math.random().toString(36).slice(2, 10);

const initials = name =>
  name.trim().split(/\s+/).map(w => w[0]).join('').toUpperCase().slice(0, 2);

const avatarColor = index =>
  AVATAR_COLORS[index % AVATAR_COLORS.length];

const formatPrice = n =>
  '$' + Number(n).toLocaleString('es-AR');

const formatDuration = min => {
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60), m = min % 60;
  return m ? `${h}h ${m}min` : `${h}h`;
};

const formatDate = dateStr => {
  if (!dateStr) return '';
  const [y, m, d] = dateStr.split('-').map(Number);
  return `${d} ${MONTHS_ES[m - 1].slice(0, 3)}. ${y}`;
};

const daysBetween = (start, end) => {
  const s = new Date(start), e = new Date(end);
  return Math.round((e - s) / 86400000) + 1;
};

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
};

/* ==========================================================================
   WEEKLY HOURS — STATE & HELPERS
   ========================================================================== */
let whState  = null; // in-memory editing state for current prof
let whProfId = null; // which prof is currently loaded

function getDefaultWeeklyHours() {
  const slot = { start: '09:00', end: '18:00' };
  return Object.fromEntries(
    [0,1,2,3,4,5,6].map(d => [d, { active: true, slots: [{ ...slot }] }])
  );
}

function renderWeeklyHours(profId) {
  const container = document.getElementById('weekly-hours-panel');
  if (!profId) {
    container.innerHTML = '<p class="wh-empty">Seleccioná un profesional para ver sus horarios.</p>';
    return;
  }
  if (whProfId !== profId) {
    whProfId = profId;
    whState  = DB.getWeeklyHoursForProf(profId);
  }
  container.innerHTML = buildWeeklyHoursHTML(whState);
  wireWeeklyHoursEvents();
}

function buildWeeklyHoursHTML(days) {
  const rows = [0,1,2,3,4,5,6].map(d => {
    const day = days[d] || { active: false, slots: [] };
    const slotsHTML = day.slots.map((s, i) => `
      <div class="wh-slot">
        <input type="time" class="wh-time" value="${s.start}" data-day="${d}" data-idx="${i}" data-f="start">
        <span class="wh-sep">—</span>
        <input type="time" class="wh-time" value="${s.end}"   data-day="${d}" data-idx="${i}" data-f="end">
        <button class="wh-btn-remove" data-day="${d}" data-idx="${i}" title="Quitar franja">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
        </button>
      </div>`).join('');

    return `
      <div class="wh-day-row ${day.active ? 'wh-active' : ''}">
        <label class="wh-day-toggle">
          <input type="checkbox" class="wh-day-cb" data-day="${d}" ${day.active ? 'checked' : ''}>
          <span class="wh-day-name">${DAY_NAMES_SHORT[d]}</span>
        </label>
        <div class="wh-day-content">
          ${day.active
            ? (slotsHTML || '<span class="wh-unavail-label">Sin franja — usá + para agregar</span>')
            : '<span class="wh-unavail-label">No disponible</span>'}
        </div>
        <button class="wh-btn-add" data-day="${d}" title="Agregar franja">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>
        </button>
      </div>`;
  }).join('');

  return `
    <div class="wh-header">
      <div>
        <h3>Horarios Semanales</h3>
        <p class="wh-subtitle">Activá los días que trabaja este profesional y configurá sus franjas horarias</p>
      </div>
      <button class="btn btn-primary" id="btn-save-weekly-hours">Guardar</button>
    </div>
    <div class="wh-rows">${rows}</div>`;
}

function wireWeeklyHoursEvents() {
  const container = document.getElementById('weekly-hours-panel');

  container.querySelectorAll('.wh-day-cb').forEach(cb => {
    cb.addEventListener('change', () => {
      const d = +cb.dataset.day;
      whState[d].active = cb.checked;
      if (cb.checked && whState[d].slots.length === 0) {
        whState[d].slots.push({ start: '09:00', end: '18:00' });
      }
      renderWeeklyHours(whProfId);
    });
  });

  container.querySelectorAll('.wh-time').forEach(input => {
    input.addEventListener('change', () => {
      whState[+input.dataset.day].slots[+input.dataset.idx][input.dataset.f] = input.value;
    });
  });

  container.querySelectorAll('.wh-btn-remove').forEach(btn => {
    btn.addEventListener('click', () => {
      const d = +btn.dataset.day, i = +btn.dataset.idx;
      whState[d].slots.splice(i, 1);
      if (whState[d].slots.length === 0) whState[d].active = false;
      renderWeeklyHours(whProfId);
    });
  });

  container.querySelectorAll('.wh-btn-add').forEach(btn => {
    btn.addEventListener('click', () => {
      const d = +btn.dataset.day;
      if (!whState[d].active) {
        whState[d].active = true;
        whState[d].slots  = [{ start: '09:00', end: '18:00' }];
      } else {
        const last = whState[d].slots[whState[d].slots.length - 1];
        whState[d].slots.push({ start: last ? last.end : '09:00', end: '18:00' });
      }
      renderWeeklyHours(whProfId);
    });
  });

  document.getElementById('btn-save-weekly-hours').addEventListener('click', () => {
    DB.saveWeeklyHoursForProf(whProfId, whState);
    showToast('Horarios guardados.');
    renderCalendar();
  });
}

/* ==========================================================================
   SEED DEMO DATA
   ========================================================================== */
function seedIfNeeded() {
  if (DB.get(STORAGE_KEYS.seeded)) return;

  const profs = [
    { id: 'p1', name: 'Carlos Martínez', specialty: 'Barbero',    phone: '+54 9 11 2345 6789', active: true,  colorIndex: 0 },
    { id: 'p2', name: 'Valentina Ruiz',  specialty: 'Estilista',  phone: '+54 9 11 3456 7890', active: true,  colorIndex: 1 },
    { id: 'p3', name: 'Pedro Gómez',     specialty: 'Colorista',  phone: '+54 9 11 4567 8901', active: false, colorIndex: 2 },
  ];

  const svcs = [
    { id: 's1', professionalId: 'p1', name: 'Corte Clásico',             duration: 30,  price: 4500  },
    { id: 's2', professionalId: 'p1', name: 'Corte + Perfilado de Barba', duration: 45,  price: 7000  },
    { id: 's3', professionalId: 'p1', name: 'Degradado Bajo',             duration: 35,  price: 5500  },
    { id: 's4', professionalId: 'p2', name: 'Corte de Dama',              duration: 45,  price: 6000  },
    { id: 's5', professionalId: 'p2', name: 'Alisado Permanente',         duration: 90,  price: 15000 },
    { id: 's6', professionalId: 'p2', name: 'Color + Mechas',             duration: 120, price: 25000 },
    { id: 's7', professionalId: 'p3', name: 'Coloración Completa',        duration: 90,  price: 18000 },
    { id: 's8', professionalId: 'p3', name: 'Decoloración',               duration: 75,  price: 20000 },
  ];

  const nextMonth = (() => {
    const d = new Date();
    d.setMonth(d.getMonth() + 1);
    return d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0');
  })();

  const blocked = [
    { id: 'b1', professionalId: 'p1', startDate: `${nextMonth}-10`, endDate: `${nextMonth}-24`, reason: 'Vacaciones de invierno' },
    { id: 'b2', professionalId: 'p2', startDate: `${nextMonth}-01`, endDate: `${nextMonth}-07`, reason: 'Viaje familiar'         },
  ];

  const allDays = getDefaultWeeklyHours();
  const weeklyHours = {
    p1: JSON.parse(JSON.stringify(allDays)),
    p2: JSON.parse(JSON.stringify(allDays)),
    p3: JSON.parse(JSON.stringify(allDays)),
  };

  DB.saveProfessionals(profs);
  DB.saveServices(svcs);
  DB.saveBlocked(blocked);
  DB.set(STORAGE_KEYS.weeklyHours, weeklyHours);
  DB.set(STORAGE_KEYS.seeded, true);
}

/* ==========================================================================
   MODAL SYSTEM
   ========================================================================== */
const backdrop = document.getElementById('modal-backdrop');

function openModal(id) {
  backdrop.hidden = false;
  document.getElementById(id).hidden = false;
  document.body.style.overflow = 'hidden';
}

function closeModal(id) {
  document.getElementById(id).hidden = true;
  if (document.querySelectorAll('.modal:not([hidden])').length === 0) {
    backdrop.hidden = true;
    document.body.style.overflow = '';
  }
}

function closeAllModals() {
  document.querySelectorAll('.modal').forEach(m => m.hidden = true);
  backdrop.hidden = true;
  document.body.style.overflow = '';
}

// Close buttons wired via [data-modal]
document.querySelectorAll('[data-modal]').forEach(btn => {
  btn.addEventListener('click', () => closeModal(btn.dataset.modal));
});

backdrop.addEventListener('click', closeAllModals);

/* ==========================================================================
   TOAST
   ========================================================================== */
let toastTimer = null;

function showToast(msg, isError = false) {
  const toast = document.getElementById('toast');
  const msgEl = document.getElementById('toast-message');
  msgEl.textContent = msg;
  toast.className = 'toast' + (isError ? ' toast-error' : '');
  toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toast.hidden = true; }, 2800);
}

/* ==========================================================================
   CONFIRM DIALOG
   ========================================================================== */
function confirmDelete(message, warning, onConfirm) {
  document.getElementById('confirm-message').textContent = message;
  const warnEl = document.getElementById('confirm-warning');
  if (warning) { warnEl.textContent = warning; warnEl.hidden = false; }
  else { warnEl.hidden = true; }
  openModal('modal-confirm');

  const okBtn = document.getElementById('confirm-ok');
  const cancelBtn = document.getElementById('confirm-cancel');

  const cleanup = () => {
    okBtn.replaceWith(okBtn.cloneNode(true));
    cancelBtn.replaceWith(cancelBtn.cloneNode(true));
    closeModal('modal-confirm');
    rewireConfirmButtons();
  };

  document.getElementById('confirm-ok').addEventListener('click', () => {
    cleanup();
    onConfirm();
  }, { once: true });

  document.getElementById('confirm-cancel').addEventListener('click', cleanup, { once: true });
}

function rewireConfirmButtons() {
  // Re-attach cancel via backdrop only; ok is wired per call
}

/* ==========================================================================
   NAVIGATION
   ========================================================================== */
const SECTION_TITLES = {
  dashboard:      'Dashboard',
  profesionales:  'Profesionales',
  servicios:      'Servicios',
  disponibilidad: 'Disponibilidad',
};

let currentSection = 'dashboard';

function navigateTo(section) {
  if (!SECTION_TITLES[section]) return;
  currentSection = section;

  // Update nav items
  document.querySelectorAll('.nav-item').forEach(item => {
    item.classList.toggle('active', item.dataset.section === section);
  });

  // Update topbar title
  document.getElementById('topbar-title').textContent = SECTION_TITLES[section];

  // Show/hide sections
  document.querySelectorAll('.content-section').forEach(s => { s.hidden = true; });
  document.getElementById(`sec-${section}`).hidden = false;

  // Update topbar action button
  renderTopbarAction(section);

  // Render section content
  if (section === 'dashboard')      renderDashboard();
  if (section === 'profesionales')  renderProfessionals();
  if (section === 'servicios')      renderServicesSection();
  if (section === 'disponibilidad') renderAvailabilitySection();

  // Close sidebar on mobile
  closeSidebar();
}

document.querySelectorAll('.nav-item, .dash-link').forEach(el => {
  el.addEventListener('click', e => {
    e.preventDefault();
    navigateTo(el.dataset.section);
  });
});

/* ==========================================================================
   TOPBAR DYNAMIC ACTION BUTTON
   ========================================================================== */
function renderTopbarAction(section) {
  const container = document.getElementById('topbar-actions');
  container.innerHTML = '';

  if (section === 'profesionales') {
    const btn = mkBtn('+ Agregar Profesional', 'btn-primary');
    btn.addEventListener('click', () => openProfessionalModal());
    container.appendChild(btn);
  }

  if (section === 'disponibilidad') {
    const btn = mkBtn('Bloquear Período', 'btn-primary');
    btn.addEventListener('click', () => openBlockModal());
    container.appendChild(btn);
  }
}

function mkBtn(label, cls = '') {
  const btn = document.createElement('button');
  btn.className = `btn ${cls}`;
  btn.innerHTML = label;
  return btn;
}

/* ==========================================================================
   SIDEBAR TOGGLE
   ========================================================================== */
function openSidebar() {
  document.getElementById('sidebar').classList.add('open');
  document.getElementById('sidebar-overlay').classList.add('open');
}

function closeSidebar() {
  document.getElementById('sidebar').classList.remove('open');
  document.getElementById('sidebar-overlay').classList.remove('open');
}

document.getElementById('topbar-toggle').addEventListener('click', openSidebar);
document.getElementById('sidebar-close').addEventListener('click', closeSidebar);
document.getElementById('sidebar-overlay').addEventListener('click', closeSidebar);

/* ==========================================================================
   LOGOUT / LOGIN
   ========================================================================== */
function doLogin(email) {
  DB.set(STORAGE_KEYS.loggedIn, true);
  DB.set(STORAGE_KEYS.email, email);
  document.getElementById('view-login').hidden = true;
  document.getElementById('view-app').hidden = false;

  // Set user info in sidebar
  const abbr = email.split('@')[0].slice(0, 2).toUpperCase();
  document.getElementById('sidebar-user-avatar').textContent = abbr;
  document.getElementById('sidebar-user-name').textContent = 'Administrador';
  document.getElementById('sidebar-user-email').textContent = email;

  navigateTo('dashboard');
}

function doLogout() {
  DB.remove(STORAGE_KEYS.loggedIn);
  document.getElementById('view-app').hidden = true;
  document.getElementById('view-login').hidden = false;
}

document.getElementById('btn-logout').addEventListener('click', doLogout);

document.getElementById('form-login').addEventListener('submit', e => {
  e.preventDefault();
  const email    = document.getElementById('input-email').value.trim();
  const password = document.getElementById('input-password').value;
  const errorEl  = document.getElementById('login-error');

  if (password === DEMO_PASSWORD && email.length > 0) {
    errorEl.hidden = true;
    doLogin(email);
  } else {
    errorEl.hidden = false;
    document.getElementById('input-password').value = '';
  }
});

// Password visibility toggle
document.getElementById('toggle-password').addEventListener('click', () => {
  const input = document.getElementById('input-password');
  input.type = input.type === 'password' ? 'text' : 'password';
});

/* ==========================================================================
   DASHBOARD
   ========================================================================== */
function renderDashboard() {
  const profs    = DB.getProfessionals();
  const svcs     = DB.getServices();
  const blocked  = DB.getBlocked();
  const todayStr = today();

  // Stats
  document.getElementById('stat-professionals').textContent =
    profs.filter(p => p.active).length;
  document.getElementById('stat-services').textContent = svcs.length;
  document.getElementById('stat-periods').textContent   = blocked.length;

  const totalDays = blocked.reduce((sum, b) => sum + daysBetween(b.startDate, b.endDate), 0);
  document.getElementById('stat-blocked-days').textContent = totalDays;

  // Professionals list
  const profList = document.getElementById('dash-professionals-list');
  if (!profs.length) {
    profList.innerHTML = '<p class="empty-state-small">No hay profesionales todavía.</p>';
  } else {
    profList.innerHTML = '';
    profs.slice(0, 5).forEach((p, i) => {
      const svcCount = svcs.filter(s => s.professionalId === p.id).length;
      profList.appendChild(mkDashProfItem(p, i, svcCount));
    });
  }

  // Upcoming blocks
  const blockList = document.getElementById('dash-blocks-list');
  const upcoming  = blocked
    .filter(b => b.endDate >= todayStr)
    .sort((a, b) => a.startDate.localeCompare(b.startDate))
    .slice(0, 4);

  if (!upcoming.length) {
    blockList.innerHTML = '<p class="empty-state-small">Sin períodos bloqueados próximos.</p>';
  } else {
    blockList.innerHTML = '';
    upcoming.forEach(b => {
      const prof    = profs.find(p => p.id === b.professionalId);
      const profName = b.professionalId === 'all' ? 'Todos los profesionales' : (prof ? prof.name : '—');
      blockList.appendChild(mkDashBlockItem(b, profName));
    });
  }
}

function mkDashProfItem(p, index, svcCount) {
  const div = document.createElement('div');
  div.className = 'dash-prof-item';
  div.innerHTML = `
    <div class="dash-prof-avatar" style="background-color:${avatarColor(p.colorIndex ?? index)}">${initials(p.name)}</div>
    <div class="dash-prof-info">
      <div class="dash-prof-name">${esc(p.name)}</div>
      <div class="dash-prof-specialty">${esc(p.specialty || '—')} · ${svcCount} servicio${svcCount !== 1 ? 's' : ''}</div>
    </div>
    <span class="status-badge ${p.active ? 'status-active' : 'status-inactive'}">${p.active ? 'Activo' : 'Inactivo'}</span>
  `;
  return div;
}

function mkDashBlockItem(b, profName) {
  const div = document.createElement('div');
  div.className = 'dash-block-item';
  div.innerHTML = `
    <div class="dash-block-prof">${esc(profName)}</div>
    <div class="dash-block-dates">${formatDate(b.startDate)} → ${formatDate(b.endDate)}</div>
    ${b.reason ? `<div class="dash-block-reason">${esc(b.reason)}</div>` : ''}
  `;
  return div;
}

/* ==========================================================================
   PROFESSIONALS SECTION
   ========================================================================== */
function renderProfessionals(filter = '') {
  const profs  = DB.getProfessionals();
  const svcs   = DB.getServices();
  const blocked = DB.getBlocked();
  const grid   = document.getElementById('professionals-grid');
  const empty  = document.getElementById('empty-professionals');

  let list = profs;
  if (filter) {
    const q = filter.toLowerCase();
    list = profs.filter(p => p.name.toLowerCase().includes(q) || (p.specialty || '').toLowerCase().includes(q));
  }

  grid.innerHTML = '';

  if (!list.length) {
    empty.hidden = false;
  } else {
    empty.hidden = true;
    list.forEach((p, i) => {
      const svcCount     = svcs.filter(s => s.professionalId === p.id).length;
      const blockedCount = blocked.filter(b => b.professionalId === p.id).length;
      grid.appendChild(mkProfCard(p, p.colorIndex ?? profs.indexOf(p), svcCount, blockedCount));
    });
  }
}

function mkProfCard(p, colorIdx, svcCount, blockedCount) {
  const card = document.createElement('div');
  card.className = `prof-card${p.active ? '' : ' inactive'}`;
  card.dataset.id = p.id;

  card.innerHTML = `
    <div class="prof-card-header">
      <div class="prof-avatar" style="background-color:${avatarColor(colorIdx)}">${initials(p.name)}</div>
      <div class="prof-info">
        <div class="prof-name">${esc(p.name)}</div>
        <div class="prof-specialty">${esc(p.specialty || 'Sin especialidad')}</div>
      </div>
      <span class="status-badge ${p.active ? 'status-active' : 'status-inactive'}">${p.active ? 'Activo' : 'Inactivo'}</span>
    </div>
    ${p.phone ? `
    <div class="prof-meta">
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07A19.5 19.5 0 0 1 4.69 13 19.79 19.79 0 0 1 1.62 4.41 2 2 0 0 1 3.6 2.23h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L7.91 9.91a16 16 0 0 0 6 6l.91-.91a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 21.73 17z"></path></svg>
      ${esc(p.phone)}
    </div>` : ''}
    <div class="prof-stats">
      <div class="prof-stat">
        <span class="prof-stat-value">${svcCount}</span>
        <span class="prof-stat-label">Servicio${svcCount !== 1 ? 's' : ''}</span>
      </div>
      <div class="prof-stat">
        <span class="prof-stat-value">${blockedCount}</span>
        <span class="prof-stat-label">Bloqueo${blockedCount !== 1 ? 's' : ''}</span>
      </div>
    </div>
    <div class="prof-card-actions">
      <button class="btn-icon btn-edit-prof" title="Editar">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path></svg>
      </button>
      <button class="btn-icon btn-icon-danger btn-del-prof" title="Eliminar">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"></path><path d="M10 11v6"></path><path d="M14 11v6"></path><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"></path></svg>
      </button>
    </div>
  `;

  card.querySelector('.btn-edit-prof').addEventListener('click', () => openProfessionalModal(p.id));
  card.querySelector('.btn-del-prof').addEventListener('click', () => deleteProfessional(p.id, p.name));
  return card;
}

// Search
document.getElementById('search-professionals').addEventListener('input', e => {
  renderProfessionals(e.target.value);
});

// Empty state add button
document.getElementById('empty-add-professional').addEventListener('click', () => openProfessionalModal());

/* ==========================================================================
   PROFESSIONAL MODAL (ADD / EDIT)
   ========================================================================== */
function openProfessionalModal(id = null) {
  const form     = document.getElementById('form-prof');
  const titleEl  = document.getElementById('modal-prof-title');
  const editIdEl = document.getElementById('prof-edit-id');
  const activeEl = document.getElementById('prof-active');
  const labelEl  = document.getElementById('prof-active-label');

  form.reset();

  if (id) {
    const p = DB.getProfessionals().find(x => x.id === id);
    if (!p) return;
    titleEl.textContent = 'Editar Profesional';
    editIdEl.value = id;
    document.getElementById('prof-name').value = p.name;
    document.getElementById('prof-specialty').value = p.specialty || '';
    document.getElementById('prof-phone').value = p.phone || '';
    activeEl.checked = p.active;
    labelEl.textContent = p.active ? 'Activo' : 'Inactivo';
  } else {
    titleEl.textContent = 'Agregar Profesional';
    editIdEl.value = '';
    activeEl.checked = true;
    labelEl.textContent = 'Activo';
  }

  openModal('modal-prof');
}

document.getElementById('prof-active').addEventListener('change', e => {
  document.getElementById('prof-active-label').textContent = e.target.checked ? 'Activo' : 'Inactivo';
});

document.getElementById('form-prof').addEventListener('submit', e => {
  e.preventDefault();
  const name = document.getElementById('prof-name').value.trim();
  if (!name) { showToast('El nombre es obligatorio.', true); return; }

  const profs  = DB.getProfessionals();
  const editId = document.getElementById('prof-edit-id').value;
  const active = document.getElementById('prof-active').checked;
  const specialty = document.getElementById('prof-specialty').value.trim();
  const phone     = document.getElementById('prof-phone').value.trim();

  if (editId) {
    const idx = profs.findIndex(p => p.id === editId);
    if (idx === -1) return;
    profs[idx] = { ...profs[idx], name, specialty, phone, active };
    DB.saveProfessionals(profs);
    showToast('Profesional actualizado.');
  } else {
    const colorIndex = profs.length;
    profs.push({ id: uid(), name, specialty, phone, active, colorIndex });
    DB.saveProfessionals(profs);
    showToast('Profesional agregado.');
  }

  closeModal('modal-prof');
  renderProfessionals();
  populateProfessionalSelects();
});

function deleteProfessional(id, name) {
  const svcs    = DB.getServices().filter(s => s.professionalId === id);
  const blocks  = DB.getBlocked().filter(b => b.professionalId === id);
  const warning = svcs.length || blocks.length
    ? `Esto también eliminará ${svcs.length} servicio(s) y ${blocks.length} bloqueo(s) asociados.`
    : null;

  confirmDelete(`¿Eliminar a ${name}?`, warning, () => {
    DB.saveProfessionals(DB.getProfessionals().filter(p => p.id !== id));
    DB.saveServices(DB.getServices().filter(s => s.professionalId !== id));
    DB.saveBlocked(DB.getBlocked().filter(b => b.professionalId !== id));
    showToast(`${name} eliminado.`);
    renderProfessionals();
    populateProfessionalSelects();
    if (currentSection === 'dashboard') renderDashboard();
  });
}

/* ==========================================================================
   SERVICES SECTION
   ========================================================================== */
let activeServiceProfId = null;

function renderServicesSection() {
  const profs  = DB.getProfessionals();
  const tabBar = document.getElementById('services-prof-tabs');
  const content = document.getElementById('services-content');

  if (!profs.length) {
    tabBar.innerHTML = '';
    content.innerHTML = `
      <div class="empty-state">
        <svg width="52" height="52" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle></svg>
        <p>Primero agregá un profesional para gestionar sus servicios.</p>
        <button class="btn btn-primary go-to-profs">Ir a Profesionales</button>
      </div>`;
    content.querySelector('.go-to-profs').addEventListener('click', () => navigateTo('profesionales'));
    return;
  }

  // If no active tab or it no longer exists, default to first
  if (!activeServiceProfId || !profs.find(p => p.id === activeServiceProfId)) {
    activeServiceProfId = profs[0].id;
  }

  renderServicesTabs(profs);
  renderServicesTable(activeServiceProfId);
}

function renderServicesTabs(profs) {
  const svcs   = DB.getServices();
  const tabBar = document.getElementById('services-prof-tabs');
  tabBar.innerHTML = '';

  profs.forEach(p => {
    const count = svcs.filter(s => s.professionalId === p.id).length;
    const tab   = document.createElement('button');
    tab.className = `prof-tab${p.id === activeServiceProfId ? ' active' : ''}`;
    tab.dataset.profId = p.id;
    tab.innerHTML = `${esc(p.name)} <span class="tab-count">${count}</span>`;
    tab.addEventListener('click', () => {
      activeServiceProfId = p.id;
      renderServicesSection();
    });
    tabBar.appendChild(tab);
  });
}

function renderServicesTable(profId) {
  const svcs    = DB.getServices().filter(s => s.professionalId === profId);
  const prof    = DB.getProfessionals().find(p => p.id === profId);
  const content = document.getElementById('services-content');

  content.innerHTML = `
    <div class="services-panel-header">
      <h3>Servicios de ${esc(prof ? prof.name : '')}</h3>
      <button class="btn btn-primary btn-add-svc">+ Agregar Servicio</button>
    </div>
    <table class="services-table">
      <thead>
        <tr>
          <th>Servicio</th>
          <th>Duración</th>
          <th>Precio</th>
          <th></th>
        </tr>
      </thead>
      <tbody id="services-tbody">
        ${svcs.length
          ? svcs.map(s => `
            <tr data-svc-id="${s.id}">
              <td class="svc-name">${esc(s.name)}</td>
              <td class="svc-duration">${formatDuration(s.duration)}</td>
              <td class="svc-price">${formatPrice(s.price)}</td>
              <td class="svc-actions">
                <button class="btn-icon btn-edit-svc" title="Editar">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path></svg>
                </button>
                <button class="btn-icon btn-icon-danger btn-del-svc" title="Eliminar">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"></path><path d="M10 11v6"></path><path d="M14 11v6"></path><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"></path></svg>
                </button>
              </td>
            </tr>`).join('')
          : '<tr class="no-services-row"><td colspan="4">No hay servicios para este profesional todavía.</td></tr>'
        }
      </tbody>
    </table>
  `;

  content.querySelector('.btn-add-svc').addEventListener('click', () => openServiceModal(null, profId));

  content.querySelectorAll('.btn-edit-svc').forEach(btn => {
    const row = btn.closest('tr');
    btn.addEventListener('click', () => openServiceModal(row.dataset.svcId, profId));
  });

  content.querySelectorAll('.btn-del-svc').forEach(btn => {
    const row = btn.closest('tr');
    btn.addEventListener('click', () => deleteService(row.dataset.svcId));
  });
}

/* ==========================================================================
   SERVICE MODAL (ADD / EDIT)
   ========================================================================== */
function openServiceModal(id = null, profId) {
  const form    = document.getElementById('form-svc');
  const titleEl = document.getElementById('modal-svc-title');

  form.reset();
  document.getElementById('svc-prof-id').value = profId;

  if (id) {
    const svc = DB.getServices().find(s => s.id === id);
    if (!svc) return;
    titleEl.textContent = 'Editar Servicio';
    document.getElementById('svc-edit-id').value  = id;
    document.getElementById('svc-name').value     = svc.name;
    document.getElementById('svc-duration').value = svc.duration;
    document.getElementById('svc-price').value    = svc.price;
  } else {
    titleEl.textContent = 'Agregar Servicio';
    document.getElementById('svc-edit-id').value = '';
  }

  openModal('modal-svc');
}

document.getElementById('form-svc').addEventListener('submit', e => {
  e.preventDefault();
  const name     = document.getElementById('svc-name').value.trim();
  const duration = parseInt(document.getElementById('svc-duration').value);
  const price    = parseFloat(document.getElementById('svc-price').value);
  const profId   = document.getElementById('svc-prof-id').value;
  const editId   = document.getElementById('svc-edit-id').value;

  if (!name || !duration || isNaN(price)) { showToast('Completá todos los campos.', true); return; }
  if (duration < 1) { showToast('La duración debe ser mayor a 0.', true); return; }

  const svcs = DB.getServices();

  if (editId) {
    const idx = svcs.findIndex(s => s.id === editId);
    svcs[idx] = { ...svcs[idx], name, duration, price };
    showToast('Servicio actualizado.');
  } else {
    svcs.push({ id: uid(), professionalId: profId, name, duration, price });
    showToast('Servicio agregado.');
  }

  DB.saveServices(svcs);
  closeModal('modal-svc');
  renderServicesSection();
});

function deleteService(id) {
  const svc = DB.getServices().find(s => s.id === id);
  if (!svc) return;
  confirmDelete(`¿Eliminar el servicio "${svc.name}"?`, null, () => {
    DB.saveServices(DB.getServices().filter(s => s.id !== id));
    showToast('Servicio eliminado.');
    renderServicesSection();
  });
}

/* ==========================================================================
   AVAILABILITY SECTION
   ========================================================================== */
let calYear  = new Date().getFullYear();
let calMonth = new Date().getMonth();

function renderAvailabilitySection() {
  populateProfessionalSelects();
  const profId = document.getElementById('availability-prof-select').value;
  whProfId = null; // force fresh load on section entry
  renderWeeklyHours(profId || null);
  renderCalendar();
  renderBlockedList();
}

function renderCalendar() {
  const grid    = document.getElementById('calendar-grid');
  const label   = document.getElementById('cal-month-label');
  const profId  = document.getElementById('availability-prof-select').value;
  const blocked = DB.getBlocked().filter(b =>
    b.professionalId === profId || b.professionalId === 'all'
  );
  const weeklyHours = profId ? DB.getWeeklyHoursForProf(profId) : null;

  label.textContent = `${MONTHS_ES[calMonth]} ${calYear}`;
  grid.innerHTML = '';

  ['Dom','Lun','Mar','Mié','Jue','Vie','Sáb'].forEach(d => {
    const cell = document.createElement('div');
    cell.className = 'cal-day-header';
    cell.textContent = d;
    grid.appendChild(cell);
  });

  const firstDay    = new Date(calYear, calMonth, 1).getDay();
  const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
  const todayStr    = today();

  for (let i = 0; i < firstDay; i++) {
    grid.appendChild(document.createElement('div'));
  }

  for (let day = 1; day <= daysInMonth; day++) {
    const dateStr   = `${calYear}-${String(calMonth+1).padStart(2,'0')}-${String(day).padStart(2,'0')}`;
    const dayOfWeek = new Date(calYear, calMonth, day).getDay();
    const cell      = document.createElement('div');
    cell.className  = 'cal-day';
    cell.textContent = day;

    const isNonWorking = weeklyHours && !weeklyHours[dayOfWeek]?.active;
    const isBlocked    = blocked.some(b => dateStr >= b.startDate && dateStr <= b.endDate);

    if (isNonWorking)        cell.classList.add('non-working');
    if (isBlocked)           cell.classList.add('blocked');
    if (dateStr === todayStr) cell.classList.add('today');

    grid.appendChild(cell);
  }
}

function renderBlockedList() {
  const profId  = document.getElementById('availability-prof-select').value;
  const blocked = DB.getBlocked().filter(b =>
    b.professionalId === profId || b.professionalId === 'all'
  );
  const profs   = DB.getProfessionals();
  const list    = document.getElementById('blocked-periods-list');
  const empty   = document.getElementById('empty-blocked');

  const sorted = [...blocked].sort((a, b) => a.startDate.localeCompare(b.startDate));

  if (!sorted.length) {
    list.innerHTML = '';
    empty.hidden = false;
  } else {
    empty.hidden = true;
    list.innerHTML = '';
    sorted.forEach(b => {
      const prof     = profs.find(p => p.id === b.professionalId);
      const profName = b.professionalId === 'all' ? 'Todos los profesionales' : (prof ? prof.name : '—');
      const days     = daysBetween(b.startDate, b.endDate);
      const card     = document.createElement('div');
      card.className = 'blocked-period-card';
      card.innerHTML = `
        <div class="blocked-period-info">
          <div class="blocked-period-prof">${esc(profName)}</div>
          <div class="blocked-period-dates">${formatDate(b.startDate)} → ${formatDate(b.endDate)} · ${days} día${days !== 1 ? 's' : ''}</div>
          ${b.reason ? `<div class="blocked-period-reason">${esc(b.reason)}</div>` : ''}
        </div>
        <button class="btn-icon btn-icon-danger btn-del-block" title="Eliminar bloqueo">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"></path><path d="M10 11v6"></path><path d="M14 11v6"></path><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"></path></svg>
        </button>
      `;
      card.querySelector('.btn-del-block').addEventListener('click', () => deleteBlock(b.id, profName));
      list.appendChild(card);
    });
  }
}

// Calendar navigation
document.getElementById('cal-prev').addEventListener('click', () => {
  calMonth--;
  if (calMonth < 0) { calMonth = 11; calYear--; }
  renderCalendar();
});

document.getElementById('cal-next').addEventListener('click', () => {
  calMonth++;
  if (calMonth > 11) { calMonth = 0; calYear++; }
  renderCalendar();
});

// Prof select change
document.getElementById('availability-prof-select').addEventListener('change', () => {
  const profId = document.getElementById('availability-prof-select').value;
  whProfId = null; // reset so next renderWeeklyHours loads fresh from DB
  renderWeeklyHours(profId || null);
  renderCalendar();
  renderBlockedList();
});

/* ==========================================================================
   BLOCK PERIOD MODAL
   ========================================================================== */
function openBlockModal() {
  const form = document.getElementById('form-block');
  form.reset();
  document.getElementById('block-start').min = today();
  openModal('modal-block');
}

document.getElementById('block-start').addEventListener('change', e => {
  document.getElementById('block-end').min = e.target.value;
});

document.getElementById('form-block').addEventListener('submit', e => {
  e.preventDefault();
  const profId = document.getElementById('block-prof').value;
  const start  = document.getElementById('block-start').value;
  const end    = document.getElementById('block-end').value;
  const reason = document.getElementById('block-reason').value.trim();

  if (!start || !end) { showToast('Seleccioná las fechas.', true); return; }
  if (end < start)    { showToast('La fecha de fin debe ser igual o posterior al inicio.', true); return; }

  const blocked = DB.getBlocked();
  blocked.push({ id: uid(), professionalId: profId, startDate: start, endDate: end, reason });
  DB.saveBlocked(blocked);

  showToast('Período bloqueado correctamente.');
  closeModal('modal-block');
  renderCalendar();
  renderBlockedList();
  if (currentSection === 'dashboard') renderDashboard();
});

function deleteBlock(id, profName) {
  confirmDelete(`¿Eliminar el bloqueo de ${profName}?`, null, () => {
    DB.saveBlocked(DB.getBlocked().filter(b => b.id !== id));
    showToast('Bloqueo eliminado.');
    renderCalendar();
    renderBlockedList();
    if (currentSection === 'dashboard') renderDashboard();
  });
}

/* ==========================================================================
   POPULATE PROFESSIONAL SELECTS
   ========================================================================== */
function populateProfessionalSelects() {
  const profs = DB.getProfessionals();

  // Availability selector — no "all" option, professionals only
  const availSel     = document.getElementById('availability-prof-select');
  const availCurrent = availSel.value;
  availSel.innerHTML = profs.length
    ? ''
    : '<option value="">— Agregá un profesional primero —</option>';
  profs.forEach(p => {
    const opt = document.createElement('option');
    opt.value = p.id;
    opt.textContent = p.name + (p.active ? '' : ' (Inactivo)');
    availSel.appendChild(opt);
  });
  if (availCurrent && [...availSel.options].some(o => o.value === availCurrent)) {
    availSel.value = availCurrent;
  }

  // Block-period modal selector — keeps "all professionals"
  const blockSel     = document.getElementById('block-prof');
  const blockCurrent = blockSel.value;
  blockSel.innerHTML = '<option value="all">Todos los profesionales</option>';
  profs.forEach(p => {
    const opt = document.createElement('option');
    opt.value = p.id;
    opt.textContent = p.name + (p.active ? '' : ' (Inactivo)');
    blockSel.appendChild(opt);
  });
  if (blockCurrent && [...blockSel.options].some(o => o.value === blockCurrent)) {
    blockSel.value = blockCurrent;
  }
}

/* ==========================================================================
   SECURITY HELPER
   ========================================================================== */
function esc(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/* ==========================================================================
   INIT
   ========================================================================== */
function init() {
  seedIfNeeded();
  populateProfessionalSelects();

  // Check if already logged in
  if (DB.get(STORAGE_KEYS.loggedIn)) {
    const email = DB.get(STORAGE_KEYS.email) || DEMO_EMAIL;
    doLogin(email);
  }
}

init();
