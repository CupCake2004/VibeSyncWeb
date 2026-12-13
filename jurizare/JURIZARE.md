# VibeSync pe criteriile juriului

> **VibeSync e aplicația unui festival care sincronizează tot publicul.** O dată pe oră, la același minut pe toate
> telefoanele, festivalul postează ce vede, iar organizatorul primește înapoi cifre: cine, unde și cât de implicat.
> Participantul are harta, programul live cu remindere „pleacă acum”, biletul, gașca lui pe hartă, cozile live și SOS
> într-un singur loc, în română sau engleză; artistul primește după concert raportul cu publicul lui, iar fiecare
> participant pleacă acasă cu Wrapped-ul lui. Când pică rețeaua, aplicația Android leagă telefoanele direct între ele, și
> pentru SOS.

**100 de funcții:** 23 pentru participant, 38 de unelte în Trusa de festival, 30 pentru organizator și 9 pentru Staff (voluntari).
Lista lor, cu ce merge pe telefon, în aplicația Android și pe laptop: [Word](<../documente/VibeSync lista finală a funcțiilor.docx>).
Videoclipul de prezentare: [hackstage2026.web.app/video/](https://hackstage2026.web.app/video/).

Documentul urmează criteriile în ordinea ponderii: ce arătăm la fiecare, unde se vede în demo și ce spunem dacă juriul
întreabă. Nu se publică pe site (`firebase.json` ignoră fișierele `*.md`).

| Criteriu | Pondere | Ce arătăm |
|---|---|---|
| Impact | 30% | Pagina **Impact** (organizator): implicarea live, scenele, raportul pentru fiecare artist |
| Funcționalitate | 25% | Totul merge pe Firebase, live, pe două ecrane: telefonul participantului și pagina organizatorului (alerte, program live, staff, gașcă, remindere), cu poze moderate automat; aplicația Android merge și fără semnal |
| Originalitate | 20% | Momentul VibeSync sincronizat pe tot festivalul, poza dublă, Wrapped-ul cu drumul tău pe machetă, gașca pe hartă, camera AI care numără oamenii, Harta vie 3D care arată unde devine periculos și pe unde iese lumea, SOS din telefon în telefon |
| Aplicabilitate | 15% | Fără server propriu, fără instalare din magazin, costuri mici, în română și engleză, se mută pe orice festival |
| Prezentare | 10% | Scenariul de 4 minute de mai jos, cu juriul care postează din sală |

---

## 1. Impact (30%)

Criteriul: cât crește audiența, implicarea sau vizualizările, ori serviciul pentru artiști, talente și clienți.

**Pentru public (implicare și vizualizări)**
- **Momentul VibeSync**, o dată pe oră, la un minut surpriză: notificarea vine cu o poză a festivalului și ai 2 minute
  ca să postezi poza dublă (camera din spate + selfie). Pozele celorlalți stau blurate până postezi și tu: motivul să
  deschizi aplicația în fiecare oră. Se postează oricând, la festivalul ales în aplicație: Beach, Please! sau NIBIRU.
- Reacțiile (inițiala ta + un emoji, fără poze de profil), comentariile și **Pozele festivalului** pe zile, ore și scene:
  conținutul rămâne după festival. Pe calculator se privesc și se reacționează; pozele se fac din telefon.
- Programul personal, alternativele când un concert e mutat sau anulat, concertul-surpriză trimis ca notificare.
- **Wrapped-ul de festival**: la final, festivalul tău în carduri, ca un clip vertical: serile, drumul tău desenat pe
  macheta festivalului cu pozele exact unde le-ai făcut, kilometrii, top 5 locuri, gașca (unde v-ați pierdut și unde
  v-ați regăsit) și titlul tău. Se înregistrează doar în zilele biletului. Clipul se distribuie direct din telefon, cu
  macheta festivalului în fiecare cadru: fiecare participant face reclamă festivalului după ce s-a terminat.
- **Remindere „pleacă acum”**: pentru fiecare concert salvat, ora la care trebuie să pleci (drum + aglomerație). Mai
  puține concerte ratate, scene mai pline.
- **Gașca mea**: prietenii pe aceeași hartă, cu un cod sau un cod QR; „M-am pierdut de gașcă” anunță gașca cu locul tău.
  Oamenii stau împreună și postează împreună (pozele gășcii apar primele în Amintiri).
- **În engleză**: un tap pe EN și toată aplicația (telefon, site, panou) e în engleză, pentru publicul din afară.

**Pentru artiști și talente (serviciu nou)**
- **Raportul pentru artist** (Impact → Raport): câți oameni i-au salvat concertul, cât de plină a fost zona scenei,
  câte poze au făcut fanii din fața scenei și câte interacțiuni au avut. Cele mai apreciate 3 poze și textul gata de
  trimis managementului (butonul „Copiază raportul”).
- Pozele din public devin conținut pentru rețelele artistului (cu acordul autorilor): vizualizări în plus după festival.

**Pentru clienți (organizator, parteneri, sponsori)**
- **Implicarea pe scene**: câtă activitate a fost în fața fiecărei scene. Răspunde exact la ce cer partenerii (în
  Mesaje e un exemplu: Lidl cere cifrele activării de lângă tiroliană).
- Panoul: aglomerația pe zone trimisă live participanților, SOS-urile, concertul-surpriză, modificările de program
  cu compensații, biletele și un singur inbox pentru participanți, artiști, presă, parteneri, voluntari și vendori.
- **Cozi live**: participanții văd cea mai scurtă coadă la bar, mâncare, toalete sau apă (cu tot cu drum) și spun cât au
  stat; organizatorul vede cozile și le corectează din panou, iar senzorii pot trimite direct. Mai puțin timp la coadă =
  mai mult timp la concerte și la standurile partenerilor.
- **Festival Intelligence**: fiecare zonă primește un Crowd Vibe Score, acum și peste 15 minute, din oameni/m² (40%),
  mișcarea telefoanelor (35%) și decibeli (25%). Riscul se colorează galben de la 2 oameni/m² și roșu de la 4,5.
- **Happy Hour**: când la un bar se stă peste 12 minute și altul e liber, panoul propune o reducere pentru cei de lângă
  barul aglomerat. Pleacă doar după ce organizatorul apasă Trimite; cât e un SOS activ, propunerile sunt oprite.
- **Camera AI**: numără oamenii dintr-o cameră, o filmare sau un live de pe YouTube și trimite ocuparea zonei la 10 secunde.
  Rulează în browser: imaginea nu pleacă nicăieri, doar numărul.
- **Staff pe teren**: organizatorul adaugă un voluntar după e-mail; voluntarul trimite de pe telefon ce se întâmplă și cât e
  de plin la el, iar baza îi răspunde pe loc.
- **Alertă meteo**: pagina Alerte propune alerte din prognoza pentru Costinești (furtună, rafale, caniculă); trimisă, ajunge
  într-o secundă sus pe toate telefoanele, cu drumul spre adăpost sau spre apă și pauză pe scene dacă e nevoie.

**În demo:** Organizator → Public. Cifrele de sus (poze, oameni implicați, interacțiuni, cât la sută la timp) se
schimbă singure când cineva postează sau reacționează.

**Ce spunem sincer:** salvările din program, biletele și cozile fără raport sunt date demonstrative; mulțimea din Harta vie
și prognoza Festival Intelligence sunt simulări, nu AI. Oamenii numărați de AI vin de la Camera AI, care într-o mulțime
deasă vede mai puțini decât sunt. Pozele, oamenii și interacțiunile sunt live,
din Firebase. În festival, pozele se leagă de artist și după ora setului,
nu doar după scenă și zi.

## 2. Funcționalitate (25%)

Ce merge cap-coadă, pe date reale:
- Un singur login (Firebase Auth): participantul ajunge în aplicație, organizatorul pe pagina lui, staff-ul pe pagina Staff.
- Momentul VibeSync automat, o dată pe oră, același minut pe toate telefoanele, fără server; organizatorul îl poate
  porni oricând. Postarea (Storage), reacțiile, comentariile și ștergerea, toate live.
- **Feed moderat automat**: telefonul oprește nuditatea înainte de postare, iar serverul verifică fiecare poză cu Sightengine
  (simboluri de ură, nuditate, violență). Ce nu trece dispare singur; o poză rămasă neverificată e reluată la 10 minute.
- **Ora reală**: pe telefon, concertele trec singure în „live” și „încheiat”, după ora României.
- SOS cu localizare (poziție, punct pe hartă sau codul reperului) → panoul SOS live al echipei → starea revine la participant.
- Ocuparea zonelor trimisă din panou → Pulsul festivalului la participanți, imediat.
- Concertul-surpriză trimis din panou → notificare și program la participanți.
- Alerta meteo trimisă din panou (propusă din prognoza Open-Meteo) → bandă sus pe toate telefoanele, vibrație, push.
- Cozile: valoarea din panou, de la senzori sau din rapoartele participanților → Acasă → Cozi acum și filtrul de pe hartă.
- Gașca mea: cod + cod QR, locurile prietenilor pe hartă, alerta „M-am pierdut” cu push la ceilalți.
- Remindere: ora plecării pentru fiecare concert salvat, în aplicație și ca push de pe server (`tickReminders`).
- Limba: RO / EN pe login, pe telefon (Contul meu) și pe site (header).
- Reacțiile merg și de pe laptop; pozele și comentariile se fac de pe telefon.
- **Vibo**, asistentul festivalului (telefon: Acasă → Întreabă-l pe Vibo): răspunde scurt despre toată aplicația și deschide
  unealta potrivită. Răspunsul vine de la Gemma 3 4B (DeepInfra), cel mult 40 de întrebări pe oră pe cont; la întrebările
  despre program („Cine cântă acum?”) răspunde din telefon, și fără cont sau internet.
- Trusa de festival (telefon: Acasă → Alte funcții sau Vibo → Toate uneltele): busola spre cort, modul 3%, nota comună, montaj video din mai multe unghiuri,
  mers împreună noaptea, pierdute și găsite și restul celor 38 de unelte.
- Aplicația Android (`android/`): pornește în mod avion; mesaje și SOS prin Bluetooth, cel mult 6 salturi.
- Regulile Firestore și Storage verifică tot ce se scrie (`backend/firebase/`).
- 137 de teste automate: `node backend/functions/scripts/run-tests.cjs`, plus 7 pentru rețeaua Android și 3 seturi pentru
  regulile bazei de date, pe emulatorul local.

**Ce spunem sincer despre partea fără semnal:** am testat-o între două telefoane virtuale, unde confirmarea SOS-ului a venit
în 6 secunde, cu serverul simulat. Precizia SOS de 1–1,5 m e o țintă, atinsă doar în simulare. NFC-ul nu a fost încă
încercat pe telefoane reale. Nu avem recunoaștere de piese după sunet, ancore ARCore sau UWB.

**Înainte de demo (lista de verificare):**
1. `firebase deploy --only firestore:rules,firestore:indexes,storage` (reacțiile, gașca, cozile, alertele meteo și
   reminderele au nevoie de regulile și indexul noi) și `firebase deploy --only functions` (notificarea orară cu poză,
   push-ul gășcii, reminderele, alerta meteo).
2. `firebase deploy --only hosting` și demo-ul de pe site-ul publicat: codul QR de pe `localhost` nu ajunge la telefon.
3. Intră o dată cu contul de organizator și verifică în secțiunea Public că moderarea pozelor scrie „Pornită”.
   Programul serii e între 19:00 și 23:45, după ora reală: dacă prezentați ziua, pe telefon nu cântă nimeni „acum”.
   Mutați din Organizator → Program câteva concerte în jurul orei voastre.
4. Cu o zi înainte, echipa postează la câteva momente de pe scene diferite: pagina Impact nu pornește de la zero.
5. Două dispozitive pregătite: laptopul cu panoul organizatorului, un telefon logat ca participant. Wi-Fi de rezervă
   (hotspot).
6. Alege pe telefon și pe laptop **același festival** (Beach, Please! sau NIBIRU): pozele se văd la festivalul la care
   au fost postate.
7. Pe telefonul de demo: o gașcă făcută dinainte (cu un al doilea telefon în ea), două-trei concerte salvate (pentru
   remindere) și notificările permise. Limba pusă pe RO; trecerea pe EN se arată live, dacă juriul întreabă.

## 3. Originalitate (20%)

- **Un minut comun pentru tot festivalul.** Aplicațiile de festival dau informații; VibeSync dă un ritual: toată lumea
  ridică telefonul în același minut, iar organizatorul vede festivalul prin ochii publicului, scenă cu scenă.
- **Poza dublă**: ce vezi și reacția ta în aceeași poză, nu doar o poză cu scena.
- **Macheta festivalului**: harta se construiește la derulare, ca o machetă de arhitectură filmată, și devine harta 3D
  cu traseul până la scena ta.
- **Compensații la modificări de program**: când un concert e mutat, participantul care l-a salvat primește alternativa
  și opțiunile, nu doar o notificare.
- **Delegarea**: biletul, brățara sau alertele SOS pot fi date unei persoane de încredere (prieten, părinte). E o
  demonstrație: invitația pe e-mail nu pleacă încă.
- **SOS fără semnal**: cererea trece din telefon în telefon până la unul cu internet. Serverul o recunoaște după numărul
  ei, deci nu se numără de două ori.
- **Harta vie 3D**: festivalul pe ecran mare, peste macheta fotografică. Are trei moduri: mulțimea, oră cu oră; locurile
  periculoase, în oameni pe metru pătrat; un incident, care recalculează ieșirile și drumul echipei medicale când apeși pe hartă.
- **Simte basul**: basul devine vibrație, pentru cine nu aude.
- **Wrapped-ul pe machetă**: nimeni nu are drumul tău prin festival desenat pe macheta 3D a festivalului, seară după
  seară, cu pozele tale înfipte unde le-ai făcut și cu momentul în care v-ați pierdut și v-ați regăsit cu gașca.
- **Gașca pe hartă**: ce faci de obicei pe un grup de chat („unde sunteți?”) devine o hartă cu fețele prietenilor și un
  buton pentru „m-am pierdut”.
- **Cozi din trei surse**: organizatorul, senzorii și publicul, cu sursa scrisă lângă fiecare valoare.

Dacă juriul compară cu aplicațiile de tip „o poză pe zi la ora X”: acolo momentul e despre prietenii tăi; aici e legat de
loc și de scenă, și produce date pentru organizator, artiști și parteneri.

## 4. Aplicabilitate (15%)

- **Fără server de întreținut**: Firebase (Hosting, Auth, Firestore, Storage), plătit după folosire.
- **Fără instalare din magazin**: site + aplicație web pe telefon (manifest); aplicația Android e opțională, pentru partea
  fără semnal. Pornește dintr-un cod QR de pe brățară,
  bilet sau ecranele de lângă scene.
- **Se mută pe alt festival** schimbând datele (`backend/comun/festival.js`) și macheta; aplicația are deja două festivale
  (Beach, Please! cu tema verde, NIBIRU cu tema mov).
- **Se leagă de ce există deja**: ocuparea zonelor vine în festival de la scanările brățărilor la intrări, biletele și
  cashless-ul de la furnizorul de ticketing, cozile de la numărătoarele de la baruri (`occupancySensor`), vremea de la
  Open-Meteo (gratuit, fără cheie).
- **Pentru public internațional**: română și engleză din același cod; o limbă nouă e un dicționar nou (`backend/limba/`).
- **Ce mai trebuie pentru producție** (dacă întreabă): probe pe teren pentru Bluetooth și precizia SOS; semnarea aplicației
  Android pentru Google Play; parole noi pentru conturile demo; acordul pentru folosirea pozelor (GDPR) la prima postare,
  inclusiv verificarea lor de către Sightengine, și un plan Sightengine plătit; plăți Stripe reale; legarea pozelor de artist după ora setului;
  clipurile machetei pe un CDN.

## 5. Prezentare (10%): scenariul de 4 minute

| Timp | Ce se întâmplă |
|---|---|
| 0:00–0:30 | **Problema.** La un festival cu zeci de mii de oameni, organizatorul nu vede ce trăiește publicul, artistul pleacă fără nimic în afară de aplauze, iar partenerii primesc estimări. |
| 0:30–1:15 | **Participantul** (pe ecran, telefonul): macheta care se construiește, harta 3D, programul meu cu „Pleci la 20:05”, un concert mutat cu alternativa lui, gașca pe hartă, cea mai scurtă coadă. |
| 1:15–2:15 | **Momentul VibeSync, live.** Organizatorul apasă „Pornește momentul acum” (Organizator → Moment). Juriul scanează codul QR de pe ecran și postează. Pozele celorlalți se deblochează după postare. |
| 2:15–3:15 | **Impactul.** Pagina Impact: cifrele s-au schimbat cu pozele juriului. Raportul pentru artist: „Copiază raportul”, gata de trimis managementului. |
| 3:15–3:45 | **Organizatorul în festival.** SOS live, o alertă care apare pe telefon în aceeași secundă, un voluntar care trimite un mesaj de pe pagina Staff, camera AI care numără oamenii. **Harta vie 3D:** „Locuri periculoase” și „Vezi ora cea mai aglomerată”, apoi „Un incident” și un clic pe hartă (sau tastele 2 și 3). Wrapped-ul unui participant, ca final de festival: drumul pe machetă și clipul gata de distribuit. |
| 3:45–4:00 | **De ce acum:** merge pe Firebase, fără server, fără instalare, iar pe Android și fără semnal, în română și engleză, se mută pe orice festival. |

Regula de aur: demo-ul arată întâi ce produce aplicația (pozele juriului devin cifre), apoi cum e făcută.
