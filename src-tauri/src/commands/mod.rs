//! Tauri 命令层：把 core/ 业务逻辑包装成前端可调用的异步命令。
//!
//! 每个 command 接收前端参数，调用对应 core 函数，返回可序列化的结果；
//! 错误统一以 `Err(String)` 形式回传前端提示。

pub mod accounts;
pub mod ai;
pub mod config;
pub mod content;
pub mod java;
pub mod launch;
pub mod manifest;
pub mod modloaders;

/// 把 core 错误转成前端可读字符串。
fn err(e: impl std::fmt::Display) -> String {
    format!("{e:#}")
}
