/**
 * dsh-four-modes — Client half (Web).
 *
 * Renders a compact mode control in the composer tool row
 * (`conversation.input.left`): the current mode name with a caret, opening a
 * four-item menu (标准 / PTC / 极简 / 创造). Switching goes through the Host
 * `/mode` command registered by the bundle's Host half, so a started task can
 * change mode too.
 *
 * The current mode comes from the live Session projection
 * (`projectionValues.agentPreset`), which the shipped preset surfaces also read.
 * The roster (`remote.agentPresets.list()`) supplies display names/descriptions,
 * so the control follows whichever preset ids this DSH version ships
 * (`code` vs `ptc` drift included).
 */
window.__ModuleLoader__.load({
  id: 'dsh-four-modes',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useEffect, useRef, useState } = React

    /**
     * Portal the popup to document.body when react-dom is on the platform seed,
     * so a composer ancestor with transform/overflow cannot clip it. Falls back
     * to inline rendering when the portal is unavailable.
     */
    let portalInto = null
    try {
      const ReactDOM = require('react-dom')
      if (ReactDOM !== null && typeof ReactDOM.createPortal === 'function') portalInto = (node, container) => ReactDOM.createPortal(node, container)
    } catch {
      // Inline fallback: popups and the standalone dock still render inside the composer.
    }
    let createPortal = portalInto === null ? (node) => node : (node) => portalInto(node, document.body)
    const useIsoLayoutEffect = typeof React.useLayoutEffect === 'function' ? React.useLayoutEffect : React.useEffect
    const ITEMS_SLOT = 'c-joe1.composer-dock-row.items'

    /** Popup sizing constants used to clamp and flip the menu inside the viewport. */
    const MENU_WIDTH = 288
    const MENU_EST_HEIGHT = 480

    /** localStorage key for per-mode model memory (versioned so a shape change is safe). */
    const MODELS_KEY = 'dsh-four-modes.models.v1'

    /**
     * Normalize a model selection to the provider/model/reasoning triple the
     * session API accepts. Anything incomplete collapses to null.
     * @param selection - raw selection from the projection or storage.
     * @returns the normalized selection, or null.
     */
    function normalizeModel(selection) {
      if (selection === null || typeof selection !== 'object') return null
      if (typeof selection.provider !== 'string' || selection.provider === '') return null
      if (typeof selection.model !== 'string' || selection.model === '') return null
      const out = { provider: selection.provider, model: selection.model }
      if (typeof selection.reasoningEffort === 'string' && selection.reasoningEffort !== '') {
        out.reasoningEffort = selection.reasoningEffort
      }
      return out
    }

    /**
     * Whether two selections denote the same model + effort.
     * @param a - first selection.
     * @param b - second selection.
     * @returns true when both normalize to the same triple.
     */
    function sameModel(a, b) {
      const left = normalizeModel(a)
      const right = normalizeModel(b)
      if (left === null || right === null) return false
      return left.provider === right.provider && left.model === right.model && (left.reasoningEffort ?? '') === (right.reasoningEffort ?? '')
    }

    /** Render one thrown value as a short message. */
    function messageOf(error) {
      return error instanceof Error ? error.message : String(error)
    }

    /** Reject after `ms` so a wedged Remote call cannot freeze the control. */
    function withTimeout(promise, ms) {
      return Promise.race([
        promise,
        new Promise((_, reject) => setTimeout(() => reject(new Error(`timeout ${ms}ms`)), ms)),
      ])
    }

    /**
     * The canonical storage key for a mode (bridges the `code`/`ptc` id drift).
     * @param rowOrId - roster row, fallback row, or raw id.
     * @returns the canonical mode id, or undefined.
     */
    function canonicalModeId(rowOrId) {
      if (rowOrId === undefined || rowOrId === null) return undefined
      const row = typeof rowOrId === 'string' ? { id: rowOrId } : rowOrId
      const fallback = fallbackOf(row)
      if (fallback !== undefined) return fallback.id
      return typeof row.id === 'string' && row.id !== '' ? row.id : undefined
    }

    /** Read the per-mode model memory, tolerating disabled/blocked storage. */
    function readModels() {
      try {
        const raw = localStorage.getItem(MODELS_KEY)
        if (raw === null || raw === '') return {}
        const parsed = JSON.parse(raw)
        return parsed !== null && typeof parsed === 'object' ? parsed : {}
      } catch {
        return {}
      }
    }

    /** Persist the per-mode model memory. */
    function writeModels(models) {
      try {
        localStorage.setItem(MODELS_KEY, JSON.stringify(models))
      } catch {
        // Storage is best-effort: the control keeps working without memory.
      }
    }

    /** Fallback order + copy for the four shipped modes (tolerant of id drift). */
    const FALLBACK_MODES = [
      {
        id: 'standard',
        match: ['standard'],
        glyph: '\u2699',
        zh: '标准模式',
        en: 'Standard',
        zhHint: '完整编码 Agent：文件、Shell、检索、Skills、计划、目标、子代理、工作流',
        enHint: 'Full coding agent: files, shell, search, skills, plan, goals, subagents, workflows',
      },
      {
        id: 'ptc',
        match: ['ptc', 'code'],
        glyph: '\u27e8\u27e9',
        zh: 'PTC 模式',
        en: 'PTC',
        zhHint: '标准能力 + Code Mode：用一段 TypeScript 程序组合多步工具调用',
        enHint: 'Standard abilities + Code Mode: compose many tool calls in one typed program',
      },
      {
        id: 'minimal',
        match: ['minimal'],
        glyph: '\u00b7',
        zh: '极简模式',
        en: 'Minimal',
        zhHint: '仅持久 Bash 与文件编辑器，最小提示词前缀',
        enHint: 'Persistent bash + editor only, the smallest stable prompt prefix',
      },
      {
        id: 'cordis',
        match: ['cordis'],
        glyph: '\u2726',
        zh: '创造模式',
        en: 'Creator',
        zhHint: '标准能力 + Cordis 运行时检查、插件实验与 preset 创作',
        enHint: 'Standard abilities + Cordis inspection, plugin experiments and preset authoring',
      },
    ]

    /** Native-localized copy for roster rows whose name is only a raw id. */
    const LOCALIZED_ROSTER_ROWS = {
      chat: {
        zh: '聊天模式',
        en: 'Chat mode',
        zhHint: '接近 DeepSeek 网页端的对话体验：按需联网搜索、阅读链接后作答。不读写文件，也不运行命令。',
        enHint: 'A conversation close to DeepSeek Chat on the web. It searches the web and reads links as needed, and does not read or change files or run commands.',
      },
    }

    /** Localized copy for a roster row that ships without translated name/description. */
    function localizedRowOf(row) {
      const id = String(row?.id ?? '').toLowerCase()
      return LOCALIZED_ROSTER_ROWS[id]
    }

    /** True when the page language is Chinese. */
    function isZh() {
      try {
        const lang = document.documentElement.lang || (typeof navigator !== 'undefined' ? navigator.language : '') || ''
        return lang.toLowerCase().startsWith('zh')
      } catch {
        return false
      }
    }

    /**
     * Translate one locale-sensitive pair.
     * @param zh - Chinese text.
     * @param en - English text.
     * @returns the current-language text.
     */
    function pick(zh, en) {
      return isZh() ? zh : en
    }

    /**
     * Map one roster row onto its fallback descriptor.
     * @param row - roster row ({ id, name?, description? }).
     * @returns the fallback mode, or undefined for a custom preset.
     */
    function fallbackOf(row) {
      const id = String(row?.id ?? '').toLowerCase()
      return FALLBACK_MODES.find((mode) => mode.match.includes(id))
    }

    /**
     * The display name of a roster row.
     * @param row - roster row.
     * @returns the localized display name.
     */
    function nameOf(row) {
      const localized = localizedRowOf(row)
      if (localized !== undefined) return pick(localized.zh, localized.en)
      if (typeof row?.name === 'string' && row.name !== '') return row.name
      const fallback = fallbackOf(row)
      if (fallback !== undefined) return pick(fallback.zh, fallback.en)
      return String(row?.id ?? '')
    }

    /**
     * The one-line hint of a roster row.
     * @param row - roster row.
     * @returns the localized hint.
     */
    function hintOf(row) {
      const localized = localizedRowOf(row)
      if (localized !== undefined) return pick(localized.zhHint, localized.enHint)
      if (typeof row?.description === 'string' && row.description !== '') return row.description
      const fallback = fallbackOf(row)
      if (fallback !== undefined) return pick(fallback.zhHint, fallback.enHint)
      return ''
    }

    /**
     * The glyph of a roster row.
     * @param row - roster row.
     * @returns a single-character glyph.
     */
    function glyphOf(row) {
      const fallback = fallbackOf(row)
      if (fallback !== undefined) return fallback.glyph
      return '\u25c6'
    }

    /**
     * Order the roster: the four shipped modes first (in canonical order), then
     * any custom preset so it stays reachable.
     * @param rows - usable roster rows.
     * @returns ordered rows.
     */
    function orderRows(rows) {
      const out = []
      const taken = new Set()
      for (const mode of FALLBACK_MODES) {
        const row = rows.find((candidate) => mode.match.includes(String(candidate?.id ?? '').toLowerCase()))
        if (row !== undefined && !taken.has(row.id)) {
          out.push(row)
          taken.add(row.id)
        }
      }
      for (const row of rows) {
        if (!taken.has(row.id)) out.push(row)
      }
      return out
    }

    /**
     * Whether one row represents the given live preset id.
     *
     * The live projection reports the real preset id (`code` on this DSH line),
     * while the fallback list names the mode `ptc`; the alias table bridges that
     * drift so the chip never falls back to the wrong label before the roster
     * arrives.
     *
     * @param row - roster row or fallback row.
     * @param id - the live/current preset id.
     * @returns true when the row denotes that mode.
     */
    function matchesMode(row, id) {
      if (typeof id !== 'string' || id === '') return false
      const wanted = id.toLowerCase()
      if (String(row?.id ?? '').toLowerCase() === wanted) return true
      const fallback = fallbackOf(row)
      return fallback !== undefined && fallback.match.includes(wanted)
    }

    // The native agent-preset icon, shared by every mode on the composer chip.
    const PRESET_ICON_SVG = "<svg width=\"16\" height=\"16\" xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 16 16\" fill=\"none\" stroke-width=\"1\"><path d=\"M6.51867 12.3282C7.29816 12.6011 8.16475 12.6514 9.02269 12.4216C9.57879 12.2726 10.0784 12.0185 10.5087 11.6888C10.7819 12.0555 11.1606 12.3304 11.5913 12.4805C10.9688 13.029 10.2149 13.4478 9.35911 13.6771C8.13946 14.0038 6.90632 13.8971 5.82126 13.4533C6.15821 13.1562 6.4021 12.7652 6.51867 12.3282ZM9.17629 2.89409C11.1101 3.34433 12.739 4.81872 13.2889 6.87043C13.4219 7.3665 13.4811 7.8649 13.4774 8.35466C13.0924 8.13213 12.6422 8.01837 12.1741 8.05276L12.1711 8.05257C12.1539 7.77199 12.109 7.48889 12.0334 7.20684C11.6363 5.72533 10.5048 4.6372 9.13549 4.22844C9.25559 3.87667 9.29214 3.49087 9.22309 3.09892C9.2108 3.02922 9.19451 2.96108 9.17629 2.89409ZM4.7311 3.89107L4.78302 4.11879C4.87648 4.4488 5.04146 4.74263 5.25579 4.98896C3.98078 6.01355 3.35848 7.72904 3.8089 9.41059C3.81828 9.44559 3.82866 9.48025 3.83885 9.51479C3.38217 9.61268 2.98548 9.84137 2.68107 10.1556C2.63414 10.022 2.5897 9.88632 2.55244 9.74726C1.93301 7.43489 2.86717 5.07173 4.71504 3.76697L4.7311 3.89107Z\" fill=\"currentColor\"></path><path vector-effect=\"non-scaling-stroke\" d=\"M7.99136 5.28105C8.87501 5.28105 9.59136 4.56471 9.59136 3.68105C9.59136 2.7974 8.87501 2.08105 7.99136 2.08105C7.1077 2.08105 6.39136 2.7974 6.39136 3.68105C6.39136 4.56471 7.1077 5.28105 7.99136 5.28105Z\" stroke=\"currentColor\"></path><path vector-effect=\"non-scaling-stroke\" d=\"M3.94009 12.9417C4.82374 12.9417 5.54009 12.2254 5.54009 11.3417C5.54009 10.458 4.82374 9.7417 3.94009 9.7417C3.05643 9.7417 2.34009 10.458 2.34009 11.3417C2.34009 12.2254 3.05643 12.9417 3.94009 12.9417Z\" stroke=\"currentColor\"></path><path vector-effect=\"non-scaling-stroke\" d=\"M12.0851 12.9417C12.9688 12.9417 13.6851 12.2254 13.6851 11.3417C13.6851 10.458 12.9688 9.7417 12.0851 9.7417C11.2015 9.7417 10.4851 10.458 10.4851 11.3417C10.4851 12.2254 11.2015 12.9417 12.0851 12.9417Z\" stroke=\"currentColor\"></path></svg>"
    const CHEVRON_ICON_SVG = "<svg width=\"12\" height=\"12\" xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"1 1 14 14\" fill=\"none\" stroke-width=\"1\"><path vector-effect=\"non-scaling-stroke\" d=\"M4 6L7.29289 9.29289C7.68342 9.68342 8.31658 9.68342 8.70711 9.29289L12 6\" stroke=\"currentColor\"></path></svg>"

    /** Stylesheet installed once per page and removed with the plugin. */
    const STYLE_ID = 'dsh-four-modes/styles'
    const CSS = `
      .dshfm-anchor { display: inline-flex; align-items: center; min-width: 0; flex: 0 0 auto; }
      .dshfm-solo-anchor { display: none !important; }
      .dshfm-solo-row {
        position: relative; left: 4px; box-sizing: border-box; display: block; flex: none;
        height: 32px;
        width: calc(100% - var(--dsh-composer-side-clearance, 0px) * 2);
        max-width: var(--dsh-composer-card-max-width, 100%);
        margin: 0 auto 5px; padding: 0; min-width: 0;
      }
      .dshfm-solo-row--inline { margin-bottom: -1px; }
      .dshfm-solo-row--empty { height: 0; margin: 0; overflow: hidden; pointer-events: none; }
      .dshfm-solo-viewport {
        box-sizing: border-box; display: flex; flex-direction: row; flex-wrap: nowrap;
        align-items: center; gap: 6px; width: 100%; height: 32px; min-width: 0;
        overflow-x: auto; overflow-y: hidden; scrollbar-width: none; -ms-overflow-style: none;
      }
      .dshfm-solo-viewport::-webkit-scrollbar { display: none; width: 0; height: 0; }
      .dshfm-solo-viewport > * { flex: 0 0 auto; }
      .dshfm-chip {
        display: inline-flex; align-items: center; gap: 6px;
        height: 32px; padding: 0 10px;
        border: 1px solid var(--dsw-alias-border-l2, var(--dsw-alias-border-secondary, rgba(127, 127, 127, 0.28)));
        border-radius: 8px;
        background: var(--dsw-alias-bg-layer-1, var(--dsw-alias-bg-elevated, #1f1f1f));
        color: var(--dsw-alias-label-primary, #e5e5e5);
        font-size: 13px; font-weight: 500; line-height: 20px;
        cursor: pointer; transition: background 120ms ease, border-color 120ms ease, opacity 120ms ease;
        white-space: nowrap; max-width: 260px;
      }
      .dshfm-chip:hover:not(:disabled), .dshfm-chip[aria-expanded="true"] {
        background: var(--dsw-alias-interactive-bg-hover, rgba(127, 127, 127, 0.18));
        border-color: var(--dsw-alias-border-l3, var(--dsw-alias-border-l2, rgba(127, 127, 127, 0.35)));
      }
      .dshfm-chip:focus-visible { outline: 2px solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary)); outline-offset: 2px; }
      .dshfm-chip:disabled { cursor: default; opacity: 0.55; }
      .dshfm-chip-glyph { flex: none; display: inline-flex; align-items: center; justify-content: center; width: 16px; height: 16px; color: var(--dsw-alias-label-primary, #e5e5e5); }
      .dshfm-chip-glyph svg { display: block; width: 16px; height: 16px; }
      .dshfm-chip-name { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
      .dshfm-caret { flex: none; display: inline-flex; align-items: center; justify-content: center; width: 12px; height: 12px; color: var(--dsw-alias-label-tertiary, var(--dsw-alias-label-secondary, #9ca3af)); }
      .dshfm-caret svg { display: block; width: 12px; height: 12px; }
      .dshfm-menu {
        position: fixed; z-index: 2147483000; width: 280px; max-width: min(280px, calc(100vw - 16px));
        padding: 4px; border-radius: 8px; overflow-y: auto;
        background: var(--dsw-alias-bg-elevated, var(--dsw-alias-bg-base, #fff));
        border: 1px solid var(--dsw-alias-border-secondary, #e5e5e5);
        box-shadow: 0 6px 24px rgba(0, 0, 0, 0.16);
        font-size: 13px; color: var(--dsw-alias-label-primary, #1f1f1f);
      }
      .dshfm-item {
        display: flex; align-items: flex-start; width: 100%;
        padding: 6px 8px; border: none; border-radius: 6px;
        background: transparent; color: inherit; text-align: left; cursor: pointer;
        font-size: 13px;
      }
      .dshfm-item:hover:not(:disabled) { background: color-mix(in srgb, currentColor 14%, transparent); }
      .dshfm-item:disabled { cursor: default; opacity: 0.55; }
      .dshfm-item[data-active="true"] { background: var(--dsw-alias-state-business-tertiary, #eef4ff); }
      .dshfm-item-main { flex: 1 1 auto; min-width: 0; }
      .dshfm-item-name { font-weight: 600; }
      .dshfm-item-hint { font-size: 12px; color: var(--dsw-alias-label-caption, rgba(127, 127, 127, 0.95)); margin-top: 2px; line-height: 16px; }
      .dshfm-item-check { flex: none; width: 14px; text-align: center; opacity: 0.9; }
      .dshfm-status {
        margin: 2px 6px 6px; padding: 4px 6px; border-radius: 4px;
        font-size: 11px; line-height: 1.4; word-break: break-word;
      }
      .dshfm-status[data-kind="ok"] {
        color: var(--dsw-alias-state-success-primary, #52c41a);
        background: color-mix(in srgb, var(--dsw-alias-state-success-primary, #52c41a) 8%, transparent);
      }
      .dshfm-status[data-kind="err"] {
        color: var(--dsw-alias-state-error-primary, #ff4d4f);
        background: color-mix(in srgb, var(--dsw-alias-state-error-primary, #ff4d4f) 8%, transparent);
      }
      .dshfm-error {
        margin: 4px 6px 2px; padding: 5px 6px; border-radius: 4px; font-size: 11px;
        color: var(--dsw-alias-state-error-primary, #ff4d4f);
        background: color-mix(in srgb, var(--dsw-alias-state-error-primary, #ff4d4f) 8%, transparent);
        word-break: break-word;
      }
    `

    /**
     * Install the stylesheet once and hand back its disposer.
     * @returns a cleanup function.
     */
    function installStyle() {
      if (document.getElementById(STYLE_ID) !== null) return () => {}
      const node = document.createElement('style')
      node.id = STYLE_ID
      node.textContent = CSS
      document.head.appendChild(node)
      return () => {
        node.remove()
      }
    }

    /** Subscribe to whether the shared row plugin has declared its child slot. */
    function useSharedRowDeclared(ctx) {
      const [declared, setDeclared] = React.useState(() => {
        try { return typeof ctx.slots.spec === 'function' && ctx.slots.spec(ITEMS_SLOT) !== undefined } catch { return false }
      })
      React.useEffect(() => {
        let active = true
        const sync = () => {
          if (!active) return
          let next = false
          try { next = typeof ctx.slots.spec === 'function' && ctx.slots.spec(ITEMS_SLOT) !== undefined } catch {}
          setDeclared((prev) => (prev === next ? prev : next))
        }
        sync()
        let unsubscribe
        try { unsubscribe = typeof ctx.slots.subscribe === 'function' ? ctx.slots.subscribe(ITEMS_SLOT, sync) : undefined } catch {}
        return () => {
          active = false
          if (typeof unsubscribe === 'function') unsubscribe()
        }
      }, [ctx])
      return declared
    }

    function findComposerMount(anchor) {
      if (!anchor || typeof anchor.closest !== 'function') return null
      const seat = anchor.closest('[data-composer-seat]')
      if (!seat) return null
      const wrapper = anchor.closest('[data-chain-overlay-fallback="conversation.composer"]')
      const container = wrapper !== null && seat.contains(wrapper) ? wrapper : seat
      let node = anchor
      while (node !== null && node.parentElement !== container) node = node.parentElement
      if (node === null || node === container) return null
      return { container, stack: node }
    }

    function hasVisibleControl(viewport) {
      if (!viewport) return false
      for (const el of viewport.querySelectorAll('*')) {
        let style
        try { style = window.getComputedStyle(el) } catch { continue }
        if (!style || style.display === 'none' || style.display === 'contents' || style.visibility === 'hidden') continue
        const rect = el.getBoundingClientRect()
        if (rect.width > 0.5 && rect.height > 0.5) return true
      }
      return false
    }

    /**
     * Standalone fallback used only when dsh-composer-dock-row is not loaded.
     * It still mounts its single-control host before .composerStack, so the
     * mascot anchored to the stack top stays put even without the row plugin.
     */
    function createStandaloneRow(ctx, Control) {
      return function StandaloneDock(props) {
        const shared = useSharedRowDeclared(ctx)
        const anchorRef = React.useRef(null)
        const viewportRef = React.useRef(null)
        const hostRef = React.useRef(null)
        const inlineHostRef = React.useRef(null)
        const [host, setHost] = React.useState(null)
        const [inline, setInline] = React.useState(portalInto === null)
        const [rowVisible, setRowVisible] = React.useState(false)
        const useSessions = props.useSessions
        const sessionId = props.sessionId
        const allow = typeof useSessions === 'function'
          ? useSessions((state) => {
              const values = state === undefined ? undefined : state.byId?.[sessionId]?.projectionValues
              return values?.sessionListMetadata?.blank === false
            })
          : true

        useIsoLayoutEffect(() => {
          if (!allow || shared || typeof document === 'undefined') return undefined
          if (portalInto === null) {
            setInline(true)
            return undefined
          }
          const anchor = anchorRef.current
          const target = findComposerMount(anchor)
          if (target === null) {
            setInline(true)
            return undefined
          }
          const el = document.createElement('div')
          el.className = 'dshfm-solo-row dshfm-solo-row--empty'
          el.setAttribute('data-dshfm-solo-row', '')
          el.setAttribute('aria-hidden', 'true')
          target.container.insertBefore(el, target.stack)
          hostRef.current = el
          setHost(el)
          const ensure = () => {
            const next = findComposerMount(anchor)
            if (next === null) return
            if (el.parentElement !== next.container || el.nextSibling !== next.stack) next.container.insertBefore(el, next.stack)
          }
          const observer = typeof MutationObserver === 'function' ? new MutationObserver(() => { try { ensure() } catch {} }) : null
          observer?.observe(target.container, { childList: true })
          const seat = anchor.closest('[data-composer-seat]')
          const seatObserver = seat !== null && typeof MutationObserver === 'function'
            ? new MutationObserver(() => { try { ensure() } catch {} })
            : null
          seatObserver?.observe(seat, { childList: true })
          return () => {
            observer?.disconnect()
            seatObserver?.disconnect()
            if (hostRef.current === el) hostRef.current = null
            el.remove()
            setHost(null)
          }
        }, [allow, shared])

        useIsoLayoutEffect(() => {
          if (inline || host === null) return
          const show = allow && !shared && rowVisible
          host.classList.toggle('dshfm-solo-row--empty', !show)
          if (show) {
            host.removeAttribute('aria-hidden')
            host.inert = false
          } else {
            host.setAttribute('aria-hidden', 'true')
            host.inert = true
          }
        }, [inline, host, allow, shared, rowVisible])

        useIsoLayoutEffect(() => {
          const viewport = viewportRef.current
          if (shared || !allow || viewport === null) {
            setRowVisible(false)
            return undefined
          }
          let disposed = false
          let raf = 0
          const measure = () => {
            raf = 0
            if (disposed) return
            const vp = viewportRef.current
            if (vp === null) return
            const visible = hasVisibleControl(vp)
            setRowVisible((prev) => (prev === visible ? prev : visible))
          }
          const schedule = () => {
            if (disposed || raf !== 0) return
            raf = typeof requestAnimationFrame === 'function' ? requestAnimationFrame(measure) : setTimeout(measure, 0)
          }
          measure()
          const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(schedule) : null
          ro?.observe(viewport)
          const mo = typeof MutationObserver === 'function' ? new MutationObserver(schedule) : null
          mo?.observe(viewport, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['class', 'style', 'hidden'] })
          if (document.fonts && document.fonts.ready && typeof document.fonts.ready.then === 'function') document.fonts.ready.then(schedule).catch(() => {})
          return () => {
            disposed = true
            if (raf !== 0) {
              if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(raf)
              else clearTimeout(raf)
              raf = 0
            }
            ro?.disconnect()
            mo?.disconnect()
          }
        }, [allow, shared, inline, host])

        if (shared) return null
        const anchor = h('span', { ref: anchorRef, className: 'dshfm-solo-anchor', 'aria-hidden': 'true' })
        if (!allow) return anchor
        const body = h('div', { className: 'dshfm-solo-viewport', ref: viewportRef }, h(Control, props))
        if (inline) {
          const show = rowVisible
          return h(
            React.Fragment,
            null,
            anchor,
            h(
              'div',
              {
                ref: inlineHostRef,
                className: 'dshfm-solo-row dshfm-solo-row--inline' + (show ? '' : ' dshfm-solo-row--empty'),
                'aria-hidden': show ? undefined : 'true',
                inert: show ? undefined : true,
              },
              body,
            ),
          )
        }
        if (host !== null && portalInto !== null) {
          return h(React.Fragment, null, anchor, portalInto(body, host))
        }
        return anchor
      }
    }

    /**
     * Build the slot component over one plugin context.
     * @param ctx - the Client plugin context (carries the `remote` facade).
     * @returns the React component registered into `conversation.input.left`.
     */
    function createControl(ctx) {
      /** Read the Remote facade lazily: namespaces mount after apply. */
      function remoteOf() {
        // `inject: ['remote']` exposes the facade as ctx.remote; ctx.get('remote')
        // is the generic service lookup kept as a fallback.
        try {
          if (ctx.remote !== undefined && ctx.remote !== null) return ctx.remote
        } catch {
          // fall through to the service lookup
        }
        try {
          return ctx.get('remote')
        } catch {
          return undefined
        }
      }

      return function FourModesControl(props) {
        const sessionId = typeof props.sessionId === 'string' && props.sessionId !== '' ? props.sessionId : undefined
        const useSessions = props.useSessions

        const liveId = useSessions((state) => {
          const value = state === undefined ? undefined : state.byId?.[sessionId]?.projectionValues?.agentPreset
          return typeof value === 'string' && value !== '' ? value : undefined
        })
        const running = useSessions((state) => (state === undefined ? false : state.byId?.[sessionId]?.running === true))
        // The new-session hero already has the native preset picker; keep this chip for started conversations only.
        const showInComposer = useSessions((state) => {
          const values = state === undefined ? undefined : state.byId?.[sessionId]?.projectionValues
          return values?.sessionListMetadata?.blank === false
        })

        const [rows, setRows] = useState(null)
        const [open, setOpen] = useState(false)
        const [busy, setBusy] = useState(false)
        const [error, setError] = useState(null)
        const [note, setNote] = useState(null)
        const [picked, setPicked] = useState(undefined)
        const [anchor, setAnchor] = useState(null)

        const rootRef = useRef(null)
        const aliveRef = useRef(true)
        const busyRef = useRef(false)
        /** The session this render belongs to; async callbacks compare against it. */
        const sessionIdRef = useRef(sessionId)
        sessionIdRef.current = sessionId

        // Live model selection of this session (projection owned by model-selection).
        const useProjection = typeof props.useProjection === 'function' ? props.useProjection : () => undefined
        const modelProjection = useProjection('modelSelection')
        const currentModel = normalizeModel(modelProjection && (modelProjection.next ?? modelProjection.lastUsed))

        /** Per-mode model memory, loaded once from localStorage. */
        const modelsRef = useRef(readModels())
        /** Last model observed for this session, to detect a user-made change. */
        const lastModelRef = useRef(undefined)
        /** True while this plugin is itself applying a remembered model. */
        const pendingModelRef = useRef(false)

        useEffect(() => {
          aliveRef.current = true
          const cleanupStyle = installStyle()
          return () => {
            aliveRef.current = false
            cleanupStyle()
          }
        }, [])

        // The composer is session-scoped and may be reused across sessions; drop
        // optimistic state so the chip never shows a mode from another session.
        // Busy must reset too, or an in-flight request for the old session could
        // leave the new session's chip disabled.
        useEffect(() => {
          setPicked(undefined)
          setOpen(false)
          setError(null)
          setNote(null)
          busyRef.current = false
          setBusy(false)
          lastModelRef.current = undefined
          pendingModelRef.current = false
        }, [sessionId])

        // Load the live roster once per mount; a failure still leaves the four
        // shipped modes usable through the fallback copy.
        useEffect(() => {
          let cancelled = false
          async function load() {
            const remote = remoteOf()
            const roster = remote === undefined ? undefined : remote.agentPresets
            if (roster === undefined || typeof roster.list !== 'function') return
            try {
              const result = await roster.list()
              if (cancelled || !aliveRef.current) return
              if (result !== undefined && result.ok === true) {
                const presets = Array.isArray(result.value?.presets) ? result.value.presets : []
                // Keep the roster's own order so the menu mirrors the app's preset list.
                const usable = presets.filter((row) => row !== null && typeof row === 'object' && typeof row.broken !== 'string')
                // Like the native menu, fold legacy alias rows when the current preset with the same base name exists.
                const legacySuffix = /（历史兼容\s*[·・]\s*[^）]+）\s*$/
                const baseName = (row) => {
                  const name = typeof row?.name === 'string' ? row.name.trim() : ''
                  const match = name.match(legacySuffix)
                  return match === null ? undefined : name.slice(0, match.index).trim()
                }
                setRows(usable.filter((row) => {
                  const base = baseName(row)
                  if (base === undefined) return true
                  return !usable.some((other) => other !== row && typeof other?.name === 'string' && other.name.trim() === base)
                }))
              } else if (result !== undefined && result.error?.code === 'gateway/invocation-unavailable') {
                setRows([])
              }
            } catch {
              // Keep the fallback list; the composer control must never throw.
            }
          }
          load()
          return () => {
            cancelled = true
          }
        }, [])

        // Close the menu on an outside click or Escape.
        useEffect(() => {
          if (!open) return undefined
          function onPointerDown(event) {
            const target = event.target
            if (rootRef.current === null) return
            if (rootRef.current.contains(target)) return
            if (target instanceof Element && target.closest('.dshfm-menu') !== null) return
            setOpen(false)
          }
          function onKeyDown(event) {
            if (event.key === 'Escape') setOpen(false)
          }
          function onScroll(event) {
            const target = event.target
            if (target instanceof Element && target.closest('.dshfm-menu') !== null) return
            setOpen(false)
          }
          function onResize() { setOpen(false) }
          document.addEventListener('mousedown', onPointerDown, true)
          document.addEventListener('keydown', onKeyDown, true)
          window.addEventListener('scroll', onScroll, true)
          window.addEventListener('resize', onResize)
          return () => {
            document.removeEventListener('mousedown', onPointerDown, true)
            document.removeEventListener('keydown', onKeyDown, true)
            window.removeEventListener('scroll', onScroll, true)
            window.removeEventListener('resize', onResize)
          }
        }, [open])

        const effectiveRows = rows !== null && rows.length > 0 ? rows : FALLBACK_MODES.map((mode) => ({ id: mode.id, name: pick(mode.zh, mode.en) }))
        const effectiveId = picked !== undefined ? picked : liveId
        const currentRow =
          effectiveRows.find((row) => matchesMode(row, effectiveId)) ??
          effectiveRows.find((row) => effectiveId !== undefined && String(row.id) === String(effectiveId)) ??
          (typeof effectiveId === 'string' && effectiveId !== '' ? { id: effectiveId, name: effectiveId } : effectiveRows[0])

        // Learn the user's per-mode model choice: when the live model changes
        // without this plugin initiating it, remember it for the active mode.
        useEffect(() => {
          if (currentModel === null) return
          if (pendingModelRef.current) {
            // Our own selectModel landed; just resync the baseline.
            pendingModelRef.current = false
            lastModelRef.current = currentModel
            return
          }
          if (lastModelRef.current !== undefined && sameModel(lastModelRef.current, currentModel)) return
          lastModelRef.current = currentModel
          const modeId = canonicalModeId(effectiveId ?? liveId)
          if (modeId === undefined) return
          modelsRef.current = { ...modelsRef.current, [modeId]: currentModel }
          writeModels(modelsRef.current)
        }, [currentModel, effectiveId, liveId])

        /** Toggle the popup and record its screen anchor. */
        function toggleOpen() {
          if (open) {
            setOpen(false)
            return
          }
          const rect = rootRef.current === null ? null : rootRef.current.getBoundingClientRect()
          setAnchor(rect === null ? null : { left: rect.left, top: rect.top, bottom: rect.bottom })
          // A fresh open never shows a stale failure from an earlier attempt.
          setError(null)
          setNote(null)
          setOpen(true)
        }

        /**
         * Switch this task's mode through the Host `/mode` command.
         * @param id - target preset id.
         */
        async function switchTo(id) {
          if (busyRef.current) return
          // Bind the async flow to the session that started it: if the composer
          // switches sessions mid-flight, its result must not leak into the new one.
          const requestSession = sessionId
          const stillCurrent = () => sessionIdRef.current === requestSession
          if (sessionId === undefined) {
            setError(pick('当前没有活动会话', 'No active session'))
            setNote({ kind: 'err', text: pick('无会话', 'No session') })
            setOpen(false)
            return
          }
          const remote = remoteOf()
          const commands = remote === undefined ? undefined : remote.commands
          if (commands === undefined || typeof commands.execute !== 'function') {
            setError(pick('/mode 命令不可用（Host 半侧未生效）', 'The /mode command is unavailable'))
            setNote({ kind: 'err', text: pick('命令不可用', 'No command') })
            setOpen(false)
            return
          }
          busyRef.current = true
          setBusy(true)
          setError(null)
          setNote(null)
          try {
            const result = await withTimeout(commands.execute(sessionId, `/mode ${id}`, []), 15000)
            if (!aliveRef.current || !stillCurrent()) return
            if (result === undefined || result.ok !== true) {
              const reason =
                result !== undefined && result.error !== undefined
                  ? `${result.error.code ?? ''}${result.error.message === undefined ? '' : `: ${result.error.message}`}`
                  : 'remote call failed'
              setError(pick(`切换失败：Remote 调用失败（${reason}）`, `Switch failed: ${reason}`))
              setNote({ kind: 'err', text: pick('切换失败', 'Failed') })
              return
            }
            const execution = result.value
            if (execution === undefined) {
              setError(pick('/mode 命令未注册（Host 半侧未生效）', 'The /mode command is not registered'))
              setNote({ kind: 'err', text: pick('命令未注册', 'No command') })
              return
            }
            const outcome = execution.result
            if (outcome === undefined || outcome.kind !== 'success') {
              setError(typeof outcome?.text === 'string' && outcome.text !== '' ? outcome.text : pick('切换失败', 'Switch failed'))
              setNote({ kind: 'err', text: pick('切换失败', 'Failed') })
              return
            }
            setPicked(id)
            // Success is silent: the chip already shows the new mode, and the menu
            // closes. Failures keep the menu open so the reason is visible.
            setOpen(false)
            // Apply this mode's remembered model, if any. The mode switch already
            // committed; a model failure only annotates the chip title.
            const targetId = canonicalModeId(effectiveRows.find((row) => matchesMode(row, id)) ?? { id })
            const saved = targetId === undefined ? undefined : modelsRef.current[targetId]
            const session = remote === undefined ? undefined : remote.session
            if (saved !== undefined && session !== undefined && typeof session.selectModel === 'function') {
              pendingModelRef.current = true
              try {
                const modelResult = await withTimeout(
                  session.selectModel({
                    sessionId,
                    provider: saved.provider,
                    model: saved.model,
                    ...(saved.reasoningEffort === undefined ? {} : { reasoningEffort: saved.reasoningEffort }),
                  }),
                  8000,
                )
                if (modelResult !== undefined && modelResult.ok === false) {
                  throw new Error(modelResult.error?.message ?? 'model-unavailable')
                }
                if (aliveRef.current) lastModelRef.current = saved
              } catch (modelError) {
                pendingModelRef.current = false
                // The mode switch already succeeded; the model memory is
                // best-effort. Log it instead of surfacing another warning.
                console.warn('[dsh-four-modes] remembered model did not apply:', modelError)
              }
            }
          } catch (err) {
            if (aliveRef.current && stillCurrent()) {
              setError(err instanceof Error ? err.message : String(err))
              setNote({ kind: 'err', text: pick('切换失败', 'Failed') })
            }
          } finally {
            busyRef.current = false
            if (aliveRef.current && stillCurrent()) {
              setBusy(false)
            }
          }
        }

        if (!showInComposer) return null

        const disabled = sessionId === undefined || running || busy
        const label = nameOf(currentRow)

        /**
         * Place the popup inside the viewport: below the chip when that fits,
         * flipped above when the composer sits near the window bottom (the
         * composer toolbar lives at the very bottom, so this is the normal case).
         */
        function menuStyle() {
          if (anchor === null) return undefined
          const vw = window.innerWidth
          const vh = window.innerHeight
          const left = Math.max(8, Math.min(anchor.left, vw - MENU_WIDTH - 8))
          const below = vh - anchor.bottom - 10
          const above = anchor.top - 10
          if (below >= MENU_EST_HEIGHT || below >= above) {
            return { left: `${left}px`, top: `${anchor.bottom + 6}px`, maxHeight: `${Math.max(160, below)}px` }
          }
          return { left: `${left}px`, bottom: `${vh - anchor.top + 6}px`, maxHeight: `${Math.max(160, above)}px` }
        }

        const chipTitle =
          (running
            ? pick('任务执行中，结束后可切换模式', 'Task running — switch after the turn ends')
            : pick('切换本任务的 Agent 预设', 'Switch this task’s agent preset')) +
          (error === null ? '' : `\n${error}`)

        // The chip is deliberately static: no color flash, no text swap. The
        // result of the last switch is shown inside the menu instead.
        const chip = h(
          'button',
          {
            type: 'button',
            className: 'dshfm-chip',
            disabled,
            onClick: toggleOpen,
            title: chipTitle,
            'aria-haspopup': 'menu',
            'aria-expanded': open ? 'true' : 'false',
            'aria-label': pick(`当前模式：${label}，点击切换`, `Current mode: ${label}, click to switch`),
          },
          h('span', { className: 'dshfm-chip-glyph', 'aria-hidden': 'true', dangerouslySetInnerHTML: { __html: PRESET_ICON_SVG } }),
          h('span', { className: 'dshfm-chip-name' }, label),
          h('span', { className: 'dshfm-caret', 'aria-hidden': 'true', dangerouslySetInnerHTML: { __html: CHEVRON_ICON_SVG } }),
        )

        // Static status shown inside the menu (the chip never flashes). Success is
        // deliberately silent, so every reachable status is a failure.
        const statusText = error !== null ? `⚠ ${error}` : note === null ? null : `⚠ ${note.text}`
        const statusKind = 'err'

        const menu = open
          ? h(
              'div',
              { className: 'dshfm-menu', role: 'menu', style: menuStyle() },
              statusText === null ? null : h('div', { className: 'dshfm-status', 'data-kind': statusKind }, statusText),
              effectiveRows.map((row) => {
                const id = String(row.id)
                const active = matchesMode(row, effectiveId)
                const remembered = modelsRef.current[canonicalModeId(row)]
                const hint = hintOf(row)
                const hintText = remembered === undefined ? hint : `${hint}${hint === '' ? '' : ' · '}${remembered.model}`
                return h(
                  'button',
                  {
                    type: 'button',
                    className: 'dshfm-item',
                    role: 'menuitemradio',
                    'data-active': active ? 'true' : 'false',
                    'aria-checked': active ? 'true' : 'false',
                    key: id,
                    disabled: busy,
                    onClick: () => switchTo(id),
                  },
                  h(
                    'span',
                    { className: 'dshfm-item-main' },
                    h('div', { className: 'dshfm-item-name' }, nameOf(row)),
                    hintText === '' ? null : h('div', { className: 'dshfm-item-hint' }, hintText),
                  ),
                  h('span', { className: 'dshfm-item-check', 'aria-hidden': 'true' }, active ? '\u2713' : ''),
                )
              }),
            )
          : null

        return h('div', { className: 'dshfm-anchor', ref: rootRef }, chip, menu === null ? null : createPortal(menu))
      }
    }

    return {
      // Only the two base services here: the `remote.*` namespaces mount AFTER
      // apply, so waiting on them in `inject` can hold this fiber forever. The
      // control reads the facade lazily through ctx.get('remote') instead.
      // `remote.commands` is required: the shipped plan chip injects it the same
      // way, and the namespace is NOT reachable through lazy ctx.remote access
      // unless it is declared here (that was the "click does nothing" bug).
      // `remote.session` is read lazily because it is only needed for the
      // optional per-mode model memory.
      inject: ['slots', 'remote', 'remote.commands', 'remote.agentPresets'],
      apply(ctx) {
        const Control = createControl(ctx)
        const StandaloneDock = createStandaloneRow(ctx, Control)

        // Preferred: join the shared row's child list slot. This inject runs only
        // while that slot is declared and is disposed automatically with it.
        ctx.slots.inject(ITEMS_SLOT, () =>
          ctx.slots.register(
            {
              name: ITEMS_SLOT,
              id: 'four-modes',
              order: 20,
              inject: (sessionId) => ({ sessionId }),
            },
            Control,
          ),
        )

        // Fallback: an invisible native-slot entry that renders a standalone
        // single-control host only while the shared row plugin is absent.
        ctx.slots.inject('conversation.input.dock', () =>
          ctx.slots.register(
            {
              name: 'conversation.input.dock',
              id: 'four-modes',
              order: 20,
              inject: (sessionId) => ({ sessionId }),
            },
            StandaloneDock,
          ),
        )
      },
    }
  },
})
