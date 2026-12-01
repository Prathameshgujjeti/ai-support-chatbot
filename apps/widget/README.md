# Chat widget

> Built with Vite library mode (one IIFE bundle). See [`docs/ROADMAP.md`](../../docs/ROADMAP.md).

A small, framework-free script that any business can add to its website:

```html
<script src="https://your-domain.com/widget.js" data-key="YOUR_WIDGET_KEY" defer></script>
```

- Renders inside a Shadow DOM, so its styles never clash with the host page
- Chat bubble, message list, typing indicator
- Offers a "talk to a human" form when the bot can't answer

Run `npm ci && npm run typecheck && npm run build`. Copy `dist/widget.js` to
`../server/public/widget.js` for local API serving. Docker does this automatically.
Serve `demo.html` with `npm run dev` after replacing its widget key.
