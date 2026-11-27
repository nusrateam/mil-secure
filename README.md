# MIL-SECURE — Majburiy kirishni boshqarish platformasi

> **“Xavfsizlik — bizning ustuvor vazifamiz”**

**MIL-SECURE** — harbiy va davlat uslubidagi axborot tasniflash ssenariylarida **Mandatory Access Control (MAC)** hamda **Bell-LaPadula** maxfiylik modelini namoyish etuvchi ilg‘or **o‘quv simulyatsiyasi** platformasidir.

> **Muhim ogohlantirish:** Ushbu ilova faqat ta’lim va namoyish maqsadida yaratilgan. Unda faqat sintetik foydalanuvchilar, sintetik hujjatlar va shartli tashkilotlar ishlatiladi. Haqiqiy maxfiy, davlat yoki harbiy tizimlar uchun sertifikatlanmagan va ularga ulanmaydi.

---

## Arxitektura

```text
MIL-Secure/
├── backend/                  # FastAPI + SQLAlchemy 2 + Alembic + Argon2id + Pytest
│   ├── alembic/              # Ma'lumotlar bazasi migratsiyalari
│   ├── app/
│   │   ├── api/v1/           # Versiyalangan REST API (/api/v1/*)
│   │   ├── core/             # Konfiguratsiya va Argon2id/sessiya xavfsizligi
│   │   ├── db/               # Engine, session va sintetik seed skripti
│   │   ├── models/           # SQLAlchemy 2 ORM modellari
│   │   ├── schemas/          # Pydantic v2 so'rov/javob sxemalari
│   │   └── services/
│   │       ├── mac_policy_service.py   # Yagona manbali Bell-LaPadula MAC dvigateli
│   │       └── audit_service.py        # Append-only audit jurnali xizmati
│   └── tests/                # 16 ta avtomatlashtirilgan xavfsizlik va MAC testi
├── frontend/                 # React 18 + TypeScript + Vite + Tailwind + Recharts
│   └── src/
│       ├── components/       # Layout, modal, badge va qayta foydalaniluvchi UI
│       ├── contexts/         # AuthContext va ToastContext
│       ├── lib/              # Typed API klienti (CSRF & Cookie qo'llab-quvvatlash)
│       ├── pages/            # Barcha 9 modul + Login sahifasi
│       └── test/             # Vitest + React Testing Library integratsiya testlari
├── docker-compose.yml        # PostgreSQL 16 + Backend + Frontend konteynerlari
└── .env.example              # Muhit o'zgaruvchilari namunasi
```

### Ma’lumotlar bazasi tanlovi (PostgreSQL va SQLite)
- **Ishlab chiqarish / Docker Compose:** `docker-compose.yml` orqali **PostgreSQL 16** (`postgresql+psycopg://...`) bilan ishlaydi.
- **Lokal ishlab chiqish (PostgreSQL / Docker o‘rnatilmagan muhitlarda):** SQLAlchemy 2 va Alembic avtomatik ravishda lokal **SQLite** (`sqlite:///./mil_secure.db`) bilan mos ishlaydi va barcha migratsiyalar hamda testlarni to‘liq qo‘llab-quvvatlaydi.

---

## Bell-LaPadula MAC Modeli (`mac_policy_service.py`)

Illyustrativ o‘quv tasniflash darajalari:
1. **1 — OCHIQ**
2. **2 — XIZMAT UCHUN**
3. **3 — MAXFIY**
4. **4 — O‘TA MAXFIY**

Qoidalar (barcha qarorlar faqat backendda qabul qilinadi, administrator roli MAC cheklovlarini chetlab o‘tolmaydi):
- **No Read Up:** `subject.clearance_level >= object.classification_level` bo‘lgandagina o‘qish (`READ`) ga ruxsat beriladi.
- **No Write Down:** `subject.clearance_level <= object.classification_level` bo‘lgandagina yozish/tahrirlash/yaratish (`WRITE` / `UPDATE` / `CREATE` / `DELETE`) ga ruxsat beriladi.
- **Standart rad etish (Deny by default):** Nofaol foydalanuvchi, noma’lum amal yoki noto‘g‘ri daraja bo‘lsa rad etiladi va audit jurnaliga yoziladi.

---

## Talablar

- **Python** 3.11+ (yoki `uv`)
- **Node.js** 20+ va **npm**
- Ixtiyoriy: **Docker** va **Docker Compose** (PostgreSQL bilan ishga tushirish uchun)

---

## O‘rnatish va ishga tushirish

### 1. Muhit o‘zgaruvchilarini sozlash
`.env.example` faylidan `.env` yarating va ishlab chiqarish/umumiy muhitda `SECRET_KEY` qiymatini almashtiring.

### 2A. Windows PowerShell orqali lokal ishga tushirish

**Backend (1-terminal):**
```powershell
cd backend
uv venv --python 3.12
uv pip install -e ".[dev]"
.\.venv\Scripts\python.exe -m alembic upgrade head
.\.venv\Scripts\python.exe -m app.db.seed
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

**Frontend (2-terminal):**
```powershell
cd frontend
npm.cmd install
npm.cmd run dev
```

### 2B. macOS / Linux orqali lokal ishga tushirish

**Backend (1-terminal):**
```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -e ".[dev]"
alembic upgrade head
python -m app.db.seed
uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

**Frontend (2-terminal):**
```bash
cd frontend
npm install
npm run dev
```

### 2C. Docker Compose (PostgreSQL bilan)
```bash
cp .env.example .env
docker compose up --build
```

---

## URL manzillar

- **Frontend ilova:** http://localhost:5173
- **Backend API:** http://localhost:8000/api/v1
- **Swagger UI (API hujjatlari):** http://localhost:8000/docs
- **ReDoc:** http://localhost:8000/redoc

---

## Demo hisoblar (faqat lokal o‘quv va ishlab chiqish uchun)

> **Ogohlantirish:** Quyidagi parollar faqat lokal o‘quv simulyatsiyasi uchun yaratilgan. Umumiy yoki tarmoqqa ochiq muhitga joylashtirishdan oldin barcha parollarni va `SECRET_KEY` ni almashtiring.

| Foydalanuvchi | Parol | Rol | Ruxsat darajasi |
|---|---|---|---|
| `admin` | `MilSec!Admin2026#` | `SUPER_ADMINISTRATOR` | 4 — O‘ta maxfiy |
| `security` | `MilSec!Sec2026#` | `SECURITY_ADMINISTRATOR` | 3 — Maxfiy |
| `operator` | `MilSec!Staff2026#` | `STAFF` | 1 — Ochiq |
| `inspector` | `MilSec!Audit2026#` | `AUDITOR` | 2 — Xizmat uchun |

Seed skripti jami **13 ta sintetik foydalanuvchi** (jumladan 1 ta nofaol hisob), **22 ta sintetik hujjat**, **5 ta kirish so‘rovi** va **20 ta audit hodisasi** yaratadi.

---

## Avtomatlashtirilgan testlar

**Backend (Pytest — 16 ta xavfsizlik va MAC testi):**
```powershell
cd backend
.\.venv\Scripts\python.exe -m pytest -v
```

**Frontend (TypeScript build + Vitest):**
```powershell
cd frontend
npm.cmd run test
npm.cmd run build
```

---

## Xavfsizlik cheklovlari

- Ushbu dastur faqat **o‘quv va simulyatsiya** maqsadida ishlab chiqilgan.
- Real davlat yoki harbiy tasniflangan ma’lumotlarni saqlash va qayta ishlash uchun mo‘ljallanmagan.
- Lokal ishlab chiqish muhitida `COOKIE_SECURE=false` ishlatiladi; HTTPS muhitida `COOKIE_SECURE=true` qilib belgilang.
