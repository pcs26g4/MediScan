import os
import json
import re
import shutil
import requests
from dotenv import load_dotenv
from fastapi import FastAPI, UploadFile, File, HTTPException, APIRouter
from PIL import Image
import pytesseract
from paddleocr import PaddleOCR
from google import genai
from pathlib import Path
from ..models import Document, BloodTestReport, BloodTestResult, PatientInfo
# Database imports
from sqlmodel import Session
from fastapi import Depends, Form
from ..database import get_session
import uuid

load_dotenv()
router = APIRouter()
GEMINI_API_KEY= os.getenv("GEMINI_API_KEY")
if not GEMINI_API_KEY:
    raise RuntimeError("GEMINI_API_KEY not set")

client = genai.Client(api_key=GEMINI_API_KEY)

paddle_ocr = PaddleOCR(use_angle_cls=True, lang="en")

# Fix UPLOAD_DIR to be absolute path in project root
current_dir = Path(__file__).parent
project_root = current_dir.parent.parent
UPLOAD_DIR = project_root / "uploads"
UPLOAD_DIR.mkdir(exist_ok=True)

# ... (helper functions is_ocr_text_usable, run_tesseract, etc. remain the same) ...
# NOTE: I am not repeating helpers here for brevity in this prompt context, 
# but in real execution I need to be careful not to delete them. 
# Since this tool replaces a block, let me target the specific parts.

# WAIT: The replace_file_content tool replaces a contiguous block. 
# I should do this in two steps or use MultiReplace if possible, but I don't have MultiReplace for this environment (Wait, I do: multi_replace_file_content).
# Actually, I'll use `replace_file_content` for the imports/setup and then another for the endpoint logic.

# Step 1: Fix UPLOAD_DIR at the top (and imports)
# Step 2: Update the `scan_blood_test` function logic.


def is_ocr_text_usable(text: str) -> bool:
    if not text or len(text.strip()) < 50:
        return False

    junk_ratio = len(re.findall(r"[^\x20-\x7E]", text)) / max(len(text), 1)
    return junk_ratio <= 0.3


def run_tesseract(image_path: str) -> str:
    # Pass path directly to avoid unnecessary PIL usage, though pytesseract uses PIL internally
    # This keeps it simpler and potentially more robust
    return pytesseract.image_to_string(image_path)


def run_paddle_ocr(image_path: str) -> str:
    result = paddle_ocr.ocr(image_path, cls=True)
    return "\n".join([line[1][0] for page in result for line in page])


def run_ocr_with_fallback(image_path: str) -> str:
    try:
        text = run_tesseract(image_path)
        if is_ocr_text_usable(text):
            return text
    except Exception as e:
        print(f"Warning: Tesseract OCR failed: {e}")
        # Continue to fallback

    text = run_paddle_ocr(image_path)
    if is_ocr_text_usable(text):
        return text

    return ""


def build_medical_prompt() -> str:
    return """
You are a medical laboratory report analysis assistant.

The user has uploaded an image of a Complete Blood Count (CBC) report.
Your job is to LOOK at the image, READ the values, and extract the data structure.

GUIDELINES:
1. Extract ALL numeric values found in the "Result" column.
2. If a value is high/low, still extract it.
3. Extract the exact UNIT as written (e.g., "x10^9/l" is valid).
4. Copy Reference Values exactly.
5. Do not hallucinate values that are not in the image.

IMPORTANT:
- "Total WBC" and "Neutrophils" are critical. Look for them carefully.
- Scientific notation like "11.8 x10^9/l" is a valid value/unit pair.
- Percentages (e.g., "66.7 %") are valid.

TASKS:
- Extract ALL CBC values visible in the table.
- Populate the JSON with every row found.
- Mark NORMAL / HIGH / LOW based on the report's indicators (ticks/arrows).
- Write short clinical summary.

OUTPUT RULES:
- Return ONLY valid JSON
- No markdown, no explanations
- The "dietary_advice" should be an OBJECT with "veg" and "non_veg" keys, containing lists of specific food items.

JSON FORMAT:
{
  "patient_info": {
    "report_type": "Complete Blood Count (CBC)"
  },
  "cbc_results": [
    {
      "test": "",
      "value": "",
      "unit": "",
      "reference_range": "",
      "status": ""
    }
  ],
  "clinical_summary": "",
  "dietary_advice": {
    "veg": ["List", "of", "vegetarian", "foods"],
    "non_veg": ["List", "of", "non-vegetarian", "foods"]
  }
}
"""


def analyze_with_gemini(image_path: str) -> dict:
    prompt = build_medical_prompt()
    
    # Load the image
    image = Image.open(image_path)

    response = client.models.generate_content(
        model="gemini-3-flash-preview", 

        contents=[prompt, image]
    )

    text = response.text.strip()
    match = re.search(r"\{[\s\S]*\}", text)
    if not match:
        raise ValueError("Gemini did not return valid JSON")

    return json.loads(match.group(0))



def medical_safety_filter(data: dict) -> dict:
    cleaned = []

    for item in data.get("cbc_results", []):
        unit = str(item.get("unit", "")).lower()
        value = str(item.get("value", "")).strip()

        # Removed aggressive "10^" filter which was dropping WBC, RBC, Platelets
        
        cleaned.append(item)

    data["cbc_results"] = cleaned

    tests = [t.get("test") for t in cleaned]
    if "Platelet Count" not in tests:
        data["clinical_summary"] += (
            " Platelet count could not be reliably extracted."
        )

    return data


import fitz  # PyMuPDF

@router.post("/blood-test")
async def scan_blood_test(
    file: UploadFile = File(...),
    user_id: str = Form(None), # Optional user_id
    session: Session = Depends(get_session)
):
    if not (file.content_type.startswith("image/") or file.content_type == "application/pdf"):
        raise HTTPException(400, "Invalid file type. Only images and PDFs are allowed.")

    # Generate unique filename
    file_ext = os.path.splitext(file.filename)[1]
    unique_filename = f"{uuid.uuid4()}{file_ext}"
    file_path = UPLOAD_DIR / unique_filename
    
    # Save file permanently
    with open(file_path, "wb") as f:
        shutil.copyfileobj(file.file, f)
        
    try:
        ocr_file_path = str(file_path)
        
        # Handle PDF: Convert first page to image
        is_pdf = file.content_type == "application/pdf" or file.filename.lower().endswith(".pdf")
        
        if is_pdf:
            try:
                doc = fitz.open(file_path)
                if len(doc) > 0:
                    page = doc[0]
                    pix = page.get_pixmap()
                    image_filename = f"{uuid.uuid4()}.png"
                    image_path = UPLOAD_DIR / image_filename
                    pix.save(image_path)
                    ocr_file_path = str(image_path)
                else:
                    raise ValueError("PDF has no pages")
                doc.close()
            except Exception as e:
                if file_path.exists(): os.remove(file_path)
                raise HTTPException(400, f"Failed to convert PDF to image for OCR: {str(e)}")

        # DIRECT GEMINI VISION ANALYSIS
        print(f"DEBUG: Sending image to Gemini Vision: {ocr_file_path}") # DEBUG
        
        try:
            raw_analysis = analyze_with_gemini(ocr_file_path)
        except Exception as e:
             # Fallback or error handling
             print(f"DEBUG: Gemini Vision failed: {e}")
             if file_path.exists(): os.remove(file_path)
             raise HTTPException(500, detail=f"AI Analysis Failed: {str(e)}")

        print(f"DEBUG: Gemini Raw Analysis: {json.dumps(raw_analysis, indent=2)}") # DEBUG

        result = medical_safety_filter(raw_analysis)
        print(f"DEBUG: After Safety Filter: {json.dumps(result, indent=2)}") # DEBUG
        
        cbc_results = result.get("cbc_results", [])
        if not cbc_results:
            print("DEBUG: No CBC results found after processing.") # DEBUG
            if file_path.exists(): os.remove(file_path)
            raise HTTPException(422, detail="This doesn't look like a blood report. Please scan a valid Complete Blood Count (CBC) report.")

        if user_id:
             try:
                u_id = uuid.UUID(user_id)
             except:
                pass # Treat as anonymous if invalid

        # 1. Save Document Record
        doc = Document(
            user_id=u_id,
            file_path=f"/static/{unique_filename}",
            file_type="blood_test"
        )
        session.add(doc)
        session.flush()

        # 2. Create Patient Info
        p_info = PatientInfo(
            document_id=doc.id,
            name="Not Extracted", # TODO: enhance prompt to extract patient name
            doctor_name="Not Extracted",
            hospital_name="Not Extracted"
        )
        session.add(p_info)

        # 3. Create Report
        clinical_summary = result.get("clinical_summary", "")
        
        diet_advice = result.get("dietary_advice", "")
        if isinstance(diet_advice, dict) or isinstance(diet_advice, list):
            diet_advice = json.dumps(diet_advice)
            
        report = BloodTestReport(
            document_id=doc.id,
            clinical_summary=clinical_summary,
            dietary_advice=diet_advice,
            report_type=result.get("patient_info", {}).get("report_type", "Blood Test")
        )
        session.add(report)
        session.flush()

        # 4. Create Results
        saved_results = []
        for item in cbc_results:
            test_result = BloodTestResult(
                report_id=report.id,
                test_name=item.get("test"),
                value=str(item.get("value")),
                unit=item.get("unit"),
                reference_range=item.get("reference_range"),
                status=item.get("status")
            )
            session.add(test_result)
            saved_results.append(test_result)
        
        session.commit()

        return {
            "success": True, 
            "data": result,
            "media_id": str(doc.id),
            "report_id": str(report.id),
            "file_url": f"/static/{unique_filename}"
        }
    except HTTPException:
        raise
    except Exception as e:
        if file_path.exists(): os.remove(file_path)
        import traceback
        traceback.print_exc()
        raise HTTPException(500, detail=f"Error processing blood test: {str(e)}")
