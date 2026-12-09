//! Modulo Rust compilato in WebAssembly (`wasm-core`).
//!
//! Contiene esclusivamente logica matematica e parsing binario isolati
//! (es. decodifica pacchetti bilancia Redmi, composizione corporea, stime 1RM/volumi).
//! Non accede al DOM né al database.

use wasm_bindgen::prelude::*;

/// Restituisce la versione del modulo wasm-core per verificare l'inizializzazione.
#[wasm_bindgen]
pub fn core_version() -> String {
    env!("CARGO_PKG_VERSION").to_string()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn returns_package_version() {
        assert_eq!(core_version(), "0.1.0");
    }
}
