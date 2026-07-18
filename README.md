# OptimusAI — Multi-Agent AI Customer Support

A full-stack AI customer support system using multi-agent routing, RAG, and LLMs.

---

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | Next.js 15, TypeScript, Tailwind CSS |
| Backend | Python FastAPI |
| LLM | Groq (Llama 3.3 70B) |
| Embeddings | sentence-transformers/all-MiniLM-L6-v2 |
| Vector DB | ChromaDB |
| Database | MongoDB |
| Auth | OTP via Gmail SMTP, JWT |

---

## Prerequisites

- Node.js 20+
- Python 3.11+
- MongoDB (local or MongoDB Atlas URI)
- Groq API key — https://console.groq.com
- Gmail account with App Password enabled

---

## Backend Setup

### 1. Navigate to backend

```bash
cd backend
```

### 2. Create virtual environment

```bash
python -m venv venv

# Windows
venv\Scripts\activate

# macOS / Linux
source venv/bin/activate
```

### 3. Install dependencies

```bash
pip install -r requirements.txt
```

### 4. Configure environment variables

Copy the example file and fill in your values:

```bash
cp .env.example .env
```

Edit `backend/.env`:

```env
# MongoDB
MONGODB_URI=mongodb://localhost:27017
DB_NAME=optimusai

# Groq LLM
GROQ_API_KEY=your_groq_api_key_here

# JWT
JWT_SECRET=your_random_secret_here
JWT_ALGORITHM=HS256
ACCESS_TOKEN_EXPIRE_MINUTES=10080

# OTP email (Gmail with App Password)
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=your_email@gmail.com
SMTP_PASSWORD=your_gmail_app_password

# Admin emails (comma-separated)
ADMIN_EMAILS=admin@example.com

# Frontend origin for CORS
FRONTEND_ORIGINS=http://localhost:4028
```

> **Gmail App Password**: Go to Google Account → Security → 2-Step Verification → App Passwords. Generate a password for "Mail".

### 5. Build the knowledge base index

Run once to ingest PDFs into ChromaDB:

```bash
python -m backend.knowledge_base.ingest
```

This reads all PDFs from `backend/knowledge_base/pdfs/` and indexes them.

### 6. Start the backend server

```bash
python -m uvicorn backend.main:app --reload --port 8000
```

Backend runs at: http://localhost:8000

API docs available at: http://localhost:8000/docs

---

## Frontend Setup

### 1. Install dependencies (project root)

```bash
npm install
```

### 2. Configure environment variables

Create `.env` in the project root (already included — verify values):

```env
NEXT_PUBLIC_API_URL=http://localhost:8000
```

### 3. Start the development server

```bash
npm run dev
```

Frontend runs at: http://localhost:4028

---

## Admin Panel

The admin panel is at `/admin`. Log in with an email listed in `ADMIN_EMAILS`.

Features:
- Knowledge base document management (upload / delete PDFs, force reindex)
- Analytics dashboard (users, conversations, agent distribution, satisfaction score, system health)

---

## Project Structure

```
optimusai/
├── backend/
│   ├── agents/
│   │   ├── prompts.py          # System prompts for all 8 agents
│   │   └── router.py           # Intent detection + multi-agent fan-out + aggregator
│   ├── api/
│   │   ├── chat.py             # POST /chat/message
│   │   ├── conversations.py    # CRUD /conversations
│   │   ├── analytics.py        # GET /admin/analytics
│   │   ├── admin_kb.py         # Knowledge base management
│   │   ├── feedback.py         # POST /feedback
│   │   ├── login.py            # OTP login
│   │   ├── signup.py           # OTP signup
│   │   └── account.py          # Account stats
│   ├── core/
│   │   ├── config.py           # Settings (pydantic)
│   │   └── security.py         # JWT encode/decode
│   ├── database/
│   │   └── mongo.py            # Motor async MongoDB client
│   ├── knowledge_base/
│   │   ├── ingest.py           # PDF → chunks → ChromaDB
│   │   ├── retriever.py        # Semantic search wrapper
│   │   └── pdfs/               # Company knowledge base PDFs
│   ├── models/
│   │   └── schemas.py          # Pydantic request/response models
│   ├── services/
│   │   ├── email_service.py    # SMTP OTP delivery
│   │   └── otp_service.py      # OTP creation and verification
│   ├── main.py                 # FastAPI app entry point
│   └── requirements.txt
│
├── src/
│   ├── app/
│   │   ├── components/
│   │   │   ├── ChatInterface.tsx    # Full chat UI with agent routing display
│   │   │   ├── Dashboard.tsx        # Dashboard container
│   │   │   └── ...
│   │   ├── admin/
│   │   │   └── page.tsx             # Admin KB management page
│   │   └── chat/
│   │       └── page.tsx             # Chat page route
│   ├── components/
│   │   └── panels/
│   │       ├── DashboardPanel.tsx   # Analytics dashboard
│   │       ├── HistoryPanel.tsx     # Conversation history
│   │       ├── KBPanel.tsx          # Knowledge base viewer
│   │       ├── SettingsPanel.tsx    # User settings
│   │       └── AccountPanel.tsx     # Account stats
│   ├── context/
│   │   └── AuthContext.tsx          # JWT auth context
│   └── lib/
│       └── api.ts                   # All API client functions
│
└── knowledge_base/
    └── pdfs/                        # (same as backend/knowledge_base/pdfs/)
```

---

## Agent Architecture

Queries are classified by an Intent Detection Agent and routed to one or more specialists:

| Agent | Handles |
|---|---|
| billing | Payments, invoices, subscriptions |
| technical | Bugs, login, installation, errors |
| product | Features, plans, how-to |
| complaint | Frustration, dissatisfaction |
| refund | Refund requests, cancellations |
| faq | Policies, general questions |
| escalation | Human handoff requests |
| out_of_scope | Off-topic queries |

Multi-intent queries fan out to multiple agents in parallel; a Response Aggregator merges the replies into one coherent answer.

---

## Available Scripts

```bash
# Frontend
npm run dev          # Dev server (port 4028)
npm run build        # Production build
npm run lint         # ESLint check
npm run format       # Prettier format

# Backend
python -m uvicorn backend.main:app --reload --port 8000   # Dev server
python -m backend.knowledge_base.ingest                    # Rebuild KB index
```

---

## Deployment

| Service | Platform |
|---|---|
| Frontend | Vercel — connect GitHub repo, set env vars |
| Backend | Railway or Render — set env vars, start command: `uvicorn backend.main:app --host 0.0.0.0 --port 8000` |
| Database | MongoDB Atlas — replace `MONGODB_URI` with Atlas connection string |

After deploying backend, update `FRONTEND_ORIGINS` in backend env and update the Next.js rewrite in `next.config.mjs` to point to the live backend URL.

---

## Deliverables Checklist

- [x] Source code (frontend + backend)
- [x] Knowledge base PDFs (8 documents)
- [x] README with setup instructions
- [ ] Project report (PDF)
- [ ] Demonstration video
- [ ] Deployment links
