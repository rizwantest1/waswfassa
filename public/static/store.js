const KEY = 'cf-chat-conversations-v1'
const PREF_KEY = 'cf-chat-prefs-v1'

function uid() {
  return 'c_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8)
}

export const store = {
  load() {
    try {
      const raw = localStorage.getItem(KEY)
      const arr = raw ? JSON.parse(raw) : []
      return Array.isArray(arr) ? arr : []
    } catch {
      return []
    }
  },

  save(conversations) {
    try {
      localStorage.setItem(KEY, JSON.stringify(conversations))
    } catch (e) {
      console.warn('Failed to persist conversations', e)
    }
  },

  loadPrefs() {
    try {
      return JSON.parse(localStorage.getItem(PREF_KEY) || '{}') || {}
    } catch {
      return {}
    }
  },

  savePrefs(prefs) {
    try {
      localStorage.setItem(PREF_KEY, JSON.stringify(prefs))
    } catch {}
  },

  newConversation(model) {
    const now = Date.now()
    return {
      id: uid(),
      title: 'New chat',
      model: model || null,
      messages: [],
      createdAt: now,
      updatedAt: now
    }
  },

  newMessage(role, content) {
    return {
      id: 'm_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      role,
      content: content || '',
      ts: Date.now(),
      stats: null
    }
  }
}
