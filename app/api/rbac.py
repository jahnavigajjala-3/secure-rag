from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
import secrets

from app.database.database import get_db
from app.database.models import User, Role
from app.schemas.rbac import (
    UserCreate,
    UserResponse,
    RoleCreate,
    RoleResponse,
    UserCreateResponse,
    UserRolesUpdate,
)
from app.auth.dependencies import get_current_admin_user
from app.auth.security import hash_password

router = APIRouter(prefix="/api", tags=["RBAC Management"])


@router.post("/users", response_model=UserCreateResponse, status_code=status.HTTP_201_CREATED)
def create_user(user_in: UserCreate, db: Session = Depends(get_db), current_admin: User = Depends(get_current_admin_user)):
    """
    Admin-only: create a user and optionally assign existing roles.
    If no password provided, a random password is generated and returned in the response.
    """
    # Auto-derive unique username if not provided
    username = (user_in.username or "").strip()
    if not username:
        if user_in.email and "@" in user_in.email:
            base_user = user_in.email.split("@")[0].replace(".", "_").replace("-", "_")
        elif user_in.full_name:
            base_user = user_in.full_name.lower().replace(" ", "_")
        else:
            base_user = f"emp_{secrets.token_hex(4)}"
        
        candidate = base_user
        idx = 1
        while db.query(User).filter(User.username == candidate).first():
            candidate = f"{base_user}_{idx}"
            idx += 1
        username = candidate
    else:
        existing_user = db.query(User).filter(User.username == username).first()
        if existing_user:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"User with username '{username}' already exists."
            )

    email = (user_in.email or f"{username}@example.com").strip().lower()
    existing_email = db.query(User).filter(User.email == email).first()
    if existing_email:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"User with email '{email}' already exists."
        )

    # determine password
    plaintext_password: Optional[str] = None
    if user_in.password and user_in.password.strip():
        plaintext_password = user_in.password.strip()
    else:
        plaintext_password = secrets.token_urlsafe(8)

    new_user = User(
        name=(user_in.full_name or username).strip(),
        username=username,
        email=email,
        full_name=(user_in.full_name or username).strip(),
        password_hash=hash_password(plaintext_password),
        is_active=True,
    )

    # attach roles by id or name if provided
    if user_in.role_ids:
        for rid in user_in.role_ids:
            role = db.query(Role).filter((Role.id == rid) | (Role.name == rid)).first()
            if role and role not in new_user.roles:
                new_user.roles.append(role)

    # If no roles specified, default to employee role
    if not new_user.roles:
        default_employee_role = db.query(Role).filter(Role.name == "employee").first()
        if not default_employee_role:
            default_employee_role = Role(name="employee")
            db.add(default_employee_role)
            db.commit()
            db.refresh(default_employee_role)
        new_user.roles.append(default_employee_role)

    db.add(new_user)
    db.commit()
    db.refresh(new_user)

    resp = UserCreateResponse.model_validate(new_user)
    resp.plaintext_password = plaintext_password
    return resp


@router.get("/users", response_model=List[UserResponse])
def list_users(db: Session = Depends(get_db), current_admin: User = Depends(get_current_admin_user)):
    """
    Admin-only: list users and their currently assigned roles.
    """
    users = db.query(User).all()
    return users


@router.post("/roles", response_model=RoleResponse, status_code=status.HTTP_201_CREATED)
def create_role(role_in: RoleCreate, db: Session = Depends(get_db), current_admin: User = Depends(get_current_admin_user)):
    """
    Admin-only: create a new role.
    """
    existing_role = db.query(Role).filter(Role.name == role_in.name).first()
    if existing_role:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Role with name '{role_in.name}' already exists."
        )

    new_role = Role(name=role_in.name)
    db.add(new_role)
    db.commit()
    db.refresh(new_role)
    return new_role


@router.get("/roles", response_model=List[RoleResponse])
def list_roles(db: Session = Depends(get_db), current_admin: User = Depends(get_current_admin_user)):
    """
    Admin-only: list all existing roles.
    """
    roles = db.query(Role).all()
    return roles


@router.post("/users/{user_id}/roles/{role_id}", response_model=UserResponse)
def assign_role_to_user(user_id: str, role_id: str, db: Session = Depends(get_db), current_admin: User = Depends(get_current_admin_user)):
    """
    Assign an existing role to an existing user.
    Validates user and role existence and prevents duplicate assignments.
    """
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"User with id '{user_id}' not found."
        )

    role = db.query(Role).filter(Role.id == role_id).first()
    if not role:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Role with id '{role_id}' not found."
        )
    if role in user.roles:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Role '{role.name}' is already assigned to user '{user.username}'."
        )

    user.roles.append(role)
    db.commit()
    db.refresh(user)
    return user


@router.delete("/users/{user_id}/roles/{role_id}", response_model=UserResponse)
def remove_role_from_user(user_id: str, role_id: str, db: Session = Depends(get_db), current_admin: User = Depends(get_current_admin_user)):
    """
    Remove an existing role from an existing user.
    """
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"User with id '{user_id}' not found."
        )

    role = db.query(Role).filter(Role.id == role_id).first()
    if not role:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Role with id '{role_id}' not found."
        )

    if role not in user.roles:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Role '{role.name}' is not assigned to user '{user.username}'."
        )

    user.roles.remove(role)
    db.commit()
    db.refresh(user)
    return user


@router.put("/users/{user_id}/roles", response_model=UserResponse)
def update_user_roles(
    user_id: str,
    payload: UserRolesUpdate,
    db: Session = Depends(get_db),
    current_admin: User = Depends(get_current_admin_user),
):
    """
    Admin-only: atomically update all roles assigned to a user.
    """
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"User with id '{user_id}' not found."
        )

    matched_roles = []
    for rid in payload.role_ids:
        role = db.query(Role).filter((Role.id == rid) | (Role.name == rid)).first()
        if not role:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Role '{rid}' not found."
            )
        if role not in matched_roles:
            matched_roles.append(role)

    user.roles = matched_roles
    db.commit()
    db.refresh(user)
    return user


@router.delete("/roles/{role_id}", status_code=status.HTTP_200_OK)
def delete_role(
    role_id: str,
    db: Session = Depends(get_db),
    current_admin: User = Depends(get_current_admin_user),
):
    """
    Admin-only: delete a custom role if not a protected system role ('admin', 'employee').
    """
    role = db.query(Role).filter((Role.id == role_id) | (Role.name == role_id)).first()
    if not role:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Role '{role_id}' not found."
        )

    if role.name.lower() in {"admin", "employee"}:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"System role '{role.name}' cannot be deleted."
        )

    db.delete(role)
    db.commit()
    return {"message": f"Role '{role.name}' deleted successfully."}
