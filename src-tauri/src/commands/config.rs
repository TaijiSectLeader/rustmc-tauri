//! 配置命令：读取 / 保存启动器持久化配置。

use crate::core::config::{self, LauncherConfig};

/// 读取当前配置（文件缺失或损坏时返回默认值）。
#[tauri::command]
pub fn get_config() -> Result<LauncherConfig, String> {
    Ok(config::load())
}

/// 保存配置到磁盘。
#[tauri::command]
pub fn save_config(config: LauncherConfig) -> Result<(), String> {
    config::save(&config).map_err(crate::commands::err)
}
