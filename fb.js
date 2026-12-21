// Conexión con Firebase Firestore. Si config.js no tiene datos, la app guarda solo en el navegador.
import { CONFIG } from './config.js?v=3';

const V = '13.4.0';
if (CONFIG && CONFIG.projectId) {
  const { initializeApp } = await import(`https://www.gstatic.com/firebasejs/${V}/firebase-app.js`);
  const { initializeFirestore, persistentLocalCache, doc, setDoc, deleteDoc, onSnapshot, writeBatch, arrayUnion, arrayRemove } =
    await import(`https://www.gstatic.com/firebasejs/${V}/firebase-firestore.js`);
  const app = initializeApp(CONFIG);
  let db;
  try { db = initializeFirestore(app, { localCache: persistentLocalCache() }); }
  catch (e) { db = initializeFirestore(app, {}); }
  const ref = id => doc(db, 'juntadas', id);
  window.ccFB = {
    set: (id, m) => setDoc(ref(id), m),
    del: id => deleteDoc(ref(id)),
    // Aplica solo los cambios: saca los renglones viejos y suma los nuevos, sin pisar lo que cargaron otros.
    apply: (id, { set, rem, add }) => {
      const b = writeBatch(db), r = ref(id), first = { ...set }, second = {};
      for (const f in rem) first[f] = arrayRemove(...rem[f]);
      for (const f in add) second[f] = arrayUnion(...add[f]);
      b.update(r, first);
      if (Object.keys(second).length) b.update(r, second);
      return b.commit();
    },
    watch: (id, cb, err) => onSnapshot(ref(id), { includeMetadataChanges: false },
      s => cb(s.exists() ? s.data() : null, s.metadata.fromCache), err),
  };
  dispatchEvent(new Event('cc-fb-ready'));
}
