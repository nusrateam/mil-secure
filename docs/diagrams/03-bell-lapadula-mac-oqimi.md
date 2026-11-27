# 3. Bell–LaPadula MAC algoritmi blok-sxemasi

Ushbu blok-sxema `backend/app/api/deps.py`, `backend/app/api/v1/documents.py`, `backend/app/api/v1/mac.py` hamda `backend/app/services/mac_policy_service.py` fayllarida amalga oshirilgan **Mandatory Access Control (MAC)** qaror qabul qilish algoritmini bosqichma-bosqich ko‘rsatadi:

1. **Autentifikatsiya:** Har bir so‘rovda Bearer token yoki `HttpOnly` sessiya cookie (hamda mutatsion so‘rovlarda `X-CSRF-Token`) serverdagi `user_sessions` jadvali orqali tekshiriladi.
2. **Faollik tekshiruvi:** `subject.is_active` maydoni `True` bo‘lmasa, kirish darhol rad etiladi.
3. **RBAC va MAC ajratilishi:** Rolga asoslangan cheklovlar (masalan, `AUDITOR` faqat o‘qishi, `STAFF` faqat o‘z hujjatini tahrirlashi) tekshiriladi. **Administrator (`SUPER_ADMINISTRATOR`, `SECURITY_ADMINISTRATOR`) rollari ham MAC maxfiylik qoidalarini chetlab o‘ta olmaydi** va tasdiqlangan `AccessRequest` MAC darajasini oshirmaydi.
4. **Darajalar validatsiyasi:** Subyekt (`subject.clearance_level`) va obyekt (`object.classification_level`) 1–4 oralig‘ida ekanligi tekshiriladi.
5. **Bell–LaPadula qoidalari:**
   - **READ (No Read Up):** `subject_level >= object_level` bo‘lganda `ALLOW`, aks holda `DENY`.
   - **WRITE / UPDATE / CREATE / DELETE (No Write Down):** `subject_level <= object_level` bo‘lganda `ALLOW`, aks holda `DENY`.
   - **Noma’lum amal:** `Default Deny` (`DENY`).
6. **Audit jurnaliga yozish:** Har bir qaror (`ALLOW` ham, `DENY` ham) `audit_service.record_audit_event()` orqali o‘zgartirib bo‘lmaydigan `audit_logs` jadvaliga yoziladi. Rad etilgan holatlarda hujjat matni hech qachon javobga kiritilmaydi.

```mermaid
flowchart TD
    Start(["Kirish so‘rovi: Hujjatni o‘qish / yozish / tahrirlash\nyoki MAC Simulator tekshiruvi"]) --> Auth["1. Autentifikatsiya (deps.py)\nBearer token yoki HttpOnly session cookie + CSRF,\nserver-side UserSession muddati va bekor qilinmaganligini tekshirish"]

    Auth --> AuthOK{"Sessiya yaroqlimi?"}
    AuthOK -- "Yo‘q" --> Err401(["401 Unauthorized / 403 CSRF\nKirish rad etiladi"])
    AuthOK -- "Ha" --> ActiveCheck{"2. Foydalanuvchi faolmi?\n(subject.is_active == True)"}

    ActiveCheck -- "Yo‘q" --> DenyInactive["DENY: Subject Status Check\nFoydalanuvchi hisobi faol emas"]
    ActiveCheck -- "Ha" --> RBAC["3. RBAC rol va egalik tekshiruvi\n(AUDITOR yozolmaydi; STAFF faqat o‘z hujjatini tahrirlaydi)\nMuhim: SUPER_ADMIN / SECURITY_ADMIN ham MAC ni chetlab o‘tolmaydi!"]

    RBAC --> LevelCheck{"4. Darajalarni aniqlash va tekshirish\nsubject_level (clearance_level) va object_level\n1..4 oralig‘idami?"}
    LevelCheck -- "Yo‘q" --> DenyLevel["DENY: Classification Validation\nNoto‘g‘ri daraja (1–4 oralig‘ida bo‘lishi shart)"]
    LevelCheck -- "Ha" --> ActionType{"5. Amal turini aniqlash\n(mac_policy_service.py)"}

    ActionType -- "READ" --> RuleRead{"No Read Up qoidasi:\nsubject_level >= object_level ?"}
    RuleRead -- "Ha" --> AllowRead["ALLOW (No Read Up mos)\nO‘qishga ruxsat berildi"]
    RuleRead -- "Yo‘q" --> DenyRead["DENY (No Read Up buzildi)\nYuqori darajadagi hujjatni o‘qib bo‘lmaydi"]

    ActionType -- "WRITE / UPDATE / CREATE / DELETE" --> RuleWrite{"No Write Down qoidasi:\nsubject_level <= object_level ?"}
    RuleWrite -- "Ha" --> AllowWrite["ALLOW (No Write Down mos)\nYozishga ruxsat berildi"]
    RuleWrite -- "Yo‘q" --> DenyWrite["DENY (No Write Down buzildi)\nQuyi darajadagi hujjatga yozib bo‘lmaydi"]

    ActionType -- "Noma’lum amal" --> DenyDefault["DENY: Default Deny\nStandart rad etish siyosati"]

    AllowRead --> AuditStep["6. Audit jurnaliga yozish (audit_service.py)\naudit_logs jadvaliga ALLOW/DENY,\nsabab, policy_version va request_id yoziladi"]
    AllowWrite --> AuditStep
    DenyInactive --> AuditStep
    DenyLevel --> AuditStep
    DenyRead --> AuditStep
    DenyWrite --> AuditStep
    DenyDefault --> AuditStep

    AuditStep --> FinalDecision{"Yakuniy qaror?"}
    FinalDecision -- "ALLOW" --> ReturnAllow(["200 / 201 OK: Ruxsat etilgan hujjat matni\nyoki amal natijasi qaytariladi"])
    FinalDecision -- "DENY" --> ReturnDeny(["403 Forbidden (yoki Simulyatorda DENY)\nHujjat matni hech qachon oshkor qilinmaydi"])
```

Eksport fayllari: [03-bell-lapadula-mac-oqimi.svg](./03-bell-lapadula-mac-oqimi.svg), [03-bell-lapadula-mac-oqimi.png](./03-bell-lapadula-mac-oqimi.png)
