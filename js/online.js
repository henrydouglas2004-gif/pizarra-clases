(function (P) {
  'use strict';

  const FIREBASE_CONFIG = {
    apiKey: 'AIzaSyBwpPSMZIiZ30Pz8ZuFtL9e-RBA8UOlx3Q',
    authDomain: 'pizarra-clases.firebaseapp.com',
    projectId: 'pizarra-clases',
    storageBucket: 'pizarra-clases.firebasestorage.app',
    messagingSenderId: '852891657259',
    appId: '1:852891657259:web:53257b2d8361337826766e'
  };

  // Acceso rápido en pantalla (nombre indistinto de mayúsculas/minúsculas)
  const SHORT_USER = 'douglas';
  const SHORT_PASS = 'd5720';

  // Coloca aquí el correo y contraseña que creaste en Firebase (Paso 1)
  const FIREBASE_ADMIN_EMAIL = 'TU_CORREO_AQUI@gmail.com';
  const FIREBASE_ADMIN_PASS = 'TU_CONTRASEÑA_FIREBASE_AQUI';

  const COLLECTION = 'pizarras_live';
  const DEBOUNCE_MS = 700;
  const MAX_FIRESTORE_BYTES = 850000;

  let db = null;
  let auth = null;
  let sdkLoadingPromise = null;
  let isOnline = false;
  let roomId = '';
  let isReadOnly = false;
  let unsubscribe = null;
  let pushTimer = null;
  let lastPushedHash = '';
  let lastAppliedHash = '';
  let modalEl = null;
  let loginModalEl = null;

  function getParams() {
    const q = new URLSearchParams(window.location.search);
    const view = (q.get('view') || '').toLowerCase();
    const room = (q.get('room') || '').trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40);
    return { readOnly: view === 'readonly' || view === 'reader', room };
  }

  function ensureRoomId() {
    if (roomId) return roomId;
    const base = (P.state && P.state.currentBoardId) ? String(P.state.currentBoardId) : 'clase';
    const clean = base.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24) || 'clase';
    roomId = 'sala-' + clean;
    return roomId;
  }

  function loadScript(src) {
    return new Promise((resolve, reject) => {
      if (document.querySelector(`script[src="${src}"]`)) {
        resolve();
        return;
      }
      const s = document.createElement('script');
      s.src = src;
      s.async = true;
      s.onload = () => resolve();
      s.onerror = () => reject(new Error('No se pudo cargar ' + src));
      document.head.appendChild(s);
    });
  }

  async function ensureFirebase() {
    if (db && auth) return db;
    if (!sdkLoadingPromise) {
      sdkLoadingPromise = (async () => {
        if (!window.firebase || !window.firebase.firestore || !window.firebase.auth) {
          await loadScript('https://www.gstatic.com/firebasejs/10.14.1/firebase-app-compat.js');
          await loadScript('https://www.gstatic.com/firebasejs/10.14.1/firebase-auth-compat.js');
          await loadScript('https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore-compat.js');
        }
        const app = (window.firebase.apps && window.firebase.apps.length)
          ? window.firebase.app()
          : window.firebase.initializeApp(FIREBASE_CONFIG);
        auth = app.auth();
        db = app.firestore();
        return db;
      })().catch((err) => {
        sdkLoadingPromise = null;
        throw err;
      });
    }
    return sdkLoadingPromise;
  }

  function promptTeacherLogin() {
    return new Promise((resolve) => {
      if (auth && auth.currentUser) {
        resolve(true);
        return;
      }

      if (!loginModalEl) {
        loginModalEl = document.createElement('div');
        loginModalEl.id = 'online-login-modal';
        loginModalEl.className = 'fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4';
        loginModalEl.innerHTML = `
          <div class="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-xs w-full p-5 flex flex-col gap-3">
            <div class="text-sm font-bold text-slate-900 text-center">Acceso Docente</div>
            <div class="flex flex-col gap-2">
              <input id="login-short-user" type="text" placeholder="Nombre" autocomplete="off"
                class="w-full text-xs px-3 py-2 rounded-lg border border-slate-300 outline-none focus:border-[#0078d7] focus:ring-2 focus:ring-[#0078d7]/20" />
              <input id="login-short-pass" type="password" placeholder="Contraseña"
                class="w-full text-xs px-3 py-2 rounded-lg border border-slate-300 outline-none focus:border-[#0078d7] focus:ring-2 focus:ring-[#0078d7]/20" />
            </div>
            <div id="login-error-msg" class="hidden text-[11px] text-red-600 text-center font-medium"></div>
            <div class="flex items-center gap-2 pt-1">
              <button id="login-cancel-btn" type="button" class="flex-1 py-2 rounded-lg border border-slate-200 text-slate-700 text-xs font-semibold hover:bg-slate-100">Cancelar</button>
              <button id="login-submit-btn" type="button" class="flex-1 py-2 rounded-lg bg-[#0078d7] text-white text-xs font-semibold hover:bg-[#0066b8]">Ingresar</button>
            </div>
          </div>
        `;
        document.body.appendChild(loginModalEl);
      }

      const userInp = loginModalEl.querySelector('#login-short-user');
      const passInp = loginModalEl.querySelector('#login-short-pass');
      const errEl = loginModalEl.querySelector('#login-error-msg');
      const cancelBtn = loginModalEl.querySelector('#login-cancel-btn');
      const submitBtn = loginModalEl.querySelector('#login-submit-btn');

      userInp.value = '';
      passInp.value = '';
      errEl.textContent = '';
      errEl.classList.add('hidden');
      submitBtn.disabled = false;
      submitBtn.textContent = 'Ingresar';
      loginModalEl.classList.remove('hidden');
      setTimeout(() => userInp.focus(), 30);

      const cleanup = (result) => {
        loginModalEl.classList.add('hidden');
        cancelBtn.onclick = null;
        submitBtn.onclick = null;
        userInp.onkeydown = null;
        passInp.onkeydown = null;
        resolve(result);
      };

      const doSubmit = async () => {
        const u = userInp.value.trim().toLowerCase();
        const p = passInp.value.trim();

        if (u !== SHORT_USER || p !== SHORT_PASS) {
          errEl.textContent = 'Nombre o contraseña incorrectos';
          errEl.classList.remove('hidden');
          passInp.select();
          return;
        }

        submitBtn.disabled = true;
        submitBtn.textContent = 'Conectando...';
        errEl.classList.add('hidden');

        try {
          await auth.signInWithEmailAndPassword(FIREBASE_ADMIN_EMAIL, FIREBASE_ADMIN_PASS);
          cleanup(true);
        } catch {
          submitBtn.disabled = false;
          submitBtn.textContent = 'Ingresar';
          errEl.textContent = 'Error en credenciales de Firebase';
          errEl.classList.remove('hidden');
        }
      };

      cancelBtn.onclick = () => cleanup(false);
      submitBtn.onclick = doSubmit;
      const onKey = (e) => {
        if (e.key === 'Enter') doSubmit();
        if (e.key === 'Escape') cleanup(false);
      };
      userInp.onkeydown = onKey;
      passInp.onkeydown = onKey;
    });
  }

  function serializeObjects(list) {
    if (!Array.isArray(list)) return [];
    return list
      .filter(o => o && typeof o === 'object')
      .map(o => {
        const copy = { ...o };
        delete copy._imgEl;
        return copy;
      });
  }

  function buildPayload() {
    const titleEl = document.getElementById('board-title');
    let objs = serializeObjects(P.state && P.state.objects);
    let objectsJson = JSON.stringify(objs);
    let omittedImages = false;

    if (objectsJson.length > MAX_FIRESTORE_BYTES) {
      objs = objs.filter(o => o.type !== 'image');
      objectsJson = JSON.stringify(objs);
      omittedImages = true;
    }

    return {
      live: true,
      updatedAt: Date.now(),
      title: titleEl ? titleEl.value : 'Pizarra sin título',
      gridStyle: (P.state && P.state.gridStyle) ? P.state.gridStyle : 'grid',
      objectsJson,
      omittedImages
    };
  }

  function setStatus(text, tone) {
    const dot = document.getElementById('online-status-dot');
    const label = document.getElementById('online-status-text');
    if (label) label.textContent = text;
    if (dot) {
      dot.className = 'w-2 h-2 rounded-full shrink-0 ' + (
        tone === 'live' ? 'bg-emerald-500' :
        tone === 'warn' ? 'bg-amber-500' :
        'bg-slate-400'
      );
    }
  }

  function updateControlsUI() {
    const toggle = document.getElementById('toggle-online-switch');
    const qrBtn = document.getElementById('btn-online-qr');
    if (toggle) toggle.checked = isOnline;
    if (qrBtn) {
      qrBtn.classList.toggle('hidden', !isOnline);
    }
  }

  async function pushSnapshotNow(force) {
    if (!isOnline || isReadOnly) return;
    const payload = buildPayload();
    const hash = payload.objectsJson + '|' + payload.gridStyle + '|' + payload.title;
    if (!force && hash === lastPushedHash) return;

    try {
      const firestore = await ensureFirebase();
      const id = ensureRoomId();
      await firestore.collection(COLLECTION).doc(id).set(payload, { merge: false });
      lastPushedHash = hash;
      if (payload.omittedImages) {
        setStatus('En línea (sin fotos)', 'warn');
      } else {
        setStatus('En línea', 'live');
      }
    } catch {
      setStatus('Sin señal · reintentando', 'warn');
    }
  }

  P.scheduleOnlineSync = function () {
    if (!isOnline || isReadOnly) return;
    setStatus('Enviando...', 'warn');
    clearTimeout(pushTimer);
    pushTimer = setTimeout(() => pushSnapshotNow(false), DEBOUNCE_MS);
  };

  async function setOnlineMode(enable) {
    if (isReadOnly) return;
    clearTimeout(pushTimer);

    if (!enable) {
      isOnline = false;
      updateControlsUI();
      setStatus('Local', 'off');
      if (db && roomId && auth && auth.currentUser) {
        db.collection(COLLECTION).doc(roomId).set({ live: false, updatedAt: Date.now() }, { merge: true }).catch(() => {});
      }
      if (typeof P.showToast === 'function') P.showToast('Modo local activado (sin transmitir)');
      return;
    }

    ensureRoomId();
    setStatus('Conectando...', 'warn');
    try {
      await ensureFirebase();
      const ok = await promptTeacherLogin();
      if (!ok) {
        isOnline = false;
        updateControlsUI();
        setStatus('Local', 'off');
        return;
      }

      isOnline = true;
      updateControlsUI();
      lastPushedHash = '';
      await pushSnapshotNow(true);
      if (typeof P.showToast === 'function') P.showToast('En línea: listo para compartir QR');
      openQrModal();
    } catch {
      isOnline = false;
      updateControlsUI();
      setStatus('Sin internet', 'off');
      if (typeof P.showToast === 'function') P.showToast('No hay conexión para activar En línea');
    }
  }

  function getReaderUrl() {
    const base = window.location.href.split('?')[0];
    return `${base}?room=${encodeURIComponent(ensureRoomId())}&view=readonly`;
  }

  function renderQrInto(container, text) {
    container.innerHTML = '';
    if (typeof window.QRCode === 'function') {
      new window.QRCode(container, {
        text,
        width: 210,
        height: 210,
        colorDark: '#0f172a',
        colorLight: '#ffffff',
        correctLevel: window.QRCode.CorrectLevel.M
      });
    } else {
      container.textContent = text;
    }
  }

  function openQrModal() {
    if (!isOnline || isReadOnly) return;
    if (!modalEl) {
      modalEl = document.createElement('div');
      modalEl.id = 'online-qr-modal';
      modalEl.className = 'fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4';
      modalEl.innerHTML = `
        <div class="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-sm w-full p-5 flex flex-col items-center gap-3 text-center">
          <div class="text-sm font-bold text-slate-900">Escanear para ver (solo lectura)</div>
          <div id="qr-canvas-box" class="p-3 bg-white border border-slate-200 rounded-xl"></div>
          <div id="qr-room-label" class="text-xs text-slate-500"></div>
          <input id="qr-url-input" type="text" readonly class="w-full text-[11px] px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-slate-600 select-all" />
          <div class="flex items-center gap-2 w-full pt-1">
            <button id="qr-copy-btn" type="button" class="flex-1 py-2 rounded-lg bg-[#e6f2fb] text-[#0078d7] text-xs font-semibold hover:bg-[#d0e6f8]">Copiar enlace</button>
            <button id="qr-sync-btn" type="button" class="flex-1 py-2 rounded-lg bg-[#0078d7] text-white text-xs font-semibold hover:bg-[#0066b8]">Sincronizar</button>
            <button id="qr-close-btn" type="button" class="px-3 py-2 rounded-lg border border-slate-200 text-slate-700 text-xs font-semibold hover:bg-slate-100">Cerrar</button>
          </div>
        </div>
      `;
      modalEl.addEventListener('click', (e) => {
        if (e.target === modalEl) modalEl.classList.add('hidden');
      });
      document.body.appendChild(modalEl);

      modalEl.querySelector('#qr-close-btn').addEventListener('click', () => modalEl.classList.add('hidden'));
      modalEl.querySelector('#qr-copy-btn').addEventListener('click', () => {
        const inp = modalEl.querySelector('#qr-url-input');
        inp.select();
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(inp.value).catch(() => {});
        }
        if (typeof P.showToast === 'function') P.showToast('Enlace copiado');
      });
      modalEl.querySelector('#qr-sync-btn').addEventListener('click', () => pushSnapshotNow(true));
    }

    const url = getReaderUrl();
    modalEl.querySelector('#qr-room-label').textContent = 'Sala: ' + ensureRoomId();
    modalEl.querySelector('#qr-url-input').value = url;
    renderQrInto(modalEl.querySelector('#qr-canvas-box'), url);
    modalEl.classList.remove('hidden');
  }

  function applyReadOnlyBanner(text, isPaused) {
    let banner = document.getElementById('readonly-status-banner');
    if (!banner) {
      banner = document.createElement('div');
      banner.id = 'readonly-status-banner';
      document.body.appendChild(banner);
    }
    banner.textContent = text;
    banner.className = 'fixed top-3 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full text-xs font-semibold shadow-lg border ' + (
      isPaused
        ? 'bg-amber-50 text-amber-900 border-amber-300'
        : 'bg-white text-slate-800 border-slate-200'
    );
  }

  async function initReadOnlyViewer(targetRoom) {
    P.isReadOnlyMode = true;
    const home = document.getElementById('home-view');
    if (home) home.classList.add('hidden');

    ['top-chrome', 'btn-show-menu'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.classList.add('hidden');
    });
    document.querySelectorAll('aside, #context-bar, #inline-text-box, #inline-table-box').forEach(el => {
      el.style.display = 'none';
    });

    if (typeof P.resizeCanvas === 'function') P.resizeCanvas();
    applyReadOnlyBanner('Modo lector · conectando...', false);

    try {
      const firestore = await ensureFirebase();
      if (unsubscribe) unsubscribe();
      unsubscribe = firestore.collection(COLLECTION).doc(targetRoom).onSnapshot((doc) => {
        if (!doc.exists) {
          applyReadOnlyBanner('Esperando que el docente inicie la clase...', true);
          return;
        }
        const data = doc.data() || {};
        if (data.live === false) {
          applyReadOnlyBanner('Pizarra pausada por el docente', true);
          return;
        }
        applyReadOnlyBanner('En vivo · Solo lectura', false);

        const titleEl = document.getElementById('board-title');
        if (titleEl && data.title) titleEl.value = data.title;
        if (data.gridStyle) P.state.gridStyle = data.gridStyle;

        let objs = [];
        if (typeof data.objectsJson === 'string') {
          try { objs = JSON.parse(data.objectsJson); } catch { objs = []; }
        } else if (Array.isArray(data.objects)) {
          objs = data.objects;
        }

        const hash = JSON.stringify(objs) + '|' + (data.gridStyle || '');
        if (hash !== lastAppliedHash) {
          lastAppliedHash = hash;
          P.state.objects = typeof P.restoreImages === 'function' ? P.restoreImages(objs) : objs;
          P.setSelectedIds([]);
          P.state.editingFormulaId = null;
          P.state.editingTableId = null;
          P.render();
        }
      }, () => {
        applyReadOnlyBanner('Sin señal · conservando última pizarra', true);
      });
    } catch {
      applyReadOnlyBanner('Sin conexión con la sala', true);
    }
  }

  P.initOnlineMode = function () {
    const params = getParams();
    if (params.readOnly && params.room) {
      isReadOnly = true;
      roomId = params.room;
      initReadOnlyViewer(params.room);
      return;
    }

    const toggle = document.getElementById('toggle-online-switch');
    const qrBtn = document.getElementById('btn-online-qr');
    if (toggle) {
      toggle.checked = false;
      toggle.addEventListener('change', (e) => setOnlineMode(e.target.checked));
    }
    if (qrBtn) {
      qrBtn.addEventListener('click', openQrModal);
    }
    updateControlsUI();
    setStatus('Local', 'off');
  };
})(window.Pizarra);
