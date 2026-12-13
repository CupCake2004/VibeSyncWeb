# VibeSync pentru Android

Aplicația deschide varianta de telefon a site-ului (`frontend/mobile.html`), din fișierele puse în ea la compilare, deci pornește și fără internet. Pe lângă ce știe site-ul, adaugă ce un browser nu poate: rețeaua Bluetooth dintre telefoane, NFC, busola, barometrul, lanterna și puterea vibrației.

## Cum o compilezi

Deschide folderul `android/` în Android Studio și apasă Run, sau din terminal:

```
cd android
.\gradlew.bat :app:assembleDebug
```

Fișierul de instalat iese în `android/app/build/outputs/apk/debug/app-debug.apk`. Dacă schimbi site-ul, compilează din nou: aplicația are propria copie a paginilor. Testele rețelei: `.\gradlew.bat :app:testDebugUnitTest`.

**Fără Android Studio:** GitHub o construiește singur la fiecare schimbare din `android/` sau de mână, din Actions → „Aplicația
Android” → Run workflow (`.github/workflows/android.yml`). Fișierul de instalat e jos pe pagina rulării, la Artifacts.

## Ce face fiecare fișier

| Fișier | Rol |
|---|---|
| `MainActivity.kt` | pagina, permisiunile, alegerea fișierelor, butonul „înapoi”, linkurile |
| `Bridge.kt` | comenzile pe care pagina le cere telefonului; obiectul `vsAndroid` ajunge doar la `hackstage2026.web.app` |
| `MeshService.kt` | rețeaua fără semnal: Google Nearby Connections (P2P_CLUSTER) și semnalul Bluetooth LE, și cu ecranul stins |
| `MeshRouter.kt` | regulile rețelei: cel mult 6 salturi, fiecare mesaj o singură dată, SOS-ul primul, mesajele se păstrează 15 minute |
| `NfcShare.kt` | schimb prin atingere (HCE), în ambele sensuri |
| `Sensors.kt` | busola și câmpul magnetic, barometrul, mișcarea, distanța Wi-Fi RTT |

## Comenzi și evenimente (`backend/trusa/nativ.js`)

- Comenzi: `info`, `mesh.start`, `mesh.stop`, `mesh.state`, `mesh.send`, `mesh.power`, `rtt`, `heading.start/stop`, `pressure.start/stop`, `motion.start/stop`, `torch`, `vibrate`, `screen`, `awake`, `nfc.start/stop`, `qr.read`, `contact`, `share`, `notify`, `file.open/part/share`.
- Evenimente: `mesh` (starea), `packet` (mesaj primit), `near` (telefon auzit, cu RSSI), `heading`, `pressure`, `motion`, `nfc`.

## SOS fără internet

1. Telefonul care cere ajutor nu are internet: cererea rămâne salvată pe el și pleacă și prin rețeaua Bluetooth.
2. Dacă nu are GPS, întreabă telefoanele din jur unde sunt și cât de tare îl aud, apoi își calculează locul (trilaterație ponderată și filtru Kalman extins, `backend/trusa/nucleu.js`).
3. Primul telefon cu internet trimite cererea la server cu același număr (`requestId`), deci nu se numără de două ori.
4. Confirmarea vine înapoi prin rețea. Telefonul tot încearcă și singur, până primește răspunsul serverului.

## Ce trebuie știut

- Distanța din Bluetooth (RSSI) e aproximativă în mulțime. Precizia de 1–1,5 m cere routere Wi-Fi cu RTT (802.11mc) sau ancore cu poziția știută, trecute la `bleAnchors` în `backend/comun/vibesync-settings.js`. În simulări calculele ajung acolo; pe teren trebuie măsurat.
- ARCore nu e folosit: ancorele lui vizuale nu se păstrează de la o zi la alta fără internet. Busola, GPS-ul, pașii și câmpul magnetic fac drumul înapoi la cort, iar săgeata poate sta peste imaginea camerei.
- Recunoașterea pieselor după sunet cere un serviciu plătit (ACRCloud, AudD). Setlistul se face din program și din locul tău.
- Notificările trimise de server cu aplicația închisă cer înregistrarea aplicației Android în Firebase (`google-services.json`).
- APK-ul de acum e de probă (debug). Pentru Google Play trebuie semnat cu o cheie proprie.
