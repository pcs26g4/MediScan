import os
from typing import Optional
import io
import json
import shutil
from PIL import Image
from fastapi import UploadFile, File, HTTPException, APIRouter
from google import genai
from google.genai import types
import os
from dotenv import load_dotenv


load_dotenv()

api_key = os.getenv("GEMINI_API_KEY")

if not api_key:
    raise ValueError("GEMINI_API_KEY is not set in the environment or .env file.")


client = genai.Client(api_key=api_key)
router = APIRouter()

# Database imports
from sqlmodel import Session
from fastapi import Depends, Form
from ..database import get_session
from ..models import Document, Medicine, PatientInfo
import shutil
import uuid

from pathlib import Path
# Get project root ensuring it's relative to this file
current_dir = Path(__file__).parent
project_root = current_dir.parent.parent
UPLOAD_DIR = project_root / "uploads"
UPLOAD_DIR.mkdir(exist_ok=True)

SYSTEM_INSTRUCTION = (
    "You are a Senior Pharmacist with 20 years of experience reading messy doctor handwriting. "
    "Your goal is to extract medicine details, doctor name, and hospital name into JSON. "
    "Rules:\n"
    "1. Use medical context. If you see 'Pan...', it's likely 'Pantoprazole'.\n"
    "2. If frequency looks like '1+0+1', 'o.d', or 'b.i.d', format it clearly.\n"
    "3. Extract the Doctor's name (often at the top, preceded by 'Dr.') and the Hospital/Clinic name.\n"
    "4. MANDATORY: Translate Doctor Name and Hospital Name to ENGLISH if they are in any other language (Hindi, Telugu, etc.).\n"
    "5. If doctor or hospital name is missing, use 'Not Provided'.\n"
    "6. NEVER return 'Unknown' for everything.\n"
    "7. Ignore non-medicine text like 'Advice' or 'Tests'.\n"
    "8. For each medicine, provide a 'description': A short, one-sentence description of what this medicine is typically used for (e.g., 'Antibiotic for infection', 'Pain reliever')."
)

medicine_schema = {
    "type": "OBJECT",
    "properties": {
        "doctor_name": {"type": "STRING"},
        "hospital_name": {"type": "STRING"},
        "medicines": {
            "type": "ARRAY",
            "items": {
                "type": "OBJECT",
                "properties": {
                    "name": {"type": "STRING"},
                    "dosage": {"type": "STRING"},
                    "frequency": {"type": "STRING"},
                    "duration": {"type": "STRING"},
                    "description": {"type": "STRING"}
                },
                "required": ["name", "dosage", "frequency", "duration", "description"]
            }
        }
    },
    "required": ["doctor_name", "hospital_name", "medicines"]
}

def extract_with_few_shot(image_path):
    img = Image.open(image_path)
    
    prompt = (
        "Example of how to handle messy text:\n"
        "Input: 'City Hospital, Dr. Smith, Tab. Uleeaa 1+0+1 5 days'\n"
        "Output: {\n"
        "  'doctor_name': 'Dr. Smith', \n"
        "  'hospital_name': 'City Hospital', \n"
        "  'medicines': [{'name': 'Ultra-fen Plus', 'dosage': 'Tablet', 'frequency': '1-0-1', 'duration': '5 days', 'description': 'Pain reliever and anti-inflammatory'}]\n"
        "}\n\n"
        "Now, extract the doctor name, hospital name, and medicines from the attached image."
    )

    response = client.models.generate_content(
        model="gemini-3-flash-preview", 
        contents=[SYSTEM_INSTRUCTION, prompt, img],
        config=types.GenerateContentConfig(
            response_mime_type="application/json",
            response_schema=medicine_schema,
            temperature=0.2 
        )
    )
    return json.loads(response.text)

@router.post("/prescription/analyze")
async def analyze_prescription(
    file: UploadFile = File(...),
):
    # Process the file for analysis without saving to DB yet
    file_ext = os.path.splitext(file.filename)[1]
    unique_filename = f"{uuid.uuid4()}{file_ext}"
    file_path = UPLOAD_DIR / unique_filename
    
    with open(file_path, "wb") as f:
        shutil.copyfileobj(file.file, f)

    try:
        # LLM Extraction
        result_json = extract_with_few_shot(str(file_path))
        
        return {
            "success": True, 
            "data": result_json.get("medicines", []),
            "doctor_name": result_json.get("doctor_name", "Not Provided"),
            "hospital_name": result_json.get("hospital_name", "Not Provided"),
            "temp_file_path": str(unique_filename)
        }
    except Exception as e:
        if file_path.exists():
            os.remove(file_path)
        raise HTTPException(500, detail=str(e))

@router.post("/prescription/confirm")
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
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid User UUID")

    # 1. Create Document Record
    doc = Document(
        user_id=u_id,
        file_path=f"/static/{temp_file_path}",
        file_type="prescription"
    )
    session.add(doc)
    session.flush() # Get UUID
    
    # 2. Create Patient Info
    p_info = PatientInfo(
        document_id=doc.id,
        name=patient_name,
        age=patient_age,
        doctor_name=doctor_name,
        hospital_name=hospital_name
    )
    session.add(p_info)

    # 3. Parse and Save Medicine Records
    try:
        medicines_data = json.loads(medicines_json)
        saved_medicines = []
        for med in medicines_data:
            medicine_db = Medicine(
                document_id=doc.id,
                name=med.get("name"),
                dosage=med.get("dosage"),
                frequency=med.get("frequency"),
                duration=med.get("duration"),
                description=med.get("description"), # Save description
                reminder_times=json.dumps(med.get("customReminderTimes", [])) if med.get("customReminderTimes") else None
            )
            session.add(medicine_db)
            saved_medicines.append(med)
        
        session.commit()
        session.refresh(doc)

        return {
            "success": True,
            "media_id": str(doc.id),
            "file_url": f"/static/{temp_file_path}"
        }
    except Exception as e:
        session.rollback()
        raise HTTPException(500, detail=f"Failed to save medicines: {str(e)}")

@router.post("/prescription/discard")
async def discard_prescription(
    temp_file_path: str = Form(...)
):
    file_path = UPLOAD_DIR / temp_file_path
    if file_path.exists():
        os.remove(file_path)
        return {"success": True, "message": "File discarded"}
    else:
        return {"success": False, "message": "File not found"}

# Keep the old endpoint for backward compatibility if needed, 
# but point it to the new logic or mark it deprecated.
@router.post("/prescription")
async def scan_prescription(
    file: UploadFile = File(...),
    user_id: int = Form(None),
    session: Session = Depends(get_session)
):
    # This is the old monolithic endpoint. 
    # For now, let's keep it as is but it will be unused by the updated frontend.
    try:
        return await analyze_prescription(file)
    except Exception as e:
        # In case of error, we might want to log it but still return what we have or error out.
        # Ensure we don't delete the file as we want to keep user uploads?
        # Or maybe only keep if successful? The prompt implied storing "user uploaded photos".
        raise HTTPException(500, detail=str(e))

