//! 加载器命令：Fabric / Quilt / Forge / NeoForge 版本列表与安装。

use tauri::{AppHandle, Emitter, State};

use crate::core::{config, modloaders};

/// 拉取某类加载器的可用版本列表。
#[tauri::command]
pub async fn list_loader(
    client: State<'_, reqwest::Client>,
    kind: String,
    mc: String,
) -> Result<serde_json::Value, String> {
    let value = match kind.as_str() {
        "fabric" => serde_json::to_value(modloaders::list_fabric(&client, &mc).await.map_err(crate::commands::err)?)
            .map_err(crate::commands::err)?,
        "quilt" => serde_json::to_value(modloaders::list_quilt(&client, &mc).await.map_err(crate::commands::err)?)
            .map_err(crate::commands::err)?,
        "forge" => serde_json::to_value(modloaders::list_forge(&client).await.map_err(crate::commands::err)?)
            .map_err(crate::commands::err)?,
        "neoforge" => serde_json::to_value(modloaders::list_neoforge(&client).await.map_err(crate::commands::err)?)
            .map_err(crate::commands::err)?,
        "optifine" => serde_json::to_value(modloaders::list_optifine(&client, &mc).await.map_err(crate::commands::err)?)
            .map_err(crate::commands::err)?,
        other => return Err(format!("未知加载器：{other}")),
    };
    Ok(value)
}

/// 安装指定加载器，返回新生成的版本 id。
#[tauri::command]
pub async fn install_loader(
    app: AppHandle,
    client: State<'_, reqwest::Client>,
    kind: String,
    mc: String,
    loader: String,
) -> Result<String, String> {
    let cfg = config::load();
    let paths = cfg.paths();
    let threads = cfg.effective_threads();

    let (tx, mut rx) = tokio::sync::mpsc::unbounded_channel::<modloaders::InstallMessage>();
    let app_h = app.clone();
    tauri::async_runtime::spawn(async move {
        while let Some(msg) = rx.recv().await {
            let payload = match msg {
                modloaders::InstallMessage::Status(s) => serde_json::json!({ "phase": "status", "message": s }),
                modloaders::InstallMessage::Download(ev) => serde_json::json!({ "phase": "download", "event": format!("{ev:?}") }),
            };
            let _ = app_h.emit("loader:progress", payload);
        }
    });

    let id = match kind.as_str() {
        "fabric" => modloaders::install_fabric(&client, &paths, &mc, &loader, &tx).await,
        "quilt" => modloaders::install_quilt(&client, &paths, &mc, &loader, &tx).await,
        "forge" => modloaders::install_forge(&client, &paths, &loader, threads, None, &tx).await,
        "neoforge" => modloaders::install_neoforge(&client, &paths, &loader, threads, None, &tx).await,
        "optifine" => return Err("OptiFine 请通过对应版本条目安装".to_string()),
        other => return Err(format!("未知加载器：{other}")),
    }
    .map_err(crate::commands::err)?;

    Ok(id)
}
