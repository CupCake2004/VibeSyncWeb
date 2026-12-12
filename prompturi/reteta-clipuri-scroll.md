Salut din nou! Continuăm intro-ul pentru „Beach, Please!”. Folosește tot generările nelimitate ale trialului (use_unlim: true) și întreabă-mă înainte de fiecare generare.

CUM SE FAC SITE-URILE DIN REEL-URI (tehnica pe care o folosim)
Clipul nu se „redă” pe site, ci se taie în ~150 de cadre și fiecare cadru apare în funcție de scroll (ca la Apple). Ca să arate bine, fiecare clip trebuie să fie o singură mișcare continuă, fără tăieturi, cu primul și ultimul cadru fixate exact. Deci la Seedance 2.5 folosim mereu mode "omni_reference" cu start_image ȘI end_image (primul și ultimul cadru), 1080p, 16:9, fără sunet (generate_audio: false).

PASUL A – cel mai important: macheta care se construiește singură (1 clip)
1. Imagine nouă, cadrul de start (GPT Image 2.6, calitate maximă, 16:9, cu imaginea de referință job b946220c-260b-4345-b884-61563c7a2e4e):
   „Exact aceeași fotografie, același unghi, aceeași masă, aceeași lumină. Pe machetă rămân doar soclul, nisipul, aleile, gazonul, marea și copacii de pe margine. Șterge complet toate scenele, clădirile, corturile, tarabele, turnurile, oamenii, luminile și laserele. Locurile lor rămân goale, doar nisip neted.”
   Verifică să fie același încadrament ca macheta (altfel clipul „sare”).
2. Clip Seedance 2.5, 10 secunde: start_image = imaginea goală de la pasul 1, end_image = b946220c-260b-4345-b884-61563c7a2e4e.
   Prompt: „Static locked-off camera, no camera movement, no cuts. Time-lapse of a premium architectural scale model being assembled: the stages, towers, tents and food stalls rise out of the sand base one by one, panels and trusses slide and click into place, tiny palm trees pop up, thousands of miniature people stream along the paths, and at the very end all stage lights, LED screens and lasers switch on together. Smooth continuous motion, tilt-shift miniature photography, warm evening light.”
   Dacă iese prea repede la început, încearcă 12 secunde.

PASUL B – rotiri în buclă perfectă pentru fiecare zonă (8 clipuri, pentru „trage stânga–dreapta ca să rotești”)
Pentru fiecare zonă: start_image = cadrul-cheie al zonei, end_image = ACELAȘI cadru-cheie (așa bucla se închide perfect), 12 secunde.
Prompt: „Slow, steady orbit of the camera around [ZONA] on the miniature festival model, one continuous move that ends exactly where it started. Lights, LED screens and lasers animated, tiny crowd moving. No cuts, no zoom jumps, tilt-shift miniature look.”
Cadrele-cheie (job id):
- Scena principală: 9e4bde42-17bf-4086-be9d-a80cb5ba0fca
- Scena cu spirala: eebb688b-1f66-4cf1-a3d6-381097f42bdf
- Clădirea neon și cupola: 960220b1-2b3d-402d-9654-be545854c16b
- Arena rotundă: 1e28e05c-f377-40ed-96e3-e0e93f7d0684
- Plaja: 69c41262-e15c-4c98-bda2-0d772f1ae187
- Scena cu tiroliana: d4b11de0-4bad-45c4-b618-f3d1f909a4e5
- Tarabele: 88f1aa7e-2e26-47ab-87ed-ac003049829b
- Parcul: 16ab8b79-c4ff-49dc-aadc-50d5291a4d24

PASUL C – opțional: zboruri cu capetele fixate exact (8 clipuri)
start_image = macheta b946220c-260b-4345-b884-61563c7a2e4e, end_image = cadrul-cheie al zonei (lista de mai sus), 6 secunde.
Prompt: „One smooth continuous drone descent from the full miniature festival model down to [ZONA], no cuts, no morphing, the camera keeps moving forward and down, tilt-shift miniature photography.”

Ordinea: A, apoi B, apoi C dacă mai e timp. Arată-mi fiecare rezultat. La final dă-mi job id-urile, pe categorii (A, B, C), ca să le pun în site.
