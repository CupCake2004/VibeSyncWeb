# VibeSync · Notes pentru jurizare

13 decembrie 2026

Acest document reunește fragmente din conversațiile de lucru cu Codex și deciziile luate pentru prototipul VibeSync. Citatele sunt extrase scurte, cu punctuația și diacriticele uniformizate. Notele de sub ele rezumă cerințele, răspunsurile și ce s-a verificat.

VibeSync este o platformă de festival care leagă experiența participantului de panoul organizatorului. Harta servește drept punct de intrare pentru scene, program, trasee și amintiri. Organizatorul poate urmări activitatea și trimite actualizări către participanți. [Deschide VibeSync](https://hackstage2026.web.app/)

## Conversațiile de lucru

### 1. Prototipul vizual de la zero

**Mihai** — „Ideea este că totul e făcut de la zero.”

**Codex** — „Am construit VibeSync Festival de la zero, ca prototip vizual.”

Prima etapă a pus accent pe prezentare. Demonstrația locală pornea de pe harta 3D, cu două scene, comutare 2D și trei poziții ale spectatorului. Upgrade-ul de acces, mutarea unui concert, traseul alternativ și modul Amintiri puteau fi parcurse cu date locale. Firebase a rămas o opțiune pentru etapa cu date partajate.

### 2. Mișcarea camerei și structura festivalului

**Mihai** — „Camera se rotește odată cu scrollul și te duce dintr-o zonă în alta.”

**Codex** — „Camera trece continuu între unghiuri, în același model.”

Referința arhitecturală a stabilit mișcarea camerei, cu informații afișate lângă zona prezentată. O vedere aeriană a festivalului Beach, Please! a stabilit nivelul de detaliu al terenului. Brief-ul a cerut scene cu siluete distincte, o scenă principală cu LED-uri, lumini și bariere pentru Golden Circle, plus alei, vegetație, intrări, standuri, zone de odihnă și puncte de prim ajutor. Numele scenelor și intrările apar în ansamblu, iar etichetele mici se dezvăluie la apropiere. [Referință pentru turul arhitectural](https://www.instagram.com/reel/DfrNNIPh80M/)

**Mihai** — „Primul lucru pe care vreau să-l verific în demo este trecerea vedere de sus → scena principală → Golden Circle la nivelul spectatorului → acces general lateral → vedere de sus.”

Turul cerut pornește cu „Explorează festivalul”, trece prin intrare, scena principală, Golden Circle și scena secundară și permite revenirea la control manual. Cele trei poziții cerute la nivelul publicului sunt Golden Circle frontal, acces general frontal și acces general lateral. Diferența se vede în distanță, unghi și cât din scenă încape în cadru. Prototipul desktop a fost parcurs în Chrome. La trecerea în 2D, a păstrat selecția, aglomerația și traseul activ.

### 3. Funcțiile legate de hartă și pagina pe scroll

**Mihai** — „Momentan lasă grafica, încearcă să faci implementările pentru fiecare cerință pe care am pus-o noi acolo.”

**Codex** — „Am implementat fluxurile de prezentare și am lăsat demo-ul deschis în Chrome.”

Aglomerația colorează zonele de public, traseele urmăresc aleile, iar un concert mutat poate afișa ambele scene și drumul dintre ele. Amintirile folosesc harta pentru a arăta scenele vizitate. Demonstrația locală a inclus program personal, reprogramare și anulare, upgrade demonstrativ la Golden Circle, concert-surpriză și SOS simulat.

**Mihai** — „Și are acolo diferite structuri, diferite statistici, diferite chestii. Și noi trebuie să facem specific pentru site-ul nostru.”

**Codex** — „Am completat structura de sub primul ecran, urmând ordinea secțiunilor din reel și adaptându-le la VibeSync.”

Pagina a trecut de la un fundal video la o animație grafică și la un panou cu scene active și timpi de mers. La derulare au urmat programul interactiv, planul alternativ, Pulsul festivalului, traseul recomandat, graficele de ocupare și calculatorul de acces. Cardurile Acces general, Golden Circle și VIP au legat informația de alegerea unei zone pe hartă. Graficele din prototip foloseau date demonstrative. [Referința de structură a paginii](https://www.instagram.com/reel/Dd9nhiOyrZU/)

### 4. Perspective video din public

**Mihai** — „Să vedem cum ar arăta dintr-o anumită poziție vederea spre scenă.”

**Codex** — „Au rămas patru clipuri salvate local, câte două pentru Beach, Please! și Neversea.”

Cererea a fost să ilustrăm perspectiva unui spectator la Beach, Please! și Neversea, prin cadre apropiate, frontale și laterale. Higgsfield a fost discutat și folosit pentru materialele vizuale. Clipurile sunt simulări pentru comparația dintre poziții. La oprirea acestei runde au rămas patru clipuri, confirmate ulterior și pe site. [Referința vizuală pentru perspective](https://www.instagram.com/reel/DgwpNHBB4a3/)

### 5. De la idei la inventarul de funcții

**Mihai** — „Targetul meu e 100. Deci ar trebui să ne mai dai încă 83 de funcții.”

**Codex** — „Mai jos ai 83 de propuneri.”

Am discutat ce poate rula în browser și ce beneficiază de senzori sau conectivitate nativă pe Android. Cele 83 de propuneri au fost o rundă de idei, inclusiv pentru acustică, astronomie și fizică. Lista finală a livrării a fost apoi verificată separat, pe baza inventarului de 52 de funcții.

**Mihai** — „Poți confirma că mai avem aceste funcții în aplicație?”

**Codex** — „Am găsit în proiect toate cele 52 de funcții din document.”

## Starea prototipului verificată pentru predare

Cele 52 de funcții se împart în **24 pentru participanți, 18 unelte ale Trusei de festival și 10 pentru organizatori**. Inventarul acoperă aplicația web, PWA și Android, inclusiv fluxuri demonstrative.

| Zonă | Stare la verificare |
| --- | --- |
| Harta și programul | Harta, programul, traseele, planul personal și schimbările de program au implementări în proiect. Editorul de program folosește Firebase. |
| Momente și Amintiri | Momentul VibeSync, reacțiile, comentariile, Recap și Wrapped au implementări. Sincronizarea cap-coadă cu mai multe conturi autentificate rămâne de verificat. |
| Perspective din public | Patru clipuri sunt disponibile pe site. Perspectiva laterală de la Beach, Please! și cea frontală de acces general de la Neversea rămân fără clip. |
| Bilete și delegare | Stripe este configurat în mod de test. Validarea plății și emiterii biletului cap-coadă rămâne deschisă. Delegarea este o demonstrație locală, iar drepturile de acces rămân la titular. |
| Aglomerație și organizare | Festival Intelligence simulează următoarele 15 minute. Harta vie simulează fluxuri, risc și evacuare, cu intrări live când sunt disponibile. Mesajele din panoul clasic sunt exemple. |
| Trusa Android | Rețeaua fără semnal include retransmitere de până la șase salturi. SOS-ul offline și NFC-ul cer probe pe telefoane reale. Notificările de server cu aplicația Android închisă sunt încă incomplete. |

Auditul a rulat **131 de teste locale, toate trecute**. Din 33 de fișiere publice comparate cu proiectul, 29 au coincis. Printre diferențe se află panoul organizatorului. APK-ul local include codul Trusei. Aceste verificări acoperă codul, fișierele publice și logica testată local.

## Parcursul ales pentru demo

1. Pornește de sus, selectează scena principală și coboară la Golden Circle. Treci în acces general lateral, apoi revino în ansamblu.
2. Deschide planul unui participant. Arată o schimbare de program, alternativa și traseul de pe aceeași hartă.
3. Arată legătura dintre Momentul VibeSync, Amintiri și panoul Impact, cu participantul și organizatorul pe ecrane separate.
4. Prezintă Harta vie și prognoza ca simulări. Arată unde intervin datele raportate și ce rămâne de verificat pe dispozitive.

Fragmentele de conversație au fost redactate pentru predare. Datele de conectare, cheile, tokenurile, identificatorii privați și parametrii de urmărire din linkuri au fost omiși.
