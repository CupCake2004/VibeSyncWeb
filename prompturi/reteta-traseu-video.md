Salut din nou! Schimbăm planul pentru site-ul „Beach, Please!”: pagina principală devine un singur traseu video realist, ca site-urile din reel-uri (casa care se construiește, Airbnb-ul în care intri cameră cu cameră). Derulezi, camera ajunge la o zonă, zona se construiește sub ochii tăi, apoi trece la următoarea.

REGULI
- Folosește generările nelimitate ale trialului (use_unlim: true). Generează direct, fără să mă mai întrebi la fiecare pas, pentru că sunt gratuite. Oprește-te și întreabă-mă doar dacă ceva ar costa credite.
- Toate clipurile: Seedance 2.5, mode "omni_reference", cu start_image ȘI end_image (primul și ultimul cadru fixate), 16:9, generate_audio false, 1080p (dacă 1080p nu merge pe nelimitat, folosește 720p și spune-mi).
- Fiecare clip e o singură mișcare continuă, fără tăieturi, fără morphing ciudat. Dacă un rezultat are clădiri care se topesc sau sare imaginea, refă-l o dată.
- Stilul rămâne cel al machetei noastre: fotografie reală a unei machete de arhitectură, tilt-shift, lumină caldă de seară, mii de oameni mici, scene violet și verde neon.

PASUL 1 – 6 imagini „înainte de construcție” (GPT Image 2.6, calitate maximă, 16:9; fiecare e o editare a imaginii indicate, cu EXACT același unghi și încadrament)
Prompt de bază pentru toate: „Exact aceeași fotografie, același unghi, aceeași lumină. Șterge complet [CE]; în locul lor rămâne doar nisip neted și curat, cu aleile și gazonul din jur neschimbate. Tot restul rămâne identic.”
- GOL-MACHETA: din b946220c-260b-4345-b884-61563c7a2e4e, [CE] = toate scenele, clădirile, corturile, tarabele, turnurile, oamenii, luminile și laserele.
- GOL-MAIN: din 9e4bde42-17bf-4086-be9d-a80cb5ba0fca, [CE] = scena principală cu aripi, ecranele, turnul de sunet, oamenii și luminile.
- GOL-SPIRALA: din eebb688b-1f66-4cf1-a3d6-381097f42bdf, [CE] = scena, oamenii și luminile (spirala de nisip și palmierii rămân).
- GOL-NEON: din 960220b1-2b3d-402d-9654-be545854c16b, [CE] = clădirea neagră cu carouri verzi, cupola, cortul, sfera, oamenii și luminile.
- GOL-ARENA: din 1e28e05c-f377-40ed-96e3-e0e93f7d0684, [CE] = scena semicirculară, chioșcurile, oamenii și luminile (nisipul în raze rămâne).
- GOL-FOOD: din 88f1aa7e-2e26-47ab-87ed-ac003049829b, [CE] = toate tarabele, mesele, ghirlandele de lumini, oamenii.

PASUL 2 – 11 clipuri, în ordinea traseului (start → end)
1. INTRO (6 s): GOL-MACHETA → GOL-MAIN. „Smooth drone descent from the whole empty scale model down to the empty main stage plot.”
2. BUILD-MAIN (8 s): GOL-MAIN → 9e4bde42-17bf-4086-be9d-a80cb5ba0fca. „Slow steady camera, the main stage assembles itself like a scale-model kit: trusses rise from the sand, panels and LED screens slot into place, the fan-shaped wings unfold, then the lights and lasers switch on and the tiny crowd streams in.”
3. SPRE-SPIRALA (6 s): 9e4bde42-17bf-4086-be9d-a80cb5ba0fca → GOL-SPIRALA. „Smooth continuous camera glide across the model from the main stage to the empty spiral plaza.”
4. BUILD-SPIRALA (8 s): GOL-SPIRALA → eebb688b-1f66-4cf1-a3d6-381097f42bdf. (același prompt de construcție, „the stage at the end of the spiral plaza assembles itself…”)
5. SPRE-NEON (6 s): eebb688b-1f66-4cf1-a3d6-381097f42bdf → GOL-NEON.
6. BUILD-NEON (8 s): GOL-NEON → 960220b1-2b3d-402d-9654-be545854c16b. („the black multi-level building rises floor by floor, the lime checker panels light up, the geodesic dome assembles on top…”)
7. SPRE-ARENA (6 s): 960220b1-2b3d-402d-9654-be545854c16b → GOL-ARENA.
8. BUILD-ARENA (8 s): GOL-ARENA → 1e28e05c-f377-40ed-96e3-e0e93f7d0684.
9. SPRE-FOOD (6 s): 1e28e05c-f377-40ed-96e3-e0e93f7d0684 → GOL-FOOD.
10. BUILD-FOOD (8 s): GOL-FOOD → 88f1aa7e-2e26-47ab-87ed-ac003049829b. („rows of food stalls pop up one after another, string lights stretch between them and switch on, picnic tables appear, people arrive.”)
11. FINAL (6 s): 88f1aa7e-2e26-47ab-87ed-ac003049829b → b946220c-260b-4345-b884-61563c7a2e4e. „Smooth drone pull-back from the food court up to the whole finished festival model.”

La final dă-mi lista: numele fiecărui pas (GOL-…, 1–11) și job id-ul lui, ca să le pun în site.
