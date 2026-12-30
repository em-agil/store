// =========================================================
// FIREBASE CONFIGURATION (akij-glass-portal)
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

const SECTION_KEY = "central_store";
const SECTION_DB_PATH = "sections/" + SECTION_KEY;
const SECTION_PASS_PATH = "sectionPasswords/" + SECTION_KEY;
const DEFAULT_SECTION_PASS = "admin123";

let auth = null;
let rtdb = null;
let listenerAttached = false;
let isAdmin = sessionStorage.getItem("admin_" + SECTION_KEY) === "true";
let currentSectionPassword = DEFAULT_SECTION_PASS;

function ensureFirebaseReady() {
    try {
        if (typeof firebase === "undefined") return false;
        if (!firebase.apps.length) {
            firebase.initializeApp(firebaseConfig);
        }
        if (!auth && typeof firebase.auth === "function") {
            auth = firebase.auth();
        }
        if (!rtdb && typeof firebase.database === "function") {
            rtdb = firebase.database();
        }
        if (rtdb && !listenerAttached) {
            attachRealtimeListeners();
        }
        return Boolean(rtdb);
    } catch (err) {
        console.error("Firebase init error:", err);
        return false;
    }
}

let db = { mgmt: [], nonMgmt: [], overtime: [], leave: [], docs: [] };

const DEFAULT_SEED_DATA = {
    mgmt: [
        { id: "1", sl: "1", name: "Central Store Manager", designation: "Manager", enroll: "1001", email: "centralstore@akijglass.com", contact: "01700000000", joining: "2020-01-15", dayOff: "Friday", blood: "B+", address: "Madhabpur, Habiganj" }
    ],
    nonMgmt: [
        { id: "101", sl: "1", name: "Md. Rahim Uddin", designation: "Supervisor", enroll: "2001", contact: "01700000001", joining: "2021-03-10", dayOff: "Friday", blood: "O+", address: "Madhabpur, Habiganj" },
        { id: "102", sl: "2", name: "Md. Karim Mia", designation: "Store Keeper", enroll: "2002", contact: "01700000002", joining: "2022-06-01", dayOff: "Saturday", blood: "A+", address: "Shaistaganj, Habiganj" }
    ],
    overtime: [],
    leave: [],
    docs: []
};

function objectToArray(val) {
    if (!val) return [];
    if (Array.isArray(val)) return val.filter(Boolean);
    return Object.keys(val).map(k => ({ ...val[k], id: String(val[k].id || k) }));
}

function arrayToKeyedObject(arr) {
    const obj = {};
    (arr || []).forEach(item => {
        const key = String(item.id);
        obj[key] = { ...item, id: key };
    });
    return obj;
}

function attachRealtimeListeners() {
    if (!rtdb || listenerAttached) return;
    listenerAttached = true;

    rtdb.ref(SECTION_PASS_PATH).on("value", (snap) => {
        const val = snap.val();
        if (val && typeof val === "string") {
            currentSectionPassword = val;
        } else {
            currentSectionPassword = DEFAULT_SECTION_PASS;
            rtdb.ref(SECTION_PASS_PATH).set(DEFAULT_SECTION_PASS).catch(() => {});
        }
    });

    rtdb.ref(SECTION_DB_PATH).on("value", (snapshot) => {
        const val = snapshot.val();
        if (!val) {
            db = JSON.parse(JSON.stringify(DEFAULT_SEED_DATA));
            rtdb.ref(SECTION_DB_PATH).set({
                initialized: true,
                mgmt: arrayToKeyedObject(db.mgmt),
                nonMgmt: arrayToKeyedObject(db.nonMgmt),
                overtime: {},
                leave: {},
                docs: {}
            }).catch(() => {});
        } else {
            db.mgmt = objectToArray(val.mgmt);
            db.nonMgmt = objectToArray(val.nonMgmt);
            db.overtime = objectToArray(val.overtime);
            db.leave = objectToArray(val.leave);
            db.docs = objectToArray(val.docs);
            if (!val.initialized) {
                rtdb.ref(SECTION_DB_PATH + "/initialized").set(true).catch(() => {});
            }
        }
        renderAll();
    }, (error) => {
        console.warn("Firebase read warning:", error.message);
    });
}

ensureFirebaseReady();
window.addEventListener("load", ensureFirebaseReady);

async function syncSectionToFirebase(nodeName, list) {
    if (!isAdmin) return alert("Please Login as Admin first.");
    if (!ensureFirebaseReady() || !rtdb) {
        return alert("Firebase Database not connected. Please refresh the page and check your internet connection.");
    }
    try {
        await rtdb.ref(SECTION_DB_PATH + "/initialized").set(true);
        await rtdb.ref(SECTION_DB_PATH + "/" + nodeName).set(arrayToKeyedObject(list));
    } catch (err) {
        alert("Cloud Save Error: " + err.message + "\nPlease check Firebase Realtime Database Rules.");
    }
}

function toggleMobileNav() {
    const nav = document.getElementById("nav-menu");
    if (nav) nav.classList.toggle("open");
}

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
            document.getElementById("live-temp").textContent = "Temp: " + data.current.temperature_2m + "°C";
            document.getElementById("live-hum").textContent = "Hum: " + data.current.relative_humidity_2m + "%";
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

const currentMonthStr = new Date().toISOString().slice(0, 7);
["ot-month-filter", "leave-month-filter", "dash-ot-month", "dash-leave-month"].forEach(id => {
    const el = document.getElementById(id);
    if (el && !el.value) el.value = currentMonthStr;
});

document.querySelectorAll(".nav-btn").forEach(btn => {
    btn.addEventListener("click", () => {
        document.querySelectorAll(".nav-btn").forEach(b => b.classList.remove("active"));
        document.querySelectorAll(".content-section").forEach(s => s.classList.remove("active"));
        btn.classList.add("active");
        const target = document.getElementById(btn.dataset.target);
        if (target) target.classList.add("active");

        const navMenu = document.getElementById("nav-menu");
        if (navMenu) navMenu.classList.remove("open");
    });
});

const authBtn = document.getElementById("auth-btn");
const changePassBtn = document.getElementById("change-pass-btn");

authBtn.addEventListener("click", async () => {
    if (isAdmin) {
        isAdmin = false;
        sessionStorage.removeItem("admin_" + SECTION_KEY);
        syncAuthUI();
    } else {
        document.getElementById("login-modal").classList.remove("hidden");
        setTimeout(() => {
            const p = document.getElementById("login-password");
            if (p) p.focus();
        }, 50);
    }
});

changePassBtn.addEventListener("click", () => {
    document.getElementById("change-pass-modal").classList.remove("hidden");
});

async function submitLogin(e) {
    e.preventDefault();
    ensureFirebaseReady();
    const enteredPass = document.getElementById("login-password").value;
    const btn = document.getElementById("login-submit-btn");
    btn.disabled = true;
    btn.textContent = "Verifying...";
    try {
        let serverPass = currentSectionPassword;
        if (rtdb) {
            const snap = await rtdb.ref(SECTION_PASS_PATH).once("value");
            if (snap.val()) serverPass = String(snap.val());
        }
        if (enteredPass === serverPass) {
            isAdmin = true;
            sessionStorage.setItem("admin_" + SECTION_KEY, "true");
            closeModal("login-modal");
            document.getElementById("login-password").value = "";
            syncAuthUI();
        } else {
            alert("Incorrect Section Password! Please try again.");
        }
    } catch (err) {
        if (enteredPass === DEFAULT_SECTION_PASS) {
            isAdmin = true;
            sessionStorage.setItem("admin_" + SECTION_KEY, "true");
            closeModal("login-modal");
            document.getElementById("login-password").value = "";
            syncAuthUI();
        } else {
            alert("Login Error: " + err.message);
        }
    } finally {
        btn.disabled = false;
        btn.textContent = "Login";
    }
}

async function submitChangePassword(e) {
    e.preventDefault();
    if (!isAdmin) return alert("Please login first.");
    ensureFirebaseReady();
    const p1 = document.getElementById("new-password").value;
    const p2 = document.getElementById("confirm-password").value;
    if (p1 !== p2) return alert("Passwords do not match!");
    if (p1.length < 6) return alert("Password must be at least 6 characters.");
    try {
        if (rtdb) {
            await rtdb.ref(SECTION_PASS_PATH).set(p1);
        }
        currentSectionPassword = p1;
        closeModal("change-pass-modal");
        document.getElementById("new-password").value = "";
        document.getElementById("confirm-password").value = "";
        alert("Section Admin password updated successfully!");
    } catch (err) {
        alert("Error updating password: " + err.message);
    }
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
    document.getElementById(id).classList.add("hidden");
}

document.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-action]");
    if (!btn) return;
    const action = btn.getAttribute("data-action");
    const id = String(btn.getAttribute("data-id"));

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

function sortByCustomSL(list) {
    return [...list].sort((a, b) => {
        const numA = parseFloat(a.sl);
        const numB = parseFloat(b.sl);
        if (!isNaN(numA) && !isNaN(numB) && numA !== numB) return numA - numB;
        return String(a.sl || "").localeCompare(String(b.sl || ""), undefined, { numeric: true });
    });
}

function renderEmployees() {
    const sortedMgmt = sortByCustomSL(db.mgmt);
    document.getElementById("mgmt-tbody").innerHTML = sortedMgmt.map((emp, idx) => {
        const displaySL = (emp.sl !== undefined && emp.sl !== "") ? emp.sl : (idx + 1);
        const emailCell = emp.email
            ? '<a href="mailto:' + emp.email + '" style="color:#7dd3fc;text-decoration:underline;">' + emp.email + '</a>'
            : '-';
        return `
            <tr>
                <td>${displaySL}</td>
                <td>${emp.name || ""}</td>
                <td>${emp.designation || ""}</td>
                <td>${emp.enroll || ""}</td>
                <td>${emailCell}</td>
                <td>${emp.contact || ""}</td>
                <td>${emp.joining || ""}</td>
                <td>${emp.dayOff || ""}</td>
                <td>${emp.blood || ""}</td>
                <td>${emp.address || ""}</td>
                <td class="admin-only ${isAdmin ? "" : "hidden"}">
                    <button type="button" class="btn btn-warning btn-sm" data-action="edit-mgmt" data-id="${emp.id}">Edit</button>
                    <button type="button" class="btn btn-danger btn-sm" data-action="remove-mgmt" data-id="${emp.id}">Remove</button>
                </td>
            </tr>
        `;
    }).join("");

    const sortedNonMgmt = sortByCustomSL(db.nonMgmt);
    document.getElementById("non-mgmt-tbody").innerHTML = sortedNonMgmt.map((emp, idx) => {
        const displaySL = (emp.sl !== undefined && emp.sl !== "") ? emp.sl : (idx + 1);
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
            </tr>
        `;
    }).join("");
}

function openEmpModal(type, emp = null) {
    if (!isAdmin) return alert("Please Login as Admin first.");
    document.getElementById("emp-type").value = type;
    document.getElementById("emp-id").value = emp ? String(emp.id) : "";
    document.getElementById("emp-modal-title").textContent = emp ? "Edit Employee" : "Add Employee";

    const list = type === "mgmt" ? db.mgmt : db.nonMgmt;
    const defaultNextSL = String(list.length + 1);
    document.getElementById("emp-sl").value = emp ? (emp.sl !== undefined && emp.sl !== "" ? emp.sl : defaultNextSL) : defaultNextSL;

    const desigSelect = document.getElementById("emp-designation");
    const emailGroup = document.getElementById("emp-email-group");

    if (type === "mgmt") {
        desigSelect.innerHTML = `
            <option value="Manager">Manager</option>
            <option value="Deputy Manager">Deputy Manager</option>
            <option value="Assistant Manager">Assistant Manager</option>
            <option value="Sr. Officer">Sr. Officer</option>
            <option value="Officer">Officer</option>
            <option value="Assistant Officer">Assistant Officer</option>
        `;
        emailGroup.classList.remove("hidden");
        document.getElementById("emp-email").required = true;
    } else {
        desigSelect.innerHTML = `
            <option value="Supervisor">Supervisor</option>
            <option value="Sr. Store Keeper">Sr. Store Keeper</option>
            <option value="Store Keeper">Store Keeper</option>
            <option value="Assistant Store Keeper">Assistant Store Keeper</option>
            <option value="Helper">Helper</option>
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

function normalizeName(str) {
    return String(str || "").trim().replace(/\s+/g, " ").toLowerCase();
}

async function submitEmployeeForm(e) {
    e.preventDefault();
    if (!isAdmin) return alert("Please Login as Admin first.");
    const type = document.getElementById("emp-type").value;
    const id = document.getElementById("emp-id").value;
    const list = type === "mgmt" ? [...db.mgmt] : [...db.nonMgmt];

    const rawName = document.getElementById("emp-name").value.trim().replace(/\s+/g, " ");
    const normNewName = normalizeName(rawName);

    const allManpower = [...db.mgmt, ...db.nonMgmt];
    const duplicateExists = allManpower.some(
        x => normalizeName(x.name) === normNewName && String(x.id) !== String(id)
    );
    if (duplicateExists) {
        return alert('Duplicate Name! "' + rawName + '" already exists in Manpower Management. One name cannot be added more than one time.');
    }

    const record = {
        id: id ? String(id) : String(Date.now()),
        sl: document.getElementById("emp-sl").value.trim(),
        name: rawName,
        designation: document.getElementById("emp-designation").value,
        enroll: document.getElementById("emp-enroll").value.trim(),
        contact: document.getElementById("emp-contact").value.trim(),
        joining: document.getElementById("emp-joining").value,
        dayOff: document.getElementById("emp-dayoff").value,
        blood: document.getElementById("emp-blood").value,
        address: document.getElementById("emp-address").value.trim()
    };

    if (type === "mgmt") {
        const emailVal = document.getElementById("emp-email").value.trim();
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(emailVal)) {
            return alert("Please enter a valid email address (e.g. name@domain.com).");
        }
        record.email = emailVal;
    }

    if (id) {
        const idx = list.findIndex(x => String(x.id) === String(id));
        if (idx !== -1) list[idx] = record;
        else list.push(record);
    } else {
        list.push(record);
    }

    await syncSectionToFirebase(type === "mgmt" ? "mgmt" : "nonMgmt", list);
    closeModal("emp-modal");
}

function editEmp(type, id) {
    const list = type === "mgmt" ? db.mgmt : db.nonMgmt;
    const emp = list.find(x => String(x.id) === String(id));
    if (emp) openEmpModal(type, emp);
}

async function deleteEmp(type, id) {
    if (!isAdmin) return alert("Please Login as Admin first.");
    const key = type === "mgmt" ? "mgmt" : "nonMgmt";
    const updated = db[key].filter(x => String(x.id) !== String(id));
    await syncSectionToFirebase(key, updated);
}

function syncOTEmployeeFields() {
    const empId = String(document.getElementById("ot-emp-select").value);
    const emp = db.nonMgmt.find(e => String(e.id) === empId);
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

    document.getElementById("ot-tbody").innerHTML = filtered.map((ot, idx) => {
        const emp = db.nonMgmt.find(e => String(e.id) === String(ot.empId));
        const name = emp ? emp.name : (ot.empName || "Unknown");
        const designation = emp ? emp.designation : (ot.empDesignation || "-");
        const enroll = emp ? emp.enroll : (ot.empEnroll || "-");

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
    if (!isAdmin) return alert("Please Login as Admin first.");
    if (db.nonMgmt.length === 0) return alert("Please add Non-Management employees first.");

    const sel = document.getElementById("ot-emp-select");
    sel.innerHTML = db.nonMgmt.map(e => '<option value="' + e.id + '">' + e.name + '</option>').join("");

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

async function submitOvertimeForm(e) {
    e.preventDefault();
    if (!isAdmin) return alert("Please Login as Admin first.");
    const id = document.getElementById("ot-id").value;
    const empId = String(document.getElementById("ot-emp-select").value);
    const emp = db.nonMgmt.find(x => String(x.id) === empId) || {};
    const dateVal = document.getElementById("ot-date").value;

    const startTimeVal = document.getElementById("ot-start-time").value;
    const endTimeVal = document.getElementById("ot-end-time").value;

    const toMinutes = (t) => {
        const [h, m] = String(t || "0:0").split(":").map(Number);
        return (h * 60) + m;
    };
    const newStart = toMinutes(startTimeVal);
    let newEnd = toMinutes(endTimeVal);
    if (newEnd <= newStart) newEnd += 24 * 60;

    const otConflict = db.overtime.find(o => {
        if (String(o.id) === String(id)) return false;
        if (String(o.empId) !== empId) return false;
        if (String(o.date || "") !== dateVal) return false;
        const exStart = toMinutes(o.startTime);
        let exEnd = toMinutes(o.endTime);
        if (exEnd <= exStart) exEnd += 24 * 60;
        return newStart < exEnd && newEnd > exStart;
    });

    if (otConflict) {
        return alert(
            "Overtime Overlap! " + (emp.name || "This employee") +
            " already has overtime on " + dateVal +
            " from " + otConflict.startTime + " to " + otConflict.endTime +
            ". Overtime working hours cannot be the same or overlap on the same day."
        );
    }

    const record = {
        id: id ? String(id) : String(Date.now()),
        empId: empId,
        empName: emp.name || "",
        empDesignation: emp.designation || "",
        empEnroll: emp.enroll || "",
        date: dateVal,
        startTime: startTimeVal,
        endTime: endTimeVal,
        hours: parseFloat(document.getElementById("ot-hours").value) || 0,
        remarks: document.getElementById("ot-remarks").value.trim()
    };

    const updated = [...db.overtime];
    if (id) {
        const idx = updated.findIndex(o => String(o.id) === String(id));
        if (idx !== -1) updated[idx] = record;
        else updated.push(record);
    } else {
        updated.push(record);
    }

    if (dateVal && dateVal.length >= 7) {
        const ym = dateVal.slice(0, 7);
        document.getElementById("ot-month-filter").value = ym;
        document.getElementById("dash-ot-month").value = ym;
    }

    await syncSectionToFirebase("overtime", updated);
    closeModal("ot-modal");
}

async function deleteOT(id) {
    if (!isAdmin) return alert("Please Login as Admin first.");
    const updated = db.overtime.filter(o => String(o.id) !== String(id));
    await syncSectionToFirebase("overtime", updated);
}

function getUsedLeaveDays(empId, type, year, excludeLeaveId = null) {
    return db.leave
        .filter(l => String(l.empId) === String(empId) && l.type === type && String(l.from || "").startsWith(year) && String(l.id) !== String(excludeLeaveId))
        .reduce((sum, l) => sum + (Number(l.days) || 0), 0);
}

function calcLeaveDays() {
    const f = document.getElementById("leave-from").value;
    const t = document.getElementById("leave-to").value;
    const previewEl = document.getElementById("leave-days-preview");
    if (!f || !t) {
        previewEl.textContent = "Total Days: 0";
        return 0;
    }

    const startDate = new Date(f + "T00:00:00");
    const endDate = new Date(t + "T00:00:00");
    const diff = Math.round((endDate - startDate) / (1000 * 60 * 60 * 24)) + 1;
    const days = diff > 0 ? diff : 0;

    const empId = String(document.getElementById("leave-emp-select").value || "");
    const type = document.getElementById("leave-type").value;
    const id = document.getElementById("leave-id").value || null;
    const yr = f.slice(0, 4);
    const alreadyUsed = empId ? getUsedLeaveDays(empId, type, yr, id) : 0;

    if (type === "SL") {
        const rem = Math.max(0, 14 - alreadyUsed);
        const exceeds = days > 14 || (alreadyUsed + days) > 14;
        previewEl.style.color = exceeds ? "#dc2626" : "#0f1d30";
        previewEl.textContent = "Total Days: " + days + " (SL Remaining: " + rem + " / 14 days)";
    } else if (type === "CL") {
        const rem = Math.max(0, 10 - alreadyUsed);
        const exceeds = days > 10 || (alreadyUsed + days) > 10;
        previewEl.style.color = exceeds ? "#dc2626" : "#0f1d30";
        previewEl.textContent = "Total Days: " + days + " (CL Remaining: " + rem + " / 10 days)";
    } else if (type === "EL") {
        const rem = Math.max(0, 20 - alreadyUsed);
        const exceeds = days > 20 || (alreadyUsed + days) > 20;
        previewEl.style.color = exceeds ? "#dc2626" : "#0f1d30";
        previewEl.textContent = "Total Days: " + days + " (EL Remaining: " + rem + " / 20 days)";
    } else {
        previewEl.style.color = "#0f1d30";
        previewEl.textContent = "Total Days: " + days + " (LWP - Not fixed)";
    }

    return days;
}

function renderLeave() {
    const monthFilter = document.getElementById("leave-month-filter").value;
    const filtered = monthFilter
        ? db.leave.filter(l => String(l.from || "").startsWith(monthFilter))
        : db.leave;

    document.getElementById("leave-tbody").innerHTML = filtered.map((lv, idx) => {
        const emp = db.nonMgmt.find(e => String(e.id) === String(lv.empId));
        const enroll = emp ? emp.enroll : (lv.empEnroll || "-");
        const name = emp ? emp.name : (lv.empName || "Unknown");
        const designation = emp ? emp.designation : (lv.empDesignation || "-");

        const yr = String(lv.from || "").slice(0, 4);
        const used = getUsedLeaveDays(lv.empId, lv.type, yr);
        let quotaText = "Not fixed";
        if (lv.type === "SL") quotaText = Math.max(0, 14 - used) + " / 14 days left";
        if (lv.type === "CL") quotaText = Math.max(0, 10 - used) + " / 10 days left";
        if (lv.type === "EL") quotaText = Math.max(0, 20 - used) + " / 20 days left";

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
    if (!isAdmin) return alert("Please Login as Admin first.");
    if (db.nonMgmt.length === 0) return alert("Please add Non-Management employees first.");

    const sel = document.getElementById("leave-emp-select");
    sel.innerHTML = db.nonMgmt.map(e => '<option value="' + e.id + '">' + e.name + '</option>').join("");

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

async function submitLeaveForm(e) {
    e.preventDefault();
    if (!isAdmin) return alert("Please Login as Admin first.");
    const id = document.getElementById("leave-id").value || null;
    const empId = String(document.getElementById("leave-emp-select").value);
    const emp = db.nonMgmt.find(x => String(x.id) === empId) || {};
    const type = document.getElementById("leave-type").value;
    const from = document.getElementById("leave-from").value;
    const to = document.getElementById("leave-to").value;
    const days = calcLeaveDays();

    if (days <= 0) return alert("To Date must be on or after From Date.");

    const leaveConflict = db.leave.find(l => {
        if (String(l.id) === String(id)) return false;
        if (String(l.empId) !== empId) return false;
        const exFrom = String(l.from || "");
        const exTo = String(l.to || "");
        return from <= exTo && to >= exFrom;
    });

    if (leaveConflict) {
        return alert(
            "Leave Date Conflict! " + (emp.name || "This employee") +
            " already has " + (leaveConflict.type || "") + " leave from " +
            leaveConflict.from + " to " + leaveConflict.to +
            ". Leave dates cannot repeat or overlap for the same employee."
        );
    }

    const yr = from.slice(0, 4);
    const alreadyUsed = getUsedLeaveDays(empId, type, yr, id);

    if (type === "SL" && (days > 14 || (alreadyUsed + days) > 14)) {
        const remainingSL = Math.max(0, 14 - alreadyUsed);
        return alert("Leave Denied! Leave taken (" + (alreadyUsed + days) + " days) cannot be higher than max SL limit (14 days). Already used: " + alreadyUsed + " days, Remaining: " + remainingSL + " days.");
    }
    if (type === "CL" && (days > 10 || (alreadyUsed + days) > 10)) {
        const remainingCL = Math.max(0, 10 - alreadyUsed);
        return alert("Leave Denied! Leave taken (" + (alreadyUsed + days) + " days) cannot be higher than max CL limit (10 days). Already used: " + alreadyUsed + " days, Remaining: " + remainingCL + " days.");
    }
    if (type === "EL" && (days > 20 || (alreadyUsed + days) > 20)) {
        const remainingEL = Math.max(0, 20 - alreadyUsed);
        return alert("Leave Denied! Earn Leave taken (" + (alreadyUsed + days) + " days) cannot be higher than max EL limit (20 days/yr). Already used: " + alreadyUsed + " days, Remaining: " + remainingEL + " days.");
    }

    const record = {
        id: id ? String(id) : String(Date.now()),
        empId: empId,
        empName: emp.name || "",
        empDesignation: emp.designation || "",
        empEnroll: emp.enroll || "",
        type: type,
        from: from,
        to: to,
        days: days,
        reason: document.getElementById("leave-reason").value.trim()
    };

    const updated = [...db.leave];
    if (id) {
        const idx = updated.findIndex(l => String(l.id) === String(id));
        if (idx !== -1) updated[idx] = record;
        else updated.push(record);
    } else {
        updated.push(record);
    }

    if (from && from.length >= 7) {
        const ym = from.slice(0, 7);
        document.getElementById("leave-month-filter").value = ym;
        document.getElementById("dash-leave-month").value = ym;
    }

    await syncSectionToFirebase("leave", updated);
    closeModal("leave-modal");
}

async function deleteLeave(id) {
    if (!isAdmin) return alert("Please Login as Admin first.");
    const updated = db.leave.filter(l => String(l.id) !== String(id));
    await syncSectionToFirebase("leave", updated);
}

function triggerDocPicker() {
    if (!isAdmin) return alert("Please Login as Admin first.");
    const input = document.getElementById("doc-upload-input");
    input.value = "";
    input.click();
}

function handleDocUpload(event) {
    if (!isAdmin) return alert("Please Login as Admin first.");
    const file = event.target.files[0];
    if (!file) return;

    const maxBytes = 10 * 1024 * 1024;
    if (file.size >= maxBytes) {
        alert("File size must be strictly less than 10MB!");
        event.target.value = "";
        return;
    }

    const reader = new FileReader();
    reader.onload = async function (e) {
        const docId = String(Date.now());
        const docMeta = {
            id: docId,
            name: file.name,
            mimeType: file.type || "application/octet-stream",
            size: (file.size / (1024 * 1024)).toFixed(2) + " MB",
            date: new Date().toLocaleDateString("en-GB"),
            dataUrl: e.target.result
        };

        const updated = [...db.docs, docMeta];
        await syncSectionToFirebase("docs", updated);
    };
    reader.readAsDataURL(file);
    event.target.value = "";
}

function base64ToArrayBuffer(base64) {
    const binaryString = atob(base64);
    const len = binaryString.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
        bytes[i] = binaryString.charCodeAt(i);
    }
    return bytes.buffer;
}

function viewDoc(id) {
    const doc = db.docs.find(d => String(d.id) === String(id));
    if (!doc || !doc.dataUrl) {
        return alert("Document preview not available.");
    }

    const modal = document.getElementById("doc-view-modal");
    const titleEl = document.getElementById("doc-view-title");
    const bodyEl = document.getElementById("doc-view-body");

    titleEl.textContent = "Preview: " + doc.name;
    bodyEl.innerHTML = "";

    const nameLower = doc.name.toLowerCase();
    const parts = doc.dataUrl.split(",");
    const base64Data = parts[1] || "";

    if (nameLower.endsWith(".xlsx") || nameLower.endsWith(".xls") || nameLower.endsWith(".csv")) {
        try {
            const buffer = base64ToArrayBuffer(base64Data);
            const workbook = XLSX.read(buffer, { type: "array" });
            let html = "";
            workbook.SheetNames.forEach(sheetName => {
                const ws = workbook.Sheets[sheetName];
                const tableHtml = XLSX.utils.sheet_to_html(ws, { editable: false });
                html += '<div class="preview-sheet-title">Sheet: ' + sheetName + '</div>' + tableHtml;
            });
            bodyEl.innerHTML = html;
            bodyEl.querySelectorAll("table").forEach(t => t.classList.add("preview-table"));
        } catch (err) {
            bodyEl.innerHTML = '<p style="color:#dc2626;padding:12px;">Unable to render spreadsheet preview.</p>';
        }
    } else if (nameLower.endsWith(".pdf") || doc.dataUrl.startsWith("data:application/pdf")) {
        const iframe = document.createElement("iframe");
        iframe.src = doc.dataUrl + "#toolbar=0&navpanes=0";
        bodyEl.appendChild(iframe);
    } else if (doc.dataUrl.startsWith("data:image/")) {
        const img = document.createElement("img");
        img.src = doc.dataUrl;
        img.alt = doc.name;
        bodyEl.appendChild(img);
    } else if (doc.dataUrl.startsWith("data:text/") || nameLower.endsWith(".txt") || nameLower.endsWith(".json") || nameLower.endsWith(".log")) {
        const pre = document.createElement("pre");
        pre.style.whiteSpace = "pre-wrap";
        pre.style.color = "#0f172a";
        pre.textContent = atob(base64Data);
        bodyEl.appendChild(pre);
    } else {
        bodyEl.innerHTML = '<div style="padding:20px;color:#0f172a;"><strong>' + doc.name + '</strong> (' + doc.size + ')<br><br>In-browser preview is not supported for this file format. Use the Download button in the table to open it in its native app.</div>';
    }

    modal.classList.remove("hidden");
}

function closeDocViewModal() {
    document.getElementById("doc-view-body").innerHTML = "";
    document.getElementById("doc-view-modal").classList.add("hidden");
}

function renderDocs() {
    document.getElementById("docs-tbody").innerHTML = db.docs.map((doc, idx) => `
        <tr>
            <td>${idx + 1}</td>
            <td>${doc.name || "Untitled"}</td>
            <td>${doc.size || "-"}</td>
            <td>${doc.date || "-"}</td>
            <td class="actions-col-right">
                <div class="actions-group-right">
                    <button type="button" class="btn btn-info btn-sm" data-action="view-doc" data-id="${doc.id}">View</button>
                    <a href="${doc.dataUrl || '#'}" download="${doc.name}" class="btn btn-success btn-sm">Download</a>
                    <button type="button" class="btn btn-danger btn-sm admin-only ${isAdmin ? "" : "hidden"}" data-action="remove-doc" data-id="${doc.id}">Remove</button>
                </div>
            </td>
        </tr>
    `).join("");
}

async function deleteDoc(id) {
    if (!isAdmin) return alert("Please Login as Admin first.");
    const updated = db.docs.filter(d => String(d.id) !== String(id));
    await syncSectionToFirebase("docs", updated);
}

let otChartInstance = null;
let leaveChartInstance = null;

const MONTH_SHORT_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const PIE_COLORS_07 = [
    "rgba(56, 189, 248, 0.7)", "rgba(244, 63, 94, 0.7)", "rgba(245, 158, 11, 0.7)",
    "rgba(16, 185, 129, 0.7)", "rgba(129, 140, 248, 0.7)", "rgba(236, 72, 153, 0.7)",
    "rgba(20, 184, 166, 0.7)", "rgba(249, 115, 22, 0.7)", "rgba(168, 85, 247, 0.7)",
    "rgba(132, 204, 22, 0.7)", "rgba(6, 182, 212, 0.7)", "rgba(234, 179, 8, 0.7)"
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
                backgroundColor: PIE_COLORS_07.slice(0, otLabels.length),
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
                backgroundColor: PIE_COLORS_07.slice(0, leaveLabels.length),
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

function exportTableToExcel(type) {
    let rows = [];
    let fileName = "";

    if (type === "mgmt") {
        fileName = "Central_Store_Management_Manpower.xlsx";
        rows = sortByCustomSL(db.mgmt).map((e, i) => ({
            SL: (e.sl !== undefined && e.sl !== "") ? e.sl : (i + 1),
            Name: e.name, Designation: e.designation, Enroll: e.enroll,
            Email: e.email, Contact: e.contact, Joining_Date: e.joining,
            Day_Off: e.dayOff, Blood_Group: e.blood, Permanent_Address: e.address
        }));
    } else if (type === "non-mgmt") {
        fileName = "Central_Store_Non_Management_Manpower.xlsx";
        rows = sortByCustomSL(db.nonMgmt).map((e, i) => ({
            SL: (e.sl !== undefined && e.sl !== "") ? e.sl : (i + 1),
            Name: e.name, Designation: e.designation, Enroll: e.enroll,
            Contact: e.contact, Joining_Date: e.joining,
            Day_Off: e.dayOff, Blood_Group: e.blood, Permanent_Address: e.address
        }));
    } else if (type === "overtime") {
        const m = document.getElementById("ot-month-filter").value;
        fileName = "Central_Store_Overtime_Records_" + (m || "All") + ".xlsx";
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
        fileName = "Central_Store_Leave_Records_" + (m || "All") + ".xlsx";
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
    XLSX.utils.book_append_sheet(wb, ws, "Records");
    XLSX.writeFile(wb, fileName);
}

function renderAll() {
    renderEmployees();
    renderOvertime();
    renderLeave();
    renderDocs();
    updateDashboard();
}

syncAuthUI();
