# Lansare — Luminița adoarme / Glimmer Falls Asleep

Ordinea: **P1 → P2 → P3 → P4**. Ce e marcat „Alexandru” ține de conturi, plăți și prețuri (porți umane din `docs/FLUX.md`).

---

## P1 · Activează găzduirea — ✅ activ pe GitHub Pages

1. GitHub → repo `nishiai-apps` → **Settings → Pages → Build and deployment → Source: „GitHub Actions”**.
2. Tab **Actions** → „Jocul liniștii — GitHub Pages” → rulează automat la push în `jocul-linistii/`.

**Criterii de acceptanță**
- [x] `https://ramanul.github.io/nishiai-apps/` deschide jocul (live HTTP 200).
- [ ] Pe Huawei, la „Începe”, browserul cere voie pentru microfon; după acceptare, sus-dreapta apar „Nemișcat” și „Liniște”.
- [x] `…/confidentialitate.html` și `…/termeni.html` se deschid (live HTTP 200).

---

## P1b · Cum se publică o versiune nouă

Adresa principală `https://luminita.publimag.ro/` stă pe Cloudflare Pages și **nu** se actualizează singură; GitHub Pages da.

1. `python src/build.py`, apoi `node tests/<fiecare>.mjs` și `python tests/test_e2e.py` (bibliotecile: `tests/requirements.txt`).
2. Ramura intră în `main` → GitHub Pages se actualizează singur.
3. Cloudflare, dintr-o copie curată a lui `main`: se face folderul `_site` cu exact pașii din `.github/workflows/jocul-linistii-pages.yml` (numai fișierele publice), apoi
   `wrangler pages deploy _site --project-name luminita --branch main`. Adresa veche (`--project-name jocul-linistii`) se urcă numai cu acordul lui Alexandru.
4. Verificare pe ambele adrese: `/lang/es.json` începe cu `{` (fără `404.html`, Cloudflare răspunde 200 cu pagina jocului și când fișierul lipsește), `/zh/` arată titlul în chineză, iar `sw.js` are aceeași versiune ca în `main`.

Limbile noi (es, pt, zh, hi, fr, de) sunt marcate „beta” până le citește cineva a cărui limbă maternă este. După verificare, se scoate „(beta)” din lista de limbi și nota `langNote`.

---

## P2 · Testul cu familii reale (Etapa 0, gratuit, 7 zile)

Trimite linkul la 5–10 părinți cu copii de 3–8 ani (prieteni, familie, un grup). Cere-le 3 seri la rând, apoi răspunsuri la:
1. Copilul a vrut să se joace și a doua seară? Dar a treia?
2. A ajuns Luminița acasă? Din câte încercări?
3. Nivelul „Normal” a fost prea ușor, bun sau prea greu?
4. Ați citit povestea la final? I-a plăcut copilului?
5. Ați susține jocul cu o sumă mică, de bunăvoie? De ce da / de ce nu?

**Poarta de decizie (stabilită înainte, nu după):**
- ≥ 3 din 10 familii revin în seara a 3-a **și** ≥ 2 l-ar susține de bunăvoie → treci la P4.
- Altfel: ajustăm pragurile / ideea sau ne oprim, fără cheltuieli.

---

## P3 · Plata — ❌ scoasă pe 24 decembrie 2026

Decizia lui Alexandru: Luminița e gratuită pentru toată lumea. Din aplicație au fost scoase prețul, butonul de cumpărare, poarta de cumpărare și revenirea de după plată. Istoricul configurării Stripe rămâne în git.

De făcut de Alexandru, în contul lui Stripe:
- [ ] dezactivează linkul de plată „Jocul liniștii — pachetul complet” (aplicația nu mai trimite pe nimeni acolo).

---

## P4 · Distribuție (texte gata de copiat)

Reguli pentru toate postările:
- fără fețele copiilor în imagini sau clipuri; doar ecranul jocului;
- nu spunem că jocul „ajută copilul să adoarmă” sau că e „dovedit” — nu avem dovezi; asta e valabil în toate limbile;
- linkul se termină cu limba (`/ro/`, `/es/`, `/zh/`…): previzualizarea din WhatsApp și Facebook apare atunci în limba aceea;
- în grupuri, întâi citește regulile sau întreabă adminul.

### Facebook — grupuri de părinți (RO)

> Am făcut un joc mic de seară pentru copii și caut părinți care să-l încerce.
>
> Pe ecran e un cer de noapte. O luminiță coboară spre o căsuță doar cât timp copilul stă nemișcat și în liniște, iar pe drum se aprinde o constelație adevărată: Ursa Mare, Orion și altele. La final apare povestea constelației, de citit cu voce tare.
>
> Nu are reclame, nu are cont și nu trimite nimic de pe telefon. Merge direct din browser: https://luminita.publimag.ro/ro/
>
> Dacă îl încercați 2–3 seri, mi-ar prinde foarte bine să-mi spuneți sincer ce a mers și ce nu.

### Grupuri de români din diaspora (RO)

> Pentru părinții care vor ca cei mici să audă mai multă română seara: am făcut un joc de culcare bilingv, română și engleză. O luminiță coboară din stele doar când copilul stă liniștit, se aprinde o constelație reală, iar la final e o poveste scurtă despre ea, în ambele limbi. Gratuit, fără reclame, direct din browser: https://luminita.publimag.ro/ro/

### Reddit — r/SideProject, r/webgames (EN)

**Title:** I made a tiny bedtime web game: a light only comes down when your kid keeps still and quiet

> It's a night sky over a little house. A glowing light drifts down towards the house, but only while the phone stays still and the room stays quiet (mic loudness and motion sensor, processed entirely on the device — nothing is recorded or sent). On the way, a real constellation lights up star by star, and at the end there's a short story about it to read aloud.
>
> No account, no ads, no tracking, runs in the browser: https://luminita.publimag.ro/en/
>
> All 24 constellations and 8 sleepy animals are free. It also speaks Spanish, Portuguese, Chinese, Hindi, French, German and Romanian; those translations are new, so tell me if a sentence sounds odd. I'd love honest feedback, especially on whether the difficulty feels right on your phone.

### Textul scurt, pe limbi (grupuri de părinți, WhatsApp, forumuri)

**Español** — https://luminita.publimag.ro/es/
> Hice un juego tranquilo para antes de dormir. Una lucecita baja de las estrellas solo mientras hay silencio y nadie se mueve, y por el camino se enciende una constelación de verdad. Al final hay un cuento corto para leer en voz alta. Gratis, sin anuncios y sin cuenta. La traducción es nueva: si alguna frase suena rara, díganme cuál.

**Português (Brasil)** — https://luminita.publimag.ro/pt/
> Fiz uma brincadeira calma para a hora de dormir. Uma luzinha desce das estrelas só enquanto há silêncio e ninguém se mexe, e no caminho acende uma constelação de verdade. No fim tem uma historinha para ler em voz alta. Grátis, sem anúncios e sem conta. A tradução é nova: se alguma frase soar estranha, me contem qual.

**简体中文** — https://luminita.publimag.ro/zh/
> 我做了一个睡前安静小游戏。只有安安静静、不乱动的时候，小微光才会从星星上落下来，一路点亮一个真实的星座。最后有一个小故事，可以读给孩子听。免费、无广告、不用注册，用浏览器打开就行。中文翻译是新做的，哪句话念起来别扭，请告诉我。

**हिन्दी** — https://luminita.publimag.ro/hi/
> मैंने सोने से पहले का एक शांत खेल बनाया है। एक नन्ही रोशनी तारों से तभी नीचे आती है जब शांति हो और कोई हिले नहीं, और रास्ते में एक असली तारामंडल जगमगा उठता है। अंत में बच्चे को पढ़कर सुनाने के लिए एक छोटी कहानी है। मुफ़्त, बिना विज्ञापन, बिना अकाउंट। अनुवाद नया है: कोई वाक्य अटपटा लगे तो ज़रूर बताएँ।

**Français** — https://luminita.publimag.ro/fr/
> J’ai fait un petit jeu calme pour le soir. Une lueur descend des étoiles seulement quand tout est silencieux et que personne ne bouge, et une vraie constellation s’allume en chemin. À la fin, il y a une courte histoire à lire à voix haute. Gratuit, sans pub, sans compte. La traduction est toute neuve : si une phrase sonne mal, dites-moi laquelle.

**Deutsch** — https://luminita.publimag.ro/de/
> Ich habe ein leises Spiel für den Abend gemacht. Ein kleines Licht kommt nur von den Sternen herab, solange es still ist und sich niemand bewegt, und unterwegs leuchtet ein echtes Sternbild auf. Am Ende gibt es eine kurze Geschichte zum Vorlesen. Kostenlos, ohne Werbung, ohne Konto. Die Übersetzung ist neu: Wenn ein Satz holpert, sagt mir bitte, welcher.

### TikTok / Reels — clip de 15 s (fără voce)

| Secunde | Imagine | Text pe ecran |
|---|---|---|
| 0–3 | cerul gol, luminița sus | „Un joc în care câștigi stând liniștit” |
| 3–9 | luminița coboară, stelele se aprind una câte una | „Fiecare stea se aprinde doar în liniște” |
| 9–12 | Ursa Mare completă, numele pe cer | „Constelații adevărate. 24 de povești.” |
| 12–15 | „Noapte bună” | „Gratuit, în browser · link în bio” |

Descriere: `Joc de seară pentru copii: luminița coboară doar când e liniște ✨ RO/EN · fără reclame`

---

## Ce **nu** e inclus (sau e parțial)

- Google Play (decis: amânat).
- Clipurile scurte animate (`media/jocul-linistii-short.mp4` și `media/the-quiet-game-short.mp4`) sunt generate; rămâne opțional un clip filmat direct pe ecranul telefonului după P2.
