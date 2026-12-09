# ALLinONE
AN app where i can put all my stuff
## Struttura 
Frontend (JS): gestisce interfaccia utente, calendario, schede, grafici e salvataggio locale.
Modulo Rust o C (compilato in .wasm): lo usi per la parte algoritmica e di parsing. Per esempio:
- decodificare i pacchetti grezzi in byte provenienti dalla bilancia BLE;
    - calcolare le metriche di composizione corporea (grasso, massa magra, acqua, BMR) a partire da peso, età, altezza e impedenza;
- calcolare statistiche pesanti sullo storico (1RM stimato, tonnellaggio, trend).

Come comunicano: JavaScript passa un Uint8Array (es. i byte grezzi del pacchetto Bluetooth) alla funzione Rust/C in WebAssembly e riceve indietro i numeri già calcolati.
Tool: wasm-pack (per Rust) o Emscripten (per C).