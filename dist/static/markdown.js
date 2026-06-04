import { icons } from './icons.js'

let configured = false

function ensureConfigured() {
  if (configured) return
  if (typeof window.marked === 'undefined') return
  window.marked.setOptions({ breaks: true, gfm: true })
  configured = true
}

export function renderMarkdown(text) {
  ensureConfigured()
  if (typeof window.marked === 'undefined') {
    return escapeHtml(text).replace(/\n/g, '<br>')
  }
  let html = window.marked.parse(text || '')
  if (typeof window.DOMPurify !== 'undefined') {
    html = window.DOMPurify.sanitize(html, { ADD_ATTR: ['target', 'data-lang'] })
  }
  return html
}

export function enhanceCodeBlocks(container) {
  const pres = container.querySelectorAll('pre')
  pres.forEach((pre) => {
    if (pre.dataset.enhanced) return
    pre.dataset.enhanced = '1'
    const code = pre.querySelector('code')
    if (!code) return

    let lang = 'text'
    const cls = [...code.classList].find((c) => c.startsWith('language-'))
    if (cls) lang = cls.replace('language-', '')

    if (typeof window.hljs !== 'undefined') {
      try { window.hljs.highlightElement(code) } catch {}
    }

    const header = document.createElement('div')
    header.className = 'code-header'
    header.innerHTML = `<span>${lang}</span><button class="code-copy" type="button">${icons.copy}<span>Copy</span></button>`
    pre.insertBefore(header, code)

    const btn = header.querySelector('.code-copy')
    btn.addEventListener('click', () => {
      navigator.clipboard.writeText(code.innerText).then(() => {
        btn.innerHTML = `${icons.check}<span>Copied</span>`
        setTimeout(() => { btn.innerHTML = `${icons.copy}<span>Copy</span>` }, 1500)
      })
    })
  })

  container.querySelectorAll('a').forEach((a) => {
    a.setAttribute('target', '_blank')
    a.setAttribute('rel', 'noopener noreferrer')
  })
}

export function escapeHtml(str) {
  const d = document.createElement('div')
  d.textContent = str
  return d.innerHTML
}
