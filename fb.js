// Conexión con Firebase Firestore. Si config.js no tiene datos, la app guarda solo en el navegador.
import { CONFIG } from './config.js?v=5';

const V = '13.4.0';
if (CONFIG && CONFIG.projectId) {
  const { initializeApp } = await import(`https://www.gstatic.com/firebasejs/${V}/firebase-app.js`);
  const { initializeFirestore, persistentLocalCache, doc, setDoc, getDoc, deleteDoc, onSnapshot, writeBatch, arrayUnion, arrayRemove } =
    await import(`https://www.gstatic.com/firebasejs/${V}/firebase-firestore.js`);
  const { getAuth, signInAnonymously } = await import(`https://www.gstatic.com/firebasejs/${V}/firebase-auth.js`);
  const app = initializeApp(CONFIG);
  // Bloqueo de robots: Firebase solo acepta pedidos que vengan de esta página (si está configurada la clave).
  if (CONFIG.appCheckKey) {
    try {
      const { initializeAppCheck, ReCaptchaEnterpriseProvider } = await import(`https://www.gstatic.com/firebasejs/${V}/firebase-app-check.js`);
      initializeAppCheck(app, { provider: new ReCaptchaEnterpriseProvider(CONFIG.appCheckKey), isTokenAutoRefreshEnabled: true });
    } catch (e) { console.error('No se pudo activar App Check', e); }
  }
  let db;
  try { db = initializeFirestore(app, { localCache: persistentLocalCache() }); }
  catch (e) { db = initializeFirestore(app, {}); }

  // Cada dispositivo entra con un usuario anónimo (sin cuenta ni datos personales).
  // Sirve para saber quién creó cada juntada: solo ese dispositivo puede borrarla para todos.
  const auth = getAuth(app);
  try {
    await auth.authStateReady();
    if (!auth.currentUser) await signInAnonymously(auth);
  } catch (e) { console.error('No se pudo iniciar sesión anónima', e); }

  const ref = id => doc(db, 'juntadas', id);
  const uid = () => auth.currentUser ? auth.currentUser.uid : null;
  const ed = (id, u) => doc(db, 'juntadas', id, 'editores', u);
  window.ccFB = {
    uid: auth.currentUser ? auth.currentUser.uid : null,
    set: (id, m) => setDoc(ref(id), m),
    // Crea la juntada protegida: con su clave para editar (que nadie puede leer) y este dispositivo como editor.
    create: (id, m, k) => { const b = writeBatch(db); b.set(ref(id), m); b.set(doc(db, 'claves', id), { k }); b.set(ed(id, uid()), { k }); return b.commit(); },
    // Protege una juntada vieja (solo el dueño).
    protect: (id, k) => { const b = writeBatch(db); b.update(ref(id), { prot: true }); b.set(doc(db, 'claves', id), { k }); b.set(ed(id, uid()), { k }); return b.commit(); },
    // Se anota como editor con la clave del link para editar.
    join: (id, k) => setDoc(ed(id, uid()), { k }),
    isEditor: id => getDoc(ed(id, uid())).then(s => s.exists(), () => false),
    del: id => deleteDoc(ref(id)),
    // Aplica solo los cambios: saca los renglones viejos y suma los nuevos, sin pisar lo que cargaron otros.
    apply: (id, { set, rem, add }) => {
      const b = writeBatch(db), r = ref(id), first = { ...set }, second = {};
      for (const f in rem) first[f] = arrayRemove(...rem[f]);
      // Lo que se saca va a la papelera en la misma escritura (las reglas lo exigen).
      for (const f in add) (f.startsWith('trash') ? first : second)[f] = arrayUnion(...add[f]);
      b.update(r, first);
      if (Object.keys(second).length) b.update(r, second);
      return b.commit();
    },
    watch: (id, cb, err) => onSnapshot(ref(id), { includeMetadataChanges: false },
      s => cb(s.exists() ? s.data() : null, s.metadata.fromCache), err),
  };
  dispatchEvent(new Event('cc-fb-ready'));
}
