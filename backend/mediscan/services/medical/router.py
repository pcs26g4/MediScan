from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form, Request
from sqlmodel import Session, select
import os
import uuid
import json
import shutil
import fitz
from pathlib import Path
from typing import Optional

from ...common.database import get_session
from ...common.models import Document, Medicine, TestReport, BloodTestResult, PatientInfo, User, MedicineFrequency, ReportType, DocumentPage
from ...common.limiter import limiter
from .logic import analyze_blood_test, analyze_prescription, UPLOAD_DIR

router = APIRouter()

# --- Scanning Endpoints ---

@router.post("/scan/blood-test")
@limiter.limit("10/minute")
async def scan_blood_test(
    request: Request,
    file: UploadFile = File(...),
    user_id: str = Form(None),
    session: Session = Depends(get_session)
):
    if not (file.content_type.startswith("image/") or file.content_type == "application/pdf"):
        raise HTTPException(400, "Invalid file type. Only images and PDFs are allowed.")

    file_ext = os.path.splitext(file.filename)[1]
    unique_filename = f"{uuid.uuid4()}{file_ext}"
    file_path = UPLOAD_DIR / unique_filename
    
    with open(file_path, "wb") as f:
        shutil.copyfileobj(file.file, f)
        
    page_files = []
    try:
        ocr_file_path = str(file_path)
        if file.content_type == "application/pdf":
            doc = fitz.open(file_path)
            # Process ALL pages for storage
            for i, page in enumerate(doc):
                pix = page.get_pixmap()
                page_filename = f"{uuid.uuid4()}.png"
                page_path = UPLOAD_DIR / page_filename
                pix.save(page_path)
                
                # Store relative path for DB
                page_files.append((i+1, f"/static/{page_filename}"))

                # If it's the first page, use it for OCR
                if i == 0:
                    ocr_file_path = str(page_path)
            doc.close()

        result = analyze_blood_test(ocr_file_path)
        
        u_id = None
        if user_id:
            try: u_id = uuid.UUID(user_id)
            except: pass

        doc_rec = Document(user_id=u_id, file_path=f"/static/{unique_filename}", file_type="blood_test")
        session.add(doc_rec)
        session.flush()

        # Save pages
        for page_num, p_path in page_files:
            dp = DocumentPage(document_id=doc_rec.id, file_path=p_path, page_number=page_num)
            session.add(dp)
        session.flush()

        p_info = PatientInfo(document_id=doc_rec.id, name="Not Extracted", doctor_name="Not Extracted", hospital_name="Not Extracted")
        session.add(p_info)

        report = TestReport(
            document_id=doc_rec.id,
            clinical_summary=result.get("clinical_summary", ""),
            dietary_advice=json.dumps(result.get("dietary_advice", "")),
            report_type=ReportType.CBC # Default to CBC as per instruction
        )
        session.add(report)
        session.flush()

        for item in result.get("cbc_results", []):
            test_result = BloodTestResult(
                report_id=report.id,
                test_name=item.get("test"),
                value=str(item.get("value")),
                unit=item.get("unit"),
                reference_range=item.get("reference_range"),
                status=item.get("status")
            )
            session.add(test_result)
        
        if "dietary_advice" in result:
             result["dietary_advice"] = json.dumps(result["dietary_advice"])
             
        session.commit()
        return {
            "success": True, 
            "data": result, 
            "media_id": str(doc_rec.id), 
            "file_url": f"/static/{unique_filename}",
            "pages": [p[1] for p in page_files]
        }
    except Exception as e:
        if file_path.exists(): os.remove(file_path)
        raise HTTPException(500, detail=str(e))

@router.post("/scan/prescription/analyze")
@limiter.limit("10/minute")
async def analyze_prescription_endpoint(request: Request, file: UploadFile = File(...)):
    file_ext = os.path.splitext(file.filename)[1]
    unique_filename = f"{uuid.uuid4()}{file_ext}"
    file_path = UPLOAD_DIR / unique_filename
    
    with open(file_path, "wb") as f:
        shutil.copyfileobj(file.file, f)

    try:
        result_json = analyze_prescription(str(file_path))
        return {
            "success": True, 
            "data": result_json.get("medicines", []),
            "doctor_name": result_json.get("doctor_name", "Not Provided"),
            "hospital_name": result_json.get("hospital_name", "Not Provided"),
            "patient_name": result_json.get("patient_name", ""),
            "patient_age": result_json.get("patient_age", ""),
            "temp_file_path": str(unique_filename)
        }
    except Exception as e:
        if file_path.exists(): os.remove(file_path)
        raise HTTPException(500, detail=str(e))

@router.post("/scan/prescription/confirm")
async def confirm_prescription(
    user_id: str = Form(...),
    temp_file_path: str = Form(...),
    doctor_name: str = Form("Not Provided"),
    hospital_name: str = Form("Not Provided"),
    patient_name: str = Form("Not Provided"),
    patient_age: Optional[int] = Form(None),
    medicines_json: str = Form(...),
    session: Session = Depends(get_session)
):
    try:
        u_id = uuid.UUID(user_id)
        doc = Document(user_id=u_id, file_path=f"/static/{temp_file_path}", file_type="prescription")
        session.add(doc)
        session.flush()
        
        p_info = PatientInfo(document_id=doc.id, name=patient_name, age=patient_age, doctor_name=doctor_name, hospital_name=hospital_name)
        session.add(p_info)

        # Process PDF pages if applicable
        if temp_file_path.lower().endswith('.pdf'):
            pdf_path = UPLOAD_DIR / temp_file_path
            if pdf_path.exists():
                try:
                    doc_pdf = fitz.open(pdf_path)
                    for i, page in enumerate(doc_pdf):
                        pix = page.get_pixmap()
                        page_filename = f"{uuid.uuid4()}.png"
                        page_path = UPLOAD_DIR / page_filename
                        pix.save(page_path)
                        
                        dp = DocumentPage(document_id=doc.id, file_path=f"/static/{page_filename}", page_number=i+1)
                        session.add(dp)
                    doc_pdf.close()
                except Exception as e:
                    print(f"Error processing prescription PDF pages: {e}")


        medicines_data = json.loads(medicines_json)
        for med in medicines_data:
            medicine_db = Medicine(
                document_id=doc.id,
                name=med.get("name"),
                dosage=med.get("dosage"),
                duration=med.get("duration"),
                description=med.get("description"),
                frequency=med.get("frequency"),
                instructions=med.get("instructions")
            )
            session.add(medicine_db)
            session.flush()

            reminder_times = med.get("customReminderTimes") or []
            print(f"DEBUG: Saving medicine {med.get('name')} with reminder_times: {reminder_times} (from keys: {med.keys()})")
            for r_time in reminder_times:
                freq = MedicineFrequency(
                    medicine_id=medicine_db.id,
                    reminder_time=r_time,
                    is_taken=False
                )
                session.add(freq)
        
        session.commit()
        return {"success": True, "media_id": str(doc.id), "file_url": f"/static/{temp_file_path}"}
    except Exception as e:
        session.rollback()
        raise HTTPException(500, detail=str(e))

# --- Medication Tracking Endpoints ---

@router.get("/users/{email}/medicines")
def get_user_medicines(email: str, session: Session = Depends(get_session)):
    user = session.exec(select(User).where(User.email == email)).first()
    if not user: raise HTTPException(404, "User not found")
    
    docs = session.exec(select(Document).where(Document.user_id == user.id, Document.file_type == "prescription")).all()
    history = []
    for doc in docs:
        meds = []
        for m in doc.medicines:
            if m.is_active:
                m_dict = m.model_dump()
                m_dict['id'] = str(m.id)
                m_dict['reminder_times'] = json.dumps([f.reminder_time for f in m.frequencies])
                print(f"DEBUG: Fetching medicine {m.name} - Frequencies: {m.frequencies} -> reminder_times: {m_dict['reminder_times']}")
                meds.append(m_dict)
        history.append({
            "media_id": str(doc.id),
            "created_at": doc.created_at,
            "doctor_name": doc.patient_info.doctor_name if doc.patient_info else "Not Provided",
            "medicines": meds
        })
    return history

@router.post("/medicines/{medicine_id}/take")
def take_medicine(medicine_id: str, date: str, session: Session = Depends(get_session)):
    medicine = session.get(Medicine, uuid.UUID(medicine_id))
    if not medicine: raise HTTPException(404, "Medicine not found")
    
    # We still track count on the medicine for compatibility, but in a real app 
    # we'd probably mark the specific MedicineFrequency record.
    # For now, we'll just increment the count.
    medicine.doses_taken_today += 1
        
    session.add(medicine)
    session.commit()
    return {"success": True, "doses_taken_today": medicine.doses_taken_today}

@router.get("/users/{email}/medical-history")
def get_user_medical_history(email: str, session: Session = Depends(get_session)):
    user = session.exec(select(User).where(User.email == email)).first()
    if not user: raise HTTPException(404, "User not found")
    
    docs = session.exec(select(Document).where(Document.user_id == user.id).order_by(Document.created_at.desc())).all()
    history = []
    for doc in docs:
        p_info = doc.patient_info
        item = {
            "media_id": str(doc.id),
            "created_at": doc.created_at,
            "file_type": doc.file_type,
            "is_dismissed": doc.is_dismissed,
            "doctor_name": p_info.doctor_name if p_info else "Not Provided",
            "hospital_name": p_info.hospital_name if p_info else "Not Provided",
            "patient_name": p_info.name if p_info else None,
            "patient_age": p_info.age if p_info else None,
            "file_path": f"/static/{os.path.basename(doc.file_path)}" if (doc.file_path and ("uploads" in doc.file_path or "\\" in doc.file_path or ":" in doc.file_path)) else doc.file_path,
            "pages": [p.file_path for p in sorted(doc.pages, key=lambda x: x.page_number)] if doc.pages else [],
        }
        
        if doc.file_type in ["prescription", "manual"]:
            item["medicines"] = []
            for m in doc.medicines:
                if m.is_active:
                    m_dict = m.model_dump()
                    m_dict['id'] = str(m.id)
                    m_dict['document_id'] = str(m.document_id)
                    m_dict['reminder_times'] = json.dumps([f.reminder_time for f in m.frequencies])
                    item["medicines"].append(m_dict)
        elif doc.file_type == "blood_test":
            if doc.test_report:
                report_data = doc.test_report.model_dump()
                report_data['id'] = str(report_data['id'])
                report_data['document_id'] = str(report_data['document_id'])
                report_data["cbc_results"] = [
                    {
                        "test": r.test_name,
                        "value": r.value,
                        "unit": r.unit,
                        "reference_range": r.reference_range,
                        "status": r.status
                    } for r in doc.test_report.results
                ]
                report_data["dietary_advice"] = doc.test_report.dietary_advice
                item["blood_test_report"] = report_data
            else:
                item["blood_test_report"] = None
        
        history.append(item)
    return history

@router.delete("/medicines/{medicine_id}")
def delete_medicine(medicine_id: str, session: Session = Depends(get_session)):
    try:
        med_uuid = uuid.UUID(medicine_id)
        medicine = session.get(Medicine, med_uuid)
        if not medicine: raise HTTPException(404, "Medicine not found")
        medicine.is_active = False
        session.add(medicine)
        session.commit()
        return {"success": True}
    except ValueError: raise HTTPException(400, "Invalid UUID")

@router.put("/medicines/{medicine_id}")
def update_medicine(medicine_id: str, medicine_data: dict, session: Session = Depends(get_session)):
    try:
        med_uuid = uuid.UUID(medicine_id)
        medicine = session.get(Medicine, med_uuid)
        if not medicine: raise HTTPException(404, "Medicine not found")
        for key, value in medicine_data.items():
            if hasattr(medicine, key): setattr(medicine, key, value)
        session.add(medicine)
        session.commit()
        return {"success": True}
    except ValueError: raise HTTPException(400, "Invalid UUID")

@router.post("/users/{email}/medicines")
def add_manual_medicine(email: str, medicine_data: dict, session: Session = Depends(get_session)):
    user = session.exec(select(User).where(User.email == email)).first()
    if not user: raise HTTPException(404, "User not found")
    
    manual_doc = session.exec(select(Document).where(Document.user_id == user.id, Document.file_type == "manual")).first()
    if not manual_doc:
        manual_doc = Document(user_id=user.id, file_path="manual_entry", file_type="manual")
        session.add(manual_doc)
        session.flush()
        session.add(PatientInfo(document_id=manual_doc.id, doctor_name="Self", hospital_name="Manual Entry", name=user.name))
        session.flush()
    
    new_med = Medicine(
        document_id=manual_doc.id,
        name=medicine_data.get("name"),
        dosage=medicine_data.get("dosage"),
        duration=medicine_data.get("duration"),
        frequency=medicine_data.get("frequency"),
        instructions=medicine_data.get("instructions"),
    )
    session.add(new_med)
    session.flush()

    reminder_times = medicine_data.get("reminder_times")
    if isinstance(reminder_times, str):
        try: reminder_times = json.loads(reminder_times)
        except: reminder_times = []
    
    if reminder_times:
        for r_time in reminder_times:
            freq = MedicineFrequency(
                medicine_id=new_med.id,
                reminder_time=r_time,
                is_taken=False
            )
            session.add(freq)

    session.commit()
    return {"success": True, "id": str(new_med.id), "media_id": str(manual_doc.id)}

@router.delete("/documents/{document_id}")
def delete_document(document_id: str, session: Session = Depends(get_session)):
    try:
        doc = session.get(Document, uuid.UUID(document_id))
        if not doc: raise HTTPException(404, "Document not found")
        session.delete(doc)
        session.commit()
        return {"success": True}
    except ValueError: raise HTTPException(400, "Invalid UUID")

@router.post("/documents/{document_id}/dismiss")
def dismiss_document(document_id: str, session: Session = Depends(get_session)):
    try:
        doc = session.get(Document, uuid.UUID(document_id))
        if not doc: raise HTTPException(404, "Document not found")
        doc.is_dismissed = True
        session.add(doc)
        session.commit()
        return {"success": True}
    except ValueError: raise HTTPException(400, "Invalid UUID")
