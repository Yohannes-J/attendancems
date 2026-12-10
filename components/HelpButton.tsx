"use client";

import { useState, useMemo } from "react";
import Modal from "./Modal";

type Role = "admin" | "head" | "teacher";

interface Step {
  label: string;
  detail: string;
  tags?: string[]; // extra search keywords
}

interface Section {
  title: string;
  icon: string;
  steps: Step[];
}

// ── Content ──────────────────────────────────────────────────────────────────

const adminGuide: Section[] = [
  {
    title: "First-time setup",
    icon: "🚀",
    steps: [
      {
        label: "Seed the first admin account",
        detail: "Hit POST /api/seed once from a REST client or browser. It creates admin@school.com / admin123. Change the password immediately after first login.",
        tags: ["seed", "first login", "password"],
      },
      {
        label: "Add Schools",
        detail: "Admin → Schools → Add School. A school is the top-level organisational unit (e.g. 'School of Technology'). Every department must belong to a school.",
      },
      {
        label: "Add Departments",
        detail: "Admin → Departments → Add Department, then link it to a school (e.g. 'Software Engineering' under 'School of Technology').",
      },
      {
        label: "Create & activate a Semester",
        detail: "Admin → Semesters → Add Semester, fill in name, academic year, and date range, then click Activate. Only one semester can be active at a time. Courses and auto-enrolment follow the ACTIVE semester.",
        tags: ["semester", "activate", "academic year"],
      },
      {
        label: "Register Teachers and Department Heads",
        detail: "Admin → Teachers → Add. Choose Role = Teacher for a regular teacher, or Role = Department Head and select the department. Each account gets a login email + password.",
        tags: ["teacher", "head", "role", "account"],
      },
      {
        label: "Add extra Admin accounts",
        detail: "Admin → Admins → Add Admin if you need more than one administrator.",
      },
    ],
  },
  {
    title: "Courses & schedules",
    icon: "📚",
    steps: [
      {
        label: "Create a course",
        detail: "Admin → Courses → Add Course. Choose the department, the semester (pick the active one), and the teacher assigned to it.",
        tags: ["course", "add", "create"],
      },
      {
        label: "Set the weekly schedule",
        detail: "In the course form, add one or more schedule slots (day + time). The attendance grid only allows marking on these scheduled weekdays — other columns show a dash.",
        tags: ["schedule", "day", "time", "weekday"],
      },
      {
        label: "Assign Courses to a group of students",
        detail: "Admin → Assign Courses: pick Department → Year → Section, tick the courses, click Assign. This replaces the enrolled-course list for all students in that group at once. Use this every semester or whenever a year/section needs a different set of courses.",
        tags: ["assign", "enrol", "enrollment", "group", "section", "year", "batch"],
      },
    ],
  },
  {
    title: "Students",
    icon: "🎓",
    steps: [
      {
        label: "Add a student manually",
        detail: "Admin → Students → pick a department card → Add Student. Name and Student ID are required; email, phone, dorm number are optional.",
        tags: ["add", "register", "manual"],
      },
      {
        label: "Import students from Excel / CSV",
        detail: "Admin → Students → Import. Download the template, fill in Name, StudentID, Email, Year, Section, Department, School columns (Department & School are used to route each row to the right dept). Upload the file, review the preview, then click Import.",
        tags: ["import", "excel", "csv", "bulk", "upload", "template"],
      },
      {
        label: "Year (batch) and Section",
        detail: "Year options: 1st Year – 5th Year. Sections are numbered 1, 2, 3 …. Same course can be shared by multiple sections — use the section filter in the attendance grid to mark them separately.",
        tags: ["batch", "year", "section", "group"],
      },
      {
        label: "Filter students",
        detail: "Inside a department's student list use the Year and Section dropdowns to narrow the view. Data is fetched from the server for the selected combination — not loaded all at once.",
        tags: ["filter", "search", "section", "year"],
      },
      {
        label: "Pagination",
        detail: "Change 'N / page' dropdown (8, 10, 15, 25, 50) to control how many students appear per page. The page resets when you change the size.",
        tags: ["pagination", "page size", "per page"],
      },
    ],
  },
  {
    title: "Monitoring & reports",
    icon: "📊",
    steps: [
      {
        label: "Admin dashboard overview",
        detail: "The dashboard shows live counts: Schools, Departments, Courses, Teachers, Students, Admins. These are always up to date.",
      },
      {
        label: "Per-department view",
        detail: "Department Heads have their own dashboard scoped to their department — low-attendance students, per-course stats, today's attendance.",
      },
    ],
  },
];

const headGuide: Section[] = [
  {
    title: "Your department at a glance",
    icon: "🏠",
    steps: [
      {
        label: "Dashboard stats",
        detail: "Head → Dashboard shows: total students, teachers, courses, and sections; today's present/absent/%; overall attendance % with a colour bar; students below 75% attendance; and a course-by-course overview — all scoped exclusively to your department.",
        tags: ["dashboard", "stats", "overview"],
      },
      {
        label: "Low-attendance list",
        detail: "The red table on the dashboard lists every student whose overall attendance is below 75%, sorted from lowest to highest. Use it for follow-up.",
        tags: ["low attendance", "below 75", "at risk"],
      },
    ],
  },
  {
    title: "Managing students",
    icon: "🎓",
    steps: [
      {
        label: "Add a student",
        detail: "Head → Students → Add Student. The department is fixed to yours automatically — you cannot accidentally add a student to another department.",
        tags: ["add", "register"],
      },
      {
        label: "Import students from Excel",
        detail: "Head → Students → Import. Download the template (no Department column needed — your department is applied automatically), fill in Name, StudentID, Email, Year, Section, then upload and confirm.",
        tags: ["import", "excel", "bulk", "template", "upload"],
      },
      {
        label: "Edit or delete a student",
        detail: "Click Edit on any student row to update name, ID, email, year, section, or dorm details. Delete removes the student and all their attendance records.",
        tags: ["edit", "update", "delete", "remove"],
      },
      {
        label: "Filter by Year and Section",
        detail: "Use the Year and Section dropdowns above the student list to load only e.g. '3rd Year Section 2'. The data is fetched per combination — not all students at once.",
        tags: ["filter", "year", "section", "batch"],
      },
    ],
  },
  {
    title: "Managing courses",
    icon: "📚",
    steps: [
      {
        label: "Create a course",
        detail: "Head → Courses → Add Course. Choose the semester, assign a teacher from your department, and add weekly schedule slots. The department is locked to yours.",
        tags: ["add", "create", "course"],
      },
      {
        label: "Edit or delete a course",
        detail: "Edit updates the name, code, teacher, semester, or schedule. Delete removes the course — attendance records for that course remain in the database.",
        tags: ["edit", "delete", "schedule"],
      },
      {
        label: "Assign courses to a student group",
        detail: "Head → Assign Courses: pick Year and/or Section, tick the courses, click Assign. This replaces the enrolled-course list for every student in that group.",
        tags: ["assign", "enrol", "group", "section", "year"],
      },
    ],
  },
  {
    title: "Managing teachers",
    icon: "👨‍🏫",
    steps: [
      {
        label: "Add a teacher",
        detail: "Head → Teachers → Add. School and department are filled automatically from your department. Enter name, email, and a password. The teacher can log in immediately.",
        tags: ["add", "register", "account"],
      },
      {
        label: "Edit a teacher",
        detail: "You can update name and email of teachers whose courses are in your department. You cannot change roles, delete other heads, or move a teacher to a different department.",
        tags: ["edit", "update"],
      },
    ],
  },
];

const teacherGuide: Section[] = [
  {
    title: "Dashboard",
    icon: "📊",
    steps: [
      {
        label: "Today's attendance card",
        detail: "Shows total Present, Absent, and attendance % for today across all your courses. Numbers appear as soon as you save attendance and return to the dashboard.",
        tags: ["today", "present", "absent", "stats"],
      },
      {
        label: "This Month card",
        detail: "Totals present/absent and overall % for every recorded class day of the current month, with a per-course mini-bar chart.",
        tags: ["monthly", "month", "total"],
      },
      {
        label: "My Courses",
        detail: "Lists every course assigned to you in the active semester. Click Mark Attendance to jump straight to that course's grid.",
        tags: ["courses", "assigned", "mark"],
      },
    ],
  },
  {
    title: "Marking attendance",
    icon: "✅",
    steps: [
      {
        label: "Open the attendance grid",
        detail: "Teacher → Attendance. Pick the Course, Month, and Year from the dropdowns. The grid shows one column per day of the month.",
        tags: ["grid", "open", "navigate"],
      },
      {
        label: "Class days vs non-class days",
        detail: "Only columns that match your course's scheduled weekdays are interactive. Non-class days show a dash (—). Future days show ○ and are locked.",
        tags: ["scheduled", "weekday", "locked", "future"],
      },
      {
        label: "Edit window — today and yesterday only",
        detail: "Checkboxes appear only for today and yesterday. The date is computed on the SERVER (Africa/Addis Ababa timezone) so mobile and desktop always agree — a device with a wrong clock cannot mark a future date.",
        tags: ["edit window", "today", "yesterday", "timezone", "server"],
      },
      {
        label: "Filter by Year or Section",
        detail: "If the course has students from multiple years or sections, use the Year and Section dropdowns to show one group at a time. Saving only writes the visible group, so you can mark Section 1 then Section 2 separately.",
        tags: ["filter", "year", "section", "batch", "group"],
      },
      {
        label: "Bulk-mark a whole day",
        detail: "Click the small green button above a day column to mark everyone present, or the red button to mark everyone absent. These only affect editable days.",
        tags: ["bulk", "all present", "all absent", "column"],
      },
      {
        label: "Bulk-mark one student",
        detail: "Click ✓ or ✗ next to a student's name to set all their editable class days to present or absent at once.",
        tags: ["bulk", "row", "student"],
      },
      {
        label: "Save attendance",
        detail: "Click Save Attendance. If nothing is ticked, a warning toast appears asking you to tick at least one student. The server validates the date window, so stale or future saves are silently rejected.",
        tags: ["save", "warning", "validation"],
      },
    ],
  },
  {
    title: "Quick Mark",
    icon: "⚡",
    steps: [
      {
        label: "What is Quick Mark?",
        detail: "Quick Mark saves time when most students share the same status. Instead of ticking all 40 present students, tick only the 10 absent ones and let the system fill the rest.",
        tags: ["quick", "fast", "minority", "majority"],
      },
      {
        label: "Most students are present — mark absents",
        detail: "Click Quick Mark → choose 'Present' (majority) → tick the absent students → click 'Start 3h Timer'. After 3 hours, the remaining students are automatically marked present and attendance is saved.",
        tags: ["absent", "3 hours", "timer", "auto"],
      },
      {
        label: "Most students are absent — mark presents",
        detail: "Click Quick Mark → choose 'Absent' (majority) → tick the present students → click 'Start 5h Timer'. After 5 hours, the remaining students are automatically marked absent and saved.",
        tags: ["present", "5 hours", "timer", "auto"],
      },
      {
        label: "Apply Now",
        detail: "If you don't want to wait for the timer, click 'Apply Now' — this fills in the attendance immediately without saving. Then review and click Save Attendance.",
        tags: ["apply", "now", "instant", "skip timer"],
      },
      {
        label: "Timer persists across refreshes",
        detail: "The countdown is stored in the browser's localStorage. If you refresh or navigate away, the timer keeps running and auto-saves when it expires.",
        tags: ["refresh", "persist", "localStorage"],
      },
    ],
  },
  {
    title: "Close & reopen attendance",
    icon: "🔒",
    steps: [
      {
        label: "Close attendance for a course",
        detail: "Click the 'Active — Close' button in the top-right of the attendance grid. A confirmation banner appears — click 'Yes, Close'. Once closed, saving and marking are disabled for that course.",
        tags: ["close", "lock", "disable"],
      },
      {
        label: "Reopen attendance",
        detail: "Click 'Closed — Reopen' (the orange button) or the 'Reopen Now' shortcut in the orange banner. No confirmation needed — it reopens immediately.",
        tags: ["reopen", "unlock", "open"],
      },
      {
        label: "Closed state persists",
        detail: "The closed/open state is saved in the database. Refreshing the page or switching courses and back will show the correct state.",
        tags: ["persist", "database", "refresh"],
      },
    ],
  },
  {
    title: "Export to Excel",
    icon: "📥",
    steps: [
      {
        label: "Export the attendance report",
        detail: "Click Export Excel in the top-right of the attendance grid. The file is generated in the browser — no server round-trip needed.",
        tags: ["export", "download", "xlsx", "report"],
      },
      {
        label: "What is included",
        detail: "The report includes: Department, School, Course, Month, Year, Section filters applied. Columns are only real class days (no weekends or future dates). Each student row shows P/A per day, total Present, Absent, and Attendance %. An Overall summary row is at the bottom.",
        tags: ["columns", "class days", "present", "absent", "summary", "department"],
      },
      {
        label: "Filename",
        detail: "The file is named automatically: Dept_CourseCode_Month_Year_Year_secSection.xlsx — e.g. Software_Engineering_CS301_December_2026_3rdYear_sec1.xlsx",
        tags: ["filename", "name"],
      },
    ],
  },
];

// ── Role config ───────────────────────────────────────────────────────────────

const roleConfig: Record<Role, { label: string; icon: string; color: string; border: string; guide: Section[] }> = {
  admin: {
    label: "Admin",
    icon: "🛡️",
    color: "bg-indigo-600 text-white",
    border: "border-indigo-600",
    guide: adminGuide,
  },
  head: {
    label: "Department Head",
    icon: "🧑‍💼",
    color: "bg-purple-600 text-white",
    border: "border-purple-600",
    guide: headGuide,
  },
  teacher: {
    label: "Teacher",
    icon: "👨‍🏫",
    color: "bg-green-700 text-white",
    border: "border-green-700",
    guide: teacherGuide,
  },
};

// ── Component ─────────────────────────────────────────────────────────────────

export default function HelpButton({ role }: { role?: Role }) {
  const [open, setOpen] = useState(false);
  const [activeRole, setActiveRole] = useState<Role>(role ?? "admin");
  const [search, setSearch] = useState("");
  const [expandedSection, setExpandedSection] = useState<string | null>(null);

  const guide = roleConfig[activeRole].guide;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return guide;
    return guide
      .map((section) => ({
        ...section,
        steps: section.steps.filter(
          (s) =>
            s.label.toLowerCase().includes(q) ||
            s.detail.toLowerCase().includes(q) ||
            (s.tags ?? []).some((t) => t.includes(q))
        ),
      }))
      .filter((s) => s.steps.length > 0);
  }, [guide, search]);

  function handleOpen() {
    if (role) setActiveRole(role);
    setSearch("");
    setExpandedSection(null);
    setOpen(true);
  }

  return (
    <>
      <button
        onClick={handleOpen}
        className="bg-indigo-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-indigo-700 transition-colors flex items-center gap-2"
      >
        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
            d="M8.228 9c.549-1.165 2.03-2 3.772-2 2.21 0 4 1.343 4 3 0 1.4-1.278 2.575-3.006 2.907-.542.104-.994.55-.994 1.093m0 3h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
        Help
      </button>

      <Modal open={open} title="Help & Guide" onClose={() => setOpen(false)}>
        <div className="space-y-4">

          {/* Role tabs — hidden if the button was given a fixed role */}
          {!role && (
            <div className="flex gap-2 flex-wrap">
              {(Object.keys(roleConfig) as Role[]).map((r) => {
                const cfg = roleConfig[r];
                const active = activeRole === r;
                return (
                  <button
                    key={r}
                    onClick={() => { setActiveRole(r); setSearch(""); setExpandedSection(null); }}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium border-2 transition-colors ${
                      active ? `${cfg.color} ${cfg.border}` : `border-gray-200 text-gray-600 hover:border-gray-300`
                    }`}
                  >
                    <span>{cfg.icon}</span> {cfg.label}
                  </button>
                );
              })}
            </div>
          )}

          {/* Role badge when fixed */}
          {role && (
            <div className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-semibold ${roleConfig[role].color}`}>
              <span>{roleConfig[role].icon}</span> {roleConfig[role].label} Guide
            </div>
          )}

          {/* Search */}
          <div className="relative">
            <svg className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
            <input
              type="text"
              value={search}
              onChange={(e) => { setSearch(e.target.value); setExpandedSection(null); }}
              placeholder={`Search ${roleConfig[activeRole].label} guide…`}
              className="w-full pl-9 pr-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
            {search && (
              <button onClick={() => setSearch("")} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 text-lg leading-none">×</button>
            )}
          </div>

          {/* Results count when searching */}
          {search && (
            <p className="text-xs text-gray-400">
              {filtered.reduce((n, s) => n + s.steps.length, 0)} result{filtered.reduce((n, s) => n + s.steps.length, 0) !== 1 ? "s" : ""} for &quot;{search}&quot;
            </p>
          )}

          {/* Guide sections */}
          {filtered.length === 0 ? (
            <p className="text-sm text-gray-400 py-6 text-center">No results found. Try different keywords.</p>
          ) : (
            <div className="space-y-3">
              {filtered.map((section) => {
                const isExpanded = expandedSection === section.title || Boolean(search);
                return (
                  <div key={section.title} className="border border-gray-100 rounded-xl overflow-hidden">
                    {/* Section header — collapsible */}
                    <button
                      onClick={() => !search && setExpandedSection(isExpanded ? null : section.title)}
                      className="w-full flex items-center justify-between px-4 py-3 bg-gray-50 hover:bg-gray-100 transition-colors text-left"
                    >
                      <span className="flex items-center gap-2 text-sm font-semibold text-gray-800">
                        <span className="text-base">{section.icon}</span>
                        {section.title}
                        <span className="text-xs font-normal text-gray-400 ml-1">
                          {section.steps.length} step{section.steps.length !== 1 ? "s" : ""}
                        </span>
                      </span>
                      {!search && (
                        <svg
                          className={`w-4 h-4 text-gray-400 transition-transform ${isExpanded ? "rotate-180" : ""}`}
                          fill="none" viewBox="0 0 24 24" stroke="currentColor"
                        >
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                        </svg>
                      )}
                    </button>

                    {/* Steps */}
                    {isExpanded && (
                      <ol className="divide-y divide-gray-50">
                        {section.steps.map((s, i) => (
                          <li key={i} className="flex gap-3 items-start px-4 py-3">
                            <span className="w-5 h-5 shrink-0 bg-indigo-100 text-indigo-700 text-xs font-semibold rounded-full flex items-center justify-center mt-0.5">
                              {i + 1}
                            </span>
                            <div>
                              <p className="text-sm font-medium text-gray-900">{s.label}</p>
                              <p className="text-xs text-gray-500 mt-0.5 leading-relaxed">{s.detail}</p>
                            </div>
                          </li>
                        ))}
                      </ol>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          <p className="text-xs text-gray-400 text-center pt-1">
            Tip: use the search box to find anything across this guide instantly.
          </p>
        </div>
      </Modal>
    </>
  );
}
