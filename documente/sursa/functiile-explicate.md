# VibeSync: funcțiile explicate pe înțeles
13 decembrie 2026
Fiecare funcție are aici: ce e, cum merge și un exemplu. Tot ce scrie „Trusă” găsești pe telefon la Acasă → Alte funcții → Trusa de festival.
## De unde vin datele
- **Programul:** e scris de noi și îl schimbă organizatorul. Orele concertelor sunt demonstrative, dar aplicația de telefon merge după ora reală: un concert trece singur în „live” când îi vine ora.
- **Cât de plină e o zonă:** vine de la Camera AI, de la staff-ul de pe teren, de la senzorii de la intrări sau e pusă de organizator. Până atunci se văd valori de exemplu, marcate ca estimare.
- **Cozile:** vin de la organizator, de la senzori sau de la oameni, care apasă „Cât ai stat?”. Fără ele, e o estimare. Aplicația scrie lângă fiecare coadă de unde vine.
- **Vremea:** e reală, de la serviciul Open-Meteo, pentru Costinești.
- **Pozele, reacțiile, SOS-ul și gașca:** sunt reale, din baza noastră de date (Firebase).
- **Plata biletelor:** merge prin Stripe, în mod de test. Nu se iau bani adevărați.
## Funcțiile de bază
### Momentul VibeSync
O dată pe oră, la un minut surpriză, toți primesc alerta în același timp. Ai 2 minute să faci o poză dublă: ce vezi în față, plus un selfie. Pozele celorlalți stau blurate până postezi și tu. Feed-ul îl văd doar cei cu bilet.
**Exemplu:** la 21:37 sună toate telefoanele, iar organizatorul vede festivalul din sute de locuri deodată.
### Gașca mea
**Unde:** fila Gașca mea. Trebuie să fii în cont.
Faci o gașcă și primești un cod de 6 caractere și un cod QR. Prietenii îl introduc și intră, cel mult 12. Fiecare apasă pe hartă locul în care e, apoi „Sunt aici”. Dacă te pierzi, apeși „M-am pierdut” și toți primesc alerta cu locul tău.
### Moderarea pozelor
Merge singură, la fiecare postare. Telefonul verifică poza înainte să plece, iar serverul o verifică din nou cu [Sightengine](https://sightengine.com): simboluri de ură, nuditate și violență. Dacă nu trece, poza dispare și autorul primește o notificare. Comentariile cu jigniri nu se pot trimite.
### Wrapped
**Unde:** Amintiri → Wrapped. La final, festivalul tău devine un film scurt: drumul tău pe machetă, cu pozele unde le-ai făcut, și gașca ta. Se înregistrează doar în zilele biletului tău.
### Delegarea
**Unde:** Contul meu → Delegare.
Lași pe cineva de încredere să facă ceva în locul tău: să intre cu biletul tău, să folosească brățara sau să primească alertele tale SOS. O poți opri oricând.
**Exemplu:** un părinte primește alertele SOS ale copilului. Acum e o demonstrație: invitația se salvează, dar e-mailul nu pleacă încă.
### Remindere „pleacă acum”
Pentru fiecare concert salvat, aplicația scade din ora de început drumul până la scenă și aglomerația. Îți spune când să pleci, nu când începe.
### Cozi live
**Unde:** Acasă → Cozi acum. Adună drumul până la loc cu timpul de stat la rând și îți arată cea mai bună variantă. Un bar mai departe, dar fără coadă, poate fi mai rapid.
### Concert-surpriză
Organizatorul scrie artistul, scena și ora în panou. În câteva secunde apare în programul tuturor, cu notificare.
### SOS
Ții apăsat 2 secunde, ca să nu pornească din buzunar. Cererea ajunge pe harta organizatorului, care trimite echipa. Dacă mai mulți apasă din același loc, se vede un singur incident, cu numărul de oameni.
### Pulsul festivalului
**Unde:** Acasă → Alte funcții → Pulsul festivalului. Arată cât de plină e fiecare zonă, cea mai plină scenă, câte scene cântă și media tuturor zonelor. Procentele vin din ocuparea de mai sus.
### Festival Intelligence
E partea de jos din Puls. Dă fiecărei zone o notă din 100 și spune unde se va aglomera peste 15 minute. Nota adună trei lucruri: câți oameni sunt pe metru pătrat, cât de tare se mișcă și cât de tare e muzica. Sub tabel ai „Cum se calculează”.
### Camera AI
**Unde:** Organizator → Aglomerație, pe calculator. Un model de recunoaștere (COCO-SSD) numără oamenii dintr-o cameră, o filmare sau un live de pe YouTube și trimite ocuparea zonei la fiecare 10 secunde. Rulează în browser: imaginea nu pleacă nicăieri, doar numărul. Într-o mulțime deasă numără mai puțini oameni decât sunt.
### Echipa și pagina Staff
**Unde:** Organizator → Echipa; voluntarul, pe telefon, după login.
Organizatorul adaugă un voluntar după e-mailul contului. Voluntarul trimite la bază ce se întâmplă, cu un buton mare pentru fiecare situație, și primește răspunsul pe loc.
**Exemplu:** un voluntar apasă „Om pierdut” la Hype Play, iar baza îi răspunde „Trimitem o echipă la tine”.
### Alertele
**Unde:** Organizator → Alerte. Furtună, caniculă, copil pierdut sau evacuare: textul e deja scris, organizatorul îl verifică și îl trimite. Apare sus pe fiecare telefon, cu notificare.
### Jurnal GPS
**Unde:** Acasă → Alte funcții → Jurnal GPS. Îl pornești tu. Numără câți kilometri și aproximativ câți pași ai făcut, pentru filmul de la final (Wrapped). Locurile pe unde ai fost nu se salvează.
### Cum se vede de aici
**Unde:** Hartă → atingi scena principală → „Cum se vede de aici?”. Îți arată scena din trei locuri: aproape, din mijloc și din lateral, ca să alegi biletul. Imaginile sunt ilustrative.
## Trusa: siguranță și drum
### Cort și mașină
Când ești la cort, apeși „Sunt la cort” și stai 8 secunde pe loc. Noaptea apeși „Du-mă”, iar o săgeată mare îți arată direcția și câți metri mai ai. Merge fără internet, pentru că GPS-ul nu are nevoie de el.
### Modul 3%
Pentru când mai ai 3% baterie. Ecranul devine negru, pentru că negrul consumă puțin, și rămân doar trei butoane: **biletul de intrare, drumul la cort și SOS**. Restul se oprește, ca telefonul să țină cât mai mult.
### Rețea fără semnal (doar în aplicația Android)
Telefoanele apropiate se leagă direct între ele, prin Bluetooth și Wi-Fi, fără internet. Mesajul sare din telefon în telefon, cel mult de 6 ori.
**Exemplu:** prietenul tău e la 100 m. Mesajul trece prin telefonul unui necunoscut dintre voi, care nu îl poate citi. La SOS, primul telefon care are internet duce cererea la organizator.
### Drum sigur
Nu pleci singur noaptea. Scrii „plec spre camping peste 20 de minute, de la poartă”, iar alții apasă „Merg cu ei”. Cel mult 8 oameni. La final apăsați „Am ajuns”.
### Pierdute și găsite
Pui un anunț: „am găsit chei cu breloc roșu”. Cel care le-a pierdut îți scrie, iar mesajele le vedeți doar voi doi.
**Telefonul pierdut:** în aplicația Android, telefonul trimite un cod prin Bluetooth. Dacă îl declari pierdut, telefoanele VibeSync care trec pe lângă el notează locul, pe care îl vezi doar tu. Merge doar dacă rețeaua fără semnal era pornită pe el.
### Detectarea căderii
Telefonul are un senzor de mișcare. O cădere arată mereu la fel: plutire scurtă, izbitură, apoi nemișcare. Te întreabă „Ești bine?” 20 de secunde. Dacă nu răspunzi, deschide SOS-ul.
### Apă și odihnă
Îți spune când să bei apă. Adună cât ai dansat, cât timp a trecut de la ultima apă și câte grade sunt afară. Când e cazul, te anunță și îți arată cel mai apropiat punct cu apă gratuită. E o estimare, nu un sfat medical.
## Trusa: muzică
### Show sincronizat
Microfonul aude bătaia muzicii, iar ecranul și lanterna se aprind pe ritm. Dacă o fac mai mulți deodată, publicul devine un show de lumini. Clipește de cel mult 2 ori pe secundă, ca să fie sigur.
### Simte basul
Ții telefonul în palmă și vibrează la fiecare bas. E gândit mai ales pentru cine nu aude: simte ritmul concertului în mână.
### Energia ta
Telefonul măsoară cât de tare sari, de la 0 la 100. Când sari brusc mult mai tare, notează singur ora și artistul: e un „moment de vârf”. **Nu face poze.** Dacă vrei, energia ta votează pentru scena la care ești.
### Setlistul serii
Lista concertelor la care ai fost, cu locul unde ai dansat cel mai tare. Se face singură când apeși „Sunt aici” la o scenă. Nu recunoaște piesele după sunet.
### Unde se aude bine
Ții telefonul spre scenă 5 secunde și primești o notă pentru sunet. Te muți, măsori din nou și vezi unde e mai clar. Te avertizează și dacă e prea tare pentru urechi.
### Replay multi-unghi
Tu și prietenii ați filmat același refren din locuri diferite. Alegi 2–4 filmări, iar telefonul le potrivește după sunet. Schimbi unghiul cât se redă sau lași aplicația să facă singură un montaj.
## Trusa: prieteni
### Nota comună
Scrii cine a plătit și pentru cine, iar aplicația spune cine cui dă. Nu mută bani, doar ține socoteala.
**Exemplu:** Ana plătește 60 de lei berea pentru trei, Dan plătește 45,50 lei taxiul pentru el și Ana. Rezultat: Ema îi dă Anei 17,25 lei și lui Dan 2,75 lei.
### Contact rapid
Îți scrii o dată numele, telefonul și Instagramul. Cui vrei să rămâi prieten îi arăți codul, îl scanează și gata. Pe Android merge și atingând telefoanele.
### Geamănul muzical
Găsește oameni cu aceleași concerte ca tine și arată cât vă potriviți, în procente. Apeși „Salută”. Abia dacă vă salutați amândoi, aplicația vă propune un loc de întâlnire.
### Mesaj în nisip
Lași un mesaj într-un loc anume. Prietenul primește linkul, dar textul se deschide doar când ajunge acolo, la vreo 30 m.
**Exemplu:** o surpriză lângă roata mare, pe care o citește doar cine vine până la ea.
### Scena secretă
E un joc. Când trei oameni din gașcă sunteți în același loc, se deblochează un cod și locul unui concert ascuns. Recompensa de acum e un exemplu; în festival o alege organizatorul.
