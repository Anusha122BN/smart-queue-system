const API_BASE = '/api';
let appState = {
    user: null, // If set, user is logged in
    hospitals: [],
    departments: [],
    doctors: [],
    currentView: 'auth', // auth, hospitals, home (depts), doctors, booking, tracking, dashboard
    selectedHosp: null,
    selectedDept: null,
    selectedDoctor: null,
    trackingQueueId: null,
    offlineMode: !navigator.onLine,
    userLocation: {lat: 40.7128, lng: -74.0060} // Default mock location
};

const appDiv = document.getElementById('app');

async function initApp() {
    window.addEventListener('online', () => { appState.offlineMode = false; syncOfflineData(); render(); });
    window.addEventListener('offline', () => { appState.offlineMode = true; render(); });

    appState.trackingQueueId = localStorage.getItem('smart_q_id');

    try {
        // Check Auth
        const authRes = await fetch(`${API_BASE}/auth/me`);
        const authData = await authRes.json();
        if(authData.logged_in) {
            appState.user = authData.user;
        }

        // Fetch Initial Data
        const res = await fetch(`${API_BASE}/init`);
        const data = await res.json();
        appState.hospitals = data.hospitals || [];
        appState.departments = data.departments || [];
        appState.doctors = data.doctors || [];

        localStorage.setItem('smart_q_hosps', JSON.stringify(appState.hospitals));
        localStorage.setItem('smart_q_depts', JSON.stringify(appState.departments));
        localStorage.setItem('smart_q_docs', JSON.stringify(appState.doctors));
        
        // Mock geolocation for location-aware suggestions
        if(navigator.geolocation) {
            navigator.geolocation.getCurrentPosition(pos => {
                appState.userLocation = {lat: pos.coords.latitude, lng: pos.coords.longitude};
            }, () => console.warn("Using default location"));
        }
        
    } catch(e) {
        appState.offlineMode = true;
        appState.hospitals = JSON.parse(localStorage.getItem('smart_q_hosps') || '[]');
        appState.departments = JSON.parse(localStorage.getItem('smart_q_depts') || '[]');
        appState.doctors = JSON.parse(localStorage.getItem('smart_q_docs') || '[]');
    }

    if(!appState.user && !appState.offlineMode) {
        navigate('auth');
    } else if(appState.trackingQueueId) {
        navigate('tracking');
    } else {
        navigate('hospitals');
    }
}

async function syncOfflineData() {
    // ... offline sync ...
}

function navigate(view, params = {}) {
    appState.currentView = view;
    Object.assign(appState, params);
    render();
}

function render() {
    let header = `
        <header>
            <div class="title" onclick="appState.user ? navigate('hospitals') : navigate('auth')">Smart Health</div>
            <div style="display:flex; gap:10px; align-items:center;">
                ${appState.offlineMode ? '<span class="wait-time wait-med"><i class="material-icons-round" style="font-size:16px;">wifi_off</i> Offline</span>' : ''}
                ${appState.user ? `<span style="font-size:0.9rem; font-weight:600; cursor:pointer;" onclick="logout()">Logout</span>` : ''}
                <i class="material-icons-round" style="cursor:pointer;" onclick="navigate('dashboard')">dashboard</i>
            </div>
        </header>
    `;

    let content = '';
    switch(appState.currentView) {
        case 'auth': content = renderAuth(); break;
        case 'hospitals': content = renderHospitals(); break;
        case 'home': content = renderHome(); break;
        case 'doctors': content = renderDoctors(); break;
        case 'booking': content = renderBooking(); break;
        case 'tracking': content = renderTracking(); break;
        case 'dashboard': content = renderDashboard(); break;
    }

    appDiv.innerHTML = header + content;
    
    if(appState.currentView === 'tracking') startPolling();
    else stopPolling();
    
    // Auto scroll bottom when returning to tracking etc is not needed
}

// --- Auth Views ---
function renderAuth() {
    return `
        <div class="fade-in slide-up" style="max-width:400px; margin: 0 auto; width:100%;">
            <div class="card text-center mb-4">
                <i class="material-icons-round" style="font-size:48px; color:var(--primary)">health_and_safety</i>
                <h2 class="mt-4 mb-4">Welcome to Smart Health</h2>
                <p class="text-muted mb-4">Login to book appointments and chat with our Smart Assistant.</p>
                
                <form id="authForm" onsubmit="handleAuth(event)">
                    <div class="input-group">
                        <input type="text" id="username" placeholder="Username" required>
                    </div>
                    <div class="input-group">
                        <input type="password" id="password" placeholder="Password" required>
                    </div>
                    <button type="submit" class="btn">Login</button>
                    <button type="button" class="btn btn-outline mt-4" onclick="handleRegister()">Register</button>
                </form>
            </div>
        </div>
    `;
}

async function handleAuth(e) {
    e.preventDefault();
    const u = document.getElementById('username').value;
    const p = document.getElementById('password').value;
    
    try {
        const res = await fetch(`${API_BASE}/auth/login`, {
            method: 'POST',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify({username: u, password: p})
        });
        const d = await res.json();
        if(d.success) {
            appState.user = {id: d.user_id, username: d.username};
            navigate('hospitals');
        } else {
            alert(d.error || 'Login failed');
        }
    } catch(err) { alert('Error logging in'); }
}

async function handleRegister() {
    const u = document.getElementById('username').value;
    const p = document.getElementById('password').value;
    if(!u || !p) return alert("Please enter username and password to register.");
    
    try {
        const res = await fetch(`${API_BASE}/auth/register`, {
            method: 'POST',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify({username: u, password: p, name: u, phone: "000"})
        });
        const d = await res.json();
        if(d.success) {
            appState.user = {id: d.user_id, username: d.username};
            navigate('hospitals');
        } else alert(d.error);
    } catch(e) {}
}

async function logout() {
    await fetch(`${API_BASE}/auth/logout`, {method:'POST'});
    appState.user = null;
    navigate('auth');
}

// --- Content Views ---
function renderHospitals() {
    return `
        <div class="fade-in">
            <h2 class="mb-4">Select Hospital</h2>
            <div class="list">
                ${appState.hospitals.map(h => `
                    <div class="card department-card" onclick="navigate('home', {selectedHosp: ${h.id}})">
                        <div style="width:40px; height:40px; border-radius:10px; background:linear-gradient(135deg, var(--primary), var(--secondary)); display:flex; align-items:center; justify-content:center; color:white;">
                            <i class="material-icons-round">local_hospital</i>
                        </div>
                        <div style="flex:1">
                            <h3>${h.name}</h3>
                            <p class="text-muted" style="font-size:0.8rem">${h.address}</p>
                        </div>
                        <i class="material-icons-round" style="color:var(--text-muted)">chevron_right</i>
                    </div>
                `).join('')}
            </div>
            
            <div class="alert-card mt-4" style="background: rgba(16,185,129,0.1); border-color:rgba(16,185,129,0.3)">
                <i class="material-icons-round alert-icon">assistant</i>
                <div>
                    <strong>Pro Tip!</strong><br>
                    <span style="font-size:0.9rem">Not sure which hospital to pick? Try asking the AI Assistant using the chat button below!</span>
                </div>
            </div>
        </div>
    `;
}

function renderHome() {
    const hosp = appState.hospitals.find(h => h.id === appState.selectedHosp);
    const depts = appState.departments.filter(d => d.hospital_id === appState.selectedHosp);
    
    return `
        <div class="fade-in">
            <p class="text-muted mb-4" style="cursor:pointer;" onclick="navigate('hospitals')"><i class="material-icons-round" style="font-size:14px; vertical-align:middle;">arrow_back</i> ${hosp.name}</p>
            <h2 class="mb-4">Select Department</h2>
            <div class="list">
                ${depts.map(d => `
                    <div class="card department-card" onclick="navigate('doctors', {selectedDept: ${d.id}})">
                        <div style="width:40px; height:40px; border-radius:10px; background:linear-gradient(135deg, var(--primary), var(--secondary)); display:flex; align-items:center; justify-content:center; color:white;">
                            <i class="material-icons-round">medical_services</i>
                        </div>
                        <h3>${d.name}</h3>
                        <i class="material-icons-round" style="margin-left:auto; color:var(--text-muted)">chevron_right</i>
                    </div>
                `).join('')}
            </div>
        </div>
    `;
}

function renderDoctors() {
    const dept = appState.departments.find(d => d.id === appState.selectedDept);
    
    if(!appState.offlineMode) {
        fetch(`${API_BASE}/doctors?department_id=${dept.id}`)
            .then(r => r.json())
            .then(data => {
                appState.doctors = appState.doctors.map(d => {
                    const fresh = data.find(fd => fd.id === d.id);
                    return fresh || d;
                });
                renderDoctorsList(data, dept);
            });
        return `<div id="docs-container" class="initial-loader"><div class="spinner"></div><p>Calculating AI Wait Times...</p></div>`;
    }
    
    const docs = appState.doctors.filter(d => d.department_id === appState.selectedDept);
    return buildDoctorsHTML(docs, dept);
}

function renderDoctorsList(data, dept) {
    const html = buildDoctorsHTML(data, dept);
    const container = document.getElementById('docs-container');
    if(container) container.outerHTML = html;
}

function buildDoctorsHTML(docs, dept) {
    docs.sort((a,b) => (a.wait_time_mins || 0) - (b.wait_time_mins || 0));
    const bestDoc = docs[0] || {};
    
    return `
        <div id="docs-container" class="fade-in slide-up">
            <h2 class="mb-4">Doctors in ${dept.name}</h2>
            <div class="list">
                ${docs.map(doc => {
                    const wait = doc.wait_time_mins || 0;
                    const waitTagClass = wait < 15 ? 'wait-low' : (wait < 40 ? 'wait-med' : 'wait-high');
                    const isBest = doc.id === bestDoc.id;
                    
                    return `
                    <div class="card" onclick="navigate('booking', {selectedDoctor: ${doc.id}})">
                        ${isBest ? `<div class="tag-best">BEST CHOICE</div>` : ''}
                        <div class="doctor-item mt-4">
                            <div class="doctor-info">
                                <h3>${doc.name}</h3>
                            </div>
                            <div class="wait-time ${waitTagClass}">
                                <i class="material-icons-round" style="font-size:14px">schedule</i>
                                ${wait} min
                            </div>
                        </div>
                    </div>`
                }).join('')}
            </div>
            <button class="btn btn-outline mt-4" style="margin-top:20px" onclick="navigate('home')">Back to Departments</button>
        </div>
    `;
}

function renderBooking() {
    const doc = appState.doctors.find(d => d.id === appState.selectedDoctor);
    return `
        <div class="fade-in slide-up">
            <h2 class="mb-4">Book Appointment</h2>
            <div class="card">
                <p><strong>Doctor:</strong> ${doc.name}</p>
                <form id="bookForm" onsubmit="submitBooking(event)" class="mt-4">
                    <div class="input-group">
                        <label>Patient Name (Optional)</label>
                        <input type="text" id="pName" placeholder="John Doe">
                    </div>
                    
                    <h3 class="mt-4 mb-4" style="font-size:1.1rem; border-bottom:1px solid rgba(156,163,175,0.2); padding-bottom:8px">AI Priority Signals</h3>
                    
                    <div class="input-group">
                        <label>Emergency level (1-5)</label>
                        <select id="pEmerg">
                            <option value="1">1 - Routine checkup</option>
                            <option value="5">5 - Critical Emergency</option>
                        </select>
                    </div>
                    <button type="submit" class="btn mt-4" id="submitBtn">Generate Smart Token</button>
                </form>
            </div>
            <button class="btn btn-outline" style="margin-top:20px" onclick="navigate('doctors')">Back</button>
        </div>
    `;
}

async function submitBooking(e) {
    e.preventDefault();
    const btn = document.getElementById('submitBtn');
    btn.innerHTML = '<div class="spinner" style="width:20px;height:20px;border-width:2px;margin:0 auto"></div>';
    btn.disabled = true;
    
    const payload = {
        name: document.getElementById('pName').value || appState.user?.username || 'Guest',
        doctor_id: appState.selectedDoctor,
        emergency_level: parseInt(document.getElementById('pEmerg').value),
    };
    
    try {
        const res = await fetch(`${API_BASE}/book`, {
            method: 'POST',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify(payload)
        });
        const data = await res.json();
        
        if(data.success) {
            appState.trackingQueueId = data.queue_id;
            localStorage.setItem('smart_q_id', appState.trackingQueueId);
            appState.lastTrackingData = data;
            navigate('tracking');
        } else { alert(data.error); btn.innerHTML='Generate Smart Token'; btn.disabled=false; }
    } catch(err) {
        alert("Booking failed."); btn.innerHTML='Generate Smart Token'; btn.disabled=false;
    }
}

function renderTracking() {
    return `
        <div class="fade-in tracker-container slide-up" id="tracking-container">
            <div class="initial-loader">
                <div class="spinner"></div>
                <p>Loading Live Status...</p>
            </div>
        </div>
        <button class="btn btn-outline mt-4" onclick="cancelQueue()">Leave Queue</button>
    `;
}

let pollInterval;
function startPolling() { fetchTrackingData(); pollInterval = setInterval(fetchTrackingData, 5000); }
function stopPolling() { if(pollInterval) clearInterval(pollInterval); }

async function fetchTrackingData() {
    if(!appState.trackingQueueId) return;
    try {
        const res = await fetch(`${API_BASE}/queue/${appState.trackingQueueId}`);
        const data = await res.json();
        updateTrackingUI(data);
    } catch(e) { }
}

function updateTrackingUI(data) {
    const container = document.getElementById('tracking-container');
    if(!container) return;
    
    const maxWaitMins = 120;
    const wait = data.wait_minutes === '?' ? 0 : data.wait_minutes;
    const progressPct = data.status === 'Completed' ? 100 : Math.max(10, 100 - (wait / maxWaitMins * 100));
    
    let isCompleted = data.status === 'Completed';

    let alertHtml = '';
    const leaveData = appState.lastTrackingData || {};
    let leaveIn = leaveData.leave_in_minutes;
    if(leaveIn !== undefined && !isCompleted) {
        alertHtml += `
            <div class="alert-card slide-up" style="background: rgba(16, 185, 129, 0.1); border-color: rgba(16, 185, 129, 0.5)">
                <i class="material-icons-round" style="color:var(--secondary)">departure_board</i>
                <div>
                    <strong>Predictive Arrival</strong><br>
                    <span style="font-size:0.9rem">${leaveIn <= 0 ? "You should leave for the hospital NOW." : `Leave home in roughly ${leaveIn} minutes to avoid waiting room delays.`}</span>
                </div>
            </div>
        `;
    }

    container.innerHTML = `
        <h2 style="color:var(--text-muted); font-size:1.1rem; text-transform:uppercase; letter-spacing:2px">Your Token</h2>
        <div class="token pulse">${data.token}</div>
        ${alertHtml}
        <div class="card" style="margin-top:20px; text-align:left">
            <h3 style="border-bottom:1px solid rgba(156,163,175,0.2); padding-bottom:10px; margin-bottom:15px">Serving: ${data.doctor}</h3>
            <p style="font-size:0.9rem; color:var(--text-muted); font-weight:600">LIVE PROGRESS</p>
            <div class="progress-bar-bg"><div class="progress-bar-fill" style="width: ${progressPct}%"></div></div>
            <div class="status-grid">
                <div class="stat-box">
                    <div class="stat-val ${wait <= 15 ? 'wait-low text-transparent bg-clip-text' : ''}" style="color: ${wait > 60 ? 'var(--danger)' : 'var(--text-color)'}">${data.wait_minutes}</div>
                    <div class="stat-label">Est. Mins</div>
                </div>
                <div class="stat-box">
                    <div class="stat-val">${data.position}</div>
                    <div class="stat-label">Pos. Ahead</div>
                </div>
            </div>
            <div class="mt-4 flex-between">
                <span style="font-weight:600">Status:</span>
                <span class="wait-time ${isCompleted ? 'wait-low' : 'wait-med'}">${data.status}</span>
            </div>
        </div>
    `;
}

function cancelQueue() {
    localStorage.removeItem('smart_q_id');
    appState.trackingQueueId = null;
    appState.lastTrackingData = null;
    navigate('hospitals');
}

function renderDashboard() {
    fetch(`${API_BASE}/dashboard`)
        .then(r => r.json())
        .then(data => {
            const container = document.getElementById('dash-container');
            if(container) {
                container.innerHTML = `
                    <div class="alert-card mb-4" style="background: rgba(79, 70, 229, 0.1); border-color: rgba(79, 70, 229, 0.5)">
                        <i class="material-icons-round" style="color:var(--primary)">smart_toy</i>
                        <div>
                            <strong>AI Dashboard Insight</strong><br>
                            <span style="font-size:0.9rem">${data.ai_recommendation}</span>
                        </div>
                    </div>
                    
                    <div class="card mb-4 text-center">
                        <p class="text-muted">Total Patients Waiting Across Network</p>
                        <h2 style="font-size:3rem; color:var(--primary)">${data.total_waiting}</h2>
                    </div>
                    
                    <h3 class="mb-4">Live Doctor Load</h3>
                    <div class="list">
                        ${data.doctor_stats.map(d => `
                            <div class="card" style="padding:16px">
                                <div class="flex-between mb-4">
                                    <h4 style="margin:0">${d.name}</h4>
                                    <span class="wait-time ${d.overcrowded ? 'wait-high' : 'wait-low'}">${d.est_wait} min</span>
                                </div>
                                <div class="progress-bar-bg" style="height:8px; margin:0">
                                    <div class="progress-bar-fill" style="width: ${Math.min((d.queue_size/15)*100, 100)}%; background: ${d.overcrowded ? 'var(--danger)' : ''}"></div>
                                </div>
                                <div class="flex-between mt-4">
                                    <span class="text-muted" style="font-size:0.8rem">Queue: ${d.queue_size}</span>
                                    <span class="text-muted" style="font-size:0.8rem">${d.overcrowded ? 'Overcrowded' : 'Optimal'}</span>
                                </div>
                            </div>
                        `).join('')}
                    </div>
                `;
            }
        });

    return `
        <div class="fade-in slide-up w-100">
            <h2 class="mb-4 flex-between">Admin Dashboard <i class="material-icons-round">query_stats</i></h2>
            <div id="dash-container">
                <div class="initial-loader"><div class="spinner"></div><p>Aggregating AI insights...</p></div>
            </div>
            <button class="btn mt-4" onclick="navigate('hospitals')">Exit Dashboard</button>
        </div>
    `;
}

// --- Chatbot Logic ---
let isChatOpen = false;
function toggleChat() {
    const el = document.getElementById('chatbot-widget');
    isChatOpen = !isChatOpen;
    if(isChatOpen) {
        el.classList.remove('hidden-chat');
        document.getElementById('chat-input').focus();
    } else {
        el.classList.add('hidden-chat');
    }
}

function handleChatKey(e) {
    if(e.key === 'Enter') sendChatMessage();
}

async function sendChatMessage() {
    const input = document.getElementById('chat-input');
    const msg = input.value.trim();
    if(!msg) return;
    
    appendChatBubble('user', msg);
    input.value = '';
    
    // Simulate thinking delay
    const typingId = appendChatBubble('bot', '<span class="pulse">...</span>');
    
    try {
        const res = await fetch(`${API_BASE}/chat`, {
            method: 'POST',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify({
                message: msg,
                lat: appState.userLocation.lat,
                lng: appState.userLocation.lng
            })
        });
        const data = await res.json();
        
        // Remove typing
        const t = document.getElementById(typingId);
        if(t) t.remove();
        
        if(data.type === 'hospital_card' || data.type === 'doctor_card') {
            appendChatBubble('bot', `${data.text}`);
            if(data.hospital_id) {
                setTimeout(() => {
                    navigate('home', {selectedHosp: data.hospital_id});
                }, 2000);
            }
        } else {
            appendChatBubble('bot', data.text);
        }
        
    } catch(e) {
        const t = document.getElementById(typingId);
        if(t) t.remove();
        appendChatBubble('bot', "I'm having trouble connecting right now.");
    }
}

function appendChatBubble(role, htmlParams) {
    const div = document.createElement('div');
    div.className = `msg ${role} fade-in`;
    div.id = 'msg_' + Date.now();
    div.innerHTML = htmlParams;
    const body = document.getElementById('chat-body');
    body.appendChild(div);
    body.scrollTop = body.scrollHeight;
    return div.id;
}


// Boot
initApp();
