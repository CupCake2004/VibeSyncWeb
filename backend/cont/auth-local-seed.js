/* Numele scurte de utilizator ale conturilor echipei: „admin” scris la login înseamnă adresa de mai jos.
   Aici NU stă nicio parolă și nicio amprentă de parolă (fișierul e public): parola o verifică doar Firebase, iar rolul vine
   din Firestore (users/<uid>.role, staff/<uid>). Parola contului de organizator se schimbă din pagina Organizator. */
window.VIBESYNC_LOGINS = { admin: "admin@vibesync.local", staff: "staff@vibesync.local" };
