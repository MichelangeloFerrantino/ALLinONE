# ALLinONE
An app where I can put all my stuff.

## Struttura
Applicazione modulare offline-first scritta interamente in **JavaScript**:
- **Interfaccia e Moduli (`src/ui/`, `src/modules/`)**: calendario, schede di allenamento, statistiche, agenda e componenti grafici riutilizzabili.
- **Persistenza Locale (`src/db/`)**: database SQLite locale (`allinone.sqlite` tramite `node:sqlite`) con supporto a backup/ripristino JSON e SQLite.
- **Calcoli e Parsing (`src/modules/gym/gymCalc.js`, `src/ble/`)**: statistiche sugli allenamenti (stima 1RM, volume, confronto sedute) e, nella fase dedicata alla bilancia, decodifica dei pacchetti BLE (`Uint8Array`) e calcolo delle metriche di composizione corporea.
