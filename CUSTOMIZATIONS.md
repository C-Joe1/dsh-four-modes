# 自定义版本（C-Joe1 fork）

本仓库是 [chentao326/dsh-four-modes](https://github.com/chentao326/dsh-four-modes) 的个人维护 fork，基于上游 `v0.1.1` / `main`（提交 `e2d7392`），修改集中在 `client.js`。

## 相对上游的改动

- 模式切换按钮在已开始会话的输入框上方显示；新会话 hero 仍使用原生 preset 选择器。
- 模式按钮固定使用 DSH 原生 `agent-preset-outline` 图标和原生 chevron 箭头，不再随模式变化；采用原生描边圆角样式，高 32px，与输入卡片左边缘偏移 4px。
- 模式名本地化；读取完整预设名册，保留自定义预设并折叠历史兼容别名；菜单项不带图标，简介使用原生字号与颜色；菜单 portal 到 `document.body`，打开期间行/窗口滚动时自动关闭，避免悬空。
- 模型按模式记忆：用输入框右侧原生模型选择器改动后记到当前模式（`localStorage['dsh-four-modes.models.v1']`）。

### 与共享按钮行的集成（0.1.x 自定义版）

- 不再创建输入框上方的整行容器，也不再读取 `window.__dshWorkspaceMoveControl` 或监听 `dsh:workspace-move-control-changed`。
- 首选注册到 [C-Joe1/dsh-composer-dock-row](https://github.com/C-Joe1/dsh-composer-dock-row) 声明的子 slot `c-joe1.composer-dock-row.items`（id `four-modes`，order 20），与其他控件共享同一行。
- 未安装/未启用行插件时，自动回退到只含模式按钮的独立栈外宿主：行宿主插入在 `.composerStack` 正前方，不改变 stack 高度和桌宠位置。
- 通过 `ctx.slots.inject` / `ctx.slots.register` 的声明生命周期自动切换；HMR 重载不重复渲染。
- 行容器的单行布局、溢出滚动条、空白会话隐藏均由 `dsh-composer-dock-row` 统一负责；本仓库只保留自身按钮与回退壳样式。

## 安装（本 fork）

```sh
dsh plugin --profile desktop add github:C-Joe1/dsh-four-modes
dsh plugin --profile desktop add github:C-Joe1/dsh-workspace-manager
dsh plugin --profile desktop add github:C-Joe1/dsh-composer-dock-row
```

行插件为可选推荐项：不装它时，本插件的模式按钮仍可单独工作并且同样不会推动 DSH-Claude-Style 桌宠；安装后工作区按钮与模式按钮自动合并到同一可滚动行。安装或修改后刷新 DSH 页面（HMR 场景除外）。
