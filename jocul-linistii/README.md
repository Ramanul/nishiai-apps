# Jocul liniștii · The Quiet Game

Joc web de culcare pentru copii, în română și engleză. Luminița (Glimmer) coboară din stele spre o căsuță doar cât timp copilul stă nemișcat și în liniște; pe drum se aprinde, stea cu stea, o constelație reală. La final apare povestea constelației, de citit cu voce tare.

- 24 de constelații reale (cele 12 ale zodiacului + Ursa Mare, Ursa Mică, Cassiopeia, Orion, Lebăda, Lira, Vulturul, Pegas, Câinele Mare, Perseu, Boarul, Crucea Sudului) și 8 animale care dorm, cu poveste și „Știai că?” în RO și EN.
- Gratuit: Ursa Mare, Orion și Pisica (2 constelații + 1 animal care doarme). Restul: pachet complet (24 constelații + 8 animale), plată unică.
- Senzori: microfon (doar nivelul sonor) + mișcare, procesate pe telefon; dacă lipsesc, mod „deget nemișcat”.
- Fără conturi, reclame, statistici sau resurse externe (fonturile sunt locale, OFL).

## Structură

| Fișier | Rol |
|---|---|
| `src/index.src.html` | codul jocului (șablon) |
| `src/constellations.json` | forme reale, proiectate; generat de `src/make_constellations.py` din d3-celestial (BSD-3-Clause) |
| `src/animals.json` | cele 8 animale care dorm; generat de `src/make_animals.py` |
| `src/stories.json` | povești RO/EN (miturile grecești sunt domeniu public; textele sunt originale) |
| `src/build.py` | inline-uiește datele → `index.html` și generează `sw.js` |
| `confidentialitate.html`, `termeni.html` | politică de confidențialitate și termeni/rambursări, bilingve |
| `fonts/` | Nunito 400/700 (latin + latin-ext), licență OFL |
| `media/` | clipuri scurte de prezentare (`jocul-linistii-short.mp4`, `the-quiet-game-short.mp4`) |
| `tests/test_e2e.py` | verificări Playwright pe Pixel 7 emulat (112 aserțiuni + 2 cu `JL_CODE`) |
| `tests/test_coduri_client.mjs` | 12 teste Node ermetice pentru fluxul `?session_id=`, `#cod-` și fallback offline |
| `../jocul-linistii-licente` | Cloudflare Worker + D1 pentru emiterea și verificarea codurilor unice |

## Construire și testare

```bash
python3 jocul-linistii/src/build.py
node --test jocul-linistii/tests/test_coduri_client.mjs
cd jocul-linistii && python3 tests/test_e2e.py   # pe Windows: .venv\Scripts\python.exe tests/test_e2e.py
```

## Configurare vânzare (în `src/index.src.html`)

```js
const PAY = {url:'https://buy.stripe.com/5kQaEQ2xQdp241zbVG5J601', price:{ro:'3,99 €', en:'€3.99'}};
const LICENSE_API = 'https://jocul-linistii-licente.andifreelancer2.workers.dev';
const CODE_HASH = '…';                                   // SHA-256 al codului vechi comun (fallback offline)
const FREE = ['UMa','Ori','Cat'];
```

Plata: Stripe Payment Link cu Managed Payments (vânzător înregistrat: Link/Stripe, TVA gestionat de Stripe). Clienții își văd comenzile și chitanțele în contul Link (`BILLS` = https://link.com, link la „Pentru părinți”).
Deblocarea: redirect după plată la `…?session_id={CHECKOUT_SESSION_ID}` (clientul preia codul unic de la Worker `LICENSE_API/cod`; compatibil și cu `#cod-<COD>`) sau codul introdus la „Pentru părinți” (`LICENSE_API/verifica`).

Limită cunoscută: starea de deblocare rămâne în `localStorage` în browser, deci un utilizator tehnic o poate ocoli local; codurile unice noi sunt verificate pe server (Worker + D1), iar codul vechi comun rămâne valid prin `LEGACY_CODE_HASH`.

## Pași care rămân la Alexandru

Vezi [`LANSARE.md`](LANSARE.md): activarea GitHub Pages, linkul de plată Stripe, prețul final.
