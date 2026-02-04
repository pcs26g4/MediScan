from fastapi import APIRouter, Depends, HTTPException, status
import os
import uuid
from sqlmodel import Session, select
from ..database import get_session
from ..models import User, UserCreate, Document, Medicine, BloodTestReport, BloodTestResult, OTP, PatientInfo
import shutil

router = APIRouter()

@router.post("/users", response_model=User, status_code=status.HTTP_201_CREATED)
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
def get_user(email: str, session: Session = Depends(get_session)):
    if not email or email.strip() == "":
        raise HTTPException(status_code=400, detail="Valid email is required")
    user = session.exec(select(User).where(User.email == email)).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    
    # Ensure profile_image_url is correctly formatted for frontend
    if user.profile_image_url and not user.profile_image_url.startswith('http'):
        # from ..medicine.prescription import BASE_URL # Removed to fix ImportError
        # Use a sensible default or environment variable
        base = "http://192.168.1.18:8000" 
        user.profile_image_url = f"{base}/static/{user.profile_image_url}"
        
    return user

from fastapi import UploadFile, File
import uuid

@router.post("/users/{email}/profile-image")
async def upload_profile_image(email: str, file: UploadFile = File(...), session: Session = Depends(get_session)):
    user = session.exec(select(User).where(User.email == email)).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    
    from pathlib import Path
    current_dir = Path(__file__).parent
    UPLOAD_DIR = current_dir.parent.parent / "uploads"
    UPLOAD_DIR.mkdir(exist_ok=True)
    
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

@router.put("/users/{email}", response_model=User)
def update_user(email: str, user_data: dict, session: Session = Depends(get_session)):
    if not email or email.strip() == "":
        raise HTTPException(status_code=400, detail="Valid email is required")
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

@router.get("/users/{email}/medicines")
def get_user_medicines(email: str, session: Session = Depends(get_session)):
    if not email or email.strip() == "":
        raise HTTPException(status_code=400, detail="Valid email is required")
    user = session.exec(select(User).where(User.email == email)).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    
    docs = session.exec(select(Document).where(Document.user_id == user.id, Document.file_type == "prescription")).all()
    
    history = []
    for doc in docs:
        p_info = doc.patient_info
        history.append({
            "media_id": str(doc.id), # Keep key as media_id for frontend compatibility for now
            "created_at": doc.created_at,
            "file_type": doc.file_type,
            "doctor_name": p_info.doctor_name if p_info else "Not Provided",
            "hospital_name": p_info.hospital_name if p_info else "Not Provided",
            "file_path": f"/static/{os.path.basename(doc.file_path)}" if (doc.file_path and ("uploads" in doc.file_path or "\\" in doc.file_path or ":" in doc.file_path)) else doc.file_path,
            "medicines": [m for m in doc.medicines if m.is_active]
        })
        
    return history

@router.get("/users/{email}/blood-tests")
def get_user_blood_tests(email: str, session: Session = Depends(get_session)):
    if not email or email.strip() == "":
        raise HTTPException(status_code=400, detail="Valid email is required")
    user = session.exec(select(User).where(User.email == email)).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    
    docs = session.exec(select(Document).where(Document.user_id == user.id, Document.file_type == "blood_test")).all()
    
    reports = []
    for doc in docs:
        if doc.blood_test_report:
            reports.append(doc.blood_test_report)
            
    return reports

@router.get("/users/{email}/medical-history")
def get_user_medical_history(email: str, session: Session = Depends(get_session)):
    if not email or email.strip() == "":
        raise HTTPException(status_code=400, detail="Valid email is required")
    user = session.exec(select(User).where(User.email == email)).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    
    try:
        docs = session.exec(select(Document).where(Document.user_id == user.id).order_by(Document.created_at.desc())).all()
        
        history = []
        for doc in docs:
            p_info = doc.patient_info
            item = {
                "media_id": str(doc.id),
                "created_at": doc.created_at,
                "file_type": doc.file_type,
                "doctor_name": p_info.doctor_name if p_info else "Not Provided",
                "hospital_name": p_info.hospital_name if p_info else "Not Provided",
                "patient_name": p_info.name if p_info else None,
                "patient_age": p_info.age if p_info else None,
                "is_dismissed": doc.is_dismissed,
                "file_path": f"/static/{os.path.basename(doc.file_path)}" if (doc.file_path and ("uploads" in doc.file_path or "\\" in doc.file_path or ":" in doc.file_path)) else doc.file_path,
            }
            
            if doc.file_type == "prescription" or doc.file_type == "manual":
                item["medicines"] = []
                for m in doc.medicines:
                    if m.is_active:
                        m_dict = m.model_dump()
                        # Convert UUIDs to strings
                        m_dict['id'] = str(m.id)
                        m_dict['document_id'] = str(m.document_id)
                        item["medicines"].append(m_dict)
            elif doc.file_type == "blood_test":
                if doc.blood_test_report:
                    report_data = doc.blood_test_report.model_dump()
                    report_data['id'] = str(report_data['id'])
                    report_data['document_id'] = str(report_data['document_id'])
                    
                    report_data["cbc_results"] = [
                        {
                            "test": r.test_name,
                            "value": r.value,
                            "unit": r.unit,
                            "reference_range": r.reference_range,
                            "status": r.status
                        } for r in doc.blood_test_report.results
                    ]
                    report_data["dietary_advice"] = doc.blood_test_report.dietary_advice
                    item["blood_test_report"] = report_data
                else:
                    item["blood_test_report"] = None
            
            history.append(item)
            
        return history
    except Exception as e:
        import traceback
        print(f"Error in get_user_medical_history: {str(e)}")
        print(traceback.format_exc())
        raise HTTPException(status_code=500, detail=f"Internal Server Error: {str(e)}\n{traceback.format_exc()}")

@router.delete("/medicines/{medicine_id}")
def delete_medicine(medicine_id: str, session: Session = Depends(get_session)):
    try:
        med_uuid = uuid.UUID(medicine_id)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid UUID format")
        
    medicine = session.get(Medicine, med_uuid)
    if not medicine:
        raise HTTPException(status_code=404, detail="Medicine not found")
    
    medicine.is_active = False
    session.add(medicine)
    session.commit()
    return {"success": True, "message": "Medicine soft-deleted successfully"}

@router.post("/medicines/{medicine_id}/take")
def take_medicine(medicine_id: str, date: str, session: Session = Depends(get_session)):
    try:
        med_uuid = uuid.UUID(medicine_id)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid UUID format")

    medicine = session.get(Medicine, med_uuid)
    if not medicine:
        raise HTTPException(status_code=404, detail="Medicine not found")
    
    if medicine.last_taken_date != date:
        medicine.doses_taken_today = 1
    else:
        medicine.doses_taken_today += 1
        
    medicine.last_taken_date = date
    session.add(medicine)
    session.commit()
    session.refresh(medicine)
    return {"success": True, "doses_taken_today": medicine.doses_taken_today}

@router.put("/medicines/{medicine_id}")
def update_medicine(medicine_id: str, medicine_data: dict, session: Session = Depends(get_session)):
    try:
        med_uuid = uuid.UUID(medicine_id)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid UUID format")

    medicine = session.get(Medicine, med_uuid)
    if not medicine:
        raise HTTPException(status_code=404, detail="Medicine not found")
    
    for key, value in medicine_data.items():
        if hasattr(medicine, key):
            setattr(medicine, key, value)
            
    session.add(medicine)
    session.commit()
    session.refresh(medicine)
    return {"success": True, "medicine": medicine}

@router.post("/users/{email}/medicines")
def add_manual_medicine(email: str, medicine_data: dict, session: Session = Depends(get_session)):
    user = session.exec(select(User).where(User.email == email)).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    
    # 1. Find or create a 'manual' document placeholder for this user
    manual_doc = session.exec(select(Document).where(Document.user_id == user.id, Document.file_type == "manual")).first()
    if not manual_doc:
        manual_doc = Document(
            user_id=user.id,
            file_path="manual_entry",
            file_type="manual"
        )
        session.add(manual_doc)
        session.flush()
        
        # Create PatientInfo for manual entry
        p_info = PatientInfo(
            document_id=manual_doc.id,
            doctor_name="Self",
            hospital_name="Manual Entry",
            name=user.name # Default manual entry to user's name
        )
        session.add(p_info)
        session.flush()
    
    # 2. Create the medicine
    new_med = Medicine(
        document_id=manual_doc.id,
        name=medicine_data.get("name"),
        dosage=medicine_data.get("dosage"),
        frequency=medicine_data.get("frequency"),
        duration=medicine_data.get("duration"),
        reminder_times=medicine_data.get("reminder_times"),
        total_days=medicine_data.get("total_days", 1)
    )
    session.add(new_med)
    session.commit()
    session.refresh(new_med)
    
    return {
        "success": True, 
        "id": str(new_med.id), 
        "media_id": str(manual_doc.id)
    }

@router.delete("/users/{email}")
def delete_user(email: str, session: Session = Depends(get_session)):
    if not email or email.strip() == "":
        raise HTTPException(status_code=400, detail="Valid email is required")
    
    user = session.exec(select(User).where(User.email == email)).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    
    try:
        # 1. Get all documents for the user
        docs = session.exec(select(Document).where(Document.user_id == user.id)).all()
        
        for doc in docs:
            # 2. Delete medicines for this document
            medicines = session.exec(select(Medicine).where(Medicine.document_id == doc.id)).all()
            for medicine in medicines:
                session.delete(medicine)
            
            # 3. Delete blood test reports and results
            if doc.blood_test_report:
                report = doc.blood_test_report
                results = session.exec(select(BloodTestResult).where(BloodTestResult.report_id == report.id)).all()
                for result in results:
                    session.delete(result)
                session.delete(report)
            
            # 4. Delete Patient Info
            if doc.patient_info:
                session.delete(doc.patient_info)

            # 5. Delete physical file
            if doc.file_path and os.path.exists(doc.file_path):
                try:
                    os.remove(doc.file_path)
                except Exception as e:
                    print(f"Error deleting file {doc.file_path}: {e}")
            
            # 6. Delete document record
            session.delete(doc)
        
        # 7. Delete OTP records
        otps = session.exec(select(OTP).where(OTP.email == email)).all()
        for otp in otps:
            session.delete(otp)
            
        # 8. Delete the user
        session.delete(user)
        
        session.commit()
        return {"success": True, "message": f"Account for {email} and all associated data deleted successfully"}
        
    except Exception as e:
        session.rollback()
        print(f"Error during account deletion: {e}")
        raise HTTPException(status_code=500, detail=f"Failed to delete account: {str(e)}")

@router.delete("/documents/{document_id}")
def delete_document(document_id: str, session: Session = Depends(get_session)):
    try:
        doc_uuid = uuid.UUID(document_id)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid UUID format")
        
    doc = session.get(Document, doc_uuid)
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")
    
    try:
        # 1. Delete medicines for this document
        medicines = session.exec(select(Medicine).where(Medicine.document_id == doc.id)).all()
        for medicine in medicines:
            session.delete(medicine)
        
        # 2. Delete blood test reports and results
        if doc.blood_test_report:
            report = doc.blood_test_report
            results = session.exec(select(BloodTestResult).where(BloodTestResult.report_id == report.id)).all()
            for result in results:
                session.delete(result)
            session.delete(report)
        
        # 3. Delete Patient Info
        if doc.patient_info:
            session.delete(doc.patient_info)

        # 4. Delete physical file
        if doc.file_path and os.path.exists(doc.file_path):
            try:
                os.remove(doc.file_path)
            except Exception as e:
                print(f"Error deleting file {doc.file_path}: {e}")
        
        # 5. Delete document record
        session.delete(doc)
        
        session.commit()
        return {"success": True, "message": "Record deleted successfully"}
        
    except Exception as e:
        session.rollback()
        print(f"Error during document deletion: {e}")
        raise HTTPException(status_code=500, detail=f"Failed to delete record: {str(e)}")

@router.post("/documents/{document_id}/dismiss")
def dismiss_document(document_id: str, session: Session = Depends(get_session)):
    try:
        doc_uuid = uuid.UUID(document_id)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid UUID format")
        
    doc = session.get(Document, doc_uuid)
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")
    
    doc.is_dismissed = True
    session.add(doc)
    session.commit()
    return {"success": True, "message": "Document dismissed successfully"}
