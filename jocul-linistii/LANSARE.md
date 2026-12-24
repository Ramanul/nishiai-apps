# Lansare — Jocul liniștii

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
- nu spunem că jocul „ajută copilul să adoarmă” sau că e „dovedit” — nu avem dovezi;
- în grupuri, întâi citește regulile sau întreabă adminul.

### Facebook — grupuri de părinți (RO)

> Am făcut un joc mic de seară pentru copii și caut părinți care să-l încerce.
>
> Pe ecran e un cer de noapte. O luminiță coboară spre o căsuță doar cât timp copilul stă nemișcat și în liniște, iar pe drum se aprinde o constelație adevărată: Ursa Mare, Orion și altele. La final apare povestea constelației, de citit cu voce tare.
>
> Nu are reclame, nu are cont și nu trimite nimic de pe telefon. Merge direct din browser: https://ramanul.github.io/nishiai-apps/
>
> Dacă îl încercați 2–3 seri, mi-ar prinde foarte bine să-mi spuneți sincer ce a mers și ce nu.

### Grupuri de români din diaspora (RO)

> Pentru părinții care vor ca cei mici să audă mai multă română seara: am făcut un joc de culcare bilingv, română și engleză. O luminiță coboară din stele doar când copilul stă liniștit, se aprinde o constelație reală, iar la final e o poveste scurtă despre ea, în ambele limbi. Gratuit, fără reclame, direct din browser: https://ramanul.github.io/nishiai-apps/

### Reddit — r/SideProject, r/webgames (EN)

**Title:** I made a tiny bedtime web game: a light only comes down when your kid keeps still and quiet

> It's a night sky over a little house. A glowing light drifts down towards the house, but only while the phone stays still and the room stays quiet (mic loudness and motion sensor, processed entirely on the device — nothing is recorded or sent). On the way, a real constellation lights up star by star, and at the end there's a short story about it to read aloud.
>
> No account, no ads, no tracking, runs in the browser: https://ramanul.github.io/nishiai-apps/
>
> All 24 constellations and 8 sleepy animals are free. I'd love honest feedback, especially on whether the difficulty feels right on your phone.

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
