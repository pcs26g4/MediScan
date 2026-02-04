import os
import json
import re
from PIL import Image
from google import genai
from google.genai import types
from pathlib import Path

from dotenv import load_dotenv

# Setup
load_dotenv()
GEMINI_API_KEY = os.getenv("GEMINI_API_KEY")
client = genai.Client(api_key=GEMINI_API_KEY) if GEMINI_API_KEY else None

# Paths
current_dir = Path(__file__).parent
project_root = current_dir.parent.parent.parent
UPLOAD_DIR = project_root / "uploads"
UPLOAD_DIR.mkdir(exist_ok=True)

# --- Blood Test Logic ---

BLOOD_PROMPT = """
You are a medical laboratory report analysis assistant.
The user has uploaded an image of a Complete Blood Count (CBC) report.
Your job is to LOOK at the image, READ the values, and extract the data structure.

JSON FORMAT:
{
  "patient_info": { "report_type": "Complete Blood Count (CBC)" },
  "cbc_results": [
    { "test": "", "value": "", "unit": "", "reference_range": "", "status": "" }
  ],
  "clinical_summary": "",
  "dietary_advice": {
    "veg": [],
    "non_veg": []
  }
}
"""

def analyze_blood_test(image_path: str) -> dict:
    with Image.open(image_path) as image:
        response = client.models.generate_content(
            model="gemini-3-flash-preview", 
            contents=[BLOOD_PROMPT, image]
        )
    text = response.text.strip()
    match = re.search(r"\{[\s\S]*\}", text)
    if not match:
        raise ValueError("Gemini did not return valid JSON")
    return json.loads(match.group(0))

# --- Prescription Logic ---

PRESCRIPTION_SYSTEM = (
    "You are a Senior Pharmacist with 20 years of experience. "
    "Extract medicine details, doctor name, hospital name, and patient details into JSON. "
    "For each medicine, provide a 'description': A short, one-sentence description of what it's used for. "
    "Crucially, extract the 'time' or 'timing' of when to take the medicine if mentioned (e.g., 'Before Breakfast', '8 PM', 'Night', 'Morning, Night')."
)

PRESCRIPTION_SCHEMA = {
    "type": "OBJECT",
    "properties": {
        "doctor_name": {"type": "STRING"},
        "hospital_name": {"type": "STRING"},
        "patient_name": {"type": "STRING"},
        "patient_age": {"type": "STRING"},
        "medicines": {
            "type": "ARRAY",
            "items": {
                "type": "OBJECT",
                "properties": {
                    "name": {"type": "STRING"},
                    "dosage": {"type": "STRING"},
                    "frequency": {"type": "STRING"},
                    "duration": {"type": "STRING"},
                    "description": {"type": "STRING"},
                    "time": {"type": "STRING"}
                },
                "required": ["name", "dosage", "frequency", "duration", "description", "time"]
            }
        }
    },
    "required": ["doctor_name", "hospital_name", "medicines"]
}

def analyze_prescription(image_path: str) -> dict:
    with Image.open(image_path) as img:
        prompt = "Extract doctor name, hospital name, patient details, and medicines from the attached image."
        
        response = client.models.generate_content(
            model="gemini-3-flash-preview",
            contents=[PRESCRIPTION_SYSTEM, prompt, img],
            config=types.GenerateContentConfig(
                response_mime_type="application/json",
                response_schema=PRESCRIPTION_SCHEMA,
                temperature=0.2 
            )
        )
    return json.loads(response.text)
