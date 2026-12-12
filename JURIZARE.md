# VibeSync pe criteriile juriului

> **VibeSync e aplicația unui festival care sincronizează tot publicul.** O dată pe oră, la același minut pe toate
> telefoanele, festivalul postează ce vede, iar organizatorul primește înapoi cifre: cine, unde și cât de implicat.
> Participantul are harta, programul live cu remindere „pleacă acum”, biletul, gașca lui pe hartă, cozile live și SOS
> într-un singur loc, în română sau engleză; artistul primește după concert raportul cu publicul lui, iar fiecare
> participant pleacă acasă cu recapul lui.

Documentul urmează criteriile în ordinea ponderii: ce arătăm la fiecare, unde se vede în demo și ce spunem dacă juriul
întreabă. Nu se publică pe site (`firebase.json` ignoră fișierele `*.md`).

| Criteriu | Pondere | Ce arătăm |
|---|---|---|
| Impact | 30% | Pagina **Impact** (organizator): implicarea live, scenele, raportul pentru fiecare artist |
| Funcționalitate | 25% | Totul merge pe Firebase, live, pe două ecrane: telefonul participantului și panoul organizatorului (alertă meteo, cozi, gașcă, remindere) |
| Originalitate | 20% | Momentul VibeSync sincronizat pe tot festivalul, poza dublă, Wrapped-ul cu drumul tău pe machetă, gașca pe hartă, macheta 3D la derulare |
| Aplicabilitate | 15% | Fără server propriu, fără instalare din magazin, costuri mici, în română și engleză, se mută pe orice festival |
| Prezentare | 10% | Scenariul de 4 minute de mai jos, cu juriul care postează din sală |

---

## 1. Impact (30%)

Criteriul: cât crește audiența, implicarea sau vizualizările, ori serviciul pentru artiști, talente și clienți.

**Pentru public (implicare și vizualizări)**
- **Momentul VibeSync**, o dată pe oră, la un minut surpriză: notificarea vine cu o poză a festivalului și ai 2 minute
  ca să postezi poza dublă (camera din spate + selfie). Pozele celorlalți stau blurate până postezi și tu: motivul să
  deschizi aplicația în fiecare oră. La Beach, Please! se postează doar pe 7–11 iulie (5 zile, în fiecare an), la NIBIRU tot restul anului.
- Reacțiile (inițiala ta + un emoji, fără poze de profil), comentariile și **Pozele festivalului** pe zile, ore și scene:
  conținutul rămâne după festival. Pe calculator doar se privesc; pozele se fac din telefon.
- Programul personal, alternativele când un concert e mutat sau anulat, concertul-surpriză trimis ca notificare.
- **Recapul tău**: la final, pozele tale de la Momentul VibeSync devin o poveste (momente prinse, cât de des la timp,
  seria, scena și ora ta, poza preferată de ceilalți, un titlu ca „Pasăre de noapte”), distribuită ca imagine pe
  rețele: fiecare participant face reclamă festivalului după ce s-a terminat.
- **Wrapped-ul de festival**: la final, festivalul tău în carduri, ca un clip vertical: serile, drumul tău desenat pe
  macheta festivalului cu pozele exact unde le-ai făcut, kilometrii, top 5 locuri, gașca (unde v-ați pierdut și unde
  v-ați regăsit) și titlul tău. Clipul se distribuie direct din telefon, cu macheta festivalului în fiecare cadru.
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
- **Alertă meteo**: panoul propune alerte din prognoza pentru Costinești (furtună, rafale, caniculă); trimisă, ajunge
  într-o secundă sus pe toate telefoanele, cu drumul spre adăpost sau spre apă și pauză pe scene dacă e nevoie.

**În demo:** Panou → „Vezi impactul”. Cifrele de sus (poze, oameni implicați, interacțiuni, cât la sută la timp) se
schimbă singure când cineva postează sau reacționează.

**Ce spunem sincer:** salvările din program, biletele și cozile sunt date demonstrative (pagina le marchează „date demo”);
pozele, oamenii și interacțiunile sunt live, din Firebase. În festival, pozele se leagă de artist și după ora setului,
nu doar după scenă și zi.

## 2. Funcționalitate (25%)

Ce merge cap-coadă, pe date reale:
- Conturi (Firebase Auth); participantul ajunge pe telefon în `mobile.html`, organizatorul în panou.
- Momentul VibeSync automat, o dată pe oră, același minut pe toate telefoanele, fără server; organizatorul îl poate
  porni oricând. Postarea (Storage), reacțiile, comentariile, ștergerea și moderarea, toate live.
- SOS cu localizare (poziție, punct pe hartă sau codul reperului) → panoul SOS live al echipei → starea revine la participant.
- Ocuparea zonelor trimisă din panou → Pulsul festivalului la participanți, imediat.
- Concertul-surpriză trimis din panou → notificare și program la participanți.
- Alerta meteo trimisă din panou (propusă din prognoza Open-Meteo) → bandă sus pe toate telefoanele, vibrație, push.
- Cozile: valoarea din panou, de la senzori sau din rapoartele participanților → Mai multe → Cozi acum și filtrul de pe hartă.
- Gașca mea: cod + cod QR, locurile prietenilor pe hartă, alerta „M-am pierdut” cu push la ceilalți.
- Remindere: ora plecării pentru fiecare concert salvat, în aplicație și ca push de pe server (`tickReminders`).
- Recapul: povestea pe ecran întreg și imaginea 1080×1920 de distribuit.
- Limba: RO / EN pe login, pe telefon (Mai multe) și pe site (header).
- Regulile Firestore și Storage verifică tot ce se scrie (`backend/firebase/`).
- 62 de teste automate: `node --test backend/teste/` (momentele, perioadele festivalurilor, codul QR, datele
  festivalului, calculul impactului, recapul, cozile, vremea, reminderele, traducerea, funcțiile serverului).

**Înainte de demo (lista de verificare):**
1. `firebase deploy --only firestore:rules,firestore:indexes,storage` (reacțiile, gașca, cozile, alertele meteo și
   reminderele au nevoie de regulile și indexul noi) și `firebase deploy --only functions` (notificarea orară cu poză,
   push-ul gășcii, reminderele, alerta meteo).
2. `firebase deploy --only hosting` și demo-ul de pe site-ul publicat: codul QR de pe `localhost` nu ajunge la telefon.
3. Contul de organizator cu `role: "organizer"` în Firestore (nu doar contul local `admin`).
4. Cu o zi înainte, echipa postează la câteva momente de pe scene diferite: pagina Impact nu pornește de la zero.
5. Două dispozitive pregătite: laptopul cu panoul organizatorului, un telefon logat ca participant. Wi-Fi de rezervă
   (hotspot).
6. În afara zilelor 7–11 iulie, demo-ul se face pe **NIBIRU** (tema mov): la Beach, Please! se postează doar atunci, iar
   telefonul arată cele 5 zile și butonul „Treci la NIBIRU”.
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
- **Delegarea**: biletul, brățara sau alertele SOS pot fi date unei persoane de încredere (prieten, părinte).
- **Recapul-poveste**: nu o statistică seacă, ci festivalul tău spus în slide-uri, cu un titlu pe care îl distribui.
- **Wrapped-ul pe machetă**: nimeni nu are drumul tău prin festival desenat pe macheta 3D a festivalului, seară după
  seară, cu pozele tale înfipte unde le-ai făcut și cu momentul în care v-ați pierdut și v-ați regăsit cu gașca.
- **Gașca pe hartă**: ce faci de obicei pe un grup de chat („unde sunteți?”) devine o hartă cu fețele prietenilor și un
  buton pentru „m-am pierdut”.
- **Cozi din trei surse**: organizatorul, senzorii și publicul, cu sursa scrisă lângă fiecare valoare.

Dacă juriul compară cu aplicațiile de tip „o poză pe zi la ora X”: acolo momentul e despre prietenii tăi; aici e legat de
loc și de scenă, și produce date pentru organizator, artiști și parteneri.

## 4. Aplicabilitate (15%)

- **Fără server de întreținut**: Firebase (Hosting, Auth, Firestore, Storage), plătit după folosire.
- **Fără instalare din magazin**: site + aplicație web pe telefon (manifest), pornește dintr-un cod QR de pe brățară,
  bilet sau ecranele de lângă scene.
- **Se mută pe alt festival** schimbând datele (`backend/comun/festival.js`) și macheta; aplicația are deja două festivale
  (Beach, Please! cu tema verde, NIBIRU cu tema mov).
- **Se leagă de ce există deja**: ocuparea zonelor vine în festival de la scanările brățărilor la intrări, biletele și
  cashless-ul de la furnizorul de ticketing, cozile de la numărătoarele de la baruri (`occupancySensor`), vremea de la
  Open-Meteo (gratuit, fără cheie).
- **Pentru public internațional**: română și engleză din același cod; o limbă nouă e un dicționar nou (`backend/limba/`).
- **Ce mai trebuie pentru producție** (dacă întreabă): contul `admin` încorporat se scoate (rolul de organizator vine doar
  din Firestore); acordul pentru folosirea pozelor (GDPR) la prima postare; legarea pozelor de artist după ora setului;
  clipurile machetei pe un CDN.

## 5. Prezentare (10%): scenariul de 4 minute

| Timp | Ce se întâmplă |
|---|---|
| 0:00–0:30 | **Problema.** La un festival cu zeci de mii de oameni, organizatorul nu vede ce trăiește publicul, artistul pleacă fără nimic în afară de aplauze, iar partenerii primesc estimări. |
| 0:30–1:15 | **Participantul** (pe ecran, telefonul): macheta care se construiește, harta 3D, programul meu cu „Pleci la 20:05”, un concert mutat cu alternativa lui, gașca pe hartă, cea mai scurtă coadă. |
| 1:15–2:15 | **Momentul VibeSync, live.** Organizatorul apasă „Pornește momentul acum”. Juriul scanează codul QR de pe ecran și postează. Pozele celorlalți se deblochează după postare. |
| 2:15–3:15 | **Impactul.** Pagina Impact: cifrele s-au schimbat cu pozele juriului. Raportul pentru artist: „Copiază raportul”, gata de trimis managementului. |
| 3:15–3:45 | **Organizatorul în festival.** SOS live, alerta meteo propusă din prognoză care apare pe telefon în aceeași secundă, cozile, concertul-surpriză. Wrapped-ul unui participant, ca final de festival: drumul pe machetă și clipul gata de distribuit. |
| 3:45–4:00 | **De ce acum:** merge pe Firebase, fără server, fără instalare, în română și engleză, se mută pe orice festival. |

Regula de aur: demo-ul arată întâi ce produce aplicația (pozele juriului devin cifre), apoi cum e făcută.
