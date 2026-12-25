//! The tools the IDE runs: the `yog` CLI and its service, the environment
//! they start in, formatting, the diagnostics feed.

mod bindings;
pub(crate) mod cli;
pub(crate) mod diagnostics_feed;
pub(crate) mod dispatch;
pub(crate) mod format;
mod local_config;
pub(crate) mod local_config_commands;
pub(crate) mod script_analyzer;
mod sdk;
pub(crate) mod taplo;
pub(crate) mod tools;
