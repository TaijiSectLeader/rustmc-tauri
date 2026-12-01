//! 账号命令：离线 / 第三方账号的添加、切换与删除。

use crate::core::{auth, config};

/// 添加离线账号（UUID 按官方离线算法派生）。
#[tauri::command]
pub fn add_offline_account(name: String) -> Result<Vec<auth::Account>, String> {
    let mut cfg = config::load();
    let acc = auth::Account::offline(name.trim());
    cfg.accounts.push(acc);
    cfg.active_account = cfg.accounts.last().unwrap().uuid.clone();
    config::save(&cfg).map_err(crate::commands::err)?;
    Ok(cfg.accounts)
}

/// 添加第三方账号（可指定 UUID / 令牌 / 备注）。
#[tauri::command]
pub fn add_third_party_account(
    name: String,
    uuid: String,
    token: String,
    note: String,
) -> Result<Vec<auth::Account>, String> {
    let mut cfg = config::load();
    let acc = auth::Account::third_party(&name, &uuid, &token, &note);
    cfg.accounts.push(acc);
    cfg.active_account = cfg.accounts.last().unwrap().uuid.clone();
    config::save(&cfg).map_err(crate::commands::err)?;
    Ok(cfg.accounts)
}

/// 切换当前选中账号。
#[tauri::command]
pub fn select_account(uuid: String) -> Result<(), String> {
    let mut cfg = config::load();
    if cfg.accounts.iter().any(|a| a.uuid == uuid) {
        cfg.active_account = uuid;
        config::save(&cfg).map_err(crate::commands::err)?;
    }
    Ok(())
}

/// 删除账号；若删的是当前账号则清空选中。
#[tauri::command]
pub fn remove_account(uuid: String) -> Result<Vec<auth::Account>, String> {
    let mut cfg = config::load();
    cfg.accounts.retain(|a| a.uuid != uuid);
    if cfg.active_account == uuid {
        cfg.active_account = String::new();
    }
    config::save(&cfg).map_err(crate::commands::err)?;
    Ok(cfg.accounts)
}
