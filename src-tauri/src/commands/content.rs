//! 内容搜索命令：模组 / 整合包 / 光影 / 资源包 / 世界。

use std::path::Path;

use tauri::{AppHandle, Emitter, State};

use crate::core::config;
use crate::core::content::{self, ContentKind, ProjectVersion, SearchResponse};
use crate::core::modloaders;

/// 前端传入的种类 key → 后端枚举。
fn parse_kind(s: &str) -> Option<ContentKind> {
    match s {
        "mod" => Some(ContentKind::Mod),
        "resourcepack" => Some(ContentKind::ResourcePack),
        "shader" => Some(ContentKind::ShaderPack),
        "world" => Some(ContentKind::World),
        "modpack" => Some(ContentKind::Modpack),
        _ => None,
    }
}

/// 搜索内容（Modrinth 源；CurseForge 源后续接入）。
#[tauri::command]
pub async fn search_content(
    client: tauri::State<'_, reqwest::Client>,
    query: String,
    kind: String,
    mc_version: Option<String>,
    loader: Option<String>,
    offset: u32,
    limit: u32,
) -> Result<SearchResponse, String> {
    let kind = parse_kind(&kind).ok_or_else(|| format!("未知内容种类：{kind}"))?;
    content::search(
        &client,
        query.trim(),
        kind,
        mc_version.as_deref(),
        loader.as_deref(),
        offset,
        limit,
    )
    .await
    .map_err(crate::commands::err)
}

/// 获取某项目的可用版本。
#[tauri::command]
pub async fn project_versions(
    client: tauri::State<'_, reqwest::Client>,
    project_id: String,
    mc_version: Option<String>,
    loader: Option<String>,
) -> Result<Vec<ProjectVersion>, String> {
    content::project_versions(
        &client,
        &project_id,
        mc_version.as_deref(),
        loader.as_deref(),
    )
    .await
    .map_err(crate::commands::err)
}

/// 列出某类已安装内容。
#[tauri::command]
pub fn list_installed(kind: String) -> Result<Vec<String>, String> {
    let kind = parse_kind(&kind).ok_or_else(|| format!("未知内容种类：{kind}"))?;
    let cfg = config::load();
    let paths = cfg.paths();
    let game_dir = cfg.resolved_game_dir();
    Ok(content::list_installed(&paths, &game_dir, kind))
}

/// 删除某类已安装内容。
#[tauri::command]
pub fn delete_installed(kind: String, name: String) -> Result<(), String> {
    let kind = parse_kind(&kind).ok_or_else(|| format!("未知内容种类：{kind}"))?;
    let cfg = config::load();
    let paths = cfg.paths();
    let game_dir: &Path = &cfg.resolved_game_dir();
    content::delete_installed(&paths, game_dir, kind, &name).map_err(crate::commands::err)
}

/// 安装选定的内容项目版本（模组 / 整合包 / 光影 / 资源包 / 世界）。
#[tauri::command]
pub async fn install_content(
    app: AppHandle,
    client: State<'_, reqwest::Client>,
    kind: String,
    version: ProjectVersion,
) -> Result<(), String> {
    let kind = parse_kind(&kind).ok_or_else(|| format!("未知内容种类：{kind}"))?;
    let cfg = config::load();
    let paths = cfg.paths();
    let game_dir = cfg.resolved_game_dir();

    let (tx, mut rx) = tokio::sync::mpsc::unbounded_channel::<modloaders::InstallMessage>();
    let app_h = app.clone();
    tauri::async_runtime::spawn(async move {
        while let Some(msg) = rx.recv().await {
            let payload = match msg {
                modloaders::InstallMessage::Status(s) => serde_json::json!({ "phase": "status", "message": s }),
                modloaders::InstallMessage::Download(ev) => serde_json::json!({ "phase": "download", "event": format!("{ev:?}") }),
            };
            let _ = app_h.emit("install:progress", payload);
        }
    });

    content::install_version(
        &client,
        &paths,
        &game_dir,
        kind,
        &version,
        cfg.version_isolation,
        cfg.effective_threads(),
        &tx,
    )
    .await
    .map_err(crate::commands::err)
}

/// 从本地文件导入内容（世界 zip / 模组 jar / 资源包 / 光影 / 整合包）。
#[tauri::command]
pub fn import_local(kind: String, file: String) -> Result<String, String> {
    let kind = parse_kind(&kind).ok_or_else(|| format!("未知内容种类：{kind}"))?;
    let cfg = config::load();
    let paths = cfg.paths();
    let game_dir = cfg.resolved_game_dir();
    content::import_local(&paths, &game_dir, Path::new(&file), kind).map_err(crate::commands::err)
}

