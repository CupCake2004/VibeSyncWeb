# VibeSync

Aplicația festivalului (Beach, Please! / NIBIRU), live pe **[hackstage2026.web.app](https://hackstage2026.web.app)**.

## Începe de aici

| Vrei să vezi | Deschide | Ce găsești |
|---|---|---|
| **Participantul, pe web și pe telefon** | [site-ul](https://hackstage2026.web.app) · [varianta de telefon](https://hackstage2026.web.app/frontend/mobile.html) | [cele 24 de funcții](#participant) și [Trusa de festival, 18 unelte](#trusa-de-festival-telefon-mai-multe--trusa-de-festival) |
| **Aplicația Android** | [android/README.md](android/README.md) | rețeaua Bluetooth dintre telefoane, SOS fără internet, NFC, senzori și cum se compilează |
| **Organizatorul** | [pagina Organizator](https://hackstage2026.web.app/frontend/organizator.html), cu un cont de organizator | [ce face](#organizator-web-cont-cu-rol-de-organizator): Acum, Program și Artiști ca tabel, Alerte, Echipa, Aglomerație cu camere AI, Implicare; [SOS live](https://hackstage2026.web.app/frontend/sos-live.html) |
| **Staff-ul de pe teren (voluntari)** | [pagina Staff](https://hackstage2026.web.app/frontend/staff.html), cu codul echipei | trimite la bază (medical, siguranță, aglomerație, om pierdut, tehnic), spune cât e de plin, primește mesajele bazei |

Documentele, de citit fără cod:

- **Lista finală a funcțiilor**, în tabele, cu ce e real și ce e simulat: [PDF](documente/lista-functiilor.pdf) · [Word](documente/lista-functiilor.docx)
- **Funcțiile explicate pe înțeles**, cu exemple: [PDF](documente/functiile-explicate.pdf) · [Word](documente/functiile-explicate.docx)
  Textul lor se schimbă în `documente/sursa/`, apoi `python3 instrumente/documente.py` face din el Word și PDF.
- **Pitch-ul și scenariul demo-ului**: [JURIZARE.md](JURIZARE.md)

## Cum e împărțit codul

Două părți principale:

- **`frontend/`** – designul: paginile HTML, stilurile CSS, imaginile și efectele vizuale (animații, fundal, iconițe).
- **`backend/`** – funcționalitatea: datele festivalului, logica fiecărei pagini, contul, backend-ul Firebase și regulile lui.

În ambele, **fiecare funcție a aplicației are folderul ei, cu același nume**. Exemplu, biletele:
`frontend/bilete/` are designul (bilet.css, magazin.css), iar `backend/bilete/` are logica (bilet.js, magazin.js, cumparare.js).

## Ce face fiecare funcție, unde este și unde merge

Aplicația are trei fețe, cu același cont și aceeași bază de date:

- **Telefon** (`frontend/mobile.html`, în browser): participantul la festival.
- **Android** (folderul `android/`): aceeași aplicație de telefon, plus ce nu poate un browser (Bluetooth între telefoane, NFC, barometru, busolă, lanternă).
- **Web** (`frontend/index.html`, pe laptop): participantul acasă sau organizatorul la birou.

Legendă: **da** = merge complet · **văd** = doar de privit · **–** = nu e acolo.

### Participant

| Funcție | Ce face | Unde apeși (telefon) | Telefon | Android | Web |
|---|---|---|---|---|---|
| Harta | Scenele, locurile, drumul până acolo | Hartă | da | da | da, cu film la derulare |
| Program | Concertele zilei, salvare, concerte mutate | Program | da | da | da |
| Amintiri: fac o poză | Poză dublă (spate + selfie), o dată pe oră sau oricând | Amintiri → Fă o poză | da | da | – (codul QR te trimite pe telefon) |
| Amintiri: văd pozele | Pozele festivalului, pe zile, ore și scene | Amintiri | da | da | văd |
| Amintiri: reacții | Emoji la poza cuiva | Amintiri → emoji-ul de pe poză | da | da | da |
| Amintiri: comentarii | Scriu la poza cuiva | Amintiri → poza | da | da | văd |
| Bilete și plată | Cumperi, upgrade, plată prin Stripe (mod de test) | Bilete | da | da | da |
| Contul meu | Bilet cu cod QR, notificări, gașca | Cont | da | da | da |
| Gașca mea | Prietenii pe hartă, „M-am pierdut” | Gașca mea | da | da | – |
| SOS | Ține apăsat 2 secunde; anunță echipa | SOS, sus | da | da, și fără internet, prin alte telefoane | demonstrație |
| Cozi | Cea mai scurtă coadă, cu drum cu tot | Acasă → Cozi acum | da | da | în panoul organizatorului |
| Wrapped | Festivalul tău ca film, din zilele biletului | Amintiri | da | da | da |
| Harta vie 3D | Simulator de mulțime: unde se strânge lumea, unde devine periculos și pe unde iese la un incident | – | – | – | Doar organizatorul: Panou → Harta vie 3D |

**În total, 55 de funcții:** 23 pentru participant, 18 unelte în Trusă, 13 pentru organizator și pagina Staff. Programul apare o singură dată pe telefon, în tabul Program.

**Festival Intelligence** (`backend/aglomeratie/intelligence.js`, `puls.js`) dă fiecărei zone un Crowd Vibe Score, acum și peste 15 minute, la ambele festivaluri: E = (0,40·ρ/4,5 + 0,35·σ/11 + 0,25·(L−60)/45)·100, cu ρ = oameni/m² (100% ocupare = 5), σ = mișcarea telefoanelor și L = decibelii, când telefoanele le trimit. Riscul: galben de la 2 oameni/m², roșu de la 4,5. Coada: Legea lui Little. Prognoza simulează 1.200 de oameni virtuali; nu sunt oameni numărați și nu e AI.

### Trusa de festival (telefon: Acasă → Alte funcții → Trusa de festival)

| Unealtă | Ce face | În browser | În aplicația Android |
|---|---|---|---|
| Cort și mașină | Salvezi locul, o săgeată te duce înapoi | GPS și busolă | plus barometru și câmp magnetic |
| Modul 3% | Ecran negru cu biletul, cortul și SOS | da | scade și luminozitatea |
| Rețea fără semnal | Mesaje și SOS din telefon în telefon | – | da |
| Drum sigur | Pleci în grup spre camping sau gară | da, cu cont | da, cu cont |
| Pierdute și găsite | Anunțuri și mesaje | da, cu cont | plus telefonul pierdut, auzit prin Bluetooth |
| Detectarea căderii | Te întreabă dacă ești bine, apoi deschide SOS | da, cu ecranul aprins | plus confirmare din barometru |
| Apă și odihnă | Îți spune când să bei apă | da | da |
| Show sincronizat | Ecranul și lanterna pe ritmul muzicii | lanterna doar în Chrome pe Android | da |
| Simte basul | Basul devine vibrație | vibrație simplă; iPhone nu vibrează | puterea urmează basul |
| Energia ta | Prinde momentele când sari, votezi scena | da | da |
| Setlistul serii | La ce concerte ai fost | da | da |
| Unde se aude bine | Măsoară sunetul din loc în loc | da | da |
| Replay multi-unghi | Unește filmările prietenilor după sunet | da | da |
| Nota comună | Cine a plătit și cine cui dă, semnat | cod QR sau link | plus NFC și Bluetooth |
| Contact rapid | Dai contactul | cod QR | plus atingerea telefoanelor (NFC) |
| Geamănul muzical | Cine are gusturi ca tine | da, cu cont | da, cu cont |
| Mesaj în nisip | Se deschide doar unde l-ai lăsat (~30 m) | da | da |
| Scena secretă | Se deblochează când 3 din gașcă sunt împreună | da | plus verificare prin Bluetooth |

### Organizator (web, cont cu rol de organizator)

Pagina principală e **`frontend/organizator.html`** (simplă, pe secțiuni; codul în `backend/organizator/organizator-hub.js`).
Panoul complet de dinainte rămâne la `index.html?panou=complet`, iar harta SOS live s-a mutat în `frontend/sos-live.html`.

| Secțiune | Ce face | Unde se salvează |
|---|---|---|
| Acum | SOS fără echipă, mesaje noi de la staff, cea mai plină zonă, alerta activă | — |
| Program | Seara de azi ca tabel: ora, artistul, genul, scena, „Anulat”; arată suprapunerile; „Salvează” anunță participanții | Firestore `program/<festival>.shows` |
| Artiști | Celelalte zile ca tabel, cu headlinerul primul | Firestore `program/<festival>.week` |
| Alerte | Furtună, vânt, caniculă, poartă închisă, copil pierdut, evacuare, anunț: titlu, nivel, pauză pe scene; și către staff | `weatherAlerts` (cu push) |
| Echipa | Codul echipei, cine e pe teren, ce trimit voluntarii (Văzut / Trimit echipa / Rezolvat / răspuns), mesaj către toată echipa | `staffCodes`, `staff`, `staffReports`, `staffBroadcasts` |
| Aglomerație | Zonele cu sursa datelor (cameră AI, staff, manual, estimare); camere cu numărare AI (COCO-SSD în browser) pe camera laptopului, o filmare, clipul demo sau un live de pe YouTube (playerul oficial, fără descărcare; doar Chrome/Edge pe calculator) | `occupancy` (sursa `camera` / `staff` / `organizer`) |
| Implicare | Poze, oameni, reacții, la timp la Moment; ce ai făcut tu azi; postările raportate din feed | `memories`, `memoryReports` |

Staff-ul se adaugă după e-mail (Echipa → Adaugă staff, funcția `addStaff`) sau intră cu codul echipei.

Feed-ul Amintiri îl văd doar cei cu bilet (`passes/<uid>`, pus de server în `plata.js` la plată și la `myAccount`).
Pozele trec printr-un filtru de nuditate (NSFWJS, în browser), comentariile printr-o listă de jigniri (aceeași în
`backend/amintiri/moderare.js` și în `firestore.rules → cleanText`), iar orice postare se poate raporta.

Panoul complet de dinainte:

| Funcție | Ce face | Unde |
|---|---|---|
| Panou | Aglomerație, SOS, cozi, program, bilete | Panou |
| Momentul VibeSync | Îl pornești pentru tot festivalul | Panou → Pornește momentul acum |
| Impact | Poze, oameni, interacțiuni; raport pentru artist | Impact |
| SOS live | Alertele, pe hartă, cu starea echipei | SOS |
| Alertă meteo, concert-surpriză | Ajung pe toate telefoanele | Panou |
| Happy Hour | Propune oferta când o coadă trece de 12 minute | Panou → Happy Hour |
| Harta vie 3D | Locurile prea pline (oameni/m²), ora cea mai aglomerată, ieșirile la un incident | Panou → Harta vie 3D |

### Reguli de știut

- **Pozele se fac doar de pe telefon.** Se postează oricând, la festivalul ales sus (Beach, Please! sau NIBIRU); ai nevoie de cont. Pozele de la un moment stau blurate până postezi și tu.
- **Simulat:** mulțimea, riscul, evacuarea și triangularea din Harta vie, biletele vândute și cozile fără raport.
- **Real, din Firebase:** conturile, pozele, reacțiile, comentariile, SOS-ul, gașca, alertele organizatorului.
- **Nemăsurat pe teren:** precizia SOS de 1–1,5 m (țintă, atinsă doar în simulare). Rețeaua Bluetooth a fost testată între două telefoane virtuale.

## Structura

```
VibeSync/
├── index.html              intrarea: trimite la frontend/index.html (pe Firebase o face și firebase.json)
├── JURIZARE.md             pitch-ul pe criteriile juriului și scenariul demo-ului
├── documente/              lista funcțiilor și explicațiile lor, în PDF și Word
├── sw.js                   service worker Offline-First; cache pentru interfață și hărțile de bază
├── firebase-messaging-sw.js  service worker-ul notificărilor push (Firebase îl caută în rădăcină)
├── android/                aplicația Android (Kotlin): Bluetooth între telefoane, NFC, senzori; are README propriu
├── firebase.json           Firebase Hosting, Cloud Functions + căile spre regulile din backend/firebase/
├── frontend/
│   ├── index.html          site-ul web (participant) și interfața de administrare (organizator)
│   ├── mobile.html         varianta de telefon
│   ├── organizator.html    pagina Organizator (Acum, Program, Artiști, Alerte, Echipa, Aglomerație, Implicare)
│   ├── sos-live.html       harta SOS live a organizatorului
│   ├── staff.html          pagina Staff, pentru voluntarii de pe teren
│   ├── harta-vie.html      Harta vie 3D: mulțimea pe ore, locurile periculoase, simularea unui incident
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
| `telefon/` | Varianta de telefon (doar în mobile.html): aceleași pagini ca site-ul, cu meniul jos (Acasă · Program · Amintiri · Gașca mea · Contul meu, plus „Mai multe” în antet). Programul, Biletele, Contul meu, Artiștii și Ghidul sunt chiar paginile site-ului, legate de telefon prin pagini-telefon.js; harta, Amintirile (camera, feed-ul, profilul cu calendarul), Gașca, cozile, reminderele și SOS-ul sunt ale telefonului |
| `gasca/` | Gașca mea: prietenii pe aceeași hartă, cod + cod QR de intrare, alerta „M-am pierdut de gașcă” (+ gasca-api.js) |
| `remindere/` | Reminderele „pleacă acum”: ora plecării din programul salvat, drum și aglomerație (+ remindere-api.js) |
| `cozi/` | Cozile live la baruri, mâncare, toalete, apă, intrări: organizator, senzori și participanți (+ cozi-api.js) |
| `meteo/` | Vremea la Costinești (Open-Meteo) și alertele meteo trimise de organizator (+ meteo-api.js) |
| `trusa/` | Trusa de festival (18 unelte), rețeaua dintre telefoane, Happy Hour, Harta vie 3D; calculele sunt în nucleu.js, testate în Node |
| `limba/` | Limba aplicației: română sau engleză, cu butoanele RO / EN (traducerea se face direct în pagină) |
| `wrapped/` | Wrapped-ul de festival: datele (wrapped.js, testat în Node), filmul pe carduri (wrapped-film.js) și jurnalul „Sunt aici” de pe telefon (wrapped-jurnal.js) |

## Strat nou: Festival Intelligence și Zero-Signal (PWA)

- **SOS:** solicitarea are un identificator aleatoriu stabil, persistă în IndexedDB (rezervă localStorage) înainte de trimitere, iar serverul scrie un bon de primire atomic cu incidentul. Retrimiterile nu trebuie să crească numărul de persoane. Solicitările noi folosesc o cheie privată de anulare; serverul păstrează numai hash-ul, iar scrierea directă nu poate anula solicitări protejate. Lista completă este rezervată organizatorilor, care citesc separat incidentele active și istoricul. Pe telefon, „neconfirmat” nu înseamnă „trimis”; aplicația reîncearcă la reconectare cât rămâne deschisă, cel mult 15 minute, apoi cere reconfirmare. Există un timeout pentru conexiuni blocate. Alerta nu înlocuiește 112 și nu poate garanta livrarea fără o cale de comunicație.
- **GPS:** opțional, cu permisiunea utilizatorului. Precizia și timpul măsurării vin din browser; coordonatele ajung în `sosLocations`, accesibilă doar organizatorilor, nu în incidentul public. Jobul zilnic `cleanup` elimină coordonatele mai vechi de 24h; anularea le șterge. Punctele medicale de pe machetă rămân demonstrative, nu sunt o hartă de intervenție calibrată.
- **Offline-First:** `sw.js` pune în cache paginile, scripturile, stilurile și cele două machete de bază după prima vizită online. Nu pune în cache apelurile Firebase, plățile sau clipurile mari. Service worker-ul FCM are scope separat. Stocarea offline nu reprezintă o rețea mesh sau o confirmare de primire.
- **Festival Intelligence:** `backend/aglomeratie/intelligence.js` simulează 500–2.000 agenți (implicit 1.200) în scenarii deterministe pe baza programului și ocupării; Quadtree, prognoză la 15 minute, Vibe Score ponderat și estimare demonstrativă a cozilor. Prognoza e vizibilă în Puls și pe hartă, dar nu modifică ocuparea măsurată sau regulile de intervenție.
- **Radar Gașca:** direcție pe machetă și timp estimat de mers din ultimul punct declarat, cu marcaj pentru informații vechi. Nu este GPS live, BLE sau UWB.
- **Canal local WebRTC (experimental):** în Gașca mea, schimb manual de ofertă/răspuns pentru conexiuni DataChannel pe o rețea locală accesibilă, până la 6 legături și retransmitere de mesaje cu TTL de 3 salturi. Necesită testare pe telefoane; nu folosește SOS și nu garantează livrarea.
- **CRDT local:** notițe de întâlnire sincronizate opțional între peer-uri folosind același cod și festival; reunire deterministă, deduplicare, 32 de notițe recente, fără sincronizarea celor mai vechi de două ore. Nu este autentificare și nu se transmit SOS sau coordonate.
- **Jurnal GPS/Wrapped:** Acasă → Alte funcții → Jurnal GPS; măsurători de geolocație filtrate Kalman, respingerea salturilor, contorizare aproximativă a mișcării; local se păstrează doar statistici agregate, separate per cont/festival, nu coordonate. Se oprește când aplicația nu mai este vizibilă. Wrapped integrează statisticile disponibile pentru zilele sale reale.
- **WebXR AR (experimental):** marcaj virtual ancorat în spațiul sesiunii AR pentru un reper selectat. Nu este direcție sau poziție reală a prietenului; disponibil numai dacă browserul și dispozitivul suportă WebXR.
- **Dynamic Happy Hour:** scenariu de planificare pentru organizator, cu presiune estimată din ocupare/prognoză, Quadtree și cozi. Propunerile se suspendă dacă SOS nu este confirmat sau există un incident activ. Nicio ofertă comercială nu se emite automat. Valorile de ocupare din cache sau mai vechi de 20 min devin estimări.
- **Laborator SOS 3D:** multilaterare ponderată cu 4+ repere și reziduu RMS; scenariul folosește distanțe sintetice și detectează geometria degenerată. Nu este conectat la alertele reale și nu demonstrează precizia hardware din incintă.
- **Izolarea festivalurilor:** SOS și ocuparea nouă folosesc identificatori separați pentru Beach, Please! și NIBIRU. Incidentele istorice fără câmpul festival rămân vizibile; valorile vechi de ocupare sunt rezervă pentru Beach, Please!.

Testare: `node backend/functions/scripts/run-tests.cjs` sau `npm --prefix backend/functions test`. Pentru reguli, pe un mediu cu loopback permis: `firebase emulators:exec --only firestore --project demo-vibesync "node backend/teste/sos-rules-emulator.cjs"`. Nu trimite un SOS de test către proiectul real. Pentru utilizare live, publică împreună Cloud Functions, regulile Firestore și Hosting, după validarea pe două telefoane; versiunile vechi ale funcțiilor nu cunosc bonurile de primire sau câmpurile noi.

Nearby Connections, Wi-Fi RTT, UWB și mesh multi-hop hardware necesită integrare nativă și testare în incintă. Nu sunt incluse în această versiune PWA.

## Momentul VibeSync

O dată pe oră, la un minut surpriză (același pe toate telefoanele), toată lumea primește notificarea, **cu o poză a
festivalului din perioada de acum** (alta în fiecare oră), și are **2 minute** să posteze ce vede: poza din spate și un
selfie, puse împreună („poza dublă”). Pozele celorlalți de la momentul curent stau blurate până postezi și tu. Cine
întârzie poate posta oricum, cu ștampila „Târziu”. Organizatorul poate porni un moment oricând.

- **Festivalul pozei** (`backend/amintiri/perioade.js`, `ofPost`): se postează oricând, la festivalul ales în aplicație,
  iar poza îl ține minte în câmpul `festival`. Pozele vechi, fără câmp, merg după ziua lor: 7–11 iulie la Beach, Please!,
  restul anului la NIBIRU.
- **Fără poză de profil**: selfie-ul rămâne doar în poza dublă. Peste tot (profil, autori, reacții, comentarii) apare
  inițiala numelui.
- **Pe calculator se privește și se reacționează (pozele și comentariile se fac din telefon)**: pagina Amintiri are „Pozele festivalului” (zi cu zi, oră cu oră, pe
  scene; la Beach, Please! cele 5 zile) și Wrapped. Pozele, reacțiile și comentariile se fac din telefon (codul QR
  de pe pagină deschide camera). Organizatorul poate pune de pe calculator o poză „Oficial” și poate șterge postări.
- **Moderarea feed-ului**: pe telefon, NSFWJS oprește nuditatea înainte de postare, iar comentariile trec printr-o listă de
  jigniri. Pe server, pozele sunt moderate cu **[Sightengine](https://sightengine.com)** (simboluri de ură, nuditate,
  violență): `backend/functions/src/moderare.js`. Pornește după ce cheile contului sunt puse în Firestore, la
  `config/moderation` (`sightengineUser`, `sightengineSecret`); starea se vede în Organizator → Implicare. Planul gratuit
  ajunge pentru demo (2.000 de operații pe lună, 3 pe poză); la un festival e nevoie de unul plătit.
- **Ora reală**: aplicația de telefon și pagina Staff merg după ora României (`backend/comun/festival.js`), iar concertele
  trec singure în „live” și „încheiat”. Site-ul și panoul organizatorului păstrează ora demonstrativă, 19:45.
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
- **Cozi live** (`backend/cozi/`): pe telefon, Acasă → Cozi acum (cea mai scurtă coadă de lângă tine, cu tot cu drum)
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
  Pe telefon și pe site: Amintiri → Wrapped. Intră doar zilele biletului cumpărat (`vsPass.covers`, `backend/bilete/permis.js`).
- **Harta de pe telefon** (`backend/telefon/mobile.js`, `frontend/telefon/telefon.css`): macheta stă dreaptă (nu se întoarce
  niciodată) și umple toată înălțimea hărții; restul festivalului e în stânga și în dreapta și se mută cu degetul, ca pe
  orice hartă. Mini-harta din colț arată tot festivalul, bucata de pe ecran și unde ești; un tap pe ea duce harta acolo.
  Harta pornește centrată pe locul ales (sau pe tine), iar cu + / − se mărește de până la 2,2 ori.
- **Limba engleză** (`backend/limba/`): butoanele RO / EN sunt pe ecranul de login, pe telefon în Contul meu și pe site în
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
  virgulă) și `SITE_URL` (linkurile din notificări). Numele scurt `admin` (`admin@vibesync.local`) e contul de
  organizator; parola e doar în Firebase și se schimbă din pagina Organizator → Schimbă parola. O adresă din listă primește rolul la login, deci contul ei trebuie să existe deja.
- **Notificări push:** Firebase Console → Project settings → Cloud Messaging → Web Push certificates → Generate key pair,
  apoi cheia publică în `messagingVapidKey` din `backend/comun/firebase-config.js`. Fără cheie nu pleacă push, iar
  aplicația își arată singură alertele, ca înainte. Omul dă voie dintr-un tap: după primul moment pe telefon, din
  preferințele contului pe site, din „Sunet la alertă nouă” în panoul SOS.
- **Senzori:** la `config/sensors` în Firestore (din consolă) pune `keyHash` = amprenta SHA-256 (hex) a cheii pe care o
  primesc senzorii, de exemplu `printf '%s' 'cheia' | shasum -a 256`. Fără document, intrarea pentru senzori e închisă.
- Jurnalul funcțiilor: `firebase functions:log`.

## Trusa de festival, Harta vie și aplicația Android

- **Trusa de festival** (telefon: Acasă → Alte funcții → Trusa de festival; cod în `backend/trusa/`): cort și mașină (GPS, pași și busolă, unite cu un filtru Kalman), modul 3%, rețea fără semnal, drum sigur, pierdute și găsite, detectarea căderii, apă și odihnă, show sincronizat, simte basul, energia ta, setlist, unde se aude bine, replay multi-unghi cu montaj, nota comună semnată, contact rapid, geamănul muzical, mesaj în nisip, scena secretă.
- **Harta vie 3D** (`frontend/harta-vie.html`): trei moduri, pe fotografia machetei. **1. Mulțimea:** câți oameni sunt la fiecare scenă, oră cu oră, cu lumini și sunet spațial după muzică. **2. Locuri periculoase:** risc în oameni/m² (galben de la 2, roșu de la 4,5) și ora cea mai aglomerată. **3. Un incident:** apeși pe hartă, iar ieșirile, triangularea și drumul echipei medicale se recalculează. Tastele 1, 2, 3 schimbă modul. Crowd Vibe Score apare la o scenă când telefoanele de acolo trimit mișcare sau sunet. Mulțimea e simulată; energia, sunetul, pozele și SOS-urile sunt reale când vin din Firebase.
- **Happy Hour** (panoul organizatorului): propune singur o ofertă când la un bar se stă peste 12 minute și altul e liber; pleacă doar după ce organizatorul apasă Trimite.
- **Aplicația Android** (`android/`, cu README propriu): site-ul, plus Bluetooth între telefoane, NFC, barometru, busolă, lanternă.
- Calculele sunt în `backend/trusa/nucleu.js`, testate de `backend/teste/trusa.test.cjs`. Regulile noi din Firestore se testează cu `firebase emulators:exec --only firestore --project demo-vibesync "node backend/teste/trusa-rules-emulator.cjs"`. Funcțiile care citesc de pe server merg abia după ce regulile și `cleanup` sunt publicate.
