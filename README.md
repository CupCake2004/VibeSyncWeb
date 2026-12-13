# VibeSync

Aplicația de festival pentru Beach, Please! și NIBIRU. Participanții au harta, programul, biletele, amintirile și asistentul Vibo. Organizatorii și staff-ul gestionează alertele, accesul și aglomerația.

[Deschide aplicația](https://hackstage2026.web.app) · [Lista celor 100 de funcții](documente/VibeSync%20lista%20final%C4%83%20a%20func%C8%9Biilor.docx)

## Aplicațiile

| Interfață | Unde o găsești |
|---|---|
| Participant pe telefon | [Aplicația mobilă](https://hackstage2026.web.app/frontend/mobile.html) |
| Participant pe web | [Site-ul festivalului](https://hackstage2026.web.app) |
| Organizator | [Panoul organizatorului](https://hackstage2026.web.app/frontend/organizator.html) |
| Staff | [Aplicația de teren](https://hackstage2026.web.app/frontend/staff.html) |
| Android | [Instrucțiuni de compilare](android/README.md) |

## Structura proiectului

| Folder | Conținut |
|---|---|
| [frontend/](frontend/) | Pagini, stiluri și resurse vizuale, grupate pe funcții |
| [backend/](backend/) | Logica aplicației, Cloud Functions, reguli Firebase și teste |
| [android/](android/) | Aplicația Android și integrarea cu telefonul |
| [jurizare/](jurizare/README.md) | Pitch-ul pentru juriu, videoclipurile, PDF-ul de prezentare și jurnalul de dezvoltare cu AI |
| [documente/](documente/) | Lista celor 100 de funcții, în Word, și conversațiile cu AI |
| [demo/](demo/) și [macheta/](macheta/) | Prototipurile interfeței și ale machetei festivalului |
| [instrumente/](instrumente/), [data/](data/) și [prompturi/](prompturi/) | Scripturi pentru resurse, date demonstrative și materiale folosite la dezvoltare |

## Rulare și testare

- Site-ul local: `firebase serve --only hosting --port 5173`, apoi http://localhost:5173
- Cu plățile Stripe și funcțiile de server: `firebase emulators:start --only functions,hosting --project hackstage2026`
- Testele automate: `node backend/functions/scripts/run-tests.cjs`
- Publicarea: `firebase deploy`
