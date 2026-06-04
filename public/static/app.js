import { icons, brandLogo } from './icons.js'
import { store } from './store.js'
import { renderMarkdown, enhanceCodeBlocks, escapeHtml } from './markdown.js'
import { exportMarkdown, exportJSON } from './export.js'

const state = {
  conversations: store.load(),
  activeId: null,
  models: [],
  modelsConfigured: false,
  modelsLoading: true,
  search: '',
  streaming: false,
  abortController: null,
  sidebarOpen: false,
  modelDropdownOpen: false,
  exportMenuOpen: false,
  _modelFilter: '',
  _renamingId: null
}

const prefs = store.loadPrefs()

const DEFAULT_MODEL_ID = '@cf/moonshotai/kimi-k2.6'

const $ = (sel, root = document) => root.querySelector(sel)
const el = (tag, cls, html) => {
  const n = document.createElement(tag)
  if (cls) n.className = cls
  if (html != null) n.innerHTML = html
  return n
}

function persist() { store.save(state.conversations) }
function activeConv() { return state.conversations.find((c) => c.id === state.activeId) || null }

function defaultModelId() {
  if (prefs.lastModel) return prefs.lastModel
  const hasDefault = state.models.some((m) => m.id === DEFAULT_MODEL_ID)
  if (hasDefault) return DEFAULT_MODEL_ID
  return state.models[0]?.id || null
}

function currentModel() {
  const conv = activeConv()
  const id = conv?.model || defaultModelId()
  return state.models.find((m) => m.id === id) || (id ? { id, name: id, provider: '' } : null)
}

function toast(msg) {
  let container = $('.toast-container')
  if (!container) { container = el('div', 'toast-container'); document.body.appendChild(container) }
  const t = el('div', 'toast', escapeHtml(msg))
  container.appendChild(t)
  setTimeout(() => { t.style.transition = 'opacity .3s'; t.style.opacity = '0'; setTimeout(() => t.remove(), 300) }, 2200)
}

function relativeGroup(ts) {
  const now = new Date()
  const d = new Date(ts)
  const startOfDay = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime()
  const diffDays = Math.floor((startOfDay(now) - startOfDay(d)) / 86400000)
  if (diffDays <= 0) return 'Today'
  if (diffDays === 1) return 'Yesterday'
  if (diffDays <= 7) return 'Previous 7 days'
  if (diffDays <= 30) return 'Previous 30 days'
  return 'Older'
}

function isMobile() { return window.innerWidth < 768 }

function getTheme() { return document.documentElement.getAttribute('data-theme') || 'light' }
function toggleTheme() {
  const next = getTheme() === 'dark' ? 'light' : 'dark'
  document.documentElement.setAttribute('data-theme', next)
  try { localStorage.setItem('cf-theme', next) } catch {}
  const link = $('#hljs-theme')
  if (link) {
    link.href = next === 'dark'
      ? 'https://cdn.jsdelivr.net/npm/highlight.js@11.9.0/styles/github-dark.min.css'
      : 'https://cdn.jsdelivr.net/npm/highlight.js@11.9.0/styles/github.min.css'
  }
  renderTopbar()
}

function renderShell() {
  const root = $('#app-root')
  root.innerHTML = `
    <div class="layout" id="layout">
      <div class="backdrop" id="backdrop"></div>
      <aside class="sidebar" id="sidebar">
        <div class="sidebar-header">
          <div class="brand">
            <span class="brand-logo">${brandLogo}</span>
            <span>Dodom AI</span>
          </div>
          <button class="new-chat-btn" id="newChatBtn">${icons.plus}<span>New chat</span></button>
        </div>
        <div class="search-box">
          ${icons.search}
          <input type="text" id="searchInput" placeholder="Search chats..." autocomplete="off" />
        </div>
        <nav class="conversations" id="conversations"></nav>
      </aside>
      <main class="main">
        <header class="topbar" id="topbar"></header>
        <div class="messages-scroll" id="messagesScroll">
          <div class="messages-inner" id="messagesInner"></div>
        </div>
        <div class="composer-wrap" id="composerWrap">
          <form class="composer" id="composer">
            <div class="composer-row">
              <textarea id="input" rows="1" placeholder="Message Dodom AI..." autocomplete="off"></textarea>
              <button type="submit" class="send-btn" id="sendBtn" disabled>${icons.send}</button>
            </div>
            <div class="composer-actions">
              <span class="composer-hint">Enter to send</span>
            </div>
          </form>
        </div>
      </main>
    </div>
    <div class="model-bottom-sheet-overlay" id="bottomSheetOverlay"></div>
    <div class="model-bottom-sheet" id="bottomSheet">
      <div class="bottom-sheet-handle"></div>
      <div class="bottom-sheet-header">
        <h3>Select model</h3>
        <button class="bottom-sheet-close" id="bottomSheetClose">${icons.close}</button>
      </div>
      <div class="bottom-sheet-search">
        <input type="text" id="bottomSheetSearch" placeholder="Search models..." autocomplete="off" />
      </div>
      <div class="bottom-sheet-list" id="bottomSheetList"></div>
    </div>
  `

  $('#newChatBtn').addEventListener('click', () => createConversation())
  $('#searchInput').addEventListener('input', (e) => { state.search = e.target.value.trim().toLowerCase(); renderConversations() })
  $('#backdrop').addEventListener('click', () => toggleSidebar(false))

  const input = $('#input')
  input.addEventListener('input', () => { autoGrow(input); $('#sendBtn').disabled = !input.value.trim() || state.streaming })
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submitMessage() } })
  $('#composer').addEventListener('submit', (e) => { e.preventDefault(); if (state.streaming) stopStreaming(); else submitMessage() })

  $('#bottomSheetOverlay').addEventListener('click', closeBottomSheet)
  $('#bottomSheetClose').addEventListener('click', closeBottomSheet)
  $('#bottomSheetSearch').addEventListener('input', (e) => { state._modelFilter = e.target.value; renderBottomSheetList() })

  let touchStartY = 0
  const sheet = $('#bottomSheet')
  sheet.addEventListener('touchstart', (e) => { touchStartY = e.touches[0].clientY }, { passive: true })
  sheet.addEventListener('touchend', (e) => {
    const dy = e.changedTouches[0].clientY - touchStartY
    if (dy > 80) closeBottomSheet()
  }, { passive: true })

  document.addEventListener('click', (e) => {
    if (!e.target.closest('.model-selector') && state.modelDropdownOpen) { state.modelDropdownOpen = false; renderTopbar() }
    if (!e.target.closest('#exportMenuWrap') && state.exportMenuOpen) { state.exportMenuOpen = false; renderTopbar() }
  })

  setupVisualViewport()
  updateComposerHeight()
}

function updateComposerHeight() {
  const composerWrap = $('#composerWrap')
  if (!composerWrap) return
  const h = composerWrap.offsetHeight || 80
  document.documentElement.style.setProperty('--composer-h', h + 'px')
}

function setupVisualViewport() {
  if (!window.visualViewport) return
  const composerWrap = $('#composerWrap')
  if (!composerWrap) return

  const onResize = () => {
    const vv = window.visualViewport
    const windowH = window.innerHeight
    const viewportH = vv.height
    const offsetTop = vv.offsetTop
    const keyboardHeight = windowH - viewportH - offsetTop

    if (keyboardHeight > 80) {
      composerWrap.style.bottom = keyboardHeight + 'px'
      const scroll = $('#messagesScroll')
      if (scroll) {
        scroll.style.paddingBottom = (composerWrap.offsetHeight + keyboardHeight + 16) + 'px'
      }
    } else {
      composerWrap.style.bottom = ''
      const scroll = $('#messagesScroll')
      if (scroll) scroll.style.paddingBottom = ''
    }
    updateComposerHeight()
  }

  window.visualViewport.addEventListener('resize', onResize)
  window.visualViewport.addEventListener('scroll', onResize)
}

function autoGrow(ta) {
  ta.style.height = 'auto'
  ta.style.height = Math.min(ta.scrollHeight, 220) + 'px'
  updateComposerHeight()
}

function toggleSidebar(open) {
  state.sidebarOpen = open != null ? open : !state.sidebarOpen
  $('#layout').classList.toggle('sidebar-open', state.sidebarOpen)
}

function openModelPicker() {
  if (isMobile()) {
    openBottomSheet()
  } else {
    state.modelDropdownOpen = !state.modelDropdownOpen
    state.exportMenuOpen = false
    renderTopbar()
    if (state.modelDropdownOpen) setTimeout(() => $('#modelSearch')?.focus(), 0)
  }
}

function openBottomSheet() {
  state._modelFilter = ''
  $('#bottomSheetSearch').value = ''
  renderBottomSheetList()
  $('#bottomSheetOverlay').classList.add('active')
  $('#bottomSheet').classList.add('active')
  setTimeout(() => $('#bottomSheetSearch')?.focus(), 100)
}

function closeBottomSheet() {
  $('#bottomSheetOverlay').classList.remove('active')
  $('#bottomSheet').classList.remove('active')
  state._modelFilter = ''
}

function renderBottomSheetList() {
  const list = $('#bottomSheetList')
  if (!list) return
  const selected = currentModel()

  if (state.modelsLoading) { list.innerHTML = '<div class="model-list-status">Loading models…</div>'; return }
  if (state.models.length === 0) { list.innerHTML = '<div class="model-list-status">No models available.</div>'; return }

  const q = (state._modelFilter || '').toLowerCase()
  const filtered = state.models.filter((m) =>
    m.name.toLowerCase().includes(q) || m.provider.toLowerCase().includes(q) || m.id.toLowerCase().includes(q)
  )

  const grouped = groupByProvider(filtered)
  list.innerHTML = grouped.length
    ? grouped.map(([provider, models]) =>
        `<div class="model-group-label">${escapeHtml(provider)}</div>` +
        models.map((m) => modelOptionHtml(m, selected)).join('')
      ).join('')
    : '<div class="model-list-status">No matches</div>'

  list.querySelectorAll('.model-option').forEach((opt) => {
    opt.addEventListener('click', () => { selectModel(opt.dataset.model); closeBottomSheet() })
  })
}

function groupByProvider(models) {
  const map = new Map()
  for (const m of models) {
    if (!map.has(m.provider)) map.set(m.provider, [])
    map.get(m.provider).push(m)
  }
  return [...map.entries()].sort(([a], [b]) => a.localeCompare(b))
}

function renderTopbar() {
  const topbar = $('#topbar')
  if (!topbar) return
  const model = currentModel()
  const theme = getTheme()
  const showHamburger = isMobile() || state.sidebarCollapsed

  topbar.innerHTML = `
    <button class="icon-btn menu-toggle" id="menuToggle" title="Menu">${icons.menu}</button>
    <div class="model-selector">
      <button class="model-selector-btn" id="modelBtn">
        <span class="model-name">${model ? escapeHtml(model.name) : 'Select model'}</span>
        ${model && model.provider ? `<span class="model-provider-tag">${escapeHtml(model.provider)}</span>` : ''}
        <span class="chev">${icons.chevronDown}</span>
      </button>
      ${!isMobile() && state.modelDropdownOpen ? renderModelDropdown(model) : ''}
    </div>
    <div class="topbar-spacer"></div>
    <div class="topbar-actions">
      <button class="icon-btn" id="themeBtnTop" title="Toggle theme">${theme === 'dark' ? icons.sun : icons.moon}</button>
      <div id="exportMenuWrap" style="position:relative">
        <button class="icon-btn" id="exportBtn" title="Conversation options">${icons.more}</button>
        ${state.exportMenuOpen ? renderExportMenu() : ''}
      </div>
    </div>
  `

  $('#menuToggle').addEventListener('click', () => {
    if (isMobile()) {
      toggleSidebar()
    }
  })
  $('#newChatMini')?.addEventListener('click', () => createConversation())
  $('#themeBtnTop').addEventListener('click', toggleTheme)
  $('#modelBtn').addEventListener('click', (e) => { e.stopPropagation(); openModelPicker() })
  $('#exportBtn').addEventListener('click', (e) => { e.stopPropagation(); state.exportMenuOpen = !state.exportMenuOpen; state.modelDropdownOpen = false; renderTopbar() })

  if (state.modelDropdownOpen && !isMobile()) wireModelDropdown()
  if (state.exportMenuOpen) wireExportMenu()
}

function renderModelDropdown(selected) {
  let body
  if (state.modelsLoading) {
    body = '<div class="model-list-status">Loading models…</div>'
  } else if (state.models.length === 0) {
    body = '<div class="model-list-status">No models available.</div>'
  } else {
    const q = (state._modelFilter || '').toLowerCase()
    const filtered = state.models.filter((m) =>
      m.name.toLowerCase().includes(q) || m.provider.toLowerCase().includes(q) || m.id.toLowerCase().includes(q)
    )
    const grouped = groupByProvider(filtered)
    const inner = grouped.length
      ? grouped.map(([provider, models]) =>
          `<div class="model-group-label">${escapeHtml(provider)}</div>` +
          models.map((m) => modelOptionHtml(m, selected)).join('')
        ).join('')
      : '<div class="model-list-status">No matches</div>'
    body = `<div class="model-list" id="modelList">${inner}</div>`
  }
  return `
    <div class="model-dropdown" id="modelDropdown">
      <div class="model-dropdown-search">
        <input type="text" id="modelSearch" placeholder="Search ${state.models.length} models..." value="${escapeHtml(state._modelFilter || '')}" autocomplete="off"/>
      </div>
      ${body}
    </div>
  `
}

function modelOptionHtml(m, selected) {
  const meta = []
  if (m.contextWindow) meta.push(`<span class="meta-chip">${icons.layers}${formatNum(m.contextWindow)} ctx</span>`)
  if (m.pricing && (m.pricing.input != null || m.pricing.output != null)) {
    const inP = m.pricing.input != null ? `$${m.pricing.input}` : '—'
    const outP = m.pricing.output != null ? `$${m.pricing.output}` : '—'
    meta.push(`<span class="meta-chip">${icons.dollar}${inP} in / ${outP} out</span>`)
  }
  const caps = (m.capabilities || []).map((c) => `<span class="cap-chip">${escapeHtml(c)}</span>`).join('')
  const favKey = 'cf-fav-' + m.id
  const isFav = localStorage.getItem(favKey) === '1'
  return `
    <div class="model-option ${selected && selected.id === m.id ? 'selected' : ''}" data-model="${escapeHtml(m.id)}">
      <div class="model-option-head">
        <span class="model-option-name">${escapeHtml(m.name)}</span>
        <div style="display:flex;align-items:center;gap:6px">
          <button class="fav-btn${isFav ? ' active' : ''}" data-fav="${escapeHtml(m.id)}" title="Favourite" onclick="event.stopPropagation();toggleFav(this,'${escapeHtml(m.id)}')">★</button>
          <span class="model-option-provider">${escapeHtml(m.provider)}</span>
        </div>
      </div>
      ${m.description ? `<div class="model-option-desc">${escapeHtml(m.description)}</div>` : ''}
      ${meta.length || caps ? `<div class="model-option-meta">${meta.join('')}${caps}</div>` : ''}
    </div>
  `
}

window.toggleFav = function(btn, id) {
  const key = 'cf-fav-' + id
  const isFav = localStorage.getItem(key) === '1'
  if (isFav) { localStorage.removeItem(key); btn.classList.remove('active') }
  else { localStorage.setItem(key, '1'); btn.classList.add('active') }
}

function wireModelDropdown() {
  const searchEl = $('#modelSearch')
  searchEl?.addEventListener('input', (e) => {
    state._modelFilter = e.target.value
    const list = $('#modelList')
    if (!list) return
    const selected = currentModel()
    const q = e.target.value.toLowerCase()
    const filtered = state.models.filter((m) =>
      m.name.toLowerCase().includes(q) || m.provider.toLowerCase().includes(q) || m.id.toLowerCase().includes(q)
    )
    const grouped = groupByProvider(filtered)
    list.innerHTML = grouped.length
      ? grouped.map(([provider, models]) =>
          `<div class="model-group-label">${escapeHtml(provider)}</div>` +
          models.map((m) => modelOptionHtml(m, selected)).join('')
        ).join('')
      : '<div class="model-list-status">No matches</div>'
    bindModelOptions()
  })
  bindModelOptions()
}

function bindModelOptions() {
  document.querySelectorAll('.model-dropdown .model-option').forEach((opt) => {
    opt.addEventListener('click', () => selectModel(opt.dataset.model))
  })
}

function selectModel(id) {
  let conv = activeConv()
  if (conv) {
    conv.model = id
    conv.updatedAt = Date.now()
  }
  prefs.lastModel = id
  store.savePrefs(prefs)
  if (conv) persist()
  state.modelDropdownOpen = false
  state._modelFilter = ''
  renderTopbar()
  const m = state.models.find((x) => x.id === id)
  if (m) toast(`Switched to ${m.name}`)
}

function renderExportMenu() {
  const conv = activeConv()
  const hasMessages = conv && conv.messages.length > 0
  return `
    <div class="menu">
      <button class="menu-item" data-action="export-md" ${hasMessages ? '' : 'disabled style="opacity:.4;cursor:not-allowed"'}>${icons.fileText}Export as Markdown</button>
      <button class="menu-item" data-action="export-json" ${hasMessages ? '' : 'disabled style="opacity:.4;cursor:not-allowed"'}>${icons.fileJson}Export as JSON</button>
      <div class="menu-divider"></div>
      <button class="menu-item" data-action="rename" ${conv ? '' : 'disabled style="opacity:.4;cursor:not-allowed"'}>${icons.edit}Rename chat</button>
      <button class="menu-item danger" data-action="delete" ${conv ? '' : 'disabled style="opacity:.4;cursor:not-allowed"'}>${icons.trash}Delete chat</button>
    </div>
  `
}

function wireExportMenu() {
  document.querySelectorAll('#exportMenuWrap .menu-item').forEach((item) => {
    item.addEventListener('click', () => {
      const action = item.dataset.action
      const conv = activeConv()
      state.exportMenuOpen = false
      renderTopbar()
      if (!conv) return
      if (action === 'export-md') exportMarkdown(conv)
      else if (action === 'export-json') exportJSON(conv)
      else if (action === 'rename') startRename(conv.id)
      else if (action === 'delete') deleteConversation(conv.id)
    })
  })
}

function formatNum(n) {
  if (n >= 1000000) return (n / 1000000).toFixed(n % 1000000 === 0 ? 0 : 1) + 'M'
  if (n >= 1000) return (n / 1000).toFixed(n % 1000 === 0 ? 0 : 1) + 'K'
  return String(n)
}

function renderConversations() {
  const container = $('#conversations')
  if (!container) return
  let list = [...state.conversations].sort((a, b) => b.updatedAt - a.updatedAt)

  if (state.search) {
    list = list.filter((c) => {
      if (c.title.toLowerCase().includes(state.search)) return true
      return c.messages.some((m) => (m.content || '').toLowerCase().includes(state.search))
    })
  }

  if (list.length === 0) {
    container.innerHTML = `<div class="empty-convs">${state.search ? 'No chats match your search.' : 'No conversations yet.<br>Start a new chat!'}</div>`
    return
  }

  const groups = {}
  const order = ['Today', 'Yesterday', 'Previous 7 days', 'Previous 30 days', 'Older']
  for (const c of list) { const g = relativeGroup(c.updatedAt); (groups[g] = groups[g] || []).push(c) }

  container.innerHTML = order
    .filter((g) => groups[g])
    .map((g) => `<div class="conv-group-label">${g}</div>` + groups[g].map((c) => convItemHtml(c)).join(''))
    .join('')

  container.querySelectorAll('.conv-item').forEach((item) => {
    const id = item.dataset.id
    item.addEventListener('click', (e) => {
      if (e.target.closest('.conv-actions') || e.target.closest('.conv-title-input')) return
      openConversation(id)
    })
    item.querySelector('[data-act="rename"]')?.addEventListener('click', (e) => { e.stopPropagation(); startRename(id) })
    item.querySelector('[data-act="delete"]')?.addEventListener('click', (e) => { e.stopPropagation(); deleteConversation(id) })
  })
}

function convItemHtml(c) {
  const isEditing = state._renamingId === c.id
  return `
    <div class="conv-item ${c.id === state.activeId ? 'active' : ''}" data-id="${c.id}">
      ${isEditing
        ? `<input class="conv-title-input" value="${escapeHtml(c.title)}" data-id="${c.id}" />`
        : `<span class="conv-title">${escapeHtml(c.title)}</span>
           <span class="conv-actions">
             <button class="icon-btn" data-act="rename" title="Rename">${icons.edit}</button>
             <button class="icon-btn danger" data-act="delete" title="Delete">${icons.trash}</button>
           </span>`}
    </div>
  `
}

function startRename(id) {
  state._renamingId = id
  // Make sure the sidebar is open on mobile so the user can see the input
  if (isMobile()) toggleSidebar(true)
  renderConversations()

  const input = document.querySelector(`.conv-title-input[data-id="${id}"]`)
  if (!input) return

  // Scroll the input into view BEFORE focusing (focus triggers the keyboard)
  input.scrollIntoView({ block: 'center', behavior: 'instant' })
  input.focus()
  input.select()

  // After the keyboard opens, scroll once more so the input sits comfortably above it
  setTimeout(() => {
    input.scrollIntoView({ block: 'center', behavior: 'smooth' })
  }, 350)

  const commit = () => {
    const val = input.value.trim()
    const conv = state.conversations.find((c) => c.id === id)
    if (conv && val) { conv.title = val; conv.updatedAt = Date.now(); persist() }
    state._renamingId = null
    renderConversations()
  }
  input.addEventListener('blur', commit)
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); input.blur() }
    else if (e.key === 'Escape') { state._renamingId = null; renderConversations() }
  })
}

function deleteConversation(id) {
  const conv = state.conversations.find((c) => c.id === id)
  if (!conv) return
  if (!confirm(`Delete "${conv.title}"? This cannot be undone.`)) return
  state.conversations = state.conversations.filter((c) => c.id !== id)
  persist()
  // Always drop into a fresh blank chat (no auto-open of next conv)
  state.activeId = null
  renderConversations()
  renderMessages()
  renderTopbar()
  toast('Chat deleted')
}

function createConversation(focusInput = true) {
  // Reset to a "pending" state — no entry in state.conversations until first user message
  state.activeId = null
  renderConversations()
  renderMessages()
  renderTopbar()
  toggleSidebar(false)
  if (focusInput) $('#input')?.focus()
  return null
}

function openConversation(id) {
  state.activeId = id
  renderConversations()
  renderMessages()
  renderTopbar()
  toggleSidebar(false)
}

const VIRTUALIZE_THRESHOLD = 60

function renderMessages() {
  const inner = $('#messagesInner')
  if (!inner) return
  const conv = activeConv()

  if (!conv || conv.messages.length === 0) { inner.innerHTML = renderWelcome(); wireWelcome(); return }

  let msgs = conv.messages
  let truncated = false
  if (msgs.length > VIRTUALIZE_THRESHOLD) { msgs = msgs.slice(-VIRTUALIZE_THRESHOLD); truncated = true }

  inner.innerHTML =
    (truncated ? `<div class="model-list-status">Showing the latest ${VIRTUALIZE_THRESHOLD} of ${conv.messages.length} messages.</div>` : '') +
    msgs.map((m) => messageHtml(m)).join('')

  inner.querySelectorAll('.message.assistant .message-content').forEach((c) => enhanceCodeBlocks(c))
  wireMessageActions()
  scrollToBottom(true)
}

function messageHtml(m) {
  const isUser = m.role === 'user'
  const content = isUser ? `<p>${escapeHtml(m.content).replace(/\n/g, '<br>')}</p>` : renderMarkdown(m.content)
  const stats = []
  if (m.stats?.tokens) stats.push(`<span class="message-stat">${icons.hash}${m.stats.tokens} tokens</span>`)
  if (m.stats?.tps) stats.push(`<span class="message-stat">${icons.zap}${m.stats.tps} tok/s</span>`)

  return `
    <div class="message ${m.role}" data-id="${m.id}">
      <div class="avatar">${isUser ? 'You' : brandLogo}</div>
      <div class="message-body">
        ${isUser ? '<div class="message-role">You</div>' : ''}
        ${!isUser ? reasoningHtml(m) : ''}
        <div class="message-content">${content}</div>
        <div class="message-footer">
          <button class="copy-msg-btn" data-copy="${m.id}">${icons.copy}<span>Copy</span></button>
          ${stats.join('')}
        </div>
      </div>
    </div>
  `
}

function reasoningHtml(m) {
  if (!m.reasoning || !m.reasoning.trim()) return ''
  const open = m._reasoningOpen ? 'open' : ''
  const live = m._reasoningStreaming ? 'streaming' : ''
  const label = m._reasoningStreaming ? 'Thinking…' : 'Thought process'
  return `
    <details class="reasoning ${live}" data-reason="${m.id}" ${open}>
      <summary class="reasoning-summary">
        <span class="reasoning-brain">${icons.brain}</span>
        <span class="reasoning-label">${label}</span>
        <span class="reasoning-chev">${icons.chevronDown}</span>
      </summary>
      <div class="reasoning-content">${renderMarkdown(m.reasoning)}</div>
    </details>
  `
}

function wireMessageActions() {
  document.querySelectorAll('.copy-msg-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.copy
      const conv = activeConv()
      const m = conv?.messages.find((x) => x.id === id)
      if (!m) return
      navigator.clipboard.writeText(m.content).then(() => {
        btn.innerHTML = `${icons.check}<span>Copied</span>`
        setTimeout(() => (btn.innerHTML = `${icons.copy}<span>Copy</span>`), 1500)
      })
    })
  })
  document.querySelectorAll('.reasoning[data-reason]').forEach((det) => {
    det.addEventListener('toggle', () => {
      const id = det.dataset.reason
      const conv = activeConv()
      const m = conv?.messages.find((x) => x.id === id)
      if (m) m._reasoningOpen = det.open
    })
  })
}

function renderWelcome() {
  const suggestions = [
    { t: 'Explain a concept', s: 'Explain how transformers work in simple terms' },
    { t: 'Write some code', s: 'Write a Python function to detect palindromes' },
    { t: 'Brainstorm ideas', s: 'Give me 5 ideas for a weekend side project' },
    { t: 'Summarize text', s: 'Summarize the key benefits of edge computing' }
  ]
  return `
    <div class="welcome">
      <div class="welcome-logo">${brandLogo}</div>
      <h1>How can I help?</h1>
      <p>Pick a model above and start typing — Dodom AI is ready when you are.</p>
      <div class="suggestions">
        ${suggestions.map((s) => `<button class="suggestion" data-prompt="${escapeHtml(s.s)}"><strong>${s.t}</strong><span>${escapeHtml(s.s)}</span></button>`).join('')}
      </div>
    </div>
  `
}

function wireWelcome() {
  document.querySelectorAll('.suggestion').forEach((b) => {
    b.addEventListener('click', () => {
      const input = $('#input')
      input.value = b.dataset.prompt
      autoGrow(input)
      $('#sendBtn').disabled = false
      input.focus()
    })
  })
}

function scrollToBottom(force) {
  const scroll = $('#messagesScroll')
  if (!scroll) return
  const nearBottom = scroll.scrollHeight - scroll.scrollTop - scroll.clientHeight < 120
  if (force || nearBottom) scroll.scrollTop = scroll.scrollHeight
}

async function submitMessage() {
  const input = $('#input')
  const text = input.value.trim()
  if (!text || state.streaming) return

  let conv = activeConv()
  if (!conv) {
    const model = currentModel()
    conv = store.newConversation(model?.id)
    state.conversations.unshift(conv)
    state.activeId = conv.id
  }

  const model = currentModel()
  if (!model) { toast('Please select a model first'); openModelPicker(); return }
  conv.model = model.id

  const userMsg = store.newMessage('user', text)
  conv.messages.push(userMsg)

  if (conv.title === 'New chat' && conv.messages.filter((m) => m.role === 'user').length === 1) {
    conv.title = text.slice(0, 48) + (text.length > 48 ? '…' : '')
  }

  const assistantMsg = store.newMessage('assistant', '')
  conv.messages.push(assistantMsg)
  conv.updatedAt = Date.now()
  persist()

  input.value = ''
  autoGrow(input)
  $('#sendBtn').disabled = true

  renderConversations()
  renderMessages()
  const assistantNode = document.querySelector(`.message[data-id="${assistantMsg.id}"] .message-content`)
  if (assistantNode) assistantNode.innerHTML = '<div class="typing"><span></span><span></span><span></span></div>'

  await streamChat(conv, assistantMsg)
}

function setStreamingUI(on) {
  state.streaming = on
  const btn = $('#sendBtn')
  if (!btn) return
  if (on) { btn.disabled = false; btn.classList.add('stop'); btn.innerHTML = icons.stop; btn.title = 'Stop generating' }
  else { btn.classList.remove('stop'); btn.innerHTML = icons.send; btn.title = 'Send'; btn.disabled = !$('#input').value.trim() }
}

function stopStreaming() { if (state.abortController) state.abortController.abort() }

async function streamChat(conv, assistantMsg) {
  setStreamingUI(true)
  state.abortController = new AbortController()

  const messages = conv.messages.filter((m) => m.id !== assistantMsg.id).map((m) => ({ role: m.role, content: m.content }))

  const startTime = performance.now()
  let firstTokenTime = null
  let acc = ''
  let rawAcc = ''
  let reasoningAcc = ''
  let inThink = false
  let usage = null

  const msgNode = () => document.querySelector(`.message[data-id="${assistantMsg.id}"]`)
  const contentNode = () => msgNode()?.querySelector('.message-content')

  const refreshReasoning = () => {
    const node = msgNode()
    if (!node) return
    let block = node.querySelector('.reasoning')
    if (!reasoningAcc.trim()) return
    if (!block) {
      const tmp = el('div', null, reasoningHtml(assistantMsg))
      block = tmp.firstElementChild
      if (!block) return
      // Prefer inserting after .message-role (user messages), else prepend to .message-body (assistant — no role label)
      const role = node.querySelector('.message-role')
      const body = node.querySelector('.message-body')
      if (role) role.insertAdjacentElement('afterend', block)
      else if (body) body.insertBefore(block, body.firstChild)
    }
    const rc = node.querySelector('.reasoning-content')
    if (rc) rc.innerHTML = renderMarkdown(reasoningAcc)
    scrollToBottom(false)
  }

  const feedContent = (text) => {
    rawAcc += text
    let work = text
    while (work.length) {
      if (inThink) {
        const end = work.indexOf('</think>')
        if (end === -1) { reasoningAcc += work; work = '' }
        else { reasoningAcc += work.slice(0, end); work = work.slice(end + '</think>'.length); inThink = false }
      } else {
        const start = work.indexOf('<think>')
        if (start === -1) { acc += work; work = '' }
        else { acc += work.slice(0, start); work = work.slice(start + '<think>'.length); inThink = true }
      }
    }
  }

  try {
    const res = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: conv.model, messages, stream: true }),
      signal: state.abortController.signal
    })

    if (!res.ok) {
      let errMsg = `Request failed (${res.status})`
      try {
        const j = await res.json()
        errMsg = j.message || j.error || errMsg
      } catch {}
      assistantMsg.content = errMsg
      const node = contentNode()
      if (node) { node.innerHTML = renderMarkdown(errMsg); enhanceCodeBlocks(node) }
      persist()
      setStreamingUI(false)
      return
    }

    const reader = res.body.getReader()
    const decoder = new TextDecoder()
    let buffer = ''

    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })

      const lines = buffer.split('\n')
      buffer = lines.pop() || ''

      for (const line of lines) {
        const trimmed = line.trim()
        if (!trimmed || !trimmed.startsWith('data:')) continue
        const data = trimmed.slice(5).trim()
        if (data === '[DONE]') continue
        try {
          const json = JSON.parse(data)
          const d = json.choices?.[0]?.delta || {}
          const reasoningDelta = d.reasoning ?? d.reasoning_content
          if (reasoningDelta) {
            if (firstTokenTime === null) firstTokenTime = performance.now()
            reasoningAcc += reasoningDelta
            assistantMsg.reasoning = reasoningAcc
            assistantMsg._reasoningStreaming = true
            assistantMsg._reasoningOpen = true
            refreshReasoning()
          }
          const delta = d.content
          if (delta) {
            if (firstTokenTime === null) firstTokenTime = performance.now()
            const before = reasoningAcc
            feedContent(delta)
            if (reasoningAcc !== before) {
              assistantMsg.reasoning = reasoningAcc
              assistantMsg._reasoningStreaming = true
              assistantMsg._reasoningOpen = true
              refreshReasoning()
            }
            const node = contentNode()
            if (node) { node.innerHTML = renderMarkdown(acc); node.classList.add('cursor-blink'); scrollToBottom(false) }
          }
          if (json.usage) usage = json.usage
        } catch {}
      }
    }

    const elapsed = performance.now() - startTime
    assistantMsg.content = acc.trim() || (reasoningAcc.trim() ? '' : '*(no response)*')
    if (reasoningAcc.trim()) {
      assistantMsg.reasoning = reasoningAcc.trim()
      assistantMsg._reasoningStreaming = false
      assistantMsg._reasoningOpen = false
    }
    const tokens = usage?.completion_tokens || estimateTokens(acc + reasoningAcc)
    const totalTokens = usage?.total_tokens || null
    const genTime = firstTokenTime ? performance.now() - firstTokenTime : elapsed
    assistantMsg.stats = {
      ms: Math.round(elapsed),
      tokens: totalTokens || tokens,
      tps: tokens && genTime > 0 ? Math.round((tokens / genTime) * 1000) : null
    }
    conv.updatedAt = Date.now()
    persist()

    const node = contentNode()
    if (node) { node.classList.remove('cursor-blink'); node.innerHTML = renderMarkdown(assistantMsg.content); enhanceCodeBlocks(node) }
    renderMessages()
  } catch (err) {
    if (err.name === 'AbortError') {
      if (reasoningAcc.trim()) { assistantMsg.reasoning = reasoningAcc.trim(); assistantMsg._reasoningStreaming = false; assistantMsg._reasoningOpen = false }
      assistantMsg.content = acc + (acc ? '\n\n*(stopped)*' : '*(stopped)*')
      assistantMsg.stats = { ms: Math.round(performance.now() - startTime), tokens: estimateTokens(acc), tps: null }
      persist()
      renderMessages()
      toast('Generation stopped')
    } else {
      const msg = 'Error: ' + (err.message || 'network error')
      assistantMsg.content = msg
      const node = contentNode()
      if (node) node.innerHTML = renderMarkdown(msg)
      persist()
    }
  } finally {
    state.abortController = null
    setStreamingUI(false)
    renderConversations()
  }
}

function estimateTokens(text) { return Math.max(1, Math.round((text || '').length / 4)) }



async function loadModels() {
  state.modelsLoading = true
  try {
    const res = await fetch('/api/models')
    const json = await res.json()
    const favFirst = sortWithFavourites(json.data || [])
    state.models = favFirst
    state.modelsConfigured = !!json.configured
  } catch {
    state.models = []
    state.modelsConfigured = false
    toast('Failed to load models')
  } finally {
    state.modelsLoading = false
    const conv = activeConv()
    if (conv && !conv.model) conv.model = defaultModelId()
    renderTopbar()
  }
}

function sortWithFavourites(models) {
  return [...models].sort((a, b) => {
    const aFav = localStorage.getItem('cf-fav-' + a.id) === '1'
    const bFav = localStorage.getItem('cf-fav-' + b.id) === '1'
    if (aFav && !bFav) return -1
    if (!aFav && bFav) return 1
    return a.provider.localeCompare(b.provider) || a.name.localeCompare(b.name)
  })
}

function boot() {
  renderShell()
  if (state.conversations.length > 0) {
    state.activeId = state.conversations.sort((a, b) => b.updatedAt - a.updatedAt)[0].id
  }
  renderTopbar()
  renderConversations()
  renderMessages()
  loadModels()
}

boot()
