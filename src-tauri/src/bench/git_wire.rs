//! The benchmark mirrors the private Substrate Git adapter's JSON shape.

use serde::Serialize;
use substrate_git_domain::status::{ChangeKind, FileChange, Operation, RepoStatus};

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub(super) struct GitStatus {
    repo_root: String,
    branch: Option<String>,
    head: Option<String>,
    upstream: Option<String>,
    ahead: u32,
    behind: u32,
    staged: Vec<GitChange>,
    unstaged: Vec<GitChange>,
    conflicted: Vec<GitChange>,
    stashes: u32,
    operation: Option<&'static str>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct GitChange {
    path: String,
    orig_path: Option<String>,
    kind: &'static str,
    abs_path: String,
}

impl From<RepoStatus> for GitStatus {
    fn from(status: RepoStatus) -> Self {
        Self {
            repo_root: status.repo_root,
            branch: status.branch,
            head: status.head,
            upstream: status.upstream,
            ahead: status.ahead,
            behind: status.behind,
            staged: status.staged.into_iter().map(GitChange::from).collect(),
            unstaged: status.unstaged.into_iter().map(GitChange::from).collect(),
            conflicted: status.conflicted.into_iter().map(GitChange::from).collect(),
            stashes: status.stashes,
            operation: status.operation.map(operation_name),
        }
    }
}

impl From<FileChange> for GitChange {
    fn from(change: FileChange) -> Self {
        Self {
            path: change.path,
            orig_path: change.original_path,
            kind: change_name(change.kind),
            abs_path: change.absolute_path,
        }
    }
}

fn operation_name(operation: Operation) -> &'static str {
    match operation {
        Operation::Rebase => "rebase",
        Operation::Merge => "merge",
        Operation::CherryPick => "cherryPick",
        Operation::Revert => "revert",
    }
}

fn change_name(kind: ChangeKind) -> &'static str {
    match kind {
        ChangeKind::Modified => "modified",
        ChangeKind::Added => "added",
        ChangeKind::Deleted => "deleted",
        ChangeKind::Renamed => "renamed",
        ChangeKind::Copied => "copied",
        ChangeKind::TypeChanged => "typeChanged",
        ChangeKind::Untracked => "untracked",
        ChangeKind::Conflicted => "conflicted",
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::{json, to_value};

    #[test]
    fn git_status_keeps_frontend_wire_names_and_kinds() {
        let status = RepoStatus {
            repo_root: "/bench".into(),
            branch: Some("main".into()),
            staged: vec![FileChange {
                path: "new.rs".into(),
                original_path: Some("old.rs".into()),
                absolute_path: "/bench/new.rs".into(),
                kind: ChangeKind::Renamed,
            }],
            operation: Some(Operation::CherryPick),
            ..Default::default()
        };
        assert_eq!(
            to_value(GitStatus::from(status)).unwrap(),
            json!({
                "repoRoot": "/bench", "branch": "main", "head": null, "upstream": null,
                "ahead": 0, "behind": 0, "unstaged": [], "conflicted": [], "stashes": 0,
                "staged": [{"path":"new.rs","origPath":"old.rs","kind":"renamed","absPath":"/bench/new.rs"}],
                "operation": "cherryPick"
            })
        );
    }
}
