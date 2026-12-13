# VibeSync: lista finală a funcțiilor
13 decembrie 2026
## Pe scurt
**VibeSync are 100 de funcții: 23 pentru participant, 38 de unelte în Trusa de festival, 30 pentru organizator și 9 pentru staff.** Toate sunt live pe [hackstage2026.web.app](https://hackstage2026.web.app), iar aplicația Android le adaugă pe cele pe care un browser nu le poate face.
## Cum se leagă laptopul, telefonul și Android
Toate trei folosesc același cont și aceeași bază de date (Firebase). Ce faci pe unul apare imediat pe celelalte. E un singur login: organizatorul și staff-ul ajung singuri pe pagina lor.
[latimi] 2197,2243,4920
|  | Pentru cine | Ce face |
| **Laptop (web)** | Participantul acasă și organizatorul | Vezi harta, programul și pozele, reacționezi, cumperi bilete. Organizatorul conduce festivalul din pagina lui. |
| **Telefon (browser)** | Participantul la festival și staff-ul | Aplicația întreagă, fără instalare: faci poze, ceri ajutor, îți găsești prietenii. Merge după ora reală a României. |
| **Aplicația Android** | Participantul la festival, fără semnal | Tot ce e pe telefon, plus Bluetooth între telefoane, NFC, barometru și busolă. Pornește și în mod avion. |
Trei exemple de legătură:
- **Poza:** o faci pe telefon, trece prin filtrul de moderare, apare pe laptop, iar cifrele din secțiunea Public cresc.
- **SOS:** îl trimiți de pe telefon, organizatorul îl vede pe hartă, iar starea echipei vine înapoi pe telefon. Pe Android pleacă și fără internet, prin telefoanele din jur.
- **Alerta:** organizatorul o trimite de pe laptop și apare pe toate telefoanele, cu notificare.
Laptopul nu e doar o vitrină: pagina organizatorului e partea lui completă. Doar Trusa, SOS-ul adevărat și pagina Staff sunt numai pe telefon.
## Cele 23 de funcții ale participantului
Toate merg pe telefon și în aplicația Android. Ultima coloană spune ce se poate de pe laptop.
[latimi] 720,1719,3645,1546,1730
| Nr. | Funcția | Ce face | Unde, pe telefon | Pe laptop |
| 1 | Harta festivalului | Scenele, locurile și drumul până la ele | Acasă → Hartă | Da, cu film la derulare |
| 2 | Programul și planul meu | Salvezi concerte și vezi cât mergi între ele. Concertele trec singure în „live” și „încheiat”, după ora reală | Program | Da, cu ora demonstrativă |
| 3 | Concerte mutate sau anulate | Primești o alternativă, nu doar vestea | Program | Da |
| 4 | Remindere „pleacă acum” | Îți spune când să pleci ca să ajungi la timp | Clopoțelul de sus | Nu |
| 5 | Artiștii | Cine cântă și când | Acasă → Alte funcții | Da |
| 6 | Ghidul | Acces, camping, reguli, întrebări | Acasă → Ghid | Da |
| 7 | Bilete și plată | Cumperi și plătești prin Stripe (mod de test) | Acasă → Bilete | Da |
| 8 | Contul meu | Biletul cu cod QR, brățara cashless, limba, ieșirea din cont | Contul meu | Da |
| 9 | Delegarea | Dai biletul sau brățara cuiva de încredere (demonstrație) | Contul meu | Da |
| 10 | Momentul VibeSync | Poză din spate plus selfie, o dată pe oră. Pozele le văd doar cei cu bilet | Amintiri | Doar vezi pozele |
| 11 | Reacții și comentarii | Emoji și mesaje la pozele altora | Amintiri | Doar reacții |
| 12 | Wrapped | Festivalul tău ca un film, cu drumul pe hartă, din zilele biletului tău | Amintiri | Da |
| 13 | Gașca mea | Prietenii pe hartă și butonul „M-am pierdut” | Gașca mea | Nu |
| 14 | Cozi live | Cea mai scurtă coadă, cu drum cu tot | Acasă → Cozi acum | Nu |
| 15 | Vremea și alertele | Prognoza și avertizările organizatorului | Acasă | Nu |
| 16 | Concert-surpriză | Apare când îl anunță organizatorul | Program | Da |
| 17 | SOS | Ții apăsat 2 secunde și vine echipa. E la vedere la orice oră | Sus, în orice pagină | Doar demonstrație |
| 18 | Pulsul festivalului | Cât de plină e fiecare zonă | Acasă → Alte funcții | Da |
| 19 | Festival Intelligence | Unde se va aglomera în 15 minute | Hartă, mai jos | Da |
| 20 | Vibo, asistentul festivalului | Întrebi orice despre festival și aplicație: program, bilete, hartă, reguli, gașcă, cort, tren. Răspunde un model AI (Gemma 3 4B, la DeepInfra) din datele aplicației și îți deschide pagina sau unealta potrivită; fără internet caută singur pe telefon | Acasă → Vibo | Nu |
| 21 | Cum se vede de aici | Scena principală văzută din mai multe locuri | Hartă → scena principală | Da |
| 22 | Notificări | Moment, gașcă, remindere, alerte. Aplicația îți arată cum le pornești, și pe iPhone | Clopoțelul de sus | Da |
| 23 | Română și engleză | Toată aplicația în două limbi | Contul meu | Da |
Unde apare poza: la festivalul ales sus, Beach, Please! sau NIBIRU. Se postează oricând, la oricare dintre ele, cu cont.
## Trusa de festival: 14 unelte pe telefon
Uneltele se deschid din Vibo (Acasă → Vibo): îl întrebi sau alegi din „Toate uneltele”. 13 unelte merg și în browser; Rețeaua fără semnal cere aplicația Android.
[latimi] 720,2310,4207,2123
| Nr. | Unealta | Ce face | În plus, pe Android |
| 24 | Unde mi-e cortul | Salvezi locul, iar o săgeată te duce înapoi | Barometru și câmp magnetic |
| 25 | Baterie pe terminate | Ecran negru cu biletul, cortul și SOS | Scade luminozitatea |
| 26 | Rețea fără semnal | Mesaje și SOS din telefon în telefon, cel mult 6 salturi | Merge doar aici |
| 27 | Mergem împreună | Pleci în grup spre camping sau gară | La fel |
| 28 | Pierdute și găsite | Anunțuri și mesaje între oameni | Telefonul pierdut, auzit prin Bluetooth |
| 29 | Detectarea căderii | Te întreabă dacă ești bine, apoi deschide SOS | Barometrul confirmă căderea |
| 30 | Apă și odihnă | Îți spune când să bei apă | La fel |
| 31 | Simte basul | Basul devine vibrație, și pentru cine nu aude | Vibrația urmează puterea basului |
| 32 | Setlistul serii | La ce concerte ai fost și unde ai dansat cel mai tare | La fel |
| 33 | Unde se aude bine | Măsoară sunetul din loc în loc | La fel |
| 34 | Nota comună | Cine a plătit și cine cui dă, fără internet | Schimb prin atingere (NFC) și Bluetooth |
| 35 | Contact rapid | Dai contactul prin cod QR | Atingi telefoanele (NFC) |
| 36 | Mesaj în nisip | Se deschide doar unde l-ai lăsat, la vreo 30 m | La fel |
| 37 | Scena secretă | Se deblochează când trei din gașcă sunt împreună | Verifică și prin Bluetooth |
## Cele 13 funcții ale organizatorului
Se văd doar cu un cont cu rol de organizator. Toate sunt într-o singură interfață, cu meniul în stânga; coloana „Unde” spune secțiunea.
[latimi] 720,2039,4520,2081
| Nr. | Funcția | Ce face | Unde |
| 38 | Ce cere atenție acum | SOS-urile, mesajele staff-ului, cea mai plină zonă și alerta activă, pe o pagină | Acum |
| 39 | Programul și artiștii | Tabele pe care le schimbi direct; cine a salvat concertul primește notificare | Program, Artiști |
| 40 | Alerte către participanți | Furtună, vânt, caniculă, copil pierdut, evacuare sau un anunț, cu notificare la toți | Alerte |
| 41 | Echipa | Adaugi staff după e-mail, vezi ce trimit voluntarii, le răspunzi | Echipa |
| 42 | Aglomerație și cozi | Ocuparea fiecărei zone, cu sursa ei; cozile se calculează din câți oameni numeri | Aglomerație |
| 43 | Camera AI | Numără oamenii dintr-o cameră, o filmare sau un live de pe YouTube și trimite ocuparea zonei | Aglomerație |
| 44 | Moderarea feed-ului | Fiecare poză nouă e verificată automat; vezi ce a fost blocat și ce s-a raportat | Public |
| 45 | Momentul și concertul-surpriză | Le pornești pentru tot festivalul | Moment |
| 46 | Impactul | Câte poze, câți oameni și câte interacțiuni, live | Public |
| 47 | Raportul pentru artist | Cifrele concertului lui, gata de trimis | Public → Raport |
| 48 | SOS live | Alertele pe hartă și starea echipei, cu sunet la o cerere nouă | SOS |
| 49 | Happy Hour | Propune o reducere când o coadă trece de 12 minute | Aglomerație |
| 50 | Harta vie 3D | Unde se strânge lumea, unde devine periculos și pe unde iese la un incident | Harta vie |
## Pagina Staff, pentru voluntari
[latimi] 720,2039,4520,2081
| Nr. | Funcția | Ce face | Unde |
| 51 | Pagina Staff | Voluntarul trimite la bază ce se întâmplă (medical, siguranță, aglomerație, om pierdut), spune cât e de plin la el și primește mesajele bazei | Doar pe telefon, după login |
## Funcțiile adăugate pe 13 decembrie
Adăugate pe 13 decembrie 2026. Cele de participant sunt în Trusa de festival, pe telefon și în aplicația Android; cele marcate „legat” folosesc aceleași date ca organizatorul și staff-ul (backend/operatiuni/ops-api.js).
### Participant: Planifică seara, Drum, Accesibilitate, De la organizator, Poze
[latimi] 720,2310,4207,2123
| Nr. | Unealta | Ce face | Legătura |
| 52 | Planificator de seară | Alegi artiștii obligatorii, mersul maxim și pauzele; primești seri care chiar se pot face | Programul live |
| 53 | Compromis pentru gașcă | Fiecare își alege 3 concerte; planul îl favorizează pe cel care pierde cel mai mult | Legat, între conturile găștii |
| 54 | Plan de rezervă | Ce faci dacă se decalează un set, dacă vă pierdeți sau dacă pleci devreme | Se trimite gășcii |
| 55 | Cât de sigur e programul | Confirmat de organizator, orientativ sau schimbat, pentru fiecare oră | Programul live |
| 56 | Întreabă festivalul | „Ce pot vedea până la 22:30 de la intrarea B?”, cu datele folosite | Program, hartă, aglomerație |
| 57 | Bugetul zilei | Două variante comparate: bilet, drum, mâncare, cazare | Prețurile biletelor |
| 58 | Concertele mele în calendar | Concertele salvate și alarma de plecare, în calendarul telefonului | Fișier .ics |
| 59 | Traseu cu marjă | Timpul obișnuit și cel prudent, după aglomerație | Harta |
| 60 | Punct de întâlnire corect | Locul unde ajunge cel mai repede și prietenul cel mai îndepărtat | Gașca |
| 61 | Drum pentru scaun rulant | Suprafață fermă, ritm mai lent, punctul ferm cel mai apropiat | Harta |
| 62 | Unde e liniște | Zonele calme acum, peste 30 și peste 60 de minute | Programul |
| 63 | Ultima conexiune spre casă | Ora la care pleci ca să prinzi trenul sau autobuzul | Orarul transportului |
| 64 | Drumul citit cu voce | Indicații după repere, citite cu voce, repetabile | Harta |
| 65 | Ce include fiecare bilet | Zonele și intrarea fiecărui tip de bilet, comparate | Magazinul |
| 66 | Descarcă festivalul | Harta, programul și ghidul salvate înainte de intrare, cu ora ultimei descărcări | Fără semnal |
| 67 | Ce e închis acum | Ce poartă, scenă sau serviciu merge, cine a anunțat și până când; avertizările de lumini | Legat, de la organizator |
| 68 | Shuttle și parcare | Locurile libere din următoarele curse și din fiecare parcare | Legat, de la organizator |
| 69 | Vot pentru bis | Votezi piesa de final când artistul deschide votul | Legat, rezultatul la organizator |
| 70 | Asistență la intrare | Ceri ajutor la o poartă și o oră; echipa confirmă | Legat, cu staff-ul |
| 71 | Unde e semnal | Măsori semnalul și vezi unde au reușit alții să trimită | Legat, măsurători voluntare |
| 72 | Recalibrare la reper | Scanezi codul de pe stâlp și harta știe unde ești | Repere tipărite de organizator |
| 73 | Ascunde fețe în poză | Estompezi fețe și brățări direct pe telefon | Fără upload |
| 74 | Cea mai bună poză | Ordonează o rafală după claritate și lumină | Fără upload |
| 75 | Card de comunicare | Pictograme și mesaje mari, în 4 limbi, fără semnal | Fără semnal |
### Organizator: Operațiuni și Logistică
[latimi] 720,2039,4520,2081
| Nr. | Funcția | Ce face | Unde |
| 76 | Panou oficial de stare | Publici starea porților, scenelor și serviciilor, cu valabilitate | Operațiuni |
| 77 | Jurnal operațional | Incident, responsabil, stare și confirmarea din teren | Operațiuni |
| 78 | Reluarea serii | Schimbările, incidentele și SOS-urile, în ordine, cu un cursor | Operațiuni |
| 79 | Încrederea în date | Pentru fiecare zonă: vârsta măsurătorii, sursele și cât diferă | Operațiuni |
| 80 | Contorizare reconciliată | O singură valoare pe zonă, din cameră, staff, organizator și estimare | Operațiuni |
| 81 | Prognoza după set | Unde merge lumea la 10, 20 și 30 de minute, cu interval | Operațiuni |
| 82 | Repere QR | Foaia de tipărit cu codurile de recalibrare | Operațiuni |
| 83 | Shuttle și parcare | Curse, locuri ocupate la urcare, locuri libere pe sectoare | Logistică |
| 84 | Vot pentru bis | Deschizi votul cu piesele aprobate, vezi rezultatul live, îl închizi | Logistică |
| 85 | Avertizări de lumini | Stroboscoape și lasere pe set și interval | Logistică |
| 86 | Planul de ture | Cine, ce zonă, ce interval, ce pauză; ajunge la staff | Logistică |
| 87 | Apă și stocuri | Nivel și consum; când se golește fiecare punct | Logistică |
| 88 | SOS-urile pe ore și zone | Unde și când s-au cerut cele mai multe ajutoare, ca un tabel colorat | Operațiuni |
| 89 | Poartă plină | Un buton: participanții sunt trimiși la cealaltă intrare, iar incidentul intră în jurnal | Operațiuni |
| 90 | Harta semnalului | Unde au internet participanții, din măsurătorile lor | Operațiuni |
| 91 | Raportul de final de seară | SOS-uri, incidente, bilete, intrări, asistență și voturi, pe o pagină de tipărit | Operațiuni |
| 92 | Porțile, pe cifre | Bilete scanate, bilete oprite și intrări numărate pe fiecare poartă, plus predările și verificările staff-ului | Logistică |
### Staff: fila Poartă
[latimi] 720,2039,4520,2081
| Nr. | Funcția | Ce face | Unde |
| 93 | Tura și zona mea | Tura dată de bază; rapoartele merg în zona turii | Poartă |
| 94 | Asistență la intrare | Vezi cererile participanților, le confirmi și le închizi | Poartă |
| 95 | Validarea biletelor fără internet | Scanezi sau scrii codul; formatul și dublurile se verifică pe telefon | Poartă |
| 96 | Sincronizarea scanărilor | Scanările făcute fără semnal pleacă singure; dublurile ajung la bază | Poartă |
| 97 | Numărătorul de intrări | +1 pentru fiecare om care intră; se trimite singur la bază | Poartă |
| 98 | Verificări la deschidere | Gard, lumini, apă, prim ajutor, ieșire de urgență, stație: bifezi și trimiți | Poartă |
| 99 | Predarea turei | Lași un mesaj pentru cine vine după tine în aceeași zonă | Poartă |
| 100 | Ce faci când… | Pașii pentru leșin, copil pierdut, bătaie, om băut, furtună, foc; merge fără internet | Poartă |
## Cum e moderat feed-ul
- **Pe telefon:** un filtru de nuditate (NSFWJS) verifică poza înainte să plece.
- **Pe server:** fiecare poză postată e verificată automat cu [Sightengine](https://sightengine.com): simboluri de ură, nuditate și violență. Ce nu trece dispare singur, iar autorul primește o notificare.
- **Comentariile** cu jigniri sunt oprite de regulile bazei de date.
- **Oricine** poate raporta o postare, iar organizatorul o poate șterge.
## Festival Intelligence, explicat simplu
E prognoza de aglomerație pentru următoarele 15 minute. Îi spune organizatorului unde se va strânge lumea înainte să se întâmple.
- Ia cât de plină e fiecare zonă acum și ce concerte încep sau se termină.
- Simulează 1.200 de oameni virtuali care se mută între scene.
- Arată pentru fiecare zonă „Acum” și „+15 min”.
- Propune o zonă mai liberă, dacă una e mult mai plină.
Nota din 100 se numește Crowd Vibe Score și se calculează pentru fiecare zonă, la ambele festivaluri:
**E = (0,40 · ρ/4,5 + 0,35 · σ/11 + 0,25 · (L − 60)/45) × 100**
- **ρ** = câți oameni sunt pe metru pătrat. O zonă plină (100%) înseamnă 5 oameni/m².
- **σ** = cât de tare se mișcă telefoanele, din senzorii lor, când participanții îi trimit.
- **L** = decibelii, din unealta Unde se aude bine.
- Dacă nu trimite nimeni mișcare sau sunet, contează doar densitatea.
**Riscul:** verde sub 2 oameni/m², galben de la 2, roșu de la 4,5. **Coada:** Legea lui Little, oamenii din rând împărțiți la câți sunt serviți pe minut.
Prognoza e o simulare și nu folosește inteligență artificială. Oamenii numărați de inteligența artificială vin de la Camera AI.
## Ce e real, ce e simulat și ce nu e făcut
**Real, live din Firebase:** conturile, pozele, moderarea, reacțiile, comentariile, SOS-ul, gașca, grupurile de drum, anunțurile, mesajele dintre staff și bază și comenzile organizatorului.
**Simulat sau de exemplu:** mulțimea, riscul și evacuarea din Harta vie, prognoza Festival Intelligence, salvările din program și cozile fără raport de la public. Orele concertelor sunt demonstrative.
**Doar demonstrație:** transferul biletului, e-mailul de delegare și abonarea la noutăți.
**Testat doar în laborator:**
- Rețeaua Bluetooth și SOS-ul fără internet merg între două telefoane virtuale, cu confirmare în 6 secunde. Pe telefoane reale nu au fost încercate.
- Precizia SOS de 1–1,5 m e o țintă atinsă în simulare, nu o măsurătoare.
- Atingerea telefoanelor (NFC) nu a fost încercată deloc.
- Camera AI găsește cei mai mulți oameni dintr-un cadru clar, nu pe toți. Într-o mulțime deasă numără mai puțini.
**Nu e făcut:**
- Recunoașterea pieselor după sunet: cere un serviciu plătit.
- Ancorele ARCore și UWB: săgeata folosește GPS, pași și busolă.
- Notificările trimise de server cu aplicația Android închisă.
- Confirmarea plății dacă închizi pagina înainte să revii din Stripe.
