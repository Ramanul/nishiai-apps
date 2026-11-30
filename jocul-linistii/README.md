# Jocul liniștii · The Quiet Game

Joc web de culcare pentru copii, în română și engleză. Luminița (Glimmer) coboară din stele spre o căsuță doar cât timp copilul stă nemișcat și în liniște; pe drum se aprinde, stea cu stea, o constelație reală. La final apare povestea constelației, de citit cu voce tare.

- 24 de constelații reale (cele 12 ale zodiacului + Ursa Mare, Ursa Mică, Cassiopeia, Orion, Lebăda, Lira, Vulturul, Pegas, Câinele Mare, Perseu, Boarul, Crucea Sudului), cu poveste și „Știai că?” în RO și EN.
- Gratuit: Ursa Mare, Ursa Mică, Orion, Leul. Restul: pachet complet, plată unică.
- Senzori: microfon (doar nivelul sonor) + mișcare, procesate pe telefon; dacă lipsesc, mod „deget nemișcat”.
- Fără conturi, reclame, statistici sau resurse externe (fonturile sunt locale, OFL).

## Structură

| Fișier | Rol |
|---|---|
| `src/index.src.html` | codul jocului (șablon) |
| `src/constellations.json` | forme reale, proiectate; generat de `src/make_constellations.py` din d3-celestial (BSD-3-Clause) |
| `src/stories.json` | povești RO/EN (miturile grecești sunt domeniu public; textele sunt originale) |
| `src/build.py` | inline-uiește datele → `index.html` |
| `confidentialitate.html`, `termeni.html` | politică de confidențialitate și termeni/rambursări, bilingve |
| `fonts/` | Fredoka 600, Nunito 400/700 (latin + latin-ext), licență OFL |
| `tests/test_e2e.py` | 25 de verificări Playwright pe Pixel 7 emulat |

## Construire și testare

```bash
python3 jocul-linistii/src/build.py
cd jocul-linistii && python3 tests/test_e2e.py   # necesită playwright + Chrome
```

## Configurare vânzare (în `src/index.src.html`)

```js
const PAY = {url:'', price:{ro:'3,99 €', en:'€3.99'}};   // url = Stripe Payment Link
const CODE_HASH = '…';                                   // SHA-256 al codului normalizat (A–Z, 0–9)
const FREE = ['UMa','UMi','Ori','Leo'];
```

Plata: Stripe Payment Link cu factură automată; vânzătorul e NISHIAI (Managed Payments nu e activ pe contul Stripe actual). Clienții își descarcă facturile din portalul Stripe (`BILLS`, link „Facturile mele” la „Pentru părinți”). Fără `PAY.url`, butonul de cumpărare arată „Pachetul complet vine în curând” și e inactiv.
Deblocarea: link de după plată `…/#cod-<COD>` sau codul introdus la „Pentru părinți”.

Limită cunoscută: deblocarea se verifică în browser, deci un utilizator tehnic o poate ocoli. Acceptat pentru v1 (preț mic); o verificare pe server ar cere un backend.

## Pași care rămân la Alexandru

Vezi [`LANSARE.md`](LANSARE.md): activarea GitHub Pages, linkul de plată Stripe, prețul final.
