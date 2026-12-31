# Testul P2 — 10 familii țintă (15 coduri emise, 5 rezerve)

Scopul: înainte de reclame, aflăm de la părinți reali dacă Luminița e folosită seară de seară și dacă merge fără probleme. Aplicația e gratuită pentru toată lumea, fără reclame și fără donații (din 24.12.2026). Numitorul fixat înainte de start este **10 familii** (cele 15 coduri generate în D1 includ 5 coduri de rezervă pentru înlocuiri, raportate separat).
Nu promitem nimic despre somn: întrebăm doar cum a decurs seara.

## 1. Pregătire (o dată)

1. Creezi codurile (pornesc doar întrebările pentru părinți; aplicația e oricum gratuită):
   `cd jocul-linistii-licente` → `node scripts/coduri_testeri.mjs --count 15`
   Lista ajunge DOAR în `Documente\Luminita-testare\coduri-testeri-<data>.txt`. Nu o publica și nu o pune în repo.
2. Dai fiecărei familii un cod, cu mesajul de mai jos. Nu nota cine ce cod a primit și, după ce familia confirmă că a intrat, șterge mesajul cu codul din WhatsApp: altfel istoricul leagă numele de răspunsuri.

## 2. Ce face familia (14 seri)

- Deschide luminita.publimag.ro în Chrome sau Safari, apoi „Pentru părinți” → introduce codul.
- Seara joacă normal cu copilul. Întrebările NU apar la culcare.
- După ce copilul a adormit (dublă atingere pe ecranul negru) sau a doua zi, la „Pentru părinți” apare cardul „Testare · seara N”: 3 întrebări, sub 30 de secunde, sau „Sari peste” (care nu trimite nimic).
- După 14 seri (sau 13 zile de la prima) apare chestionarul final: ar mai folosi, ar recomanda, ce ar schimba și întrebarea opțională de acord pentru citat anonim.

## 3. Unde ajung răspunsurile

- În baza de date a Worker-ului de licențe (Cloudflare D1, tabelul `feedback`), pseudonimizat (fără nume, email sau cod): doar o amprentă scurtă a codului, un id aleator de telefon, platforma și răspunsurile.
- Dacă internetul cade, răspunsul rămâne în telefon și se poate retrimite.
- Două telefoane cu același cod = aceeași familie; aceeași seară (tăiere la prânz) se numără o dată.
- Pe iPhone, Safari și aplicația pusă pe ecranul principal nu își împart datele: în test folosiți-o dintr-un singur loc.

## 4. Cum citești rezultatele

`cd jocul-linistii-licente` → `npm run raport`
Raportul se salvează în `Documente\Luminita-testare\raport-<data>.md` și dă o decizie:

| Măsură | GO | Repară și retestează | STOP |
|---|---|---|---|
| Familii cu ≥5 seri răspunse (din 10 țintă) | ≥6 din 10 | 4–5 din 10 | <4 din 10 |
| „Ați recomanda-o altor părinți?” = Da | ≥5 din 10 | 3–4 din 10 | <3 din 10 |
| Seri cu probleme („Nu” = 1, „Parțial” = ½, din serile cu răspuns) | <15% | 15–30% | >30% |

Întrebare opțională de acord pentru pagina `/despre` (separat, pe WhatsApp sau email, cu dovadă scrisă): *„Putem cita anonim o frază din răspunsul tău (ex. «părinte, copil de 5 ani»)? Da / Nu”*. Nu publicăm niciun citat fără un „Da” explicit.

Serile neterminate apar separat („abandon”): copilul poate adormi înainte de final, deci nu intră în decizie.
Decizia: GO doar dacă toate trei sunt GO; STOP dacă oricare e STOP; altfel „repară și retestează”.
Textele scrise de părinți („ce a mers prost”, „ce ați schimba”) apar întregi în raport: de acolo vin reparațiile. Dacă vreun text conține nume, vârstă sau detalii de sănătate, șterge-l (politica promite asta): `UPDATE feedback SET answers=json_set(answers,'$.problem','') WHERE tester='<amprenta>' AND night=<n>`.

## 5. Unde se vede că a fost testat

Doar după un GO: pe pagină și în postări se scrie exact ce arată raportul, de exemplu „Testat timp de 2 săptămâni de N familii; M l-ar recomanda.”
Fără cifre inventate, fără „ajută copilul să doarmă”. Raportul salvat e dovada.

## 6. La final: ștergerea răspunsurilor (obligatoriu)

Politica de confidențialitate promite ștergerea la încheierea testului, cel mult la 6 luni de la început. După ce ai salvat raportul:
`cd jocul-linistii-licente` → `npx wrangler d1 execute jocul-linistii-licente --remote --command "DELETE FROM feedback"`
Dacă o familie cere ștergerea mai devreme: amprenta codului ei e în lista de coduri (coloana din dreapta) → `DELETE FROM feedback WHERE tester='<amprenta>'`.

## Mesaj de invitație (WhatsApp)

> Bună! Fac o aplicație de seară pentru copii, „Luminița adoarme”: 1–3 minute liniștite înainte de culcare, fără reclame și fără cont. Caut 15 familii care să-l folosească 2 săptămâni și să-mi spună sincer cum a fost.
>
> Aplicația e gratuită pentru toată lumea: 24 de constelații și 8 animale care dorm, cu poveștile lor.
> Ce te rog: după fiecare seară, la „Pentru părinți” apar 3 întrebări scurte (sub 30 de secunde, poți și sări peste). La final, încă 4 întrebări.
>
> Cum începi:
> 1. Deschide https://luminita.publimag.ro/ în Chrome sau Safari (nu din Facebook/Instagram).
> 2. Jos, la „Pentru părinți”, introdu codul tău: ____-____-____
> 3. Seara, joacă normal cu copilul. Întrebările apar abia după ce adoarme sau a doua zi.
>
> Răspunsurile nu au nume: nu cer nume, email, vârsta sau date despre sănătatea copilului, te rog să nu le scrii nici tu. Poți renunța oricând, fără nicio explicație. Răspunsurile se șterg la finalul testului; detalii: https://luminita.publimag.ro/confidentialitate.html
> Mulțumesc mult!
