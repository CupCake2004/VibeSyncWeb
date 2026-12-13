# Audit funcțional VibeSync
13 decembrie 2026

Auditul acoperă cele 52 de funcții din [inventarul proiectului](lista-functiilor.docx), plus fluxurile Staff și publicarea. Baza Git este `55a62ed3`. Auditul include cele 13 fișiere PWA modificate local, confirmate identice cu fișierele servite public.

## Ce am verificat

| Suprafață | Rezultat |
| --- | --- |
| Site public pe desktop | Se deschid intrarea, turul hărții, Programul, Artiștii, Ghidul și Biletele. Contul cere autentificare pentru vizitatori. Harta vie a inițializat controalele și a schimbat festivalul între Beach, Please! și NIBIRU. |
| PWA publică | Acasă a încărcat vremea reală, toate cele cinci file s-au deschis, iar navigarea a funcționat pentru Hartă, Bilete, Cozi, Ghid, Trusă, GPS și Notificări. Am deschis dialogul SOS. După o vizită online, Acasă, harta de bază și Programul au pornit cu internetul oprit în Chrome. |
| Android | Am recompilat sursa curentă într-un director temporar și au trecut cele șapte teste MeshRouter. În emulator, APK-ul de audit a pornit în Acasă cu internetul oprit, a încărcat macheta inclusă, a afișat toate cele 18 unelte și a revenit din hartă. APK-ul distribuit anterior rămâne diferit de sursa curentă în 12 fișiere împachetate. |
| Cloud Functions | Cele 25 de nume din [intrarea backendului](../backend/functions/index.js) apar toate în inventarul proiectului Firebase. Reviziile rulate și funcționarea fiecărui serviciu extern rămân de verificat separat. |
| Reguli și cod | 121 de teste Node au trecut. Am verificat sintaxa a 144 de fișiere JavaScript și existența a 352 de referințe statice din șapte pagini HTML și 64 de foi de stil. Suitele Firestore pentru Amintiri, SOS și Trusă au trecut în proiectul local `demo-vibesync`. Un test separat a validat scrierea programului de către organizator, citirea de către public, intrarea Staff cu cod, raportul, răspunsul, difuzarea și refuzul accesului unui participant la mesajele Staff. |
| Organizator, Staff și SOS live | Paginile publice se deschid și solicită accesul potrivit unui vizitator. Operațiunile cu roluri reale, de la un dispozitiv la altul, rămân de validat într-un mediu de test. |

Verificările din producție au folosit paginile publice și inventarul Firebase. Scrierile de test pentru SOS, roluri și alerte au rulat local. Plățile, livrarea push, camera și funcțiile hardware rămân acoperite la nivelul precizat în inventar.

## Priorități

| Nivel | Ce am găsit | Ce mai trebuie făcut |
| --- | --- | --- |
| P0 | Site-ul public a servit scriptul cu date de conectare încorporate pentru un cont demo de organizator și unul de participant. Codul permite conectarea conturilor demo și prin Firebase. Am confirmat expunerea fișierului, iar starea conturilor asociate și drepturile lor reale rămân de verificat. | Izolează conturile demo de proiectul public. Verifică și rotește credențialele expuse, revocă sesiunile afectate și validează rolul pe server. [Fluxul de autentificare](../backend/cont/auth.js) · [MITRE CWE-798](https://cwe.mitre.org/data/definitions/798) · [Firebase, roluri](https://firebase.google.com/docs/auth/admin/custom-claims) |
| P0 | Anunțul de program folosește canalul meteo. Într-un test local, anunțul informativ a dezactivat o alertă activă de nivel „pericol”. Bifa de anunțare este citită după redesenarea formularului, care o inițializează din nou bifată. | Mută anunțurile de program pe un canal propriu. Citește opțiunea înainte de redesenare și testează păstrarea alertei meteo și publicarea fără notificare. [Panoul de program](../backend/organizator/organizator-hub.js) · [Scrierea alertelor](../backend/functions/src/meteo.js) |
| P0 | În regulile Storage din repo, fișierele Amintiri pot fi citite public. Restricțiile feedului operează separat, în Firestore. Configurarea efectivă din producție și linkurile deja emise rămân de verificat. | Aliniază accesul la fișiere cu accesul la feed. Adaugă teste Storage pentru vizitator, participant cu drepturi și autor, pentru imaginea principală și selfie. [Regulile Storage](../backend/firebase/storage.rules) · [Regulile Firestore](../backend/firebase/firestore.rules) · [Firebase, acces la fișiere](https://firebase.google.com/docs/storage/security/rules-conditions) |
| P1 | Într-un profil Chrome nou, serviciul local de push a fost înregistrat din PWA. După deschiderea hărții pe desktop, înregistrarea push a dispărut. Codul turului dezînregistrează toți workerii originii. | Restrânge curățarea la vechiul worker al turului. Testează că workerii de PWA și push rămân înregistrați după navigarea prin desktop, telefon și PWA. [Turul desktop](../backend/harta/journey.js) · [Înregistrarea push](../backend/comun/push.js) |
| P1 | „Transferă” afișează un mesaj demo. Delegarea persistă în browser, iar profilul și preferințele folosesc aceeași stocare locală. Biletele plătite și soldul folosesc backendul de plăți. | Leagă transferul și delegarea de un drept verificat pe server, cu acceptare și revocare. Separă datele locale pe cont și decide ce preferințe trebuie sincronizate. [Cont](../backend/cont/cont.js) · [Delegare](../backend/cont/delegare.js) |
| P1 | Stripe este limitat în cod la chei de test. Confirmarea pornește din pagina de revenire, iar intrarea Cloud Functions inspectată are funcții de checkout și confirmare. | Validează plata reușită urmată de închiderea browserului înainte de revenire. Adaugă confirmarea prin webhook și testează emiterea o singură dată, inclusiv la reluări. [Backend plăți](../backend/functions/src/plata.js) · [Revenirea din checkout](../backend/bilete/stripe-plata.js) · [Stripe, livrarea comenzilor](https://docs.stripe.com/payments/existing-customers?platform=web&ui=stripe-hosted#handle-post-payment-events) |
| P1 | Modelul festivalului folosește ora fixă `19:45` pentru parte din indicatoarele de program și aglomerație. Funcțiile programate de pe server folosesc timp real. | Separă ceasul demonstrativ de ceasul live și verifică miezul nopții, schimbarea zilei și festivalul ales. [Modelul festivalului](../backend/comun/festival.js) · [Funcțiile programate](../backend/functions/index.js) |
| P1 | Hosting servește ultimele 13 fișiere PWA, iar GitHub este încă la versiunea de bază a auditului. APK-ul disponibil are interfață mai veche. | Sincronizează sursa publicată cu Git. Construiește și identifică APK-ul din același commit și notează reviziile de Hosting, Functions și reguli folosite la test. [Împachetarea Android](../android/app/build.gradle.kts) |
| P2 | Documentația încă indică „Mai multe” și „Cont → Notificări”. În PWA sunt la Acasă → Alte funcții și la clopoțelul din antet. Părți din panoul vechi au încă date exemplificative. | Actualizează traseele din ghid și din scenariul de prezentare. Etichetează zonele demo și intrarea de administrare folosită la test. [README](../README.md) · [Ghidul de jurizare](../jurizare/JURIZARE.md) |

## Cum se leagă funcțiile

| Ce pornește fluxul | Ce transportă sau calculează datele | Unde apare rezultatul |
| --- | --- | --- |
| Organizatorul schimbă un concert sau o zi de artiști | Documentele Firestore `program` și ascultătorul programului live | Program, Artiști, concerte salvate, alternative și remindere. [Program live](../backend/program/program-live.js) |
| Participantul salvează un concert | Program, hartă, traseu și estimare de aglomerație. Cu cont, reminderele ajung la jobul programat | Planul meu, ora de plecare și notificarea. [Remindere](../backend/remindere/remindere.js) |
| Participantul postează o amintire | Fișierul în Storage, metadatele și interacțiunile în Firestore, funcții de contabilizare | Feed mobil și web, Recap, Wrapped, Impact și raport pentru artist. [API Amintiri](../backend/amintiri/amintiri-api.js) |
| Organizatorul pornește Momentul, surpriza sau o alertă | Cloud Functions, documente Firestore și notificări push | Acasă, Amintiri și notificări. Staff ascultă propriul flux și alerta activă. Panoul poate retransmite mesajul către echipă. [Funcții](../backend/functions/index.js) |
| Participantul cere ajutor | Raport SOS, identificator de cerere, bon de primire și actualizări de stare. Android are și transport Bluetooth | Panou SOS live și confirmare în telefon. [API SOS](../backend/sos/sos-api.js) · [Android](../android/README.md) |
| Staff raportează sau baza transmite un mesaj | Cod de echipă, rapoarte, răspunsuri și mesaje, în Firestore | Staff și Organizator → Echipa. Ocuparea raportată intră și în datele zonelor. [Staff](../backend/staff/staff.js) |
| Organizatorul, un senzor sau o cameră transmite o măsurătoare | Ocupare și cozi, cu sursa fiecărei valori. Modelul de prognoză folosește programul și aceste intrări | Harta, Pulsul, prognoza pe 15 minute, panoul și sugestiile Happy Hour. [Ocupare](../backend/aglomeratie/ocupare-api.js) · [Model](../backend/aglomeratie/intelligence.js) |
| Participantul plătește în Stripe de test | Cloud Functions confirmă sesiunea și scrie drepturile aferente | Comandă, bilet și QR, sold sau upgrade. Biletul influențează și accesul la feed. [Plăți](../backend/functions/src/plata.js) |
| Participantul folosește GPS, camera, microfonul ori senzori Android | Jurnal în browser, calcule locale și, pentru funcțiile care partajează, Firebase sau legătura nativă | Hartă, Recap, Wrapped, Trusă și schimburi între dispozitive. [Trusa](../backend/trusa/trusa-telefon.js) |

## Inventar complet

**UI publică** înseamnă că am deschis funcția sau traseul ei pe site. **Test local** înseamnă că testele unitare, emulatorul sau aplicația Android de audit au verificat partea indicată. **De validat** marchează un flux, o integrare sau un dispozitiv pentru care verificarea completă rămâne deschisă.

### Participant

| Nr. | Funcție | Stare și legătură |
| --- | --- | --- |
| 1 | Harta festivalului | UI publică pe web și PWA. Harta de bază a pornit offline în PWA și în emulatorul Android. Rutele folosesc pozițiile scenelor și aglomerația. |
| 2 | Programul și planul meu | UI publică și logică de traseu testată. Programul live vine de la organizator prin Firestore. |
| 3 | Concerte mutate sau anulate | Alternativele și conflictele sunt testate local. Anunțul organizatorului are problema de canal din priorități. |
| 4 | Remindere „pleacă acum” | Calculul și jobul sunt testate. Livrarea push, permisiunea și comportamentul cu aplicația închisă rămân de testat. |
| 5 | Artiști | UI publică pe desktop. Împarte documentul de program cu panoul organizatorului. |
| 6 | Ghid | UI publică pe web și PWA. Include legături spre hartă și siguranță. |
| 7 | Bilete și plată | Catalog public, funcții publicate și teste locale de logică. Checkout și rambursare cap-coadă în Stripe de test rămân de verificat. |
| 8 | Contul meu | Fila PWA se deschide public și cere autentificare. Biletele, QR-ul și brățara depind de cont și de backendul plăților. Generatorul QR este testat local. |
| 9 | Delegare și transfer | Parțial. Delegarea e locală în browser, iar transferul este demo. |
| 10 | Momentul VibeSync | UI Amintiri și teste pentru interval, declanșare și contabilizare. Cameră dublă → upload → feed → Impact pe două dispozitive rămâne de testat. |
| 11 | Reacții și comentarii | Reguli de citire și scriere verificate în emulator, inclusiv operațiuni autorizate și refuzuri. |
| 12 | Recap | Logica de agregare și calendarul au teste. Exportul pe telefoane reale rămâne de probat. |
| 13 | Wrapped | Statistici și rezumat de festival testate local. Redarea și partajarea filmului rămân de verificat pe dispozitive. |
| 14 | Gașca mea | Fila PWA și logica notificărilor sunt verificate. Intrarea prin cod, pozițiile și „M-am pierdut” între două conturi rămân de probat cap-coadă. |
| 15 | Cozi live | UI publică și calcule testate. Raportare → citire → rută rămâne de verificat cu sesiuni separate. |
| 16 | Vreme și alertă meteo | Prognoza reală s-a afișat în PWA. Canalul de alertare are un conflict confirmat cu anunțurile de program. |
| 17 | Concert-surpriză | Funcțiile există și au teste. Vizibilitatea și push-ul între organizator și două telefoane rămân de probat. |
| 18 | SOS | Dialog public. Crearea anonimă, bonul, confidențialitatea GPS și respingerea duplicatelor au trecut în emulator. Validarea cu echipa și două telefoane rămâne deschisă. |
| 19 | Pulsul festivalului | Codul combină ocuparea măsurată cu valori de rezervă. Sursa și actualizarea măsurătorilor trebuie verificate pe teren. |
| 20 | Festival Intelligence | Simularea și calculele de aglomerație au teste locale. Precizia pe mulțime reală rămâne de calibrat. |
| 21 | Jurnal GPS | UI publică și calcule locale. Geolocația, traseul în mers și consumul bateriei rămân de testat pe dispozitive. |
| 22 | Cum se vede de aici | Perspectivele sunt clipuri legate de scenă și zonă. Redarea tuturor clipurilor, inclusiv în Safari, rămâne de verificat. |
| 23 | Notificări | Clopoțelul și revenirea funcționează în PWA. Intrarea de desktop a eliminat în test workerul push. Android închis rămâne incomplet pentru FCM. |
| 24 | Română și engleză | Dicționarul are teste. Traducerile tuturor ecranelor și textelor dinamice rămân de parcurs pe roluri. |

### Trusa de festival

Lista cu toate cele 18 unelte este vizibilă pe Android în emulator. Verificările individuale de mai jos arată ce parte a fost acoperită.

| Nr. | Unealtă | Stare și legătură |
| --- | --- | --- |
| 25 | Cort și mașină | Calculele GPS, pașii și direcția au teste. Precizia busolei și a barometrului cere teren. |
| 26 | Modul 3% | Ecranul de rezervă și controlul nativ există. Luminozitatea, autonomia și revenirea cer un telefon real. |
| 27 | Rețea fără semnal | MeshRouter are șapte teste trecute, pentru salturi, duplicare și prioritatea SOS. Transportul Bluetooth pe telefoane fizice rămâne de verificat. |
| 28 | Drum sigur | Regulile de grup au trecut în emulator. Plecarea și sosirea între două conturi rămân de probat. |
| 29 | Pierdute și găsite | Regulile de anunțuri și mesaje au trecut. Detectarea telefonului prin Bluetooth rămâne de testat fizic. |
| 30 | Detectarea căderii | Filtrarea are teste. Declanșările false și confirmarea pe senzori reali rămân de măsurat. |
| 31 | Apă și odihnă | Calculele au teste. Folosește punctele de apă și temperatura resimțită. |
| 32 | Show sincronizat | Formarea semnalului are teste. Sincronizarea ecranului și a lanternei între telefoane rămâne de probat. |
| 33 | Simte basul | Implementat pe intrare audio și vibrație. Microfonul și răspunsul haptic depind de dispozitiv și permisiuni. |
| 34 | Energia ta | Calculul are teste, iar regulile pentru semnale au trecut. Acuratețea în mulțime rămâne de validat. |
| 35 | Setlistul serii | Derivarea din program și locație are teste. Recunoașterea automată a pieselor după sunet lipsește. |
| 36 | Unde se aude bine | Calculele și regulile pentru raportări au trecut. Decibelii cer calibrare între modele de telefon. |
| 37 | Replay multi-unghi | Logica de aliniere audio are teste. Montajul și exportul cu mai multe clipuri reale rămân de probat. |
| 38 | Nota comună | Calculele de împărțire au teste. Schimbul NFC și Bluetooth rămâne de verificat fizic. |
| 39 | Contact rapid | Generatorul QR are teste. Citirea și schimbul NFC între dispozitive rămân de probat. |
| 40 | Geamănul muzical | Scorul și regulile de acces au trecut local. Potrivirea între conturi reale rămâne de testat. |
| 41 | Mesaj în nisip | Datele locale și regulile pentru mesaje au teste. Pragul GPS și publicarea opțională a pozei cer dispozitive reale. |
| 42 | Scena secretă | Deblocarea are teste, iar recompensa este marcată demo în UI. Prezența fizică prin Bluetooth rămâne de probat. |

### Organizator și Staff

| Nr. | Funcție | Stare și legătură |
| --- | --- | --- |
| 43 | Panoul | Poarta publică se deschide. Panoul conectat cu date reale de festival rămâne de parcurs cu rol de organizator. |
| 44 | Comenzi spre telefoane | Cloud Functions sunt listate și testele locale acoperă declanșarea. Alerta meteo necesită separare de program. |
| 45 | Impact | Calculele sunt testate. Creșterea cifrelor după o postare și o reacție pe alt dispozitiv rămâne de probat. |
| 46 | Raportul pentru artist | Calculul are teste. Raportul se validează cu postări pe o scenă controlată și se verifică împreună cu exportul. |
| 47 | SOS live | Poarta publică a trecut, iar acceptarea cererilor în Firestore este verificată local. Afișarea incidentului și statusul echipei între roluri rămân pentru testul integrat. |
| 48 | Schimbări de program | Scrierea ca organizator și citirea publică au trecut în emulator. Bifa de notificare și canalul de alerte au defectele documentate. |
| 49 | Aglomerație și cozi | Logica surselor și estimările au teste. Camera AI, raportarea Staff și valorile fizice necesită verificare pe teren. |
| 50 | Happy Hour | Calculele și regulile voucherelor au trecut local. Publicarea, revendicarea și folosirea ofertei rămân de testat între roluri. |
| 51 | Mesaje | Mesajele din panoul vechi sunt exemple. Fluxul real Staff ↔ Organizator are colecții separate pentru rapoarte, răspunsuri și anunțuri. |
| 52 | Harta vie 3D | Interfața publică și schimbarea festivalului au fost verificate. Este un simulator cu intrări live când sunt disponibile. |
| + | Staff și voluntari | Pagina publică de intrare se deschide. Fluxul cu cod, raport, răspuns și difuzare a trecut la nivelul regulilor Firestore. Rămâne proba UI cu două roluri. |

## Când putem bifa fluxurile ca verificate cap-coadă

1. **Acces și notificări.** Conturile de test sunt izolate de site-ul public, un anunț de program păstrează o alertă meteo activă, iar navigarea desktop păstrează serviciul push.
2. **Organizator și participant.** Din două sesiuni, organizatorul mută un concert, pornește un Moment și trimite un anunț. Participantul vede programul nou, postează și confirmă că apar cifrele potrivite în Impact.
3. **Staff și siguranță.** Pe mediul de test, voluntarul intră cu cod, trimite un raport și vede răspunsul. Un SOS de test ajunge la organizator, primește status și confirmare, apoi se repetă fără internet între două telefoane Android.
4. **Plăți și date private.** În Stripe de test, o comandă produce un singur bilet chiar dacă fereastra se închide înainte de revenire. Un cont separat rămâne fără acces la bilet, fotografii restricționate și date GPS private.
5. **Versiune comună.** Sursa din Git, Hosting, Functions, regulile active și APK-ul au versiuni identificabile. Matricea se reia pe Chrome Android, iPhone PWA și două dispozitive native pentru Bluetooth, NFC și senzori.
