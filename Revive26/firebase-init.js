(() => {
  const firebaseConfig = {
    apiKey: "AIzaSyDbtFsINsMedvAFCsl5af9rrtoetUp5P_8",
    authDomain: "jesusyouthplpy.firebaseapp.com",
    projectId: "jesusyouthplpy",
    storageBucket: "jesusyouthplpy.firebasestorage.app",
    messagingSenderId: "403144577344",
    appId: "1:403144577344:web:dd3c1037c21a5037b3eaa5",
    measurementId: "G-PQG3DL1W8Z"
  };

  const useEmulator = new URLSearchParams(window.location.search).get('emulator') === '1';
  firebase.initializeApp({
    ...firebaseConfig,
    projectId: useEmulator ? 'demo-revive26' : firebaseConfig.projectId
  });

  const db = firebase.firestore();
  const auth = typeof firebase.auth === 'function' ? firebase.auth() : null;

  if (useEmulator) {
    db.useEmulator('127.0.0.1', 8080);
    if (auth) auth.useEmulator('http://127.0.0.1:9099', { disableWarnings: true });
  }

  window.reviveDb = db;
  window.reviveAuth = auth;
})();
