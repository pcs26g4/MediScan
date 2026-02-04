import os
from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel
from google import genai
from dotenv import load_dotenv

load_dotenv()

router = APIRouter()

from sqlmodel import select
from ...common.database import get_session
from ...common.models import User, Document, TestReport, Medicine
from ...common.limiter import limiter

GEMINI_API_KEY = os.getenv("GEMINI_API_KEY")
client = genai.Client(api_key=GEMINI_API_KEY) if GEMINI_API_KEY else None

class ChatRequest(BaseModel):
    message: str
    email: str # Require email for RAG
    history: list = [] # List of {"role": "user" | "model", "parts": ["text"]}

@router.post("/chat")
@limiter.limit("30/minute")
async def chat_with_medibot(request: Request, chat_request: ChatRequest):
    if not client:
        raise HTTPException(status_code=500, detail="GEMINI_API_KEY not configured on server")
    
    try:
        # 1. Fetch Medical Context
        session_gen = get_session()
        session = next(session_gen)
        
        user = session.exec(select(User).where(User.email == chat_request.email)).first()
        medical_context = "No medical history found for this user."
        
        if user:
            # Fetch reports and medicines
            docs = session.exec(select(Document).where(Document.user_id == user.id)).all()
            context_parts = []
            
            for doc in docs:
                p_info = doc.patient_info
                doc_desc = f"Document ({doc.file_type}) dated {doc.created_at.strftime('%Y-%m-%d')}:"
                if p_info:
                    doc_desc += f" Patient: {p_info.name}, Clinic/Doc: {p_info.hospital_name}/{p_info.doctor_name}."
                
                if doc.file_type == "blood_test" and doc.test_report:
                    report = doc.test_report
                    results = ", ".join([f"{r.test_name}: {r.value} {r.unit or ''} ({r.status or 'Normal'})" for r in report.results])
                    doc_desc += f" Blood Test Results: {results}."
                    if report.clinical_summary:
                        doc_desc += f" Summary: {report.clinical_summary}."
                
                elif doc.file_type in ["prescription", "manual"]:
                    meds = ", ".join([f"{m.name} ({m.dosage or 'N/A'})" for m in doc.medicines])
                    doc_desc += f" Medicines: {meds}."
                
                context_parts.append(doc_desc)
            
            if context_parts:
                medical_context = "\n".join(context_parts)

        system_prompt = f"""
        You are MediBot, a knowledgeable and empathetic medical AI assistant for the MediScan app. 
        
        USER MEDICAL CONTEXT (RAG):
        Below is the medical history extracted from the user's uploaded reports and prescriptions. 
        Use this specific data to provide personalized answers.
        ---
        {medical_context}
        ---

        CRITICAL RULES:
        1. DATA PRIVACY: Use the medical context ONLY to answer the user's questions. 
        2. DATA PRIORITY: If a user asks about their health, prioritize the information in the 'USER MEDICAL CONTEXT' section. If a test result is 'High' or 'Low', acknowledge it.
        3. SCOPE: You are a MEDICAL ONLY assistant.
        4. REFUSAL: Politely refuse non-medical topics.
        5. DISCLAIMER: Always remind the user you are an AI. IF YOU SEE A 'HIGH' OR 'LOW' RESULT, STRONGLY ADVISE CONSULTING A DOCTOR.
        6. NO DIAGNOSIS: Do not give definitive diagnoses. Use phrases like "Your results show..." or "This might indicate...".
        """
        
        chat_session = client.chats.create(
            model="gemini-3-flash-preview",
            history=chat_request.history,
            config=genai.types.GenerateContentConfig(
                system_instruction=system_prompt,
                temperature=0.3, # Lower temperature for more factual consistency
            )
        )

        response = chat_session.send_message(chat_request.message)
        
        return {"response": response.text}

    except Exception as e:
        print(f"Gemini RAG Chat Error: {e}")
        raise HTTPException(status_code=500, detail=f"AI Service Error: {str(e)}")
