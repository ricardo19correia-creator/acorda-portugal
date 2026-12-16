import { initializeApp, getApps, getApp, type FirebaseApp } from 'firebase/app'
import { getAuth, connectAuthEmulator, initializeAuth, indexedDBLocalPersistence, browserLocalPersistence, browserPopupRedirectResolver, GoogleAuthProvider, type Auth } from 'firebase/auth'
import {
  initializeFirestore,
  connectFirestoreEmulator,
  getFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  type Firestore,
} from 'firebase/firestore'
import { getDatabase, connectDatabaseEmulator, type Database } from 'firebase/database'

// Production auth redirects remain on our verified official domain. On a
// development or preview host, retain the original project's auth handler.
const LEGACY_AUTH_DOMAIN = "desafio-nacional-5fe71.firebaseapp.com"
const OFFICIAL_AUTH_DOMAIN = "acordaportugal.pt"
const officialHost = typeof window !== 'undefined' &&
  (window.location.hostname === OFFICIAL_AUTH_DOMAIN || window.location.hostname === "www.acordaportugal.pt")

const localGhostPilot = process.env.NODE_ENV === 'development' && process.env.NEXT_PUBLIC_ACORDA_GHOST_TEST === '1'
const localBrowser = typeof window !== 'undefined' && ['localhost','127.0.0.1'].includes(window.location.hostname)
export const firebaseConfig = localGhostPilot ? {
  apiKey: 'demo-acorda-rivais', authDomain: 'localhost',
  projectId: 'demo-acorda-rivais', databaseURL: 'http://127.0.0.1:9000?ns=demo-acorda-rivais',
  storageBucket: 'demo-acorda-rivais.invalid', appId: 'demo-acorda-rivais',
} : {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY || "AIzaSyAitsm_neLuW95B5spzFIyjzhJWUeF3FzE",
  authDomain: officialHost ? OFFICIAL_AUTH_DOMAIN : LEGACY_AUTH_DOMAIN,
  databaseURL: process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL || "https://desafio-nacional-5fe71-default-rtdb.firebaseio.com",
  projectId: "desafio-nacional-5fe71",
  storageBucket: "desafio-nacional-5fe71.firebasestorage.app",
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || "130539395859",
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID || "1:130539395859:web:e3b8153477ae41d6fe98e6",
}

export const app: FirebaseApp = !getApps().length ? initializeApp(firebaseConfig) : getApp()
// Android WebView cold starts must restore durable credentials, not sessionStorage.
function initializePlayerAuth(): Auth {
  if (typeof window === 'undefined') return getAuth(app)
  try {
    return initializeAuth(app, {
      persistence: [indexedDBLocalPersistence, browserLocalPersistence],
      popupRedirectResolver: browserPopupRedirectResolver,
    })
  } catch {
    // Firebase may already be initialized during a client hot reload.
    return getAuth(app)
  }
}
export const auth: Auth = initializePlayerAuth()
if (localGhostPilot && localBrowser && !auth.emulatorConfig) connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })

let firestoreInstance: Firestore
try {
  if (typeof window !== 'undefined' && !localGhostPilot) {
    firestoreInstance = initializeFirestore(app, {
      localCache: persistentLocalCache({
        tabManager: persistentMultipleTabManager(),
      }),
    })
  } else {
    firestoreInstance = getFirestore(app)
  }
} catch {
  firestoreInstance = getFirestore(app)
}

export const db: Firestore = firestoreInstance
const emulatorState = globalThis as typeof globalThis & { __acordaGhostDb?: Firestore; __acordaGhostRtdb?: Database }
if (localGhostPilot && localBrowser && emulatorState.__acordaGhostDb !== db) {
  connectFirestoreEmulator(db, '127.0.0.1', 8080)
  emulatorState.__acordaGhostDb = db
}

export const rtdb: Database = getDatabase(app, firebaseConfig.databaseURL)
if (localGhostPilot && localBrowser && emulatorState.__acordaGhostRtdb !== rtdb) {
  connectDatabaseEmulator(rtdb, '127.0.0.1', 9000)
  emulatorState.__acordaGhostRtdb = rtdb
}

export const googleProvider = new GoogleAuthProvider()
googleProvider.setCustomParameters({ prompt: 'select_account' })

export default app
