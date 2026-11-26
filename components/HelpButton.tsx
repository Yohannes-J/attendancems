"use client";

import { useState } from "react";
import Modal from "./Modal";

const flows: { title: string; icon: string; steps: { label: string; detail: string }[] }[] = [
  {
    title: "First-time setup (Admin)",
    icon: "🚀",
    steps: [
      { label: "Create the first admin", detail: "Run POST /api/seed once, or use the seeded admin account, then log in at /login with the admin role." },
      { label: "Add Schools", detail: "Admin → Schools → Add School. A school is the top level of the institution (e.g. School of Technology)." },
      { label: "Add Departments", detail: "Admin → Departments → Add Department, and link it to a school (e.g. Software Engineering under School of Technology)." },
      { label: "Create Semesters", detail: "Admin → Semesters → Add Semester, then activate the current one. Courses and student auto-enrollment follow the ACTIVE semester." },
      { label: "Register Teachers", detail: "Admin → Teachers → Add Teacher. This creates their login (email + password) with the teacher role." },
      { label: "Create Admins (optional)", detail: "Admin → Admins → Add Admin for additional management accounts." },
    ],
  },
  {
    title: "Courses & schedule (Admin)",
    icon: "📚",
    steps: [
      { label: "Add a course", detail: "Admin → Courses → Add Course. Choose the department and the teacher who will handle it." },
      { label: "Assign the semester", detail: "Pick the active semester so the course only appears for the students and teacher of that semester." },
      { label: "Set the weekly schedule", detail: "Add class days (e.g. Monday, Thursday) and times. Attendance can only be marked on scheduled weekdays." },
    ],
  },
  {
    title: "Students, Year (batch) & Section (Admin)",
    icon: "🎓",
    steps: [
      { label: "Register a student", detail: "Admin → Students → pick a department card → Add Student. Name and Student ID are required; email is optional." },
      { label: "Assign Year and Section", detail: "Choose the Year (1st–5th) and Section (A–F), e.g. 4th Year Section A and 4th Year Section B for the same software engineering class." },
      { label: "Auto-enrollment on student create", detail: "When a student is created, the system still auto-assigns all active-semester courses of their department — the Assign Courses page lets you change that at any time." },
      { label: "Assign Courses page", detail: "Admin → Assign Courses (or Head → Assign Courses): pick a Department, Year and/or Section, check the courses you want, then click Assign. This replaces the enrolled course list for every student in that group at once. Use it whenever a year/section needs a different set of courses." },
      { label: "Browse filtered", detail: "The students list is fetched per department + Year + Section — never the whole school at once. Use the Year and Section filters above the table." },
    ],
  },
  {
    title: "Marking attendance (Teacher)",
    icon: "✅",
    steps: [
      { label: "Open the grid", detail: "Teacher → Attendance. Pick the course, month, and year. The grid shows every day of the month as a column." },
      { label: "Class days only", detail: "Only columns matching the course's scheduled weekdays can be ticked; other days show a dash." },
      { label: "Editable window", detail: "Today and yesterday are editable (computed on the SERVER in the institution's timezone, so mobile and desktop always agree). Older days lock automatically and show the saved value." },
      { label: "Year / Section filter", detail: "If the course mixes groups, choose e.g. 4th Year Section A, mark and save, then switch to Section B. Saving only writes the visible group." },
      { label: "Bulk tools", detail: "The small green/red buttons above each day column mark everyone present/absent; the ✓/✗ next to a name mark all elapsed days for that student." },
      { label: "Save", detail: "Click Save Attendance. The API re-checks the date window on the server, so a device with a wrong clock can never write future or stale dates." },
    ],
  },
  {
    title: "Attendance statistics (Teacher dashboard)",
    icon: "📊",
    steps: [
      { label: "Today's card", detail: "Teacher → Dashboard shows Present, Absent, and the attendance percentage for today across all courses, with per-course bars." },
      { label: "Monthly card", detail: "The This Month card totals present/absent and the percentage for every recorded class day of the current month." },
      { label: "Live updates", detail: "Numbers refresh from /api/attendance/summary every time the dashboard loads — mark attendance, come back, and today's totals are there." },
    ],
  },
  {
    title: "Department Head",
    icon: "🧑‍💼",
    steps: [
      { label: "Create a head", detail: "Admin → Teachers → Add, choose Role = Department Head and select the department. That account logs into /head instead of /teacher." },
      { label: "Dashboard", detail: "Shows total students, teachers, courses, sections, today's attendance, overall attendance percentage, students below 75%, and a per-course overview — all scoped to their department." },
      { label: "Manage students", detail: "Head → Students: add, edit, and delete students of their department, with Year (batch) and Section assignment. The department is fixed to their own." },
      { label: "Manage courses", detail: "Head → Courses: create, edit, and delete courses of their department, assign teachers, and set weekly schedules. Department is locked automatically." },
      { label: "Add teachers", detail: "Head → Teachers: register new teacher accounts. School and department are filled automatically from the head's department; heads cannot create or delete other heads." },
    ],
  },
  {
    title: "Roles & access",
    icon: "🔐",
    steps: [
      { label: "Admin", detail: "Sees /admin: schools, departments, semesters, courses, teachers, students, and other admins. Cannot appear as a teacher anywhere." },
      { label: "Teacher", detail: "Sees /teacher: dashboard statistics and the attendance grid, only for courses assigned to them in the active semester." },
      { label: "Department Head", detail: "Sees /head: department-wide statistics, course overview, and student attendance monitoring. Cannot mark attendance." },
      { label: "Login", detail: "Everyone signs in at /login with email and password (NextAuth). Sign out from the sidebar." },
    ],
  },
];

export default function HelpButton() {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="bg-indigo-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-indigo-700 transition-colors flex items-center gap-2"
      >
        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
            d="M8.228 9c.549-1.165 2.03-2 3.772-2 2.21 0 4 1.343 4 3 0 1.4-1.278 2.575-3.006 2.907-.542.104-.994.55-.994 1.093m0 3h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
        Help
      </button>

      <Modal open={open} title="How this system works" onClose={() => setOpen(false)}>
        <p className="text-sm text-gray-500 mb-4">
          The complete flow of the project, step by step. Follow the sections in order the first time you set up the system.
        </p>

        <div className="space-y-5">
          {flows.map((flow) => (
            <div key={flow.title}>
              <h3 className="text-sm font-semibold text-gray-800 flex items-center gap-2 mb-2">
                <span className="text-base">{flow.icon}</span> {flow.title}
              </h3>
              <ol className="space-y-2">
                {flow.steps.map((s, i) => (
                  <li key={i} className="flex gap-3 items-start">
                    <span className="w-5 h-5 shrink-0 bg-indigo-100 text-indigo-700 text-xs font-semibold rounded-full flex items-center justify-center mt-0.5">
                      {i + 1}
                    </span>
                    <div>
                      <p className="text-sm font-medium text-gray-800">{s.label}</p>
                      <p className="text-xs text-gray-500 mt-0.5">{s.detail}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          ))}
        </div>
      </Modal>
    </>
  );
}
