//! 启动 / 原版版本下载命令：编排 core 中的下载与启动流程。

use tauri::{AppHandle, Emitter, State};

use crate::core::{config, download, launch, manifest, rules::EnvInfo};
use crate::core::config::LauncherConfig;

/// 解析本地优先、在线兜底的版本详情。
async fn resolve_detail(
    client: &reqwest::Client,
    version_id: &str,
) -> Result<manifest::VersionDetail, String> {
    let cfg = config::load();
    let paths = cfg.paths();
    manifest::load_resolved_version(version_id, &paths, client, None)
        .await
        .map_err(crate::commands::err)
}

/// 下载指定原版版本：收集任务 → 并发下载 → 解压原生库。进度经事件推送到前端。
#[tauri::command]
pub async fn download_version(
    app: AppHandle,
    client: State<'_, reqwest::Client>,
    version_id: String,
) -> Result<(), String> {
    let cfg = config::load();
    let paths = cfg.paths();
    let detail = resolve_detail(&client, &version_id).await?;
    let env = EnvInfo::current();

    let (tasks, _assets) = download::collect_tasks(&client, &paths, &detail, &env)
        .await
        .map_err(crate::commands::err)?;

    let (tx, mut rx) = tokio::sync::mpsc::unbounded_channel::<download::DownloadEvent>();
    let app_h = app.clone();
    tauri::async_runtime::spawn(async move {
        while let Some(ev) = rx.recv().await {
            let payload = match ev {
                download::DownloadEvent::Start { total_files, total_bytes } => serde_json::json!({
                    "phase": "start", "files": total_files, "bytes": total_bytes
                }),
                download::DownloadEvent::FileDone { completed, total, finished_bytes, total_bytes, name } => serde_json::json!({
                    "phase": "file", "completed": completed, "total": total,
                    "finished_bytes": finished_bytes, "total_bytes": total_bytes, "name": name
                }),
                download::DownloadEvent::Message(m) => serde_json::json!({ "phase": "message", "message": m }),
                download::DownloadEvent::Finish => serde_json::json!({ "phase": "finish" }),
            };
            let _ = app_h.emit("download:progress", payload);
        }
    });

    download::run(
        client.inner().clone(),
        tasks,
        tx,
        cfg.effective_threads(),
    )
    .await
    .map_err(crate::commands::err)?;

    download::extract_natives(&paths, &detail, &env)
        .map_err(crate::commands::err)?;
    Ok(())
}

/// 启动指定版本游戏（阻塞直到游戏退出）。
#[tauri::command]
pub async fn launch_version(
    client: State<'_, reqwest::Client>,
    version_id: String,
) -> Result<(), String> {
    let cfg: LauncherConfig = config::load();
    let paths = cfg.paths();
    let detail = resolve_detail(&client, &version_id).await?;

    let account = cfg
        .active()
        .ok_or_else(|| "未登录账号，请先在账号管理中添加账号".to_string())?
        .clone();

    let env = EnvInfo::current();
    let opts = launch::LaunchOptions {
        java: cfg.custom_java.clone().into(),
        min_memory_mb: cfg.min_memory_mb,
        max_memory_mb: cfg.max_memory_mb,
        extra_jvm_args: cfg.extra_jvm_args_list(),
        extra_game_args: cfg.extra_game_args_list(),
        window_width: cfg.window_width,
        window_height: cfg.window_height,
        fullscreen: cfg.fullscreen,
        version_isolation: cfg.version_isolation,
    };

    launch::launch(&paths, &detail, &account, &env, &opts)
        .await
        .map_err(crate::commands::err)
}
