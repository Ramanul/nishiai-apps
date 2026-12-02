# Jocul liniștii — Server de coduri unice (Cloudflare Worker)

Acest folder conține serverul (**Cloudflare Worker + D1**, Faza 1 + Faza 2 integrate și live la `https://jocul-linistii-licente.andifreelancer2.workers.dev`) care emite și verifică câte un **cod unic de deblocare** pentru fiecare cumpărător al „Jocului liniștii”. Secțiunile 1–7 de mai jos rămân ca ghid de operare și re-deploy.

## Ce conține

- `wrangler.toml` — configurarea Cloudflare Worker + baza de date **Cloudflare D1** (`LICENSES_DB`) + limitare de rată (`VERIFY_RATE_LIMITER`, `CODE_FETCH_RATE_LIMITER`).
- `migrations/0001_init.sql` — tabelele `licenses` (cu constrângere `UNIQUE(session_id)` pentru idempotență atomică) și `rate_limits` (rezervă automată).
- `src/index.js` — rutele HTTP ale Worker-ului:
  - `POST /stripe-webhook` — verifică semnătura criptografică `Stripe-Signature` (`HMAC-SHA256`, fereastră 5 min), iar la `checkout.session.completed` (și `checkout.session.async_payment_succeeded`) cu `payment_status === "paid"` generează un cod unic aleatoriu criptografic de 12 caractere din alfabet fără litere/cifre confuze (fără `0, O, 1, I, L`), formatat `XXXX-XXXX-XXXX`, idempotent per sesiune.
  - `GET /cod?session_id=cs_...` — returnează codul unic al sesiunii plătite (citește din D1; dacă webhook-ul nu a ajuns încă, verifică direct prin API-ul Stripe folosind `STRIPE_SECRET_KEY` și salvează atomic același cod). Dacă sesiunea nu e plătită, răspunde `404`.
  - `POST /verifica` cu body JSON `{"code": "..."}` — răspunde `{"valid": true}` sau `{"valid": false}`, cu limitare de rată (15 încercări / 60 s per IP). **Codul vechi comun rămâne valid** (verificat prin amprenta publică SHA-256 `LEGACY_CODE_HASH`), astfel încât cumpărătorii anteriori nu își pierd accesul.
  - `GET /health` — verificare rapidă (`{"ok": true}`).
- **CORS strict:** doar originea `https://ramanul.github.io` este permisă pe `/cod` și `/verifica`.
- **Fără secrete în cod sau repo:** toate cheile secrete se setează exclusiv prin `wrangler secret put`.
- `tests/worker.test.mjs` — teste ermetice în Node.js (fără rețea, cu SQLite real în memorie).

## Rulare teste locale (ermetice, fără rețea)

```bash
cd jocul-linistii-licente
npm test
```

## Pașii de instalare și publicare (de făcut de tine când trecem pe producție)

> **Notă:** În Faza 1 **nu** se publică Worker-ul și **nu** se schimbă linkul de plată live. Urmează acești pași abia când vrei să pornești serverul de licențe.

### 1. Creează baza de date Cloudflare D1 și aplică migrarea

Rulează din folderul `jocul-linistii-licente/`:

```bash
npx wrangler login
npx wrangler d1 create jocul-linistii-licente
```

Copiază valoarea `database_id` afișată în terminal și înlocuiește `REPLACE_WITH_D1_DATABASE_ID` în `wrangler.toml`.

Apoi aplică schema SQL în baza de date D1 de producție:

```bash
npx wrangler d1 migrations apply jocul-linistii-licente --remote
```

### 2. (Opțional, recomandat) Restricționează emiterea la linkul de plată al jocului

Dacă pe contul Stripe vei vinde și alte produse în viitor, pune ID-ul Payment Link-ului (`plink_...` din Stripe Dashboard → Payment Links) în `wrangler.toml` la `STRIPE_PAYMENT_LINK_ID = "plink_..."`.

### 3. Configurează secretele în Cloudflare (NU în cod)

1. Creează în **Stripe Dashboard → Developers → API keys → Restricted keys** o cheie restrânsă (`rk_live_...`) cu permisiunea **Checkout Sessions: Read** (sau folosește `sk_live_...`, dar cheia restrânsă e mai sigură).
2. Încarcă cheia în Cloudflare (terminalul îți va cere să lipești valoarea, fără s-o salveze în fișiere):

```bash
npx wrangler secret put STRIPE_SECRET_KEY
```

### 4. Publică Worker-ul ca să obții URL-ul public

```bash
npx wrangler deploy
```

Notează URL-ul public al Worker-ului (ex. `https://jocul-linistii-licente.<subdomeniul-tau>.workers.dev`).

### 5. Configurează Webhook-ul în Stripe Dashboard

1. Intră în **Stripe Dashboard → Developers → Webhooks → Add destination / Add endpoint**.
2. La **Endpoint URL**, pune:
   `https://jocul-linistii-licente.<subdomeniul-tau>.workers.dev/stripe-webhook`
3. Selectează evenimentele:
   - `checkout.session.completed`
   - `checkout.session.async_payment_succeeded` *(pentru metode de plată cu confirmare întârziată)*
4. Salvează și copiază **Signing secret** (`whsec_...`).
5. Încarcă secretul webhook-ului în Cloudflare:

```bash
npx wrangler secret put STRIPE_WEBHOOK_SECRET
```

### 6. Verificare după deploy

```bash
curl https://jocul-linistii-licente.<subdomeniul-tau>.workers.dev/health
```

Trebuie să răspundă `{"ok":true}`. Apoi poți trimite un eveniment de test din Stripe Dashboard (Webhooks → Send test webhook → `checkout.session.completed`).

### 7. Schimbarea URL-ului de redirect în Stripe Payment Link (abía în Faza 2, DUPĂ actualizarea jocului!)

**NU modifica încă** linkul live `https://buy.stripe.com/5kQaEQ2xQdp241zbVG5J601` până când jocul (`jocul-linistii/`) nu este actualizat în Faza 2 să citească `?session_id=...`!

În Faza 2, în **Stripe Dashboard → Payment Links → After payment → Don't show confirmation page → Redirect**, adresa de întoarcere se va schimba din `#cod-<COD_VECHI>` în:

```text
https://ramanul.github.io/nishiai-apps/?session_id={CHECKOUT_SESSION_ID}
```

*(Notă: `jocul-linistii/` este publicat de GitHub Actions direct la rădăcina `https://ramanul.github.io/nishiai-apps/`. Dacă pe viitor îl muți sub `.../jocul-linistii/`, folosești acea adresă cu `?session_id={CHECKOUT_SESSION_ID}`.)*
