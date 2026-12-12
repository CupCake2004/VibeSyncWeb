/* Configurația Firebase a proiectului VibeSync.
   1. Firebase Console → Project settings → General → Your apps → Web app → copiază obiectul firebaseConfig aici.
   2. Authentication → Sign-in method → activează „Email/Password”.
   3. Firestore Database → creează baza de date și publică regulile din firestore.rules.
   4. Contul de organizator: creează-l din site (Cont nou), apoi în Firestore, la users/<uid>, schimbă role în "organizer".
   Dacă pui null în loc de obiect, site-ul folosește modul local (conturi salvate doar în browserul acesta). */
window.VIBESYNC_FIREBASE = {
  apiKey: "AIzaSyCypKFqjtEC3vcw1EcMdPiFiMFaGq5dyoY",
  authDomain: "hackstage2026.firebaseapp.com",
  projectId: "hackstage2026",
  storageBucket: "hackstage2026.firebasestorage.app",
  messagingSenderId: "730719432997",
  appId: "1:730719432997:web:935d4afe476e37d3d82acc",
  measurementId: "G-FVJ9M63R1P",
  /* Notificările push: Firebase Console → Project settings → Cloud Messaging → Web Push certificates → Generate key pair,
     apoi lipește aici cheia publică. Goală = fără push (aplicația își arată singură alertele, ca înainte). */
  messagingVapidKey: "BELzIYrdqf9ZNpP-5w_C8xtQ1YSBLi3hVotIsVdKTNEd8zAvqW_pCuNNDrf8g6SfqAKQEuPreLxpEkHlSo4ubPo",
};
/* Exemplu:
window.VIBESYNC_FIREBASE = {
  apiKey: "...",
  authDomain: "proiectul-tau.firebaseapp.com",
  projectId: "proiectul-tau",
  storageBucket: "proiectul-tau.appspot.com",
  messagingSenderId: "...",
  appId: "...",
};
*/
