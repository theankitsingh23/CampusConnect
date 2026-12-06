# CampusConnect 🎓

**Campus Placement Management System**

CampusConnect is a full-stack web application designed to centralize and streamline campus placement workflows. Students can browse placement drives, verify CGPA and deadline eligibility, apply to eligible opportunities, and track application statuses, while placement coordinators can publish drives, monitor statistics, and manage applicants.

---

## ✨ Features

### 👨‍🎓 Student Module
- Secure student registration and login (Spring Security + BCrypt)
- Academic profile management (Branch & CGPA updates with live eligibility recalculation)
- Browse active placement drives with automatic eligibility checks (CGPA + deadline)
- One-click application with duplicate-application prevention
- Real-time application status tracking (`APPLIED`, `SHORTLISTED`, `REJECTED`)

### 👨‍💼 Coordinator Module
- Role-protected coordinator dashboard with live placement metrics
- Create, view, and delete placement drives
- View applicant lists per drive with student academic details
- Update application statuses (`APPLIED`, `SHORTLISTED`, `REJECTED`)

---

## 🛠️ Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Backend** | Java 21, Spring Boot 4.1.3 |
| **Security** | Spring Security (Session Auth, RBAC, Cookie CSRF, BCrypt) |
| **Data & ORM** | Spring Data JPA, Hibernate, MySQL 8 |
| **Frontend** | HTML5, Tailwind CSS, Custom CSS3, Vanilla JavaScript (Modular) |
| **Build Tool** | Maven (via Maven Wrapper) |

---

## 🏗️ Project Structure

```text
campusconnect/
├── .mvn/
├── src/
│   ├── main/
│   │   ├── java/com/campusconnect/
│   │   │   ├── config/
│   │   │   │   ├── DataSeeder.java
│   │   │   │   └── SecurityConfig.java
│   │   │   ├── controller/
│   │   │   │   ├── AuthController.java
│   │   │   │   ├── CoordinatorController.java
│   │   │   │   └── StudentController.java
│   │   │   ├── entity/
│   │   │   ├── repository/
│   │   │   ├── service/
│   │   │   └── CampusconnectApplication.java
│   │   └── resources/
│   │       ├── static/
│   │       │   ├── css/style.css
│   │       │   ├── js/
│   │       │   │   ├── app.js
│   │       │   │   ├── auth.js
│   │       │   │   ├── coordinator.js
│   │       │   │   └── student.js
│   │       │   └── index.html
│   │       └── application.properties
│   └── test/
├── .gitignore
├── mvnw
├── mvnw.cmd
├── pom.xml
└── README.md
```

---

## ⚙️ Getting Started

### Prerequisites
- **JDK 21**
- **MySQL Server 8.x**
- **Git**

*(Maven is bundled via `mvnw` / `mvnw.cmd`—no separate installation required.)*

### 1. Clone the Repository
```bash
git clone https://github.com/theankitsingh23/CampusConnect.git
cd CampusConnect
```

### 2. Create the MySQL Database
Run in MySQL Workbench or CLI:
```sql
CREATE DATABASE campusconnect;
```

### 3. Set Environment Variables
Credentials are loaded from environment variables to keep secrets out of version control.

**Windows (PowerShell):**
```powershell
$env:DB_PASSWORD = Read-Host "Enter your MySQL root password"
$env:COORDINATOR_EMAIL = "admin@campus.edu"
$env:COORDINATOR_PASSWORD = Read-Host "Enter coordinator password"
```

**Linux / macOS:**
```bash
export DB_PASSWORD="your_mysql_password"
export COORDINATOR_EMAIL="admin@campus.edu"
export COORDINATOR_PASSWORD="your_coordinator_password"
```

### 4. Run the Application
**Windows:**
```powershell
.\mvnw.cmd spring-boot:run
```

**Linux / macOS:**
```bash
./mvnw spring-boot:run
```

### 5. Open in Browser
Navigate to `http://localhost:8080`. Register as a student or sign in with the coordinator credentials configured above.

---

## 🔐 Security Highlights
- **Password Hashing:** BCrypt via Spring Security `PasswordEncoder`.
- **Role-Based Access Control (RBAC):** `/api/student/**` restricted to `ROLE_STUDENT`; `/api/coordinator/**` restricted to `ROLE_COORDINATOR`.
- **CSRF Protection:** Cookie-based CSRF tokens (`XSRF-TOKEN` / `X-XSRF-TOKEN`) enforced on all state-changing requests.
- **Data Integrity:** Composite `UNIQUE` constraint (`uk_student_drive`) prevents duplicate applications per student per drive.
- **Secret Management:** Database and seeded coordinator credentials are injected via environment variables.

---

## 🚀 Future Enhancements
- Cloud deployment with managed MySQL
- Resume upload and attachment per application
- Automated email notifications on status updates
- Drive search, filtering, and exportable placement reports

---

## 👨‍💻 Author
**Ankit Gaurav**  
B.Tech Computer Science and Engineering

---

## 🎨 UI v2 (redesign)
- New "Doon Valley" look: pine, marigold and river-blue palette with light and dark themes (Bricolage Grotesque + DM Sans).
- Sign-in screen with a live CGPA eligibility slider, password strength meter and show/hide password.
- Student: greeting and stat tiles, search / filter chips / sort, saved drives, CGPA-gap meter on every drive, "what if my CGPA changes" simulator, confirm dialogs.
- Coordinator: animated stats, pipeline donut, applicants-by-branch bars, drag-and-drop applicant board, search and CGPA filter, CSV export.
- Backend and API are unchanged; `app.js` and `auth.js` are untouched.


## Planner tab (v3)
Student Planner tab: deadline calendar from live drives, prep checklist with progress and daily streak, 25/5 focus timer. Progress is stored in the browser (localStorage).

## Smart layer (v4)
- Student: "Top picks" strip (best-paying drives you can apply to now) and a confetti celebration when a new shortlist arrives.
- Coordinator: "Needs your attention" panel (drives closing with no applicants, applicants waiting over 5 days, closed drives with pending applicants), each jumping to the pipeline.
