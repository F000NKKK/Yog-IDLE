//! Code Search: language-neutral file names and text. Declaration search is
//! provided by the shared LSP host, never a product-specific parser.

use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};

use serde::{Deserialize, Serialize};
use substrate_search_app::ports::FileWalker;
use substrate_search_app::{self as search, Search};
use substrate_search_domain::pattern::FileMask;
use substrate_search_domain::project::{OpenDocument, Scope, relative};
use substrate_search_domain::query::SearchQuery;
use substrate_search_ignore::{DiskDocuments, IgnoreWalker};
use substrate_workspace_domain::TextViews;
use tauri::State;

use crate::Workspace;

mod open_document_dto;
pub use open_document_dto::OpenDocumentDto;
mod fuzzy;
pub use fuzzy::*;
mod index;
pub(crate) use index::*;
mod code_search;
pub use code_search::*;
#[cfg(test)]
mod tests;
