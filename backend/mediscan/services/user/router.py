from fastapi import APIRouter, Depends, HTTPException, UploadFile, File
from sqlmodel import Session, select
import os
import uuid
import shutil
from pathlib import Path

from ...common.database import get_session
from ...common.models import User, UserCreate, Document, Medicine, TestReport, BloodTestResult, PatientInfo
from ..auth.router import get_current_user

router = APIRouter()

# Setup UPLOAD_DIR
current_dir = Path(__file__).parent
project_root = current_dir.parent.parent.parent
UPLOAD_DIR = project_root / "uploads"
UPLOAD_DIR.mkdir(exist_ok=True)

@router.post("/users", response_model=User, status_code=201)
def create_user(user: UserCreate, session: Session = Depends(get_session)):
    if not user.email:
        raise HTTPException(status_code=400, detail="Email is required")
    db_user = session.exec(select(User).where(User.email == user.email)).first()
    if db_user:
        raise HTTPException(status_code=400, detail="Email already registered")
    
    user_db = User.model_validate(user)
    session.add(user_db)
    session.commit()
    session.refresh(user_db)
    return user_db

@router.get("/users/{email}", response_model=User)
def get_user(email: str, session: Session = Depends(get_session), current_user: User = Depends(get_current_user)):
    # Security Check: If authenticated, ensure accessing own profile
    if current_user and current_user.email != email:
        raise HTTPException(status_code=403, detail="Forbidden: Cannot access other user's profile")
        
    user = session.exec(select(User).where(User.email == email)).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    return user

@router.post("/users/{email}/profile-image")
async def upload_profile_image(email: str, file: UploadFile = File(...), session: Session = Depends(get_session)):
    user = session.exec(select(User).where(User.email == email)).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    
    file_ext = os.path.splitext(file.filename)[1]
    unique_filename = f"profile_{uuid.uuid4()}{file_ext}"
    file_path = UPLOAD_DIR / unique_filename
    
    with open(file_path, "wb") as f:
        shutil.copyfileobj(file.file, f)
    
    user.profile_image_url = f"/static/{unique_filename}"
    session.add(user)
    session.commit()
    session.refresh(user)
    
    return {"success": True, "profile_image_url": user.profile_image_url}

@router.put("/users/{email}")
def update_user(email: str, user_data: dict, session: Session = Depends(get_session), current_user: User = Depends(get_current_user)):
    # Security Check
    if current_user and current_user.email != email:
        raise HTTPException(status_code=403, detail="Forbidden")

    user = session.exec(select(User).where(User.email == email)).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    
    for key, value in user_data.items():
        if hasattr(user, key):
            setattr(user, key, value)
            
    session.add(user)
    session.commit()
    session.refresh(user)
    return user

@router.delete("/users/{email}")
def delete_user(email: str, session: Session = Depends(get_session)):
    user = session.exec(select(User).where(User.email == email)).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    
    session.delete(user)
    session.commit()
    return {"success": True, "message": "User and all data deleted"}
