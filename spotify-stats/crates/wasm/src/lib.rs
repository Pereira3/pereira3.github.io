//! Spotify Stats for the website: the stats engine as a WebAssembly module.
//!
//! The page hands over the bytes of the zip the visitor picked, or the zips
//! and the files of the folders they picked together, and gets JSON back. The module has no way to
//! reach the network, storage or the page: it imports nothing from the browser
//! but the glue for strings and errors. It cannot read a file by itself
//! either: the page reads, and only what this module asks for.
//!
//! - `load(bytes)` reads the zip from memory and keeps the parsed export.
//! - `begin_files()`, `list_file(path, size)` for every file, `add_zip(bytes)`
//!   for each zip, `add_file(path, bytes)` for each file `list_file` answered
//!   `true` for, `finish_files()`: the same for an unpacked export, or for
//!   several zips and folders read as one export.
//! - `report(filter)` answers with everything the views show.
//! - `clear()` drops the export, and a folder that was on its way in.

pub mod engine;
pub mod report;

#[cfg(target_arch = "wasm32")]
mod bindings {
    use std::cell::RefCell;

    use wasm_bindgen::prelude::*;

    use crate::engine::{Engine, Folder};

    thread_local! {
        /// The export being looked at. It lives in this module's memory only,
        /// until `clear` or until the page closes the worker.
        static ENGINE: RefCell<Option<Engine>> = const { RefCell::new(None) };
        /// A folder being handed over, between `begin_files` and `finish_files`.
        static FOLDER: RefCell<Option<Folder>> = const { RefCell::new(None) };
    }

    /// Forgets everything: the open export and a folder on its way in.
    fn drop_all() {
        ENGINE.with(|e| e.borrow_mut().take());
        FOLDER.with(|f| f.borrow_mut().take());
    }

    /// Runs a step on the folder being handed over. A step that fails ends
    /// the folder: a failed load leaves nothing behind, as with a zip.
    fn folder_step<T>(step: impl FnOnce(&mut Folder) -> Result<T, String>) -> Result<T, JsError> {
        let result = FOLDER.with(|f| match f.borrow_mut().as_mut() {
            Some(folder) => step(folder),
            None => Err("No folder is being opened.".to_string()),
        });
        result.map_err(|e| {
            drop_all();
            JsError::new(&e)
        })
    }

    /// Reads a Spotify export from the bytes of its zip and answers with a
    /// JSON summary. Replaces any export loaded before.
    #[wasm_bindgen]
    pub fn load(bytes: &[u8]) -> Result<String, JsError> {
        // The old export goes first, so two never share the memory.
        drop_all();
        let engine = Engine::load(bytes).map_err(|e| JsError::new(&e))?;
        let summary = engine.summary_json().map_err(|e| JsError::new(&e))?;
        ENGINE.with(|e| *e.borrow_mut() = Some(engine));
        Ok(summary)
    }

    /// Every stat for a filter (a JSON object), as JSON.
    #[wasm_bindgen]
    pub fn report(filter: &str) -> Result<String, JsError> {
        ENGINE.with(|e| match e.borrow_mut().as_mut() {
            Some(engine) => engine.report_json(filter).map_err(|e| JsError::new(&e)),
            None => Err(JsError::new("No export is open.")),
        })
    }

    /// Starts reading an export from separate files (an unpacked folder).
    /// Replaces any export loaded before.
    #[wasm_bindgen]
    pub fn begin_files() {
        drop_all();
        FOLDER.with(|f| *f.borrow_mut() = Some(Folder::default()));
    }

    /// Announces one file by its path inside the folder and its size in bytes.
    /// Call it for every file before reading any. `true` means the engine
    /// wants the contents; `false` means the file must not be read (it is not
    /// one the engine uses, its path is unsafe, or it is too large) and is
    /// only listed by name.
    #[wasm_bindgen]
    pub fn list_file(path: &str, size: f64) -> Result<bool, JsError> {
        // JavaScript numbers: a size that is not a count is taken as too large to read.
        let size = if size.is_finite() && size >= 0.0 { size as u64 } else { u64::MAX };
        folder_step(|folder| folder.list(path, size))
    }

    /// The contents of a file `list_file` answered `true` for. Contents of
    /// any other file are refused and end the load.
    #[wasm_bindgen]
    pub fn add_file(path: &str, bytes: Vec<u8>) -> Result<(), JsError> {
        folder_step(|folder| folder.add(path, bytes))
    }

    /// A whole zip, read as part of the export being handed over. A zip that
    /// can't be read ends the load.
    #[wasm_bindgen]
    pub fn add_zip(bytes: &[u8]) -> Result<(), JsError> {
        folder_step(|folder| folder.add_zip(bytes))
    }

    /// Ends the folder and answers with the same JSON summary as `load`.
    #[wasm_bindgen]
    pub fn finish_files() -> Result<String, JsError> {
        let folder = FOLDER.with(|f| f.borrow_mut().take()).ok_or_else(|| JsError::new("No folder is being opened."))?;
        let engine = folder.finish().map_err(|e| JsError::new(&e))?;
        let summary = engine.summary_json().map_err(|e| JsError::new(&e))?;
        ENGINE.with(|e| *e.borrow_mut() = Some(engine));
        Ok(summary)
    }

    /// Drops the export, and a folder that was on its way in.
    #[wasm_bindgen]
    pub fn clear() {
        drop_all();
    }
}
