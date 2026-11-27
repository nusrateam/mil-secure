# 1. MIL-SECURE Tizim arxitekturasi diagrammasi

Ushbu diagramma **MIL-SECURE** (*“Majburiy kirishni boshqarish platformasi”*) tizimining mavjud kod bazasiga asoslangan ko‘p qatlamli dasturiy arxitekturasini aks ettiradi:

- **Frontend (`frontend/`):** React 18, TypeScript, Vite, Tailwind CSS, TanStack Query, React Hook Form + Zod va Recharts. Barcha so‘rovlar `api.ts` orqali `HttpOnly` cookie va `X-CSRF-Token` himoyasi bilan `/api/v1` manziliga yuboriladi.
- **Backend (`backend/`):** FastAPI ilovasi xavfsizlik sarlavhalari va `X-Request-ID` middleware orqali barcha versiyalangan endpointlarni (`/api/v1/*`) boshqaradi.
- **Autentifikatsiya va RBAC:** Argon2id parol xeshlash, server tomonidagi `user_sessions` jadvali, kirish urinishlarini cheklash (`login_attempts`) va `require_roles()` rollar nazorati (`SUPER_ADMINISTRATOR`, `SECURITY_ADMINISTRATOR`, `STAFF`, `AUDITOR`).
- **MAC Policy Service:** `mac_policy_service.py` — barcha o‘qish va yozish qarorlarini Bell–LaPadula modeli bo‘yicha qabul qiluvchi yagona markaziy xizmat.
- **Audit Service:** `audit_service.py` — `AuditLog` jadvaliga tahrirlab/o‘chirib bo‘lmaydigan yozuvlarni qayd etadi va CSV eksportida formula inyeksiyasini bartaraf etadi.
- **Ma’lumotlar bazasi:** SQLAlchemy 2 ORM va Alembic migratsiyalari mahalliy rejimda **SQLite**, Docker Compose orqali esa **PostgreSQL 16** bilan ishlaydi.
- **Sinov qatlami:** Backend uchun `pytest` (16 ta test) va frontend uchun `Vitest` (4 ta test).

```mermaid
flowchart TB
    subgraph Client["Foydalanuvchi qatlami (Frontend — React 18 + TypeScript + Vite)"]
        UI["Veb-interfeys (Tailwind CSS + Recharts + Lucide)\n9 ta modul: Bosh sahifa, Foydalanuvchilar, Hujjatlar,\nMAC Simulator, Kirish so‘rovlari, Audit, Tahlillar, Tasniflar, Sozlamalar"]
        Forms["React Hook Form + Zod validatsiya"]
        Query["TanStack Query (kesh va sinxronizatsiya)"]
        ApiClient["API Klienti (frontend/src/lib/api.ts)\nHttpOnly Cookie + X-CSRF-Token + Vite /api/v1 proxy"]
        UI --> Forms
        UI --> Query
        Query --> ApiClient
    end

    subgraph Backend["Backend qatlami (FastAPI — Python 3.12+)"]
        MW["Middleware (app/main.py)\nCORSMiddleware, X-Request-ID, X-Frame-Options: DENY,\nX-Content-Type-Options: nosniff, Cache-Control: no-store"]
        Routers["REST API Routerlari (/api/v1/*)\nauth, users, documents, mac,\naccess-requests, audit-logs, analytics, classifications, settings"]
        AuthDeps["Autentifikatsiya va RBAC (deps.py + security.py)\nArgon2id parol xeshlash, SHA-256 server-side session,\nCSRF tekshiruvi, LoginAttempt rate limit, require_roles()"]
        MAC["MAC Policy Service (mac_policy_service.py)\nBell-LaPadula yagona qaror dvigateli:\nNo Read Up, No Write Down, Default Deny"]
        Audit["Audit Service (audit_service.py)\nAppend-only AuditLog (before_update/delete taqiqi)\nXavfsiz CSV eksport (formula inyeksiyasi himoyasi)"]

        MW --> Routers
        Routers --> AuthDeps
        Routers --> MAC
        Routers --> Audit
        MAC --> Audit
    end

    subgraph Data["Ma’lumotlar bazasi va Migratsiya qatlami"]
        ORM["SQLAlchemy 2 ORM (app/models/*)\n9 ta jadval"]
        Alembic["Alembic Migratsiyalari (0001_initial_schema.py)\nva Seed skripti (app/db/seed.py)"]
        SQLite[("SQLite (backend/mil_secure.db)\nMahalliy ishga tushirish va testlar")]
        Postgres[("PostgreSQL 16 (psycopg)\nDocker Compose ishlab chiqarish muhiti")]

        ORM --> SQLite
        ORM --> Postgres
        Alembic -.-> SQLite
        Alembic -.-> Postgres
    end

    subgraph Tests["Avtomatlashtirilgan sinov qatlami"]
        Pytest["Backend Pytest (tests/test_security_and_mac.py)\n16 ta xavfsizlik, MAC, RBAC va CSV testi"]
        Vitest["Frontend Vitest + Testing Library (src/test/app.test.tsx)\n4 ta asosiy oqim testi + tsc/vite build"]
    end

    ApiClient -- "HTTPS/HTTP JSON (/api/v1)" --> MW
    AuthDeps --> ORM
    MAC --> ORM
    Audit --> ORM
    Pytest -. "FastAPI TestClient" .-> Routers
    Vitest -. "Komponent/oqim testi" .-> UI
```

Eksport fayllari: [01-tizim-arxitekturasi.svg](./01-tizim-arxitekturasi.svg), [01-tizim-arxitekturasi.png](./01-tizim-arxitekturasi.png)
