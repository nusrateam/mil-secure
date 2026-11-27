# 2. Ma’lumotlar bazasi ER diagrammasi

Ushbu Entity-Relationship (ER) diagrammasi bevosita `backend/app/models/*.py` hamda `backend/alembic/versions/0001_initial_schema.py` migratsiya faylini tahlil qilish asosida tuzilgan va faqat kodda mavjud **9 ta jadval** hamda ularning haqiqiy birlamchi (PK), noyob (UK) va tashqi (FK) kalit bog‘lanishlarini ko‘rsatadi:

1. `users` — foydalanuvchilar, rollar va ruxsat darajalari (`clearance_level`).
2. `user_sessions` — server tomonidagi sessiyalar va CSRF tokenlari (`user_id` -> `users.id`, `ON DELETE CASCADE`).
3. `login_attempts` — kirish urinishlarini tezlik bo‘yicha cheklash jurnali (tashqi kalitsiz mustaqil jadval).
4. `classification_levels` — 4 ta o‘quv tasniflash darajasi (`level` PK: 1–4).
5. `documents` — hujjatlar (`classification_level` -> `classification_levels.level`, `owner_id` -> `users.id`).
6. `access_requests` — hujjatga kirish so‘rovlari (`requester_id`, `reviewed_by` -> `users.id`; `document_id` -> `documents.id`, `ON DELETE CASCADE`).
7. `audit_logs` — o‘zgartirib bo‘lmaydigan (append-only) audit jurnali (`actor_id` -> `users.id`, `ON DELETE SET NULL`).
8. `policy_versions` — Bell–LaPadula siyosati versiyalari (`updated_by` -> `users.id`, `ON DELETE SET NULL`).
9. `system_settings` — tizim va sessiya sozlamalari (`updated_by` -> `users.id`, `ON DELETE SET NULL`).

```mermaid
erDiagram
    users {
        INTEGER id PK
        VARCHAR_120 full_name
        VARCHAR_64 username UK
        VARCHAR_120 department
        VARCHAR_255 password_hash
        VARCHAR_32 role
        INTEGER clearance_level
        BOOLEAN is_active
        DATETIME created_at
        DATETIME updated_at
    }

    user_sessions {
        INTEGER id PK
        INTEGER user_id FK "ON DELETE CASCADE"
        VARCHAR_64 token_hash UK
        VARCHAR_64 csrf_token
        DATETIME expires_at
        DATETIME revoked_at
        VARCHAR_64 ip_address
        VARCHAR_255 user_agent
        DATETIME created_at
    }

    login_attempts {
        INTEGER id PK
        VARCHAR_64 username
        VARCHAR_64 ip_address
        BOOLEAN succeeded
        DATETIME attempted_at
    }

    classification_levels {
        INTEGER level PK
        VARCHAR_32 code UK
        VARCHAR_64 name
        TEXT description
        VARCHAR_32 badge_color
        BOOLEAN is_educational
        DATETIME updated_at
    }

    documents {
        INTEGER id PK
        VARCHAR_200 title
        TEXT description
        INTEGER classification_level FK
        INTEGER owner_id FK
        TEXT content
        VARCHAR_32 status
        DATETIME created_at
        DATETIME updated_at
    }

    access_requests {
        INTEGER id PK
        INTEGER requester_id FK
        INTEGER document_id FK "ON DELETE CASCADE"
        VARCHAR_16 requested_action
        TEXT reason
        VARCHAR_32 status
        INTEGER reviewed_by FK "nullable"
        TEXT review_note
        DATETIME reviewed_at
        DATETIME created_at
        DATETIME updated_at
    }

    audit_logs {
        INTEGER id PK
        DATETIME timestamp
        INTEGER actor_id FK "ON DELETE SET NULL, nullable"
        VARCHAR_64 actor_username
        VARCHAR_64 action
        VARCHAR_64 resource_type
        VARCHAR_64 resource_id
        VARCHAR_16 decision
        TEXT reason
        VARCHAR_32 policy_version
        VARCHAR_64 request_id
        VARCHAR_64 ip_address
    }

    policy_versions {
        INTEGER id PK
        VARCHAR_32 version UK
        VARCHAR_120 name
        TEXT description
        BOOLEAN no_read_up
        BOOLEAN no_write_down
        BOOLEAN is_active
        DATETIME created_at
        INTEGER updated_by FK "ON DELETE SET NULL, nullable"
    }

    system_settings {
        INTEGER id PK
        VARCHAR_120 app_name
        VARCHAR_255 tagline
        INTEGER session_timeout_minutes
        INTEGER audit_retention_days
        INTEGER max_login_attempts
        INTEGER login_window_minutes
        VARCHAR_255 educational_banner
        DATETIME updated_at
        INTEGER updated_by FK "ON DELETE SET NULL, nullable"
    }

    users ||--o{ user_sessions : "sessiyalar (CASCADE)"
    users ||--o{ documents : "egasi (owner_id)"
    classification_levels ||--o{ documents : "tasnif darajasi"
    users ||--o{ access_requests : "so‘rov yuboruvchi (requester_id)"
    users |o--o{ access_requests : "ko‘rib chiquvchi (reviewed_by)"
    documents ||--o{ access_requests : "hujjat so‘rovlari (CASCADE)"
    users |o--o{ audit_logs : "ijrochi (actor_id, SET NULL)"
    users |o--o{ policy_versions : "yangilagan (updated_by, SET NULL)"
    users |o--o{ system_settings : "yangilagan (updated_by, SET NULL)"
```

Eksport fayllari: [02-malumotlar-bazasi-er.svg](./02-malumotlar-bazasi-er.svg), [02-malumotlar-bazasi-er.png](./02-malumotlar-bazasi-er.png)
