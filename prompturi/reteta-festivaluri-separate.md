Salut din nou! Pe site facem acum câte o hartă separată pentru fiecare festival (selector de festivaluri: mari, medii, mici; la „mari” sunt Beach, Please! și NIBIRU, complet separate). Am nevoie de două seturi de clipuri, la calitate maximă.

REGULI
- Folosește doar generările nelimitate ale trialului (use_unlim: true). Nu consuma credite fără să mă întrebi. Generează direct, fără să mă întrebi la fiecare pas.
- Pasul 0: verifică ce rezoluții acoperă nelimitatul la Seedance 2.5 (4k? 1080p?) și la GPT Image 2.6. Folosește cea mai mare rezoluție acoperită, ideal 4k. Spune-mi ce ai ales.
- Toate clipurile: Seedance 2.5, mode "omni_reference", start_image ȘI end_image fixate, 16:9, generate_audio false, bitrate_mode "high". Aceeași masă, același unghi și același stil ca macheta actuală (fotografie reală a unei machete, tilt-shift, lumină caldă de seară).
- Dacă un clip are clădiri care se topesc sau sare imaginea, refă-l o dată.

1. BEACH, PLEASE! – setul actual, doar la calitate mai mare (îl folosim imediat, deci începe cu el)
- intro: start_image = baza goală 9b9fa2c1-1562-48c4-90cc-e0188b2ef916, end_image = macheta 9c156c12-e12d-48ba-b936-09cbbcf8d213, 12 s.
- pentru fiecare dintre cele 15 zone, clipul „build”: start_image = imaginea „empty” a zonei, end_image = imaginea „front” a zonei, 8 s, același prompt de construcție ca înainte.
- Clipurile left / right / vip NU mai trebuie.

2. NIBIRU – hartă separată, ca un festival separat
- Fă după harta oficială NIBIRU (nibiru.net/harta), cu numele și literele NIBIRU (A–V) și fără ce există doar la Beach, Please! (scena Beach, Please! Stage, bannere și branding Beach, Please!). Acolo unde la festival e scena principală, pune ce e acolo în mod normal la NIBIRU.
- Imagine master NIBIRU: aceeași masă, același unghi, aceeași bază ca macheta actuală. Baza goală o poți refolosi (9b9fa2c1-1562-48c4-90cc-e0188b2ef916) dacă se potrivește.
- Intro NIBIRU: baza goală → master NIBIRU, 12 s.
- Pentru fiecare zonă NIBIRU: imagine „empty” + imagine „front” (cu semnalistică NIBIRU) și clipul „build” empty → front, 8 s. Unde structura e aceeași ca la Beach, Please!, pornește de la imaginile Beach, Please! și schimbă doar semnalistica.

3. La final
Câte un manifest.json pentru fiecare festival, în același format ca cel de acum: master, empty_base, intro, iar pentru fiecare zonă: id, nume, poziția x/y în procente pe imaginea master, images (empty, front), clips (build) și legenda. Pune pozițiile x/y verificate pe imaginea master, pentru că pe ele pun punctele pe care se apasă.
