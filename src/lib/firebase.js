import { initializeApp } from "firebase/app";
import { getDatabase, connectDatabaseEmulator } from "firebase/database";
import { getAuth, signInAnonymously, connectAuthEmulator } from "firebase/auth";

const firebaseConfig = {
  apiKey: "AIzaSyBPzCNoGwXtxgIoyvM-xxoYqiR0_UYLphg",
  authDomain: "pacemark-4a279.firebaseapp.com",
  databaseURL: "https://pacemark-4a279-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "pacemark-4a279",
  storageBucket: "pacemark-4a279.firebasestorage.app",
  messagingSenderId: "990483866016",
  appId: "1:990483866016:web:af9bb3e0f3408323ad04c5"
};

// Firebaseの初期化
// An emulator-only build never uses the production project's endpoints.
const emulator = import.meta.env.VITE_FIREBASE_EMULATOR === '1';
const app = initializeApp(emulator ? {
  apiKey: 'demo-pacemark-key', authDomain: 'demo-pacemark.firebaseapp.com',
  projectId: 'demo-pacemark', databaseURL: 'https://demo-pacemark-default-rtdb.firebaseio.com'
} : firebaseConfig);

// Realtime Databaseの機能をエクスポート（他のファイルで使えるようにする）
export const db = getDatabase(app);

const auth = getAuth(app);
if (emulator) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  connectDatabaseEmulator(db, '127.0.0.1', 9000);
}
let signingIn;
export async function ensureIdentity() {
  await auth.authStateReady();
  if (auth.currentUser) return auth.currentUser.uid;
  if (!signingIn) signingIn = signInAnonymously(auth).finally(() => { signingIn = undefined; });
  return (await signingIn).user.uid;
}
