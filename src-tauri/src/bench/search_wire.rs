//! The benchmark mirrors the private Substrate search adapter's JSON shape.

use serde::Serialize;
use substrate_search_domain::results::{FileResult, LineHit};

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub(super) struct SearchFile {
    path: String,
    rel_path: String,
    hits: Vec<SearchLine>,
}

#[derive(Serialize)]
struct SearchLine {
    line: u32,
    column: u32,
    text: String,
    ranges: Vec<(u32, u32)>,
}

impl From<FileResult> for SearchFile {
    fn from(file: FileResult) -> Self {
        Self {
            path: file.path,
            rel_path: file.relative_path,
            hits: file.hits.into_iter().map(SearchLine::from).collect(),
        }
    }
}

impl From<LineHit> for SearchLine {
    fn from(hit: LineHit) -> Self {
        Self {
            line: hit.line,
            column: hit.column,
            text: hit.text,
            ranges: hit.ranges,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::{json, to_value};

    #[test]
    fn search_file_keeps_frontend_wire_names_and_ranges() {
        let file = FileResult {
            path: "/bench/mod.rs".into(),
            relative_path: "mod.rs".into(),
            hits: vec![LineHit {
                line: 2,
                column: 3,
                text: "é=1".into(),
                ranges: vec![(2, 3)],
            }],
        };
        assert_eq!(
            to_value(SearchFile::from(file)).unwrap(),
            json!({
                "path": "/bench/mod.rs",
                "relPath": "mod.rs",
                "hits": [{"line": 2, "column": 3, "text": "é=1", "ranges": [[2, 3]]}]
            })
        );
    }
}
