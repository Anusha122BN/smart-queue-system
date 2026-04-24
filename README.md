# Smart Hospital Queue & Patient Flow Optimization System

An advanced, full-stack, AI-powered hospital queue and patient flow management platform designed for both urban and rural environments. This system shifts from traditional "first-come, first-serve" models to an intelligent, predictive, and equitable flow system.

## 🚀 Unique & Innovative Features

1. **Predictive Arrival Intelligence**: Calculates precisely when a patient should leave their home to reach the clinic just-in-time, factoring in live queue wait estimates vs. travel time to avoid waiting room congestion.
2. **Adaptive Queue Reordering (Ethical AI)**: Uses algorithmic triage (Age, Emergency Level, Travel Distance, Emotional State) to ethically and transparently reorder the queue. Rural patients traveling far distances gain minor priority adjustments to prevent late-day turnaways.
3. **Doctor Load Balancing**: Automatically detects severely congested queues and suggests alternative doctors with shorter wait times dynamically during the booking process to ensure optimal hospital load distribution.
4. **AI Queue Simulation & Smart Dashboard**: The administrative panel aggregates patient loads across departments and generates live recommendations (e.g., opening backup counters during simulated queue surges).
5. **Offline-First Rural Architecture**: Built to function in areas with poor internet connectivity. Utilizes `localStorage` caching to serve department/doctor data offline and queue bookings locally. Silent background synchronization automatically registers offline patients once connection is restored.
6. **Gamified Visual Tracking**: A modern, glassmorphic UI replaces static interfaces with fluid progress bars, updating real-time queue position and waiting status to reduce patient anxiety.
7. **Voice-Based Booking (Mock Integration)**: Demonstrates support for low-literacy rural demographics using simple voice commands (e.g., "Book cardiology").

## 🛠️ Technical Stack

- **Backend Framework**: Python (Flask)
- **Database**: SQLite (SQLAlchemy ORM)
- **Predictive Engine**: Custom lightweight heuristics (simulated ML/Scikit-learn patterns suitable for immediate local deployment)
- **Frontend**: Vanilla Javascript, HTML5, CSS3 with a fully responsive mobile-first SPA (Single Page Application) approach.

## 📁 Project Structure

```
smart-queue-system/
├── app.py                 # Main Flask Application & REST APIs
├── database.py            # SQLite Schema Models (Departments, Doctors, Patients)
├── ai_engine.py           # Core Logic for Wait Prediction, Priority & Load Balancing
├── requirements.txt       # Python dependencies
├── static/
│   ├── css/style.css      # Glassmorphism design and responsive layout
│   └── js/app.js          # SPA Frontend logic, Polling, Offline Queue functionality
└── templates/
    └── index.html         # Base HTML UI Document
```

## ⚙️ Installation & Setup

1. **Clone or Download the Repository:**
   Navigate into the project directory:
   ```bash
   cd smart-queue-system
   ```

2. **Create a Virtual Environment:**
   ```bash
   python -m venv venv
   ```

3. **Activate the Virtual Environment:**
   - **Windows:**
     ```bash
     .\venv\Scripts\activate
     ```
   - **Mac/Linux:**
     ```bash
     source venv/bin/activate
     ```

4. **Install Dependencies:**
   ```bash
   pip install -r requirements.txt
   ```

5. **Run the Application:**
   ```bash
   python app.py
   ```
   The database (`hospital.db`) along with sample dummy data will automatically initialize upon the first run. The development server will start on port `5000`.

6. **Access the Application:**
   Open your browser and navigate to:
   ```
   http://localhost:5000
   ```

## 🧪 How to Test Features

- **Load Balancing**: Book multiple patients with the same doctor to build up wait time > 30 mins over their peer. On the next booking, the AI Engine will step in and re-route the patient to a faster doctor.
- **Priority Override**: Book a new patient specifying "Emergency Level 5". Check the tracking portal to see them automatically jump ahead in the live queue.
- **Offline Flow**: Disconnect your machine's Wi-Fi (or use the Chrome DevTools Network Tab -> Offline). Refresh the site, navigate the cached doctors, and submit a booking. Upon reconnecting, the background syncer will push the queued item to the server.
