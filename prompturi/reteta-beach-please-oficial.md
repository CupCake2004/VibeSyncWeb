Salut din nou! Acum refacem DOAR macheta Beach, Please!, exact după harta oficială a festivalului. Setul Beach, Please! de acum are câteva lucruri care există doar la NIBIRU și trebuie scoase. NIBIRU rămâne cum e, nu-l atinge.

REFERINȚE (harta oficială Beach, Please!, deja încărcate în Higgsfield, media id):
- c54b5627-a34f-4d11-a359-b8e1c1decdcc = harta oficială completă (literele A–W)
- cd3ca87f-21e0-47cc-92bf-d9cc480472eb = scene + music spots + intrări
- 34c7c704-a3fb-452e-8b66-c41627c88929 = food 1–48, fashion 1–26, cafe/bar 49–56
- 81c0ff4f-0401-40db-9dde-a90a29d2795b = parteneri A–W
- 474286c7-e2fc-4e0c-a40c-f7d7ef715401 = experiențe, sport, facilități
Stilul și unghiul rămân cele de acum: master actual 9c156c12-e12d-48ba-b936-09cbbcf8d213, baza goală 9b9fa2c1-1562-48c4-90cc-e0188b2ef916.

REGULI
- Doar generări nelimitate (use_unlim: true). Nu consuma credite. Nu mă întreba la fiecare pas, mergi până la capăt.
- Imagini: GPT Image 2.6, 2k, medium, 16:9. Clipuri: Seedance 2.5, 720p, 16:9, mode "omni_reference", start_image ȘI end_image fixate, generate_audio false, bitrate_mode "high".
- Aceeași masă, același unghi, același stil: fotografie reală a unei machete, tilt-shift, lumină caldă de seară.
- Lansează generările în loturi (batch) și așteaptă fiecare lot cu un singur jobs_wait. Nu verifica statusul în buclă.
- Dacă un clip are clădiri care se topesc sau imaginea sare, refă-l o singură dată.

CE TREBUIE SCOS (există doar la NIBIRU, nu la Beach, Please!)
- Berăria NIBIRU by Ursus
- Muzeul Planetelor (la Beach, Please! pe locul G e Dinner in the Sky)
- Piațeta NIBIRU (la Beach, Please!, V e standul Promotors)
- semnalistica „NIBIRU Festival City” de la intrare; NIBIRU Central Stage
- orice banner sau logo NIBIRU, în afară de cele trei de mai jos

CE RĂMÂNE, pentru că apare pe harta oficială Beach, Please!: C · NIBIRU Arena (scenă), I · NIBIRU Space Theatre (experiență), NIBIRU Merch Store (fashion 11).

AȘEZAREA DUPĂ HARTA OFICIALĂ
- A · Beach, Please! Stage: scena mare, jos-stânga, la capătul peluzei mari cu alei curbe.
- C · NIBIRU Arena: jos-centru, cu palmieri și două zone VIP pe laturi.
- E · Hype Play: jos-dreapta, clădirea mare neagră cu roz și semnul „hype”.
- D · The Fool Stand-Up Comedy: centru-dreapta, cortul rotund verde cu negru.
- I · NIBIRU Space Theatre: centru, cupola mov, cu standul Kent (U).
- B · Essence Stage: sus-dreapta, scena cu schelă metalică.
- Lidl Store (dreapta, lângă strada Emil Costinescu) și J · Lidl Tower, cu tiroliana.
- F · Amusement Park + H · Ferris Wheel: sus-stânga.
- G · Dinner in the Sky: stânga, cu norii roz.
- Sport: N · Basket Court by BT și O · Padel Courts by Lidl (sus-centru), P · Roller Rink by Energy Games (stânga).
- Food Corner 1–48 și Cafe/Bar 49–56: arcul din centru și rândul de sus.
- Fashion 1–26 și experiențele K · Internet Cafe Aryo Gaming, L · Soundwaves Tattoo, M · Afro Braids by Nazra: centru-dreapta.
- Music spots: Q · Eclipse Music Spot, R · Domeniile Mitroi, S · The Bus.
- VIP Zone: clădirea lungă mov din stânga; spitalul și caravana medicală, în stânga de tot.
- Intrări Fast Lane: sus-stânga și jos-dreapta (spre strada Henri Coandă). Marea se vede în colțul din dreapta-jos.
- Standurile partenerilor A–W (Lidl, Coca-Cola, BT, eMAG, Essence, Red Bull, Tuborg, Jägermeister, Kent, Taco Bell etc.) sunt cele din poza cu partenerii.

CE GENEREZI
1. Master Beach, Please! nou: aceeași masă și același unghi ca 9c156c12-e12d-48ba-b936-09cbbcf8d213, dar cu așezarea exactă din harta oficială și fără nimic din lista „de scos”. Baza goală rămâne 9b9fa2c1-1562-48c4-90cc-e0188b2ef916.
2. Intro: baza goală → master nou, 12 s.
3. Pentru fiecare dintre cele 15 zone: imagine „empty” (același cadru apropiat, lotul gol) + imagine „front” (zona construită, cu semnalistica oficială Beach, Please!) + clip „build” empty → front, 8 s. Pentru coerență, pornește imaginile de la master-ul nou.
   - main_stage: A · Beach, Please! Stage
   - arena: C · NIBIRU Arena
   - hype_play: E · Hype Play
   - the_fool: D · The Fool Stand-Up Comedy
   - space_theatre: I · NIBIRU Space Theatre + U · Kent
   - essence_stage: B · Essence Stage
   - lidl_zipline: J · Lidl Tower + Lidl Store + tiroliana
   - music_spots: Q · Eclipse Music Spot, R · Domeniile Mitroi, S · The Bus (înlocuiește Berăria)
   - food_corner: Food 1–48 + Cafe/Bar 49–56
   - fashion_street: Fashion 1–26 + K, L, M
   - sports: N · Basket by BT, O · Padel by Lidl, P · Roller Rink
   - fun_park: F · Amusement Park + H · Ferris Wheel
   - dinner_sky: G · Dinner in the Sky (înlocuiește Muzeul Planetelor)
   - vip_zone: VIP Zone
   - entrance: intrările Fast Lane, cu check-in, bilete și top-up
4. La final, un fișier manifest-beach-please-oficial.json, în același format ca manifestul de acum: master, empty_base, intro, iar pentru fiecare zonă: id, nume, poziția x/y în procente pe master-ul nou (verificată pe imagine, pentru că acolo pun punctele pe care se apasă), images (empty, front) și clips (build), cu job_id și url. Adaugă legenda completă: scene, music spots, experiențe, sport, food 1–48, fashion 1–26, cafe/bar 49–56, parteneri A–W, facilități.
