<div align="center">
  <img src="./icon.svg" width="72" alt="dsh-four-modes" />
  <h1>dsh-four-modes</h1>
  <p><b>Switch DeepSeek Harness agent modes in an already-started conversation</b></p>
  <p>Standard · PTC · Minimal · Creator — one native-style composer button, one <code>/mode</code> command</p>
  <p>
    <img alt="DSH" src="https://img.shields.io/badge/DSH-0.4.x-4d6bfe?style=flat-square" />
    <img alt="fork" src="https://img.shields.io/badge/fork-C--Joe1-2ea44f?style=flat-square" />
    <img alt="license" src="https://img.shields.io/badge/license-MIT-yellow?style=flat-square" />
  </p>
  <p><a href="./README.md">简体中文</a> | English</p>
</div>

> This is the C-Joe1 personal fork of [chentao326/dsh-four-modes](https://github.com/chentao326/dsh-four-modes) (based on upstream `v0.1.1` / `main` commit `e2d7392`). The mode-switching core is retained; the composer button, menu and shared-row integration were reworked. See [CUSTOMIZATIONS.md](./CUSTOMIZATIONS.md) for the full delta.

## What this fork adds

- **Shared dock row**: the mode button registers into [dsh-composer-dock-row](https://github.com/C-Joe1/dsh-composer-dock-row)'s child slot and shares one row with other composer controls.
- **No cross-plugin coupling**: removed the old `DockRow`, `window.__dshWorkspaceMoveControl` bridge and `dsh:workspace-move-control-changed` listener. The mode plugin no longer mounts the workspace button.
- **Standalone fallback**: without the row plugin, the mode button still appears in its own external host placed before `.composerStack`, so the composer stack height and DSH-Claude-Style mascot position are not changed.
- **Native-style button**: 32px tall, fixed DSH `agent-preset-outline` glyph and native chevron, neutral rounded outline with native hover/focus states.
- **Robust menu**: portaled to `document.body`, flips above when needed, disabled while a turn is running, closes when the row/window scrolls, and shows failure reasons.
- **Overflow-ready**: with the shared row plugin, buttons never shrink or wrap; overflow scrolls horizontally in one line with a thin scrollbar.

## Features

- Switch built-in agent presets mid-conversation without losing context.
- Composer chip shows the current mode; the open menu checks it and explains each option.
- `/mode` command for keyboard/automation use.
- Reads the live preset roster: keeps custom presets and tolerates the `ptc` / `code` id drift.
- Per-mode model memory (model + reasoning effort) in `localStorage['dsh-four-modes.models.v1']`.
- New-session hero still uses DSH's native preset picker; the chip is shown only for started conversations.

## Modes

| Mode | Preset id | Tool surface | Best for |
| --- | --- | --- | --- |
| **Standard** | `standard` | Files, shell, search, skills, plan, goals, subagents, workflows | Everyday coding |
| **PTC** | `code` (alias `ptc`) | Standard plus Code Mode SDK | Batch work and orchestration |
| **Minimal** | `minimal` | Persistent bash and file editor only | Small tasks, saving tokens |
| **Creator** | `cordis` | Standard plus Cordis inspection/plugin/preset authoring | Writing plugins and presets |

## Installation

Requirements: DSH (verified in this fork on DSH 0.4.x desktop), Node.js `>= 20`, and the `dsh` CLI.

```sh
# Mode switching only
dsh plugin --profile desktop add github:C-Joe1/dsh-four-modes
```

Recommended companions (all three give one shared row with workspace move + mode controls):

```sh
dsh plugin --profile desktop add github:C-Joe1/dsh-composer-dock-row
dsh plugin --profile desktop add github:C-Joe1/dsh-workspace-manager
dsh plugin --profile desktop add github:C-Joe1/dsh-four-modes
```

Refresh the DSH page after installing; restart DSH once if the chip still does not appear. For development, install a local directory with `dsh plugin --profile <name> add ./<dir>` and reload or let HMR pick up changes.

### Combinations

| Installed plugins | Mode button position | Notes |
| --- | --- | --- |
| `dsh-four-modes` only | Standalone fallback host | Only the mode button; `.composerStack` height and mascot stay unchanged |
| `dsh-four-modes` + `dsh-composer-dock-row` | Shared row | Joins other controls and uses single-line overflow scrolling |
| `dsh-four-modes` + `dsh-workspace-manager` without row | Two standalone fallback hosts | Two rows; neither moves the mascot |
| All three | Shared row | Workspace move first (order 10), mode second (order 20) |

## Usage

### Composer button

On an active conversation the button above the composer shows the current mode. Click it to open the menu: the current mode is checked, each row shows a one-line description (and remembered model if any), the button is disabled while a turn runs, and failures stay visible with their reason. `Escape`, clicking outside, or scrolling the row/window closes the menu.

### `/mode` command

| Command | Effect |
| --- | --- |
| `/mode` or `/mode list` | Show current mode and switchable presets |
| `/mode standard` | Switch to Standard |
| `/mode ptc` / `/mode code` | Switch to PTC (both ids accepted) |
| `/mode minimal` | Switch to Minimal |
| `/mode cordis` | Switch to Creator |
| `/mode next` | Cycle Standard → PTC → Minimal → Creator → Standard |

Display names, case-insensitive id prefixes and custom presets in the roster are accepted. Switching is refused while a turn is running.

### Per-mode model memory

Changing the model with DSH's native model picker records it for the current mode and reapplies it when switching back. Stored in `localStorage`, across sessions and restarts. Clearing site data resets it.

## Shared-row contract

- Child slot: `c-joe1.composer-dock-row.items` (`list`, `session` scope).
- Entry: `id: 'four-modes'`, `order: 20`.
- The row plugin owns geometry, single-line layout, empty hiding and overflow scrolling. This repository owns only the mode button and its standalone fallback shell.
- The fallback entry registers in native `conversation.input.dock` but renders only while the shared slot is undeclared. `ctx.slots.inject` / `ctx.slots.subscribe` switch automatically on load/unload without duplicate buttons.

## How it works

- Switching calls DSH's `agentPresets.recompose()`; the next request rebuilds tool declarations and the committed fact is logged as `agent-preset/selected`.
- Switches are serialized per session; a running turn is never changed mid-turn; failed attempts repair/record the actual binding.
- Roster rows come from DSH's live roster; fallback labels keep the four built-ins usable if the roster cannot be read.
- No conversation content is rewritten or deleted; model service configuration is not changed.

## Compatibility and limitations

- Target: DSH 0.4.x Web/Desktop, verified in this fork alongside DSH-Claude-Style 0.24.0. The upstream `engines.dsh` value is kept for compatibility, but shared-row integration targets the 0.4.x slot layout.
- Relies on DSH slots `conversation.input.dock`, `conversation.composer.bar` and `conversation.hero.agentPreset`; a DSH major change may require adaptation.
- If the shared row or composer DOM is unavailable, the standalone host takes over; if even the external anchor cannot be located it falls back to inline slot rendering with one `console.warn`, so the button remains usable.
- LTR only; RTL is not tested. No DSH core or DSH-Claude-Style private CSS is modified. No upstream PR is opened by this fork.
- Rollback: disable this plugin to get the native composer back, or restore the previous `client.js` from git history together with the matching workspace-manager version from before the split.

## Development and tests

```sh
node --check client.js
npm test
node test/host.test.mjs
node test/host.roster.test.mjs
node test/client.test.mjs
```

The offline suite currently passes 65 tests (26 host + 32 roster + 7 client contracts). In a live DSH, also check the active-conversation button, hidden blank state, menu switching, running-turn disable, overflow scrolling, and standalone fallback without moving the mascot.

## Repository layout

`client.js`, `index.js`, `cordis.patch.yml`, `package.json`, `test/`, `CUSTOMIZATIONS.md`, `README.md`, `README.en.md`, `LICENSE`.

## Credits and license

- Upstream: [chentao326/dsh-four-modes](https://github.com/chentao326/dsh-four-modes) by chentao326.
- This fork: [C-Joe1/dsh-four-modes](https://github.com/C-Joe1/dsh-four-modes).
- Companions: [dsh-composer-dock-row](https://github.com/C-Joe1/dsh-composer-dock-row), [dsh-workspace-manager](https://github.com/C-Joe1/dsh-workspace-manager).
- License: [MIT](./LICENSE).
