# Beta deschisă (din 01.01.2027)

Hotărât de Alexandru: Luminița e gratuită pentru oricine. Cine o folosește o și testează; nu mai căutăm familii și nu mai dăm coduri.

## Cum vin părerile

1. Pe ecranul de start, sub „Începe”, scrie că aplicația e beta și există butonul „Cum a fost? Spune-ne în 20 de secunde”. Nu se deschide singur și nu apare în timpul jocului.
2. Întrebări: nota 1–5 (singura obligatorie), câte seri, ce v-a încurcat, ai recomanda-o, comentariu opțional, acord separat pentru publicare.
3. Linkul `https://luminita.publimag.ro/ro/#parere` deschide direct întrebările (`/en/#parere` în engleză).

## Cum le citim

Din repo-ul privat, folderul `jocul-linistii-licente`: `node scripts/raport_beta.mjs`. Arată numărul de răspunsuri, nota medie, piedicile și comentariile, cu marcajul celor care pot fi publicate.

## Ce decidem din ele

- Aceeași piedică la cel puțin 3 răspunsuri și la cel puțin un sfert din ele: o reparăm prima.
- Răspunsurile vin de la cine a vrut să răspundă; nu arată câți au renunțat fără să spună nimic. Nu le prezentăm ca studiu.

## Ștergere

- Automat, după 12 luni (`scheduled()` din Worker).
- La cerere, după codul primit de părinte: `DELETE FROM public_feedback WHERE id='<cod>'`.
- Publicăm un comentariu doar cu `publish = 1` și după ce a fost citit.
