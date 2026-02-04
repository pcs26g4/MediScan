import os
from sqlalchemy import text
from mediscan.common.database import engine

def migrate():
    print("Starting migration...")
    with engine.connect() as connection:
        # Add frequency column
        try:
            print("Adding frequency column...")
            connection.execute(text("ALTER TABLE medicine ADD COLUMN IF NOT EXISTS frequency VARCHAR"))
            print("frequency column added.")
        except Exception as e:
            print(f"Error adding frequency: {e}")

        # Add instructions column
        try:
            print("Adding instructions column...")
            connection.execute(text("ALTER TABLE medicine ADD COLUMN IF NOT EXISTS instructions VARCHAR"))
            print("instructions column added.")
        except Exception as e:
            print(f"Error adding instructions: {e}")
        
        connection.commit()
    print("Migration complete.")

if __name__ == "__main__":
    migrate()
