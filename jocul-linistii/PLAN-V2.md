# Jocul liniștii v2: plan de dezvoltare (ciornă pentru consultare)

> **[ARHIVAT — 24 decembrie 2026]** Decizie finală: *Jocul liniștii / Glimmer* este **100% gratuit pentru toată lumea, fără reclame, fără plăți și fără donații**. Fluxul de plată Stripe menționat mai jos a fost eliminat definitiv din aplicație (vezi [`README.md`](README.md) și [`LANSARE.md`](LANSARE.md)).

> Stare: versiunea 3, 29 nov 2026 — **F1, F2, F3 construite** (PR #18 și #19 în `main`, #20 în revizie). Integrează critica lui Neon (ritmul respirației, plafonul de timp, poarta prin înmulțire, riscurile iOS, protocolul încrucișat) și un **test simulat cu părinți** (secțiunea 7b). Consultări: Gemini (`gemini-flash-lite-latest`, izz-ro#613; Hydrogen fără cotă azi) și Codex (doar verificare de cod: 4 constatări P2 pe #18–#20, toate reparate cu test).
> Etichete: [FAPT] = din sursă sau din cod · [INTERPRETARE] = dedus · [OPINIE] = judecată de design.

## 1. Ce vrem de la v2, într-o frază
Un ritual de seară de 3–5 minute pe care părintele îl face **împreună** cu copilul, care îl calmează pe copil în loc să-l stimuleze, și care se termină cu **ecranul stins** — nu un joc la care copilul vrea „încă o dată”.

## 2. Principii (din cercetare)
1. **Ecranul în pat e partea riscantă, nu ecranul în sine.** [FAPT] Într-un studiu cu măsurare obiectivă (11–14 ani), ecranul din cele 2 ore dinainte de culcare n-a fost asociat cu somn mai slab; ecranul **odată ajuns în pat**, mai ales interactiv, da: ~10 minute de adormire întârziată pentru fiecare 10 minute de ecran interactiv (Brosnan et al., JAMA Pediatrics 2024). [INTERPRETARE] Jocul trebuie să fie scurt, aproape fără interacțiune și să se termine singur.
2. **Copiii mici sunt foarte sensibili la lumina de seară.** [FAPT] La preșcolari, chiar lumina slabă (5–40 lux) în ora dinainte de culcare a scăzut melatonina în medie cu ~77% (Hartstein et al., J Pineal Res 2022). [INTERPRETARE] Fiecare ecran trebuie să fie întunecat și cald; panourile albe și butoanele luminoase de acum sunt o problemă.
3. **Rutina contează mai mult decât jocul.** [FAPT] O rutină de culcare constantă e asociată, în funcție de câte seri pe săptămână e făcută, cu adormire mai rapidă, mai puține treziri și somn mai lung (Mindell et al., SLEEP 2015, ~10.000 de copii din 14 țări); rutinele bazate pe limbaj (poveste, cântec) au asocieri cu durata somnului și dezvoltarea cognitivă (Hale et al., 2011).
4. **Împreună e mai bine decât singur.** [FAPT] Folosirea media împreună cu un adult are o asociere pozitivă mică cu ce învață copiii de 0–6 ani (meta-analiză, g≈0,20; Taylor et al., 2024).
5. **Nemișcarea la semnal e un exercițiu de autocontrol.** [FAPT] Jocurile de tip „stop/start” (Statuile, Semaforul) antrenează controlul inhibitor la preșcolari (Tominey & McClelland; revizuire Savina 2024). [INTERPRETARE] Mecanica noastră e din aceeași familie — e un punct forte de spus părinților, fără promisiuni medicale.
6. **Câteva respirații lente calmează corpul, dar copiii au nevoie de ghidaj.** [FAPT] Un video scurt cu „miroase floarea / suflă lumânarea” a scăzut ritmul cardiac și a crescut RSA la copii de ~7 ani, într-un experiment pe teren cu 342 de copii (Obradović et al., Stanford, 2021).
7. **Fricile de noapte sunt frecvente.** [FAPT] 73% dintre copiii de 4–12 ani raportează frici de noapte (Muris et al., 2001), iar părinții le subestimează. [INTERPRETARE] Nimic în joc nu trebuie să sperie: nici textul, nici sunetul, nici întunericul brusc.
8. **Recompensele așteptate scad plăcerea proprie.** [FAPT] Meta-analiza Deci, Koestner & Ryan (1999, 128 de studii): recompensele condiționate de participare sau finalizare scad motivația intrinsecă; cele tangibile mai mult la copii; feedbackul verbal pozitiv o crește. [INTERPRETARE] Fără puncte, insigne, serii zilnice sau notificări.
9. **Designul manipulativ e regula în aplicațiile pentru preșcolari.** [FAPT] 4 din 5 aplicații folosite de copii de 3–5 ani aveau „dark patterns” (prelungirea jocului, presiune de cumpărare, reclame), mai des la familiile defavorizate (Radesky et al., JAMA Netw Open 2022). [OPINIE] Asta e diferențierea noastră și trebuie apărată explicit.

## 3. Ce e bine deja și păstrăm
- [FAPT, din cod] Jocul **nu are „pierdut”**: progresul doar scade puțin la mișcare și crește la liniște (`index.src.html`, bucla `frame`).
- Fără reclame, fără cont, nicio cerere spre alte site-uri; microfonul măsoară doar nivelul, local.
- Durata la alegere (1/2/3 min), poveștile reale cu „Știai că?”, modul cu degetul când lipsesc senzorii.

## 4. Ce schimbăm — în ordinea priorității

| # | Schimbare | De ce (principiul) | Cost estimat |
|---|---|---|---|
| 1 | **Butonul de cumpărare ajunge în zona pentru părinți**, în spatele unei porți pentru adulți: o **înmulțire** aleatorie cu numere 3–9 scrise în litere (Neon: o adunare o rezolvă un copil de clasa I; „șase ori șapte” e instantaneu pentru un adult și greu sub 8–9 ani). Linkul de plată dispare din nou când copilul pornește jocul (Codex P2, #18). Copilul nu vede constelațiile blocate și nicio ofertă; cumpărarea există doar în „Pentru părinți”. | 9: azi oferta apare direct copilului, în mijlocul jocului — e presiune de cumpărare pe un copil. | mic |
| 2 | **Mod de noapte strict**: fundal negru absolut (`#000`), text și lumini doar în chihlimbar/portocaliu închis, fără alb și fără albastru pe ecranele de după start [INTERPRETARE: studiul Hartstein n-a testat culori, doar intensități; paleta caldă e o măsură de prudență], iar finalul **se stinge complet** („Noapte bună” pe negru, apoi ecran negru). | 1, 2 | mic–mediu |
| 3 | **Unde stă povestea — se testează, nu se presupune.** Varianta A: părintele citește povestea înainte, apoi copilul o aduce acasă pe Luminiță, iar jocul se încheie pe întuneric. Varianta B (obiecția Gemini: copiii de 3–5 ani pot fi nerăbdători să ajungă „la joc”): jocul întâi, apoi povestea pe ecran foarte slab, chihlimbar, și ecranul se stinge după ea. Ambele se oferă în F2 ca setare pentru părinte; alegem după testul cu familii. | 1, 3, 4 | mediu |
| 4 | **Trei respirații ghidate la început**: Luminița se umflă (inspiră — „miroase floarea”) și se micșorează (expiră — „suflă lumânarea”), **3 cicluri de 3 s inspir / 4 s expir** (Neon: 4/6 s e ritm de adult; preșcolarii respiră de 20–25 de ori pe minut), se poate sări. Sunet de val opțional, **sintetizat în Web Audio** (fără fișier), care se stinge, apoi 800 ms de liniște înainte de microfon. Fără detectarea respirației. | 6; Gemini: un cerc abstract e greu de urmat fără un indiciu auditiv | mic |
| 5 | **Fără frică în text**: „Luminița se sperie” devine „Luminița se oprește și așteaptă”. Nicio animație de „tremurat”. Narațiunea spune că Luminița e în siguranță, aproape de copil și de părinte, niciodată singură în întuneric. | 7 | foarte mic |
| 6 | **O întrebare blândă pentru părinte la fiecare constelație**, senzorială și afectivă, nu de gândire („Ce ai simți dacă ai zbura lângă Ursa Mare?”), afișată discret lângă poveste. [OPINIE] Obiecția Gemini că o întrebare „reactivează creierul” nu are sursă; reținem doar că întrebările analitice nu-și au locul la culcare. | 4 | mic (texte RO/EN × 24) |
| 7 | **Plafon blând de timp, fără mesaj de eșec**: după **min(2 × durata, durata + 90 s, 240 s)** apare „Luminița a obosit. Atinge-o blând ca s-o conduci acasă.” — o invitație cu o singură ieșire (Neon: o întrebare permite un „Nu!”); fără atingere, merge singură acasă după 18 s. Nimeni nu adoarme frustrat. | 7, 8; riscul principal din feedback-ul Gemini de la lansare | mic |
| 8 | **„Cerul meu”**: constelațiile aprinse rămân pe un cer personal, ca o colecție. **Fără serii zilnice, fără notificări, fără „ai ratat o seară”.** Contorul „Nopți liniștite” rămâne un număr care nu se resetează și se vede **doar la părinți** (test simulat, 29 nov). „Cerul meu” se explorează pe ecranul de start, ziua; seara steaua nouă se așază pe cer 2–3 s, fără butoane (Neon). Cerul nu arată locuri goale sau „x din 24”: nimic nu sugerează ce lipsește. | 8: feedback informativ, nu recompensă condiționată | mediu |
| 9 | **Panou pentru părinte**, local pe telefon: doar serile petrecute împreună și constelațiile aprinse. Fără „reușite/eșecuri” și fără cât a fost nevoie de ajutor, ca să nu adauge anxietate de performanță. Nimic nu pleacă de pe telefon. | 3, 4 | mediu |
| 10 | **„Noapte bună, stea”**: ultimul gest e al copilului — atinge steaua ca să-i spună noapte bună, apoi ecranul se stinge; mutăm atenția de pe ecran spre ursuleț, pătură, părinte. [INTERPRETARE: ideea de obiect de tranziție (Winnicott) privește ursulețul sau pătura, nu gestul pe ecran; gestul doar mută atenția spre ele. Nu am un studiu care să testeze asta într-o aplicație] | 1, 7 | mic |

### Regula serii
La culcare, nimic nu cere atenție, nu poate fi ratat și nu creează dorință (cerută de Alexandru, 29 nov):
- **Seara nu se vinde deloc.** După „Începe” nu mai există nicio legătură cu cumpărarea; pachetul se cumpără doar din „Pentru părinți”.
- **Copilul vede doar constelațiile pe care le poate juca.** Cele blocate apar doar părintelui.
- **Înmulțirea e doar încuietoarea adulților**: nu face parte din joc; un copil care ajunge la ea o închide fără să piardă nimic.

## 5. Ce NU facem (anti-modele)
- Puncte, monede, insigne, cutii-surpriză, recompense aleatorii.
- Serii zilnice, notificări push, mesaje de tip „Luminița e tristă că n-ai venit”.
- „Încă o dată?” evidențiat la final; butonul de reluare dispare în modul de noapte.
- Oferte de cumpărare văzute de copil; numărători inverse; „ofertă limitată”.
- Promisiuni medicale („îl adoarme”, „tratează insomnia”). Spunem ce face jocul, nu ce garantează.
- Analiză/tracking cu cookie-uri, amprentare sau date personale (folosim doar statistici anonime agregate de vizitare prin Cloudflare Web Analytics, fără cookie-uri).

## 6. Felii verticale (fiecare livrabilă și verificabilă separat)
**Ordinea, după Neon:** F1–F3 înainte de testul cu familii; F4–F5 doar după test, dacă ritualul calmează și părinții cer continuitate.
1. **F1 — Siguranță și încredere — GATA (PR #18, în `main`).** Copilul nu vede preț și nici constelații blocate; poarta prin înmulțire; fără „sperie” și fără tremur; plafonul blând de timp. Verificat local: E2E.
2. **F2 — Seara întunecată — GATA (PR #19, în `main`).** Chihlimbariu pe negru după „Începe” (măsurat în capturi: canal albastru ~2/255); povestea A sau B, aleasă de părinte; întrebarea blândă; „Noapte bună” → ecran negru complet, inclusiv titlul (cel mai luminos pixel 0). Fără „Încă o dată”.
3. **F3 — Corpul se calmează — CONSTRUIT (PR #20, în revizie).** 3 × (3 s / 4 s), Luminița crește și scade, „Sari peste”; valuri opționale în Web Audio; permisiunea iOS pentru mișcare cerută din atingerea „Începe”. E2E 81/81.
4. **Testul cu familii — URMĂTORUL PAS** (secțiunea 7). Poartă de decizie pentru F4–F5.
5. **F4 — Împreună (#6 rămas, #9)** și **F5 — Cerul meu (#8)**: doar după test.

## 6b. Ce s-ar putea strica în ce există deja (verificat în cod)
- **Calibrarea microfonului** (`index.src.html:379–386`, faza `calib`) măsoară zgomotul de fond. Sunetul opțional de la respirații (#4) trebuie să se oprească **înainte** de calibrare, altfel pragul de liniște iese greșit. Faza de respirații se pune înaintea lui `startSensors` și trebuie să respecte același mecanism de anulare (`run`), introdus după observația Codex P1 despre microfonul rămas pornit.
- **Testele E2E** verifică azi butonul Stripe pe constelația blocată (`tests/test_e2e.py:44–45`) și povestea la final (`:61–62`). #1 și #3 le schimbă intenționat: testele se rescriu în aceeași felie, nu după.
- **Deblocarea prin `#cod-` și plata Stripe** nu se schimbă: poarta pentru părinți mută doar butonul, nu linkul, iar redirecționarea de după plată rămâne aceeași.
- **Modul offline (PWA)**: orice fișier nou (de exemplu sunetul de val) trebuie adăugat în lista din `src/sw.src.js`, altfel nu merge fără internet.
- **Modul cu degetul**: respirațiile și plafonul de timp trebuie să meargă identic și fără senzori. [FAPT] Verificat în E2E (respirația se termină singură, apoi modul deget).
- **iOS — permisiunea pentru mișcare** cere o atingere „proaspătă”; după 21 s de respirație era refuzată în tăcere. Reparat: cererea pleacă din atingerea „Începe” (Codex P2, #20; testul măsoară 3 ms față de 1559 ms înainte).
- **iOS — sesiunea audio**: microfonul trece Safari în modul de voce, ceea ce poate tăia sau muta sunetul. Valul se oprește și `AudioContext`-ul se închide înainte de microfon. **Neverificat pe un iPhone fizic** — nu avem unul aici; se cere în testul cu familii.
- **iOS — datele locale se pot șterge după 7 zile** fără vizite, dacă jocul nu e pe ecranul principal: la părinți apare îndemnul de instalare și codul de deblocare rămâne vizibil.
- **Browserul nu poate controla luminozitatea**: sfatul „dă luminozitatea la minim” stă chiar deasupra butonului „Începe”.

## 7. Cum aflăm dacă merge (fără să promitem ce nu știm)
- **Test cu 6–10 familii, design încrucișat** (Neon): grupul 1 are respirația pornită în săptămâna 1 și oprită în săptămâna 2, grupul 2 invers; ordinea se alege la întâmplare. Comparația se face pe același copil, deci are sens și pe un eșantion mic. Gemini avertizează că jurnalul se abandonează după 3–4 seri: acceptăm seri lipsă și analizăm doar serile completate.
- **O dată, la înscriere:** vârsta copilului; un copil sau mai mulți în cameră; Android sau iPhone.
- **Jurnalul de seară (5 întrebări, sub 30 de secunde):**
  1. Față de momentul în care ați început, copilul e: 1 mai agitat · 2 · 3 la fel · 4 · 5 vizibil mai calm. *(măsoară schimbarea, nu temperamentul serii — Neon)*
  2. A cerut „încă o dată”? Da / Nu.
  3. În cât timp a adormit după joc? sub 10 min · 10–20 min · peste 20 min · nu știu.
  4. Jocul a mers cu microfonul sau cu degetul? *(altfel confundăm o problemă de microfon cu un eșec al ritualului)*
  5. Ceva de spus? (opțional)
- **Semnale de oprire:** dacă părinții spun că jocul îi agită pe copii sau că cer să-l joace din nou, schimbăm direcția — înainte de orice marketing.

## 7b. Test simulat cu părinți (29 nov) — ce a ieșit
[FAPT] Simulare, **nu familii reale**: 6 profiluri de părinți (mamă obosită cu un băiat de 4 ani, tată sceptic la ecrane, fată de 7 ani agitată, bunică puțin tehnică, părinte expat cu iPhone în engleză, doi frați în aceeași cameră), puse prin fluxul real (textele exacte ale fiecărui ecran) de `gemini-flash-lite-latest` (izz-ro#613). Fiecare constatare a fost verificată în cod înainte să fie acceptată.
- **Acceptat și reparat (PR #20):** contorul de nopți nu mai apare copilului; sfatul cu luminozitatea stă lângă „Începe”; la părinți se explică faptul că ecranul negru e intenționat și cum se revine.
- **Respins, fals față de cod:** „vede prețul la final” (nu există preț în fluxul copilului); „nu primește niciun semn că s-a oprit Luminița” (apar jetoanele „Te miști” / „E zgomot”); „zgomotul de fond o blochează” (calibrarea e relativă la zgomotul camerei).
- **Respins, contrar regulii serii:** textul „atinge dublu ca să revii” pe ecranul negru (ar invita copilul la încă o tură; informația stă la părinți).
- **Deschis, de urmărit în testul real:** doi copii în aceeași cameră (zgomotul unuia îl oprește pe celălalt); bunici cu telefon vechi și text mic; răbdarea copiilor de 4 ani cu respirația de 21 s.
- **Limita simulării:** un model de limbă mic, fără ecrane văzute (doar textul lor), a produs și afirmații false (vezi mai sus). Simularea găsește întrebări de pus, nu dovezi.

## 8. Unde ar putea fi greșit planul
- Extrapolăm de la studii pe alte vârste și alte activități; nimic din plan nu e dovedit pentru acest joc la 3–8 ani — de aici testul cu familii.
- Studiul despre ecranul în pat e pe copii de **11–14 ani** și pe ecran interactiv obișnuit; nu e testat pe un joc de nemișcare la 3–8 ani.
- Respirațiile ghidate au fost măsurate cu video, ziua, nu cu un joc, seara.
- Mutarea poveștii înainte de joc poate face jocul mai puțin atractiv pentru copii: se testează în F2, nu se presupune.
- Testul simulat nu e dovadă: aceleași reacții pot să nu apară la familii reale.
- Poarta pentru părinți poate scădea vânzările; ea e alegerea corectă etic, dar costul trebuie măsurat.

## Ce am respins din consultare
- O „cercetare” citată de Gemini pentru estomparea sunetului („Buffered et al.”) nu am putut-o identifica; o tratăm ca inexistentă. Ideea în sine (sunetul scade treptat la final) rămâne posibilă, dar fără argument din studii.

## Surse
- Brosnan B. et al. Screen Use at Bedtime and Sleep Duration and Quality Among Youths. JAMA Pediatrics, 2024.
- Hartstein L.E. et al. High sensitivity of melatonin suppression response to evening light in preschool-aged children. J Pineal Res, 2022.
- Mindell J.A. et al. Bedtime routines for young children: a dose-dependent association with sleep outcomes. SLEEP, 2015.
- Hale L. et al. A longitudinal study of preschoolers' language-based bedtime routines, sleep duration, and well-being. 2011.
- Taylor et al. Adult–child co-use and children's learning from digital media: a meta-analysis. 2024.
- Savina E. (2024), revizuire despre jocurile stop/start; Tominey & McClelland, jocurile de autoreglare în grădiniță.
- Obradović J. et al. Slow-paced breathing and young children's stress physiology. Developmental Psychobiology, 2021.
- Muris P. et al. Children's nighttime fears: parent–child ratings. 2001.
- Deci E.L., Koestner R., Ryan R.M. A meta-analytic review of experiments examining the effects of extrinsic rewards on intrinsic motivation. Psychol Bull, 1999.
- Radesky J. et al. Prevalence and characteristics of manipulative design in mobile applications used by children. JAMA Netw Open, 2022.
