from fastapi import APIRouter, Depends, HTTPException, status, Body, Request
from fastapi.security import OAuth2PasswordBearer
from sqlmodel import Session, select
from datetime import datetime, timedelta
import random
import os
import smtplib
from email.message import EmailMessage
from ...common.database import get_session
from ...common.models import OTP, User
from ...common.limiter import limiter
from .jwt_utils import create_access_token, create_refresh_token, verify_token

from dotenv import load_dotenv

load_dotenv()

router = APIRouter()

EMAIL_ADDRESS = os.getenv("EMAIL_ADDRESS")
EMAIL_PASSWORD = os.getenv("EMAIL_PASSWORD")

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="auth/token", auto_error=False)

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
@limiter.limit("5/minute")
def request_otp(request: Request, email: str, name: str = None, session: Session = Depends(get_session)):
    # Verify name matches if user exists
    user = session.exec(select(User).where(User.email == email)).first()
    if user and name:
        if user.name.strip().lower() != name.strip().lower():
            raise HTTPException(status_code=403, detail="Name does not match our records for this email.")
    
    # Generate a 6-digit OTP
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

async def get_current_user(token: str = Depends(oauth2_scheme), session: Session = Depends(get_session)):
    # If no token, return None (optional auth) or raise 401?
    # For now, to "not effect current app functionality", we make it optional 
    # BUT we want to enforce it eventually.
    # If the user requested "implement jwt... add this", I should enforce it or at least validate it if present.
    if not token:
        return None
        # raise HTTPException(
        #     status_code=status.HTTP_401_UNAUTHORIZED,
        #     detail="Not authenticated",
        #     headers={"WWW-Authenticate": "Bearer"},
        # )

    payload = verify_token(token)
    if not payload or payload.get("type") != "access":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Could not validate credentials",
            headers={"WWW-Authenticate": "Bearer"},
        )
    
    email: str = payload.get("sub")
    if email is None:
         raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Could not validate credentials",
            headers={"WWW-Authenticate": "Bearer"},
        )
        
    user = session.exec(select(User).where(User.email == email)).first()
    if user is None:
        raise HTTPException(status_code=404, detail="User not found")
        
    return user

@router.post("/verify-otp")
@limiter.limit("10/minute")
def verify_otp(request: Request, email: str, otp_code: str, name: str = None, session: Session = Depends(get_session)):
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
    
    # Generate Tokens
    access_token = create_access_token(data={"sub": user.email})
    refresh_token = create_refresh_token(data={"sub": user.email})
    
    return {
        "success": True, 
        "user": user, 
        "access_token": access_token, 
        "refresh_token": refresh_token,
        "token_type": "bearer"
    }

@router.post("/refresh")
@limiter.limit("20/minute")
def refresh_token_endpoint(request: Request, refresh_token: str = Body(..., embed=True), session: Session = Depends(get_session)):
    payload = verify_token(refresh_token)
    if not payload or payload.get("type") != "refresh":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid refresh token",
            headers={"WWW-Authenticate": "Bearer"},
        )
    
    email = payload.get("sub")
    if not email:
        raise HTTPException(status_code=401, detail="Invalid token payload")
        
    user = session.exec(select(User).where(User.email == email)).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
        
    new_access_token = create_access_token(data={"sub": email})
    
    return {"access_token": new_access_token, "token_type": "bearer"}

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
@limiter.limit("3/minute")
def notify_emergency(
    request: Request,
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
