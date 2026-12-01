//! AI 对话命令：复用配置中的接口地址 / Key / 模型，转发到 core::ai。

use tauri::State;

use crate::core::{ai, config};

/// 发起一轮 AI 对话，返回模型回复消息。
#[tauri::command]
pub async fn ai_chat(
    client: State<'_, reqwest::Client>,
    messages: Vec<ai::Message>,
) -> Result<ai::Message, String> {
    let cfg = config::load();
    ai::chat(
        &client,
        &cfg.ai_api_base,
        &cfg.ai_api_key,
        &cfg.ai_model,
        &messages,
        &[],
    )
    .await
}
