//! The searchable file list of a project root.

use super::*;

#[derive(Default)]
pub(crate) struct RootIndex {
    /// Every searchable file, as `(absolute, relative)` paths.
    pub(super) files: Vec<(PathBuf, String)>,
}

impl RootIndex {
    pub(super) fn refresh(&mut self, root: &Path) {
        let all = FileMask::all();
        let mut files =
            IgnoreWalker.project_files(root, &all, &crate::project::manifest::SEARCH_LAYOUT);
        files.extend(IgnoreWalker.generated_files(
            root,
            &all,
            &crate::project::manifest::SEARCH_LAYOUT,
        ));
        self.files = files
            .into_iter()
            .map(|path| {
                let rel = relative(root, &path);
                (path, rel)
            })
            .collect();
    }
}

#[cfg(feature = "bench")]
impl RootIndex {
    pub(crate) fn from_paths(files: &[(PathBuf, String)]) -> Self {
        Self {
            files: files.to_vec(),
        }
    }

    pub(crate) fn search(&self, query: &str, limit: usize) -> Vec<CodeSearchItem> {
        search_index(self, query, limit)
    }
}
