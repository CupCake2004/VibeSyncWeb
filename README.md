# VibeSync

Aplicația festivalului (Beach, Please! / NIBIRU), împărțită în două părți principale:

- **`frontend/`** – designul: paginile HTML, stilurile CSS, imaginile și efectele vizuale (animații, fundal, iconițe).
- **`backend/`** – funcționalitatea: datele festivalului, logica fiecărei pagini, contul, backend-ul Firebase și regulile lui.

În ambele, **fiecare funcție a aplicației are folderul ei, cu același nume**. Exemplu, biletele:
`frontend/bilete/` are designul (bilet.css, magazin.css), iar `backend/bilete/` are logica (bilet.js, magazin.js, cumparare.js).

Pitch-ul pe criteriile juriului (impact, funcționalitate, originalitate, aplicabilitate, prezentare), cu scenariul
demo-ului și lista de verificare dinainte: [JURIZARE.md](JURIZARE.md).

## Structura

```
VibeSync/
├── index.html              intrarea: trimite la frontend/index.html (pe Firebase o face și firebase.json)
├── JURIZARE.md             pitch-ul pe criteriile juriului și scenariul demo-ului
├── sw.js                   service worker retras; stă în rădăcină ca să-l găsească browserele vechi
├── firebase-messaging-sw.js  service worker-ul notificărilor push (Firebase îl caută în rădăcină)
├── firebase.json           Firebase Hosting, Cloud Functions + căile spre regulile din backend/firebase/
├── frontend/
│   ├── index.html          site-ul web (participant) și interfața de administrare (organizator)
│   ├── mobile.html         varianta de telefon
│   ├── organizator.html    panoul SOS live al organizatorului
│   ├── manifest.webmanifest
│   ├── assets/             imagini, clipuri, cadrele machetei
│   └── <funcție>/          CSS-ul (și efectele vizuale) fiecărei funcții
└── backend/
    ├── <funcție>/          logica fiecărei funcții (+ fișierul ei *-api.js, dacă vorbește cu Firebase)
    ├── firebase/           firestore.rules, storage.rules, firestore.indexes.json
    ├── functions/          Cloud Functions (serverul): vezi „Cloud Functions” mai jos
    ├── teste/              testele (node --test backend/teste/)
    └── date/               date vechi de pe vremea server.py (neîncărcate de site, ignorate de git)
```

## Funcțiile (aceleași nume în frontend/ și backend/)

| Folder | Ce conține |
|---|---|
| `comun/` | Baza: starea aplicației, interfața (header, dialoguri, rutare), nucleul api.js, datele festivalului, pornirea; stilurile de bază, tema, animațiile, iconițele, fundalul animat |
| `cont/` | Logarea (poarta de la intrare, dialogul), conturile (Firebase Auth), pagina Contul meu, delegarea |
| `acasa/` | Pagina principală: intrarea, Ce urmează, banda cu scene, panourile de sub hartă, footer-ul cu linkurile oficiale |
| `harta/` | Harta 3D (map.js + three.js), macheta la derulare (journey.js), locurile de pe machetă (spots.js), turul ghidat |
| `program/` | Pagina Program, modificările de program și „Vezi opțiunile” |
| `bilete/` | Biletul meu, magazinul de bilete, cumpărarea și upgrade-ul |
| `artisti/` | Pagina Artiști |
| `ghid/` | Pagina Ghid (acces, autobuze, camping, VIP, reguli, întrebări, știri, contact) |
| `amintiri/` | Momentul VibeSync (o dată pe oră), perioadele festivalurilor, poza dublă, reacțiile, Pozele festivalului pe site, arhiva pe scene, harta amintirilor, Recapul (+ amintiri-api.js) |
| `sos/` | SOS pentru participant (cel adevărat e pe telefon; pe site, sos-demo.js e doar o demonstrație care duce spre aplicația de telefon), panoul SOS live al organizatorului (+ sos-api.js) |
| `aglomeratie/` | Pulsul festivalului și ocuparea zonelor (+ ocupare-api.js) |
| `surpriza/` | Concertul-surpriză: trimis de organizator, notificare la participanți (+ surpriza-api.js) |
| `organizator/` | Panoul organizatorului, biletele și mesajele lui, compararea variantelor |
| `impact/` | Pagina Impact a organizatorului: implicarea live (poze, oameni, interacțiuni, la timp), momentele, scenele și raportul pentru fiecare artist (impact-calcul.js are calculul, testat în Node) |
| `telefon/` | Varianta de telefon (doar în mobile.html): aceleași pagini ca site-ul, cu meniul jos (Hartă · Program · Amintiri · Bilete · Cont, plus „Mai multe” în antet). Programul, Biletele, Contul meu, Artiștii și Ghidul sunt chiar paginile site-ului, legate de telefon prin pagini-telefon.js; harta, Amintirile (camera, feed-ul, profilul cu calendarul), Gașca, cozile, reminderele și SOS-ul sunt ale telefonului |
| `gasca/` | Gașca mea: prietenii pe aceeași hartă, cod + cod QR de intrare, alerta „M-am pierdut de gașcă” (+ gasca-api.js) |
| `remindere/` | Reminderele „pleacă acum”: ora plecării din programul salvat, drum și aglomerație (+ remindere-api.js) |
| `cozi/` | Cozile live la baruri, mâncare, toalete, apă, intrări: organizator, senzori și participanți (+ cozi-api.js) |
| `meteo/` | Vremea la Costinești (Open-Meteo) și alertele meteo trimise de organizator (+ meteo-api.js) |
| `limba/` | Limba aplicației: română sau engleză, cu butoanele RO / EN (traducerea se face direct în pagină) |
| `wrapped/` | Wrapped-ul de festival: datele (wrapped.js, testat în Node), filmul pe carduri (wrapped-film.js) și jurnalul „Sunt aici” de pe telefon (wrapped-jurnal.js) |

## Momentul VibeSync

O dată pe oră, la un minut surpriză (același pe toate telefoanele), toată lumea primește notificarea, **cu o poză a
festivalului din perioada de acum** (alta în fiecare oră), și are **2 minute** să posteze ce vede: poza din spate și un
selfie, puse împreună („poza dublă”). Pozele celorlalți de la momentul curent stau blurate până postezi și tu. Cine
întârzie poate posta oricum, cu ștampila „Târziu”. Organizatorul poate porni un moment oricând.

- **Perioadele** (`backend/amintiri/perioade.js`): la **Beach, Please!** se postează doar pe **7–11 iulie**, în fiecare
  an (exact 5 căsuțe, una pe zi, ale ultimei ediții începute); **NIBIRU** ține tot restul anului (calendar pe luni). O
  poză aparține festivalului din ziua în care a fost făcută, deci baza de date nu are câmp nou. Pe festivalul închis,
  telefonul spune când se postează acolo și te trece la festivalul de acum.
- **Fără poză de profil**: selfie-ul rămâne doar în poza dublă. Peste tot (profil, autori, reacții, comentarii) apare
  inițiala numelui.
- **Pe calculator doar se privește**: pagina Amintiri are două taburi, „Pozele festivalului” (zi cu zi, oră cu oră, pe
  scene; la Beach, Please! cele 5 zile) și „Ce ai făcut”. Pozele, reacțiile și comentariile se fac din telefon (codul QR
  de pe pagină deschide camera). Organizatorul poate pune de pe calculator o poză „Oficial” și poate șterge postări.
- **Notificarea**: poza se vede în Chrome pe Android și Windows; pe iPhone și pe Mac apar doar titlul și textul (așa
  afișează sistemul notificările).

| Fișier | Ce face |
|---|---|
| `backend/amintiri/momente.js` | Programul pe ore (ora României), seria, formatele; merge și în Node (testele) |
| `backend/amintiri/perioade.js` | Perioadele festivalurilor (Beach, Please! 7–11 iulie în fiecare an, NIBIRU în rest) și poza notificării; folosit de telefon, site și server |
| `backend/amintiri/amintiri-api.js` | Firebase: postările (poza din spate + selfie în Storage), reacțiile, comentariile, momentul |
| `backend/amintiri/dual-photo.js` + `frontend/amintiri/dual-photo.css` | Poza dublă, aceeași pe telefon și pe site |
| `backend/telefon/memories-camera.js`, `mobile-memories.js`, `memories-profile.js` | Telefonul: camera, feed-ul, alerta, profilul |
| `backend/amintiri/memories-feed.js` + `frontend/amintiri/momente.css` | Site-ul: Pozele festivalului (zilele, orele, scenele), doar de privit; poza „Oficial” a organizatorului |
| `backend/amintiri/momente-site.js` | Site-ul: starea momentului, poza mare cu reacțiile și comentariile (doar citite), codul QR spre telefon |
| `backend/amintiri/qr.js` | Codul QR (fără bibliotecă) care deschide camera pe telefon: `mobile.html#moment` |

Camera live are nevoie de HTTPS (sau localhost) și de permisiunea utilizatorului; altfel se folosește aplicația
Cameră a telefonului, prin alegerea unei poze.

## Funcțiile din runda a treia

- **Recapul** (`backend/amintiri/recap.js`, `recap-poveste.js`): din pozele tale de la Momentul VibeSync se face singur un
  recap în stil „poveste” (momente prinse, cât de des ai fost la timp, cea mai lungă serie, scena și ora ta, poza cu cele
  mai multe reacții și un titlu: „Mereu la timp”, „Pasăre de noapte”, „Exploratorul scenelor”…). Se distribuie ca imagine
  1080×1920. Pe telefon: Amintiri → profil; pe site: Amintiri → Ce ai făcut.
- **Gașca mea** (`backend/gasca/`): faci o gașcă și primești un cod de 6 caractere + cod QR (`mobile.html#gasca=COD`);
  până la 12 prieteni. Fiecare alege dacă își arată locul („Sunt aici” de pe hartă). Pe hartă apar fețele prietenilor, iar
  în Amintiri pozele lor au eticheta „Gașca ta”. „M-am pierdut de gașcă” (și SOS-ul de tip „pierdut”) anunță gașca cu
  locul tău: vibrație și notificare în aplicație. Cine pornește „Notificări de la gașcă” (Gașca mea) primește și push, cu
  aplicația închisă (`onSquadUpdated`, alegerea la `users/<uid>.squadAlerts`); un tap deschide harta cu drumul până la
  prieten (`mobile.html#harta=<loc>`). Pe iPhone push-ul merge doar din aplicația adăugată pe ecranul principal
  (iOS 16.4+); în Safari, cardul arată cum o adaugi. Date: `squads/<COD>` și `squads/<COD>/members/<uid>`.
- **Remindere** (`backend/remindere/`): pentru fiecare concert salvat se calculează ora la care trebuie să pleci: de la
  concertul salvat dinainte (dacă se termină la timp) sau de unde ești, cu drumul pe jos și aglomerația, plus 0/5/10/15
  minute de rezervă. Apar în Notificări și în program („Pleci la 20:05”); se pot opri pe concert. Serverul trimite push la
  ora plecării (`tickReminders`, din `reminders/<uid>_<concert>`); butonul „Trimite-mi un reminder de probă” vine într-un minut.
- **Cozi live** (`backend/cozi/`): pe telefon, Mai multe → Cozi acum (cea mai scurtă coadă de lângă tine, cu tot cu drum)
  și filtrul „Cozi” de pe hartă. Valoarea vine, în ordine, de la organizator (din panou, ține 20 de minute), de la senzori
  (`occupancySensor` cu `{ queues: { "bar-main": 7 } }`), din mediana rapoartelor „Cât ai stat?” ale participanților din
  ultimele 20 de minute, altfel o estimare.
- **Vremea și alertele meteo** (`backend/meteo/`): prognoza pentru Costinești vine de la Open-Meteo (fără cheie; pleacă doar
  coordonatele festivalului), ținută 10 minute. Panoul organizatorului propune alerte din prognoză (furtună, rafale,
  caniculă, ploaie, UV) gata scrise; trimisă, alerta apare ca bandă colorată sus pe orice ecran de telefon, cu vibrație,
  notificare, push la toți (`sendWeatherAlert`) și drumul spre adăpost sau spre apă. Poate cere pauză pe scene.
- **Wrapped-ul de festival** (`backend/wrapped/`): la finalul festivalului, festivalul tău spus în 11 carduri pe tot
  ecranul, ca un clip vertical de sub un minut, în stilul Spotify Wrapped (culori pline, cifre uriașe cu ecou, forme care
  respiră, benzi de text care curg, grăunțe fine și trei tranziții: cerc, stea, teanc): serile tale, drumul tău pe machetă
  (macheta dreaptă, cât tot ecranul, camera merge lin după linie; la final macheta se strânge într-o carte poștală cu tot
  festivalul), kilometrii, locul tău nr. 1 (cu suspans), top 5 locuri, pozele, gașca pe machetă (camera urmărește
  povestea: unde erați, unde v-ați pierdut, unde v-ați regăsit), cât ați fost împreună, titlul tău (cu suspans) și cardul de
  distribuit. Toate cardurile merg pe același ritm (o bătaie = 500 ms): textul urcă rând cu rând, cifrele cresc și bat pe
  ritm, iar fundalul nu stă niciodată pe loc. Drumul vine din „Sunt aici” (jurnalul de pe telefon, nu GPS) și din pozele de la Momentul
  VibeSync; drumul gășcii din `squads/<COD>/members/<uid>.trail` (cel mult 200 de puncte, doar cât timp prietenul își
  arată locul; regulile Firestore trebuie publicate din nou). Fără date se arată un exemplu, marcat „EXEMPLU”. „Fă clipul
  de distribuit” înregistrează filmul în timp real (MP4 sau WebM, 720×1280); unde nu se poate, iese cardul final ca imagine.
  Pe telefon: Amintiri → profil; pe site: Amintiri → Ce ai făcut.
- **Harta de pe telefon** (`backend/telefon/mobile.js`, `frontend/telefon/telefon.css`): macheta stă dreaptă (nu se întoarce
  niciodată) și umple toată înălțimea hărții; restul festivalului e în stânga și în dreapta și se mută cu degetul, ca pe
  orice hartă. Mini-harta din colț arată tot festivalul, bucata de pe ecran și unde ești; un tap pe ea duce harta acolo.
  Harta pornește centrată pe locul ales (sau pe tine), iar cu + / − se mărește de până la 2,2 ori.
- **Limba engleză** (`backend/limba/`): butoanele RO / EN sunt pe ecranul de login, pe telefon în Mai multe și pe site în
  header. Codul rămâne scris în română; `limba.js` traduce textul din pagină pe loc, din dicționarul `en.js` (fraze întregi,
  tipare cu goluri ca „Pleci la {t}” și titluri cu marcaj). Rămân în română textele scrise de oameni și notificările push
  trimise de server. În consolă, `vsLang.missing()` arată ce text din pagină nu are încă traducere: îl adaugi în `en.js`.

## Reguli ca să nu apară erori

1. **Căile.** Paginile stau în `frontend/`, deci în HTML designul se leagă direct (`bilete/bilet.css`), iar logica cu
   `../backend/...` (`../backend/bilete/bilet.js`). Imaginile se scriu ca înainte, `assets/...`: sunt relative la pagină.
2. **Imagini în variabile CSS** (`style="--img:..."`): folosește `cssUrl("assets/...")` din `backend/comun/pagini.js`.
   Altfel browserul caută imaginea lângă fișierul CSS (de exemplu `frontend/cont/assets/...`) și nu o găsește.
3. **Ordinea de încărcare contează** și e scrisă în `frontend/index.html`:
   - CSS: în ordinea în care se aplică regulile (o regulă de mai jos o poate înlocui pe una de mai sus);
   - JS: `backend/comun/stare.js` primul, apoi funcțiile, iar `backend/comun/pornire.js` ultimul
     (acolo sunt butoanele `data-action`, primul `render()` și abonarea la datele live).
4. **O funcție nouă** = un folder nou în `frontend/` și unul în `backend/` cu același nume, plus liniile lor în HTML.
   Dacă vorbește cu Firebase: un `backend/<funcție>/<funcție>-api.js` care își înregistrează calea cu
   `vsApi.route("nume", ...)` (vezi `backend/surpriza/surpriza-api.js`) și regulile în `backend/firebase/firestore.rules`.
5. Fișierele `-efecte.css` sunt stratul de mișcare, iar `-actualizari.css` modificările din runda a doua. Stau separat
   ca să se aplice în aceeași ordine ca înainte.

## Pornire locală

```bash
firebase serve --only hosting --port 5173
```

Apoi deschide http://localhost:5173 (te duce singur la `frontend/index.html`). Testele:

```bash
node --test backend/teste/
```

Tema verde a Beach, Please! (`frontend/comun/tema-verde.css`, `frontend/telefon/tema-verde-telefon.css`) e generată din
celelalte foi de stil: după orice schimbare de culori în CSS rulează `python3 instrumente/tema-verde.py`. Testul
`tema-verde.test.cjs` pică dacă ai uitat.

Regulile se publică cu `firebase deploy --only firestore:rules,firestore:indexes,storage` (indexul nou e pentru
remindere: `reminders` după `sent` și `at`). Până atunci, postarea merge oricum (selfie-ul
se lipește în colțul pozei), dar reacțiile au nevoie de regulile noi.

**Rămâi conectat**: bifa din poarta de login, din dialogul site-ului și de pe telefon (`vsRememberBox`, în
`backend/cont/login-gate.js`) e bifată din start. Debifată, sesiunea Firebase și cea locală țin doar până închizi
browserul (`backend/cont/auth.js`), pentru un dispozitiv care nu e al tău.

## Cloud Functions

Serverul VibeSync stă în `backend/functions/` (Node 22, regiunea `europe-west1`, lângă Firestore `eur3`). Face ce nu poate
fi lăsat pe seama telefonului: lucrurile de încredere, cele care trebuie să se întâmple la o oră anume și notificările push.
Logica e în `src/` și primește baza de date prin `ctx`, ca testele (`backend/teste/functii.test.cjs`) s-o ruleze pe o bază
de date din memorie (`backend/teste/firestore-fals.cjs`); `index.js` doar o leagă de Firebase.

| Funcția | Tip | Ce face |
|---|---|---|
| `tickMoment` | în fiecare minut | Scrie momentul automat al orei la `moments/<id>` (cu festivalul perioadei) când începe și trimite push „E momentul VibeSync!”, cu o poză a festivalului |
| `startMoment` | apelată (organizator) | Pornește un moment acum, cu același push |
| `onMemoryCreated` | Firestore | Întârzierea cu ora serverului, câte poze are momentul, seria contului (`users/<uid>.stats`) |
| `onMemoryUpdated` | Firestore | Push la autor când cineva reacționează sau comentează |
| `onMemoryDeleted` | Firestore | Șterge pozele din Storage (și când postarea o șterge organizatorul) |
| `sosReport` `sosCancel` | apelate (și fără cont) | Cererea de ajutor și retragerea ei; push la organizatori la incident nou și când crește (3, 5, 10, 20) |
| `sosUpdate` | apelată (organizator) | Trimite echipa, închide, pauză pe scenă; incidentul închis eliberează locul |
| `sendSurprise` `retractSurprise` | apelate (organizator) | Concertul-surpriză, cu push la toți |
| `setOccupancy` | apelată (organizator) | Ocuparea unei zone, din panou |
| `occupancySensor` | HTTP `POST` | Senzorii de la porți: `{ zone, crowd }` sau `{ zones: {…} }`, și cozile `{ queues: { loc: minute } }`, cu antetul `X-VibeSync-Key` |
| `onSquadUpdated` | Firestore | Gașca mea: push când cineva s-a pierdut (doar celor cu „Notificări de la gașcă” pornit) și când intră cineva nou |
| `tickReminders` | în fiecare minut | Push „Pleacă acum spre …” la ora plecării, o singură dată; sare peste reminderele mai vechi de 15 minute |
| `sendWeatherAlert` `retractWeatherAlert` | apelate (organizator) | Alerta meteo (una activă), cu push la toți, și retragerea ei |
| `registerPush` | apelată | Tokenul de notificări al dispozitivului, abonat la `festival` (și `organizers`) |
| `syncRole` | apelată la login | Adresele din `ORGANIZER_EMAILS` primesc rolul de organizator |
| `onUserWritten` | Firestore | Rolul schimbat ajunge în token (custom claim) și mută dispozitivele pe/de pe alertele SOS |
| `cleanup` | zilnic, 05:00 | Scoate dispozitivele vechi și locurile SOS rămase deschise |

Aplicația le cheamă prin `vsApi.lib.server(...)` (`backend/comun/api.js`). **Cât timp funcțiile nu sunt publicate (sau
nu răspund), scrie direct în Firestore, ca înainte**, cu regulile din `firestore.rules`: nimic nu se strică, doar lipsesc
notificările push și calculele de pe server.

Publicare (cere planul Blaze al proiectului, pentru Cloud Functions și Cloud Scheduler):

```bash
cd backend/functions && npm install && cd ../..
firebase deploy --only functions,firestore
```

- Parametrii sunt în `backend/functions/.env.hackstage2026`: `ORGANIZER_EMAILS` (adresele de organizator, despărțite prin
  virgulă) și `SITE_URL` (linkurile din notificări). Contul `admin` încorporat (`admin@vibesync.local`) devine astfel
  organizator și în Firebase. O adresă din listă primește rolul la login, deci contul ei trebuie să existe deja.
- **Notificări push:** Firebase Console → Project settings → Cloud Messaging → Web Push certificates → Generate key pair,
  apoi cheia publică în `messagingVapidKey` din `backend/comun/firebase-config.js`. Fără cheie nu pleacă push, iar
  aplicația își arată singură alertele, ca înainte. Omul dă voie dintr-un tap: după primul moment pe telefon, din
  preferințele contului pe site, din „Sunet la alertă nouă” în panoul SOS.
- **Senzori:** la `config/sensors` în Firestore (din consolă) pune `keyHash` = amprenta SHA-256 (hex) a cheii pe care o
  primesc senzorii, de exemplu `printf '%s' 'cheia' | shasum -a 256`. Fără document, intrarea pentru senzori e închisă.
- Jurnalul funcțiilor: `firebase functions:log`.
