# Kit complet de lansare și distribuire — Celelalte 5 aplicații publice + blocaje de creștere

Acest ghid conține **19 canale noi verificate live** (`distribuire-alte-aplicatii.json`) pentru toate cele 5 produse publice care aveau **0 canale** în jurnal (`workflow-tree: 10`, `sixteen-lamps: 4`, `software-factory: 2`, `app-factory: 2`, `contract-desk: 1`), plus **textele gata de copy-paste** pentru comunitățile care aduc trafic real (`Show HN`, `r/ClaudeAI`, `Product Hunt`, `r/webgames`, `r/synthesizers`, PR-uri `awesome-claude-code` și grupuri de părinți RO/diaspora).

---

## 1. Workflow Tree 1.2.1 (MIT · Windows/Linux/macOS + Web demo)
- Repo: `https://github.com/Ramanul/workflow-tree`
- Site EN: `https://ramanul.github.io/workflow-tree/`
- Site RO: `https://ramanul.github.io/workflow-tree/ro.html`
- Demo live fără instalare: `https://ramanul.github.io/workflow-tree/demo/`

### Show HN (cont personal HN)
- **Title:** `Show HN: Workflow Tree – see which Claude Code session is working or waiting for you`
- **Text:**
  > I run several Claude Code and agent sessions in parallel and kept losing track of which one was actually running vs. blocked waiting for my answer.
  >
  > I built Workflow Tree (free, MIT, Windows/Linux/macOS) to show every active session as a clear live tree on screen — working, waiting, or done. No cloud, no telemetry, local-only.
  >
  > Try it in the browser without installing: https://ramanul.github.io/workflow-tree/demo/
  > Source & v1.2.1 downloads: https://github.com/Ramanul/workflow-tree
  >
  > Happy to hear feedback on multi-agent workflows and what views would help most.

### Reddit `r/ClaudeAI`
- **Title:** `I made a tiny free desktop visualizer to see which Claude Code session is waiting on me`
- **Body:** Același text concis ca la Show HN, cu întrebare deschisă despre câte sesiuni rulează simultan alți utilizatori.

### Product Hunt
- **Tagline:** `See at a glance which AI coding session is working or waiting`
- **Tags:** `Developer Tools`, `Open Source`, `Artificial Intelligence`, `Productivity`
- **Description:** `Workflow Tree shows all your live Claude Code / AI assistant conversations in one calm visual tree. Free, MIT-licensed, runs locally on Windows, Linux, and macOS — with a zero-install browser demo.`

### Snippet PR pentru `awesome-claude-code` / `awesome-agents` / `awesome-ai-agents`
```markdown
- [Workflow Tree](https://github.com/Ramanul/workflow-tree) - Free, MIT-licensed desktop visualizer (Windows/Linux/macOS, [live demo](https://ramanul.github.io/workflow-tree/demo/)) showing which Claude Code and AI agent sessions are running or waiting for input.
```

---

## 2. Sixteen Lamps (Gratuit · Web drum machine pe itch.io)
- Live: `https://ramanul.itch.io/sixteen-lamps`

### Reddit `r/synthesizers` (și newsletter Web Audio Weekly)
- **Title:** `Sixteen Lamps – a free vintage-style browser drum machine I built (zero signup, no ads)`
- **Body:**
  > I put together a small vintage-inspired 16-step groovebox that runs straight in the browser: light a lamp, hear a beat. No login, no install, no ads.
  >
  > Play it here: https://ramanul.itch.io/sixteen-lamps
  >
  > Feedback on groove feel, sound design, and mobile usability is very welcome!

### Snippet PR pentru `awesome-webaudio` / `awesome-music`
```markdown
- [Sixteen Lamps](https://ramanul.itch.io/sixteen-lamps) - Free vintage-style 16-step browser drum machine with instant zero-install playback.
```

---

## 3. software-factory (GPL-3.0 · GitHub)
- Repo: `https://github.com/Ramanul/software-factory`
- Notă: `README.md` în engleză (+ `README.ro.md` păstrat) este pregătit pe ramura locală `agy/readme-en`.

### Snippet PR pentru `awesome-claude-agents` / `awesome-llm-apps`
```markdown
- [software-factory](https://github.com/Ramanul/software-factory) - GPL-3.0 Claude Code factory that turns issues into specs, tested code, reviews, and PRs with guardrails, Windows fixes, and human-only merges.
```

---

## 4. App Factory (MIT · Catalog offline-first)
- Catalog live: `https://ramanul.github.io/app-factory-produse/`
- Repo: `https://github.com/Ramanul/app-factory-produse`
- Notă: licența `MIT` și curățarea footer-ului intern sunt pregătite pe ramura locală `agy/mit-and-clean-footer`.

### Snippet PR pentru `awesome-pwa` / `offline-first`
```markdown
- [App Factory](https://ramanul.github.io/app-factory-produse/) - MIT-licensed catalog of small local-first browser micro-apps across 6 categories that work offline with zero accounts and zero ads.
```

---

## 5. Contract Desk (RO) (MIT · GitHub)
- Repo: `https://github.com/Ramanul/contract-desk-ro`
- Notă: licența `MIT` este pregătită pe ramura locală `agy/add-mit-license`.

### Snippet PR pentru `awesome-legal-data`
```markdown
- [Contract Desk (RO)](https://github.com/Ramanul/contract-desk-ro) - MIT-licensed deterministic Romanian B2B contract reviewer (13 fixed rules, exact text quotes, redaction, `.docx`/`.xlsx`/`.json` output).
```

---

## 6. Postări umane pentru Luminița (rezervat pentru conturile tale — zero reclame)

### Reddit `r/webgames`
- **Title:** `Glimmer – a tiny ad-free bedtime web app: a light comes down only when your kid stays still and quiet`
- **Body:** folosește textul pregătit din `jocul-linistii/LANSARE.md` cu linkul `https://luminita.publimag.ro/en/` (specifică explicit: fără cookie-uri, fără cont, fără reclame; folosim doar statistici anonime agregate de vizitare, fără date personale; 8 limbi, procesare audio/mișcare doar pe dispozitiv).

### Facebook — grupuri părinți RO / diaspora
- Link: `https://luminita.publimag.ro/ro/`
- Text: folosește varianta RO din `jocul-linistii/LANSARE.md` (menționează gratuit, fără reclame, merge din browser și offline, 24 constelații + 8 animale).

---

## 7. Checklist blocaje de adopție (situația la 30.12.2026)

| Produs | Blocaj identificat | Stare |
|---|---|---|
| `publimag.ro` (556 vizite/lună) | Arăta Luminița la 3,99 € pe linkul vechi și lipseau celelalte 5 aplicații gratuite | **Reparat local** pe ramura `agy/publimag-free-apps` (așteaptă push/deploy de Claude) |
| `Contract Desk (RO)` | Lipsea fișierul `LICENSE` pe GitHub | **Reparat local** (`MIT`) pe ramura `agy/add-mit-license` |
| `App Factory` | Lipsea `LICENSE` și footer-ul afișa instrucțiuni interne (`COADA.md`, `catalog.json`) | **Reparat local** (`MIT` + footer curat) pe ramura `agy/mit-and-clean-footer` |
| `software-factory` | `README.md` era doar în română | **Reparat local** (`README.md` EN + `README.ro.md`) pe ramura `agy/readme-en` |
| `TrueColumns` | Nepublicat (0 descărcări posibile) | **Așteaptă conturile gratuite** ale lui Alexandru: Microsoft Edge Add-ons & Firefox AMO |
| Comunități personale (`Show HN`, `Reddit`, `Product Hunt`, `Facebook`) | Nu se pot posta fără contul personal | **Kituri pregătite mai sus**, gata de copy-paste (~10 minute total) |
