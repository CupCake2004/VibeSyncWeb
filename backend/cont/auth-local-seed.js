/* Contul de organizator încorporat (pentru prezentare): utilizator „admin”.
   Funcționează și cu Firebase pornit: participanții folosesc Firebase, iar acest cont intră direct ca organizator.
   Atenție: verificarea se face în browser, deci nu e o protecție reală. Pentru producție, folosește un cont Firebase
   cu role: "organizer" în Firestore și șterge contul de aici. Se păstrează doar amprenta parolei, nu parola. */
window.VIBESYNC_LOCAL_SEED = [
  { name: "Admin", username: "admin", email: "admin@vibesync.local", passwordHash: "7b2b300dc3a5090edaddebd48f2fb5a3251d1191aee66df3fe2ba14050f69e3b", role: "organizer" },
  /* Contul demo de staff: „staff” / „staff”. Serverul (syncRole, STAFF_EMAILS) îl pune singur în echipă, fără cod. */
  { name: "Staff demo", username: "staff", email: "staff@vibesync.local", passwordHash: "f84c44c2f702d02fd094ab716d496865e9ea3371581d805c27f6116ea04f2b6e", role: "participant" },
];
