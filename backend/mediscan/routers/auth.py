from fastapi import APIRouter, Depends, HTTPException, status
from sqlmodel import Session, select
from datetime import datetime, timedelta
import random
import os
import smtplib
from email.message import EmailMessage
from dotenv import load_dotenv
from ..database import get_session
from ..models import OTP, User, UserCreate

load_dotenv()

router = APIRouter()

EMAIL_ADDRESS = os.getenv("EMAIL_ADDRESS")
EMAIL_PASSWORD = os.getenv("EMAIL_PASSWORD")

def send_email_otp(to_email: str, otp: str):
    msg = EmailMessage()
    msg.set_content(f"Your Medi-Scan verification code is: {otp}\n\nThis code expires in 5 minutes.")
    msg['Subject'] = 'Medi-Scan Verification Code'
    msg['From'] = EMAIL_ADDRESS
    msg['To'] = to_email

    try:
        with smtplib.SMTP_SSL('smtp.gmail.com', 465) as smtp:
            smtp.login(EMAIL_ADDRESS, EMAIL_PASSWORD)
            smtp.send_message(msg)
        return True
    except Exception as e:
        print(f"[SMTP ERROR] {e}")
        return False

@router.post("/request-otp")
def request_otp(email: str, name: str = None, session: Session = Depends(get_session)):
    # Verify name matches if user exists
    user = session.exec(select(User).where(User.email == email)).first()
    if user and name:
        if user.name.strip().lower() != name.strip().lower():
            raise HTTPException(status_code=403, detail="Name does not match our records for this email.")
    
    # Generate a 6-digit OTP    # Generate a 6-digit OTP
    otp_code = str(random.randint(100000, 999999))
    expires_at = datetime.now() + timedelta(minutes=5)
    
    # Store OTP
    db_otp = OTP(
        email=email,
        otp_code=otp_code,
        expires_at=expires_at
    )
    session.add(db_otp)
    session.commit()
    
    # Send via Email
    success = send_email_otp(email, otp_code)
    if not success:
        raise HTTPException(status_code=500, detail="Failed to send OTP email")
    
    return {"success": True, "message": "OTP sent to your email successfully"}

@router.post("/verify-otp")
def verify_otp(email: str, otp_code: str, name: str = None, session: Session = Depends(get_session)):
    statement = select(OTP).where(
        OTP.email == email,
        OTP.otp_code == otp_code,
        OTP.is_verified == False,
        OTP.expires_at > datetime.now()
    ).order_by(OTP.created_at.desc())
    
    db_otp = session.exec(statement).first()
    
    if not db_otp:
        raise HTTPException(status_code=400, detail="Invalid or expired OTP")
    
    # Mark OTP as verified
    db_otp.is_verified = True
    session.add(db_otp)
    
    # Find or create user
    user = session.exec(select(User).where(User.email == email)).first()
    if not user:
        if not name:
            raise HTTPException(status_code=400, detail="User not found and name not provided for registration")
        user = User(name=name, email=email)
        session.add(user)
    else:
        if name:
            user.name = name
    
    session.commit()
    session.refresh(user)
    
    return {"success": True, "user": user}

def send_emergency_email(to_email: str, user_name: str, medicine_name: str, lat: float = None, lng: float = None):
    msg = EmailMessage()
    msg['Subject'] = f'EMERGENCY ALERT: {user_name} missed a medicine dose'
    msg['From'] = EMAIL_ADDRESS
    msg['To'] = to_email

    content = f"""
    URGENT: {user_name} has missed their scheduled dose of {medicine_name}.
    
    Please check on them immediately.
    """
    
    if lat and lng:
        content += f"\nLast known location: https://www.google.com/maps?q={lat},{lng}"
        
    msg.set_content(content)

    try:
        with smtplib.SMTP_SSL('smtp.gmail.com', 465) as smtp:
            smtp.login(EMAIL_ADDRESS, EMAIL_PASSWORD)
            smtp.send_message(msg)
        return True
    except Exception as e:
        print(f"[SMTP ERROR] {e}")
        return False

@router.post("/notify-emergency")
def notify_emergency(
    user_name: str, 
    medicine_name: str, 
    emergency_email: str, 
    latitude: float = None, 
    longitude: float = None,
    session: Session = Depends(get_session)
):
    if not emergency_email:
        raise HTTPException(status_code=400, detail="Emergency Email is mandatory")

    success = send_emergency_email(emergency_email, user_name, medicine_name, latitude, longitude)
    
    if not success:
         raise HTTPException(status_code=500, detail="Failed to send email")
         
    return {"success": True, "message": "Emergency contact notified via email"}
