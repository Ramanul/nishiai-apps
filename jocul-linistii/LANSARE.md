# Lansare și prezentare — Luminița adoarme / Glimmer Falls Asleep

Sursa unică de adevăr pentru poziționare, prezentare, Reddit și distribuire (rebuilt 30.12.2026 după auditul Arena + Fable). **Produsul este 100% gratuit pentru totdeauna: fără cookie-uri, fără cont, fără reclame; folosim doar statistici anonime agregate de vizitare (Cloudflare Web Analytics), fără date personale; fără plăți și fără donații.**

---

## 1. Poziționarea de bază (RO + EN)

**Categoria:** aplicație web liniștită de seară (NU „joc” / NU „game”). Cuvântul „joc” atrage publicul greșit (gameri care așteaptă provocare) și sperie părinții care evită stimularea înainte de somn.

**Linia centrală:**
- **RO:** *„Aplicația de seară care se stinge singură.”* — 1–3 minute de liniște, o constelație adevărată și o poveste scurtă, apoi ecranul devine negru pur (#000), fără buton de «încă o dată».
- **EN:** *“The bedtime app that turns itself off.”* — 1–3 quiet minutes, one real constellation and a short story, then the screen fades to pure black (#000), with no “play again” button.

**Cei 4 piloni de dovadă (mereu în ordinea aceasta):**
1. **Se termină.** Ecran negru pur (`#000`), fără buton de reluare, fără puncte, serii zilnice, insigne sau notificări.
2. **Cât de întunecat poate fi un ecran.** Negru + chihlimbar cald după „Începe” (canalul albastru ~2/255 în testele automate).
3. **Nimic nu pleacă de pe telefon.** Fără cookie-uri, fără cont, fără reclame; folosim doar statistici anonime agregate de vizitare (Cloudflare Web Analytics), fără date personale; microfonul și senzorul de mișcare se citesc exclusiv local, în memoria browserului.
4. **Cerul e adevărat.** 24 de constelații astronomice reale (`d3-celestial`, BSD-3-Clause) + 8 animale somnoroase, cu povești scurte de citit cu voce tare.

**Propoziția obligatorie de onestitate (pe fiecare canal):**
- **RO:** *„Nu adoarme copii și nu este dovedită clinic. Dacă seara voastră e deja fără ecrane, lăsați-o așa.”*
- **EN:** *“It won’t put your child to sleep and makes no clinical claims. If your evenings are already screen-free, keep them that way.”*

**Reguli stricte de formulare:**
- Spune **„negru pur”** (*pure black*), **nu** „ecran stins fizic” (pe ecrane LCD lumina de fundal rămâne aprinsă; recomandă luminozitatea la minim).
- Citează cercetările ca **„inspirat de”** (*informed by*), **nu** „dovedit de”:
  - *Hartstein et al. (J Pineal Res, 2022)* — sensibilitate crescută a melatoninei la lumină slabă de seară la preșcolari (5–40 lux).
  - *Radesky et al. (JAMA Network Open, 2022)* — într-un eșantion de aplicații folosite de copii de 3–5 ani, ~4 din 5 aveau design manipulativ („dark patterns”).
  - *Obradović et al. (Developmental Psychobiology, 2021)* — respirație lentă ghidată („miroase floarea / suflă lumânarea”).
- Fără fețele sau vocile copiilor în clipuri/imagini.
- Limbile noi (`es`, `pt`, `zh`, `hi`, `fr`, `de`) sunt marcate **beta** până la revizia unui vorbitor nativ; nu facem outreach activ în ele până nu validăm mesajul în RO și EN.

---

## 2. Active obligatorii înainte de orice postare

1. **Ecranul de start mobil (`#start`):** cerul înstelat și luminița rămân vizibile sus; butonul **„Începe / Start”** stă mereu deasupra pliului pe `375×667`, `360×640` și Pixel 7 (`412×915`), fără scroll.
2. **Previzualizări Open Graph (1200×630, `#000` + chihlimbar):**
   - `og-ro.png` pentru `/ro/` și `despre.html`
   - `og-en.png` pentru `/en/` și `about.html`
   - `og.png` (neutru, fără text) pentru rădăcină și limbile beta.
3. **Pagini de prezentare pentru zi (statice, fără cookie-uri, doar statistici anonime agregate Cloudflare Web Analytics):**
   - RO: `https://luminita.publimag.ro/despre.html`
   - EN: `https://luminita.publimag.ro/about.html`
4. **Clip video nativ de 20–30 s (obligatoriu înainte de Reddit):**
   - Format vertical `4:5`, filmat cu un al doilea telefon într-o cameră întunecată (fără față/voce de copil; ecranul telefonului + mâna adultului).
   - Primul cadru = chihlimbar (nu negru!), ca thumbnail-ul să oprească scroll-ul.
   - Secvență: mâna așază telefonul → luminița coboară → la un mic zgomot se oprește blând → ajunge la fereastră → atingere „Noapte bună” → ecran negru pur ținut **3 secunde**.
   - Subtitrări arse în chihlimbar, fără muzică tare.

---

## 3. Salvare Reddit și Playbook anti-filtru

### Ce s-a întâmplat pe 30.12.2026 (`u/Competitive-Wave9484`)
- 3/4 postări (`r/mamiciRo`, `r/CasualRO`, `r/SideProject`) au fost eliminate de **filtrele automate Reddit** (`"Sorry, this post was removed by Reddit's filters."`, 0 comentarii).
- Singura postare rămasă activă (`r/ShowYourApp`) era cea **fără link**, dar cu **corp complet gol** (40 vizualizări, 0 comentarii).
- Cauze probabile: cont cu istoric/karmă mică + nume auto-generat + rafală de 4 postări în același interval + același domeniu neobișnuit + linkuri seci fără video nativ + încadrare greșită (`Jocuri` / `web game`).

### Protocol de recuperare (nu sări peste pași!)
1. **Pauză totală de linkuri 7–10 zile** de pe `u/Competitive-Wave9484`.
2. **Verificare shadowban:** deschide profilul în fereastră incognito (delogat). Dacă apare „page not found”, depune contestație la `reddit.com/appeals` și oprește orice postare până la rezolvare.
3. **Curățare:** șterge postarea goală din `r/ShowYourApp` (sau editeaz-o abia în ziua 6–7 ca test canar, doar cu aprobarea lui Alexandru). Nu reposta niciodată același text eliminat; nu crea cont alternativ pentru a ocoli filtrul.
4. **Încălzire organică:** 3–5 comentarii autentice/zi fără linkuri și fără menționarea aplicației în comunitățile relevante.
5. **Cadență după recuperare:** maximum **1 postare la 48–72 h**, text unic per subreddit, **video nativ** (`v.redd.it`) sau galerie (`i.redd.it`), linkul în **primul comentariu** (dacă regulile permit), cu dezvăluire clară că ești autorul.
6. **Modmail înainte de postare** în comunitățile de părinți (`r/mamiciRo`, `r/daddit` etc.).
7. **Regulă de evidență (`registru.json`):** „publicat” înseamnă vizibil **delogat (incognito)** la **+30 minute** și la **+24 ore**, cu corp și link prezente.

### Șabloane native (completate doar cu fapte adevărate!)

#### A. `r/mamiciRo` (RO — cere acord în modmail înainte!)
**Titlu:** *Am făcut o aplicație de seară pentru copii care la final se stinge singură. Vreau păreri sincere, nu laude*
- Video nativ 25 s (cameră întunecată, fără copil).
- Text scurt: o propoziție adevărată despre tine → problema aplicatiilor care cer „încă o tură” → ce face Luminița în 1–3 minute (microfon local, pause blând, poveste, negru pur #000 fără «încă o dată») → ce NU face (nu adoarme copii, nu e medicală; dacă seara e fără ecrane, lăsați-o așa) → întrebare concretă (*„La ce vârstă credeți că n-ar mai avea răbdare? Ce v-ar face să nu aveți încredere în ea?”*).
- Primul comentariu: `https://luminita.publimag.ro/despre.html` (prezentare de zi) și `https://luminita.publimag.ro/ro/` (aplicația direct), plus mențiunea că e gratuită, fără reclame și offline.

#### B. `r/programare` (RO — unghi tehnic & etic)
**Titlu:** *Am eliminat Stripe, reclamele și lumina albastră: aplicație web de seară pentru copii care se stinge în #000 pur*
- Accent pe inginerie: PWA static, offline, fără cookie-uri (doar beacon anonim agregat Cloudflare Web Analytics, zero date personale), `d3-celestial` (24 constelații reale), Web Audio sintetizat local + `DeviceMotion`, canal albastru ~2/255 în E2E, `peak luminance = 0` la final, MIT. Link în comentariu către `/despre.html` și `/ro/`.

#### C. `r/CasualRO` (opțional, doar discuție — NU flair `Jocuri`!)
- Sare peste `r/Romania` (ostil la autopromovare).
- Pe `r/CasualRO`, folosește doar unghi de discuție despre design manipulativ (*dark patterns*) în aplicațiile pentru copii, fără link sec și fără flair `Jocuri`.

#### D. `r/SideProject` (EN — prima postare de relansare după pauză)
**Title:** *I built a kids’ bedtime app whose last screen is pure black, with no “play again” button*
- Video nativ 25 s + captură Network tab (0 cereri audio/mișcare).
- Text direct: de ce a fost construită să se termine (Radesky 2022, Hartstein 2022 ca inspirație), stack (static PWA, local mic/motion, Web Audio, `d3-celestial`, offline, MIT, free forever), limitare onestă (*“won’t put your kid to sleep; if evenings are screen-free, keep them that way”*), plus 1 greșeală reală pe care ai corectat-o și ce feedback tehnic vrei (iOS `DeviceMotion`, calibrare în cameră zgomotoasă). Link către `/about.html` și `/en/` în primul comentariu.

#### E. `Show HN` (EN — săptămâna 3, marți–joi, 15:00–17:00 RO)
**Title:** *Show HN: Glimmer – a kids’ bedtime app that ends on a pure black screen, no replay*
- URL: `https://luminita.publimag.ro/about.html` (sau `/en/` dacă vrei demo direct).
- Primul comentariu: constrângerile de design, cum se verifică confidențialitatea (DevTools → Network / Mod Avion), limitări (LCD vs OLED, nu e medicală, limbile beta) și disponibilitate de 3 ore la răspunsuri.

#### F. `r/daddit`, `r/Parenting`, `r/toddlers`, `r/ScienceBasedParenting` (EN)
- **Nu posta lansări reci** — au reguli stricte împotriva autopromovării și îți pot bloca contul.
- Trimite modmail politicos întrebând dacă există un fir permis pentru resurse gratuite fără monetizare; altfel participă doar cu comentarii utile.

#### G. `r/InternetIsBeautiful`
- Prioritate joasă (verifică întâi regulile curente privind aplicațiile și pragul de karmă). Nu posta în aceeași săptămână cu `Show HN`.

---

## 4. Testul P2 cu familii reale & mesaje directe (0 €)

### Test P2 (gratuit, fără întrebare despre plată!)
Trimite `/ro/` sau `https://luminita.publimag.ro/despre` către **10 familii** țintă (cu copii de 3–8 ani, WhatsApp 1-la-1, nu grupuri reci; cele **15 coduri** generate în D1 includ 5 rezerve pentru înlocuiri, iar numitorul se fixează înainte de start). Întrebări după 3 seri:
1. Cum a fost prima deschidere pe telefonul vostru (ați găsit imediat „Începe” și a mers microfonul)?
2. A ajuns Luminița acasă? Pragul „Normal” a fost prea ușor, bun sau prea greu?
3. Ați citit povestea la final? A contat faptul că ecranul devine negru fără «încă o dată»?
4. Ce v-ar face să nu aveți încredere în aplicație sau să renunțați?
5. *(Opțional, acord explicit):* Putem cita anonim o frază din răspunsul tău pe pagina `/despre` (de exemplu „părinte, copil de 5 ani”)? **Da / Nu** (fără nume sau fotografii).

### Facebook — grupuri de părinți RO (cu acordul adminului)
> Am făcut o aplicație web de seară pentru copii de 3–8 ani, gândită pe dos față de cele obișnuite: se stinge singură.
>
> Durează 1–3 minute. Ecranul trece în negru pur (#000) și chihlimbar cald, o luminiță coboară doar cât timp e liniște și telefonul stă nemișcat (microfonul măsoară doar volumul, 100% local — nimic nu se înregistrează), se aprinde o constelație reală cu o poveste scurtă, iar după „Noapte bună” ecranul rămâne complet negru — fără buton de «încă o dată».
>
> Nu adoarme copii (și dacă seara e deja fără ecrane, e și mai bine). E gratuită, fără reclame, fără cont și merge offline. Detalii și dovezi de confidențialitate: https://luminita.publimag.ro/despre.html

---

## 5. Triage realist pentru directoare & instituții (Kill List)

**OPRIT imediat (irosire de timp la stadiul actual — 26 trimise, 0 răspunsuri):**
- `r/webgames` și orice portal de jocuri (ex. Glaze Games — retras HTTP 410).
- Emailuri reci de 3 rânduri către instituții mari: **NASA Space Place**, **WDR Die Seite mit der Maus**, **France Télévisions Lumni**, **Planet Schule**, **Ministerele Educației** (`educred-ro`, `educacion-gob-es`, `mec-red-br`, `dge-mec-pt`, `diksha-hi`, `swayam-hi`).
- Distribuire activă în cele **6 limbi beta** până nu există validare în RO/EN și revizie nativă.
- Orice portal cu reclame terțe.

**Ținte realiste (după `/about.html` + `og-ro.png`/`og-en.png` + clip video 25 s):**
- `Show HN` + `r/SideProject` + `r/programare` + `r/mamiciRo` (după modmail).
- Liste curatoriate de etică digitală / humane tech (ex. PR `awesome-humane-tech`), `AlternativeTo`.
- 5–10 emailuri personale, scrise de mână, către educatoare, bibliotecari și bloggeri de parenting din România care vorbesc despre ecrane la copii.
- **Common Sense Media:** o singură trimitere atentă cu kitul complet (`/about.html`), fără așteptări mari.

---

## 6. Cum se publică o versiune nouă (P1 / P1b)

Adresa principală `https://luminita.publimag.ro/` stă pe Cloudflare Pages; GitHub Pages (`https://ramanul.github.io/nishiai-apps/`) se actualizează automat la push în `main`.

1. `python jocul-linistii/src/make_og.py` (doar când se schimbă OG) și `python jocul-linistii/src/build.py` (include poarta automată împotriva termenilor interziși).
2. Verificări locale:
   - `node --test jocul-linistii/tests/test_coduri_client.mjs jocul-linistii/tests/test_i18n.mjs jocul-linistii/tests/test_license.mjs`
   - `cd jocul-linistii && python tests/test_e2e.py`
3. Cloudflare Pages (numai după revizie și acord): copiere curată a fișierelor din `.github/workflows/jocul-linistii-pages.yml` în `_site` (inclusiv `despre.html`, `about.html`, `og.png`, `og-ro.png`, `og-en.png`, `media/preview-*.png`), apoi publicare prin comanda Wrangler Pages.
4. Verificare live după publicare: `/lang/es.json` începe cu `{`, `/despre.html` și `/about.html` întorc HTTP 200, `/ro/` afișează `og-ro.png`, `/en/` afișează `og-en.png`, iar `sw.js` are versiunea nouă.
