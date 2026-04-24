import sqlite3
import os
from datetime import datetime

DB_PATH = os.path.join(os.path.abspath(os.path.dirname(__file__)), 'hospital.db')

def get_db():
    conn = sqlite3.connect(DB_PATH, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    return conn

def init_db():
    conn = get_db()
    cursor = conn.cursor()
    
    # 1. users
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS user (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT UNIQUE NOT NULL,
            password_hash TEXT NOT NULL,
            role TEXT DEFAULT 'patient',
            name TEXT,
            phone TEXT
        )
    ''')
    
    # 2. hospitals
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS hospital (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            address TEXT,
            lat REAL,
            lng REAL,
            base_distance_factor INTEGER DEFAULT 5
        )
    ''')
    
    # 3. departments
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS department (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            hospital_id INTEGER NOT NULL,
            name TEXT NOT NULL,
            FOREIGN KEY (hospital_id) REFERENCES hospital(id)
        )
    ''')
    
    # 4. doctors
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS doctor (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            department_id INTEGER NOT NULL,
            average_consultation_time INTEGER DEFAULT 15,
            is_available BOOLEAN DEFAULT 1,
            FOREIGN KEY (department_id) REFERENCES department(id)
        )
    ''')
    
    # 5. patient_queue
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS patient_queue (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            doctor_id INTEGER NOT NULL,
            user_id INTEGER NOT NULL,
            patient_name TEXT NOT NULL,
            age INTEGER DEFAULT 30,
            emergency_level INTEGER DEFAULT 1,
            distance INTEGER DEFAULT 5,
            emotional_state INTEGER DEFAULT 1,
            priority_score REAL DEFAULT 0.0,
            status TEXT DEFAULT 'Waiting',
            join_time TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            expected_time TIMESTAMP,
            token_number TEXT,
            FOREIGN KEY (doctor_id) REFERENCES doctor(id),
            FOREIGN KEY (user_id) REFERENCES user(id)
        )
    ''')
    
    # 6. sync log
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS sync_log (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            device_id TEXT NOT NULL,
            action TEXT NOT NULL,
            data_payload TEXT NOT NULL,
            timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            synced BOOLEAN DEFAULT 0
        )
    ''')
    
    # Check if empty
    cursor.execute('SELECT COUNT(*) FROM hospital')
    if cursor.fetchone()[0] == 0:
        # Seed Data
        cursor.execute("INSERT INTO hospital (name, address, lat, lng, base_distance_factor) VALUES ('City Central Hospital', 'Downtown', 40.7128, -74.0060, 2)")
        cursor.execute("INSERT INTO hospital (name, address, lat, lng, base_distance_factor) VALUES ('Rural Care Clinic', 'Outskirts', 40.8500, -73.8660, 15)")
        
        h_ids = {row['name']: row['id'] for row in cursor.execute("SELECT id, name FROM hospital").fetchall()}
        
        # Departments City Central
        cursor.executemany("INSERT INTO department (hospital_id, name) VALUES (?, ?)", [
            (h_ids['City Central Hospital'], 'Cardiology'),
            (h_ids['City Central Hospital'], 'Dermatology'),
            (h_ids['City Central Hospital'], 'General Medicine')
        ])
        
        # Departments Rural Care
        cursor.executemany("INSERT INTO department (hospital_id, name) VALUES (?, ?)", [
            (h_ids['Rural Care Clinic'], 'General Medicine'),
            (h_ids['Rural Care Clinic'], 'Pediatrics')
        ])
        
        dept_rows = cursor.execute("SELECT id, name, hospital_id FROM department").fetchall()
        def get_dept(h_id, name):
            for d in dept_rows:
                if d['hospital_id'] == h_id and d['name'] == name: return d['id']
            return None
            
        docs = [
            # City Central Doctors
            ("Dr. Smith (City)", get_dept(h_ids['City Central Hospital'], 'Cardiology'), 20),
            ("Dr. Adams (City)", get_dept(h_ids['City Central Hospital'], 'Cardiology'), 15),
            ("Dr. Lee (City)", get_dept(h_ids['City Central Hospital'], 'Dermatology'), 10),
            ("Dr. Patel (City)", get_dept(h_ids['City Central Hospital'], 'General Medicine'), 15),
            # Rural Care Doctors
            ("Dr. Jonas (Rural)", get_dept(h_ids['Rural Care Clinic'], 'General Medicine'), 25),
            ("Dr. Mary (Rural)", get_dept(h_ids['Rural Care Clinic'], 'Pediatrics'), 15)
        ]
        
        cursor.executemany("INSERT INTO doctor (name, department_id, average_consultation_time) VALUES (?, ?, ?)", docs)
        
    conn.commit()
    conn.close()

def dict_from_row(row):
    return dict(row)

if __name__ == '__main__':
    # When run directly, initialize database.
    init_db()
    print("Database initialized successfully.")
