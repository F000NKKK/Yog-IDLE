//! File matching and Code Search's tests.

use super::*;

#[test]
fn fuzzy_prefers_word_starts_and_runs() {
    assert!(fuzzy_match("xyz", "find_in_files").is_none());
    let (_, pos) = fuzzy_match("fif", "find_in_files").unwrap();
    assert_eq!(pos, vec![0, 5, 8]);
    let (_, pos) = fuzzy_match("OFC", "OpenFilesContext").unwrap();
    assert_eq!(pos, vec![0, 4, 9]);
    let exact = fuzzy_match("client", "Client").unwrap().0;
    let prefix = fuzzy_match("client", "ClientBuilder").unwrap().0;
    let scattered = fuzzy_match("client", "CodeLineIterEntNumTotal").unwrap().0;
    assert!(
        exact > prefix && prefix > scattered,
        "{exact} {prefix} {scattered}"
    );
    let (_, pos) = fuzzy_match("conn", "reconnect").unwrap();
    assert_eq!(pos, vec![2, 3, 4, 5]);
}

#[test]
fn index_ranks_files_and_refreshes_new_and_removed_paths() {
    let dir = std::env::temp_dir().join(format!("yog-idle-search-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&dir);
    std::fs::create_dir_all(dir.join("src")).unwrap();
    std::fs::write(dir.join("src/client.rs"), "pub struct Client;").unwrap();
    std::fs::write(dir.join("README.md"), "# readme").unwrap();
    let mut index = RootIndex::default();
    index.refresh(&dir);
    let rows = search_index(&index, "cli", 10);
    assert_eq!(rows.len(), 1);
    assert_eq!(rows[0].name, "client.rs");
    assert_eq!(rows[0].kind, "file");
    std::fs::remove_file(dir.join("src/client.rs")).unwrap();
    std::fs::write(dir.join("src/server.rs"), "pub enum Server {}").unwrap();
    index.refresh(&dir);
    assert!(search_index(&index, "cli", 10).is_empty());
    assert_eq!(search_index(&index, "srv", 10)[0].name, "server.rs");

    let views = TextViews::default();
    let items = text_items(&dir.to_string_lossy(), "enum", &[], 10, &views).unwrap();
    assert_eq!(items.len(), 1);
    assert_eq!(items[0].line, Some(1));
    std::fs::remove_dir_all(dir).unwrap();
}
