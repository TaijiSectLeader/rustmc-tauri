//! 版本清单命令：在线原版清单 + 本地已安装版本扫描。

use std::path::PathBuf;

use crate::core::config;
use crate::core::manifest::{self, VersionEntry};
use crate::core::paths::LauncherPaths;

/// 拉取 Mojang 在线版本清单（正式版 / 快照版）。
#[tauri::command]
pub async fn get_manifest(
    client: tauri::State<'_, reqwest::Client>,
) -> Result<manifest::VersionManifest, String> {
    manifest::fetch_manifest(&client)
        .await
        .map_err(crate::commands::err)
}

/// 扫描本地游戏目录（含外部挂载目录）中已登记的版本。
#[tauri::command]
pub fn list_local_versions() -> Result<Vec<VersionEntry>, String> {
    let cfg = config::load();
    let mut dirs: Vec<PathBuf> = Vec::new();
    let main = cfg.resolved_game_dir();
    dirs.push(main);
    for ext in &cfg.external_dirs {
        if !ext.is_empty() {
            dirs.push(PathBuf::from(ext));
        }
    }

    let mut out: Vec<VersionEntry> = Vec::new();
    let mut seen = std::collections::HashSet::new();
    for dir in dirs {
        let paths = LauncherPaths::new(dir);
        let Ok(rd) = std::fs::read_dir(paths.versions_dir()) else {
            continue;
        };
        for entry in rd.flatten() {
            let id = entry.file_name().to_string_lossy().to_string();
            let json = paths.version_json(&id);
            if !json.exists() || !seen.insert(id.clone()) {
                continue;
            }
            let vtype = manifest::read_local_version(&json)
                .ok()
                .and_then(|d| d.version_type)
                .unwrap_or_else(|| "local".to_string());
            out.push(VersionEntry {
                id,
                version_type: vtype,
                url: String::new(),
                sha1: String::new(),
                release_time: String::new(),
            });
        }
    }
    out.sort_by(|a, b| a.id.cmp(&b.id));
    Ok(out)
}
