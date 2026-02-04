from sqlmodel import SQLModel, create_engine, Session
from .models import * # Import models to register them with metadata
from pathlib import Path

# Get the directory where this file (database.py) is located: .../backend/mediscan
current_dir = Path(__file__).parent
# Go up one level to the project root: .../backend
project_root = current_dir.parent

sqlite_file_name = "mediscandb_v2.db"
# Use the absolute path to the database file in the root directory
sqlite_url = f"sqlite:///{project_root / sqlite_file_name}"

connect_args = {"check_same_thread": False}
engine = create_engine(sqlite_url, connect_args=connect_args)

def create_db_and_tables():
    SQLModel.metadata.create_all(engine)

def get_session():
    with Session(engine) as session:
        yield session
