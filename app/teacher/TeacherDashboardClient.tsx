"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import HelpButton from "@/components/HelpButton";

interface Course {
  _id: string;
  name: string;
  code: string;
  schedule: { day: string; time: string }[];
  department: { name: string; school?: { name: string } } | null;
}

interface CourseStat {
  courseId: string;
  code: string;
  name: string;
  department: string;
  enrolled: number;
  todayPresent: number;
  todayAbsent: number;
  todayMarked: boolean;
  todayMeetsToday: boolean;
  monthPresent: number;
  monthAbsent: number;
  monthMarkedDays: number;
}

interface Summary {
  today: {
    date: string;
    overall: { present: number; absent: number; marked: boolean; pct: number };
    courses: CourseStat[];
  };
  month: {
    month: number;
    year: number;
    overall: { present: number; absent: number; markedDays: number; pct: number };
    courses: CourseStat[];
  };
}

const MONTHS = [
  "January","February","March","April","May","June",
  "July","August","September","October","November","December",
];

function pctColor(pct: number) {
  return pct >= 75 ? "bg-green-500" : pct >= 50 ? "bg-yellow-400" : "bg-red-400";
}
function pctTextColor(pct: number) {
  return pct >= 75 ? "text-green-600" : pct >= 50 ? "text-yellow-600" : "text-red-600";
}

export default function TeacherDashboardClient({ userName }: { userName: string }) {
  const [courses, setCourses] = useState<Course[]>([]);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      fetch("/api/courses/mine").then((r) => (r.ok ? r.json() : [])),
      fetch("/api/attendance/summary").then((r) => (r.ok ? r.json() : null)),
    ])
      .then(([courseData, summaryData]) => {
        setCourses(courseData);
        setSummary(summaryData);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  const t = summary?.today;
  const m = summary?.month;
  const todayTotal = t ? t.overall.present + t.overall.absent : 0;
  const monthTotal = m ? m.overall.present + m.overall.absent : 0;

  return (
    <div className="p-4 md:p-8">
      <div className="flex flex-wrap items-start justify-between gap-3 mb-8">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">My Dashboard</h1>
          <p className="text-gray-500 text-sm mt-1">Welcome back, {userName}</p>
        </div>
        <HelpButton role="teacher" />
      </div>

      {/* ── Attendance Statistics ── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-10">
        {/* Today's card */}
        <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-gray-800">Today&apos;s Attendance</h2>
            {t && (
              <span className="text-xs text-gray-400 font-mono">{t.date}</span>
            )}
          </div>

          {loading ? (
            <div className="h-24 animate-pulse bg-gray-50 rounded-lg" />
          ) : !t || (!t.overall.marked && t.courses.length === 0) ? (
            <p className="text-gray-400 text-sm py-6 text-center">
              No classes scheduled for today.
            </p>
          ) : !t.overall.marked ? (
            <p className="text-gray-400 text-sm py-6 text-center">
              Attendance not saved yet for today.
            </p>
          ) : (
            <>
              <div className="grid grid-cols-3 gap-3 mb-4">
                <div className="bg-green-50 rounded-lg p-3 text-center">
                  <p className="text-2xl font-bold text-green-600">{t.overall.present}</p>
                  <p className="text-xs text-green-700 font-medium mt-0.5">Present</p>
                </div>
                <div className="bg-red-50 rounded-lg p-3 text-center">
                  <p className="text-2xl font-bold text-red-500">{t.overall.absent}</p>
                  <p className="text-xs text-red-600 font-medium mt-0.5">Absent</p>
                </div>
                <div className="bg-indigo-50 rounded-lg p-3 text-center">
                  <p className="text-2xl font-bold text-indigo-600">{t.overall.pct}%</p>
                  <p className="text-xs text-indigo-700 font-medium mt-0.5">Attendance</p>
                </div>
              </div>

              {/* Percentage bar */}
              <div className="mb-4">
                <div className="h-2.5 bg-gray-100 rounded-full overflow-hidden">
                  <div
                    className={`h-full ${pctColor(t.overall.pct)} rounded-full transition-all`}
                    style={{ width: `${t.overall.pct}%` }}
                  />
                </div>
                <p className="text-xs text-gray-400 mt-1">
                  {t.overall.present} present / {todayTotal} expected
                </p>
              </div>

              {/* Per-course breakdown */}
              {t.courses.length > 1 && (
                <div className="border-t border-gray-100 pt-3 space-y-2">
                  {t.courses.map((c) => {
                    const cTotal = c.todayPresent + c.todayAbsent;
                    const cPct = cTotal > 0 ? Math.round((c.todayPresent / cTotal) * 100) : 0;
                    return (
                      <div key={c.courseId} className="flex items-center gap-3 text-sm">
                        <span className="bg-indigo-50 text-indigo-700 text-xs font-semibold px-1.5 py-0.5 rounded shrink-0">
                          {c.code}
                        </span>
                        <div className="flex-1 min-w-0">
                          <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
                            <div className={`h-full ${pctColor(cPct)} rounded-full`} style={{ width: `${cPct}%` }} />
                          </div>
                        </div>
                        <span className={`text-xs font-semibold ${pctTextColor(cPct)} shrink-0 w-10 text-right`}>
                          {cPct}%
                        </span>
                        <span className="text-xs text-gray-500 shrink-0 w-24 text-right">
                          {c.todayPresent}P / {c.todayAbsent}A
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>

        {/* This month's card */}
        <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-gray-800">This Month</h2>
            {m && (
              <span className="text-xs text-gray-400">
                {MONTHS[m.month - 1]} {m.year}
              </span>
            )}
          </div>

          {loading ? (
            <div className="h-24 animate-pulse bg-gray-50 rounded-lg" />
          ) : !m || m.overall.markedDays === 0 ? (
            <p className="text-gray-400 text-sm py-6 text-center">
              No attendance recorded this month yet.
            </p>
          ) : (
            <>
              <div className="grid grid-cols-3 gap-3 mb-4">
                <div className="bg-green-50 rounded-lg p-3 text-center">
                  <p className="text-2xl font-bold text-green-600">{m.overall.present}</p>
                  <p className="text-xs text-green-700 font-medium mt-0.5">Total Present</p>
                </div>
                <div className="bg-red-50 rounded-lg p-3 text-center">
                  <p className="text-2xl font-bold text-red-500">{m.overall.absent}</p>
                  <p className="text-xs text-red-600 font-medium mt-0.5">Total Absent</p>
                </div>
                <div className="bg-indigo-50 rounded-lg p-3 text-center">
                  <p className="text-2xl font-bold text-indigo-600">{m.overall.pct}%</p>
                  <p className="text-xs text-indigo-700 font-medium mt-0.5">Attendance</p>
                </div>
              </div>

              <div className="mb-4">
                <div className="h-2.5 bg-gray-100 rounded-full overflow-hidden">
                  <div
                    className={`h-full ${pctColor(m.overall.pct)} rounded-full transition-all`}
                    style={{ width: `${m.overall.pct}%` }}
                  />
                </div>
                <p className="text-xs text-gray-400 mt-1">
                  {m.overall.markedDays} class day{m.overall.markedDays !== 1 ? "s" : ""} recorded · {m.overall.present} present / {monthTotal} total
                </p>
              </div>

              {/* Per-course breakdown */}
              {m.courses.filter((c) => c.monthMarkedDays > 0).length > 0 && (
                <div className="border-t border-gray-100 pt-3 space-y-2">
                  {m.courses.filter((c) => c.monthMarkedDays > 0).map((c) => {
                    const cTotal = c.monthPresent + c.monthAbsent;
                    const cPct = cTotal > 0 ? Math.round((c.monthPresent / cTotal) * 100) : 0;
                    return (
                      <div key={c.courseId} className="flex items-center gap-3 text-sm">
                        <span className="bg-indigo-50 text-indigo-700 text-xs font-semibold px-1.5 py-0.5 rounded shrink-0">
                          {c.code}
                        </span>
                        <div className="flex-1 min-w-0">
                          <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
                            <div className={`h-full ${pctColor(cPct)} rounded-full`} style={{ width: `${cPct}%` }} />
                          </div>
                        </div>
                        <span className={`text-xs font-semibold ${pctTextColor(cPct)} shrink-0 w-10 text-right`}>
                          {cPct}%
                        </span>
                        <span className="text-xs text-gray-500 shrink-0 w-24 text-right">
                          {c.monthPresent}P / {c.monthAbsent}A
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>
      </div>

      <div>
        <h2 className="text-lg font-semibold text-gray-800 mb-4">
          My Courses {!loading && `(${courses.length})`}
        </h2>

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {[1, 2, 3].map((i) => (
              <div key={i} className="bg-white rounded-xl border border-gray-100 p-5 animate-pulse">
                <div className="h-5 bg-gray-100 rounded w-16 mb-3" />
                <div className="h-4 bg-gray-100 rounded w-3/4 mb-2" />
                <div className="h-3 bg-gray-100 rounded w-1/2 mb-4" />
                <div className="h-9 bg-gray-100 rounded" />
              </div>
            ))}
          </div>
        ) : courses.length === 0 ? (
          <div className="bg-white rounded-xl border border-gray-100 p-10 text-center text-gray-400">
            <div className="text-4xl mb-3">📋</div>
            <p className="font-medium text-gray-500">No courses assigned yet</p>
            <p className="text-sm mt-1">Ask the admin to assign courses to your account.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {courses.map((c) => (
              <div key={c._id} className="bg-white rounded-xl border border-gray-100 shadow-sm p-5 hover:shadow-md transition-shadow">
                <div className="flex items-start justify-between mb-3">
                  <span className="bg-indigo-100 text-indigo-700 text-xs font-semibold px-2 py-1 rounded">{c.code}</span>
                </div>
                <h3 className="font-semibold text-gray-900 mb-1">{c.name}</h3>
                <p className="text-sm text-gray-500 mb-3">
                  {c.department?.name}
                  {c.department?.school && ` · ${c.department.school.name}`}
                </p>
                <div className="flex flex-wrap gap-1 mb-4">
                  {c.schedule.map((s, i) => (
                    <span key={i} className="inline-flex items-center gap-1 text-xs text-gray-500 bg-gray-50 rounded px-2 py-1">
                      📅 {s.day} {s.time}
                    </span>
                  ))}
                </div>
                <Link
                  href={`/teacher/attendance?course=${c._id}`}
                  className="block w-full text-center bg-indigo-600 text-white text-sm py-2 rounded-lg hover:bg-indigo-700 transition-colors font-medium"
                >
                  Mark Attendance
                </Link>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
