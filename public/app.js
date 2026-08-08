// ==========================================
// REGISTRO Y SUSCRIPCIÓN PUSH (PWA)
// ==========================================
if ('serviceWorker' in navigator && 'PushManager' in window) {
    window.addEventListener('load', async () => {
        try {
            await navigator.serviceWorker.register('/sw.js');
            console.log('Service Worker registrado con éxito');
        } catch (err) {
            console.error('Error al registrar Service Worker:', err);
        }
    });
}

let ligas = [];
let eventos = [];
let currentUser = JSON.parse(localStorage.getItem('asrs_user')) || null;

const btnToggleAdmin = document.getElementById('btn-toggle-admin');
const adminPanel = document.getElementById('admin-panel');

const btnLoginTrigger = document.getElementById('btn-login-trigger');
const loginBtnText = document.getElementById('login-btn-text');
const modalLogin = document.getElementById('modal-login');
const btnCloseLogin = document.getElementById('btn-close-login');
const formLogin = document.getElementById('form-login');
const loginError = document.getElementById('login-error');
const userGreeting = document.getElementById('user-greeting');
const userNameDisplay = document.getElementById('user-name');

const btnNotifPermiso = document.getElementById('btn-notif-permiso');

const formLiga = document.getElementById('form-liga');
const formEvento = document.getElementById('form-evento');
const selectEvLiga = document.getElementById('ev_liga');
const eventsGrid = document.getElementById('events-grid');
const leaguesList = document.getElementById('leagues-list');

const modalEvento = document.getElementById('modal-evento');
const btnCloseModal = document.getElementById('btn-close-modal');
const modalTitulo = document.getElementById('modal-titulo');
const modalLigaBadge = document.getElementById('modal-liga-badge');
const modalSimBadge = document.getElementById('modal-sim-badge');
const modalFecha = document.getElementById('modal-fecha');
const modalHora = document.getElementById('modal-hora');
const modalPista = document.getElementById('modal-pista');
const modalBtnDelete = document.getElementById('modal-btn-delete');

let eventoSeleccionadoId = null;

document.addEventListener("DOMContentLoaded", () => {
    actualizarEstadoSesion();
    cargarDatos();
    configurarEventos();
    verificarEstadoNotificaciones();
});

async function solicitarPermisoNotificaciones() {
    if (!("Notification" in window) || !('PushManager' in window)) {
        alert("Este navegador no soporta notificaciones Push.");
        return;
    }

    const permission = await Notification.requestPermission();
    if (permission === "granted") {
        await suscribirUsuarioPush();
    } else {
        alert("Permiso de notificaciones denegado.");
    }
}

function urlBase64ToUint8Array(base64String) {
    const padding = '='.repeat((4 - base64String.length % 4) % 4);
    const base64 = (base64String + padding).replace(/\-/g, '+').replace(/_/g, '/');
    const rawData = window.atob(base64);
    const outputArray = new Uint8Array(rawData.length);
    for (let i = 0; i < rawData.length; ++i) {
        outputArray[i] = rawData.charCodeAt(i);
    }
    return outputArray;
}

async function suscribirUsuarioPush() {
    try {
        const reg = await navigator.serviceWorker.ready;
        
        const resKey = await fetch('/api/vapid-public-key');
        const publicKey = await resKey.text();
        const convertedKey = urlBase64ToUint8Array(publicKey);

        const subscription = await reg.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: convertedKey
        });

        await fetch('/api/subscribe', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(subscription)
        });

        alert("¡Notificaciones Push activadas permanentemente! 🏁");
        if(btnNotifPermiso) btnNotifPermiso.classList.add('text-brand-accent');
    } catch (error) {
        console.error("Error al suscribir a push:", error);
        alert("Hubo un error al activar las notificaciones push.");
    }
}

function verificarEstadoNotificaciones() {
    if (Notification.permission === "granted" && btnNotifPermiso) {
        btnNotifPermiso.classList.add('text-brand-accent');
    }
}

function actualizarEstadoSesion() {
    if (currentUser) {
        loginBtnText.textContent = "Salir";
        btnLoginTrigger.innerHTML = `<i class="fa-solid fa-right-from-bracket"></i> <span id="login-btn-text">Salir</span>`;
        userGreeting.classList.remove('hidden');
        userNameDisplay.textContent = currentUser.username;

        if (currentUser.role === 'admin') {
            btnToggleAdmin.classList.remove('hidden');
            modalBtnDelete.classList.remove('hidden');
        } else {
            btnToggleAdmin.classList.add('hidden');
            adminPanel.classList.add('hidden');
            modalBtnDelete.classList.add('hidden');
        }
    } else {
        loginBtnText.textContent = "Ingresar";
        btnLoginTrigger.innerHTML = `<i class="fa-solid fa-right-to-bracket"></i> <span id="login-btn-text">Ingresar</span>`;
        userGreeting.classList.add('hidden');
        btnToggleAdmin.classList.add('hidden');
        adminPanel.classList.add('hidden');
        modalBtnDelete.classList.add('hidden');
    }
}

async function procesarLogin(e) {
    e.preventDefault();
    const username = document.getElementById('login_username').value;
    const password = document.getElementById('login_password').value;

    try {
        const respuesta = await fetch('/api/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username, password })
        });

        if (respuesta.ok) {
            const data = await respuesta.json();
            currentUser = data;
            localStorage.setItem('asrs_user', JSON.stringify(currentUser));
            
            modalLogin.classList.add('hidden');
            formLogin.reset();
            loginError.classList.add('hidden');
            
            actualizarEstadoSesion();
            actualizarUI();
        } else {
            loginError.classList.remove('hidden');
        }
    } catch (error) {
        console.error("Error en login:", error);
    }
}

function manejarBotonAcceso() {
    if (currentUser) {
        currentUser = null;
        localStorage.removeItem('asrs_user');
        actualizarEstadoSesion();
        actualizarUI();
    } else {
        modalLogin.classList.remove('hidden');
    }
}

function configurarEventos() {
    btnLoginTrigger.addEventListener('click', manejarBotonAcceso);
    btnCloseLogin.addEventListener('click', () => { modalLogin.classList.add('hidden'); loginError.classList.add('hidden'); });
    formLogin.addEventListener('submit', procesarLogin);

    if (btnNotifPermiso) {
        btnNotifPermiso.addEventListener('click', solicitarPermisoNotificaciones);
    }

    btnToggleAdmin.addEventListener('click', () => adminPanel.classList.toggle('hidden'));
    formLiga.addEventListener('submit', guardarLiga);
    formEvento.addEventListener('submit', guardarEvento);
    
    btnCloseModal.addEventListener('click', cerrarModal);
    modalBtnDelete.addEventListener('click', eliminarEventoSeleccionado);
}

async function cargarDatos() {
    try {
        const resLigas = await fetch('/api/ligas');
        ligas = await resLigas.json();

        const resEventos = await fetch('/api/eventos');
        eventos = await resEventos.json();

        actualizarUI();
    } catch (error) {
        console.error("Error cargando los datos:", error);
    }
}

async function guardarLiga(e) {
    e.preventDefault();
    if(currentUser?.role !== 'admin') return;
    const nombre = document.getElementById('liga_nombre').value.trim().toUpperCase();
    const color = document.getElementById('liga_color').value;

    await fetch('/api/ligas', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nombre, color })
    });
    formLiga.reset();
    cargarDatos();
}

async function guardarEvento(e) {
    e.preventDefault();
    if(currentUser?.role !== 'admin') return;

    const ligaId = document.getElementById('ev_liga').value;
    const ligaObj = ligas.find(l => l.id === ligaId);
    if (!ligaObj) return;

    const nuevoEvento = {
        titulo: document.getElementById('ev_titulo').value,
        ligaId: ligaObj.id,
        ligaNombre: ligaObj.nombre,
        ligaColor: ligaObj.color,
        simulador: document.getElementById('ev_sim').value,
        fecha: document.getElementById('ev_fecha').value,
        hora: document.getElementById('ev_hora').value,
        pista: document.getElementById('ev_pista').value
    };

    await fetch('/api/eventos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(nuevoEvento)
    });
    formEvento.reset();
    cargarDatos();
}

window.eliminarLiga = async function(id) {
    if(currentUser?.role !== 'admin') return;
    if(confirm("¿Seguro que deseas eliminar esta liga?")){
        await fetch(`/api/ligas/${id}`, { method: 'DELETE' });
        cargarDatos();
    }
}

async function eliminarEventoSeleccionado() {
    if(currentUser?.role !== 'admin' || !eventoSeleccionadoId) return;
    if(confirm("¿Seguro que deseas eliminar este evento?")){
        await fetch(`/api/eventos/${eventoSeleccionadoId}`, { method: 'DELETE' });
        cerrarModal();
        cargarDatos();
    }
}

function actualizarUI() {
    renderizarLigas();
    renderizarEventos();
    
    selectEvLiga.innerHTML = '<option value="">-- Seleccione Liga --</option>';
    ligas.forEach(l => {
        const opt = document.createElement('option');
        opt.value = l.id;
        opt.textContent = l.nombre;
        selectEvLiga.appendChild(opt);
    });
}

function renderizarLigas() {
    if (ligas.length === 0) {
        leaguesList.innerHTML = `<p class="text-sm text-gray-500 italic text-center py-4">No hay ligas registradas.</p>`;
        return;
    }

    leaguesList.innerHTML = ligas.map(l => {
        const deleteBtn = currentUser?.role === 'admin' 
            ? `<button onclick="eliminarLiga('${l.id}')" class="text-red-500/50 hover:text-red-500 transition px-2 text-xs"><i class="fa-solid fa-trash"></i></button>`
            : '';

        return `
        <div class="flex items-center justify-between p-2 rounded-lg bg-slate-900/50 border border-brand-border hover:border-brand-accent/40 transition">
            <div class="flex items-center gap-3">
                <div class="w-8 h-8 rounded flex items-center justify-center font-racing font-bold text-white text-xs" style="background-color: ${l.color};">${l.nombre.substring(0, 2)}</div>
                <span class="font-racing font-bold text-sm text-gray-200 tracking-wide">${l.nombre}</span>
            </div>
            ${deleteBtn}
        </div>
        `;
    }).join('');
}

function renderizarEventos() {
    if (eventos.length === 0) {
        eventsGrid.innerHTML = `<p class="col-span-2 text-center text-gray-500 py-10">Sin Eventos Programados</p>`;
        return;
    }

    const eventosOrdenados = [...eventos].sort((a, b) => new Date(a.fecha) - new Date(b.fecha));

    eventsGrid.innerHTML = eventosOrdenados.map(evt => {
        const dateObj = new Date(evt.fecha + 'T00:00:00');
        const fechaVisual = dateObj.toLocaleDateString('es-ES', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });

        return `
        <div class="bg-brand-card border border-brand-border rounded-xl p-4 shadow-md flex flex-col justify-between hover:border-brand-accent/50 transition">
            <div>
                <div class="flex items-center justify-between mb-2">
                    <span class="text-xs font-bold text-gray-400 tracking-wider">${evt.ligaNombre}</span>
                    <span class="text-[10px] uppercase font-bold px-2 py-0.5 border rounded-full text-white" style="border-color: ${evt.ligaColor}; background-color: ${evt.ligaColor}20;">${evt.simulador}</span>
                </div>
                <h3 class="font-racing text-lg font-black text-white uppercase mb-3 leading-tight truncate" title="${evt.titulo}">${evt.titulo}</h3>
                <div class="space-y-1 text-xs text-gray-300 font-semibold mb-4">
                    <p><i class="fa-regular fa-calendar text-brand-accent"></i> ${fechaVisual}</p>
                    <p><i class="fa-solid fa-location-dot text-brand-accent"></i> ${evt.pista}</p>
                </div>
            </div>
            <div class="pt-2 border-t border-brand-border">
                <button onclick="abrirModalEvento('${evt.id}')" class="w-full bg-slate-800/80 hover:bg-slate-700 text-white font-racing text-xs py-2 rounded uppercase tracking-wider font-bold transition">Ver Detalles</button>
            </div>
        </div>
        `;
    }).join('');
}

window.abrirModalEvento = function(id) {
    const evt = eventos.find(e => e.id === id);
    if(!evt) return;
    eventoSeleccionadoId = id;
    modalTitulo.textContent = evt.titulo;
    modalLigaBadge.textContent = evt.ligaNombre;
    modalLigaBadge.style.backgroundColor = evt.ligaColor;
    modalSimBadge.innerHTML = `<i class="fa-solid fa-gamepad"></i> ${evt.simulador}`;
    modalFecha.innerHTML = `<i class="fa-regular fa-calendar text-brand-accent mr-1"></i> ${new Date(evt.fecha + 'T00:00:00').toLocaleDateString('es-ES')}`;
    modalHora.innerHTML = `<i class="fa-regular fa-clock text-brand-accent mr-1"></i> ${evt.hora}`;
    modalPista.innerHTML = `<i class="fa-solid fa-location-dot text-brand-accent mr-1"></i> ${evt.pista}`;
    modalEvento.classList.remove('hidden');
};

function cerrarModal() {
    modalEvento.classList.add('hidden');
    eventoSeleccionadoId = null;
}