import os
import uuid
import json
from datetime import datetime
from flask import Flask, jsonify, request, render_template, session
from werkzeug.security import generate_password_hash, check_password_hash
from database import init_db, get_db
from ai_engine import AIEngine

app = Flask(__name__)
app.config['JSON_SORT_KEYS'] = False
app.secret_key = 'smart_health_secret'

init_db()
ai_engine = AIEngine()

@app.route('/')
def index():
    return render_template('index.html')

# --- AUTH API ---

@app.route('/api/auth/register', methods=['POST'])
def register():
    data = request.json
    username = data.get('username')
    password = data.get('password')
    name = data.get('name')
    phone = data.get('phone')
    
    if not username or not password:
        return jsonify({"error": "Missing credentials"}), 400
        
    conn = get_db()
    try:
        conn.execute("INSERT INTO user (username, password_hash, name, phone) VALUES (?, ?, ?, ?)",
                     (username, generate_password_hash(password), name, phone))
        conn.commit()
        user_id = conn.execute("SELECT last_insert_rowid()").fetchone()[0]
        session['user_id'] = user_id
        session['username'] = username
        res = {"success": True, "user_id": user_id, "username": username}
    except Exception as e:
        res = {"success": False, "error": str(e)}
    finally:
        conn.close()
    return jsonify(res)

@app.route('/api/auth/login', methods=['POST'])
def login():
    data = request.json
    username = data.get('username')
    password = data.get('password')
    
    conn = get_db()
    user = conn.execute("SELECT * FROM user WHERE username = ?", (username,)).fetchone()
    conn.close()
    
    if user and check_password_hash(user['password_hash'], password):
        session['user_id'] = user['id']
        session['username'] = user['username']
        return jsonify({"success": True, "user_id": user['id'], "username": user['username']})
    
    return jsonify({"success": False, "error": "Invalid credentials"}), 401

@app.route('/api/auth/me')
def me():
    if 'user_id' in session:
        conn = get_db()
        user = conn.execute("SELECT id, username, name, phone, role FROM user WHERE id = ?", (session['user_id'],)).fetchone()
        conn.close()
        return jsonify({"logged_in": True, "user": dict(user) if user else None})
    return jsonify({"logged_in": False})

@app.route('/api/auth/logout', methods=['POST'])
def logout():
    session.clear()
    return jsonify({"success": True})

# --- DATA API ---

@app.route('/api/init')
def api_init():
    conn = get_db()
    hosps = conn.execute('SELECT * FROM hospital').fetchall()
    depts = conn.execute('SELECT * FROM department').fetchall()
    docs = conn.execute('SELECT * FROM doctor').fetchall()
    conn.close()
    return jsonify({
        "hospitals": [dict(h) for h in hosps],
        "departments": [dict(d) for d in depts],
        "doctors": [dict(d) for d in docs]
    })

@app.route('/api/hospitals')
def api_hospitals():
    conn = get_db()
    hosps = conn.execute('SELECT * FROM hospital').fetchall()
    conn.close()
    return jsonify([dict(h) for h in hosps])

@app.route('/api/departments')
def api_departments():
    hosp_id = request.args.get('hospital_id')
    conn = get_db()
    if hosp_id:
        depts = conn.execute('SELECT * FROM department WHERE hospital_id = ?', (hosp_id,)).fetchall()
    else:
        depts = conn.execute('SELECT * FROM department').fetchall()
    conn.close()
    return jsonify([dict(d) for d in depts])

@app.route('/api/doctors')
def api_doctors():
    dept_id = request.args.get('department_id')
    conn = get_db()
    if dept_id:
        docs = conn.execute('SELECT d.*, dept.name as department_name FROM doctor d JOIN department dept ON d.department_id = dept.id WHERE d.department_id = ?', (dept_id,)).fetchall()
    else:
        docs = conn.execute('SELECT d.*, dept.name as department_name FROM doctor d JOIN department dept ON d.department_id = dept.id').fetchall()

    res = []
    for doc in docs:
        queue_count = conn.execute('SELECT COUNT(*) FROM patient_queue WHERE doctor_id = ? AND status = "Waiting"', (doc['id'],)).fetchone()[0]
        wait_time = ai_engine.predict_waiting_time(queue_count, doc['average_consultation_time'])
        d_dict = dict(doc)
        d_dict['wait_time_mins'] = wait_time
        d_dict['queue_size'] = queue_count
        res.append(d_dict)
        
    conn.close()
    return jsonify(res)

# --- CHATBOT API ---
@app.route('/api/chat', methods=['POST'])
def api_chat():
    data = request.json
    msg = data.get('message', '')
    lat = data.get('lat', 40.7128)
    lng = data.get('lng', -74.0060)
    
    conn = get_db()
    response = ai_engine.process_chat_query(msg, conn, lat, lng)
    conn.close()
    
    return jsonify(response)

# --- BOOKING API ---
@app.route('/api/book', methods=['POST'])
def api_book():
    data = request.json
    conn = get_db()
    cursor = conn.cursor()
    
    user_id = session.get('user_id')
    if not user_id:
        guest = cursor.execute("SELECT id FROM user WHERE username='guest'").fetchone()
        if guest: user_id = guest['id']
        else:
            cursor.execute("INSERT INTO user (username, password_hash, role, name, phone) VALUES (?, ?, 'patient', 'Guest', '0000')", ('guest_'+str(uuid.uuid4())[:4], 'none'))
            user_id = cursor.lastrowid
            
    doctor_id = data.get('doctor_id')
    patient_name = data.get('name', 'Anonymous')
    age = int(data.get('age', 30))
    emergency_level = int(data.get('emergency_level', 1))
    distance = int(data.get('distance', 5))
    emotional_state = int(data.get('emotional_state', 1))
    
    doctor = cursor.execute("SELECT * FROM doctor WHERE id = ?", (doctor_id,)).fetchone()
    if not doctor:
        conn.close()
        return jsonify({"error": "Doctor not found"}), 404

    priority = ai_engine.calculate_priority(age, emergency_level, distance, emotional_state)
    token = str(uuid.uuid4())[:8].upper()
    
    cursor.execute('''
        INSERT INTO patient_queue 
        (doctor_id, user_id, patient_name, age, emergency_level, distance, emotional_state, priority_score, token_number)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    ''', (doctor['id'], user_id, patient_name, age, emergency_level, distance, emotional_state, priority, token))
    queue_id = cursor.lastrowid
    conn.commit()
    
    waiting_queue = cursor.execute('SELECT id FROM patient_queue WHERE doctor_id = ? AND status = "Waiting" ORDER BY priority_score DESC, join_time ASC', (doctor['id'],)).fetchall()
    position = [idx for idx, item in enumerate(waiting_queue) if item['id'] == queue_id][0]
        
    final_wait = ai_engine.predict_waiting_time(position, doctor['average_consultation_time'])
    leave_in = ai_engine.predict_departure_time(final_wait, data.get('travel_time', 20))
    
    conn.close()
    
    return jsonify({
        "success": True,
        "token": token,
        "queue_id": queue_id,
        "doctor_name": doctor['name'],
        "wait_minutes": final_wait,
        "position": position + 1,
        "leave_in_minutes": leave_in,
        "priority_score": priority
    })

@app.route('/api/queue/<int:queue_id>')
def api_queue_status(queue_id):
    conn = get_db()
    pq = conn.execute("SELECT * FROM patient_queue WHERE id = ?", (queue_id,)).fetchone()
    if not pq:
        conn.close()
        return jsonify({"error": "Queue not found"}), 404
        
    doc = conn.execute("SELECT * FROM doctor WHERE id = ?", (pq['doctor_id'],)).fetchone()
    
    waiting_queue = conn.execute('SELECT id FROM patient_queue WHERE doctor_id = ? AND status = "Waiting" ORDER BY priority_score DESC, join_time ASC', (doc['id'],)).fetchall()
        
    position = next((idx for idx, item in enumerate(waiting_queue) if item['id'] == queue_id), 0)
    final_wait = ai_engine.predict_waiting_time(position, doc['average_consultation_time'])
    conn.close()
    
    return jsonify({
        "token": pq['token_number'],
        "status": pq['status'],
        "doctor": doc['name'],
        "position": position + 1 if pq['status'] == 'Waiting' else '-',
        "wait_minutes": final_wait if pq['status'] == 'Waiting' else 0,
    })

@app.route('/api/dashboard')
def api_dashboard():
    conn = get_db()
    docs = conn.execute('SELECT d.*, dept.name as dept_name FROM doctor d JOIN department dept ON d.department_id = dept.id').fetchall()
    doc_stats = []
    total_waiting = 0
    
    for doc in docs:
        count = conn.execute('SELECT COUNT(*) FROM patient_queue WHERE doctor_id = ? AND status = "Waiting"', (doc['id'],)).fetchone()[0]
        total_waiting += count
        wait_time = ai_engine.predict_waiting_time(count, doc['average_consultation_time'])
        doc_stats.append({
            "name": doc['name'],
            "department": doc['dept_name'],
            "queue_size": count,
            "est_wait": wait_time,
            "overcrowded": wait_time > 60
        })
        
    conn.close()
    return jsonify({
        "total_waiting": total_waiting,
        "doctor_stats": doc_stats,
        "ai_recommendation": "Flow is optimal." if not [d for d in doc_stats if d['overcrowded']] else "High congestion detected!"
    })

@app.route('/api/serve/<int:queue_id>', methods=['POST'])
def api_serve_next(queue_id):
    conn = get_db()
    conn.execute("UPDATE patient_queue SET status = 'Completed' WHERE id = ?", (queue_id,))
    conn.commit()
    conn.close()
    return jsonify({"success": True})

if __name__ == '__main__':
    app.run(debug=True, port=5000, host='0.0.0.0')
