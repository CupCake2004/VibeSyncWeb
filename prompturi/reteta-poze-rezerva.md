Salut din nou! Ultima comandă înainte să se termine trialul (azi, 22:05): 15 poze noi și 2 clipuri, pentru paginile Ghid, Bilete și Știri ale site-ului.

REGULI
- Doar generări nelimitate (use_unlim: true). Nu consuma credite. Nu mă întreba la fiecare pas, mergi până la capăt.
- Imagini: GPT Image 2.6, 2k, medium, 16:9. Clipuri: Seedance 2.5, 720p, 16:9, 8 s, start_image = poza lor, generate_audio false, bitrate_mode "high".
- Același stil ca toată macheta: fotografie reală a unei machete de festival, tilt-shift, lumină caldă de seară, oameni mici, fără text inventat.
- Lansează totul în loturi (batch) și așteaptă fiecare lot cu un singur jobs_wait. Nu verifica statusul în buclă. Dacă o poză iese greșit, refă-o o singură dată.

REFERINȚE (pe aceeași masă, același unghi general)
- Beach, Please!: master 8f1815fd-8c18-4765-9870-9053f088eec6
- NIBIRU: master 0ad8b5f0-ff0f-45d0-a09c-8b0328855f5a

POZE (close-up pe machetă; id-ul de la început e numele fișierului)
VIP și Ultra VIP
1. vip_nibiru — Zona VIP de la NIBIRU: platformă ridicată din lemn lângă NIBIRU Arena, cu vedere spre scenă, bar privat, canapele, lumini aurii (referință: masterul NIBIRU).
2. ultra_vip_bp — Ultra VIP la Beach, Please!: mese rezervate pe o terasă ridicată cu vedere la Beach, Please! Stage, sticle la gheață, chelneri (referință: masterul Beach, Please!).
3. ultra_vip_nibiru — Ultra VIP la NIBIRU: lounge cu mese rezervate și vedere spre NIBIRU Arena (referință: masterul NIBIRU).
Camping (câte o poză pentru fiecare pachet)
4. camp_own — zona cu corturi proprii, colorate și diferite, alei cu lămpi, oameni care își montează cortul.
5. camp_ready — rânduri de corturi montate identice, cu saltele și ghirlande de lumini, pregătite pentru participanți.
6. camp_glamping — glamping: corturi mari tip clopot cu terasă de lemn, covoare, felinare și pat, lângă un bar mic.
Știri și „Ce trebuie să știi”
7. news_bus — autobuzele festivalului (albe, cu dungă verde-lime) la terminalul de lângă parcare, seara, coadă ordonată.
8. cashless — punct de încărcare a brățărilor cashless: tejghea cu ecrane, oameni care își ating brățara de cititor.
9. medical — cortul medical cu cruce, echipa cu veste reflectorizante și o mașinuță de golf-ambulanță.
10. water — fântâni de apă gratuită și puncte de reciclare cu pahare reutilizabile, lângă un bar.
11. entry_check — intrarea: culoare cu bariere, scanarea biletelor, control rapid al rucsacilor, voluntari care pun brățări.
12. info_point — punct de informații și Lost & Found: chioșc cu hartă mare, rafturi cu obiecte găsite.
13. accessibility — platformă pentru persoane cu dizabilități, cu rampă, lângă scena principală, și un însoțitor.
14. sunrise_beach — răsăritul pe plaja de lângă festival după ultima seară, oameni obosiți și fericiți pe nisip, marea.
15. lasers_night — scena principală Beach, Please! noaptea, cu lasere și artificii peste mulțime (referință: masterul Beach, Please!).

CLIPURI (mișcare lentă de cameră, fără clădiri care se topesc, buclă liniștită)
A. clip_vip_nibiru — start_image = poza 1 (vip_nibiru); camera se apropie încet de platformă, luminile pulsează.
B. clip_vip_bp — start_image = poza „vip_zone” front din setul Beach, Please! (o ai deja în chat); aceeași mișcare.

LA FINAL
Scrie un fișier manifest.json cu, pentru fiecare poză și clip: id, job_id, url. Atât, fără alte explicații.
