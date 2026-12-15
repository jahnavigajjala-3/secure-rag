import sys
import uuid
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent))

from app.database.database import SessionLocal, init_db
from app.database.models import Document, Role, User
from app.retrieval.retriever import get_user_accessible_document_ids


def _make_user(db, role_name: str) -> User:
    role = db.query(Role).filter(Role.name == role_name).first() or Role(name=role_name)
    user = User(
        username=f"u_{uuid.uuid4().hex[:8]}",
        email=f"{uuid.uuid4().hex[:8]}@company.com",
        password_hash="x",
    )
    user.roles.append(role)
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


def test_admin_role_name_is_matched_case_insensitively_for_retrieval():
    """The API treats a role named 'Admin' as admin; retrieval must agree."""
    init_db()
    db = SessionLocal()
    try:
        doc = Document(filename=f"restricted_{uuid.uuid4().hex[:6]}.txt", status="READY")  # no roles attached
        db.add(doc)
        db.commit()

        mixed_case_admin = _make_user(db, "Admin")
        plain_employee = _make_user(db, "employee")

        assert doc.id in get_user_accessible_document_ids(mixed_case_admin, db)
        assert doc.id not in get_user_accessible_document_ids(plain_employee, db)
    finally:
        db.close()
