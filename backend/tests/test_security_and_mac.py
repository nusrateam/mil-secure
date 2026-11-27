import pytest
from sqlalchemy import select

from app.models.audit import AuditLog
from app.models.document import Document
from app.models.user import User
from tests.conftest import auth_headers


def _get_doc_by_level(db_session, level: int) -> Document:
    return db_session.scalar(select(Document).where(Document.classification_level == level))


def _get_user(db_session, username: str) -> User:
    return db_session.scalar(select(User).where(User.username == username))


def test_1_user_level_1_reads_doc_level_3_deny(client, db_session):
    headers = auth_headers(client, "staff1")
    doc3 = _get_doc_by_level(db_session, 3)

    resp = client.get(f"/api/v1/documents/{doc3.id}", headers=headers)
    assert resp.status_code == 403
    body = resp.json()
    assert body["decision"] == "DENY"
    assert "No Read Up" in body["rule_evaluated"]

    # Also verify simulator matches backend MAC engine
    staff1 = _get_user(db_session, "staff1")
    sim = client.post(
        "/api/v1/mac/evaluate",
        json={"user_id": staff1.id, "document_id": doc3.id, "action": "READ"},
        headers=headers,
    )
    assert sim.status_code == 200
    assert sim.json()["decision"] == "DENY"


def test_2_user_level_4_reads_doc_level_2_allow(client, db_session):
    headers = auth_headers(client, "admin_t")
    doc2 = _get_doc_by_level(db_session, 2)

    resp = client.get(f"/api/v1/documents/{doc2.id}", headers=headers)
    assert resp.status_code == 200
    assert resp.json()["mac_decision"] == "ALLOW"
    assert resp.json()["content"] == "SECRET_TOKEN_LVL2_CONTENT"


def test_3_user_level_4_writes_doc_level_2_deny(client, db_session):
    headers = auth_headers(client, "admin_t")
    doc2 = _get_doc_by_level(db_session, 2)

    # Admin (level 4) cannot bypass No Write Down to modify level 2 document
    resp = client.patch(
        f"/api/v1/documents/{doc2.id}",
        json={"content": "Attempted write down"},
        headers=headers,
    )
    assert resp.status_code == 403
    assert resp.json()["detail"]["decision"] == "DENY"
    assert "No Write Down" in resp.json()["detail"]["rule_evaluated"]

    # Simulator also returns DENY for level 4 writing level 2
    admin = _get_user(db_session, "admin_t")
    sim = client.post(
        "/api/v1/mac/evaluate",
        json={"user_id": admin.id, "document_id": doc2.id, "action": "WRITE"},
        headers=headers,
    )
    assert sim.status_code == 200
    assert sim.json()["decision"] == "DENY"


def test_4_user_level_2_writes_doc_level_4_allow(client, db_session):
    sec_headers = auth_headers(client, "sec_t")
    staff2 = _get_user(db_session, "staff2")
    doc4 = _get_doc_by_level(db_session, 4)

    # Simulator check: level 2 writing level 4 -> ALLOW
    sim = client.post(
        "/api/v1/mac/evaluate",
        json={"user_id": staff2.id, "document_id": doc4.id, "action": "WRITE"},
        headers=sec_headers,
    )
    assert sim.status_code == 200
    assert sim.json()["decision"] == "ALLOW"

    # Real document creation: level 2 user creating level 4 document -> ALLOW
    staff2_headers = auth_headers(client, "staff2")
    create_resp = client.post(
        "/api/v1/documents",
        json={
            "title": "Level 4 Draft From Level 2",
            "description": "Write up permitted by No Write Down",
            "classification_level": 4,
            "content": "Appended upward report",
        },
        headers=staff2_headers,
    )
    assert create_resp.status_code == 201
    new_doc_id = create_resp.json()["id"]

    # Level 2 user can update their own level 4 document (2 <= 4)
    upd = client.patch(
        f"/api/v1/documents/{new_doc_id}",
        json={"content": "Updated upward content"},
        headers=staff2_headers,
    )
    assert upd.status_code == 200


def test_5_inactive_user_cannot_log_in(client):
    resp = client.post("/api/v1/auth/login", json={"username": "inactive_t", "password": "Pass1234!"})
    assert resp.status_code == 403


def test_6_unauthenticated_user_cannot_access_protected_endpoints(client):
    for method, path in [
        ("GET", "/api/v1/auth/me"),
        ("GET", "/api/v1/users"),
        ("GET", "/api/v1/documents"),
        ("GET", "/api/v1/audit-logs"),
        ("GET", "/api/v1/analytics/overview"),
        ("POST", "/api/v1/mac/evaluate"),
    ]:
        resp = client.request(method, path)
        assert resp.status_code == 401, f"Expected 401 for {method} {path}, got {resp.status_code}"


def test_7_staff_cannot_manage_users(client, db_session):
    headers = auth_headers(client, "staff1")
    staff2 = _get_user(db_session, "staff2")

    assert client.get("/api/v1/users", headers=headers).status_code == 403
    assert client.get(f"/api/v1/users/{staff2.id}", headers=headers).status_code == 403
    assert (
        client.post(
            "/api/v1/users",
            json={
                "full_name": "Rogue",
                "username": "rogue",
                "password": "Password123!",
                "role": "STAFF",
                "clearance_level": 1,
            },
            headers=headers,
        ).status_code
        == 403
    )
    assert client.patch(f"/api/v1/users/{staff2.id}", json={"clearance_level": 4}, headers=headers).status_code == 403
    assert client.patch(f"/api/v1/users/{staff2.id}/status", json={"is_active": False}, headers=headers).status_code == 403


def test_8_auditor_cannot_modify_audit_logs_or_policies(client, db_session):
    headers = auth_headers(client, "auditor_t")

    # Can read audit logs
    assert client.get("/api/v1/audit-logs", headers=headers).status_code == 200

    # No HTTP mutation methods accepted on audit logs
    assert client.delete("/api/v1/audit-logs", headers=headers).status_code in (403, 405)
    assert client.patch("/api/v1/audit-logs", headers=headers).status_code in (403, 405)

    # Cannot modify settings or classifications
    assert client.patch("/api/v1/settings", json={"session_timeout_minutes": 99}, headers=headers).status_code == 403
    assert client.patch("/api/v1/classifications/1", json={"name": "Hack"}, headers=headers).status_code == 403

    # ORM-level append-only guard blocks updates and deletes on AuditLog
    log_row = db_session.scalar(select(AuditLog))
    if log_row:
        log_row.reason = "Tampered"
        with pytest.raises(ValueError):
            db_session.commit()
        db_session.rollback()

        db_session.delete(log_row)
        with pytest.raises(ValueError):
            db_session.commit()
        db_session.rollback()


def test_9_access_denial_creates_audit_event(client, db_session):
    headers = auth_headers(client, "staff1")
    doc4 = _get_doc_by_level(db_session, 4)

    before_count = db_session.query(AuditLog).filter(AuditLog.decision == "DENY").count()
    resp = client.get(f"/api/v1/documents/{doc4.id}", headers=headers)
    assert resp.status_code == 403

    after_count = db_session.query(AuditLog).filter(AuditLog.decision == "DENY").count()
    assert after_count == before_count + 1
    latest = db_session.scalar(select(AuditLog).order_by(AuditLog.id.desc()))
    assert latest.action == "ACCESS_DENIED"
    assert latest.actor_username == "staff1"
    assert latest.resource_id == str(doc4.id)


def test_10_request_approval_does_not_bypass_mac(client, db_session):
    staff1_headers = auth_headers(client, "staff1")
    admin_headers = auth_headers(client, "admin_t")
    doc3 = _get_doc_by_level(db_session, 3)

    req_resp = client.post(
        "/api/v1/access-requests",
        json={
            "document_id": doc3.id,
            "requested_action": "READ",
            "reason": "Testing if approval overrides Bell-LaPadula",
        },
        headers=staff1_headers,
    )
    assert req_resp.status_code == 201
    req_id = req_resp.json()["id"]

    app_resp = client.post(
        f"/api/v1/access-requests/{req_id}/approve",
        json={"review_note": "Approved administratively"},
        headers=admin_headers,
    )
    assert app_resp.status_code == 200
    assert app_resp.json()["status"] == "TASDIQLANGAN"

    # Clearance must remain 1 and MAC read must STILL be DENIED
    me = client.get("/api/v1/auth/me", headers=staff1_headers).json()
    assert me["clearance_level"] == 1
    read_resp = client.get(f"/api/v1/documents/{doc3.id}", headers=staff1_headers)
    assert read_resp.status_code == 403
    assert read_resp.json()["decision"] == "DENY"


def test_11_user_cannot_access_another_users_restricted_resources(client, db_session):
    staff1_headers = auth_headers(client, "staff1")
    staff2_headers = auth_headers(client, "staff2")
    doc2 = _get_doc_by_level(db_session, 2)
    doc3 = _get_doc_by_level(db_session, 3)

    # staff2 submits an access request; staff1 must NOT see it in list
    req_resp = client.post(
        "/api/v1/access-requests",
        json={"document_id": doc3.id, "requested_action": "READ", "reason": "Staff2 private request"},
        headers=staff2_headers,
    )
    assert req_resp.status_code == 201
    req_id = req_resp.json()["id"]

    staff1_reqs = client.get("/api/v1/access-requests", headers=staff1_headers).json()
    assert all(item["id"] != req_id for item in staff1_reqs["items"])

    # staff1 cannot edit or delete staff2's document
    assert client.patch(f"/api/v1/documents/{doc2.id}", json={"title": "Hijacked"}, headers=staff1_headers).status_code == 403
    assert client.delete(f"/api/v1/documents/{doc2.id}", headers=staff1_headers).status_code == 403


def test_12_document_content_not_exposed_on_list_or_denied_read(client, db_session):
    headers = auth_headers(client, "staff1")
    doc3 = _get_doc_by_level(db_session, 3)
    doc4 = _get_doc_by_level(db_session, 4)

    # List endpoint must never return `content`
    list_resp = client.get("/api/v1/documents", headers=headers)
    assert list_resp.status_code == 200
    raw_list_text = list_resp.text
    assert "SECRET_TOKEN_LVL3_CONTENT_DO_NOT_LEAK" not in raw_list_text
    assert "SECRET_TOKEN_LVL4_CONTENT_DO_NOT_LEAK" not in raw_list_text
    for item in list_resp.json()["items"]:
        assert "content" not in item

    # Denied read response must never return `content`
    denied_resp = client.get(f"/api/v1/documents/{doc3.id}", headers=headers)
    assert denied_resp.status_code == 403
    assert "SECRET_TOKEN_LVL3_CONTENT_DO_NOT_LEAK" not in denied_resp.text
    assert "content" not in denied_resp.json()

    denied4 = client.get(f"/api/v1/documents/{doc4.id}", headers=headers)
    assert denied4.status_code == 403
    assert "SECRET_TOKEN_LVL4_CONTENT_DO_NOT_LEAK" not in denied4.text


def test_13_user_cannot_change_own_clearance_level(client, db_session):
    admin_headers = auth_headers(client, "admin_t")
    admin_user = _get_user(db_session, "admin_t")

    resp = client.patch(
        f"/api/v1/users/{admin_user.id}",
        json={"clearance_level": 2},
        headers=admin_headers,
    )
    assert resp.status_code == 403

    sec_headers = auth_headers(client, "sec_t")
    sec_user = _get_user(db_session, "sec_t")
    resp2 = client.patch(
        f"/api/v1/users/{sec_user.id}",
        json={"clearance_level": 4},
        headers=sec_headers,
    )
    assert resp2.status_code == 403


def test_14_invalid_classification_values_are_rejected(client):
    headers = auth_headers(client, "admin_t")

    for bad_level in (0, -1, 5, 99, "TOP_SECRET"):
        resp = client.post(
            "/api/v1/documents",
            json={
                "title": "Invalid Class Doc",
                "description": "Should fail validation",
                "classification_level": bad_level,
                "content": "Sample",
            },
            headers=headers,
        )
        assert resp.status_code == 422

    # Invalid clearance level on user creation
    bad_user = client.post(
        "/api/v1/users",
        json={
            "full_name": "Bad Clearance",
            "username": "badclr",
            "password": "Password123!",
            "role": "STAFF",
            "clearance_level": 5,
        },
        headers=headers,
    )
    assert bad_user.status_code == 422


def test_15_csv_export_safely_handles_special_characters(client, db_session):
    admin_headers = auth_headers(client, "admin_t")
    auditor_headers = auth_headers(client, "auditor_t")

    # Insert an audit log with formula injection chars, commas, and quotes
    db_session.add(
        AuditLog(
            actor_username='=cmd|"calc"!A0',
            action="TEST_SPECIAL",
            resource_type="document",
            resource_id="1",
            decision="INFO",
            reason='+SUM(1,2), "quoted", @evil',
            policy_version="BLP-1.0",
            request_id="req-csv-test",
        )
    )
    db_session.commit()

    resp = client.get("/api/v1/audit-logs/export", headers=auditor_headers)
    assert resp.status_code == 200
    assert "text/csv" in resp.headers["content-type"]
    csv_text = resp.content.decode("utf-8-sig")

    # Leading =, +, @ must be neutralized with single-quote prefix
    assert "'=cmd" in csv_text
    assert "'+SUM(1,2)" in csv_text
    # Ensure admin audit log also works
    assert client.get("/api/v1/audit-logs/export", headers=admin_headers).status_code == 200


def test_login_rate_limiting_and_logout_revocation(client):
    # Test logout revokes token
    headers = auth_headers(client, "staff1")
    assert client.get("/api/v1/auth/me", headers=headers).status_code == 200
    assert client.post("/api/v1/auth/logout", headers=headers).status_code == 200
    assert client.get("/api/v1/auth/me", headers=headers).status_code == 401

    # Test rate limit after 5 failed attempts
    for _ in range(5):
        r = client.post("/api/v1/auth/login", json={"username": "staff2", "password": "wrong"})
        assert r.status_code == 401
    blocked = client.post("/api/v1/auth/login", json={"username": "staff2", "password": "wrong"})
    assert blocked.status_code == 429
