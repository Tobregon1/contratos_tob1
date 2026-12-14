/* ============================================================
   GENESIS INFORMATICA — CONTRATOS DIGITALES
   app.js — Main Application Logic
   ============================================================ */

// ──────────────────────────────────────────────
// SUPABASE INIT
// ──────────────────────────────────────────────
const SUPABASE_URL = 'https://auwyrcnlrzzweamthwxr.supabase.co';
const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImF1d3lyY25scnp6d2VhbXRod3hyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODQ4Mjc0NzUsImV4cCI6MjEwMDQwMzQ3NX0.7qZpKvGXw6H8I839vxm6yVRK0gG3SwzJkvgMWzucQpk';
const supabaseClient = window.supabase ? window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY) : null;

// ──────────────────────────────────────────────
// STATE
// ──────────────────────────────────────────────
const App = {
  logo: null,
  cache: {
    counts: { empeño: null, servicios: null },
    nextNum: { empeño: null, servicios: null },
    history: null,
    pdfs: {},
    clientsByDni: {},
    statsLoadedAt: 0,
  },
  empeño: {
    step: 1,
    pad: null,
    contractNum: null,
    numSaved: false,
  },
  servicios: {
    step: 1,
    pad: null,
    contractNum: null,
    numSaved: false,
    tipo: '',
    tipoLabel: '',
  },
};

// ──────────────────────────────────────────────
// SESSION TIMEOUT
// ──────────────────────────────────────────────
let inactivityTimer;
let lastActivityReset = 0;
function resetInactivityTimer(force = false) {
  const now = Date.now();
  if (!force && now - lastActivityReset < 10000) return;
  lastActivityReset = now;
  clearTimeout(inactivityTimer);
  if (sessionStorage.getItem('logged_in') === 'true') {
    inactivityTimer = setTimeout(() => {
      logout();
      showToast('Sesión cerrada por inactividad', 'error');
    }, 10 * 60 * 1000);
  }
}

['click', 'mousemove', 'keypress', 'scroll', 'touchstart'].forEach(evt => {
  document.addEventListener(evt, () => resetInactivityTimer(false), { passive: true });
});

// ──────────────────────────────────────────────
// INIT
// ──────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  setTodayDates();
  updateUILogo();

  const eDni = document.getElementById('e-dni');
  if (eDni) eDni.addEventListener('blur', () => autocompleteClient('e-dni', 'e'));
  
  const sDni = document.getElementById('s-dni');
  if (sDni) sDni.addEventListener('blur', () => autocompleteClient('s-dni', 's'));

  if (sessionStorage.getItem('logged_in') === 'true') {
    document.getElementById('app-header').style.display = 'block';
    loadLogo();
    navigate('home');
    resetInactivityTimer(true);
  } else {
    document.getElementById('app-header').style.display = 'none';
    navigate('login');
  }
});

// ──────────────────────────────────────────────
// CLIENT AUTOCOMPLETE
// ──────────────────────────────────────────────
function applyClientAutocomplete(client, formPrefix) {
  if (client.cliente_nombre) {
    const parts = client.cliente_nombre.split(' ');
    document.getElementById(`${formPrefix}-nombre`).value = parts[0] || '';
    document.getElementById(`${formPrefix}-apellido`).value = parts.slice(1).join(' ') || '';
  }
  if (client.cliente_telefono && document.getElementById(`${formPrefix}-teléfono`)) {
    document.getElementById(`${formPrefix}-teléfono`).value = client.cliente_telefono;
  }
  showToast('Cliente autocompletado', 'success');
}

async function autocompleteClient(dniId, formPrefix) {
  const dniStr = document.getElementById(dniId).value.trim();
  if (!dniStr || !supabaseClient) return;

  if (Object.prototype.hasOwnProperty.call(App.cache.clientsByDni, dniStr)) {
    const cached = App.cache.clientsByDni[dniStr];
    if (cached) applyClientAutocomplete(cached, formPrefix);
    return;
  }
  
  try {
    const { data } = await supabaseClient
      .from('contratos')
      .select('cliente_nombre, cliente_telefono')
      .eq('cliente_dni', dniStr)
      .order('created_at', { ascending: false })
      .limit(1);
      
    if (data && data.length > 0) {
      App.cache.clientsByDni[dniStr] = data[0];
      applyClientAutocomplete(data[0], formPrefix);
    } else {
      App.cache.clientsByDni[dniStr] = null;
    }
  } catch(e) {
    console.error('Error buscando cliente:', e);
  }
}

async function doLogin() {
  const u = document.getElementById('login-user').value.trim();
  const p = document.getElementById('login-pass').value.trim();
  
  if (!u || !p) {
    shakeField('login-user');
    shakeField('login-pass');
    showToast('Ingresá usuario y contraseña', 'error');
    return;
  }

  const loginBtn = document.querySelector('#view-login button.btn-primary');
  
  if (supabaseClient) {
    try {
      if (loginBtn) {
        loginBtn.disabled = true;
        loginBtn.textContent = 'Ingresando...';
      }
      const { data, error } = await supabaseClient
        .from('usuarios')
        .select('usuarios')
        .eq('usuarios', u)
        .eq('password', p)
        .single();
        
      if (error) {
        console.error('Error consultando Supabase:', error);
        shakeField('login-user');
        shakeField('login-pass');
        showToast('Usuario o contraseña incorrectos', 'error');
        return;
      }
        
      if (data) {
        sessionStorage.setItem('logged_in', 'true');
        document.getElementById('app-header').style.display = 'block';
        document.getElementById('login-user').value = '';
        document.getElementById('login-pass').value = '';
        loadLogo();
        navigate('home');
        showToast('Sesión iniciada', 'success');
        resetInactivityTimer(true);
        return;
      }
    } catch(err) {
      console.error('Error de login o usuario no encontrado:', err);
    } finally {
      if (loginBtn) {
        loginBtn.disabled = false;
        loginBtn.textContent = 'Ingresar';
      }
    }
  }

  shakeField('login-user');
  shakeField('login-pass');
  showToast('Usuario o contraseña incorrectos', 'error');
}

function logout() {
  sessionStorage.removeItem('logged_in');
  App.cache.history = null;
  App.cache.pdfs = {};
  document.getElementById('app-header').style.display = 'none';
  navigate('login');
}

function toggleMobileMenu() {
  const menu = document.getElementById('mobile-menu');
  if (menu) {
    menu.classList.toggle('active');
  }
}

// Close mobile menu if clicked outside
document.addEventListener('click', (e) => {
  const menu = document.getElementById('mobile-menu');
  const btn = document.querySelector('.mobile-only');
  if (menu && menu.classList.contains('active')) {
    if (!menu.contains(e.target) && !btn.contains(e.target)) {
      menu.classList.remove('active');
    }
  }
});

// Theme logic
function toggleTheme() {
  document.body.classList.toggle('light-theme');
  const isLight = document.body.classList.contains('light-theme');
  localStorage.setItem('theme', isLight ? 'light' : 'dark');
  if (typeof updateUILogo === 'function') updateUILogo();
}

// Apply theme on load
if (localStorage.getItem('theme') === 'light') {
  document.body.classList.add('light-theme');
}


function setTodayDates() {
  const today = new Date().toISOString().split('T')[0];
  ['e-fecha', 's-fecha'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.value = today;
  });
}

// ──────────────────────────────────────────────
// NAVIGATION
// ──────────────────────────────────────────────
async function navigate(view) {
  // Hide all views
  document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
  document.getElementById(`view-${view}`).classList.add('active');
  window.scrollTo(0, 0);

  if (view === 'login') {
    document.getElementById('app-header').style.display = 'none';
    return;
  }

  if (view === 'home') {
    // Reset sessions when returning home
    App.empeño.contractNum = null;
    App.empeño.numSaved = false;
    App.servicios.contractNum = null;
    App.servicios.numSaved = false;
    refreshDashboardData();
    return;
  }
  
  if (view === 'historial') {
    loadHistory();
    return;
  }

  if (view === 'empeño') {
    App.empeño.numSaved = false;
    App.empeño.savingPromise = null;
    App.empeño.step = 1;
    // Reset form steps immediately before async call
    showStep('empeño', 1);
    updateProgress('empeño', 1);
    document.getElementById('empeño-success').style.display = 'none';
    resetForm('empeño');
    // Show cached contract number immediately and sync in background
    const cachedNum = App.cache.nextNum.empeño || (parseInt(localStorage.getItem('empeño_num') || '0', 10) + 1);
    App.empeño.contractNum = cachedNum;
    document.getElementById('empeño-num-tag').textContent = '#' + padNum(cachedNum, 3);
    getNextNum('empeño').then(freshNum => {
      if (!App.empeño.numSaved && document.getElementById('view-empeño').classList.contains('active')) {
        App.empeño.contractNum = freshNum;
        App.cache.nextNum.empeño = freshNum;
        document.getElementById('empeño-num-tag').textContent = '#' + padNum(freshNum, 3);
      }
    });
  }

  if (view === 'servicios') {
    App.servicios.numSaved = false;
    App.servicios.savingPromise = null;
    App.servicios.step = 1;
    showStep('servicios', 1);
    updateProgress('servicios', 1);
    document.getElementById('servicios-success').style.display = 'none';
    // Reset tipo
    App.servicios.tipo = '';
    App.servicios.tipoLabel = '';
    document.querySelectorAll('.stype-card').forEach(c => c.classList.remove('selected'));
    document.getElementById('s-tipo').value = '';
    document.getElementById('s-tipo-label').value = '';
    resetForm('servicios');
    // Show cached contract number immediately and sync in background
    const cachedNum = App.cache.nextNum.servicios || (parseInt(localStorage.getItem('servicios_num') || '0', 10) + 1);
    App.servicios.contractNum = cachedNum;
    document.getElementById('servicios-num-tag').textContent = '#' + padNum(cachedNum, 3);
    getNextNum('servicios').then(freshNum => {
      if (!App.servicios.numSaved && document.getElementById('view-servicios').classList.contains('active')) {
        App.servicios.contractNum = freshNum;
        App.cache.nextNum.servicios = freshNum;
        document.getElementById('servicios-num-tag').textContent = '#' + padNum(freshNum, 3);
      }
    });
  }
}

function resetForm(type) {
  const btn = document.querySelector(`button[onclick="confirmContract('${type}')"]`);
  if (btn) {
    btn.disabled = false;
    btn.textContent = '💾 Guardar y Confirmar Contrato';
  }
  if (type === 'empeño') {
    const ids = ['e-nombre','e-apellido','e-dni','e-teléfono','e-dirección',
                 'e-artículo','e-marca','e-modelo','e-color','e-valor',
                 'e-monto','e-tasa','e-plazo','e-obs'];
    ids.forEach(id => { const el = document.getElementById(id); if (el) el.value = ''; });
    const estado = document.getElementById('e-estado');
    if (estado) estado.value = '';
    const periodo = document.getElementById('e-periodo');
    if (periodo) periodo.value = 'mensual';
    document.getElementById('e-venc-display').textContent = '—';
    document.getElementById('e-total-display').textContent = '$ —';
    setTodayDates();
  }
  if (type === 'servicios') {
    const ids = ['s-nombre','s-apellido','s-dni','s-teléfono','s-email','s-dirección',
                 's-descripcion','s-entregables','s-precio','s-seña','s-plazo',
                 's-garantía','s-condiciones'];
    ids.forEach(id => { const el = document.getElementById(id); if (el) el.value = ''; });
    const fp = document.getElementById('s-forma-pago');
    if (fp) fp.value = '';
    const fe = document.getElementById('s-fecha-entrega');
    if (fe) fe.value = '';
    setTodayDates();
  }
}

function nextStep(type, current) {
  if (!validateStep(type, current)) return;

  const next = current + 1;
  const maxStep = 4;
  if (next > maxStep) return;

  showStep(type, next);
  updateProgress(type, next);

  if (type === 'empeño') App.empeño.step = next;
  if (type === 'servicios') App.servicios.step = next;

  // Init signature pad when reaching step 4
  if (next === 4) {
    setTimeout(() => {
      initSignaturePad(type);
      updatePreview(type);
    }, 100);
  }

  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function prevStep(type, current) {
  const prev = current - 1;
  if (prev < 1) return;

  showStep(type, prev);
  updateProgress(type, prev);
  if (type === 'empeño') App.empeño.step = prev;
  if (type === 'servicios') App.servicios.step = prev;

  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function showStep(type, step) {
  const prefix = type === 'empeño' ? 'e' : 's';
  for (let i = 1; i <= 4; i++) {
    const el = document.getElementById(`${prefix}step-${i}`);
    if (el) el.classList.toggle('active', i === step);
  }
}

function updateProgress(type, activeStep) {
  const prefix = type === 'empeño' ? 'e' : 's';
  for (let i = 1; i <= 4; i++) {
    const stepEl = document.getElementById(`prog-${prefix}-${i}`);
    if (stepEl) {
      stepEl.classList.toggle('active', i === activeStep);
      stepEl.classList.toggle('done', i < activeStep);
    }
    if (i < 4) {
      const lineEl = document.getElementById(`pline-${prefix}-${i}`);
      if (lineEl) lineEl.classList.toggle('active', i < activeStep);
    }
  }
}

// ──────────────────────────────────────────────
// VALIDATION
// ──────────────────────────────────────────────
function validateStep(type, step) {
  if (type === 'empeño') {
    if (step === 1) {
      if (!val('e-nombre'))    { shakeField('e-nombre');   showToast('Ingresá el nombre del cliente', 'error'); return false; }
      if (!val('e-apellido'))  { shakeField('e-apellido'); showToast('Ingresá el apellido del cliente', 'error'); return false; }
      if (!val('e-dni'))       { shakeField('e-dni');      showToast('Ingresá el DNI del cliente', 'error'); return false; }
      if (!val('e-dirección')) { shakeField('e-dirección');showToast('Ingresá el domicilio del cliente', 'error'); return false; }
      if (!val('e-fecha'))     { shakeField('e-fecha');    showToast('Seleccioná la fecha del contrato', 'error'); return false; }
    }
    if (step === 2) {
      if (!val('e-artículo'))  { shakeField('e-artículo'); showToast('Describí el artículo en empeño', 'error'); return false; }
      if (!val('e-estado'))    { shakeField('e-estado');   showToast('Seleccioná el estado del artículo', 'error'); return false; }
      if (!val('e-valor'))     { shakeField('e-valor');    showToast('Ingresá el valor estimado del artículo', 'error'); return false; }
    }
    if (step === 3) {
      if (!val('e-monto'))     { shakeField('e-monto');    showToast('Ingresá el monto del préstamo', 'error'); return false; }
      if (!val('e-tasa'))      { shakeField('e-tasa');     showToast('Ingresá la tasa de interés', 'error'); return false; }
      if (!val('e-plazo'))     { shakeField('e-plazo');    showToast('Ingresá el plazo en días', 'error'); return false; }
    }
  }

  if (type === 'servicios') {
    if (step === 1) {
      if (!val('s-nombre'))    { shakeField('s-nombre');   showToast('Ingresá el nombre del cliente', 'error'); return false; }
      if (!val('s-apellido'))  { shakeField('s-apellido'); showToast('Ingresá el apellido del cliente', 'error'); return false; }
      if (!val('s-dni'))       { shakeField('s-dni');      showToast('Ingresá el DNI/CUIT del cliente', 'error'); return false; }
      if (!val('s-fecha'))     { shakeField('s-fecha');    showToast('Seleccioná la fecha del contrato', 'error'); return false; }
    }
    if (step === 2) {
      if (!App.servicios.tipo) { showToast('Seleccioná el tipo de servicio', 'error'); return false; }
      if (!val('s-descripcion'))  { shakeField('s-descripcion'); showToast('Describí el servicio a prestar', 'error'); return false; }
    }
    if (step === 3) {
      if (!val('s-precio'))    { shakeField('s-precio');   showToast('Ingresá el precio total del servicio', 'error'); return false; }
      if (!val('s-forma-pago')){ shakeField('s-forma-pago');showToast('Seleccioná la forma de pago', 'error'); return false; }
    }
  }

  return true;
}

function val(id) {
  const el = document.getElementById(id);
  return el && el.value.trim() !== '';
}

function shakeField(id) {
  const el = document.getElementById(id);
  if (!el) return;
  el.style.animation = 'none';
  el.style.borderColor = 'var(--c-danger)';
  el.style.boxShadow = '0 0 0 3px rgba(239,68,68,0.2)';
  setTimeout(() => {
    el.style.borderColor = '';
    el.style.boxShadow = '';
  }, 2000);
}

// ──────────────────────────────────────────────
// FORM LOGIC
// ──────────────────────────────────────────────
function recalcularEmpeño() {
  const monto = parseFloat(document.getElementById('e-monto').value) || 0;
  const tasa  = parseFloat(document.getElementById('e-tasa').value) || 0;
  const plazo = parseInt(document.getElementById('e-plazo').value) || 0;

  // Calculate vencimiento
  if (plazo > 0 && val('e-fecha')) {
    const fechaBase = new Date(document.getElementById('e-fecha').value + 'T12:00:00');
    const venc = new Date(fechaBase);
    venc.setDate(venc.getDate() + plazo);
    document.getElementById('e-venc-display').textContent = formatDate(venc.toISOString().split('T')[0]);
  } else {
    document.getElementById('e-venc-display').textContent = '—';
  }

  // Calculate total
  if (monto > 0 && tasa > 0) {
    const interés = monto * (tasa / 100);
    const total = monto + interés;
    document.getElementById('e-total-display').textContent = formatCurrency(total);
  } else if (monto > 0) {
    document.getElementById('e-total-display').textContent = formatCurrency(monto);
  } else {
    document.getElementById('e-total-display').textContent = '$ —';
  }
}

function selectServiceType(id, label) {
  App.servicios.tipo = id;
  App.servicios.tipoLabel = label;
  document.getElementById('s-tipo').value = id;
  document.getElementById('s-tipo-label').value = label;
  document.querySelectorAll('.stype-card').forEach(c => c.classList.remove('selected'));
  document.getElementById(`stype-${id}`).classList.add('selected');
}

// ──────────────────────────────────────────────
// SIGNATURE PAD
// ──────────────────────────────────────────────
function initSignaturePad(type) {
  const canvasId = `sig-${type}`;
  const canvas = document.getElementById(canvasId);
  if (!canvas) return;

  const ratio = Math.min(Math.max(window.devicePixelRatio || 1, 1), 2);
  canvas.width  = canvas.offsetWidth  * ratio;
  canvas.height = canvas.offsetHeight * ratio;
  const ctx = canvas.getContext('2d');
  ctx.scale(ratio, ratio);

  const pad = new SignaturePad(canvas, {
    backgroundColor: 'rgba(255,255,255,0)',
    penColor: '#1a1a2e',
    minWidth: 1.5,
    maxWidth: 3.5,
  });

  if (type === 'empeño')   App.empeño.pad = pad;
  if (type === 'servicios') App.servicios.pad = pad;
}

function clearSignature(type) {
  const pad = type === 'empeño' ? App.empeño.pad : App.servicios.pad;
  if (pad) pad.clear();
}

// ──────────────────────────────────────────────
// PREVIEW
// ──────────────────────────────────────────────
function updatePreview(type) {
  if (type === 'empeño') {
    const monto = parseFloat(document.getElementById('e-monto').value) || 0;
    const tasa  = parseFloat(document.getElementById('e-tasa').value) || 0;
    const total = monto + monto * (tasa / 100);
    const plazo = parseInt(document.getElementById('e-plazo').value) || 0;

    let vencStr = '—';
    if (plazo > 0 && val('e-fecha')) {
      const base = new Date(document.getElementById('e-fecha').value + 'T12:00:00');
      base.setDate(base.getDate() + plazo);
      vencStr = formatDate(base.toISOString().split('T')[0]);
    }

    const items = [
      { l: 'Cliente', v: `${g('e-nombre')} ${g('e-apellido')}` },
      { l: 'DNI', v: g('e-dni') },
      { l: 'Artículo', v: g('e-artículo'), full: true },
      { l: 'Marca / Modelo', v: `${g('e-marca')} ${g('e-modelo')}`.trim() || '—' },
      { l: 'Estado', v: g('e-estado') || '—' },
      { l: 'Valor estimado', v: g('e-valor') ? formatCurrency(g('e-valor')) : '—' },
      { l: 'Monto del préstamo', v: formatCurrency(monto), highlight: true },
      { l: 'Interés', v: `${g('e-tasa')}% ${g('e-periodo') || 'mensual'}` },
      { l: 'Plazo', v: plazo ? `${plazo} días` : '—' },
      { l: 'Vencimiento', v: vencStr },
      { l: 'Total a devolver', v: formatCurrency(total), highlight: true },
    ];

    renderPreview('empeño-preview-content', items);
  }

  if (type === 'servicios') {
    const precio = parseFloat(document.getElementById('s-precio').value) || 0;
    const seña   = parseFloat(document.getElementById('s-seña').value) || 0;

    const items = [
      { l: 'Cliente', v: `${g('s-nombre')} ${g('s-apellido')}` },
      { l: 'DNI / CUIT', v: g('s-dni') },
      { l: 'Tipo de servicio', v: App.servicios.tipoLabel || '—' },
      { l: 'Descripción', v: g('s-descripcion'), full: true },
      { l: 'Precio total', v: formatCurrency(precio), highlight: true },
      { l: 'Anticipo / Seña', v: seña > 0 ? formatCurrency(seña) : '—' },
      { l: 'Forma de pago', v: g('s-forma-pago') || '—' },
      { l: 'Plazo de entrega', v: g('s-plazo') || '—' },
      { l: 'Garantía', v: g('s-garantía') || '—' },
    ];

    renderPreview('servicios-preview-content', items);
  }
}

function renderPreview(containerId, items) {
  const container = document.getElementById(containerId);
  container.innerHTML = items.map(item => `
    <div class="prev-item${item.full ? ' full' : ''}">
      <div class="prev-lbl">${item.l}</div>
      <div class="prev-val${item.highlight ? ' highlight' : ''}">${item.v || '—'}</div>
    </div>
  `).join('');
}

function g(id) {
  const el = document.getElementById(id);
  return el ? el.value.trim() : '';
}

// ──────────────────────────────────────────────
// NUMBER UTILITIES
// ──────────────────────────────────────────────
async function getNextNum(type) {
  if (!supabaseClient) return parseInt(localStorage.getItem(`${type}_num`) || '0') + 1;
  try {
    const { data, error } = await supabaseClient
      .from('contratos')
      .select('num_contrato')
      .eq('tipo', type)
      .order('created_at', { ascending: false })
      .limit(1);
    if (!error && data && data.length > 0) {
      const match = data[0].num_contrato.match(/\d+/);
      if (match) return parseInt(match[0]) + 1;
    }
  } catch(e) { console.error('Error getting next num', e); }
  // Fallback
  return parseInt(localStorage.getItem(`${type}_num`) || '0') + 1;
}

function saveNum(type, num) {
  localStorage.setItem(`${type}_num`, num);
}

function padNum(num, len) {
  return String(num).padStart(len, '0');
}

function formatCurrency(n) {
  const num = parseFloat(n) || 0;
  return '$ ' + num.toLocaleString('es-AR', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
}

function formatDate(dateStr) {
  if (!dateStr) return '—';
  const months = ['enero','febrero','marzo','abril','mayo','junio',
                  'julio','agosto','septiembre','octubre','noviembre','diciembre'];
  const d = new Date(dateStr + 'T12:00:00');
  return `${d.getDate()} de ${months[d.getMonth()]} de ${d.getFullYear()}`;
}

function numberToWords(n) {
  n = Math.floor(Math.abs(parseFloat(n) || 0));
  if (n === 0) return 'cero';

  const ones = ['','uno','dos','tres','cuatro','cinco','seis','siete','ocho','nueve',
    'diez','once','doce','trece','catorce','quince','dieciseis','diecisiete','dieciocho','diecinueve'];
  const tens  = ['','','veinte','treinta','cuarenta','cincuenta','sesenta','setenta','ochenta','noventa'];
  const hunds = ['','ciento','doscientos','trescientos','cuatrocientos','quinientos',
                 'seiscientos','setecientos','ochocientos','novecientos'];

  let r = '';

  if (n >= 1000000) {
    const m = Math.floor(n / 1000000);
    r += (m === 1 ? 'un millon' : numberToWords(m) + ' millones') + ' ';
    n %= 1000000;
  }
  if (n >= 1000) {
    const t = Math.floor(n / 1000);
    r += (t === 1 ? 'mil' : numberToWords(t) + ' mil') + ' ';
    n %= 1000;
  }
  if (n >= 100) {
    if (n === 100) r += 'cien ';
    else r += hunds[Math.floor(n / 100)] + ' ';
    n %= 100;
  }
  if (n >= 20) {
    r += tens[Math.floor(n / 10)];
    if (n % 10 !== 0) r += ' y ' + ones[n % 10];
    r += ' ';
  } else if (n > 0) {
    r += ones[n] + ' ';
  }

  return r.trim().toUpperCase();
}

// ──────────────────────────────────────────────
// STATS & BADGES
// ──────────────────────────────────────────────
function renderDashboardFromCache() {
  const en = App.cache.counts.empeño ?? parseInt(localStorage.getItem('stat_empeño') || localStorage.getItem('empeño_num') || '0', 10);
  const sn = App.cache.counts.servicios ?? parseInt(localStorage.getItem('stat_servicios') || localStorage.getItem('servicios_num') || '0', 10);
  const nextE = App.cache.nextNum.empeño ?? (parseInt(localStorage.getItem('empeño_num') || '0', 10) + 1);
  const nextS = App.cache.nextNum.servicios ?? (parseInt(localStorage.getItem('servicios_num') || '0', 10) + 1);

  const statE = document.getElementById('stat-empeño');
  const statS = document.getElementById('stat-servicios');
  const statT = document.getElementById('stat-total');
  const badgeE = document.getElementById('badge-empeño');
  const badgeS = document.getElementById('badge-servicios');
  const cfgE = document.getElementById('cfg-empeño-cnt');
  const cfgS = document.getElementById('cfg-servicios-cnt');

  if (statE) statE.textContent = en;
  if (statS) statS.textContent = sn;
  if (statT) statT.textContent = en + sn;
  if (badgeE) badgeE.textContent = '#' + padNum(nextE, 3);
  if (badgeS) badgeS.textContent = '#' + padNum(nextS, 3);
  if (cfgE) cfgE.textContent = en;
  if (cfgS) cfgS.textContent = sn;
}

let dashboardRefreshPromise = null;
async function refreshDashboardData(force = false) {
  renderDashboardFromCache();
  if (!supabaseClient) return;

  const now = Date.now();
  if (!force && App.cache.statsLoadedAt && (now - App.cache.statsLoadedAt) < 15000) {
    return;
  }
  if (dashboardRefreshPromise) return await dashboardRefreshPromise;

  dashboardRefreshPromise = (async () => {
    try {
      const [resCountE, resCountS, resLastE, resLastS] = await Promise.all([
        supabaseClient.from('contratos').select('id', { count: 'exact', head: true }).eq('tipo', 'empeño'),
        supabaseClient.from('contratos').select('id', { count: 'exact', head: true }).eq('tipo', 'servicios'),
        supabaseClient.from('contratos').select('num_contrato').eq('tipo', 'empeño').order('created_at', { ascending: false }).limit(1),
        supabaseClient.from('contratos').select('num_contrato').eq('tipo', 'servicios').order('created_at', { ascending: false }).limit(1),
      ]);

      if (!resCountE.error && typeof resCountE.count === 'number') {
        App.cache.counts.empeño = resCountE.count;
        localStorage.setItem('stat_empeño', String(resCountE.count));
      }
      if (!resCountS.error && typeof resCountS.count === 'number') {
        App.cache.counts.servicios = resCountS.count;
        localStorage.setItem('stat_servicios', String(resCountS.count));
      }

      const parseNext = (res, type) => {
        if (!res.error && res.data && res.data.length > 0 && res.data[0].num_contrato) {
          const match = res.data[0].num_contrato.match(/\d+/);
          if (match) return parseInt(match[0], 10) + 1;
        }
        return parseInt(localStorage.getItem(`${type}_num`) || '0', 10) + 1;
      };

      App.cache.nextNum.empeño = parseNext(resLastE, 'empeño');
      App.cache.nextNum.servicios = parseNext(resLastS, 'servicios');
      localStorage.setItem('empeño_num', String(App.cache.nextNum.empeño - 1));
      localStorage.setItem('servicios_num', String(App.cache.nextNum.servicios - 1));
      App.cache.statsLoadedAt = Date.now();

      renderDashboardFromCache();
    } catch (e) {
      console.error('Error actualizando estadísticas:', e);
    } finally {
      dashboardRefreshPromise = null;
    }
  })();

  return await dashboardRefreshPromise;
}

function updateStats() { return refreshDashboardData(); }
function updateBadges() { return refreshDashboardData(); }

// ──────────────────────────────────────────────
// LOGO MANAGEMENT
// ──────────────────────────────────────────────
async function loadLogo() {
  updateUILogo();
  const saved = localStorage.getItem('genesis_logo');
  if (saved) {
    App.logo = saved;
    return;
  }
  if (supabaseClient) {
    try {
      const { data } = await supabaseClient.from('configuracion').select('valor').eq('clave', 'genesis_logo').single();
      if (data && data.valor) {
        App.logo = data.valor;
        try { localStorage.setItem('genesis_logo', data.valor); } catch (_) {}
      }
    } catch(e) { console.error('Error fetching logo', e); }
  }
}

function updateUILogo() {
  const isLight = document.body.classList.contains('light-theme');
  const uiLogoSrc = isLight ? 'assets/logo-light.png' : 'assets/logo-dark.png';
  
  const ids = ['home-logo', 'login-logo'];
  ids.forEach(id => {
    const el = document.getElementById(id);
    if (el) {
      el.src = uiLogoSrc;
      el.style.display = '';
    }
  });
}

function applyLogoToUI(base64) {
  App.logo = base64;
  updateUILogo();
}

// ──────────────────────────────────────────────
// SETTINGS MODAL
// ──────────────────────────────────────────────
function openSettings() {
  renderDashboardFromCache();
  document.getElementById('modal-settings').style.display = 'flex';
  refreshDashboardData();
}

function closeSettings(event) {
  if (event && event.target !== document.getElementById('modal-settings')) return;
  document.getElementById('modal-settings').style.display = 'none';
  // Close on overlay click
  if (!event) document.getElementById('modal-settings').style.display = 'none';
}

// Called from modal close button
document.addEventListener('click', (e) => {
  const modal = document.getElementById('modal-settings');
  if (modal && e.target === modal) modal.style.display = 'none';
});

function resetCounters() {
  if (!confirm('¿Reiniciar la numeración al #001? Esta acción no borra los contratos existentes.')) return;
  localStorage.setItem('empeño_num', '0');
  localStorage.setItem('servicios_num', '0');
  App.cache.nextNum = { empeño: 1, servicios: 1 };
  renderDashboardFromCache();
  document.getElementById('cfg-empeño-cnt').textContent = '0';
  document.getElementById('cfg-servicios-cnt').textContent = '0';
  showToast('Numeración reiniciada al #001 ✓', 'success');
}

// ──────────────────────────────────────────────
// NEW CONTRACT
// ──────────────────────────────────────────────
function startNewContract(type) {
  navigate(type);
}

// ──────────────────────────────────────────────
// PDF GENERATION — EMPEÑO
// ──────────────────────────────────────────────
function generatePDF(type, copyType) {
  if (type === 'empeño')   generateEmpeñoPDF(copyType);
  if (type === 'servicios') generateServiciosPDF(copyType);
}

function createEmpeñoDoc(isCliente) {
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ orientation: 'p', unit: 'mm', format: 'a4', compress: true });

  const num    = padNum(App.empeño.contractNum, 4);
  const nombre = `${g('e-nombre')} ${g('e-apellido')}`;
  const dni    = g('e-dni');
  const tel    = g('e-teléfono');
  const dir    = g('e-dirección');
  const fecha  = g('e-fecha');
  const art    = g('e-artículo');
  const marca  = g('e-marca');
  const modelo = g('e-modelo');
  const color  = g('e-color');
  const estado = g('e-estado');
  const valor  = parseFloat(g('e-valor')) || 0;
  const monto  = parseFloat(g('e-monto')) || 0;
  const tasa   = parseFloat(g('e-tasa')) || 0;
  const periodo = g('e-periodo') || 'mensual';
  const plazo  = parseInt(g('e-plazo')) || 0;
  const obs    = g('e-obs');
  const interés = monto * (tasa / 100);
  const total  = monto + interés;

  let vencStr = '—';
  if (plazo > 0 && fecha) {
    const base = new Date(fecha + 'T12:00:00');
    base.setDate(base.getDate() + plazo);
    vencStr = formatDate(base.toISOString().split('T')[0]);
  }

  let sigData = null;
  if (App.empeño.pad && !App.empeño.pad.isEmpty()) {
    sigData = App.empeño.pad.toDataURL('image/png');
  }

  const PW = 210, PH = 297, M = 18, CW = PW - M * 2;
  let y = M;

  const GOLDEN = [212, 175, 55];
  const DARK   = [20, 20, 35];
  const GRAY   = [90, 90, 110];
  const LGRAY  = [180, 180, 195];

  function checkPage(needed = 20) {
    if (y + needed > PH - 20) { doc.addPage(); y = M; addFooter(); }
  }
  function line(x1, y1, x2, y2, color, w) {
    doc.setDrawColor(...(color || LGRAY));
    doc.setLineWidth(w || 0.3);
    doc.line(x1, y1, x2, y2);
  }
  function addFooter() {
    doc.setFontSize(8); doc.setFont('helvetica', 'normal');
    doc.setTextColor(...LGRAY);
    doc.text(`Contrato de Empeño N° ${num} — Genesis Informatica — Corrientes Capital, Argentina`, PW / 2, PH - 8, { align: 'center' });
    line(M, PH - 12, PW - M, PH - 12);
  }

  // ─── HEADER ───
  if (App.logo) { try { doc.addImage(App.logo, 'PNG', M, y, 36, 18, '', 'FAST'); } catch(e) {} }
  doc.setFont('helvetica', 'bold'); doc.setFontSize(13); doc.setTextColor(...GOLDEN);
  doc.text('Genesis Informatica', PW - M, y + 6, { align: 'right' });
  doc.setFontSize(8.5); doc.setFont('helvetica', 'normal'); doc.setTextColor(...GRAY);
  doc.text('Tobias Ezequiel Obregón', PW - M, y + 11, { align: 'right' });
  doc.text('CUIT: 20-43534626-0', PW - M, y + 15.5, { align: 'right' });
  doc.text('Corrientes Capital, Argentina', PW - M, y + 20, { align: 'right' });
  y += 26;
  doc.setFillColor(...GOLDEN); doc.rect(M, y, CW, 0.8, 'F'); y += 5;

  const badgeColor = isCliente ? [34, 197, 94] : [59, 130, 246];
  const badgeText  = isCliente ? 'ORIGINAL' : 'COPIA';
  doc.setFillColor(...badgeColor); doc.roundedRect(M, y, 58, 8, 2, 2, 'F');
  doc.setTextColor(255, 255, 255); doc.setFontSize(8); doc.setFont('helvetica', 'bold');
  doc.text(badgeText, M + 29, y + 5.3, { align: 'center' });
  doc.setTextColor(...GRAY); doc.setFont('helvetica', 'normal'); doc.setFontSize(9);
  doc.text(`N° ${num}`, PW - M, y + 5.3, { align: 'right' });
  y += 14;

  doc.setFont('helvetica', 'bold'); doc.setFontSize(16); doc.setTextColor(...DARK);
  doc.text(`CONTRATO DE EMPEÑO N° ${num}`, PW / 2, y, { align: 'center' });
  y += 8; line(M, y, PW - M, y); y += 6;

  // ─── INTRO ───
  doc.setFontSize(10); doc.setFont('helvetica', 'normal'); doc.setTextColor(...DARK);
  const intro = `En la ciudad de Corrientes Capital, Provincia de Corrientes, República Argentina, el día ${formatDate(fecha)}, entre:`;
  const introLines = doc.splitTextToSize(intro, CW);
  doc.text(introLines, M, y); y += introLines.length * 5 + 3;

  doc.setFont('helvetica', 'bold'); doc.setFontSize(9.5); doc.setTextColor(...GOLDEN);
  doc.text('PRESTAMISTA:', M, y);
  doc.setFont('helvetica', 'normal'); doc.setTextColor(...DARK);
  const prestLines = doc.splitTextToSize(
    `Genesis Informatica, representada por Tobias Ezequiel Obregón, CUIT N° 20-43534626-0, con domicilio en Corrientes Capital, Argentina; en adelante "EL PRESTAMISTA";`,
    CW - 4
  );
  y += 5; doc.text(prestLines, M + 4, y); y += prestLines.length * 5 + 4;

  doc.setFont('helvetica', 'bold'); doc.setFontSize(9.5); doc.setTextColor(...GOLDEN);
  doc.text('DEUDOR / EMPEÑANTE:', M, y);
  doc.setFont('helvetica', 'normal'); doc.setTextColor(...DARK);
  let clientDesc = `${nombre}, DNI N° ${dni}`;
  if (dir) clientDesc += `, domiciliado/a en ${dir}`;
  if (tel) clientDesc += `, teléfono: ${tel}`;
  clientDesc += `; en adelante "EL CLIENTE";`;
  const clientLines = doc.splitTextToSize(clientDesc, CW - 4);
  y += 5; doc.text(clientLines, M + 4, y); y += clientLines.length * 5 + 4;

  const acuLines = doc.splitTextToSize(`Se conviene el presente CONTRATO DE EMPEÑO sujeto a las siguientes cláusulas:`, CW);
  doc.text(acuLines, M, y); y += acuLines.length * 5 + 5;

  // ─── CLAUSES ───
  function addClause(number, title, content) {
    checkPage(30);
    doc.setFont('helvetica', 'bold'); doc.setFontSize(9.5); doc.setTextColor(...GOLDEN);
    doc.text(`CLÁUSULA ${number} — ${title}`, M, y); y += 5;
    doc.setFont('helvetica', 'normal'); doc.setTextColor(...DARK);
    const lines = doc.splitTextToSize(content, CW - 2);
    doc.text(lines, M + 2, y); y += lines.length * 5 + 4;
    line(M, y, PW - M, y, LGRAY, 0.2); y += 6;
  }

  addClause('PRIMERA', 'OBJETO DEL EMPEÑO',
    `EL CLIENTE entrega en empeño al PRESTAMISTA el siguiente artículo:\n\n` +
    `${art}` +
    (marca || modelo ? `\nMarca/Modelo: ${[marca, modelo].filter(Boolean).join(' / ')}` : '') +
    (color ? `\nColor/Características: ${color}` : '') +
    `\nEstado: ${estado}\nValor estimado: ${formatCurrency(valor)}`
  );

  addClause('SEGUNDA', 'CONDICIONES DEL PRÉSTAMO',
    `EL PRESTAMISTA entrega en préstamo la suma de PESOS ${numberToWords(monto)} (${formatCurrency(monto)}). ` +
    `Se acuerda una tasa de interés del ${tasa}% ${periodo}. ` +
    `Plazo acordado: ${plazo} días. Fecha de vencimiento: ${vencStr}. ` +
    `Total a devolver: PESOS ${numberToWords(total)} (${formatCurrency(total)}).`
  );

  addClause('TERCERA', 'RESCATE DEL ARTÍCULO',
    `EL CLIENTE podrá rescatar el artículo empeñado abonando la totalidad del capital más los intereses antes del vencimiento. ` +
    `Vencido el plazo sin que EL CLIENTE haya efectuado el rescate, EL PRESTAMISTA queda facultado para disponer libremente del artículo en empeño.`
  );

  addClause('CUARTA', 'RESPONSABILIDAD Y CUSTODIA',
    `EL PRESTAMISTA se compromete a custodiar el artículo con la debida diligencia durante la vigencia del contrato. ` +
    `EL CLIENTE declara ser el legítimo propietario del artículo entregado en empeño y que el mismo no posee gravámenes ni restricciones legales.`
  );

  addClause('QUINTA', 'JURISDICCIÓN Y CONDICIONES ADICIONALES',
    `En caso de discrepancias, las partes se someten a la jurisdicción de los Tribunales Ordinarios de Corrientes Capital, Argentina.` +
    (obs ? `\n\nOBSERVACIONES: ${obs}` : '')
  );

  // ─── CONFORMIDAD ───
  checkPage(15);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5); doc.setTextColor(...DARK);
  const conformLines = doc.splitTextToSize(
    `CONFORMIDAD: En prueba de conformidad, se firman dos (2) ejemplares en la ciudad de Corrientes Capital, el día ${formatDate(fecha)}.`,
    CW
  );
  doc.text(conformLines, M, y); y += conformLines.length * 5 + 8;

  // ─── SIGNATURES ───
  checkPage(55);
  const sigBoxW = 78;
  const leftX   = M;
  const rightX  = PW - M - sigBoxW;

  doc.setFillColor(248, 248, 252); doc.rect(leftX, y, sigBoxW, 50, 'F');
  doc.setDrawColor(...LGRAY); doc.setLineWidth(0.3); doc.rect(leftX, y, sigBoxW, 50);
  doc.setFont('helvetica', 'bold'); doc.setFontSize(8.5); doc.setTextColor(...GOLDEN);
  doc.text('FIRMA DEL CLIENTE', leftX + sigBoxW / 2, y + 7, { align: 'center' });
  line(leftX + 8, y + 32, leftX + sigBoxW - 8, y + 32, LGRAY, 0.5);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.setTextColor(...DARK);
  doc.text(nombre, leftX + sigBoxW / 2, y + 37, { align: 'center' });
  doc.text(`DNI: ${dni}`, leftX + sigBoxW / 2, y + 42, { align: 'center' });
  doc.setTextColor(...GRAY); doc.text('(Firma a mano)', leftX + sigBoxW / 2, y + 47, { align: 'center' });

  doc.setFillColor(248, 248, 252); doc.rect(rightX, y, sigBoxW, 50, 'F');
  doc.setDrawColor(...LGRAY); doc.rect(rightX, y, sigBoxW, 50);
  doc.setFont('helvetica', 'bold'); doc.setFontSize(8.5); doc.setTextColor(...GOLDEN);
  doc.text('FIRMA DEL PRESTAMISTA', rightX + sigBoxW / 2, y + 7, { align: 'center' });
  if (sigData) {
    try { doc.addImage(sigData, 'PNG', rightX + 5, y + 9, sigBoxW - 10, 22, '', 'FAST'); } catch(e) {}
  }
  line(rightX + 8, y + 32, rightX + sigBoxW - 8, y + 32, LGRAY, 0.5);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.setTextColor(...DARK);
  doc.text('Tobias Ezequiel Obregón', rightX + sigBoxW / 2, y + 37, { align: 'center' });
  doc.text('CUIT: 20-43534626-0', rightX + sigBoxW / 2, y + 42, { align: 'center' });
  doc.text('Genesis Informatica', rightX + sigBoxW / 2, y + 47, { align: 'center' });

  y += 55;
  addFooter();

  return doc;
}



async function generateEmpeñoPDF(copyType) {
  const isCliente = copyType === 'cliente';
  const doc = createEmpeñoDoc(isCliente);
  const num = padNum(App.empeño.contractNum, 4);
  const apellido = g('e-apellido').replace(/\s+/g, '_') || 'SinApellido';
  const label = isCliente ? 'CLIENTE' : 'NEGOCIO';
  
  savePDF(doc, `Empeño_${num}_${apellido}_${label}.pdf`);
  showToast('¡PDF descargado!', 'success');
  await confirmContract('empeño', false);
  showSuccess('empeño');
}


// ──────────────────────────────────────────────
// PDF GENERATION — SERVICIOS
// ──────────────────────────────────────────────
function createServiciosDoc(isCliente) {
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ orientation: 'p', unit: 'mm', format: 'a4', compress: true });

  const num    = padNum(App.servicios.contractNum, 4);
  const nombre = `${g('s-nombre')} ${g('s-apellido')}`;
  const dni    = g('s-dni');
  const tel    = g('s-teléfono');
  const email  = g('s-email');
  const dir    = g('s-dirección');
  const fecha  = g('s-fecha');
  const tipo   = App.servicios.tipoLabel || g('s-tipo-label') || 'Servicio';
  const desc   = g('s-descripcion');
  const entregables = g('s-entregables');
  const precio = parseFloat(g('s-precio')) || 0;
  const seña   = parseFloat(g('s-seña')) || 0;
  const restante = precio - seña;
  const formaPago  = g('s-forma-pago');
  const plazo  = g('s-plazo');
  const fechaEnt = g('s-fecha-entrega');
  const garantía   = g('s-garantía');
  const condiciones = g('s-condiciones');

  let sigData = null;
  if (App.servicios.pad && !App.servicios.pad.isEmpty()) {
    sigData = App.servicios.pad.toDataURL('image/png');
  }

  const PW = 210, PH = 297, M = 18, CW = PW - M * 2;
  let y = M;

  const GOLDEN = [212, 175, 55];
  const DARK   = [20, 20, 35];
  const GRAY   = [90, 90, 110];
  const LGRAY  = [180, 180, 195];

  function checkPage(needed = 20) {
    if (y + needed > PH - 20) {
      doc.addPage();
      y = M;
      addFooter();
    }
  }

  function line(x1, y1, x2, y2, color, w) {
    doc.setDrawColor(...(color || LGRAY));
    doc.setLineWidth(w || 0.3);
    doc.line(x1, y1, x2, y2);
  }

  function addFooter() {
    doc.setFontSize(8);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(...LGRAY);
    doc.text(`Contrato de Servicios N° ${num} — Genesis Informatica — Corrientes Capital, Argentina`, PW / 2, PH - 8, { align: 'center' });
    line(M, PH - 12, PW - M, PH - 12);
  }

  // ─── HEADER ───
  if (App.logo) {
    try { doc.addImage(App.logo, 'PNG', M, y, 36, 18, '', 'FAST'); } catch(e) {}
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(...GOLDEN);
  doc.text('Genesis Informatica', PW - M, y + 6, { align: 'right' });
  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...GRAY);
  doc.text('Tobias Ezequiel Obregón', PW - M, y + 11, { align: 'right' });
  doc.text('CUIT: 20-43534626-0', PW - M, y + 15.5, { align: 'right' });
  doc.text('Corrientes Capital, Argentina', PW - M, y + 20, { align: 'right' });

  y += 26;
  doc.setFillColor(...GOLDEN);
  doc.rect(M, y, CW, 0.8, 'F');
  y += 5;

  const badgeColor = isCliente ? [34, 197, 94] : [59, 130, 246];
  const badgeText  = isCliente ? 'ORIGINAL' : 'COPIA';
  doc.setFillColor(...badgeColor);
  doc.roundedRect(M, y, 58, 8, 2, 2, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(8);
  doc.setFont('helvetica', 'bold');
  doc.text(badgeText, M + 29, y + 5.3, { align: 'center' });

  doc.setTextColor(...GRAY);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(`N° ${num}`, PW - M, y + 5.3, { align: 'right' });
  y += 14;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(...DARK);
  doc.text(`CONTRATO DE PRESTACIÓN DE SERVICIOS N° ${num}`, PW / 2, y, { align: 'center' });
  y += 3;
  doc.setFontSize(10);
  doc.setTextColor(...GOLDEN);
  doc.text(`— ${tipo} —`, PW / 2, y + 5, { align: 'center' });
  y += 9;
  line(M, y, PW - M, y);
  y += 6;

  // ─── INTRO ───
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...DARK);
  const intro = `En la ciudad de Corrientes Capital, Provincia de Corrientes, República Argentina, el día ${formatDate(fecha)}, entre:`;
  const introLines = doc.splitTextToSize(intro, CW);
  doc.text(introLines, M, y);
  y += introLines.length * 5 + 3;

  // Prestador block
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(...GOLDEN);
  doc.text('PRESTADOR DE SERVICIOS:', M, y);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...DARK);
  const prestLines = doc.splitTextToSize(
    `Genesis Informatica, representada por Tobias Ezequiel Obregón, CUIT N° 20-43534626-0, con domicilio en Corrientes Capital, Argentina; en adelante denominado "EL PRESTADOR";`,
    CW - 4
  );
  y += 5;
  doc.text(prestLines, M + 4, y);
  y += prestLines.length * 5 + 4;



  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(...GOLDEN);
  doc.text('CLIENTE / COMITENTE:', M, y);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...DARK);
  let clientDesc = `${nombre}, DNI/CUIT N° ${dni}`;
  if (dir)   clientDesc += `, domiciliado/a en ${dir}`;
  if (tel)   clientDesc += `, teléfono: ${tel}`;
  if (email) clientDesc += `, email: ${email}`;
  clientDesc += `; en adelante denominado/a "EL CLIENTE";`;
  const clientLines = doc.splitTextToSize(clientDesc, CW - 4);
  y += 5;
  doc.text(clientLines, M + 4, y);
  y += clientLines.length * 5 + 4;

  const acuLines = doc.splitTextToSize(`Se conviene el presente CONTRATO DE PRESTACIÓN DE SERVICIOS sujeto a las siguientes cláusulas y condiciones:`, CW);
  doc.text(acuLines, M, y);
  y += acuLines.length * 5 + 5;

  // ─── CLAUSES ───
  function addClause(number, title, content) {
    checkPage(30);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(...GOLDEN);
    doc.text(`CLÁUSULA ${number} — ${title}`, M, y);
    y += 5;
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(...DARK);
    const lines = doc.splitTextToSize(content, CW - 2);
    doc.text(lines, M + 2, y);
    y += lines.length * 5 + 4;
    line(M, y, PW - M, y, LGRAY, 0.2);
    y += 6;
  }

  addClause('PRIMERA', 'OBJETO DEL CONTRATO',
    `EL PRESTADOR se obliga a prestar a EL CLIENTE el siguiente servicio de ${tipo}:\n\n` +
    `${desc}` +
    (entregables ? `\n\nALCANCE Y ENTREGABLES: ${entregables}` : '')
  );

  let precioClausa = `El precio total convenido por los servicios descriptos en la Cláusula Primera es de PESOS ${numberToWords(precio)} (${formatCurrency(precio)}).`;
  if (seña > 0) {
    precioClausa += ` El CLIENTE abona en concepto de seña o anticipo la suma de ${formatCurrency(seña)}, quedando un saldo pendiente de ${formatCurrency(restante)} a abonar según las condiciones acordadas.`;
  }
  precioClausa += ` Forma de pago: ${formaPago}.`;

  addClause('SEGUNDA', 'PRECIO Y FORMA DE PAGO', precioClausa);

  let plazoClausa = '';
  if (plazo) plazoClausa += `El plazo de entrega es de ${plazo}. `;
  if (fechaEnt) plazoClausa += `Fecha estimada de entrega: ${formatDate(fechaEnt)}. `;
  if (!plazoClausa) plazoClausa = 'El plazo de entrega sera acordado entre las partes una vez iniciados los trabajos. ';
  plazoClausa += 'El PRESTADOR se compromete a notificar con anticipación razonable cualquier demora justificada en la entrega.';
  addClause('TERCERA', 'PLAZO DE ENTREGA', plazoClausa);

  let garantClausa = garantía || 'El PRESTADOR garantiza que los servicios serán ejecutados con profesionalidad y diligencia.';
  garantClausa += ' En caso de defectos imputables al PRESTADOR, este se obliga a corregirlos sin cargo adicional dentro del periodo de garantía establecido.';
  addClause('CUARTA', 'GARANTÍA DEL SERVICIO', garantClausa);

  addClause('QUINTA', 'OBLIGACIONES DEL CLIENTE',
    `EL CLIENTE se obliga a: (a) proporcionar oportunamente toda la informacion y materiales necesarios para la ejecucion del servicio; (b) efectuar los pagos en los plazos y formas convenidas; (c) prestar colaboracion razonable cuando el servicio lo requiera. La demora del CLIENTE en el cumplimiento de estas obligaciones podra justificar una extension proporcional del plazo de entrega.`
  );

  addClause('SEXTA', 'PROPIEDAD INTELECTUAL Y CONFIDENCIALIDAD',
    `Los trabajos, disenos, codigos, materiales y demas productos generados en el marco del presente contrato serán propiedad del CLIENTE una vez recibido el pago total del precio acordado. Hasta ese momento, el PRESTADOR conserva todos los derechos sobre los mismos. Ambas partes se obligan a mantener confidencialidad sobre la informacion sensible compartida durante la ejecucion del contrato.`
  );

  addClause('SEPTIMA', 'CONDICIONES GENERALES Y JURISDICCION',
    `En caso de discrepancias no previstas en este contrato, las partes se comprometen a resolverlas de buena fe y de comun acuerdo. En caso de no llegar a un acuerdo, las partes se someten a la jurisdicción de los Tribunales Ordinarios de la ciudad de Corrientes, Argentina, renunciando a cualquier otro fuero que pudiera corresponderles.` +
    (condiciones ? `\n\nCONDICIONES ADICIONALES: ${condiciones}` : '')
  );

  // Conformidad
  checkPage(15);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(...DARK);
  const conformLines = doc.splitTextToSize(
    `CONFORMIDAD: En prueba de conformidad se firman dos (2) ejemplares de un mismo tenor y a un solo efecto, en la ciudad de Corrientes Capital, el día ${formatDate(fecha)}.`,
    CW
  );
  doc.text(conformLines, M, y);
  y += conformLines.length * 5 + 8;

  // ─── SIGNATURE SECTION ───
  checkPage(55);

  const sigBoxW = 78;
  const leftX   = M;
  const rightX  = PW - M - sigBoxW;

  // Left — Cliente
  doc.setFillColor(248, 248, 252);
  doc.rect(leftX, y, sigBoxW, 50, 'F');
  doc.setDrawColor(...LGRAY);
  doc.setLineWidth(0.3);
  doc.rect(leftX, y, sigBoxW, 50);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(...GOLDEN);
  doc.text('FIRMA DEL CLIENTE', leftX + sigBoxW / 2, y + 7, { align: 'center' });
  line(leftX + 8, y + 32, leftX + sigBoxW - 8, y + 32, LGRAY, 0.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...DARK);
  doc.text(nombre, leftX + sigBoxW / 2, y + 37, { align: 'center' });
  doc.text(`DNI/CUIT: ${dni}`, leftX + sigBoxW / 2, y + 42, { align: 'center' });
  doc.setTextColor(...GRAY);
  doc.text('(Firma a mano)', leftX + sigBoxW / 2, y + 47, { align: 'center' });

  // Right — Prestador
  doc.setFillColor(248, 248, 252);
  doc.rect(rightX, y, sigBoxW, 50, 'F');
  doc.setDrawColor(...LGRAY);
  doc.rect(rightX, y, sigBoxW, 50);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(...GOLDEN);
  doc.text('FIRMA DEL PRESTADOR', rightX + sigBoxW / 2, y + 7, { align: 'center' });

  if (sigData) {
    try { doc.addImage(sigData, 'PNG', rightX + 5, y + 9, sigBoxW - 10, 22, '', 'FAST'); } catch(e) {}
    line(rightX + 8, y + 32, rightX + sigBoxW - 8, y + 32, LGRAY, 0.5);
  } else {
    line(rightX + 8, y + 32, rightX + sigBoxW - 8, y + 32, LGRAY, 0.5);
  }

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...DARK);
  doc.text('Tobias Ezequiel Obregón', rightX + sigBoxW / 2, y + 37, { align: 'center' });
  doc.text('CUIT: 20-43534626-0', rightX + sigBoxW / 2, y + 42, { align: 'center' });
  doc.text('Genesis Informatica', rightX + sigBoxW / 2, y + 47, { align: 'center' });

  y += 55;
  addFooter();

  return doc;
}

// ──────────────────────────────────────────────
// UI HELPERS
// ──────────────────────────────────────────────
function savePDF(doc, filename) {
  const blob = doc.output('blob');
  const url  = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href     = url;
  link.download = filename;
  link.type     = 'application/pdf';
  document.body.appendChild(link);
  link.click();
  setTimeout(() => {
    if (link.parentNode) document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }, 10000);
}
function showSuccess(type) {
  document.getElementById(`${type}-success`).style.display = 'flex';
}

function showToast(msg, type) {
  const toast = document.getElementById('app-toast');
  toast.textContent = msg;
  toast.className = `toast show${type ? ' ' + type : ''}`;
  clearTimeout(toast._timer);
  toast._timer = setTimeout(() => toast.className = 'toast', 3200);
}



// (duplicate stub removed — real createServiciosDoc is defined above at line 729)



async function generateServiciosPDF(copyType) {
  const isCliente = copyType === 'cliente';
  const doc = createServiciosDoc(isCliente);
  const num = padNum(App.servicios.contractNum, 4);
  const apellido = g('s-apellido').replace(/\s+/g, '_') || 'SinApellido';
  const label = isCliente ? 'CLIENTE' : 'NEGOCIO';
  
  savePDF(doc, `Servicio_${num}_${apellido}_${label}.pdf`);
  showToast('¡PDF descargado!', 'success');
  await confirmContract('servicios', false);
  showSuccess('servicios');
}

async function confirmContract(type, showToasts = true) {
  const state = App[type];
  if (!state) return false;

  const btn = document.querySelector(`button[onclick="confirmContract('${type}')"]`);

  if (state.numSaved) {
    if (showToasts) {
      showSuccess(type);
      showToast('El contrato ya estaba guardado', 'success');
    }
    return true;
  }

  if (state.savingPromise) {
    return await state.savingPromise;
  }

  state.savingPromise = (async () => {
    try {
      if (btn) {
        btn.disabled = true;
        btn.textContent = '⏳ Guardando en la nube...';
      }
      if (!state.contractNum) {
        state.contractNum = await getNextNum(type);
      }
      if (showToasts) {
        showToast('Guardando contrato en la nube...', '');
      }

      let contractData;
      if (type === 'empeño') {
        const docC = createEmpeñoDoc(true);
        const docN = createEmpeñoDoc(false);
        const nombre = `${g('e-nombre')} ${g('e-apellido')}`;
        const art = g('e-artículo');
        const num = padNum(state.contractNum, 4);
        contractData = {
          tipo: 'empeño',
          num_contrato: `N° ${num}`,
          cliente_nombre: nombre.trim(),
          cliente_dni: g('e-dni'),
          cliente_telefono: g('e-teléfono'),
          descripcion: `${art} ${g('e-marca')} ${g('e-modelo')}`.trim(),
          monto_precio: parseFloat(g('e-monto')) || 0,
          pdf_base64: docC.output('datauristring'),
          pdf_base64_copia: docN.output('datauristring')
        };
      } else if (type === 'servicios') {
        const docC = createServiciosDoc(true);
        const docN = createServiciosDoc(false);
        const nombre = `${g('s-nombre')} ${g('s-apellido')}`;
        const num = padNum(state.contractNum, 4);
        contractData = {
          tipo: 'servicios',
          num_contrato: `N° ${num}`,
          cliente_nombre: nombre.trim(),
          cliente_dni: g('s-dni'),
          cliente_telefono: g('s-teléfono'),
          descripcion: `${App.servicios.tipoLabel} - ${g('s-descripcion')}`.substring(0, 100).trim(),
          monto_precio: parseFloat(g('s-precio')) || 0,
          pdf_base64: docC.output('datauristring'),
          pdf_base64_copia: docN.output('datauristring')
        };
      }

      const saved = await saveContractToSupabase(contractData);
      if (saved) {
        saveNum(type, state.contractNum);
        state.numSaved = true;
        App.cache.history = null;
        if (App.cache.counts[type] !== null) {
          App.cache.counts[type] += 1;
          localStorage.setItem(`stat_${type}`, String(App.cache.counts[type]));
        }
        App.cache.nextNum[type] = state.contractNum + 1;
        App.cache.statsLoadedAt = Date.now();
        if (contractData.cliente_dni) {
          App.cache.clientsByDni[contractData.cliente_dni] = {
            cliente_nombre: contractData.cliente_nombre,
            cliente_telefono: contractData.cliente_telefono,
          };
        }
        renderDashboardFromCache();
        if (btn) {
          btn.disabled = false;
          btn.textContent = '✅ Contrato Guardado';
        }
        showSuccess(type);
        showToast('¡Contrato guardado exitosamente!', 'success');
        return true;
      } else {
        if (btn) {
          btn.disabled = false;
          btn.textContent = '💾 Guardar y Confirmar Contrato';
        }
        showToast('Error al guardar el contrato en la nube', 'error');
        return false;
      }
    } catch (err) {
      console.error('Error confirmando contrato:', err);
      if (btn) {
        btn.disabled = false;
        btn.textContent = '💾 Guardar y Confirmar Contrato';
      }
      showToast('Error al guardar el contrato', 'error');
      return false;
    } finally {
      state.savingPromise = null;
    }
  })();

  return await state.savingPromise;
}


// ─── SUPABASE & HISTORIAL ────────────────────────────────────

async function saveContractToSupabase(contractData) {
  if (!supabaseClient) return false;
  contractData.estado_pago = 'pendiente';
  try {
    const { data, error } = await supabaseClient.from('contratos').insert([contractData]).select('id');
    if (error || !data || data.length === 0) {
      console.error('Error guardando en Supabase:', error);
      return false;
    }
    return true;
  } catch (err) {
    console.error('Excepción guardando historial:', err);
    return false;
  }
}

function downloadDataUriAsPDF(dataUri, filename) {
  if (!dataUri) {
    showToast('PDF no disponible', 'error');
    return;
  }
  try {
    const parts = dataUri.split(',');
    const base64 = (parts.length > 1 ? parts[1] : parts[0]).replace(/\s/g, '');
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    const blob = new Blob([bytes], { type: 'application/pdf' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.type = 'application/pdf';
    document.body.appendChild(link);
    link.click();
    setTimeout(() => {
      if (link.parentNode) document.body.removeChild(link);
      URL.revokeObjectURL(url);
    }, 10000);
  } catch (e) {
    console.error('Fallback descarga directa PDF:', e);
    const link = document.createElement('a');
    link.href = dataUri;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }
}

window.downloadPDFFromDB = async function(id, tipoCopia, numContrato, clienteNombre) {
  if (!supabaseClient) return;

  const label = tipoCopia === 'cliente' ? 'CLIENTE' : 'NEGOCIO';
  const filename = `Contrato_${numContrato}_${clienteNombre}_${label}.pdf`;
  const cacheKey = `${id}_${tipoCopia}`;

  if (App.cache.pdfs[cacheKey]) {
    downloadDataUriAsPDF(App.cache.pdfs[cacheKey], filename);
    return;
  }

  showToast('Descargando PDF...', '');

  try {
    const colName = tipoCopia === 'cliente' ? 'pdf_base64' : 'pdf_base64_copia';
    const { data, error } = await supabaseClient
      .from('contratos')
      .select(colName)
      .eq('id', id)
      .single();

    if (error) throw error;
    if (!data || !data[colName]) {
      showToast('El PDF no está disponible para este contrato', 'error');
      return;
    }

    App.cache.pdfs[cacheKey] = data[colName];
    downloadDataUriAsPDF(data[colName], filename);
    showToast('¡PDF descargado!', 'success');
  } catch (err) {
    console.error('Error descargando PDF:', err);
    showToast('Hubo un error al descargar el PDF', 'error');
  }
};

// ─── VALIDATION ──────────────────────────────────────────────
function validateForm(type) {
  let isValid = true;
  let requiredFields = [];
  
  if (type === 'empeño') {
    requiredFields = ['e-nombre', 'e-dni', 'e-artículo', 'e-estado', 'e-valor', 'e-monto', 'e-tasa', 'e-plazo'];
  } else if (type === 'servicios') {
    requiredFields = ['s-nombre', 's-dni', 's-tipo', 's-descripcion', 's-precio', 's-forma-pago'];
  }
  
  requiredFields.forEach(id => {
    const el = document.getElementById(id);
    if (!el) return;
    if (!el.value.trim()) {
      el.classList.add('input-error');
      isValid = false;
      // Remover el error al escribir
      el.addEventListener('input', () => el.classList.remove('input-error'), { once: true });
    } else {
      el.classList.remove('input-error');
    }
  });
  
  if (!isValid) {
    showToast('Faltan campos obligatorios', 'error');
  }
  return isValid;
}

// ─── WHATSAPP SHARING ────────────────────────────────────────
async function shareWhatsApp(type) {
  let tel = '', msg = '';
  
  if (type === 'empeño') {
    tel = document.getElementById('e-teléfono').value.trim();
    const nombre = document.getElementById('e-nombre').value.trim() || 'Cliente';
    const num = document.getElementById('empeño-num-tag').innerText;
    const monto = document.getElementById('e-monto').value;
    const articulo = document.getElementById('e-artículo').value;
    const total = document.getElementById('e-total-display').innerText;
    
    msg = `Hola ${nombre}, te adjuntamos el resumen de tu *Contrato de Empeño ${num}*.\n\n`
        + `*Artículo:* ${articulo}\n`
        + `*Monto prestado:* ${formatCurrency(monto)}\n`
        + `*Total a devolver:* ${total}\n\n`
        + `¡Gracias por confiar en Genesis Informatica!`;
  } else if (type === 'servicios') {
    tel = document.getElementById('s-teléfono').value.trim();
    const nombre = document.getElementById('s-nombre').value.trim() || 'Cliente';
    const num = document.getElementById('servicios-num-tag').innerText;
    const servicio = document.getElementById('s-tipo-label').value || 'Servicio';
    const precio = document.getElementById('s-precio').value;
    
    msg = `Hola ${nombre}, te adjuntamos el resumen de tu *Contrato de Servicios ${num}*.\n\n`
        + `*Servicio:* ${servicio}\n`
        + `*Precio Total:* ${formatCurrency(precio)}\n\n`
        + `¡Gracias por confiar en Genesis Informatica!`;
  }
  
  if (!tel) {
    showToast('No se ingresó un teléfono para este cliente.', 'error');
    return;
  }
  
  await confirmContract(type, false);

  // Clean phone number
  tel = tel.replace(/\D/g, '');
  if (!tel.startsWith('54')) {
    tel = '549' + tel; // Assuming Argentina defaults
  }
  
  const encodedMsg = encodeURIComponent(msg);
  const url = `https://wa.me/${tel}?text=${encodedMsg}`;
  window.open(url, '_blank');
}

// ──────────────────────────────────────────────
// HISTORIAL & CHART
// ──────────────────────────────────────────────
function getStateColor(state) {
  if (state === 'pagado') return 'var(--c-success)';
  if (state === 'vencido') return 'var(--c-danger)';
  if (state === 'cancelado') return 'var(--c-muted)';
  return 'var(--c-warning)';
}

let historyRequestSeq = 0;

function renderHistoryRows(tbody, data) {
  if (!data || data.length === 0) {
    tbody.innerHTML = '<tr><td colspan="7" style="padding:16px; text-align:center;">No hay contratos guardados.</td></tr>';
    return;
  }

  tbody.innerHTML = data.map(c => {
    const safeName = (c.cliente_nombre || 'SinNombre').replace(/[^a-zA-Z0-9áéíóúÁÉÍÓÚñÑ_-]+/g, '_');
    const safeNum = (c.num_contrato || '').replace(/[^a-zA-Z0-9_-]+/g, '');
    const estado = (c.estado_pago || 'pendiente').toLowerCase();
    const tipoLabel = (c.tipo || '').toUpperCase();

    return `
      <tr style="border-bottom:1px solid var(--c-border);">
        <td style="padding:12px 10px; vertical-align:middle;">${new Date(c.created_at).toLocaleDateString()}</td>
        <td style="padding:12px 10px; vertical-align:middle;">
          <span style="background:${c.tipo === 'empeño' ? 'var(--c-primary)' : 'var(--c-secondary)'}; color:#fff; padding:4px 8px; border-radius:12px; font-size:12px; font-weight:600;">
            ${tipoLabel}
          </span>
        </td>
        <td style="padding:12px 10px; vertical-align:middle;"><b>${c.num_contrato || ''}</b></td>
        <td style="padding:12px 10px; vertical-align:middle; line-height:1.4;">${c.cliente_nombre || ''}<br><small style="color:var(--c-muted)">DNI: ${c.cliente_dni || ''}</small></td>
        <td style="padding:12px 10px; vertical-align:middle;"><b>${formatCurrency(c.monto_precio || 0)}</b></td>
        <td style="padding:12px 10px; vertical-align:middle; text-align:center;">
          <select onchange="updateContractState('${c.id}', this)" style="padding:6px 10px; font-size:12px; border-radius:12px; font-weight:600; border:none; background:${getStateColor(estado)}; color:#fff; cursor:pointer; outline:none; text-align:center; appearance:none; -webkit-appearance:none; width:auto;">
            <option value="pendiente" style="background:var(--c-surf); color:var(--c-text); font-weight:normal;" ${estado === 'pendiente' ? 'selected' : ''}>Pendiente</option>
            <option value="pagado" style="background:var(--c-surf); color:var(--c-text); font-weight:normal;" ${estado === 'pagado' ? 'selected' : ''}>Pagado</option>
            <option value="vencido" style="background:var(--c-surf); color:var(--c-text); font-weight:normal;" ${estado === 'vencido' ? 'selected' : ''}>Vencido</option>
            <option value="cancelado" style="background:var(--c-surf); color:var(--c-text); font-weight:normal;" ${estado === 'cancelado' ? 'selected' : ''}>Cancelado</option>
          </select>
        </td>
        <td style="padding:12px 10px; vertical-align:middle; text-align:center;">
          <div style="display:flex; gap:6px; justify-content:center;">
            <button class="btn-outline" style="padding:6px 8px; font-size:14px;" onclick="downloadPDFFromDB('${c.id}', 'cliente', '${safeNum}', '${safeName}')" title="Original (Cliente)">📄</button>
            <button class="btn-outline" style="padding:6px 8px; font-size:14px;" onclick="downloadPDFFromDB('${c.id}', 'negocio', '${safeNum}', '${safeName}')" title="Copia (Negocio)">📑</button>
          </div>
        </td>
      </tr>
    `;
  }).join('');

  const searchInput = document.getElementById('historial-search');
  if (searchInput && searchInput.value.trim()) {
    filterHistory();
  }
}

async function loadHistory(forceRefresh = false) {
  const tbody = document.getElementById('historial-tbody');
  if (!tbody || !supabaseClient) return;

  const reqId = ++historyRequestSeq;
  const hasCache = Array.isArray(App.cache.history);

  if (hasCache && !forceRefresh) {
    renderHistoryRows(tbody, App.cache.history);
  } else {
    tbody.innerHTML = '<tr><td colspan="7" style="padding:16px; text-align:center;">Cargando...</td></tr>';
  }
  
  try {
    const { data, error } = await supabaseClient
      .from('contratos')
      .select('id, created_at, tipo, num_contrato, cliente_nombre, cliente_dni, cliente_telefono, monto_precio, estado_pago')
      .order('created_at', { ascending: false })
      .limit(50);

    if (error) throw error;
    if (reqId !== historyRequestSeq) return;

    App.cache.history = data || [];
    App.cache.history.forEach(c => {
      if (c.cliente_dni && !App.cache.clientsByDni[c.cliente_dni]) {
        App.cache.clientsByDni[c.cliente_dni] = {
          cliente_nombre: c.cliente_nombre,
          cliente_telefono: c.cliente_telefono,
        };
      }
    });

    renderHistoryRows(tbody, App.cache.history);
  } catch(e) {
    console.error('Error cargando historial:', e);
    if (!hasCache) {
      tbody.innerHTML = '<tr><td colspan="7" style="padding:16px; text-align:center; color:var(--c-danger);">Error al cargar historial. Reintentá en unos segundos.</td></tr>';
    }
    showToast('Error al cargar el historial', 'error');
  }
}

function filterHistory() {
  const searchInput = document.getElementById('historial-search');
  if (!searchInput) return;
  const filter = searchInput.value.toLowerCase();
  const tbody = document.getElementById('historial-tbody');
  const rows = tbody.getElementsByTagName('tr');

  for (let i = 0; i < rows.length; i++) {
    const tdClient = rows[i].getElementsByTagName('td')[3];
    const tdNum = rows[i].getElementsByTagName('td')[2];
    if (tdClient || tdNum) {
      const txtValue = (tdClient ? tdClient.textContent : '') + ' ' + (tdNum ? tdNum.textContent : '');
      if (txtValue.toLowerCase().indexOf(filter) > -1) {
        rows[i].style.display = "";
      } else {
        rows[i].style.display = "none";
      }
    }
  }
}

async function updateContractState(id, selectEl) {
  if (!supabaseClient) return;
  const nuevoEstado = selectEl.value;
  selectEl.style.background = getStateColor(nuevoEstado);
  selectEl.blur();
  try {
    const { data, error } = await supabaseClient
      .from('contratos')
      .update({ estado_pago: nuevoEstado })
      .eq('id', id)
      .select('id');
    if (error) throw error;
    if (!data || data.length === 0) {
      throw new Error('No se actualizó el registro en Supabase (verificar permisos RLS de UPDATE)');
    }
    if (Array.isArray(App.cache.history)) {
      const item = App.cache.history.find(c => String(c.id) === String(id));
      if (item) item.estado_pago = nuevoEstado;
    }
    showToast('Estado actualizado', 'success');
  } catch(e) {
    console.error('Error al actualizar estado:', e);
    showToast('Error al actualizar', 'error');
    loadHistory(true);
  }
}

function downloadBase64PDF(base64Str, filename) {
  downloadDataUriAsPDF(base64Str, filename);
}
