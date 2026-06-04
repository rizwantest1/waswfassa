import { jsxRenderer } from 'hono/jsx-renderer'

export const renderer = jsxRenderer(({ children }) => {
  return (
    <html lang="en">
      <head>
        <meta charset="UTF-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=5.0, viewport-fit=cover, interactive-widget=resizes-content" />
        <meta name="description" content="Dodom AI — a clean, fast AI chat experience." />
        <meta name="theme-color" content="#1a1a1a" media="(prefers-color-scheme: dark)" />
        <meta name="theme-color" content="#ffffff" media="(prefers-color-scheme: light)" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
        <title>Dodom AI</title>
        <link
          rel="icon"
          href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 512 512'%3E%3Crect width='512' height='512' rx='110' fill='%23D97B56'/%3E%3Cg transform='translate(256 256)' fill='white'%3E%3Crect x='-14' y='-150' width='28' height='95' rx='14' transform='rotate(0)'/%3E%3Crect x='-14' y='-150' width='28' height='95' rx='14' transform='rotate(30)'/%3E%3Crect x='-14' y='-150' width='28' height='95' rx='14' transform='rotate(60)'/%3E%3Crect x='-14' y='-150' width='28' height='95' rx='14' transform='rotate(90)'/%3E%3Crect x='-14' y='-150' width='28' height='95' rx='14' transform='rotate(120)'/%3E%3Crect x='-14' y='-150' width='28' height='95' rx='14' transform='rotate(150)'/%3E%3Crect x='-14' y='-150' width='28' height='95' rx='14' transform='rotate(180)'/%3E%3Crect x='-14' y='-150' width='28' height='95' rx='14' transform='rotate(210)'/%3E%3Crect x='-14' y='-150' width='28' height='95' rx='14' transform='rotate(240)'/%3E%3Crect x='-14' y='-150' width='28' height='95' rx='14' transform='rotate(270)'/%3E%3Crect x='-14' y='-150' width='28' height='95' rx='14' transform='rotate(300)'/%3E%3Crect x='-14' y='-150' width='28' height='95' rx='14' transform='rotate(330)'/%3E%3Ccircle r='58'/%3E%3C/g%3E%3C/svg%3E"
        />

        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var t=localStorage.getItem('cf-theme');if(!t){t=window.matchMedia&&window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';}document.documentElement.setAttribute('data-theme',t);}catch(e){}})();`
          }}
        />

        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500&display=swap"
          rel="stylesheet"
        />

        <link
          rel="stylesheet"
          href="https://cdn.jsdelivr.net/npm/highlight.js@11.9.0/styles/github-dark.min.css"
          id="hljs-theme"
        />

        <link href="/static/style.css" rel="stylesheet" />
      </head>
      <body>
        {children}

        <script src="https://cdn.jsdelivr.net/npm/marked@12.0.2/marked.min.js" defer></script>
        <script src="https://cdn.jsdelivr.net/npm/dompurify@3.1.6/dist/purify.min.js" defer></script>
        <script src="https://cdn.jsdelivr.net/gh/highlightjs/cdn-release@11.9.0/build/highlight.min.js" defer></script>
        <script src="/static/app.js" type="module"></script>
      </body>
    </html>
  )
})
