// =========================================================
// FIREBASE CONFIGURATION (AKIJ GLASS PORTAL - CENTRAL STORE)
// =========================================================
const firebaseConfig = {
    apiKey: "AIzaSyAGVBFPt3i0xzboZjdSGroM5YESxYEGcaI",
    authDomain: "akij-glass-portal.firebaseapp.com",
    databaseURL: "https://akij-glass-portal-default-rtdb.asia-southeast1.firebasedatabase.app",
    projectId: "akij-glass-portal",
    storageBucket: "akij-glass-portal.firebasestorage.app",
    messagingSenderId: "586962407739",
    appId: "1:586962407739:web:1d0c6f3387090fd199271e"
};

let auth = null;
let rtdb = null;
let isFirebaseReady = false;

try {
    if (!firebase.apps.length) {
        firebase.initializeApp(firebaseConfig);
    }
    auth = firebase.auth();
    rtdb = firebase.database();
    isFirebaseReady = true;
} catch (e) {
    console.warn("Firebase initialization warning:", e);
}

// --- ISOLATED SECTION SETTINGS (CENTRAL STORE ONLY) ---
const SECTION_KEY = "centralstore";
const SECTION_LABEL = "Central Store";
const EXCEL_PREFIX = "CentralStore";
const DEFAULT_SECTION_PASS = "admin123";

let isAdmin = false;
let sectionPassword = DEFAULT_SECTION_PASS;
let db = { mgmt: [], nonMgmt: [], overtime: [], leave: [], docs: [] };
let currentPreviewUrl = null;
let sectionDataRef = null;
let sectionPassRef = null;

function toArray(val) {
    if (!val) return [];
    if (Array.isArray(val)) return val.filter(Boolean);
    return Object.values(val).filter(Boolean);
}

function sanitizeSectionData(raw) {
    const src = raw || {};
    return {
        mgmt: toArray(src.mgmt).map((e, i) => ({
            ...e,
            id: String(e.id || Date.now() + i),
            sl: e.sl !== undefined && e.sl !== null && String(e.sl).trim() !== "" ? String(e.sl).trim() : String(i + 1)
        })),
        nonMgmt: toArray(src.nonMgmt).map((e, i) => ({
            ...e,
            id: String(e.id || Date.now() + 100 + i),
            sl: e.sl !== undefined && e.sl !== null && String(e.sl).trim() !== "" ? String(e.sl).trim() : String(i + 1)
        })),
        overtime: toArray(src.overtime).map((o, i) => ({
            ...o,
            id: String(o.id || Date.now() + 200 + i),
            empId: String(o.empId || ""),
            date: String(o.date || new Date().toISOString().slice(0, 10)),
            startTime: String(o.startTime || ""),
            endTime: String(o.endTime || ""),
            hours: Number(o.hours) || 0,
            remarks: String(o.remarks || "")
        })),
        leave: toArray(src.leave).map((l, i) => ({
            ...l,
            id: String(l.id || Date.now() + 300 + i),
            empId: String(l.empId || ""),
            type: String(l.type || "SL"),
            from: String(l.from || new Date().toISOString().slice(0, 10)),
            to: String(l.to || new Date().toISOString().slice(0, 10)),
            days: Number(l.days) || 0,
            reason: String(l.reason || "")
        })),
        docs: toArray(src.docs).map((d, i) => ({
            ...d,
            id: String(d.id || Date.now() + 400 + i)
        }))
    };
}

function sortByCustomSL(list) {
    return [...list].sort((a, b) => {
        const na = parseFloat(a.sl);
        const nb = parseFloat(b.sl);
        if (!isNaN(na) && !isNaN(nb) && na !== nb) return na - nb;
        return String(a.sl || "").localeCompare(String(b.sl || ""), undefined, { numeric: true });
    });
}

function saveLocalCache() {
    try {
        localStorage.setItem(`akij_cache_${SECTION_KEY}`, JSON.stringify(db));
    } catch (e) {
        console.warn("Local cache size warning:", e);
    }
}

function loadLocalCache() {
    try {
        const cached = localStorage.getItem(`akij_cache_${SECTION_KEY}`);
        db = sanitizeSectionData(cached ? JSON.parse(cached) : {});
    } catch (e) {
        db = sanitizeSectionData({});
    }
}

async function ensureFirebaseAuth() {
    if (!isFirebaseReady || !auth) return false;
    if (auth.currentUser) return true;
    try {
        await auth.signInAnonymously();
        return true;
    } catch (err) {
        console.warn("Firebase Auth notice:", err.code || err.message);
        return false;
    }
}

async function saveSubPath(subKey, value) {
    saveLocalCache();
    renderAll();

    if (isFirebaseReady && rtdb) {
        await ensureFirebaseAuth();
        rtdb.ref(`sections/${SECTION_KEY}/${subKey}`).set(value).catch((err) => {
            if (err && err.code === "PERMISSION_DENIED") {
                alert(
                    `Firebase Permission Setup Needed (1-time step):\n\n` +
                    `In Firebase Console -> Realtime Database -> Rules, set:\n` +
                    `{ "rules": { ".read": true, ".write": true } }\n` +
                    `OR enable Anonymous Sign-In under Authentication -> Sign-in method.`
                );
            } else {
                alert(`Cloud sync failed for ${SECTION_LABEL}: ${err.message}`);
            }
        });
    }
}

function attachSectionListener() {
    loadLocalCache();
    renderAll();

    if (!isFirebaseReady || !rtdb) return;

    ensureFirebaseAuth();

    sectionPassRef = rtdb.ref(`sectionPasswords/${SECTION_KEY}`);
    sectionPassRef.on("value", (snap) => {
        const val = snap.val();
        if (val && typeof val === "string" && val.trim().length >= 4 && val.trim() !== "mm1234" && val.trim() !== "pp1234") {
            sectionPassword = val.trim();
        } else {
            sectionPassword = DEFAULT_SECTION_PASS;
            if (auth && auth.currentUser) {
                sectionPassRef.set(DEFAULT_SECTION_PASS).catch(() => {});
            }
        }
    });

    sectionDataRef = rtdb.ref(`sections/${SECTION_KEY}`);
    sectionDataRef.on("value", (snapshot) => {
        const val = snapshot.val();
        if (val) {
            db = sanitizeSectionData(val);
            saveLocalCache();
        }
        renderAll();
    });
}

// --- MOBILE NAVIGATION ---
function toggleMobileNav() {
    const nav = document.getElementById("nav-menu");
    if (nav) nav.classList.toggle("open");
}

function closeMobileNav() {
    const nav = document.getElementById("nav-menu");
    if (nav) nav.classList.remove("open");
}

// --- REAL-TIME CLOCK & WEATHER (MADHABPUR, HABIGANJ) ---
function updateClock() {
    const now = new Date();
    const days = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
    const dayEl = document.getElementById("live-day");
    const dateEl = document.getElementById("live-date");
    const timeEl = document.getElementById("live-time");
    if (dayEl) dayEl.textContent = days[now.getDay()];
    if (dateEl) dateEl.textContent = now.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
    if (timeEl) timeEl.textContent = now.toLocaleTimeString("en-US", { hour12: true });
}

async function fetchLiveWeather() {
    try {
        const res = await fetch("https://api.open-meteo.com/v1/forecast?latitude=24.09&longitude=91.29&current=temperature_2m,relative_humidity_2m");
        const data = await res.json();
        if (data && data.current) {
            document.getElementById("live-temp").textContent = `Temp: ${data.current.temperature_2m}°C`;
            document.getElementById("live-hum").textContent = `Hum: ${data.current.relative_humidity_2m}%`;
        }
    } catch (e) {
        document.getElementById("live-temp").textContent = "Temp: 26°C";
        document.getElementById("live-hum").textContent = "Hum: 72%";
    }
}

setInterval(updateClock, 1000);
updateClock();
fetchLiveWeather();
setInterval(fetchLiveWeather, 600000);

// --- NAVIGATION ---
document.querySelectorAll(".nav-btn").forEach(btn => {
    btn.addEventListener("click", () => {
        document.querySelectorAll(".nav-btn").forEach(b => b.classList.remove("active"));
        document.querySelectorAll(".content-section").forEach(s => s.classList.remove("active"));
        btn.classList.add("active");
        const target = document.getElementById(btn.dataset.target);
        if (target) target.classList.add("active");
        closeMobileNav();
    });
});

// --- SECTION LOGIN & PASSWORD MANAGEMENT ---
const authBtn = document.getElementById("auth-btn");
const changePassBtn = document.getElementById("change-pass-btn");

authBtn.addEventListener("click", () => {
    if (isAdmin) {
        isAdmin = false;
        syncAuthUI();
    } else {
        document.getElementById("login-password").value = "";
        document.getElementById("forgot-info").classList.add("hidden");
        document.getElementById("login-modal").classList.remove("hidden");
    }
});

changePassBtn.addEventListener("click", () => {
    document.getElementById("new-password").value = "";
    document.getElementById("confirm-password").value = "";
    document.getElementById("change-pass-modal").classList.remove("hidden");
});

async function submitLogin(e) {
    e.preventDefault();
    const entered = document.getElementById("login-password").value.trim();

    if (entered === sectionPassword) {
        await ensureFirebaseAuth();
        isAdmin = true;
        closeModal("login-modal");
        document.getElementById("login-password").value = "";
        syncAuthUI();
    } else {
        alert(`Incorrect password for ${SECTION_LABEL}!`);
    }
}

async function submitChangePassword(e) {
    e.preventDefault();
    if (!isAdmin) return;
    const p1 = document.getElementById("new-password").value.trim();
    const p2 = document.getElementById("confirm-password").value.trim();

    if (p1.length < 4) return alert("Password must be at least 4 characters.");
    if (p1 !== p2) return alert("Passwords do not match!");

    sectionPassword = p1;
    if (isFirebaseReady && rtdb) {
        await ensureFirebaseAuth();
        rtdb.ref(`sectionPasswords/${SECTION_KEY}`).set(p1).catch(() => {});
    }
    closeModal("change-pass-modal");
    alert(`${SECTION_LABEL} password has been updated!`);
}

function toggleForgotInfo(e) {
    e.preventDefault();
    document.getElementById("forgot-info").classList.toggle("hidden");
}

function syncAuthUI() {
    document.querySelectorAll(".admin-only").forEach(el => {
        el.classList.toggle("hidden", !isAdmin);
    });
    if (isAdmin) {
        authBtn.textContent = "Logout";
        authBtn.className = "btn btn-danger";
        changePassBtn.classList.remove("hidden");
    } else {
        authBtn.textContent = "Login";
        authBtn.className = "btn btn-primary";
        changePassBtn.classList.add("hidden");
    }
    renderAll();
}

function closeModal(id) {
    const el = document.getElementById(id);
    if (el) el.classList.add("hidden");
}

// --- GLOBAL CLICK DELEGATION FOR EDIT / REMOVE / VIEW ---
document.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-action]");
    if (!btn) return;

    const action = btn.getAttribute("data-action");
    const id = String(btn.getAttribute("data-id") || "");

    if (action === "edit-mgmt") editEmp("mgmt", id);
    else if (action === "remove-mgmt") deleteEmp("mgmt", id);
    else if (action === "edit-non-mgmt") editEmp("non-mgmt", id);
    else if (action === "remove-non-mgmt") deleteEmp("non-mgmt", id);
    else if (action === "edit-ot") openOTModal(id);
    else if (action === "remove-ot") deleteOT(id);
    else if (action === "edit-leave") openLeaveModal(id);
    else if (action === "remove-leave") deleteLeave(id);
    else if (action === "view-doc") viewDoc(id);
    else if (action === "remove-doc") deleteDoc(id);
});

// --- RENDER EMPLOYEES ---
function renderEmployees() {
    const sortedMgmt = sortByCustomSL(db.mgmt);
    const mgmtBody = document.getElementById("mgmt-tbody");
    mgmtBody.innerHTML = sortedMgmt.map((emp, idx) => {
        const displaySL = emp.sl !== undefined && emp.sl !== "" ? emp.sl : (idx + 1);
        const safeEmail = emp.email ? String(emp.email).trim() : "";
        const emailHtml = safeEmail
            ? `<a href="mailto:${safeEmail}" style="color:#7dd3fc; text-decoration:underline;">${safeEmail}</a>`
            : "-";
        return `
        <tr>
            <td>${displaySL}</td>
            <td>${emp.name || ""}</td>
            <td>${emp.designation || ""}</td>
            <td>${emp.enroll || ""}</td>
            <td>${emailHtml}</td>
            <td>${emp.contact || ""}</td>
            <td>${emp.joining || ""}</td>
            <td>${emp.dayOff || ""}</td>
            <td>${emp.blood || ""}</td>
            <td>${emp.address || ""}</td>
            <td class="admin-only ${isAdmin ? "" : "hidden"}">
                <button type="button" class="btn btn-warning btn-sm" data-action="edit-mgmt" data-id="${emp.id}">Edit</button>
                <button type="button" class="btn btn-danger btn-sm" data-action="remove-mgmt" data-id="${emp.id}">Remove</button>
            </td>
        </tr>`;
    }).join("");

    const sortedNonMgmt = sortByCustomSL(db.nonMgmt);
    const nonMgmtBody = document.getElementById("non-mgmt-tbody");
    nonMgmtBody.innerHTML = sortedNonMgmt.map((emp, idx) => {
        const displaySL = emp.sl !== undefined && emp.sl !== "" ? emp.sl : (idx + 1);
        return `
        <tr>
            <td>${displaySL}</td>
            <td>${emp.name || ""}</td>
            <td>${emp.designation || ""}</td>
            <td>${emp.enroll || ""}</td>
            <td>${emp.contact || ""}</td>
            <td>${emp.joining || ""}</td>
            <td>${emp.dayOff || ""}</td>
            <td>${emp.blood || ""}</td>
            <td>${emp.address || ""}</td>
            <td class="admin-only ${isAdmin ? "" : "hidden"}">
                <button type="button" class="btn btn-warning btn-sm" data-action="edit-non-mgmt" data-id="${emp.id}">Edit</button>
                <button type="button" class="btn btn-danger btn-sm" data-action="remove-non-mgmt" data-id="${emp.id}">Remove</button>
            </td>
        </tr>`;
    }).join("");
}

function openEmpModal(type, emp = null) {
    if (!isAdmin) return alert(`Please Login to ${SECTION_LABEL} first.`);
    document.getElementById("emp-type").value = type;
    document.getElementById("emp-id").value = emp ? String(emp.id) : "";
    document.getElementById("emp-modal-title").textContent = (emp ? "Edit " : "Add ") + (type === "mgmt" ? "Management Employee" : "Non-Management Employee");

    const list = type === "mgmt" ? db.mgmt : db.nonMgmt;
    const defaultNextSL = String(list.length + 1);
    document.getElementById("emp-sl").value = emp && emp.sl !== undefined ? String(emp.sl) : defaultNextSL;

    const desigSelect = document.getElementById("emp-designation");
    const emailGroup = document.getElementById("emp-email-group");

    if (type === "mgmt") {
        desigSelect.innerHTML = `
            <option value="Manager">Manager</option>
            <option value="Deputy Manager">Deputy Manager</option>
            <option value="Asst. Manager">Asst. Manager</option>
            <option value="Sr. Officer">Sr. Officer</option>
            <option value="Officer">Officer</option>
            <option value="Asst. Officer">Asst. Officer</option>
        `;
        emailGroup.classList.remove("hidden");
        document.getElementById("emp-email").required = true;
    } else {
        desigSelect.innerHTML = `
            <option value="Supervisor">Supervisor</option>
            <option value="Store Keeper">Store Keeper</option>
            <option value="Assistant Store Keeper">Assistant Store Keeper</option>
            <option value="Helper">Helper</option>
        `;
        emailGroup.classList.add("hidden");
        document.getElementById("emp-email").required = false;
    }

    document.getElementById("emp-name").value = emp ? emp.name : "";
    if (emp) {
        if (!Array.from(desigSelect.options).some(opt => opt.value === emp.designation)) {
            const legacyOpt = document.createElement("option");
            legacyOpt.value = emp.designation;
            legacyOpt.textContent = emp.designation;
            desigSelect.appendChild(legacyOpt);
        }
        desigSelect.value = emp.designation;
    }
    document.getElementById("emp-enroll").value = emp ? emp.enroll : "";
    document.getElementById("emp-email").value = emp ? (emp.email || "") : "";
    document.getElementById("emp-contact").value = emp ? emp.contact : "";
    document.getElementById("emp-joining").value = emp ? emp.joining : "";
    document.getElementById("emp-dayoff").value = emp ? emp.dayOff : "Friday";
    document.getElementById("emp-blood").value = emp ? emp.blood : "O+";
    document.getElementById("emp-address").value = emp ? emp.address : "";

    document.getElementById("emp-modal").classList.remove("hidden");
}

function normalizeName(str) {
    return String(str || "").trim().replace(/\s+/g, " ").toLowerCase();
}

function submitEmployeeForm(e) {
    e.preventDefault();
    if (!isAdmin) return alert(`Please Login to ${SECTION_LABEL} first.`);
    const type = document.getElementById("emp-type").value;
    const id = String(document.getElementById("emp-id").value || "");
    const list = type === "mgmt" ? [...db.mgmt] : [...db.nonMgmt];
    const subKey = type === "mgmt" ? "mgmt" : "nonMgmt";

    const enteredName = document.getElementById("emp-name").value.trim().replace(/\s+/g, " ");
    const normalizedNewName = normalizeName(enteredName);

    const allEmployees = [...db.mgmt, ...db.nonMgmt];
    const isDuplicateName = allEmployees.some(emp =>
        String(emp.id) !== id &&
        normalizeName(emp.name) === normalizedNewName
    );
    if (isDuplicateName) {
        return alert(`Duplicate Name! "${enteredName}" already exists in ${SECTION_LABEL} manpower. One name cannot be added more than one time.`);
    }

    const emailVal = document.getElementById("emp-email").value.trim();
    if (type === "mgmt" && (!emailVal || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailVal))) {
        return alert("Please enter a valid email address (e.g. name@domain.com).");
    }

    const customSL = document.getElementById("emp-sl").value.trim() || String(list.length + 1);

    const record = {
        id: id ? id : String(Date.now()),
        sl: customSL,
        name: enteredName,
        designation: document.getElementById("emp-designation").value,
        enroll: document.getElementById("emp-enroll").value.trim(),
        contact: document.getElementById("emp-contact").value.trim(),
        joining: document.getElementById("emp-joining").value,
        dayOff: document.getElementById("emp-dayoff").value,
        blood: document.getElementById("emp-blood").value,
        address: document.getElementById("emp-address").value.trim()
    };
    if (type === "mgmt") record.email = emailVal;

    if (id) {
        const idx = list.findIndex(x => String(x.id) === id);
        if (idx !== -1) list[idx] = record;
        else list.push(record);
    } else {
        list.push(record);
    }

    db[subKey] = list;
    saveSubPath(subKey, list);
    closeModal("emp-modal");
}

function editEmp(type, id) {
    if (!isAdmin) return alert(`Please Login to ${SECTION_LABEL} first.`);
    const list = type === "mgmt" ? db.mgmt : db.nonMgmt;
    const emp = list.find(x => String(x.id) === String(id));
    if (emp) openEmpModal(type, emp);
}

function deleteEmp(type, id) {
    if (!isAdmin) return alert(`Please Login to ${SECTION_LABEL} first.`);
    if (type === "mgmt") {
        db.mgmt = db.mgmt.filter(x => String(x.id) !== String(id));
        saveSubPath("mgmt", db.mgmt);
    } else {
        db.nonMgmt = db.nonMgmt.filter(x => String(x.id) !== String(id));
        saveSubPath("nonMgmt", db.nonMgmt);
    }
}

// --- OVERTIME MANAGEMENT ---
function initDefaultMonthFilters() {
    const currentMonth = new Date().toISOString().slice(0, 7);
    ["ot-month-filter", "leave-month-filter", "dash-ot-month", "dash-leave-month"].forEach(id => {
        const el = document.getElementById(id);
        if (el && !el.value) el.value = currentMonth;
    });
}

function syncOTEmployeeFields() {
    const sel = document.getElementById("ot-emp-select");
    const emp = db.nonMgmt.find(e => String(e.id) === String(sel.value));
    document.getElementById("ot-designation-view").value = emp ? emp.designation : "";
    document.getElementById("ot-enroll-view").value = emp ? emp.enroll : "";
}

function calcOTWorkingHours() {
    const start = document.getElementById("ot-start-time").value;
    const end = document.getElementById("ot-end-time").value;
    if (!start || !end) return;

    const [sh, sm] = start.split(":").map(Number);
    const [eh, em] = end.split(":").map(Number);
    let diffMins = (eh * 60 + em) - (sh * 60 + sm);
    if (diffMins < 0) diffMins += 24 * 60;

    document.getElementById("ot-hours").value = (diffMins / 60).toFixed(2);
}

function renderOvertime() {
    const monthFilter = document.getElementById("ot-month-filter").value;
    const filtered = monthFilter
        ? db.overtime.filter(o => String(o.date || "").startsWith(monthFilter))
        : db.overtime;
    const tbody = document.getElementById("ot-tbody");

    tbody.innerHTML = filtered.map((ot, idx) => {
        const emp = db.nonMgmt.find(e => String(e.id) === String(ot.empId));
        const name = emp ? emp.name : (ot.empName || "Unknown");
        const designation = emp ? emp.designation : (ot.empDesignation || "-");
        const enroll = emp ? emp.enroll : (ot.empEnroll || "N/A");

        return `
            <tr>
                <td>${idx + 1}</td>
                <td>${name}</td>
                <td>${designation}</td>
                <td>${enroll}</td>
                <td>${ot.date || "-"}</td>
                <td>${ot.startTime || "-"}</td>
                <td>${ot.endTime || "-"}</td>
                <td>${ot.hours || 0} hrs</td>
                <td>${ot.remarks || "-"}</td>
                <td class="admin-only ${isAdmin ? "" : "hidden"}">
                    <button type="button" class="btn btn-warning btn-sm" data-action="edit-ot" data-id="${ot.id}">Edit</button>
                    <button type="button" class="btn btn-danger btn-sm" data-action="remove-ot" data-id="${ot.id}">Remove</button>
                </td>
            </tr>
        `;
    }).join("");
}

function openOTModal(id = null) {
    if (!isAdmin) return alert(`Please Login to ${SECTION_LABEL} first.`);
    if (db.nonMgmt.length === 0) return alert(`Please add Non-Management employees in ${SECTION_LABEL} first.`);
    const sel = document.getElementById("ot-emp-select");
    const sortedNonMgmt = sortByCustomSL(db.nonMgmt);
    sel.innerHTML = sortedNonMgmt.map(e => `<option value="${e.id}">${e.name}</option>`).join("");

    const item = id ? db.overtime.find(o => String(o.id) === String(id)) : null;
    document.getElementById("ot-id").value = item ? String(item.id) : "";
    document.getElementById("ot-modal-title").textContent = item ? "Edit Overtime Record" : "Post Overtime";
    if (item) sel.value = String(item.empId);
    syncOTEmployeeFields();

    document.getElementById("ot-date").value = item ? item.date : new Date().toISOString().slice(0, 10);
    document.getElementById("ot-start-time").value = item ? (item.startTime || "17:00") : "17:00";
    document.getElementById("ot-end-time").value = item ? (item.endTime || "21:00") : "21:00";
    document.getElementById("ot-hours").value = item ? item.hours : "4.00";
    document.getElementById("ot-remarks").value = item ? (item.remarks || "") : "";

    document.getElementById("ot-modal").classList.remove("hidden");
}

function submitOvertimeForm(e) {
    e.preventDefault();
    if (!isAdmin) return alert(`Please Login to ${SECTION_LABEL} first.`);
    const id = String(document.getElementById("ot-id").value || "");
    const empId = String(document.getElementById("ot-emp-select").value);
    const emp = db.nonMgmt.find(x => String(x.id) === empId) || {};
    const otDate = document.getElementById("ot-date").value;

    const record = {
        id: id ? id : String(Date.now()),
        empId: empId,
        empName: emp.name || "Unknown",
        empDesignation: emp.designation || "-",
        empEnroll: emp.enroll || "N/A",
        date: otDate,
        startTime: document.getElementById("ot-start-time").value,
        endTime: document.getElementById("ot-end-time").value,
        hours: parseFloat(document.getElementById("ot-hours").value) || 0,
        remarks: document.getElementById("ot-remarks").value.trim()
    };

    if (id) {
        const idx = db.overtime.findIndex(o => String(o.id) === id);
        if (idx !== -1) db.overtime[idx] = record;
        else db.overtime.push(record);
    } else {
        db.overtime.push(record);
    }

    if (otDate && otDate.length >= 7) {
        const ym = otDate.slice(0, 7);
        document.getElementById("ot-month-filter").value = ym;
        document.getElementById("dash-ot-month").value = ym;
    }

    saveSubPath("overtime", db.overtime);
    closeModal("ot-modal");
}

function deleteOT(id) {
    if (!isAdmin) return alert(`Please Login to ${SECTION_LABEL} first.`);
    db.overtime = db.overtime.filter(o => String(o.id) !== String(id));
    saveSubPath("overtime", db.overtime);
}

// --- LEAVE MANAGEMENT (STRICT SL <= 14, CL <= 10, UNCAPPED EL/LWP) ---
function getUsedLeaveDays(empId, type, year, excludeLeaveId = null) {
    return db.leave
        .filter(l =>
            String(l.empId) === String(empId) &&
            l.type === type &&
            String(l.from || "").startsWith(year) &&
            String(l.id) !== String(excludeLeaveId || "")
        )
        .reduce((sum, l) => sum + (Number(l.days) || 0), 0);
}

function calcLeaveDays() {
    const f = document.getElementById("leave-from").value;
    const t = document.getElementById("leave-to").value;
    const preview = document.getElementById("leave-days-preview");
    if (!f || !t) {
        preview.textContent = "Total Days: 0";
        return 0;
    }
    const startDate = new Date(f + "T00:00:00");
    const endDate = new Date(t + "T00:00:00");
    const diff = Math.round((endDate - startDate) / (1000 * 60 * 60 * 24)) + 1;
    const days = diff > 0 ? diff : 0;

    const empId = String(document.getElementById("leave-emp-select")?.value || "");
    const type = document.getElementById("leave-type")?.value || "SL";
    const id = String(document.getElementById("leave-id")?.value || "");
    const yr = f.slice(0, 4);
    const alreadyUsed = empId ? getUsedLeaveDays(empId, type, yr, id) : 0;

    if (type === "SL") {
        const rem = Math.max(0, 14 - alreadyUsed);
        const exceeds = days > 14 || (alreadyUsed + days) > 14;
        preview.style.color = exceeds ? "#dc2626" : "#0f1d30";
        preview.textContent = `Total Days: ${days} (SL Remaining: ${rem} / 14 days)`;
    } else if (type === "CL") {
        const rem = Math.max(0, 10 - alreadyUsed);
        const exceeds = days > 10 || (alreadyUsed + days) > 10;
        preview.style.color = exceeds ? "#dc2626" : "#0f1d30";
        preview.textContent = `Total Days: ${days} (CL Remaining: ${rem} / 10 days)`;
    } else {
        preview.style.color = "#0f1d30";
        preview.textContent = `Total Days: ${days} (Uncapped)`;
    }
    return days;
}

function renderLeave() {
    const monthFilter = document.getElementById("leave-month-filter").value;
    const filtered = monthFilter
        ? db.leave.filter(l => String(l.from || "").startsWith(monthFilter))
        : db.leave;
    const tbody = document.getElementById("leave-tbody");

    tbody.innerHTML = filtered.map((lv, idx) => {
        const emp = db.nonMgmt.find(e => String(e.id) === String(lv.empId));
        const enroll = emp ? emp.enroll : (lv.empEnroll || "N/A");
        const name = emp ? emp.name : (lv.empName || "Unknown");
        const designation = emp ? emp.designation : (lv.empDesignation || "-");

        const yr = String(lv.from || "").slice(0, 4);
        const used = getUsedLeaveDays(lv.empId, lv.type, yr);
        let quotaText = "Uncapped";
        if (lv.type === "SL") quotaText = `${Math.max(0, 14 - used)} / 14 days left`;
        if (lv.type === "CL") quotaText = `${Math.max(0, 10 - used)} / 10 days left`;

        return `
            <tr>
                <td>${idx + 1}</td>
                <td>${enroll}</td>
                <td>${name}</td>
                <td>${designation}</td>
                <td><strong>${lv.type || "-"}</strong></td>
                <td>${lv.from || "-"}</td>
                <td>${lv.to || "-"}</td>
                <td>${lv.days || 0}</td>
                <td>${quotaText}</td>
                <td>${lv.reason || "-"}</td>
                <td class="admin-only ${isAdmin ? "" : "hidden"}">
                    <button type="button" class="btn btn-warning btn-sm" data-action="edit-leave" data-id="${lv.id}">Edit</button>
                    <button type="button" class="btn btn-danger btn-sm" data-action="remove-leave" data-id="${lv.id}">Remove</button>
                </td>
            </tr>
        `;
    }).join("");
}

function openLeaveModal(id = null) {
    if (!isAdmin) return alert(`Please Login to ${SECTION_LABEL} first.`);
    if (db.nonMgmt.length === 0) return alert(`Please add Non-Management employees in ${SECTION_LABEL} first.`);
    const sel = document.getElementById("leave-emp-select");
    const sortedNonMgmt = sortByCustomSL(db.nonMgmt);
    sel.innerHTML = sortedNonMgmt.map(e => `<option value="${e.id}">${e.name}</option>`).join("");

    const item = id ? db.leave.find(l => String(l.id) === String(id)) : null;
    document.getElementById("leave-id").value = item ? String(item.id) : "";
    document.getElementById("leave-modal-title").textContent = item ? "Edit Leave Record" : "Post Leave";
    if (item) sel.value = String(item.empId);
    document.getElementById("leave-type").value = item ? item.type : "SL";
    document.getElementById("leave-from").value = item ? item.from : new Date().toISOString().slice(0, 10);
    document.getElementById("leave-to").value = item ? item.to : new Date().toISOString().slice(0, 10);
    document.getElementById("leave-reason").value = item ? (item.reason || "") : "";
    calcLeaveDays();

    document.getElementById("leave-modal").classList.remove("hidden");
}

function submitLeaveForm(e) {
    e.preventDefault();
    if (!isAdmin) return alert(`Please Login to ${SECTION_LABEL} first.`);
    const id = String(document.getElementById("leave-id").value || "");
    const empId = String(document.getElementById("leave-emp-select").value);
    const emp = db.nonMgmt.find(x => String(x.id) === empId) || {};
    const type = document.getElementById("leave-type").value;
    const from = document.getElementById("leave-from").value;
    const to = document.getElementById("leave-to").value;
    const days = calcLeaveDays();

    if (days <= 0) return alert("To Date must be on or after From Date.");

    const yr = from.slice(0, 4);
    const alreadyUsed = getUsedLeaveDays(empId, type, yr, id);

    if (type === "SL" && (days > 14 || (alreadyUsed + days) > 14)) {
        const remainingSL = Math.max(0, 14 - alreadyUsed);
        return alert(`Leave Denied! Leave taken (${alreadyUsed + days} days) cannot be higher than max SL limit (14 days). Already used: ${alreadyUsed} days, Remaining: ${remainingSL} days.`);
    }
    if (type === "CL" && (days > 10 || (alreadyUsed + days) > 10)) {
        const remainingCL = Math.max(0, 10 - alreadyUsed);
        return alert(`Leave Denied! Leave taken (${alreadyUsed + days} days) cannot be higher than max CL limit (10 days). Already used: ${alreadyUsed} days, Remaining: ${remainingCL} days.`);
    }

    const record = {
        id: id ? id : String(Date.now()),
        empId: empId,
        empName: emp.name || "Unknown",
        empDesignation: emp.designation || "-",
        empEnroll: emp.enroll || "N/A",
        type: type,
        from: from,
        to: to,
        days: days,
        reason: document.getElementById("leave-reason").value.trim()
    };

    if (id) {
        const idx = db.leave.findIndex(l => String(l.id) === id);
        if (idx !== -1) db.leave[idx] = record;
        else db.leave.push(record);
    } else {
        db.leave.push(record);
    }

    if (from && from.length >= 7) {
        const ym = from.slice(0, 7);
        document.getElementById("leave-month-filter").value = ym;
        document.getElementById("dash-leave-month").value = ym;
    }

    saveSubPath("leave", db.leave);
    closeModal("leave-modal");
}

function deleteLeave(id) {
    if (!isAdmin) return alert(`Please Login to ${SECTION_LABEL} first.`);
    db.leave = db.leave.filter(l => String(l.id) !== String(id));
    saveSubPath("leave", db.leave);
}

// --- DOCUMENTS (<10MB ATTACHMENTS: IN-PAGE VIEW + DOWNLOAD + ADMIN REMOVE) ---
function triggerDocPicker() {
    if (!isAdmin) return alert(`Please Login to ${SECTION_LABEL} first.`);
    const input = document.getElementById("doc-upload-input");
    input.value = "";
    input.click();
}

function handleDocUpload(event) {
    if (!isAdmin) return alert(`Please Login to ${SECTION_LABEL} first.`);
    const file = event.target.files[0];
    if (!file) return;

    const maxBytes = 10 * 1024 * 1024;
    if (file.size >= maxBytes) {
        alert("File size must be strictly less than 10MB!");
        event.target.value = "";
        return;
    }

    const reader = new FileReader();
    reader.onload = function(e) {
        const newDoc = {
            id: String(Date.now()),
            name: file.name,
            mimeType: file.type || "application/octet-stream",
            size: (file.size / (1024 * 1024)).toFixed(2) + " MB",
            date: new Date().toLocaleDateString("en-GB"),
            dataUrl: e.target.result
        };

        db.docs.push(newDoc);
        saveSubPath("docs", db.docs);
        event.target.value = "";
    };
    reader.onerror = function() {
        alert("Could not read the selected file. Please try again.");
    };
    reader.readAsDataURL(file);
}

function renderDocs() {
    const tbody = document.getElementById("docs-tbody");
    tbody.innerHTML = db.docs.map((doc, idx) => `
        <tr>
            <td>${idx + 1}</td>
            <td>${doc.name || "Untitled"}</td>
            <td>${doc.size || "-"}</td>
            <td>${doc.date || "-"}</td>
            <td class="actions-col-right">
                <div class="actions-group-right">
                    <button type="button" class="btn btn-info btn-sm" data-action="view-doc" data-id="${doc.id}">View</button>
                    <a href="${doc.dataUrl || "#"}" download="${doc.name}" class="btn btn-success btn-sm">Download</a>
                    <button type="button" class="btn btn-danger btn-sm admin-only ${isAdmin ? "" : "hidden"}" data-action="remove-doc" data-id="${doc.id}">Remove</button>
                </div>
            </td>
        </tr>
    `).join("");
}

function dataUrlToUint8Array(dataUrl) {
    const base64 = dataUrl.split(",")[1];
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
}

function viewDoc(id) {
    const doc = db.docs.find(d => String(d.id) === String(id));
    if (!doc || !doc.dataUrl) {
        alert("Document preview not available.");
        return;
    }

    const modal = document.getElementById("doc-view-modal");
    const titleEl = document.getElementById("doc-view-title");
    const bodyEl = document.getElementById("doc-view-body");

    if (currentPreviewUrl) {
        URL.revokeObjectURL(currentPreviewUrl);
        currentPreviewUrl = null;
    }

    titleEl.textContent = "Preview: " + doc.name;
    bodyEl.innerHTML = "<p style='color:#334155;'>Loading preview...</p>";
    modal.classList.remove("hidden");

    const fileName = doc.name.toLowerCase();
    const mimeType = (doc.dataUrl.split(";")[0] || "").replace("data:", "");

    try {
        if (fileName.endsWith(".xlsx") || fileName.endsWith(".xls") || fileName.endsWith(".csv")) {
            const bytes = dataUrlToUint8Array(doc.dataUrl);
            const workbook = XLSX.read(bytes, { type: "array" });
            let html = "";
            workbook.SheetNames.forEach(sheetName => {
                const sheet = workbook.Sheets[sheetName];
                const sheetHtml = XLSX.utils.sheet_to_html(sheet, { editable: false });
                html += `<div class="preview-sheet-title">Sheet: ${sheetName}</div>${sheetHtml}`;
            });
            bodyEl.innerHTML = html;
            bodyEl.querySelectorAll("table").forEach(t => t.classList.add("preview-table"));
            return;
        }

        if (mimeType.startsWith("image/")) {
            bodyEl.innerHTML = `<img src="${doc.dataUrl}" alt="${doc.name}">`;
            return;
        }

        if (mimeType === "application/pdf" || fileName.endsWith(".pdf")) {
            const bytes = dataUrlToUint8Array(doc.dataUrl);
            const blob = new Blob([bytes], { type: "application/pdf" });
            currentPreviewUrl = URL.createObjectURL(blob);
            bodyEl.innerHTML = `<iframe src="${currentPreviewUrl}#toolbar=0&navpanes=0" title="${doc.name}"></iframe>`;
            return;
        }

        if (mimeType.startsWith("text/") || fileName.endsWith(".txt") || fileName.endsWith(".json") || fileName.endsWith(".log")) {
            const bytes = dataUrlToUint8Array(doc.dataUrl);
            const text = new TextDecoder().decode(bytes);
            bodyEl.innerHTML = `<pre style="white-space:pre-wrap; color:#0f172a; font-family:monospace;">${text.replace(/</g, "&lt;")}</pre>`;
            return;
        }

        bodyEl.innerHTML = `
            <div style="padding:20px; color:#0f172a;">
                <strong>${doc.name}</strong> (${doc.size})<br><br>
                In-browser preview is not supported for this file format. Use the Download button in the table to open it in its native app.
            </div>
        `;
    } catch (err) {
        bodyEl.innerHTML = `<p style="color:#dc2626; padding:16px;">Unable to render preview: ${err.message}</p>`;
    }
}

function closeDocViewModal() {
    if (currentPreviewUrl) {
        URL.revokeObjectURL(currentPreviewUrl);
        currentPreviewUrl = null;
    }
    document.getElementById("doc-view-body").innerHTML = "";
    closeModal("doc-view-modal");
}

function deleteDoc(id) {
    if (!isAdmin) return alert(`Please Login to ${SECTION_LABEL} first.`);
    db.docs = db.docs.filter(d => String(d.id) !== String(id));
    saveSubPath("docs", db.docs);
}

// --- DASHBOARD KPI & MONTH-WISE PIE CHARTS (0.7 OPACITY) ---
let otChartInstance = null;
let leaveChartInstance = null;

const MONTH_SHORT_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const PIE_COLORS_07 = [
    "rgba(56, 189, 248, 0.7)",
    "rgba(244, 63, 94, 0.7)",
    "rgba(245, 158, 11, 0.7)",
    "rgba(16, 185, 129, 0.7)",
    "rgba(129, 140, 248, 0.7)",
    "rgba(236, 72, 153, 0.7)",
    "rgba(20, 184, 166, 0.7)",
    "rgba(249, 115, 22, 0.7)",
    "rgba(168, 85, 247, 0.7)",
    "rgba(132, 204, 22, 0.7)",
    "rgba(6, 182, 212, 0.7)",
    "rgba(234, 179, 8, 0.7)"
];

function formatYearMonthLabel(ymStr) {
    const [yr, mo] = ymStr.split("-");
    const mIdx = parseInt(mo, 10) - 1;
    const mName = MONTH_SHORT_NAMES[mIdx] || mo;
    return mName + " " + yr;
}

function updateDashboard() {
    document.getElementById("kpi-mgmt").textContent = db.mgmt.length;
    document.getElementById("kpi-non-mgmt").textContent = db.nonMgmt.length;
    document.getElementById("kpi-docs").textContent = db.docs.length;

    const selectedOTMonth = document.getElementById("dash-ot-month").value;
    const totalMonthOTHours = db.overtime
        .filter(o => !selectedOTMonth || String(o.date || "").startsWith(selectedOTMonth))
        .reduce((sum, o) => sum + (Number(o.hours) || 0), 0);
    document.getElementById("kpi-ot").textContent = Number(totalMonthOTHours.toFixed(2)) + " hrs";

    const selectedLeaveMonth = document.getElementById("dash-leave-month").value;
    const totalMonthLeaveDays = db.leave
        .filter(l => !selectedLeaveMonth || String(l.from || "").startsWith(selectedLeaveMonth))
        .reduce((sum, l) => sum + (Number(l.days) || 0), 0);
    document.getElementById("kpi-leave").textContent = totalMonthLeaveDays + " days";

    // Overtime Pie Chart grouped by Month (Jan, Feb, Mar...)
    const otMonthTotals = {};
    db.overtime.forEach(o => {
        const d = String(o.date || "");
        if (d.length >= 7) {
            const ym = d.slice(0, 7);
            otMonthTotals[ym] = (otMonthTotals[ym] || 0) + (Number(o.hours) || 0);
        }
    });
    const sortedOTMonths = Object.keys(otMonthTotals).sort();
    const otLabels = sortedOTMonths.length ? sortedOTMonths.map(formatYearMonthLabel) : ["No OT Data"];
    const otValues = sortedOTMonths.length ? sortedOTMonths.map(m => Number(otMonthTotals[m].toFixed(2))) : [1];

    if (otChartInstance) otChartInstance.destroy();
    otChartInstance = new Chart(document.getElementById("otPieChart"), {
        type: "pie",
        data: {
            labels: otLabels,
            datasets: [{
                data: otValues,
                backgroundColor: sortedOTMonths.length ? PIE_COLORS_07.slice(0, otLabels.length) : ["rgba(148, 163, 184, 0.7)"],
                borderColor: "rgba(255, 255, 255, 0.7)",
                borderWidth: 1.5
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { position: "bottom", labels: { color: "#ffffff", boxWidth: 12, font: { size: 11 } } },
                tooltip: {
                    callbacks: {
                        label: function(ctx) {
                            return sortedOTMonths.length ? (ctx.label + ": " + ctx.parsed + " hrs") : "No OT Data";
                        }
                    }
                }
            }
        }
    });

    // Leave Pie Chart grouped by Month (Jan, Feb, Mar...)
    const leaveMonthTotals = {};
    db.leave.forEach(l => {
        const f = String(l.from || "");
        if (f.length >= 7) {
            const ym = f.slice(0, 7);
            leaveMonthTotals[ym] = (leaveMonthTotals[ym] || 0) + (Number(l.days) || 0);
        }
    });
    const sortedLeaveMonths = Object.keys(leaveMonthTotals).sort();
    const leaveLabels = sortedLeaveMonths.length ? sortedLeaveMonths.map(formatYearMonthLabel) : ["No Leave Data"];
    const leaveValues = sortedLeaveMonths.length ? sortedLeaveMonths.map(m => leaveMonthTotals[m]) : [1];

    if (leaveChartInstance) leaveChartInstance.destroy();
    leaveChartInstance = new Chart(document.getElementById("leavePieChart"), {
        type: "pie",
        data: {
            labels: leaveLabels,
            datasets: [{
                data: leaveValues,
                backgroundColor: sortedLeaveMonths.length ? PIE_COLORS_07.slice(0, leaveLabels.length) : ["rgba(148, 163, 184, 0.7)"],
                borderColor: "rgba(255, 255, 255, 0.7)",
                borderWidth: 1.5
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { position: "bottom", labels: { color: "#ffffff", boxWidth: 12, font: { size: 11 } } },
                tooltip: {
                    callbacks: {
                        label: function(ctx) {
                            return sortedLeaveMonths.length ? (ctx.label + ": " + ctx.parsed + " days") : "No Leave Data";
                        }
                    }
                }
            }
        }
    });
}

// --- EXCEL EXPORT (CENTRAL STORE) ---
function exportTableToExcel(type) {
    let rows = [];
    let fileName = "";

    if (type === "mgmt") {
        fileName = `${EXCEL_PREFIX}_Management_Manpower.xlsx`;
        rows = sortByCustomSL(db.mgmt).map((e, i) => ({
            SL: (e.sl !== undefined && e.sl !== "") ? e.sl : (i + 1),
            Name: e.name, Designation: e.designation, Enroll: e.enroll,
            Email: e.email, Contact: e.contact, Joining_Date: e.joining,
            Day_Off: e.dayOff, Blood_Group: e.blood, Address: e.address
        }));
    } else if (type === "non-mgmt") {
        fileName = `${EXCEL_PREFIX}_Non_Management_Manpower.xlsx`;
        rows = sortByCustomSL(db.nonMgmt).map((e, i) => ({
            SL: (e.sl !== undefined && e.sl !== "") ? e.sl : (i + 1),
            Name: e.name, Designation: e.designation, Enroll: e.enroll,
            Contact: e.contact, Joining_Date: e.joining,
            Day_Off: e.dayOff, Blood_Group: e.blood, Address: e.address
        }));
    } else if (type === "overtime") {
        const m = document.getElementById("ot-month-filter").value;
        fileName = `${EXCEL_PREFIX}_Overtime_Records_${m || "All"}.xlsx`;
        const list = m ? db.overtime.filter(o => String(o.date || "").startsWith(m)) : db.overtime;
        rows = list.map((o, i) => {
            const emp = db.nonMgmt.find(e => String(e.id) === String(o.empId)) || {};
            return {
                SL: i + 1,
                Name: emp.name || o.empName || "",
                Designation: emp.designation || o.empDesignation || "",
                Enroll: emp.enroll || o.empEnroll || "",
                Date: o.date,
                Starting_Time: o.startTime || "",
                Ending_Time: o.endTime || "",
                Working_Hours: o.hours,
                Remarks: o.remarks || ""
            };
        });
    } else if (type === "leave") {
        const m = document.getElementById("leave-month-filter").value;
        fileName = `${EXCEL_PREFIX}_Leave_Records_${m || "All"}.xlsx`;
        const list = m ? db.leave.filter(l => String(l.from || "").startsWith(m)) : db.leave;
        rows = list.map((l, i) => {
            const emp = db.nonMgmt.find(e => String(e.id) === String(l.empId)) || {};
            return {
                SL: i + 1,
                Enroll: emp.enroll || l.empEnroll || "",
                Name: emp.name || l.empName || "",
                Designation: emp.designation || l.empDesignation || "",
                Leave_Type: l.type, From: l.from, To: l.to, Total_Days: l.days,
                Reason: l.reason || ""
            };
        });
    }

    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, `${EXCEL_PREFIX}_Records`);
    XLSX.writeFile(wb, fileName);
}

// --- INITIALIZE ---
function renderAll() {
    renderEmployees();
    renderOvertime();
    renderLeave();
    renderDocs();
    updateDashboard();
}

initDefaultMonthFilters();
attachSectionListener();
