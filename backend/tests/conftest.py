from collections.abc import Generator
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event
from sqlalchemy.orm import Session, sessionmaker

from app.core.security import hash_password
from app.db.base import Base
from app.db.session import get_db
from app.main import app
from app.models.audit import PolicyVersion, SystemSetting
from app.models.document import ClassificationLevel, Document
from app.models.user import User, UserRole


@pytest.fixture()
def db_session(tmp_path) -> Generator[Session, None, None]:
    db_file = tmp_path / "test_mil_secure.db"
    engine = create_engine(
        f"sqlite:///{db_file.as_posix()}",
        connect_args={"check_same_thread": False},
    )

    @event.listens_for(engine, "connect")
    def set_sqlite_pragma(dbapi_connection, connection_record):
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()

    Base.metadata.create_all(bind=engine)
    TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    db = TestingSessionLocal()

    # Seed core reference data for tests
    for level, code, name in [
        (1, "OCHIQ", "Ochiq"),
        (2, "XIZMAT_UCHUN", "Xizmat uchun"),
        (3, "MAXFIY", "Maxfiy"),
        (4, "OTA_MAXFIY", "O‘ta maxfiy"),
    ]:
        db.add(
            ClassificationLevel(
                level=level,
                code=code,
                name=name,
                description=f"Test tasnif {level}",
                badge_color="blue",
                is_educational=True,
            )
        )

    db.add(
        PolicyVersion(
            version="BLP-1.0",
            name="Bell-LaPadula Test",
            description="Test policy",
            no_read_up=True,
            no_write_down=True,
            is_active=True,
        )
    )
    db.add(
        SystemSetting(
            app_name="MIL-SECURE",
            tagline="Test",
            session_timeout_minutes=30,
            audit_retention_days=90,
            max_login_attempts=5,
            login_window_minutes=5,
        )
    )

    users = [
        User(
            full_name="Super Admin",
            username="admin_t",
            department="HQ",
            password_hash=hash_password("Pass1234!"),
            role=UserRole.SUPER_ADMINISTRATOR.value,
            clearance_level=4,
            is_active=True,
        ),
        User(
            full_name="Security Admin",
            username="sec_t",
            department="Sec",
            password_hash=hash_password("Pass1234!"),
            role=UserRole.SECURITY_ADMINISTRATOR.value,
            clearance_level=3,
            is_active=True,
        ),
        User(
            full_name="Staff Level 1",
            username="staff1",
            department="Ops",
            password_hash=hash_password("Pass1234!"),
            role=UserRole.STAFF.value,
            clearance_level=1,
            is_active=True,
        ),
        User(
            full_name="Staff Level 2",
            username="staff2",
            department="Ops",
            password_hash=hash_password("Pass1234!"),
            role=UserRole.STAFF.value,
            clearance_level=2,
            is_active=True,
        ),
        User(
            full_name="Auditor Level 2",
            username="auditor_t",
            department="Audit",
            password_hash=hash_password("Pass1234!"),
            role=UserRole.AUDITOR.value,
            clearance_level=2,
            is_active=True,
        ),
        User(
            full_name="Inactive User",
            username="inactive_t",
            department="Ops",
            password_hash=hash_password("Pass1234!"),
            role=UserRole.STAFF.value,
            clearance_level=3,
            is_active=False,
        ),
    ]
    db.add_all(users)
    db.flush()

    admin = users[0]
    staff1 = users[2]
    staff2 = users[3]

    docs = [
        Document(
            title="Doc Level 1",
            description="Public test doc",
            classification_level=1,
            owner_id=staff1.id,
            content="SECRET_TOKEN_LVL1_CONTENT",
        ),
        Document(
            title="Doc Level 2",
            description="Internal test doc",
            classification_level=2,
            owner_id=staff2.id,
            content="SECRET_TOKEN_LVL2_CONTENT",
        ),
        Document(
            title="Doc Level 3",
            description="Confidential test doc",
            classification_level=3,
            owner_id=admin.id,
            content="SECRET_TOKEN_LVL3_CONTENT_DO_NOT_LEAK",
        ),
        Document(
            title="Doc Level 4",
            description="Top secret test doc",
            classification_level=4,
            owner_id=admin.id,
            content="SECRET_TOKEN_LVL4_CONTENT_DO_NOT_LEAK",
        ),
    ]
    db.add_all(docs)
    db.commit()

    try:
        yield db
    finally:
        db.close()
        engine.dispose()


@pytest.fixture()
def client(db_session: Session) -> Generator[TestClient, None, None]:
    def override_get_db():
        yield db_session

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as c:
        yield c
    app.dependency_overrides.clear()


def auth_headers(client: TestClient, username: str, password: str = "Pass1234!") -> dict[str, str]:
    resp = client.post("/api/v1/auth/login", json={"username": username, "password": password})
    assert resp.status_code == 200, resp.text
    data = resp.json()
    return {"Authorization": f"Bearer {data['access_token']}"}
