// Conexión con Firebase Firestore. Si config.js no tiene datos, la app guarda solo en el navegador.
import { CONFIG } from './config.js?v=3';

const V = '13.4.0';
if (CONFIG && CONFIG.projectId) {
  const { initializeApp } = await import(`https://www.gstatic.com/firebasejs/${V}/firebase-app.js`);
  const { initializeFirestore, persistentLocalCache, doc, setDoc, deleteDoc, onSnapshot } =
    await import(`https://www.gstatic.com/firebasejs/${V}/firebase-firestore.js`);
  const app = initializeApp(CONFIG);
  let db;
  try { db = initializeFirestore(app, { localCache: persistentLocalCache() }); }
  catch (e) { db = initializeFirestore(app, {}); }
  const ref = id => doc(db, 'juntadas', id);
  window.ccFB = {
    set: (id, m) => setDoc(ref(id), m),
    del: id => deleteDoc(ref(id)),
    watch: (id, cb, err) => onSnapshot(ref(id), { includeMetadataChanges: false },
      s => cb(s.exists() ? s.data() : null, s.metadata.fromCache), err),
  };
  dispatchEvent(new Event('cc-fb-ready'));
}
