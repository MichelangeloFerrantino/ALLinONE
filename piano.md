# Piano di Progetto — ALLinONE (Modulo Palestra & Suite Personale)

## 1. Panoramica e Obiettivi

**ALLinONE** è un'applicazione personale modulare, **offline-first**, progettata per raccogliere più strumenti quotidiani in un'unica suite scritta interamente in **JavaScript**.  
Il primo dominio applicativo è la **gestione della palestra** (schede di allenamento, rubrica esercizi, tracciamento giornaliero su calendario annuale), affiancato in seguito dal modulo **agenda**, dalla **sincronizzazione con un home server** e, come fase finale dedicata, dall'**integrazione Bluetooth Low Energy (BLE) con la bilancia Redmi** per le misurazioni corporee.

### Principi architetturali
- **Stack 100% JavaScript (ES Modules)**: interfaccia, logica di dominio, persistenza, calcoli di allenamento e decodifica BLE vivono tutti in JS senza compilazioni esterne o runtime aggiuntivi.
- **Separazione netta dei livelli**: persistenza (`src/db/`), stato/query di dominio (`*Store.js`), calcoli puri (`*Calc.js`), interfaccia (`*View.js`, `src/ui/`) e comunicazione hardware (`src/ble/`) restano moduli indipendenti.
- **Offline-first**: tutti i dati vivono localmente sul dispositivo in SQLite (`allinone.sqlite` via `node:sqlite`) con funzionamento completo anche senza connessione.
- **Pronto per backup e sync futura**: backup completi in JSON e SQLite già predisposti; i record sincronizzabili adottano ID univoci (`id`) e timestamp (`updated_at`, `deleted_at`) per evitare duplicati e conflitti silenziosi.
- **Modularità per domini**: ogni area funzionale (`gym/`, `agenda/`, ecc.) è isolata per poter aggiornare la UI o aggiungere nuovi moduli senza impattare quelli esistenti.

---

## 2. Struttura delle Cartelle

```text
ALLinONE/
├── README.md
├── .gitignore
├── package.json
├── allinone.sqlite           # Database SQLite locale
├── piano.md
├── src/                      # Applicazione JavaScript (offline-first)
│   ├── main.js               # Entry point e inizializzazione app
│   ├── db/                   # Persistenza locale, schema, backup/restore
│   │   ├── db.js
│   │   ├── schema.js
│   │   └── backup.js
│   ├── modules/              # Domini applicativi separati
│   │   ├── gym/
│   │   │   ├── gymStore.js   # CRUD e query SQLite per palestra e misurazioni
│   │   │   ├── gymCalc.js    # Calcoli puri sugli allenamenti (1RM, volumi, confronti)
│   │   │   └── gymView.js    # Schermate UI del modulo palestra (e vista pesate finale)
│   │   └── agenda/
│   │       └── agendaStore.js
│   ├── ui/                   # Componenti grafici comuni e navigazione
│   │   ├── router.js
│   │   └── components.js
│   └── ble/                  # (Fase finale) Comunicazione Bluetooth e decodifica bilancia Redmi
│       ├── bleClient.js
│       └── scaleParser.js
└── public/                   # File statici dell'interfaccia
    ├── index.html
    └── styles.css
```

---

## 3. Responsabilità di Cartelle e File

### `src/main.js`
Entry point dell'applicazione:
- Inizializza la connessione al database locale e verifica/applica lo schema.
- Registra le rotte dei moduli nel router.
- Monta l'interfaccia e la vista iniziale.

### `src/db/`
Livello di persistenza locale e portabilità dei dati:
- **`db.js`** *(già implementato)*: apertura/riuso (`getDb`) e chiusura (`closeDb`) della connessione SQLite locale su `allinone.sqlite`.
- **`schema.js`**: definizione idempotente delle tabelle, degli indici e della versione dello schema per gestire migrazioni future senza perdita di dati.
- **`backup.js`** *(già implementato)*: export/import completo in JSON (`replace` e `merge`) e snapshot/ripristino diretto del file `.sqlite`.

### `src/modules/gym/`
Dominio dedicato alla palestra (schede, calendario annuale `YYYY-MM-DD`, esercizi):
- **`gymStore.js`** *(CRUD base già implementate)*: accesso e manipolazione dei dati su SQLite per `workout_templates`, `workout_sessions`, `exercise_logs` e `body_measurements`.
- **`gymCalc.js`**: funzioni pure in JavaScript per i calcoli di allenamento (stima 1RM, volume/tonnellaggio, confronto con sedute precedenti, statistiche annuali). Non tocca né DOM né DB.
- **`gymView.js`**: interfaccia utente del modulo palestra (gestione schede, rubrica esercizi, calendario annuale, editor sessione giornaliera e pannello backup).

### `src/modules/agenda/`
Modulo dedicato ad appuntamenti, impegni e promemoria personali (`agendaStore.js` + eventuale vista dedicata), costruito sopra lo stesso DB e router.

### `src/ui/`
Componenti condivisi dell'interfaccia:
- **`router.js`**: gestione delle schermate e navigazione tra moduli e viste.
- **`components.js`**: widget grafici riutilizzabili (card, modali, conferme, calendario, toast).

### `src/ble/` *(da sviluppare per ultimo)*
Livello isolato per l'integrazione della bilancia Redmi:
- **`bleClient.js`**: gestione connessione Bluetooth Low Energy e sottoscrizione alle notifiche dei pacchetti (predisposto per incapsulare in futuro un eventuale bridge nativo mobile).
- **`scaleParser.js`**: decodifica in JavaScript dei byte grezzi (`Uint8Array`) ricevuti dalla bilancia e calcolo delle metriche di composizione corporea.

### `public/`
Risorse statiche servite dall'app:
- `index.html` e `styles.css`.

---

## 4. Struttura dei Dati (Offline, Backup e Sync)

Il database SQLite (`allinone.sqlite`) contiene attualmente 4 tabelle principali:

1. **`workout_templates`** *(Schede di allenamento)*
   - `id` (`TEXT PRIMARY KEY`)
   - `name` (`TEXT NOT NULL`)
   - `exercises` (`TEXT` JSON): lista ordinata di esercizi `{ id_execise, exercise_name, weight, n_order, set, res }`

2. **`workout_sessions`** *(Sessioni svolte nei giorni dell'anno)*
   - `id` (`TEXT PRIMARY KEY`)
   - `date` (`TEXT NOT NULL`, formato `"YYYY-MM-DD"`)
   - `workout_templates` (`TEXT` JSON): snapshot della scheda eseguita `{ id_template, name_template, exercises }`

3. **`exercise_logs`** *(Rubrica esercizi con peso di riferimento salvato)*
   - `id` (`TEXT PRIMARY KEY`)
   - `exercise_name` (`TEXT NOT NULL`)
   - `weight` (`REAL NOT NULL`)

4. **`body_measurements`** *(Misurazioni corporee da bilancia Redmi o inserimento manuale — usata nella fase finale)*
   - `id` (`TEXT PRIMARY KEY`)
   - `measured_at` (`TEXT NOT NULL`, timestamp ISO)
   - `date` (`TEXT NOT NULL`, `"YYYY-MM-DD"`)
   - `weight_kg` (`REAL NOT NULL`)
   - `body_fat_pct` (`REAL`)
   - `muscle_mass_kg` (`REAL`)
   - `water_pct` (`REAL`)
   - `visceral_fat` (`REAL`)
   - `source` (`"redmi_ble"` | `"manual"`)
   - `updated_at` (`TEXT NOT NULL`)
   - `deleted_at` (`TEXT`, soft-delete)

### Strategia di indicizzazione locale
- Indici già presenti su `workout_sessions(date)` e su `body_measurements(date, measured_at, updated_at)`.
- Questo rende immediate la consultazione del calendario annuale, il recupero della sessione di un giorno specifico e il confronto rapido con le sessioni precedenti.

---

## 5. Roadmap di Sviluppo (Funzioni per Fase)

> Le fasi sono ordinate per costruire prima l'app palestra completa e funzionante, poi l'espansione della suite, e lasciare **in un unico blocco finale tutto ciò che riguarda la bilancia**.

### Fase 1 — Completamento Persistenza e Query Palestra (`src/db/`, `src/modules/gym/gymStore.js`)

**Già implementato nel codice:**
- `src/db/db.js`: `getDb(dbPath)`, `closeDb()`.
- `src/db/backup.js`: `exportJsonBackup`, `exportJsonToFile`, `importJsonBackup`, `importJsonFromFile`, `getSqliteBackupInfo`, `exportSqliteBackup`, `importSqliteBackup`.
- `src/modules/gym/gymStore.js`: CRUD base (`get_*`, `create_*`, `update_*`, `delete_*`) per tutte e 4 le tabelle.

**Funzioni ancora da sviluppare:**
1. **`src/db/schema.js`**
   - `initSchema(db)` → esegue `CREATE TABLE IF NOT EXISTS` e `CREATE INDEX IF NOT EXISTS` per tutte le tabelle, così anche un DB nuovo o vuoto viene inizializzato automaticamente.
2. **`src/modules/gym/gymStore.js` (funzioni di lista e ricerca per la UI)**
   - `list_workout_templates()` → restituisce tutte le schede ordinate per `name`.
   - `list_exercise_logs()` → restituisce tutti gli esercizi salvati ordinati per `exercise_name`.
   - `list_workout_sessions_by_date(date)` → restituisce le sessioni di un giorno (`"YYYY-MM-DD"`).
   - `list_workout_sessions_by_range(fromDate, toDate)` → restituisce tutte le sessioni in un intervallo (es. intero mese o intero anno per colorare il calendario).
---

### Fase 2 — Logica di Dominio Palestra in JS (`src/modules/gym/gymCalc.js`)

Tutte funzioni pure (ricevono oggetti/numeri e restituiscono risultati, senza accesso a DB o DOM):
1. `estimateOneRepMax(weight, reps)` → stima il massimale (es. formula Epley/Brzycki) gestendo il caso `reps <= 1` o valori nulli.
2. `calculateExerciseVolume(exercise)` → calcola il volume dell'esercizio (`weight * set * reps`, gestendo il formato adottato negli esercizi).
3. `calculateSessionVolume(session)` → somma i volumi di tutti gli esercizi di una `workout_session`.
4. `compareSessions(currentSession, previousSession)` → confronta esercizio per esercizio (peso, serie, volume) e restituisce i delta (`+2.5 kg`, `=`, ecc.) rispetto alla seduta precedente.
5. `buildSessionFromTemplate(template, date)` → crea l'oggetto pronto per `create_workout_session` copiando lo snapshot della scheda nella data indicata.
6. `getYearlyWorkoutStats(sessions, year)` → calcola il riepilogo annuale (totale allenamenti, giorni attivi, volume totale, esercizi più frequenti).

---

### Fase 3 — Shell Applicativa, Router e Componenti UI (`public/`, `src/ui/`, `src/main.js`)

1. **`public/index.html` & `public/styles.css`**
   - Struttura HTML base con barra di navigazione principale (`Palestra`, `Agenda`, `Backup`, e in futuro `Bilancia`) e contenitore principale dell'app.
   - Stili responsive per calendario annuale, card delle schede, form esercizi e modali.
2. **`src/ui/router.js`**
   - `registerRoute(path, renderFn)` → associa un percorso/tab a una funzione di rendering.
   - `navigate(path, params)` → cambia vista attiva, aggiorna stato/hash URL e invoca il render del modulo corrispondente.
   - `initRouter(defaultRoute)` → ascolta i cambi di navigazione e monta la rotta iniziale.
3. **`src/ui/components.js`**
   - `renderCard({ title, subtitle, content, actions })` → card riutilizzabile.
   - `renderModal({ title, body, onClose })` → finestra modale generica.
   - `renderConfirmDialog({ message, onConfirm })` → conferma per eliminazioni/ripristini.
   - `renderCalendarGrid({ year, highlightedDates, onSelectDate })` → griglia calendario annuale/mensile per selezionare qualsiasi giorno `YYYY-MM-DD`.
   - `showToast(message, type)` → notifica temporanea di salvataggio o errore.
4. **`src/main.js`**
   - `bootstrapApp()` → chiama `getDb()` + `initSchema(db)`, registra le rotte dei moduli nel router e lancia `initRouter('/gym')`.

---

### Fase 4 — Interfaccia Modulo Palestra (`src/modules/gym/gymView.js`)

Tutte le schermate operative della palestra collegate a `gymStore.js`, `gymCalc.js` e `backup.js`:
1. `renderGymHome(container)` → vista principale palestra con accesso rapido a: allenamento di oggi, calendario annuale, schede, rubrica esercizi e backup.
2. `renderTemplatesManager(container)` → lista delle schede (`workout_templates`) + form per creare, modificare, duplicare, riordinare gli esercizi ed eliminare una scheda.
3. `renderExercisesCatalog(container)` → gestione di `exercise_logs` (aggiunta esercizio, aggiornamento rapido del peso di riferimento, ricerca per nome).
4. `renderAnnualCalendar(container, year)` → visualizzazione annuale dei giorni allenati tramite `renderCalendarGrid`, con riepilogo da `getYearlyWorkoutStats` e click sul giorno.
5. `renderDaySessionEditor(container, date)` → schermata del singolo giorno:
   - Scelta di una scheda da avviare (`buildSessionFromTemplate`) oppure modifica di una seduta già salvata.
   - Aggiornamento rapido di pesi/serie/recupero con salvataggio su `workout_sessions` (e opzione per aggiornare il peso di riferimento in `exercise_logs`).
   - Visualizzazione inline dei delta rispetto all'ultima seduta (`compareSessions`).
6. `renderBackupPanel(container)` → pulsanti UI per esportare/importare JSON (`exportJsonToFile`, `importJsonFromFile` con scelta `replace` o `merge`) e backup SQLite (`exportSqliteBackup`, `importSqliteBackup`).

---

### Fase 5 — Espansione Suite: Modulo Agenda (`src/modules/agenda/`) & Sync Home Server

1. **Modulo Agenda (`src/modules/agenda/agendaStore.js` + `agendaView.js`)**
   - Definizione tabella `agenda_items` in `schema.js` (`id`, `title`, `date`, `time`, `notes`, `done`, `updated_at`, `deleted_at`).
   - Funzioni CRUD/query in `agendaStore.js`: `create_agenda_item`, `get_agenda_item`, `list_agenda_items_by_date`, `list_agenda_items_by_range`, `update_agenda_item`, `delete_agenda_item` (con soft-delete).
   - Vista `renderAgendaView(container)` registrata nel router condiviso.
2. **Sincronizzazione con Home Server (`src/db/sync.js`)**
   - `getPendingChanges(sinceTimestamp)` → estrae i record modificati o soft-deleted dopo l'ultima sync.
   - `applyRemoteChanges(payload)` → applica sul DB locale gli aggiornamenti remoti risolvendo i conflitti tramite `updated_at` e `deleted_at`.
   - `syncWithHomeServer(serverUrl)` → coordina push/pull verso l'home server salvando il timestamp dell'ultima sincronizzazione riuscita.

---

### Fase 6 — Bilancia Redmi BLE e Misurazioni Corporee *(tutto riunito qui — da fare per ultimo)*

Questa fase raccoglie **tutto ciò che riguarda la bilancia**: comunicazione Bluetooth, decodifica binaria in JS, calcolo della composizione corporea, query di storico/trend e interfaccia utente dedicata.

1. **Connessione Bluetooth (`src/ble/bleClient.js`)**
   - `isBleSupported()` → verifica la disponibilità di Web Bluetooth (o di un eventuale bridge nativo mobile).
   - `connectScale()` → avvia la scansione del dispositivo Redmi e apre la connessione GATT.
   - `subscribeWeightNotifications(onPacket)` → si iscrive alla caratteristica GATT e inoltra ogni pacchetto grezzo (`Uint8Array`) alla callback.
   - `disconnectScale()` → interrompe le notifiche e chiude la connessione in modo pulito.
   - *(Estensione futura)* Adattatore opzionale per incapsulare un bridge nativo mobile dietro le stesse 4 funzioni senza cambiare il resto dell'app.

2. **Decodifica Pacchetti e Formule Corporee in JS (`src/ble/scaleParser.js`)**
   - `parseScalePacket(bytes)` → analizza i byte grezzi (`Uint8Array`) della bilancia Redmi estraendo: peso (`weight_kg`), stato di stabilizzazione della misura, eventuale impedenza bioelettrica e flag unità.
   - `calculateBodyComposition({ weightKg, impedance, heightCm, age, sex })` → calcola in JavaScript puro `body_fat_pct`, `muscle_mass_kg`, `water_pct` e `visceral_fat` a partire da peso, impedenza e profilo utente.
   - `toBodyMeasurementRecord(parsedPacket, userProfile)` → costruisce l'oggetto pronto per `create_body_measurement` con `source: "redmi_ble"`.

3. **Query Storico Misurazioni (`src/modules/gym/gymStore.js` — completamento per la bilancia)**
   - *(Nota: le CRUD `get_body_measurement`, `create_body_measurement`, `update_body_measurement`, `delete_body_measurement` esistono già).*
   - `list_body_measurements({ fromDate, toDate } = {})` → restituisce le pesate attive (`deleted_at IS NULL`) ordinate cronologicamente per costruire grafici e storico.
   - `get_latest_body_measurement()` → restituisce l'ultima misurazione attiva registrata.

4. **Interfaccia Utente Bilancia e Trend Corporei (`src/modules/gym/gymView.js` o vista dedicata `bodyView.js`)**
   - `renderScaleConnectPanel(container)` → pulsante di connessione alla bilancia, lettura peso in tempo reale, attesa stabilizzazione e salvataggio automatico in `body_measurements` (`source: "redmi_ble"`).
   - `renderManualMeasurementForm(container)` → form di fallback per inserire o correggere manualmente una pesata e i parametri corporei (`source: "manual"`).
   - `renderBodyMeasurementsHistory(container)` → tabella storico pesate + grafici/trend temporali di `weight_kg`, `body_fat_pct`, `muscle_mass_kg`, `water_pct` e `visceral_fat`.
