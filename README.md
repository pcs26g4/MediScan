# MediScan Health 🏥

A comprehensive mobile health application for prescription scanning, blood test analysis, and AI-powered medical assistance.

## Features

### 📋 Prescription Scanning
- AI-powered prescription analysis using Google Gemini Vision
- Automatic medicine extraction with dosage and frequency
- Smart reminder scheduling based on frequency patterns (e.g., "1-0-1" → 9 AM & 9 PM)
- Doctor and hospital information extraction

### 🩸 Blood Test Analysis
- Upload blood test reports (images or PDFs)
- Automatic parameter extraction (Hemoglobin, WBC, RBC, Platelets, etc.)
- Status detection (Normal, High, Low)
- AI-generated dietary recommendations
- Clinical summary generation

### 💊 Medicine Tracker
- Daily medication reminders with customizable times
- Dose tracking and completion status
- Medicine history and adherence monitoring
- Edit and delete medicine entries
- Visual progress indicators

### 🤖 AI Chatbot (MediBot)
- RAG-powered medical assistant using Google Gemini
- Personalized responses based on user's medical history
- Answers questions about blood tests, medicines, and health
- 24-hour chat history with automatic expiration

### 📊 BMI Calculator
- Calculate Body Mass Index
- Health category classification
- Personalized health recommendations

### 📅 Calendar & History
- View medical history by date
- Prescription and blood test records
- Dismissible document cards
- Image preview for scanned documents

### 🔔 Smart Notifications
- Medication reminders with alarm screen
- Snooze functionality (5 minutes)
- Notification history
- Emergency contact alerts

## Tech Stack

### Frontend (React Native + Expo)
- **Framework**: React Native with Expo SDK 53
- **Language**: TypeScript
- **UI Components**: Custom components with Ionicons
- **State Management**: React Hooks (useState, useEffect, useRef)
- **Storage**: AsyncStorage for local data persistence
- **Notifications**: expo-notifications
- **Image Handling**: expo-image-picker, expo-document-picker
- **Audio**: expo-av for alarm sounds

### Backend (FastAPI + Python)
- **Framework**: FastAPI
- **Database**: PostgreSQL with SQLModel ORM
- **AI/ML**: 
  - Google Gemini Flash 3 (prescription analysis, blood test analysis, chatbot)
  - PyMuPDF (fitz) for PDF processing
- **Authentication**: JWT tokens with OTP verification
- **Email**: SMTP for OTP delivery
- **File Storage**: Local file system with static file serving
- **Security**: 
  - Rate limiting (SlowAPI)
  - CORS middleware
  - Trusted host middleware
  - GZip compression

## Project Structure

```
MediScan/
├── Medi-Scan/                    # React Native frontend
│   ├── App.tsx                   # Main application component
│   ├── src/
│   │   ├── screens/
│   │   │   ├── AlarmScreen.tsx   # Medication alarm UI
│   │   │   ├── ChatScreen.tsx    # AI chatbot interface
│   │   │   └── WelcomeScreen.tsx # Onboarding screens
│   │   ├── services/
│   │   │   └── api.ts            # API service layer
│   │   └── styles/
│   │       └── theme.ts          # Color theme
│   ├── assets/                   # Images and fonts
│   ├── package.json
│   └── app.json
│
└── backend/                      # FastAPI backend
    ├── mediscan/
    │   ├── app.py                # Main FastAPI application
    │   ├── common/
    │   │   ├── database.py       # Database configuration
    │   │   ├── models.py         # SQLModel database models
    │   │   └── limiter.py        # Rate limiting
    │   ├── services/
    │   │   ├── auth/             # Authentication & OTP
    │   │   ├── medical/          # Prescription & blood test
    │   │   ├── chat/             # AI chatbot with RAG
    │   │   └── user/             # User management
    │   └── routers/              # Legacy routers
    ├── uploads/                  # User-uploaded files
    ├── static/                   # Processed images
    ├── requirements.txt
    └── .env                      # Environment variables
```

## Setup Instructions

### Prerequisites
- Node.js 18+ and npm
- Python 3.10+
- PostgreSQL 14+
- Google Gemini API key
- SMTP email credentials (for OTP)

### Backend Setup

1. **Clone the repository**
   ```bash
   git clone https://github.com/CoastalsevenKnowledgebase/MediscanHealth.git
   cd MediscanHealth/backend
   ```

2. **Create virtual environment**
   ```bash
   python -m venv .venv
   # Windows
   .venv\Scripts\activate
   # Linux/Mac
   source .venv/bin/activate
   ```

3. **Install dependencies**
   ```bash
   pip install -r requirements.txt
   ```

4. **Configure environment variables**
   Create a `.env` file in the `backend` directory:
   ```env
   DATABASE_URL=postgresql://user:password@localhost:5432/mediscan
   GEMINI_API_KEY=your_gemini_api_key
   SECRET_KEY=your_secret_key_for_jwt
   ALGORITHM=HS256
   ACCESS_TOKEN_EXPIRE_MINUTES=30
   REFRESH_TOKEN_EXPIRE_DAYS=7
   EMAIL_ADDRESS=your_email@gmail.com
   EMAIL_PASSWORD=your_app_password
   ```

5. **Run database migrations** (if needed)
   ```bash
   python migrate_db.py
   ```

6. **Start the server**
   ```bash
   uvicorn mediscan.app:app --host 0.0.0.0 --port 8000 --reload
   ```

### Frontend Setup

1. **Navigate to frontend directory**
   ```bash
   cd ../Medi-Scan
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Configure API endpoint**
   Update `src/services/api.ts`:
   ```typescript
   const LAN_IP = 'YOUR_COMPUTER_IP';  // e.g., '192.168.1.10'
   ```

4. **Start Expo**
   ```bash
   npx expo start
   ```

5. **Run on device**
   - Scan QR code with Expo Go app (Android/iOS)
   - Or press `a` for Android emulator
   - Or press `i` for iOS simulator

## API Endpoints

### Authentication
- `POST /auth/request-otp` - Request OTP for login
- `POST /auth/verify-otp` - Verify OTP and get JWT tokens
- `POST /auth/refresh` - Refresh access token
- `POST /auth/notify-emergency` - Send emergency alert email

### User Management
- `GET /users/{email}` - Get user profile
- `PUT /users/{email}` - Update user profile
- `DELETE /users/{email}` - Delete user account
- `POST /users/{email}/profile-image` - Upload profile picture
- `GET /users/{email}/medical-history` - Get all medical records

### Medical Services
- `POST /scan/prescription/analyze` - Analyze prescription image
- `POST /scan/prescription/confirm` - Save prescription to database
- `POST /scan/prescription/discard` - Delete temporary prescription
- `POST /scan/blood-test` - Analyze blood test report
- `POST /users/{email}/medicines` - Add manual medicine entry

### Medicine Management
- `GET /medicines/{id}` - Get medicine details
- `PUT /medicines/{id}` - Update medicine
- `DELETE /medicines/{id}` - Delete medicine
- `POST /medicines/{id}/take` - Mark dose as taken

### Document Management
- `DELETE /documents/{id}` - Delete medical document
- `POST /documents/{id}/dismiss` - Dismiss prescription card

### Chat
- `POST /chat` - Send message to AI chatbot (with RAG)

## Database Schema

### Key Models
- **User**: User profiles with email, name, emergency contacts
- **Document**: Medical documents (prescriptions, blood tests)
- **Medicine**: Medicine entries with dosage, frequency, duration
- **MedicineFrequency**: Reminder times for medicines
- **TestReport**: Blood test reports with results
- **TestResult**: Individual test parameters (Hemoglobin, WBC, etc.)
- **PatientInfo**: Patient details from prescriptions

## Features in Detail

### Smart Reminder Parsing
The app automatically interprets frequency patterns:
- `1-0-1` → 9:00 AM, 9:00 PM
- `1-1-1` → 9:00 AM, 1:00 PM, 9:00 PM
- `0-1-0` → 1:00 PM
- `1-0-0` → 9:00 AM
- `0-0-1` → 9:00 PM

### RAG (Retrieval-Augmented Generation)
The chatbot uses a simple database-driven RAG approach:
1. Retrieves user's medical history from PostgreSQL
2. Builds context string with blood tests, prescriptions, medicines
3. Injects context into Gemini system prompt
4. Generates personalized responses

### Background Processing
- Prescription analysis can be minimized and run in background
- Blood test analysis supports background processing
- Notifications work even when app is closed

## Security Features
- JWT-based authentication with refresh tokens
- OTP verification via email
- Rate limiting (10 requests per minute per IP)
- CORS protection
- Trusted host middleware
- Password hashing (if implemented)

## Known Limitations
- RAG system retrieves all documents (no semantic search)
- No vector embeddings for similarity matching
- Chat history expires after 24 hours
- Background processing limited to prescription/blood test analysis

## Future Improvements
- Vector-based semantic search for RAG
- Redis caching for medical context
- Query-based document filtering
- Hybrid search (keyword + semantic)
- Push notifications for reminders
- Multi-language support
- Telemedicine integration

## Contributing
Contributions are welcome! Please follow these steps:
1. Fork the repository
2. Create a feature branch (`git checkout -b feature/AmazingFeature`)
3. Commit your changes (`git commit -m 'Add some AmazingFeature'`)
4. Push to the branch (`git push origin feature/AmazingFeature`)
5. Open a Pull Request

## License
This project is proprietary software owned by Coastalseven Knowledgebase.

## Contact
- **Organization**: Coastalseven Knowledgebase
- **Repository**: https://github.com/CoastalsevenKnowledgebase/MediscanHealth

## Acknowledgments
- Google Gemini AI for prescription and blood test analysis
- Expo team for the excellent React Native framework
- FastAPI for the high-performance backend framework
