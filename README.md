# RustMC Launcher（Tauri 重制版）

基于 **Tauri 2 + Rust 后端 + 纯静态 Web 前端** 的 Minecraft 启动器。
旧 egui 工程仅作后端参考基线，UI 已按手绘草图整体重做；Rust 业务逻辑复用自旧工程 `core/`。

## 技术栈

- 后端：Rust 2024 edition，`reqwest`(rustls) / `tokio` / `zip` / `tar` / `flate2` / `dirs` 等
- 前端：原生 HTML + CSS + 原生 JS（无打包器），经 Tauri 自定义协议加载
- 桌面壳：Tauri 2（Linux webkit2gtk-4.1）

## 目录结构

```
rustmc-tauri/
├── frontend/                  # Web 前端静态资源
│   ├── index.html             # 顶栏 + 青色横条 6 入口 + #view 主区 + 状态栏
│   ├── css/style.css          # 主题配色、卡片、条目、表单、布局
│   ├── js/app.js              # 路由渲染、状态、命令调用、各页面
│   └── assets/background.png  # 整窗雪景世界背景
└── src-tauri/
    ├── Cargo.toml
    ├── build.rs
    ├── tauri.conf.json        # 窗口/产物/图标配置
    ├── icons/                 # 应用图标
    ├── core/                  # 复用的 Rust 业务库（纯逻辑，不依赖 GUI）
    └── src/
        ├── main.rs            # 组装 Tauri、共享 HTTP Client、注册命令
        └── commands/         # 把 core 逻辑包装成 Tauri 命令
            ├── config.rs
            ├── manifest.rs
            ├── content.rs
            └── java.rs
```

## 构建与运行

依赖（Ubuntu/Debian）：

```bash
sudo apt install libwebkit2gtk-4.1-dev libgtk-3-dev libayatana-appindicator3-dev \
  librsvg2-dev libsoup-3.0-dev libssl-dev
```

调试运行：

```bash
cd src-tauri
cargo run
```

打包 Linux 安装包（deb）：

```bash
cargo tauri build
```

## 已接入的命令（前端可调用）

| 命令 | 说明 |
|------|------|
| `get_config` | 读取启动器配置 |
| `save_config` | 保存启动器配置 |
| `get_manifest` | 拉取 Mojang 在线原版版本清单 |
| `list_local_versions` | 扫描本地已安装版本 |
| `search_content` | Modrinth 源搜索模组/整合包/光影/资源包/世界 |
| `project_versions` | 获取某内容项目的可用版本 |
| `list_installed` | 列出某类已安装内容 |
| `delete_installed` | 删除某类已安装内容 |
| `detect_java` | 检测本机 Java 运行环境 |
| `download_jre` | 下载 / 复用便携 JRE（8 / 17 / 21） |
| `add_offline_account` | 添加离线账号 |
| `add_third_party_account` | 添加第三方账号 |
| `select_account` | 切换当前账号 |
| `remove_account` | 删除账号 |
| `download_version` | 下载指定原版版本（进度经 `download:progress` 事件推送） |
| `launch_version` | 启动指定版本游戏 |
| `install_content` | 安装选定的内容项目版本（进度经 `install:progress` 推送） |
| `import_local` | 从本地文件导入内容 |
| `list_loader` | 拉取 Fabric / Quilt / Forge / NeoForge / OptiFine 版本列表 |
| `install_loader` | 安装指定加载器（进度经 `loader:progress` 推送） |
| `ai_chat` | 发起一轮 AI 对话 |

### 前端事件

- `download:progress`：原版下载进度（start / file / finish / message）
- `install:progress`：内容安装状态
- `loader:progress`：加载器安装状态

## 页面

- **启动**：左侧账号列（账号管理 / 导出日志 / 实例详情），右侧版本列表，底部内存信息 + 启动按钮
- **下载**：左侧竖排 6 分类（游戏下载 / 整合包 / 模组 / 光影 / 资源包 / 世界），右侧搜索 + 条目列表
- **设置**：游戏目录、外部目录、下载并发、内存、JVM/游戏参数、版本隔离
- **java下载**：自定义 Java 路径、检测到的 Java 列表、JRE 8/17/21 下载入口
- **启动器AI设置**：接口地址、API Key、模型名 + 保存、AI 对话入口
- **后台任务列表**：下载 / 安装 / 启动任务队列（进度、状态）

## 待接入（后续迭代）

- 账号：离线 / 微软设备码 / 第三方登录与账号管理
- 原版版本下载、游戏启动与参数构造
- 内容项目版本选择与安装、本地整合包导入
- 加载器（Fabric / Quilt / NeoForge / Forge）列表与安装
- 便携 JRE 8/17/21 下载
- AI 对话助手
- 下载 / 安装进度通过 Tauri 事件推送到前端任务队列

## 备注

- 前端经 `window.__TAURI__.core.invoke` 调用命令；Tauri 2 自动做 JS camelCase ↔ Rust snake_case 参数映射。
- 配置字段、版本清单与内容结构在 `core/` 内，对外序列化为 JSON。
