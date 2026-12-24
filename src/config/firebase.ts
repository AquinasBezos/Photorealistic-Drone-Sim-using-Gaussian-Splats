import type { FirebaseOptions } from 'firebase/app';
/**
 * The project that keeps the lobbies. The values come from the Firebase console (docs/FIREBASE.md says where they are).
 * They are not secret: they only say which project to talk to. What people may do is decided by firebase/database.rules.json.
 * null: no online lobbies. The dev server then keeps lobbies in this browser, so the screens can still be tried.
 */
export const FIREBASE: FirebaseOptions | null = {
  apiKey: 'AIzaSyDNwc01BeKY9r6ZBMPEv1KgHqlJjtoDWzw',
  authDomain: 'dyson-centre-whoop-sim.firebaseapp.com',
  databaseURL: 'https://dyson-centre-whoop-sim-default-rtdb.europe-west1.firebasedatabase.app',
  projectId: 'dyson-centre-whoop-sim',
  storageBucket: 'dyson-centre-whoop-sim.firebasestorage.app',
  messagingSenderId: '982101976083',
  appId: '1:982101976083:web:63de59651dee2d6669cbe6',
};
