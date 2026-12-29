# 自定义版本（C-Joe1 fork）

本仓库是 [chentao326/dsh-four-modes](https://github.com/chentao326/dsh-four-modes) 的个人维护 fork，基于上游 `v0.1.1` / `main`（提交 `e2d7392`），修改集中在 `client.js`。

## 相对上游的改动

- 模式切换按钮注册到 `conversation.input.dock`，显示在已开始会话的输入框上方，并在同一行挂载工作区移动按钮。
- 模式按钮固定使用 DSH 原生 `agent-preset-outline` 图标和原生 `chevron-down-outline` 箭头，不再随模式变化。
- 按钮采用原生描边圆角样式：高 32px，与输入框卡片左边缘偏移 4px；按钮行与输入框之间额外保留 5px 间距（总间距 11px）。
- 旧会话中隐藏新会话 hero 行；模式名本地化；读取完整预设名册，保留自定义预设并折叠历史兼容别名；菜单项不带图标，简介使用原生字号与颜色。
- 工作区移动按钮由配套的自定义版本 [C-Joe1/dsh-workspace-manager](https://github.com/C-Joe1/dsh-workspace-manager) 提供：该插件设置 `window.__dshWorkspaceMoveControl`，本插件在输入框上方挂载它。两个插件需一起使用。

## 安装（本 fork）

```sh
dsh plugin --profile desktop add github:C-Joe1/dsh-four-modes
dsh plugin --profile desktop add github:C-Joe1/dsh-workspace-manager
```

安装后刷新 DSH 页面。修改插件时可直接安装本地目录，以链接方式接入。
