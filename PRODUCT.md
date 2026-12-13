# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Juriul hackathonului (publicul decisiv).** Când două nevoi se bat cap în cap, designul decide pentru juriu. Juriul
  vede VibeSync într-un demo live de 4 minute, pe două ecrane (telefonul participantului și panoul organizatorului), și
  postează el însuși din sală. Notează pe criteriile din [jurizare/JURIZARE.md](jurizare/JURIZARE.md): Impact 30%, Funcționalitate 25%,
  Originalitate 20%, Aplicabilitate 15%, Prezentare 10%.
- **Participantul la festival**, pe telefon (`frontend/mobile.html`): harta, programul cu remindere, biletul,
  Momentul VibeSync, gașca, cozile, SOS, recapul și Wrapped-ul. Juriul judecă produsul prin ochii lui.
- **Organizatorul**, pe site (`frontend/index.html`, rol organizator) și în panoul SOS live
  (`frontend/organizator.html`): impactul, raportul pentru artiști, aglomerația, cozile, alertele meteo,
  concertul-surpriză, modificările de program și mesajele.
- **Artiștii** primesc raportul cu publicul lor (din panou: Impact → Raport), trimis prin organizator.

## Product Purpose

VibeSync e aplicația unui festival care sincronizează tot publicul. O dată pe oră, la același minut pe toate
telefoanele, festivalul postează ce vede, iar organizatorul primește înapoi cifre: cine, unde și cât de implicat.
Participantul are tot festivalul într-un singur loc, iar la final pleacă acasă cu recapul și Wrapped-ul lui, pe care le
distribuie.

Succesul imediat: juriul înțelege și ține minte produsul din demo-ul de 4 minute și îl notează sus pe toate cele cinci
criterii. Succesul de produs: mai multă implicare în festival și după el, servicii noi pentru artiști și cifre pentru
organizator și parteneri.

## Positioning

- **Momentul VibeSync**: același minut-surpriză, o dată pe oră, pe toate telefoanele, fără server. Poza e dublă (camera
  din spate + selfie), iar pozele celorlalți stau blurate până postezi și tu.
- **Macheta festivalului ca hartă a tuturor lucrurilor**: drumul tău, pozele, gașca și cozile stau pe aceeași machetă,
  iar Wrapped-ul desenează pe ea festivalul tău.
- **Bucla participant → organizator**: ce face publicul ajunge live ca cifre în panou (implicarea pe scene, raportul
  pentru artist), iar ce trimite organizatorul ajunge imediat pe toate telefoanele (alertă meteo, aglomerație,
  concert-surpriză).

## Operating Context

- Proiect de hackathon, prezentat live: scenariul de 4 minute și lista de verificare sunt în
  [jurizare/JURIZARE.md](jurizare/JURIZARE.md). Demo-ul are mereu două ecrane: telefonul și panoul.
- Festivalurile: **Beach, Please!** (Costinești, pe malul Mării Negre; 7–11 iulie în fiecare an) și **NIBIRU** (tot
  restul anului, în logica aplicației). Se schimbă din selectorul de festival.
- La festival, participantul folosește aplicația noaptea, afară, în mulțime, de pe telefon. Pornește dintr-un cod QR (de
  pe brățară, bilet sau ecranele de lângă scene), fără instalare din magazin.
- Datele live trec prin Firebase (Auth, Firestore, Storage, Cloud Functions, push).

## Capabilities and Constraints

- **Suprafețe:** site-ul (`frontend/index.html`: participant + administrare), varianta de telefon
  (`frontend/mobile.html`) și panoul SOS live (`frontend/organizator.html`).
- **Cod:** JavaScript simplu, fără framework, pe Firebase Hosting. Fiecare funcție are același nume de folder în
  `frontend/` (design) și `backend/` (logică). Testele rulează cu `node --test backend/teste/`.
- **Limbi:** română și engleză din același cod (`backend/limba/`). Codul și textele sursă sunt în română.
- **Teme:** fiecare festival are tema lui (verde la Beach, Please!, mov la NIBIRU). Tema verde se generează cu
  `instrumente/tema-verde.py`.
- **Portabil:** se mută pe alt festival schimbând datele (`backend/comun/festival.js`) și macheta.
- **Date demo:** salvările din program, biletele și cozile sunt demonstrative și marcate „date demo”. Pozele, oamenii și
  interacțiunile sunt live.
- **Nedecis pentru producție** (din JURIZARE.md): scoaterea contului `admin` încorporat, acordul GDPR pentru poze la prima
  postare, legarea pozelor de artist după ora setului și clipurile machetei pe un CDN.

## Brand Commitments

- **Co-branding egal:** VibeSync și festivalul apar la fel de vizibil. Aplicația nu e nici doar un skin al festivalului,
  nici un brand VibeSync cu festivalul pus pe fundal.
- **Acord confirmat:** avem acordul Beach, Please! / NIBIRU să le folosim numele, logo-urile și pozele în aplicație.
- Numele produsului: **VibeSync**. Funcțiile cu nume proprii: Momentul VibeSync, Gașca mea, Recapul, Wrapped-ul,
  Pozele festivalului, Cozi live, Pulsul festivalului.

## Evidence on Hand

- Macheta fiecărui festival (imagini și clipuri): `frontend/assets/macheta-bp/` (Beach, Please!) și
  `frontend/assets/macheta/` (NIBIRU).
- Pitch-ul pe criterii, scenariul demo-ului și răspunsurile sincere pentru juriu: [jurizare/JURIZARE.md](jurizare/JURIZARE.md).
- Date live din Firebase: pozele de la Momentul VibeSync, reacțiile, comentariile, SOS-urile, gașca.
- **Lipsesc, nu se inventează:** utilizatori reali la un festival, testimoniale, cifre de adopție, parteneri semnați
  și prețuri. Exemplul cu Lidl din Mesaje e un mesaj demonstrativ, nu un parteneriat.

## Product Principles

1. **Se vede în 4 minute.** O funcție contează dacă juriul o înțelege live, cu cauza pe un ecran și efectul pe celălalt.
2. **Live pe bune, demo marcat.** Cifrele live vin din Firebase. Tot ce e demonstrativ poartă eticheta lui și nu se dă
   drept real.
3. **Două branduri, egale.** Fiecare ecran arată și festivalul, și VibeSync. Niciunul nu-l acoperă pe celălalt.
4. **Telefonul din festival e testul de realism.** Juriul decide, dar produsul trebuie să țină noaptea, în mulțime, cu
   o mână liberă și cu semnal slab.
5. **Festivalul e date, nu cod.** Tot ce ține de un festival anume vine din date și din machetă, ca să se mute pe altul.
