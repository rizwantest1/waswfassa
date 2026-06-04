function download(filename, content, mime) {
  const blob = new Blob([content], { type: mime })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function safeName(title) {
  return (title || 'conversation')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60) || 'conversation'
}

export function exportMarkdown(conv) {
  const lines = []
  lines.push(`# ${conv.title || 'Conversation'}`)
  lines.push('')
  lines.push(`- **Model:** ${conv.model || 'unknown'}`)
  lines.push(`- **Created:** ${new Date(conv.createdAt).toLocaleString()}`)
  lines.push(`- **Messages:** ${conv.messages.length}`)
  lines.push('')
  lines.push('---')
  lines.push('')
  for (const m of conv.messages) {
    const who = m.role === 'user' ? 'User' : m.role === 'assistant' ? 'Assistant' : 'System'
    lines.push(`## ${who}`)
    lines.push('')
    lines.push(m.content || '')
    if (m.stats) {
      const bits = []
      if (m.stats.tokens) bits.push(`${m.stats.tokens} tokens`)
      if (m.stats.ms) bits.push(`${(m.stats.ms / 1000).toFixed(1)}s`)
      if (bits.length) lines.push(`\n*(${bits.join(' · ')})*`)
    }
    lines.push('')
  }
  download(`${safeName(conv.title)}.md`, lines.join('\n'), 'text/markdown;charset=utf-8')
}

export function exportJSON(conv) {
  const data = {
    id: conv.id,
    title: conv.title,
    model: conv.model,
    createdAt: conv.createdAt,
    updatedAt: conv.updatedAt,
    messages: conv.messages.map((m) => ({
      role: m.role,
      content: m.content,
      timestamp: m.ts,
      stats: m.stats || null
    }))
  }
  download(`${safeName(conv.title)}.json`, JSON.stringify(data, null, 2), 'application/json')
}
