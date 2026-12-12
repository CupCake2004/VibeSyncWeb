/* Setări VibeSync care se pot schimba dintr-un singur loc.
   organizerSimple: true  → partea de organizator e simplă, fără animații, fără efecte.
                    false → revine aspectul de dinainte (cu animații). Nimic nu se pierde.
   sosSms: numărul de telefon al echipei de siguranță pentru SMS când nu e internet (ex. "+40 7xx xxx xxx").
           Gol = pe telefon apare doar „Sună la 112”.
   bleAnchors: locurile fixe cu poziția știută (stâlpi de sunet, baruri), pentru găsirea celui care cere ajutor. Fiecare:
           { id: "codul Bluetooth, 16 caractere", sau bssid: "adresa Wi-Fi", lat: 43.9, lon: 28.6 }.
           Gol = se folosesc doar telefoanele din jur. */
window.VIBESYNC_SETTINGS = {
  organizerSimple: true,
  sosSms: "",
  bleAnchors: [],
};
