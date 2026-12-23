//! Reading and analysing a Spotify data export, with no GUI and no I/O beyond
//! the file or folder the caller points at.
//!
//! Everything read from an export is untrusted: see [`archive`] for the limits.

pub mod archive;
pub mod countries;
pub mod extras;
pub mod load;
pub mod model;
pub mod parse;
pub mod platform;
pub mod stats;

pub use load::{load_bytes, load_path, Files, LoadError, Progress};
pub use model::*;
