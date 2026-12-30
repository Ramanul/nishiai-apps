# Luminița adoarme · Glimmer Falls Asleep

Aplicație web interactivă de seară pentru copii, în 8 limbi (română, engleză și, în versiune beta, spaniolă, portugheză braziliană, chineză simplificată, hindi, franceză, germană). Luminița (Glimmer) coboară din stele spre o căsuță doar cât timp copilul stă nemișcat și în liniște; pe drum se aprinde, stea cu stea, o constelație reală. La final apare povestea constelației, de citit cu voce tare.

- 24 de constelații reale (cele 12 ale zodiacului + Ursa Mare, Ursa Mică, Cassiopeia, Orion, Lebăda, Lira, Vulturul, Pegas, Câinele Mare, Perseu, Boarul, Crucea Sudului) și 8 animale care dorm, cu poveste și „Știai că?” în toate cele 8 limbi.
- Totul e gratuit, pentru toată lumea: toate cele 24 de constelații și cele 8 animale (din 24 decembrie 2026; nu se vinde nimic).
- Senzori: microfon (doar nivelul sonor) + mișcare, procesate pe telefon; dacă lipsesc, mod „deget nemișcat”.
- Fără cookie-uri, fără cont, fără reclame; folosim doar statistici anonime agregate de vizitare (Cloudflare Web Analytics), fără date personale; fonturile sunt locale (OFL).
- Licență: MIT pentru materialele originale din acest director; fonturile și datele astronomice păstrează licențele lor proprii. Vezi [LICENSE](LICENSE) și [THIRD-PARTY-LICENSES.md](THIRD-PARTY-LICENSES.md).

## Instalare și utilizare

### Instalare

Deschide [luminita.publimag.ro/ro/](https://luminita.publimag.ro/ro/) într-un browser. Aplicația poate fi folosită direct, fără instalare și fără cont.

Instalarea pe ecranul principal este opțională:
- **Android și desktop:** din meniul browserului (de exemplu, Chrome sau Edge) alege „Instalează aplicația” sau „Adaugă pe ecranul de pornire”, apoi confirmă.
- **iPhone/iPad:** deschide pagina în Safari, apasă „Partajare”, apoi „Adaugă la ecranul principal”.

La prima deschidere ai nevoie de internet. După ce pagina s-a încărcat și aplicația a terminat pregătirea offline, o poți redeschide și fără internet.

### Utilizare

1. Alege o constelație sau „Animale care dorm”. În setările „Pentru părinți” poți selecta durata (1–3 minute), dificultatea și momentul poveștii.
2. La „Cum funcționează”, alege unul dintre moduri:
   - **„În liniște”** — lasă telefonul jos. Microfonul măsoară numai volumul sunetului; nu înregistrează audio. Mișcarea și sunetul sunt procesate pe telefon.
   - **„Cu degetul”** — copilul ține un deget nemișcat pe ecran; nu sunt necesari senzorii.
3. Redu luminozitatea, așază telefonul pe pat lângă copil și apasă „Începe”. Rămâneți nemișcați și în liniște: la zgomot sau mișcare, Luminița se oprește și așteaptă.
4. La final, citește povestea cu voce tare. Ecranul se stinge intenționat; atinge-l de două ori pentru a reveni la început.

Dacă microfonul sau senzorul de mișcare nu este disponibil, aplicația trece automat pe modul „Cu degetul”.

## Structură

| Fișier | Rol |
|---|---|
| `src/index.src.html` | codul aplicației (șablon) |
| `src/constellations.json` | forme reale, proiectate; generat de `src/make_constellations.py` din d3-celestial (BSD-3-Clause) |
| `src/animals.json` | cele 8 animale care dorm; generat de `src/make_animals.py` |
| `src/stories.json` | povești RO/EN (miturile grecești sunt domeniu public; textele sunt originale) |
| `src/lang/<limbă>.json` | traducerile (interfață, nume, povești) pentru es, pt, zh, hi, fr, de; `build.py` se oprește dacă lipsește un text |
| `src/landing.json` | numele aplicației, titlul și descrierea din previzualizarea linkului, pentru fiecare limbă |
| `src/build.py` | inline-uiește datele → `index.html`, `lang/`, `<limbă>/index.html`, `manifest.<limbă>.webmanifest` și `sw.js` |
| `src/make_og.py` | imaginea de distribuire `og.png`, fără text, aceeași la toate limbile |
| `confidentialitate.html`, `termeni.html` | politică de confidențialitate și termeni de utilizare, bilingve |
| `fonts/` | Nunito 400/700 (latin + latin-ext), licență OFL |
| `media/` | clipuri scurte de prezentare (`jocul-linistii-short.mp4`, `the-quiet-game-short.mp4`) |
| `tests/test_e2e.py` | verificări Playwright pe Pixel 7 emulat, 8 părți în paralel (`JL_JOBS`, implicit 4; o singură parte: `JL_PART=1_start`) |
| `tests/test_coduri_client.mjs` | teste Node ermetice: totul deschis fără cod, niciun preț sau link de plată, codurile de testare și `#cod-` |
| `tests/test_i18n.mjs` | toate limbile sunt complete, publicate și cu nume propriu |
| `../jocul-linistii-licente` | Cloudflare Worker + D1 pentru codurile de testare și răspunsurile familiilor |

## Construire și testare

```bash
python3 jocul-linistii/src/build.py
node --test jocul-linistii/tests/test_coduri_client.mjs
cd jocul-linistii && python3 tests/test_e2e.py   # pe Windows: .venv\Scripts\python.exe tests/test_e2e.py
```

## Codurile de testare

`LICENSE_API` din `src/index.src.html` este folosit doar de familiile din test: `/verifica` recunoaște codul introdus la „Pentru părinți” (sau din linkul `#cod-<COD>`), iar `/feedback` primește răspunsurile. Codul nu deblochează nimic; pornește doar întrebările. Pașii testului sunt în [`TESTARE-FAMILII.md`](TESTARE-FAMILII.md).

Aplicația nu mai citește `?session_id=` și nu mai conține niciun link de plată. Rutele de plată ale Worker-ului (`/stripe-webhook`, `/cod`) au rămas pe server, nefolosite de aplicație.

## Pași care rămân la Alexandru

Vezi [`LANSARE.md`](LANSARE.md): dezactivarea linkului de plată din Stripe și textele de distribuire.
