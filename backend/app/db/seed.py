from datetime import datetime, timedelta, timezone
import uuid

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.security import hash_password
from app.db.session import SessionLocal
from app.models.audit import AuditLog, PolicyVersion, SystemSetting
from app.models.document import AccessRequest, ClassificationLevel, Document, DocumentStatus, RequestStatus
from app.models.user import User, UserRole

DEMO_ACCOUNTS = [
    ("Dilshodbek Karimov", "admin", "Bosh boshqaruv markazi", UserRole.SUPER_ADMINISTRATOR.value, 4, "MilSec!Admin2026#", True),
    ("Azizbek Aliyev", "security", "Axborot xavfsizligi boshqarmasi", UserRole.SECURITY_ADMINISTRATOR.value, 3, "MilSec!Sec2026#", True),
    ("Sardorbek Rustamov", "operator", "Tezkor tahlil bo‘limi", UserRole.STAFF.value, 1, "MilSec!Staff2026#", True),
    ("Malika Toshmatova", "inspector", "Ichki audit va nazorat bo‘limi", UserRole.AUDITOR.value, 2, "MilSec!Audit2026#", True),
    ("Jasur Abdullayev", "j.abdullayev", "Kiberhimoya bo‘linmasi", UserRole.STAFF.value, 2, "MilSec!Demo2026#", True),
    ("Nargiza Qodirova", "n.qodirova", "Strategik rejalashtirish bo‘limi", UserRole.STAFF.value, 3, "MilSec!Demo2026#", True),
    ("Bekzod Tursunov", "b.tursunov", "Aloqa va shifrlash markazi", UserRole.STAFF.value, 4, "MilSec!Demo2026#", True),
    ("Shohruh Mirzayev", "s.mirzayev", "Moddiy-texnik ta’minot bo‘limi", UserRole.STAFF.value, 1, "MilSec!Demo2026#", True),
    ("Kamola Xolmatova", "k.xolmatova", "Axborot xavfsizligi boshqarmasi", UserRole.SECURITY_ADMINISTRATOR.value, 4, "MilSec!Demo2026#", True),
    ("Otabek Ismoilov", "o.ismoilov", "Ichki audit va nazorat bo‘limi", UserRole.AUDITOR.value, 3, "MilSec!Demo2026#", True),
    ("Farrux Normatov", "f.normatov", "Geotahlil laboratoriyasi", UserRole.STAFF.value, 2, "MilSec!Demo2026#", True),
    ("Zarina Yo‘ldosheva", "z.yoldosheva", "Huquqiy ekspertiza bo‘limi", UserRole.STAFF.value, 3, "MilSec!Demo2026#", True),
    ("Temur Sobirov", "t.sobirov", "Arxiv bo‘limi (Nofaol)", UserRole.STAFF.value, 2, "MilSec!Demo2026#", False),
]


CLASSIFICATION_SEED = [
    (
        1,
        "OCHIQ",
        "Ochiq",
        "O‘quv tasnifi (1-daraja): barcha ro‘yxatdan o‘tgan foydalanuvchilar uchun mo‘ljallangan umumiy ma’lumotlar.",
        "emerald",
    ),
    (
        2,
        "XIZMAT_UCHUN",
        "Xizmat uchun",
        "O‘quv tasnifi (2-daraja): tashkilot ichki xizmat faoliyati bilan bog‘liq sintetik materiallar.",
        "amber",
    ),
    (
        3,
        "MAXFIY",
        "Maxfiy",
        "O‘quv tasnifi (3-daraja): ruxsat darajasi 3 va undan yuqori foydalanuvchilar o‘qishi mumkin bo‘lgan o‘quv hujjatlari.",
        "orange",
    ),
    (
        4,
        "OTA_MAXFIY",
        "O‘ta maxfiy",
        "O‘quv tasnifi (4-daraja): eng yuqori o‘quv tasnif darajasi, faqat 4-darajali subyektlar o‘qishi mumkin.",
        "red",
    ),
]


DOCUMENTS_SEED = [
    ("Tarmoq xavfsizligi bo‘yicha umumiy yo‘riqnoma", "O‘quv tashkiloti xodimlari uchun asosiy kiberxavfsizlik qoidalari.", 1, "operator"),
    ("Kadrlar tayyorlash o‘quv dasturi 2026", "Yillik kiberxavfsizlik mashg‘ulotlari jadvali (sintetik).", 1, "s.mirzayev"),
    ("Texnik jihozlardan foydalanish qo‘llanmasi", "Ish stansiyalarini sozlash bo‘yicha ochiq metodik qo‘llanma.", 1, "operator"),
    ("Axborot tizimlari lug‘ati va atamalari", "MAC va RBAC terminologiyasi bo‘yicha o‘quv ma’lumotnoma.", 1, "j.abdullayev"),
    ("Favqulodda aloqa kanallari ro‘yxati (namuna)", "O‘quv mashqlari uchun sintetik navbatchilik telefonlari.", 1, "f.normatov"),
    ("Ichki tarmoq segmentatsiyasi sxemasi", "Bo‘linmalararo VLAN va xavfsizlik zonalari tavsifi (o‘quv).", 2, "j.abdullayev"),
    ("Tadbirlar xavfsizligi rejasi — II chorak", "O‘quv poligoni tadbirlarini tashkil etish bo‘yicha xizmat rejasi.", 2, "security"),
    ("Foydalanuvchi ruxsatlarini tekshirish bayonnomasi", "Choraklik ruxsat darajalari auditi natijalari (sintetik).", 2, "inspector"),
    ("VPN shlyuzlarini monitoring qilish tartibi", "Shifrlangan kanallar holatini kuzatish bo‘yicha xizmat yo‘riqnomasi.", 2, "f.normatov"),
    ("Server xonalariga kirish nazorati reglamenti", "Fizik va mantiqiy kirish nazorati integratsiyasi (o‘quv).", 2, "j.abdullayev"),
    ("Tashqi aloqa tugunlari inventarizatsiyasi", "Simulyatsiya qilingan markaziy tugunlar texnik pasporti.", 2, "security"),
    ("Kiberhodisalarga javob berish ssenariysi #04", "Simulyatsiya qilingan DDoS hujumini bartaraf etish protokoli.", 3, "n.qodirova"),
    ("Davlat axborot tizimi xavfsizlik strategiyasi (o‘quv)", "Bell-LaPadula modeli asosidagi himoya arxitekturasi loyihasi.", 3, "security"),
    ("Tahliliy hisobot: Tarmoq anomaliyalari", "Sun’iy yaratilgan trafik tahlili va shubhali ulanishlar xulosasi.", 3, "z.yoldosheva"),
    ("Kriptografik kalitlarni almashtirish jadvali", "O‘quv stendi uchun kalitlarni rotatsiya qilish siyosati.", 3, "k.xolmatova"),
    ("Chegara marshrutizatorlari konfiguratsiya auditi", "Sintetik mudofaa perimetri tahlili hisoboti.", 3, "o.ismoilov"),
    ("Strategik ma’lumotlar bazasi zaxira rejasi", "Favqulodda tiklash (DRP) bo‘yicha maxfiy o‘quv hujjati.", 3, "n.qodirova"),
    ("Markaziy qo‘mondonlik aloqa shifrlash protokoli", "Faqat 4-darajali o‘quv subyektlari uchun sintetik protokol tavsifi.", 4, "admin"),
    ("Kiberrazvedka simulyatsiyasi hisoboti — Alpha", "O‘quv ssenariysi: perimetr himoyasini sinovdan o‘tkazish xulosasi.", 4, "b.tursunov"),
    ("Yadroviy infratuzilma himoyasi o‘quv maketi", "Sintetik muhim obyektlar uchun ko‘p darajali himoya modeli.", 4, "k.xolmatova"),
    ("Maxsus tezkor aloqa kalitlari matritsasi (namuna)", "Ta’lim maqsadidagi shartli kalit boshqaruv hujjati.", 4, "admin"),
    ("Yuqori darajali tizim zaifliklari reyestri", "O‘quv tahlil: kritik zaifliklarni yopish ustuvor rejasi.", 4, "b.tursunov"),
]


def seed_database(db: Session | None = None) -> None:
    own_session = db is None
    if db is None:
        db = SessionLocal()

    try:
        now = datetime.now(timezone.utc)

        # 1. Classification levels (illustrative educational labels)
        for level, code, name, desc, color in CLASSIFICATION_SEED:
            existing = db.get(ClassificationLevel, level)
            if not existing:
                db.add(
                    ClassificationLevel(
                        level=level,
                        code=code,
                        name=name,
                        description=desc,
                        badge_color=color,
                        is_educational=True,
                        updated_at=now,
                    )
                )
        db.flush()

        # 2. Users
        username_to_user: dict[str, User] = {}
        for full_name, username, dept, role, clearance, raw_pwd, is_active in DEMO_ACCOUNTS:
            user = db.scalar(select(User).where(User.username == username))
            if not user:
                user = User(
                    full_name=full_name,
                    username=username,
                    department=dept,
                    password_hash=hash_password(raw_pwd),
                    role=role,
                    clearance_level=clearance,
                    is_active=is_active,
                    created_at=now - timedelta(days=20),
                    updated_at=now - timedelta(days=2),
                )
                db.add(user)
                db.flush()
            username_to_user[username] = user

        admin_user = username_to_user["admin"]

        # 3. Policy version & system settings
        if not db.scalar(select(PolicyVersion).where(PolicyVersion.version == "BLP-1.0")):
            db.add(
                PolicyVersion(
                    version="BLP-1.0",
                    name="Bell-LaPadula Standart MAC Siyosati",
                    description="No Read Up (o‘qishda yuqoriga taqiq) va No Write Down (yozishda pastga taqiq) tamoyillarini qo‘llovchi o‘quv siyosati.",
                    no_read_up=True,
                    no_write_down=True,
                    is_active=True,
                    created_at=now - timedelta(days=30),
                    updated_by=admin_user.id,
                )
            )

        if not db.scalar(select(SystemSetting)):
            db.add(
                SystemSetting(
                    app_name="MIL-SECURE",
                    tagline="Xavfsizlik — bizning ustuvor vazifamiz",
                    session_timeout_minutes=30,
                    audit_retention_days=90,
                    max_login_attempts=5,
                    login_window_minutes=5,
                    educational_banner="O‘quv simulyatsiyasi — real maxfiy ma’lumotlar bilan ishlash uchun mo‘ljallanmagan",
                    updated_at=now - timedelta(days=10),
                    updated_by=admin_user.id,
                )
            )
        db.flush()

        # 4. Documents (only seed if empty)
        doc_count = db.scalar(select(func.count(Document.id))) or 0
        seeded_docs: list[Document] = []
        if doc_count == 0:
            for idx, (title, desc, level, owner_uname) in enumerate(DOCUMENTS_SEED):
                owner = username_to_user.get(owner_uname, admin_user)
                level_label = dict((lvl, nm) for lvl, _, nm, _, _ in CLASSIFICATION_SEED)[level]
                content = (
                    f"[O‘QUV SIMULYATSIYASI HUJJATI — {level_label.upper()} ({level}-DARAJA)]\n\n"
                    f"Sarlavha: {title}\n"
                    f"Bo‘lim: {owner.department}\n"
                    f"Mas’ul muallif: {owner.full_name}\n\n"
                    f"Mazmun (sintetik namuna #{idx + 1}):\n"
                    f"{desc}\n\n"
                    f"Ushbu hujjat faqat Mandatory Access Control (MAC) va Bell-LaPadula modelini "
                    f"o‘rgatish uchun yaratilgan sintetik o‘quv materialidir. Real tashkilot yoki "
                    f"maxfiy axborotga aloqasi yo‘q."
                )
                doc = Document(
                    title=title,
                    description=desc,
                    classification_level=level,
                    owner_id=owner.id,
                    content=content,
                    status=DocumentStatus.ACTIVE.value,
                    created_at=now - timedelta(days=14 - (idx % 12), hours=idx % 8),
                    updated_at=now - timedelta(days=7 - (idx % 6)),
                )
                db.add(doc)
                seeded_docs.append(doc)
            db.flush()
        else:
            seeded_docs = list(db.scalars(select(Document).order_by(Document.id)).all())

        # 5. Access requests (only seed if empty)
        req_count = db.scalar(select(func.count(AccessRequest.id))) or 0
        if req_count == 0 and len(seeded_docs) >= 20:
            op = username_to_user["operator"]
            jasur = username_to_user["j.abdullayev"]
            farrux = username_to_user["f.normatov"]
            nargiza = username_to_user["n.qodirova"]
            sec = username_to_user["security"]

            requests_data = [
                AccessRequest(
                    requester_id=op.id,
                    document_id=seeded_docs[12].id,
                    requested_action="READ",
                    reason="O‘quv topshirig‘i doirasida tarmoq arxitekturasi bilan tanishish zarur.",
                    status=RequestStatus.PENDING.value,
                    created_at=now - timedelta(hours=6),
                    updated_at=now - timedelta(hours=6),
                ),
                AccessRequest(
                    requester_id=jasur.id,
                    document_id=seeded_docs[17].id,
                    requested_action="READ",
                    reason="Shifrlash protokoli bo‘yicha laboratoriya mashg‘ulotini bajarish.",
                    status=RequestStatus.PENDING.value,
                    created_at=now - timedelta(hours=14),
                    updated_at=now - timedelta(hours=14),
                ),
                AccessRequest(
                    requester_id=farrux.id,
                    document_id=seeded_docs[13].id,
                    requested_action="READ",
                    reason="Geotahlil bilan bog‘liq tarmoq anomaliyalarini solishtirish.",
                    status=RequestStatus.APPROVED.value,
                    reviewed_by=sec.id,
                    review_note="Ma’muriy so‘rov tasdiqlandi; biroq MAC No Read Up tekshiruvi saqlanib qoladi.",
                    reviewed_at=now - timedelta(days=1),
                    created_at=now - timedelta(days=2),
                    updated_at=now - timedelta(days=1),
                ),
                AccessRequest(
                    requester_id=op.id,
                    document_id=seeded_docs[18].id,
                    requested_action="READ",
                    reason="Alpha hisoboti bo‘yicha umumiy xulosa olish.",
                    status=RequestStatus.REJECTED.value,
                    reviewed_by=admin_user.id,
                    review_note="1-darajali xodim uchun 4-darajali o‘quv hujjatiga kirish maqsadga muvofiq emas.",
                    reviewed_at=now - timedelta(days=2),
                    created_at=now - timedelta(days=3),
                    updated_at=now - timedelta(days=2),
                ),
                AccessRequest(
                    requester_id=nargiza.id,
                    document_id=seeded_docs[20].id,
                    requested_action="WRITE",
                    reason="Kalitlar matritsasi bo‘yicha qo‘shimcha izoh kiritish.",
                    status=RequestStatus.PENDING.value,
                    created_at=now - timedelta(hours=3),
                    updated_at=now - timedelta(hours=3),
                ),
            ]
            db.add_all(requests_data)
            db.flush()

        # 6. Audit logs (only seed if empty)
        audit_count = db.scalar(select(func.count(AuditLog.id))) or 0
        if audit_count == 0 and len(seeded_docs) >= 20:
            sec = username_to_user["security"]
            op = username_to_user["operator"]
            ins = username_to_user["inspector"]
            jasur = username_to_user["j.abdullayev"]
            bekzod = username_to_user["b.tursunov"]
            nargiza = username_to_user["n.qodirova"]

            sample_events = [
                (6, 18, admin_user, "LOGIN_SUCCESS", "auth", str(admin_user.id), "ALLOW", "Tizimga muvaffaqiyatli kirildi."),
                (6, 14, op, "DOCUMENT_READ", "document", str(seeded_docs[0].id), "ALLOW", "Ruxsat berildi: 1-darajali subyekt 1-darajali hujjatni o‘qidi."),
                (6, 12, op, "ACCESS_DENIED", "document", str(seeded_docs[12].id), "DENY", "Rad etildi: No Read Up qoidasi buzildi (1 < 3)."),
                (5, 16, sec, "DOCUMENT_READ", "document", str(seeded_docs[11].id), "ALLOW", "Ruxsat berildi: 3-darajali subyekt 3-darajali hujjatni o‘qidi."),
                (5, 10, admin_user, "ACCESS_DENIED", "document", str(seeded_docs[5].id), "DENY", "Rad etildi: No Write Down qoidasi buzildi (4 > 2)."),
                (4, 15, jasur, "DOCUMENT_WRITE", "document", str(seeded_docs[11].id), "ALLOW", "Ruxsat berildi: 2-darajali subyekt 3-darajali hujjatga yozdi (No Write Down mos)."),
                (4, 11, ins, "AUDIT_VIEW", "audit_logs", "all", "ALLOW", "Auditor jurnali ko‘zdan kechirildi."),
                (3, 17, nargiza, "DOCUMENT_READ", "document", str(seeded_docs[6].id), "ALLOW", "Ruxsat berildi: 3-darajali subyekt 2-darajali hujjatni o‘qidi."),
                (3, 9, op, "ACCESS_DENIED", "document", str(seeded_docs[18].id), "DENY", "Rad etildi: No Read Up qoidasi buzildi (1 < 4)."),
                (2, 19, bekzod, "ACCESS_DENIED", "document", str(seeded_docs[1].id), "DENY", "Rad etildi: No Write Down qoidasi buzildi (4 > 1)."),
                (2, 13, sec, "REQUEST_APPROVE", "access_request", "3", "ALLOW", "Kirish so‘rovi ma’muriy jihatdan tasdiqlandi."),
                (2, 8, admin_user, "REQUEST_REJECT", "access_request", "4", "INFO", "Kirish so‘rovi rad etildi."),
                (1, 20, bekzod, "DOCUMENT_READ", "document", str(seeded_docs[17].id), "ALLOW", "Ruxsat berildi: 4-darajali subyekt 4-darajali hujjatni o‘qidi."),
                (1, 15, jasur, "ACCESS_DENIED", "document", str(seeded_docs[13].id), "DENY", "Rad etildi: No Read Up qoidasi buzildi (2 < 3)."),
                (1, 10, sec, "MAC_SIMULATE", "mac_policy", "level:4", "DENY", "Simulyatsiya: 3-darajali subyekt 4-darajali hujjatni o‘qiy olmaydi (No Read Up)."),
                (0, 12, admin_user, "DOCUMENT_READ", "document", str(seeded_docs[19].id), "ALLOW", "Ruxsat berildi: 4-darajali subyekt 4-darajali hujjatni o‘qidi."),
                (0, 8, op, "LOGIN_SUCCESS", "auth", str(op.id), "ALLOW", "Tizimga muvaffaqiyatli kirildi."),
                (0, 6, op, "MAC_SIMULATE", "mac_policy", "level:3", "DENY", "Simulyatsiya: No Read Up qoidasi buzildi."),
                (0, 4, ins, "DOCUMENT_READ", "document", str(seeded_docs[7].id), "ALLOW", "Ruxsat berildi: 2-darajali subyekt 2-darajali hujjatni o‘qidi."),
                (0, 2, sec, "USER_UPDATE", "user", str(jasur.id), "ALLOW", "Foydalanuvchi profil ma’lumotlari yangilandi."),
            ]

            for days_ago, hours_ago, actor, act, res_type, res_id, dec, rsn in sample_events:
                db.add(
                    AuditLog(
                        timestamp=now - timedelta(days=days_ago, hours=hours_ago),
                        actor_id=actor.id,
                        actor_username=actor.username,
                        action=act,
                        resource_type=res_type,
                        resource_id=res_id,
                        decision=dec,
                        reason=rsn,
                        policy_version="BLP-1.0",
                        request_id=str(uuid.uuid4()),
                        ip_address="127.0.0.1",
                    )
                )

        db.commit()
    finally:
        if own_session:
            db.close()


if __name__ == "__main__":
    seed_database()
    print("MIL-SECURE synthetic demo database seeded successfully.")
