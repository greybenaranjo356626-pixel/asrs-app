import express from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import webpush from 'web-push';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = 3000;

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Archivos de persistencia
const LIGAS_FILE = path.join(__dirname, 'ligas.json');
const EVENTOS_FILE = path.join(__dirname, 'eventos.json');
const SUBS_FILE = path.join(__dirname, 'subscriptions.json');

// Configuración de Web Push (Generamos o usamos llaves VAPID locales)
const vapidKeysFile = path.join(__dirname, 'vapidKeys.json');
let vapidKeys;

if (fs.existsSync(vapidKeysFile)) {
    vapidKeys = JSON.parse(fs.readFileSync(vapidKeysFile, 'utf8'));
} else {
    vapidKeys = webpush.generateVAPIDKeys();
    fs.writeFileSync(vapidKeysFile, JSON.stringify(vapidKeys, null, 2));
}

webpush.setVapidDetails(
    'mailto:admin@asrs.com',
    vapidKeys.publicKey,
    vapidKeys.privateKey
);

// Ruta para entregar la llave pública al frontend
app.get('/api/vapid-public-key', (req, res) => {
    res.send(vapidKeys.publicKey);
});

// Guardar suscripción Push del dispositivo
app.post('/api/subscribe', (req, res) => {
    const subscription = req.body;
    let subs = [];
    if (fs.existsSync(SUBS_FILE)) {
        subs = JSON.parse(fs.readFileSync(SUBS_FILE, 'utf8'));
    }
    // Evitar duplicados
    if (!subs.some(sub => sub.endpoint === subscription.endpoint)) {
        subs.push(subscription);
        fs.writeFileSync(SUBS_FILE, JSON.stringify(subs, null, 2));
    }
    res.status(201).json({ message: 'Suscrito con éxito' });
});

// Funciones de lectura/escritura genéricas
function leerDatos(archivo) {
    try {
        if (fs.existsSync(archivo)) return JSON.parse(fs.readFileSync(archivo, 'utf8'));
    } catch (e) {}
    return [];
}
function guardarDatos(archivo, datos) {
    fs.writeFileSync(archivo, JSON.stringify(datos, null, 2), 'utf8');
}

// Usuarios de prueba
const usuarios = [
    { username: 'admin', password: '123', role: 'admin' },
    { username: 'piloto', password: '123', role: 'user' }
];

app.post('/api/login', (req, res) => {
    const { username, password } = req.body;
    const user = usuarios.find(u => u.username === username && u.password === password);
    if (user) res.json({ username: user.username, role: user.role });
    else res.status(401).json({ error: 'Credenciales incorrectas' });
});

app.get('/api/ligas', (req, res) => res.json(leerDatos(LIGAS_FILE)));
app.post('/api/ligas', (req, res) => {
    const ligas = leerDatos(LIGAS_FILE);
    const nueva = { id: Date.now().toString(), ...req.body };
    ligas.push(nueva);
    guardarDatos(LIGAS_FILE, ligas);
    res.status(201).json(nueva);
});
app.delete('/api/ligas/:id', (req, res) => {
    let ligas = leerDatos(LIGAS_FILE).filter(l => l.id !== req.params.id);
    guardarDatos(LIGAS_FILE, ligas);
    res.sendStatus(200);
});

app.get('/api/eventos', (req, res) => res.json(leerDatos(EVENTOS_FILE)));
app.post('/api/eventos', (req, res) => {
    const eventos = leerDatos(EVENTOS_FILE);
    const nuevo = { id: Date.now().toString(), ...req.body };
    eventos.push(nuevo);
    guardarDatos(EVENTOS_FILE, eventos);
    res.status(201).json(nuevo);
});
app.delete('/api/eventos/:id', (req, res) => {
    let eventos = leerDatos(EVENTOS_FILE).filter(e => e.id !== req.params.id);
    guardarDatos(EVENTOS_FILE, eventos);
    res.sendStatus(200);
});

// ==========================================
// MONITOR DE NOTIFICACIONES PUSH EN BACKGROUND
// ==========================================
let eventosNotificados = [];

setInterval(() => {
    const eventos = leerDatos(EVENTOS_FILE);
    const ahora = new Date();

    eventos.forEach(evt => {
        const fechaCarrera = new Date(`${evt.fecha}T${evt.hora}:00`);
        const diferenciaMinutos = (fechaCarrera - ahora) / (1000 * 60);

        // Si faltan 5 minutos o menos y no se ha enviado
        if (diferenciaMinutos <= 5 && diferenciaMinutos > 0 && !eventosNotificados.includes(evt.id)) {
            eventosNotificados.push(evt.id);

            // Enviar a todos los dispositivos suscritos
            if (fs.existsSync(SUBS_FILE)) {
                const subs = JSON.parse(fs.readFileSync(SUBS_FILE, 'utf8'));
                const payload = JSON.stringify({
                    title: "¡Carrera Próxima! 🏁",
                    body: `La carrera "${evt.titulo}" en ${evt.pista} comienza en menos de 5 minutos.`
                });

                subs.forEach(sub => {
                    webpush.sendNotification(sub, payload).catch(err => {
                        console.error("Error enviando push notification:", err);
                    });
                });
            }
        }
    });
}, 30000); // Revisa cada 30 segundos

app.listen(PORT, () => {
    console.log(`🚀 Servidor ASRS Push corriendo en http://localhost:${PORT}`);

    const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
    console.log(`🚀 Servidor ASRS Push corriendo en puerto ${PORT}`);
});
});