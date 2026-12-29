<div align="center">
  <img src="./icon.svg" width="72" alt="dsh-four-modes" />
  <h1>dsh-four-modes</h1>
  <p><b>在已经开始的 DeepSeek Harness 会话里随时切换 Agent 模式</b></p>
  <p>标准 · PTC · 极简 · 创造 —— 一个原生风格工具栏按钮，一条 <code>/mode</code> 命令</p>
  <p>
    <img alt="DSH" src="https://img.shields.io/badge/DSH-0.4.x-4d6bfe?style=flat-square" />
    <img alt="fork" src="https://img.shields.io/badge/fork-C--Joe1-2ea44f?style=flat-square" />
    <img alt="license" src="https://img.shields.io/badge/license-MIT-yellow?style=flat-square" />
  </p>
  <p>简体中文 | <a href="./README.en.md">English</a></p>
</div>

> 这是 [chentao326/dsh-four-modes](https://github.com/chentao326/dsh-four-modes) 的个人维护 fork（基于上游 `v0.1.1` / `main` 提交 `e2d7392`），保留原有模式切换能力，并重做了输入框上方的按钮、菜单和共享行集成。完整改动说明见 [CUSTOMIZATIONS.md](./CUSTOMIZATIONS.md)。

## 这个 fork 做了什么

- **共享按钮行**：模式按钮首选注册到 [dsh-composer-dock-row](https://github.com/C-Joe1/dsh-composer-dock-row) 的子 slot，和其他输入框上方控件排在同一行。
- **不再耦合其他插件**：移除了旧的 `DockRow`、`window.__dshWorkspaceMoveControl` 和 `dsh:workspace-move-control-changed` 监听。模式插件不再负责挂载工作区按钮。
- **独立回退**：没有安装共享行插件时，模式按钮使用自己的栈外宿主，仍然正常显示，且不改变 `.composerStack` 高度，不推动 DSH-Claude-Style 的桌宠。
- **原生风格按钮**：高 32px，固定使用 DSH 原生 `agent-preset-outline` 图标与原生 chevron，不再是随模式变化的字符图标；中性描边圆角、原生 hover/focus。
- **更稳的菜单**：菜单 portal 到 `document.body`，视口下方空间不足时向上展开；执行中禁用切换；菜单打开时行/窗口滚动会自动关闭，不会停在错误位置。
- **共享行溢出适配**：配合 `dsh-composer-dock-row` 时，按钮不压缩、不换行；行宽不够时单行横向滚动并显示细滚动条。

## 功能概览

- 在已开始的会话中切换内置 Agent preset，不新开会话、不丢上下文。
- 模式按钮显示当前模式，菜单中当前项打勾，每项带能力说明。
- 同时提供 `/mode` 命令，适合自动化或键盘操作。
- 读取完整 preset 名册：保留自定义 preset，兼容 `ptc` / `code` id 漂移。
- 每个模式记住上次使用的模型与推理强度，切回模式时自动恢复。
- 新会话 hero 仍使用 DSH 原生 preset 选择器；模式按钮只在已开始会话显示。

## 四种模式

| 模式 | preset id | 工具面 | 适合 |
| --- | --- | --- | --- |
| **标准模式** | `standard` | 文件、Shell、检索、Skills、计划、目标、子代理、工作流 | 日常编码 |
| **PTC 模式** | `code`（别名 `ptc`） | 标准能力 + Code Mode SDK：用一段 TypeScript 程序组合多步工具调用 | 批量操作、复杂编排 |
| **极简模式** | `minimal` | 仅持久 Bash 与文件编辑器，最小提示词前缀 | 轻量任务、省 token |
| **创造模式** | `cordis` | 标准能力 + Cordis 运行时检查、插件实验、preset 创作 | 写插件、调 preset |

## 安装

要求：DSH（本 fork 在 0.4.x 桌面版环境实测使用）、Node.js `>= 20`、`dsh` CLI 可用。

```sh
# 只需要模式切换
dsh plugin --profile desktop add github:C-Joe1/dsh-four-modes
```

推荐搭配（三者齐全时工作区按钮与模式按钮共享同一行）：

```sh
dsh plugin --profile desktop add github:C-Joe1/dsh-composer-dock-row
dsh plugin --profile desktop add github:C-Joe1/dsh-workspace-manager
dsh plugin --profile desktop add github:C-Joe1/dsh-four-modes
```

安装后刷新 DSH 页面；如果模式按钮仍未出现，重启一次 DSH。开发时可用本地目录安装（`dsh plugin --profile <name> add ./<目录>`），以链接方式接入，修改后刷新或等待 HMR。

### 搭配关系

| 已安装插件 | 模式按钮位置 | 说明 |
| --- | --- | --- |
| 仅 `dsh-four-modes` | 独立回退宿主 | 只显示模式按钮；不推高 `.composerStack`，桌宠不动 |
| `dsh-four-modes` + `dsh-composer-dock-row` | 共享行 | 与其他注册到共享行的控件同一行，自动单行滚动 |
| `dsh-four-modes` + `dsh-workspace-manager`，无行插件 | 两个独立回退宿主 | 两个按钮各自一行（上下排列），仍不改变桌宠位置 |
| 三个插件 | 共享行 | 工作区按钮在前（order 10），模式按钮在后（order 20） |

## 使用方法

### 模式按钮

在已开始的会话中，输入框上方的模式按钮显示当前模式。点击展开菜单：

- 当前模式标记对勾；
- 每项显示一句能力说明，有模型记忆时追加模型名；
- 任务执行中按钮禁用，鼠标悬停提示任务结束后可切换；
- 切换成功后按钮立即更新；失败时菜单保留并显示原因；
- `Escape`、点击菜单外或滚动按钮行/窗口时关闭菜单。

按钮样式：高 32px，左侧与输入卡片对齐并偏移 4px，使用 DSH 原生 preset 图标与 chevron。

### `/mode` 命令

| 命令 | 作用 |
| --- | --- |
| `/mode` 或 `/mode list` | 查看当前模式与可切换列表 |
| `/mode standard` | 切到标准模式 |
| `/mode ptc` / `/mode code` | 切到 PTC 模式，两个 id 都接受 |
| `/mode minimal` | 切到极简模式 |
| `/mode cordis` | 切到创造模式 |
| `/mode next` | 按 标准 → PTC → 极简 → 创造 → 标准 轮换 |

也接受显示名（如 `Standard`、`PTC`、`Minimal`、`Creator`）、不区分大小写的 id 前缀，以及名册中的自定义 preset（排在四个内置模式之后）。一整轮任务尚未结束时，按钮与命令都会拒绝切换。

### 按模式记忆模型

用输入框右侧的原生模型选择器调整模型后，当前模式会记住该模型（含推理强度），切回这个模式时自动恢复。数据保存在 `localStorage['dsh-four-modes.models.v1']`，跨会话、跨重启保留；清空站点数据会重置记忆。

## 共享行接入说明

- 子 slot 名：`c-joe1.composer-dock-row.items`（`list` / `session`）。
- 注册项：`id: 'four-modes'`、`order: 20`。
- 行容器的位置、单行布局、空白会话隐藏、溢出滚动条由 [dsh-composer-dock-row](https://github.com/C-Joe1/dsh-composer-dock-row) 负责；本仓库只负责模式按钮和自身回退壳。
- 回退入口仍注册在原生 `conversation.input.dock`，但只在共享 slot 未声明时渲染；共享行加载/卸载时通过 `ctx.slots.inject` / `ctx.slots.subscribe` 自动切换，不重复渲染。

## 工作原理与数据

- 切换模式复用 DSH 的 `agentPresets.recompose()`，下一轮请求按新模式重建工具声明；切换结果通过 DSH 的 `agent-preset/selected` 事件记录。
- 每个 Session 的切换请求串行执行；运行中的 turn 不允许切换；失败时按实际绑定状态补记/修复记录。
- 模式名册来自 DSH 的 live roster，因此 `ptc` / `code` 等 id 漂移不影响使用；名册读取失败时仍保留四个内置模式的回退文案。
- 不修改会话日志内容、不删除上下文、不修改模型服务配置。

## 兼容性、边界与回滚

- 目标环境：DSH 0.4.x Web/Desktop（本 fork 在 DSH-Claude-Style 0.24.0 同桌宠场景实测）。`package.json` 的 engines 保留上游声明 `dsh >= 0.1.1-rc.2`，但共享行/原生 slot 集成以 0.4.x 实测为准。
- 依赖 DSH 的稳定 slot：`conversation.input.dock`、`conversation.composer.bar` 及 `conversation.hero.agentPreset`；DSH 大版本修改 slot 结构时可能需要同步适配。
- 共享行插件不可用或 composer 结构异常时自动退化为栈外独立宿主；若栈外锚点也定位失败，会降级为 slot 内联渲染并输出一次 `console.warn`，按钮仍可使用。
- 当前按钮行按 LTR 布局设计，RTL 未验收。
- 不修改 DSH 核心，不修改 DSH-Claude-Style 私有类名；不打开上游 PR。
- 回滚：停用本插件即可恢复原生输入框；如需回退自定义 UI，可还原上游版本或本仓库历史提交里的 `client.js`，并保留旧版工作区按钮的配套版本。

## 开发与测试

```sh
node --check client.js
npm test
# 等价的逐项离线测试：
node test/host.test.mjs        # /mode 命令、切换状态机、并发与修复
node test/host.roster.test.mjs # 名册解析、id 漂移、自定义 preset
node test/client.test.mjs      # slot 注册、回退入口、组件渲染
```

`npm test` 当前通过 65 项离线测试（26 + 32 + 7）。真实 DSH 中建议额外验证：已开始会话显示按钮、新会话隐藏、模式菜单可切换、运行中禁用、共享行溢出滚动、无行插件时回退行不推高桌宠。

## 目录结构

```text
├── client.js            # 客户端：模式按钮、菜单、共享行适配与独立回退
├── index.js             # Host：/mode 命令、agent preset 重新组合
├── cordis.patch.yml     # DSH bundle 注册
├── package.json
├── test/                # 离线契约与 host 测试
├── CUSTOMIZATIONS.md    # 本 fork 相对上游的完整改动
├── README.md            # 本文件
├── README.en.md         # English README
└── LICENSE              # MIT
```

## 致谢与许可

- 上游：[chentao326/dsh-four-modes](https://github.com/chentao326/dsh-four-modes)，原作者 chentao326。
- 本 fork：[C-Joe1/dsh-four-modes](https://github.com/C-Joe1/dsh-four-modes)。
- 配套插件：[dsh-composer-dock-row](https://github.com/C-Joe1/dsh-composer-dock-row)、[dsh-workspace-manager](https://github.com/C-Joe1/dsh-workspace-manager)。
- 许可：[MIT](./LICENSE)。
