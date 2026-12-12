"use strict";

/* Conturile VibeSync.
   Cu firebase-config.js completat: Firebase Authentication (email + parolă) și rolul din Firestore, la users/<uid>.
   Fără configurație: mod local, cu conturile salvate în browserul acesta (pentru prezentări și teste).
   Restul site-ului folosește doar window.vsAuth: user, onChange, signIn, signUp, signOut, remembers.
   „Rămâi conectat” (signIn / signUp cu { remember }): bifat, sesiunea rămâne și după ce închizi browserul; debifat, se
   termină odată cu browserul (Firebase: browserSessionPersistence; contul local: sessionStorage). Alegerea se ține
   minte, ca bifa să fie la fel data viitoare. */
window.vsAuth = (() => {
  const config = window.VIBESYNC_FIREBASE;
  const mode = config && config.apiKey ? "firebase" : "local";
  const listeners = new Set();
  const api = { mode, user: null, ready: null, onChange, signIn, signUp, signOut, remembers };
  let firebase = null;

  function emit(user) {
    api.user = user;
    listeners.forEach(listener => { try { listener(user); } catch (error) { console.error(error); } });
  }
  function onChange(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }

  /* Mesajele de eroare, pe înțelesul oricui. */
  const messages = {
    "auth/invalid-email": "Adresa de email nu e validă.",
    "auth/missing-password": "Scrie parola.",
    "auth/weak-password": "Parola trebuie să aibă cel puțin 6 caractere.",
    "auth/email-already-in-use": "Există deja un cont cu adresa asta. Intră în cont.",
    "auth/invalid-credential": "Email sau parolă greșită.",
    "auth/wrong-password": "Email sau parolă greșită.",
    "auth/user-not-found": "Email sau parolă greșită.",
    "auth/too-many-requests": "Prea multe încercări. Mai încearcă peste câteva minute.",
    "auth/network-request-failed": "Nu există conexiune la internet.",
    "auth/operation-not-allowed": "Login-ul cu email nu e activat în Firebase (Authentication → Sign-in method).",
    "auth/configuration-not-found": "Firebase Authentication nu e pornit în proiect (Authentication → Get started).",
  };
  const fail = code => { const error = new Error(messages[code] || "Nu a mers. Încearcă din nou."); error.code = code; throw error; };
  const check = (email, password) => {
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) fail("auth/invalid-email");
    if (!password) fail("auth/missing-password");
    if (password.length < 6) fail("auth/weak-password");
  };

  /* ---------------- Firebase ---------------- */
  const SDK = "https://www.gstatic.com/firebasejs/11.0.2/";
  async function startFirebase() {
    const [{ initializeApp }, auth, store] = await Promise.all([
      import(SDK + "firebase-app.js"), import(SDK + "firebase-auth.js"), import(SDK + "firebase-firestore.js"),
    ]);
    const app = initializeApp(config);
    firebase = { app, auth, store, a: auth.getAuth(app), db: store.getFirestore(app), SDK };
    api.firebase = firebase; /* api.js folosește aceeași conexiune pentru SOS, Amintiri și Moment */
    await new Promise(resolve => {
      auth.onAuthStateChanged(firebase.a, async account => {
        emit(account ? await profile(account) : null);
        resolve();
        if (account) syncRole(account);
      });
    });
  }
  /* Rolul de organizator îl pune serverul (funcția syncRole, pentru adresele din ORGANIZER_EMAILS), nu telefonul.
     Dacă s-a schimbat, tokenul se reîmprospătează (regulile citesc rolul din el) și aplicația trece pe noul rol.
     Fără Cloud Functions publicate nu se întâmplă nimic: rolul rămâne cel din users/<uid>. */
  async function syncRole(account) {
    try {
      await window.vsApi?.lib.start();
      const result = await window.vsApi.lib.call("syncRole");
      if (result.refresh) await account.getIdToken(true);
      const me = api.user, staff = Boolean(me?.staff || result.staff);
      if (me?.uid === account.uid && (me.role !== result.role || Boolean(me.staff) !== staff)) emit({ ...me, role: result.role, staff });
    } catch { /* funcțiile nu sunt publicate încă */ }
  }
  async function profile(account, name = "") {
    const { doc, getDoc, setDoc, serverTimestamp } = firebase.store;
    const ref = doc(firebase.db, "users", account.uid);
    /* staff: contul e în echipa de pe teren (staff/<uid>, pus de organizator sau cu codul echipei). Doar pentru ce pagină
       se deschide; drepturile le verifică regulile din Firestore. */
    const [snap, staff] = await Promise.all([
      getDoc(ref).catch(error => { console.warn("Profilul nu s-a putut citi", error); return null; }),
      getDoc(doc(firebase.db, "staff", account.uid)).then(item => item.exists(), () => false),
    ]);
    if (snap && snap.exists()) {
      const data = snap.data();
      return { uid: account.uid, email: account.email, name: data.name || account.displayName || account.email, role: data.role === "organizer" ? "organizer" : "participant", staff };
    }
    const fresh = { name: name || account.displayName || account.email.split("@")[0], email: account.email, role: "participant", createdAt: serverTimestamp() };
    try { await setDoc(ref, fresh); } catch (error) { console.warn("Profilul nu s-a putut salva", error); }
    return { uid: account.uid, email: account.email, name: fresh.name, role: "participant", staff };
  }

  /* ---------------- Mod local ---------------- */
  const KEY = "vibesync-local-accounts", SESSION = "vibesync-local-session";

  /* ---------------- Rămâi conectat ---------------- */
  const REMEMBER = "vibesync-remember";
  function remembers() { try { return localStorage.getItem(REMEMBER) !== "0"; } catch { return true; } }
  /* Sesiunea contului local: în localStorage dacă rămâi conectat, altfel în sessionStorage. */
  const session = {
    get(key) { try { return sessionStorage.getItem(key) ?? localStorage.getItem(key); } catch { return null; } },
    set(key, value) {
      try {
        (remembers() ? sessionStorage : localStorage).removeItem(key);
        (remembers() ? localStorage : sessionStorage).setItem(key, value);
      } catch { /* stocare blocată: sesiunea ține cât pagina */ }
    },
    clear() {
      for (const key of [SESSION, SESSION + "-uid", SESSION + "-error"]) {
        try { localStorage.removeItem(key); sessionStorage.removeItem(key); } catch {}
      }
    },
  };
  async function keep(remember) {
    try { localStorage.setItem(REMEMBER, remember ? "1" : "0"); } catch {}
    if (mode !== "firebase" || !firebase) return;
    const { setPersistence, browserLocalPersistence, browserSessionPersistence } = firebase.auth;
    try { await setPersistence(firebase.a, remember ? browserLocalPersistence : browserSessionPersistence); }
    catch (error) { console.warn("Alegerea „Rămâi conectat” nu s-a putut aplica", error); }
  }
  async function hash(text) {
    if (!crypto.subtle) return "plain:" + text;
    const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("vibesync:" + text));
    return [...new Uint8Array(bytes)].map(byte => byte.toString(16).padStart(2, "0")).join("");
  }
  function accounts() {
    try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch { return []; }
  }
  function saveAccounts(list) { localStorage.setItem(KEY, JSON.stringify(list)); }
  const pub = account => account && { uid: account.uid, email: account.email, name: account.name, role: account.role, staff: Boolean(account.staff) };
  /* Numele scurte („admin”, „staff”: auth-local-seed.js) și parolele lor de dinainte, sub 6 caractere. Firebase cere cel
     puțin 6, așa că parola scurtă se prelungește mereu la fel; după ce se schimbă, se folosește exact cum e scrisă. */
  const LOGINS = window.VIBESYNC_LOGINS || {};
  const teamEmail = email => Object.values(LOGINS).includes(email);
  const firebasePassword = (email, password) => teamEmail(email) && password.length < 6 ? "vibesync-" + password : password;
  const WEAK = "vibesync-weak-password";
  const setWeak = weak => { try { localStorage.setItem(WEAK, weak ? "1" : "0"); } catch {} };
  /* Contul echipei are încă parola demo? (ca pagina Organizator să ceară schimbarea ei) */
  function weakPassword() {
    let flag = null;
    try { flag = localStorage.getItem(WEAK); } catch {}
    return teamEmail(api.user?.email || "") && flag !== "0";
  }
  async function startLocal() {
    const current = session.get(SESSION);
    emit(pub(accounts().find(account => account.uid === current)) || null);
  }

  /* ---------------- Acțiuni ---------------- */
  async function signIn(email, password, { remember = true } = {}) {
    email = String(email).trim().toLowerCase();
    if (!email || !password) fail(!email ? "auth/invalid-email" : "auth/missing-password");
    await api.ready;
    await keep(remember);
    email = LOGINS[email] || email;
    if (!email.includes("@")) fail("auth/invalid-credential");
    if (mode === "firebase") {
      try {
        const { user } = await firebase.auth.signInWithEmailAndPassword(firebase.a, email, firebasePassword(email, password));
        if (teamEmail(email)) setWeak(password.length < 6);
        const result = await profile(user);
        emit(result);
        return result;
      } catch (error) { fail(error.code); }
    }
    const account = accounts().find(item => item.email === email);
    if (!account || account.hash !== await hash(password)) fail("auth/invalid-credential");
    session.set(SESSION, account.uid);
    emit(pub(account));
    return pub(account);
  }
  /* Intrarea de pe pagina Organizator (organizator.html): lasă să treacă doar un cont de organizator care chiar e conectat la Firebase.
     Altfel iese imediat din cont și spune de ce, ca să nu rămână o sesiune pe jumătate (panoul ar arăta, dar nimic nu s-ar salva). */
  async function signInOrganizer(login, password, options) {
    let user = await signIn(login, password, options);
    if (user.role !== "organizer" && mode === "firebase" && firebase?.a.currentUser) {
      await syncRole(firebase.a.currentUser);   /* rolul din ORGANIZER_EMAILS poate veni abia acum */
      user = api.user || user;
    }
    if (user.role !== "organizer") {
      await signOut().catch(() => {});
      const error = new Error("Contul acesta nu are drept de organizator.");
      error.code = "vs/not-organizer";
      throw error;
    }
    return user;
  }
  api.signInOrganizer = signInOrganizer;

  /* Parola nouă a contului conectat: Firebase cere întâi parola de acum. Celelalte dispozitive ies singure din cont. */
  async function changePassword(current, next) {
    const account = mode === "firebase" ? firebase?.a.currentUser : null;
    if (!account) throw new Error("Intră din nou în cont, apoi schimbă parola.");
    if (next.length < 10) throw new Error("Parola nouă trebuie să aibă cel puțin 10 caractere.");
    const { EmailAuthProvider, reauthenticateWithCredential, updatePassword } = firebase.auth;
    try {
      await reauthenticateWithCredential(account, EmailAuthProvider.credential(account.email, firebasePassword(account.email, current)));
      await updatePassword(account, next);
    } catch (error) {
      if (["auth/invalid-credential", "auth/wrong-password"].includes(error.code)) throw new Error("Parola de acum nu e bună.");
      fail(error.code);
    }
    setWeak(false);
  }
  Object.assign(api, { changePassword, weakPassword });

  async function signUp(name, email, password, { remember = true } = {}) {
    email = String(email).trim().toLowerCase();
    name = String(name).trim();
    check(email, password);
    await api.ready;
    await keep(remember);
    if (mode === "firebase") {
      try {
        const { user } = await firebase.auth.createUserWithEmailAndPassword(firebase.a, email, password);
        if (name) await firebase.auth.updateProfile(user, { displayName: name }).catch(() => {});
        const result = await profile(user, name);
        emit(result);
        return result;
      } catch (error) { fail(error.code); }
    }
    const list = accounts();
    if (list.some(item => item.email === email)) fail("auth/email-already-in-use");
    const account = { uid: "local-" + Math.random().toString(36).slice(2, 10), email, name: name || email.split("@")[0], role: "participant", hash: await hash(password) };
    list.push(account);
    saveAccounts(list);
    session.set(SESSION, account.uid);
    emit(pub(account));
    return pub(account);
  }
  async function signOut() {
    await api.ready;
    session.clear();
    if (mode === "firebase" && firebase.a.currentUser) await firebase.auth.signOut(firebase.a);
    emit(null);
  }

  api.ready = (mode === "firebase" ? startFirebase() : startLocal()).catch(error => {
    console.error("Autentificarea nu a pornit", error);
    emit(null);
  });
  return api;
})();
