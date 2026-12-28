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
    firebase.initializeApp(firebaseConfig);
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

function sortBySL(list) {
    return [...list].sort((a, b) => {
        const na = Number(a.sl);
        const nb = Number(b.sl);
        if (!isNaN(na) && !isNaN(nb)) return na - nb;
        return String(a.sl).localeCompare(String(b.sl), undefined, { numeric: true });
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
                    `In Firebase Console → Realtime Database → Rules, set:\n` +
                    `{ "rules": { ".read": true, ".write": true } }\n` +
                    `OR enable Anonymous Sign-In under Authentication → Sign-in method.`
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
        if (val && typeof val === "string" && val.trim().length >= 4) {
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
    document.getElementById("live-day").textContent = days[now.getDay()];
    document.getElementById("live-date").textContent = now.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
    document.getElementById("live-time").textContent = now.toLocaleTimeString("en-US", { hour12: true });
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

async function verifyResetSectionPassword() {
    const verify = prompt(`Enter Admin Verification Contact or Email to reset ${SECTION_LABEL} password:`);
    if (verify && (verify.trim() === "01756567775" || verify.trim().toLowerCase() === "engr.sufal@gmail.com")) {
        const newPass = prompt(`Verification successful! Enter new password for ${SECTION_LABEL} (min 4 characters):`);
        if (newPass && newPass.trim().length >= 4) {
            sectionPassword = newPass.trim();
            if (isFirebaseReady && rtdb) {
                await ensureFirebaseAuth();
                rtdb.ref(`sectionPasswords/${SECTION_KEY}`).set(sectionPassword).catch(() => {});
            }
            alert(`${SECTION_LABEL} password reset successfully! You can now log in.`);
        }
    } else if (verify !== null) {
        alert("Verification failed. Please contact admin.");
    }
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
    const sortedMgmt = sortBySL(db.mgmt);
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
            <td>${emp.name}</td>
            <td>${emp.designation}</td>
            <td>${emp.enroll}</td>
            <td>${emailHtml}</td>
            <td>${emp.contact}</td>
            <td>${emp.joining}</td>
            <td>${emp.dayOff}</td>
            <td>${emp.blood}</td>
            <td>${emp.address}</td>
            <td class="admin-only ${isAdmin ? "" : "hidden"}">
                <button type="button" class="btn btn-warning btn-sm" data-action="edit-mgmt" data-id="${emp.id}">Edit</button>
                <button type="button" class="btn btn-danger btn-sm" data-action="remove-mgmt" data-id="${emp.id}">Remove</button>
            </td>
        </tr>`;
    }).join("");

    const sortedNonMgmt = sortBySL(db.nonMgmt);
    const nonMgmtBody = document.getElementById("non-mgmt-tbody");
    nonMgmtBody.innerHTML = sortedNonMgmt.map((emp, idx) => {
        const displaySL = emp.sl !== undefined && emp.sl !== "" ? emp.sl : (idx + 1);
        return `
        <tr>
            <td>${displaySL}</td>
            <td>${emp.name}</td>
            <td>${emp.designation}</td>
            <td>${emp.enroll}</td>
            <td>${emp.contact}</td>
            <td>${emp.joining}</td>
            <td>${emp.dayOff}</td>
            <td>${emp.blood}</td>
            <td>${emp.address}</td>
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
        `;
        emailGroup.classList.remove("hidden");
        document.getElementById("emp-email").required = true;
    } else {
        desigSelect.innerHTML = `
            <option value="Sub-Assistant Engineer">Sub-Assistant Engineer</option>
            <option value="Technician">Technician</option>
        `;
        emailGroup.classList.add("hidden");
        document.getElementById("emp-email").required = false;
    }

    document.getElementById("emp-name").value = emp ? emp.name : "";
    if (emp) desigSelect.value = emp.designation;
    document.getElementById("emp-enroll").value = emp ? emp.enroll : "";
    document.getElementById("emp-email").value = emp ? (emp.email || "") : "";
    document.getElementById("emp-contact").value = emp ? emp.contact : "";
    document.getElementById("emp-joining").value = emp ? emp.joining : "";
    document.getElementById("emp-dayoff").value = emp ? emp.dayOff : "Friday";
    document.getElementById("emp-blood").value = emp ? emp.blood : "O+";
    document.getElementById("emp-address").value = emp ? emp.address : "";

    document.getElementById("emp-modal").classList.remove("hidden");
}

function submitEmployeeForm(e) {
    e.preventDefault();
    if (!isAdmin) return alert(`Please Login to ${SECTION_LABEL} first.`);
    const type = document.getElementById("emp-type").value;
    const id = String(document.getElementById("emp-id").value || "");
    const list = type === "mgmt" ? db.mgmt : db.nonMgmt;
    const subKey = type === "mgmt" ? "mgmt" : "nonMgmt";

    const enteredName = document.getElementById("emp-name").value.trim();
    const normalizedNewName = enteredName.toLowerCase();

    const allEmployees = [...db.mgmt, ...db.nonMgmt];
    const isDuplicateName = allEmployees.some(emp =>
        String(emp.id) !== id &&
        String(emp.name || "").trim().toLowerCase() === normalizedNewName
    );
    if (isDuplicateName) {
        return alert(`Duplicate Name Denied! "${enteredName}" is already registered in ${SECTION_LABEL} manpower.`);
    }

    const emailVal = document.getElementById("emp-email").value.trim();
    if (type === "mgmt" && emailVal && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailVal)) {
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
    } else {
        list.push(record);
    }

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
    const otFilter = document.getElementById("ot-month-filter");
    const leaveFilter = document.getElementById("leave-month-filter");
    const dashOtMonth = document.getElementById("dash-ot-month");
    const dashLeaveMonth = document.getElementById("dash-leave-month");

    if (otFilter && !otFilter.value) otFilter.value = currentMonth;
    if (leaveFilter && !leaveFilter.value) leaveFilter.value = currentMonth;
    if (dashOtMonth && !dashOtMonth.value) dashOtMonth.value = currentMonth;
    if (dashLeaveMonth && !dashLeaveMonth.value) dashLeaveMonth.value = currentMonth;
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

    const hrs = Math.round((diffMins / 60) * 100) / 100;
    if (hrs > 0) {
        document.getElementById("ot-hours").value = hrs;
    }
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
                <td>${ot.date}</td>
                <td>${ot.startTime || "-"}</td>
                <td>${ot.endTime || "-"}</td>
                <td>${ot.hours} hrs</td>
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
    const sortedNonMgmt = sortBySL(db.nonMgmt);
    sel.innerHTML = sortedNonMgmt.map(e => `<option value="${e.id}">${e.name}</option>`).join("");

    const item = id ? db.overtime.find(o => String(o.id) === String(id)) : null;
    document.getElementById("ot-id").value = item ? String(item.id) : "";
    document.getElementById("ot-modal-title").textContent = item ? "Edit Overtime Record" : "Post Overtime";
    if (item) sel.value = String(item.empId);
    syncOTEmployeeFields();

    document.getElementById("ot-date").value = item ? item.date : new Date().toISOString().slice(0, 10);
    document.getElementById("ot-start-time").value = item ? (item.startTime || "17:00") : "17:00";
    document.getElementById("ot-end-time").value = item ? (item.endTime || "21:00") : "21:00";
    document.getElementById("ot-hours").value = item ? item.hours : 4;
    document.getElementById("ot-remarks").value = item ? item.remarks : "";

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
    } else {
        db.overtime.push(record);
    }

    if (otDate && otDate.length >= 7) {
        document.getElementById("ot-month-filter").value = otDate.slice(0, 7);
    }

    saveSubPath("overtime", db.overtime);
    closeModal("ot-modal");
}

function deleteOT(id) {
    if (!isAdmin) return alert(`Please Login to ${SECTION_LABEL} first.`);
    db.overtime = db.overtime.filter(o => String(o.id) !== String(id));
    saveSubPath("overtime", db.overtime);
}

// --- LEAVE MANAGEMENT ---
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
    const diff = (new Date(t) - new Date(f)) / (1000 * 60 * 60 * 24) + 1;
    const days = diff > 0 ? Math.round(diff) : 0;

    const empId = String(document.getElementById("leave-emp-select")?.value || "");
    const type = document.getElementById("leave-type")?.value || "SL";
    const id = String(document.getElementById("leave-id")?.value || "");
    const yr = f.slice(0, 4);

    if (empId && (type === "SL" || type === "CL")) {
        const maxLimit = type === "SL" ? 14 : 10;
        const alreadyUsed = getUsedLeaveDays(empId, type, yr, id);
        const remainingBefore = Math.max(0, maxLimit - alreadyUsed);
        preview.textContent = `Total Days: ${days} (Available ${type} Quota: ${remainingBefore} of ${maxLimit} days)`;
        preview.style.color = (days > remainingBefore) ? "#dc2626" : "#0f1d30";
    } else {
        preview.textContent = `Total Days: ${days}`;
        preview.style.color = "#0f1d30";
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
                <td><strong>${lv.type}</strong></td>
                <td>${lv.from}</td>
                <td>${lv.to}</td>
                <td>${lv.days}</td>
                <td>${quotaText}</td>
                <td>${lv.reason}</td>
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
    const sortedNonMgmt = sortBySL(db.nonMgmt);
    sel.innerHTML = sortedNonMgmt.map(e => `<option value="${e.id}">${e.name}</option>`).join("");

    const item = id ? db.leave.find(l => String(l.id) === String(id)) : null;
    document.getElementById("leave-id").value = item ? String(item.id) : "";
    document.getElementById("leave-modal-title").textContent = item ? "Edit Leave Record" : "Post Leave";
    if (item) sel.value = String(item.empId);
    document.getElementById("leave-type").value = item ? item.type : "SL";
    document.getElementById("leave-from").value = item ? item.from : new Date().toISOString().slice(0, 10);
    document.getElementById("leave-to").value = item ? item.to : new Date().toISOString().slice(0, 10);
    document.getElementById("leave-reason").value = item ? item.reason : "";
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

    if (days <= 0) return alert("End date must be on or after Start date.");

    const yr = from.slice(0, 4);
    const alreadyUsed = getUsedLeaveDays(empId, type, yr, id);

    if (type === "SL") {
        const remainingSL = Math.max(0, 14 - alreadyUsed);
        if (days > 14 || alreadyUsed + days > 14) {
            return alert(`Denied! Maximum SL leave is 14 days.\nAlready used: ${alreadyUsed} days\nRemaining SL balance: ${remainingSL} days`);
        }
    }
    if (type === "CL") {
        const remainingCL = Math.max(0, 10 - alreadyUsed);
        if (days > 10 || alreadyUsed + days > 10) {
            return alert(`Denied! Maximum CL leave is 10 days.\nAlready used: ${alreadyUsed} days\nRemaining CL balance: ${remainingCL} days`);
        }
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
    } else {
        db.leave.push(record);
    }

    if (from && from.length >= 7) {
        document.getElementById("leave-month-filter").value = from.slice(0, 7);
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
            <td>${doc.name}</td>
            <td>${doc.size}</td>
            <td>${doc.date}</td>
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
        alert("Document file data is missing or unavailable.");
        return;
    }

    const modal = document.getElementById("doc-view-modal");
    const titleEl = document.getElementById("doc-view-title");
    const bodyEl = document.getElementById("doc-view-body");

    if (currentPreviewUrl) {
        URL.revokeObjectURL(currentPreviewUrl);
        currentPreviewUrl = null;
    }

    titleEl.textContent = doc.name;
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
                const sheetHtml = XLSX.utils.sheet_to_html(sheet, { id: "preview-tbl", editable: false });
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

        if (mimeType.startsWith("text/")) {
            const bytes = dataUrlToUint8Array(doc.dataUrl);
            const text = new TextDecoder().decode(bytes);
            bodyEl.innerHTML = `<pre style="white-space:pre-wrap; color:#0f172a; font-family:monospace;">${text.replace(/</g, "&lt;")}</pre>`;
            return;
        }

        bodyEl.innerHTML = `
            <div style="padding:24px; text-align:center; color:#0f172a;">
                <p style="font-size:1rem; font-weight:600; margin-bottom:8px;">In-browser preview is not supported for this file format (${doc.name}).</p>
                <p style="font-size:0.88rem; color:#475569;">Please use the <strong>Download</strong> button in the table to open it on your device.</p>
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

// --- DASHBOARD KPI & MONTHLY PIE CHARTS (0.7 OPACITY) ---
let otChartInstance = null;
let leaveChartInstance = null;

const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const PIE_COLORS_07 = [
    "rgba(56, 189, 248, 0.7)",
    "rgba(248, 113, 113, 0.7)",
    "rgba(251, 191, 36, 0.7)",
    "rgba(52, 211, 153, 0.7)",
    "rgba(167, 139, 250, 0.7)",
    "rgba(244, 114, 182, 0.7)",
    "rgba(96, 165, 250, 0.7)",
    "rgba(251, 146, 60, 0.7)",
    "rgba(45, 212, 191, 0.7)",
    "rgba(192, 132, 252, 0.7)",
    "rgba(163, 230, 53, 0.7)",
    "rgba(250, 204, 21, 0.7)"
];

function updateDashboard() {
    document.getElementById("kpi-mgmt").textContent = db.mgmt.length;
    document.getElementById("kpi-non-mgmt").textContent = db.nonMgmt.length;
    document.getElementById("kpi-docs").textContent = db.docs.length;

    const currentYear = new Date().getFullYear().toString();
    const currentMonth = new Date().toISOString().slice(0, 7);

    const selectedOtMonth = document.getElementById("dash-ot-month")?.value || currentMonth;
    const monthlyOtHours = db.overtime
        .filter(o => String(o.date || "").startsWith(selectedOtMonth))
        .reduce((sum, o) => sum + (Number(o.hours) || 0), 0);
    document.getElementById("kpi-ot").textContent = `${monthlyOtHours} hrs`;

    const selectedLeaveMonth = document.getElementById("dash-leave-month")?.value || currentMonth;
    const monthlyLeaveDays = db.leave
        .filter(l => String(l.from || "").startsWith(selectedLeaveMonth))
        .reduce((sum, l) => sum + (Number(l.days) || 0), 0);
    document.getElementById("kpi-leave").textContent = `${monthlyLeaveDays} days`;

    // 1. Overtime records-Pie chart (Total hours by Month: Jan, Feb, Mar...)
    const otMonthlyTotals = new Array(12).fill(0);
    db.overtime.filter(o => String(o.date || "").startsWith(currentYear)).forEach(o => {
        const parts = String(o.date).split("-");
        if (parts.length >= 2) {
            const mIdx = parseInt(parts[1], 10) - 1;
            if (mIdx >= 0 && mIdx < 12) {
                otMonthlyTotals[mIdx] += (Number(o.hours) || 0);
            }
        }
    });

    const otLabels = [];
    const otValues = [];
    const otBgColors = [];
    otMonthlyTotals.forEach((total, idx) => {
        if (total > 0) {
            otLabels.push(`${MONTH_NAMES[idx]} (${total} hrs)`);
            otValues.push(total);
            otBgColors.push(PIE_COLORS_07[idx % PIE_COLORS_07.length]);
        }
    });

    if (otChartInstance) otChartInstance.destroy();
    otChartInstance = new Chart(document.getElementById("otPieChart"), {
        type: "pie",
        data: {
            labels: otLabels.length ? otLabels : ["No OT Data"],
            datasets: [{
                data: otValues.length ? otValues : [1],
                backgroundColor: otBgColors.length ? otBgColors : ["rgba(148, 163, 184, 0.7)"],
                borderColor: "rgba(255, 255, 255, 0.85)",
                borderWidth: 1
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            layout: { padding: 4 },
            plugins: {
                legend: {
                    position: "bottom",
                    labels: { color: "#fff", boxWidth: 11, font: { size: 10.5 } }
                }
            }
        }
    });

    // 2. Leave records-Pie chart (Total leave spent by Month: Jan, Feb, Mar...)
    const leaveMonthlyTotals = new Array(12).fill(0);
    db.leave.filter(l => String(l.from || "").startsWith(currentYear)).forEach(l => {
        const parts = String(l.from).split("-");
        if (parts.length >= 2) {
            const mIdx = parseInt(parts[1], 10) - 1;
            if (mIdx >= 0 && mIdx < 12) {
                leaveMonthlyTotals[mIdx] += (Number(l.days) || 0);
            }
        }
    });

    const leaveLabels = [];
    const leaveValues = [];
    const leaveBgColors = [];
    leaveMonthlyTotals.forEach((total, idx) => {
        if (total > 0) {
            leaveLabels.push(`${MONTH_NAMES[idx]} (${total} days)`);
            leaveValues.push(total);
            leaveBgColors.push(PIE_COLORS_07[idx % PIE_COLORS_07.length]);
        }
    });

    if (leaveChartInstance) leaveChartInstance.destroy();
    leaveChartInstance = new Chart(document.getElementById("leavePieChart"), {
        type: "pie",
        data: {
            labels: leaveLabels.length ? leaveLabels : ["No Leave Data"],
            datasets: [{
                data: leaveValues.length ? leaveValues : [1],
                backgroundColor: leaveBgColors.length ? leaveBgColors : ["rgba(148, 163, 184, 0.7)"],
                borderColor: "rgba(255, 255, 255, 0.85)",
                borderWidth: 1
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            layout: { padding: 4 },
            plugins: {
                legend: {
                    position: "bottom",
                    labels: { color: "#fff", boxWidth: 11, font: { size: 10.5 } }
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
        rows = sortBySL(db.mgmt).map((e, i) => ({
            SL: e.sl || (i + 1), Name: e.name, Designation: e.designation, Enroll: e.enroll,
            Email: e.email, Contact: e.contact, Joining_Date: e.joining,
            Day_Off: e.dayOff, Blood_Group: e.blood, Address: e.address
        }));
    } else if (type === "non-mgmt") {
        fileName = `${EXCEL_PREFIX}_Non_Management_Manpower.xlsx`;
        rows = sortBySL(db.nonMgmt).map((e, i) => ({
            SL: e.sl || (i + 1), Name: e.name, Designation: e.designation, Enroll: e.enroll,
            Contact: e.contact, Joining_Date: e.joining,
            Day_Off: e.dayOff, Blood_Group: e.blood, Address: e.address
        }));
    } else if (type === "overtime") {
        const m = document.getElementById("ot-month-filter").value;
        fileName = `${EXCEL_PREFIX}_Overtime_Records_${m || "All"}.xlsx`;
        const list = m ? db.overtime.filter(o => String(o.date || "").startsWith(m)) : db.overtime;
        rows = list.map((o, i) => {
            const emp = db.nonMgmt.find(e => String(e.id) === String(o.empId));
            return {
                SL: i + 1,
                Name: emp ? emp.name : (o.empName || ""),
                Designation: emp ? emp.designation : (o.empDesignation || ""),
                Enroll: emp ? emp.enroll : (o.empEnroll || ""),
                Date: o.date,
                Starting_Time: o.startTime || "",
                Ending_Time: o.endTime || "",
                Working_Hours: o.hours,
                Remarks: o.remarks
            };
        });
    } else if (type === "leave") {
        const m = document.getElementById("leave-month-filter").value;
        fileName = `${EXCEL_PREFIX}_Leave_Records_${m || "All"}.xlsx`;
        const list = m ? db.leave.filter(l => String(l.from || "").startsWith(m)) : db.leave;
        rows = list.map((l, i) => {
            const emp = db.nonMgmt.find(e => String(e.id) === String(l.empId));
            return {
                SL: i + 1,
                Enroll: emp ? emp.enroll : (l.empEnroll || ""),
                Name: emp ? emp.name : (l.empName || ""),
                Designation: emp ? emp.designation : (l.empDesignation || ""),
                Leave_Type: l.type,
                From: l.from,
                To: l.to,
                Total_Days: l.days,
                Reason: l.reason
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