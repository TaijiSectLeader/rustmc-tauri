// Tauri 桌面端入口：Rust 后端复用 core/ 业务逻辑，前端为 Web 静态资源。
// 旧 egui/gui 层不再使用；本文件只负责组装 Tauri 应用与注册命令。

#[path = "../core/mod.rs"]
pub mod core;

mod commands;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        // 共享 HTTP 客户端，避免每次命令重复建连接池。
        .manage(shared_client())
        .invoke_handler(tauri::generate_handler![
            commands::config::get_config,
            commands::config::save_config,
            commands::manifest::get_manifest,
            commands::manifest::list_local_versions,
            commands::content::search_content,
            commands::content::project_versions,
            commands::content::list_installed,
            commands::content::delete_installed,
            commands::content::install_content,
            commands::content::import_local,
            commands::java::detect_java,
            commands::java::download_jre,
            commands::accounts::add_offline_account,
            commands::accounts::add_third_party_account,
            commands::accounts::select_account,
            commands::accounts::remove_account,
            commands::launch::download_version,
            commands::launch::launch_version,
            commands::modloaders::list_loader,
            commands::modloaders::install_loader,
            commands::ai::ai_chat,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}

/// 构造带 rustls 的共享 reqwest 客户端。
fn shared_client() -> reqwest::Client {
    reqwest::Client::builder()
        .user_agent("RustMC-Launcher/0.4")
        .build()
        .unwrap_or_else(|_| reqwest::Client::new())
}

fn main() {
    run()
}
