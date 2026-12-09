# Piano di Progetto — ALLinONE (Modulo Palestra & Suite Personale)

## 1. Panoramica e Obiettivi

**ALLinONE** è un'applicazione personale modulare, **offline-first**, progettata per raccogliere più strumenti quotidiani in un'unica suite.  
Il primo dominio applicativo è la **gestione della palestra e delle misurazioni corporee** (schede di allenamento, tracciamento giornaliero su calendario annuale, integrazione Bluetooth Low Energy con bilancia Redmi), con una struttura già predisposta per crescere nel tempo aggiungendo nuovi moduli (a partire dall'**agenda**) e supportando in futuro la **sincronizzazione con un home server** e un eventuale **bridge nativo mobile**.

### Principi architetturali
- **Separazione netta dei livelli**: UI/app in JavaScript separata dal motore di calcolo/parsing binario in **Rust** compilato in WebAssembly (`wasm-core/`) e dai file statici serviti (`public/`).
- **Offline-first**: tutti i dati vivono localmente sul dispositivo (IndexedDB o SQLite via plugin/Wasm) con funzionamento completo anche senza connessione.
- **Pronto per backup e sync futura**: ogni record adotta ID univoci (`id`) e timestamp (`updated_at`, `deleted_at`) per evitare duplicati e conflitti silenziosi in fase di esportazione/ripristino o sincronizzazione verso home server.
- **Modularità per domini**: ogni area funzionale (`gym/`, `agenda/`, ecc.) è isolata per poter aggiornare l'interfaccia o aggiungere nuovi moduli senza impattare quelli esistenti.

---

## 2. Struttura delle Cartelle

```text
palestra-suite/
├── README.md
├── .gitignore
├── package.json
├── wasm-core/              # Crate Rust compilato in WebAssembly
│   ├── Cargo.toml          # Dipendenze e configurazione crate (cdylib)
│   └── src/
│       └── lib.rs          # Funzioni di calcolo / parsing byte (esposte via wasm-bindgen)
├── src/                    # Applicazione JavaScript (offline-first)
│   ├── main.js             # Entry point e inizializzazione app
│   ├── db/                 # Persistenza locale, backup/restore, sync futura
│   │   ├── db.js
│   │   ├── schema.js
│   │   └── backup.js
│   ├── ble/                # Comunicazione Bluetooth e decodifica bilancia
│   │   ├── bleClient.js
│   │   └── scaleParser.js
│   ├── modules/            # Domini separati (crescono nel tempo)
│   │   ├── gym/
│   │   │   ├── gymStore.js
│   │   │   ├── gymCalc.js
│   │   │   └── gymView.js
│   │   └── agenda/
│   │       └── agendaStore.js
│   └── ui/                 # Componenti grafici comuni e navigazione
│       ├── router.js
│       └── components.js
└── public/                 # File statici e output Wasm
    ├── index.html
    ├── styles.css
    └── wasm/               # Qui finisce il .wasm compilato
```

---

## 3. Responsabilità di Cartelle e File

### `wasm-core/` (Rust → WebAssembly)
Contiene tutta la logica matematica o binaria isolata, scritta in **Rust**:
- Decodifica dei byte ricevuti dalla bilancia Redmi.
- Formule per la composizione corporea.
- Calcoli di allenamento (es. stime 1RM, volumi).
- **Vincolo architetturale**: non tocca né il DOM né il database. Il crate Rust viene compilato verso WebAssembly (es. tramite `wasm-pack` con target `web` o target `wasm32-unknown-unknown`) e gli artefatti (`.wasm` + glue JS) vengono generati/copiati in `public/wasm/`.
- **Testabilità**: la logica pura in `src/lib.rs` può essere verificata direttamente in locale con `cargo test`.

### `src/main.js`
Entry point dell'applicazione:
- Avvia il database locale.
- Carica e inizializza il modulo WebAssembly.
- Registra il router / la navigazione.
- Monta la vista iniziale.

### `src/db/`
Livello di persistenza locale e portabilità dei dati:
- **`schema.js`**: definizione di tabelle/store e versioni di schema (fondamentale per gestire migrazioni future senza perdita di dati).
- **`db.js`**: operazioni CRUD locali (lettura e scrittura completamente offline).
- **`backup.js`**: esportazione completa in formato JSON / SQLite e importazione/ripristino.

### `src/ble/`
Livello di comunicazione con i dispositivi Bluetooth:
- **`bleClient.js`**: gestione connessione e lettura Bluetooth (progettato in modo da poter incapsulare in futuro un bridge nativo mobile).
- **`scaleParser.js`**: prepara i byte grezzi ricevuti dalla bilancia e richiama il decoder (anche tramite `wasm-core`) per ottenere peso e parametri di composizione corporea.

### `src/modules/gym/`
Dominio dedicato alla palestra (schede, calendario annuale `YYYY-MM-DD`, esercizi, serie):
- **`gymStore.js`**: gestione e accesso ai dati del modulo palestra.
- **`gymCalc.js`**: logica di dominio per gli allenamenti.
- **`gymView.js`**: interfaccia utente specifica del modulo.
- La separazione tra Store, Calc e View permette di rifare la UI o aggiungere nuovi moduli (come `agenda/`) senza sporcare la logica palestra.

### `src/modules/agenda/`
Spazio predisposto fin dall'inizio per il futuro modulo agenda (`agendaStore.js`), a garanzia di un'architettura multi-modulo pulita.

### `src/ui/`
Componenti condivisi dell'interfaccia:
- **`router.js`**: gestione delle schermate e navigazione tra moduli/schede.
- **`components.js`**: widget grafici riutilizzabili trasversalmente.

### `public/`
Risorse statiche servite dall'app:
- `index.html`, `styles.css` e i file `.wasm` compilati dentro `public/wasm/`.

---

## 4. Struttura dei Dati (Offline, Backup e Sync Futura)

Ogni record utilizza un identificativo univoco (`id`) e i campi temporali `updated_at` e `deleted_at` (soft-delete) per supportare lavoro offline immediato, backup consistenti e futura sincronizzazione bidirezionale con home server senza duplicati o conflitti silenziosi.

### Entità principali (Modulo Gym + Misurazioni Corporee)

1. **`workout_templates`** *(Schede di allenamento)*
   - `id`
   - `name`
   - `notes`
   - `created_at`
   - `updated_at`
   - `deleted_at`
   - `exercises`: lista ordinata di `{ exercise_id, target_sets, target_reps_min, target_reps_max, rest_sec }`

2. **`workout_sessions`** *(Sessioni svolte nei giorni dell'anno)*
   - `id`
   - `date` (`"YYYY-MM-DD"`)
   - `template_id` *(opzionale)*
   - `title`
   - `notes`
   - `updated_at`
   - `deleted_at`

3. **`exercise_logs`** *(Esercizi svolti in una sessione)*
   - `id`
   - `session_id`
   - `exercise_name`
   - `order_index`
   - `notes`
   - `updated_at`
   - `deleted_at`

4. **`set_entries`** *(Singole serie)*
   - `id`
   - `exercise_log_id`
   - `set_number`
   - `weight_kg`
   - `reps`
   - `rpe` *(opzionale)*
   - `completed` (`true` / `false`)
   - `updated_at`
   - `deleted_at`

5. **`body_measurements`** *(Peso e composizione corporea da bilancia Redmi o inserimento manuale)*
   - `id`
   - `measured_at` *(timestamp ISO)*
   - `date` (`"YYYY-MM-DD"`)
   - `weight_kg`
   - `body_fat_pct`
   - `muscle_mass_kg`
   - `water_pct`
   - `visceral_fat`
   - `source` (`"redmi_ble"` | `"manual"`)
   - `updated_at`
   - `deleted_at`

### Strategia di indicizzazione locale
- In IndexedDB (o SQLite via plugin/Wasm), salvare **una riga per `set_entry`** e **una riga per `workout_session`** indicizzata per `date` (`"YYYY-MM-DD"`).
- Questo rende immediate sia la consultazione storica puntuale (es. *"cosa ho allenato il 14 marzo"*) sia il confronto rapido di una serie rispetto alla settimana precedente.

---

## 5. Roadmap di Sviluppo Suggerita

### Fase 1 — Fondamenta del progetto e persistenza offline
1. Creare l'albero delle directory (`wasm-core/`, `src/`, `public/`) e inizializzare `package.json` e `.gitignore`.
2. Definire in `src/db/schema.js` gli store/tabelle (`workout_templates`, `workout_sessions`, `exercise_logs`, `set_entries`, `body_measurements`), gli indici (incluso `date` su `workout_sessions` e `body_measurements`) e la versione dello schema.
3. Implementare in `src/db/db.js` le operazioni CRUD offline con gestione automatica di `id`, `updated_at` e soft-delete (`deleted_at`).
4. Implementare in `src/db/backup.js` export e import completo in JSON (e predisposizione SQLite).

### Fase 2 — Core Rust & WebAssembly (`wasm-core/`)
1. Configurare il crate Rust in `wasm-core/` (`Cargo.toml` con `crate-type = ["cdylib", "rlib"]`, `wasm-bindgen` e `src/lib.rs`) e lo script di build (es. `wasm-pack build --target web --out-dir ../public/wasm`) per generare gli artefatti in `public/wasm/`.
2. Implementare e testare in isolamento con `cargo test`:
   - Calcoli di allenamento (stima 1RM, volume per esercizio/sessione).
   - Parsing binario dei pacchetti BLE della bilancia Redmi e formule di composizione corporea.
3. Collegare l'inizializzazione del modulo `.wasm` in `src/main.js`.

### Fase 3 — UI Base & Modulo Palestra (`gym/`)
1. Realizzare `src/ui/router.js` e `src/ui/components.js` per navigazione e componenti riutilizzabili.
2. Implementare `gymStore.js`, `gymCalc.js` e `gymView.js`:
   - Gestione schede (`workout_templates`).
   - Calendario annuale (`YYYY-MM-DD`) e registrazione sessioni/esercizi/serie (`workout_sessions`, `exercise_logs`, `set_entries`).
   - Storico e confronto immediato con la sessione/settimana precedente.

### Fase 4 — Integrazione Bilancia Redmi BLE (`ble/`)
1. Implementare `src/ble/bleClient.js` per la connessione e lettura dei pacchetti dalla bilancia.
2. Collegare `src/ble/scaleParser.js` al decoder in `wasm-core` e salvare le rilevazioni in `body_measurements` con `source: "redmi_ble"` (mantenendo il fallback `source: "manual"`).
3. Aggiungere la vista delle misurazioni corporee e del trend temporale nel modulo utente.

### Fase 5 — Espansione Suite (`agenda/`) & Sync Home Server
1. Sviluppare il modulo `src/modules/agenda/` sfruttando il router e il DB condiviso.
2. Aggiungere un adattatore di sincronizzazione basato su `updated_at` e `deleted_at` per allineare il database locale con un home server.
3. Incapsulare eventualmente `bleClient.js` in un bridge nativo mobile per l'uso su smartphone oltre al browser.
