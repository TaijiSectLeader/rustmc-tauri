//! Java 命令：本机 Java 运行环境检测。

use tauri::State;

use crate::core::{config, java};

/// 探测系统中所有可用的 Java 运行时。
#[tauri::command]
pub fn detect_java() -> Result<Vec<java::JavaInfo>, String> {
    Ok(java::detect_all())
}

/// 下载（或复用已有）便携 JRE，返回 java 可执行文件路径。
#[tauri::command]
pub async fn download_jre(
    client: State<'_, reqwest::Client>,
    feature_version: u32,
) -> Result<String, String> {
    let base = config::config_dir();
    let path = java::download_jre(&client, &base, feature_version)
        .await
        .map_err(crate::commands::err)?;
    Ok(path.to_string_lossy().into_owned())
}
