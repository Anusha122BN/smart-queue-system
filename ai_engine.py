import random
import math
from datetime import datetime, timedelta

class AIEngine:
    def __init__(self):
        # Simulated loading of ML models
        pass

    def calculate_priority(self, age, emergency_level, distance, emotional_state):
        score = 0.0
        # Emergency (1 to 5) - weight: 10
        score += emergency_level * 10
        # Age
        if age > 65: score += 5
        elif age < 5: score += 5
        # Distance (farther = higher priority to avoid turning away rural users)
        score += min(distance * 0.5, 10) 
        # Emotional state (1 to 5) - weight: 2
        score += emotional_state * 2
        return score

    def predict_waiting_time(self, current_queue_size, avg_consultation_time):
        """AI Simulation Engine: Predicts exact waiting time"""
        base_wait = current_queue_size * avg_consultation_time
        variation = random.uniform(0.9, 1.1)
        return int(base_wait * variation)

    def suggest_alternative_doctor(self, doctors_in_dept):
        """Doctor Load Balancing System: Returns doctor with shortest wait time"""
        if not doctors_in_dept: return None, 0
            
        best_doc = None
        min_wait = float('inf')
        
        for doc in doctors_in_dept:
            q_size = len([q for q in doc.queues if q.status == 'Waiting'])
            wait = self.predict_waiting_time(q_size, doc.average_consultation_time)
            if wait < min_wait:
                min_wait = wait
                best_doc = doc
                
        return best_doc, min_wait

    def predict_departure_time(self, wait_time_mins, travel_time_mins):
        """Predictive Arrival Intelligence: Time to leave home"""
        leave_in = wait_time_mins - travel_time_mins
        return max(leave_in, 0)

    def haversine_distance(self, lat1, lon1, lat2, lon2):
        """Calculate distance between two points in km"""
        if None in (lat1, lon1, lat2, lon2):
            return 10.0 # Default fallback distance
        R = 6371 # Earth radius
        dlat = math.radians(lat2 - lat1)
        dlon = math.radians(lon2 - lon1)
        a = math.sin(dlat/2) * math.sin(dlat/2) + \
            math.cos(math.radians(lat1)) * math.cos(math.radians(lat2)) * \
            math.sin(dlon/2) * math.sin(dlon/2)
        c = 2 * math.atan2(math.sqrt(a), math.sqrt(1-a))
        return R * c

    def process_chat_query(self, user_msg, conn, user_lat=40.7, user_lng=-74.0):
        """
        Intelligent Healthcare Chatbot NLP Heuristics
        """
        msg = user_msg.lower()
        
        if any(word in msg for word in ["hi", "hello", "hey"]):
            return {"type": "text", "text": "Hello! I am your Smart Healthcare Assistant. I can help you find the nearest hospital, the fastest available doctor, or check queue times."}
            
        if "nearest" in msg and "hospital" in msg:
            # Find nearest hospital
            hospitals = conn.execute("SELECT * FROM hospital").fetchall()
            hospitals_with_dist = []
            for h in hospitals:
                d = self.haversine_distance(user_lat, user_lng, h['lat'], h['lng'])
                hospitals_with_dist.append((h, d))
                
            hospitals_with_dist.sort(key=lambda x: x[1])
            best = hospitals_with_dist[0]
            return {
                "type": "hospital_card",
                "text": f"The nearest hospital is {best[0]['name']}, which is {best[1]:.1f}km away.",
                "hospital_id": best[0]['id'],
                "hospital_name": best[0]['name'],
                "distance": f"{best[1]:.1f}km"
            }
            
        if "fastest" in msg or "free" in msg:
            # Find fastest doctor (shortest queue across all)
            docs = conn.execute("SELECT * FROM doctor").fetchall()
            best_doc = None
            min_wait = float('inf')
            best_hosp_name = ""
            
            for doc in docs:
                count = conn.execute('SELECT COUNT(*) FROM patient_queue WHERE doctor_id = ? AND status = "Waiting"', (doc['id'],)).fetchone()[0]
                wait = self.predict_waiting_time(count, doc['average_consultation_time'])
                if wait < min_wait:
                    min_wait = wait
                    best_doc = doc
                    
            if best_doc:
                dept = conn.execute("SELECT * FROM department WHERE id=?", (best_doc['department_id'],)).fetchone()
                hosp = conn.execute("SELECT * FROM hospital WHERE id=?", (dept['hospital_id'],)).fetchone()
                return {
                    "type": "doctor_card",
                    "text": f"The fastest available doctor right now is {best_doc['name']} at {hosp['name']} with an estimated wait of {min_wait} minutes.",
                    "doctor_id": best_doc['id'],
                    "hospital_id": hosp['id'],
                    "wait": min_wait
                }
                
        return {"type": "text", "text": "I can help you find the 'nearest hospital' or the 'fastest doctor'. What would you like to know?"}
