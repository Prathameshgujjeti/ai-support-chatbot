# Admin panel

The dashboard where a business manages its support bot. Built with React 19,
Vite, TypeScript, Tailwind CSS v4, React Router and TanStack Query.

## Pages

| Page | What it does |
|---|---|
| **Sign in / Create account** | Each sign-up creates a business workspace and its first admin |
| **Dashboard** | Answer rate, conversations, questions needing attention, set-up checklist |
| **Documents** | Upload PDF/.txt/.md (drag and drop), paste text or import a web page; live processing status; re-process and delete |
| **Conversations** | Every visitor chat, with the sources each answer used |
| **Unanswered** | Questions the bot couldn't answer; mark resolved or reopen |
| **Try your bot** | Chat with the bot exactly as a visitor would, through the public widget API |
| **Settings & embed** | Business name, welcome message, handoff email, and the copy-paste embed code |

Works on phones too: the sidebar becomes a slide-out menu.

## Run it

Start the API first (see the [main README](../../README.md)), then:

```bash
cd apps/admin
npm install
npm run dev
```

Open http://localhost:5173. In development, Vite proxies `/api` to
`http://localhost:4000`, so no CORS setup is needed.

## Build for production

```bash
VITE_API_URL=https://api.yourdomain.com npm run build
```

This outputs static files in `dist/` that can be hosted anywhere (Vercel,
Netlify, S3 + CloudFront). Add the panel's URL to the API's `CORS_ORIGINS`.

## Structure

```
src/
├── lib/
│   ├── api.ts       # Typed fetch wrapper: token, errors, sign-out on 401
│   ├── auth.tsx     # Signed-in admin context (login, register, logout)
│   ├── types.ts     # API response types
│   └── format.ts    # Dates, percentages, error messages
├── components/
│   ├── Layout.tsx   # Sidebar / mobile menu shell
│   ├── RouteError.tsx
│   └── ui.tsx       # Button, Card, Badge, Field, Spinner…
├── pages/           # One file per screen
├── App.tsx          # Routes and the login guard
└── main.tsx
```
