# Intro: macheta și clipurile pe zone

Generate cu Higgsfield (din conversația Claude chat „Machetă festival Beach, Please!”) pe trialul nelimitat, cu 0 credite.
Imagini: GPT Image 2.6. Clipuri: Seedance 2.5.

- `macheta.png`: imaginea de start a machetei (2688×1520), job `b946220c-260b-4345-b884-61563c7a2e4e`
- `zone/<zona>/cadru.png`: cadrul-cheie al zonei
- `zone/<zona>/zbor.mp4`: zborul camerei de la machetă spre zonă (6 s). Pentru „înapoi la hartă” se redă invers.
- `zone/<zona>/orbita.mp4`: orbita în buclă în jurul zonei (12 s)

| Folder | Zonă | Cadru | Zbor | Orbită |
|---|---|---|---|---|
| scena-principala | Scena principală | 9e4bde42-17bf-4086-be9d-a80cb5ba0fca | 05a6d7d2-6ebe-49d2-9027-176b05fedcfe | 98e714a5-0ffb-430d-be3d-49a250576336 |
| scena-spirala | Scena cu spirala | eebb688b-1f66-4cf1-a3d6-381097f42bdf | 6362c144-82e0-4c50-9dfa-586ece6ddec8 | 63bfb4c2-5521-4869-870f-d098e6781b2c |
| cladirea-neon | Clădirea neon și cupola | 960220b1-2b3d-402d-9654-be545854c16b | add1c794-a2e4-4e0a-8f8f-bd4645ac7278 | aba7fca6-09b5-42cd-b286-7a9e81ae9a09 |
| plaja | Plaja | 69c41262-e15c-4c98-bda2-0d772f1ae187 | db34c14a-db8f-4f4c-98eb-b38225c4830c | 040c1672-6577-488d-bdcf-e95e949baf39 |
| parcul | Parcul (alei în X) | 16ab8b79-c4ff-49dc-aadc-50d5291a4d24 | 8839a78d-eef9-4877-844d-d105d3a4b423 | c9df6b77-e53a-445b-b532-c04f1908325c |
| arena | Arena rotundă | 1e28e05c-f377-40ed-96e3-e0e93f7d0684 | b89f5894-0885-48fc-8317-ffedc1a16c77 | f2b73cf4-2b7b-4517-b45d-a9e4dabd2349 |
| scena-tiroliana | Scena cu tiroliana | d4b11de0-4bad-45c4-b618-f3d1f909a4e5 | 45972a36-a4ad-4bd5-ba12-f0a16301a319 | be9f40c8-ab5d-4afd-bdb7-4ed04e098c2d |
| tarabele | Tarabele | 88f1aa7e-2e26-47ab-87ed-ac003049829b | 5bda4572-fba9-427f-aac5-1f41b4042030 | cf35b1d2-753d-4c44-b922-45df5390b79c |

Total: aproximativ 164 MB. PNG-urile au câte 6–7 MB; pentru site merită convertite în WebP/JPG mai mici.

## Folosite în site
Pe pagina principală, harta 3D se construiește la scroll (cinema.js + map.js). Cardul fiecărei zone arată clipul
`zone/<zona>/orbita.mp4` al machetei, cu `cadru.webp` ca imagine până pornește clipul.
