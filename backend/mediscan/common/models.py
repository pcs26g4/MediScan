from typing import Optional, List
from datetime import datetime
import uuid
from sqlmodel import Field, SQLModel, Relationship

import enum
from enum import Enum

class ReportType(str, Enum):
    CBC = "Complete Blood Count (CBC)"
    LIPID = "Lipid Profile"
    LIVER = "Liver Function Test"
    KIDNEY = "Kidney Function Test"
    THYROID = "Thyroid Profile"
    URINE = "Urine Analysis"
    OTHER = "Other"

class UserBase(SQLModel):
    name: str
    email: str = Field(unique=True, index=True)

class User(UserBase, table=True):
    __tablename__ = "user"
    id: Optional[uuid.UUID] = Field(default_factory=uuid.uuid4, primary_key=True)
    emergency_contact_name: Optional[str] = None
    emergency_contact_number: Optional[str] = None
    emergency_contact_email: Optional[str] = None
    profile_image_url: Optional[str] = None
    documents: List["Document"] = Relationship(back_populates="user", sa_relationship_kwargs={"cascade": "all, delete-orphan"})

class UserCreate(UserBase):
    pass

class Document(SQLModel, table=True):
    __tablename__ = "document"
    id: Optional[uuid.UUID] = Field(default_factory=uuid.uuid4, primary_key=True)
    user_id: Optional[uuid.UUID] = Field(default=None, foreign_key="user.id")
    file_path: str
    file_type: str # 'prescription', 'blood_test', 'manual'
    is_dismissed: bool = Field(default=False)
    created_at: datetime = Field(default_factory=datetime.now)
    
    user: Optional[User] = Relationship(back_populates="documents")
    medicines: List["Medicine"] = Relationship(back_populates="document", sa_relationship_kwargs={"cascade": "all, delete-orphan"})
    test_report: Optional["TestReport"] = Relationship(back_populates="document", sa_relationship_kwargs={"cascade": "all, delete-orphan"})
    patient_info: Optional["PatientInfo"] = Relationship(back_populates="document", sa_relationship_kwargs={"cascade": "all, delete-orphan"})
    pages: List["DocumentPage"] = Relationship(back_populates="document", sa_relationship_kwargs={"cascade": "all, delete-orphan"})

class DocumentPage(SQLModel, table=True):
    __tablename__ = "documentpage"
    id: Optional[uuid.UUID] = Field(default_factory=uuid.uuid4, primary_key=True)
    document_id: Optional[uuid.UUID] = Field(default=None, foreign_key="document.id")
    file_path: str
    page_number: int
    
    document: Optional[Document] = Relationship(back_populates="pages")

class PatientInfo(SQLModel, table=True):
    __tablename__ = "patientinfo"
    id: Optional[uuid.UUID] = Field(default_factory=uuid.uuid4, primary_key=True)
    document_id: Optional[uuid.UUID] = Field(default=None, foreign_key="document.id")
    name: Optional[str] = None
    age: Optional[int] = None
    doctor_name: Optional[str] = None
    hospital_name: Optional[str] = None
    
    document: Optional[Document] = Relationship(back_populates="patient_info")

class Medicine(SQLModel, table=True):
    __tablename__ = "medicine"
    id: Optional[uuid.UUID] = Field(default_factory=uuid.uuid4, primary_key=True)
    document_id: Optional[uuid.UUID] = Field(default=None, foreign_key="document.id")
    name: str
    dosage: Optional[str] = None
    duration: Optional[str] = None
    doses_taken_today: int = Field(default=0)
    is_active: bool = Field(default=True)
    description: Optional[str] = None 
    frequency: Optional[str] = None
    instructions: Optional[str] = None
    
    document: Optional[Document] = Relationship(back_populates="medicines")
    frequencies: List["MedicineFrequency"] = Relationship(back_populates="medicine", sa_relationship_kwargs={"cascade": "all, delete-orphan"})

class MedicineFrequency(SQLModel, table=True):
    __tablename__ = "medicinefrequency"
    id: Optional[uuid.UUID] = Field(default_factory=uuid.uuid4, primary_key=True)
    medicine_id: Optional[uuid.UUID] = Field(default=None, foreign_key="medicine.id")
    reminder_time: str # e.g. "09:00 AM"
    is_taken: bool = Field(default=False)
    
    medicine: Optional[Medicine] = Relationship(back_populates="frequencies")

class TestReport(SQLModel, table=True):
    __tablename__ = "testreport"
    id: Optional[uuid.UUID] = Field(default_factory=uuid.uuid4, primary_key=True)
    document_id: Optional[uuid.UUID] = Field(default=None, foreign_key="document.id")
    report_type: ReportType = Field(default=ReportType.CBC)
    clinical_summary: Optional[str] = None
    dietary_advice: Optional[str] = None
    created_at: datetime = Field(default_factory=datetime.now)

    document: Optional[Document] = Relationship(back_populates="test_report")
    results: List["BloodTestResult"] = Relationship(back_populates="report", sa_relationship_kwargs={"cascade": "all, delete-orphan"})

class BloodTestResult(SQLModel, table=True):
    __tablename__ = "bloodtestresult"
    id: Optional[uuid.UUID] = Field(default_factory=uuid.uuid4, primary_key=True)
    report_id: Optional[uuid.UUID] = Field(default=None, foreign_key="testreport.id")
    test_name: str
    value: str
    unit: Optional[str] = None
    reference_range: Optional[str] = None
    status: Optional[str] = None # Normal, High, Low
    
    report: Optional[TestReport] = Relationship(back_populates="results")

class OTP(SQLModel, table=True):
    __tablename__ = "otp"
    id: Optional[uuid.UUID] = Field(default_factory=uuid.uuid4, primary_key=True)
    email: str = Field(index=True)
    otp_code: str
    created_at: datetime = Field(default_factory=datetime.now)
    expires_at: datetime
    is_verified: bool = Field(default=False)
