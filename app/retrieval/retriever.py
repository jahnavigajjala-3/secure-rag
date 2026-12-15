import logging
from typing import Any, Dict, List, Optional
import numpy as np
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.database.models import Document, Role, User, document_roles, user_roles


from sentence_transformers import SentenceTransformer

logger = logging.getLogger(__name__)

_embedder = SentenceTransformer("all-MiniLM-L6-v2")


def embed_text(text: str) -> List[float]:
    return _embedder.encode(text).tolist()


def get_user_accessible_document_ids(user: User, db: Session) -> List[str]:
    """
    Query PostgreSQL to find all document_ids the user has permission to read.
    Superusers or admins with the 'admin' role get access to all documents.
    """
    # Same case-insensitive check as get_current_admin_user, so the API and retrieval agree on who is an admin.
    user_role_names = {r.name.lower() for r in user.roles}

    if "admin" in user_role_names:
        docs = db.query(Document.id).filter(Document.status != "FAILED").all()
        return [str(d[0]) for d in docs]

    doc_ids = (
        db.query(Document.id)
        .join(document_roles, Document.id == document_roles.c.document_id)
        .join(Role, Role.id == document_roles.c.role_id)
        .join(user_roles, user_roles.c.role_id == Role.id)
        .filter(user_roles.c.user_id == user.id)
        .filter(Document.status != "FAILED")
        .distinct()
        .all()
    )

    return [str(d[0]) for d in doc_ids]


def select_best_document_id(
    query: str,
    accessible_docs: List[Document],
) -> Optional[str]:
    """
    Semantically score the query against accessible documents by analyzing
    filename and title concepts to isolate the target document.
    """
    if not accessible_docs:
        return None

    if len(accessible_docs) == 1:
        return str(accessible_docs[0].id)

    query_vec = np.array(embed_text(query), dtype=np.float32)
    query_norm = np.linalg.norm(query_vec) + 1e-9

    best_doc_id = str(accessible_docs[0].id)
    best_score = -float("inf")

    for doc in accessible_docs:
        clean_name = (
            doc.filename.replace("_", " ")
            .replace("-", " ")
            .replace(".pdf", "")
            .replace(".docx", "")
            .replace(".txt", "")
        )
        doc_descriptor = f"Document titled: {clean_name}"

        doc_vec = np.array(embed_text(doc_descriptor), dtype=np.float32)
        doc_norm = np.linalg.norm(doc_vec) + 1e-9

        score = float(np.dot(query_vec, doc_vec) / (query_norm * doc_norm))

        if score > best_score:
            best_score = score
            best_doc_id = str(doc.id)

    logger.info(
        f"[ROUTER] Scoped query to document_id='{best_doc_id}' (similarity={best_score:.4f})"
    )
    return best_doc_id


def retrieve(
    db: Session,
    query: str,
    top_k: int = 5,
    distance_threshold: Optional[float] = None,
    target_doc_ids: Optional[List[str]] = None,
) -> List[Dict[str, Any]]:
    """
    Low-level vector similarity search against PostgreSQL pgvector table.
    """
    query_vector = embed_text(query)
    # Convert list of floats to pgvector string format: "[0.123, -0.456, ...]"
    embedding_str = f"[{','.join(map(str, query_vector))}]"

    # Base SQL query using pgvector cosine distance operator (<=>)
    sql = """
        SELECT 
            dc.id,
            dc.document_id,
            dc.chunk_index,
            dc.content,
            d.filename AS document_filename,
            d.name AS document_name,
            1 - (dc.embedding <=> CAST(:query_embedding AS vector)) AS distance
        FROM document_chunks dc
        JOIN documents d ON d.id = dc.document_id
    """

    params: Dict[str, Any] = {
        "query_embedding": embedding_str,
        "top_k": top_k,
    }

    if target_doc_ids:
        sql += " WHERE dc.document_id = ANY(:target_doc_ids)"
        params["target_doc_ids"] = target_doc_ids

    sql += " ORDER BY dc.embedding <=> CAST(:query_embedding AS vector) LIMIT :top_k;"

    result = db.execute(text(sql), params).mappings().all()

    retrieved: List[Dict[str, Any]] = []
    for row in result:
        row_dict = dict(row)
        dist = float(row_dict.get("distance", 0.0))

        if distance_threshold is not None and dist > distance_threshold:
            continue

        document_filename = row_dict.get("document_filename") or row_dict.get("document_name") or "unknown_file"
        document_name = row_dict.get("document_name") or document_filename

        retrieved.append(
            {
                "chunk_id": str(row_dict["id"]),
                "text": row_dict["content"],
                "distance": dist,
                "metadata": {
                    "document_id": str(row_dict["document_id"]),
                    "document_name": document_name,
                    "filename": document_filename,
                    "chunk_index": row_dict["chunk_index"],
                },
            }
        )

    return retrieved


def retrieve_for_user(
    query: str,
    user: User,
    db: Session,
    top_k: int = 5,
    distance_threshold: Optional[float] = None,
    document_id: Optional[str] = None,
) -> List[Dict[str, Any]]:
    """
    Security-enforced & Document-routed retrieval:
    1. Resolve accessible document IDs via PostgreSQL RBAC.
    2. If an explicit document_id is passed, verify authorization.
    3. Query PostgreSQL pgvector filtered strictly to authorized document_ids.
    """
    allowed_doc_ids = get_user_accessible_document_ids(user, db)
    if not allowed_doc_ids:
        return []

    if document_id:
        if str(document_id) not in allowed_doc_ids:
            logger.warning(
                f"[RBAC BLOCK] User {user.id} denied access to document {document_id}"
            )
            return []
        target_doc_ids = [str(document_id)]
    else:
        accessible_docs = db.query(Document).filter(Document.id.in_([str(doc_id) for doc_id in allowed_doc_ids])).all()
        best_document_id = select_best_document_id(query=query, accessible_docs=accessible_docs)
        target_doc_ids = [best_document_id] if best_document_id else [str(doc_id) for doc_id in allowed_doc_ids]

    if not target_doc_ids:
        return []

    return retrieve(
        db=db,
        query=query,
        top_k=top_k,
        distance_threshold=distance_threshold,
        target_doc_ids=target_doc_ids,
    )