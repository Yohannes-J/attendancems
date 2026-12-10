import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import Student from "@/models/Student";
import Course from "@/models/Course";
import Semester from "@/models/Semester";
import Department from "@/models/Department";
import "@/models/School";
import mongoose from "mongoose";
import { getWriterRole, getDepartmentSchool } from "@/lib/roleGuard";

export interface ImportRow {
  name: string;
  studentId: string;
  email?: string;
  batch?: string;
  section?: string;
  departmentName?: string; // used by admin to find dept by name
  schoolName?: string;     // used by admin to disambiguate
  departmentId?: string;   // direct id (provided when already resolved)
}

export interface ImportResult {
  created: number;
  skipped: number;
  errors: { row: number; studentId: string; reason: string }[];
}

/**
 * POST /api/students/import
 * body: { rows: ImportRow[], departmentId?: string }
 *
 * A head's departmentId is taken from their profile; for admin it must be
 * in each row or as a single departmentId in the body.
 */
export async function POST(req: NextRequest) {
  const writer = await getWriterRole();
  if (!writer.ok) {
    return NextResponse.json({ error: writer.error }, { status: writer.status });
  }

  await connectDB();
  const body = await req.json();
  const rows: ImportRow[] = body.rows ?? [];

  if (!rows.length) {
    return NextResponse.json({ error: "No rows to import" }, { status: 400 });
  }

  // Extract role info once so inner functions can use it without narrowing issues
  const writerRole = writer.ok ? writer.role : null;
  const writerDeptId = writer.ok && writer.role === "head" ? (writer as { ok: true; role: "head"; deptId: mongoose.Types.ObjectId }).deptId : null;

  // Active semester for auto-enrolment
  const activeSemester = await Semester.findOne({ isActive: true }).lean();

  // Department name → ObjectId cache (used by admin when rows contain names)
  const deptCache: Record<string, mongoose.Types.ObjectId> = {};
  const schoolCache: Record<string, mongoose.Types.ObjectId> = {};

  async function resolveDept(row: ImportRow): Promise<{
    deptId: mongoose.Types.ObjectId;
    schoolId: mongoose.Types.ObjectId | null;
  } | null> {
    // Head: always their own dept
    if (writerRole === "head" && writerDeptId) {
      const schoolId = await getDepartmentSchool(writerDeptId);
      return { deptId: writerDeptId, schoolId };
    }

    // Admin: prefer explicit departmentId in body, then per-row departmentId, then name lookup
    const explicitId = body.departmentId || row.departmentId;
    if (explicitId) {
      const oid = new mongoose.Types.ObjectId(String(explicitId));
      const schoolId = await getDepartmentSchool(oid);
      return { deptId: oid, schoolId };
    }

    if (row.departmentName) {
      const key = `${row.departmentName}||${row.schoolName ?? ""}`.toLowerCase();
      if (!deptCache[key]) {
        const filter: Record<string, unknown> = {
          name: { $regex: new RegExp(`^${row.departmentName.trim()}$`, "i") },
        };
        if (row.schoolName) {
          // find school first
          const schoolKey = row.schoolName.toLowerCase();
          if (!schoolCache[schoolKey]) {
            const School = mongoose.model("School");
            const school = await School.findOne({
              name: { $regex: new RegExp(`^${row.schoolName.trim()}$`, "i") },
            }).select("_id").lean() as unknown as { _id: mongoose.Types.ObjectId } | null;
            if (school) schoolCache[schoolKey] = school._id;
          }
          if (schoolCache[schoolKey]) filter.school = schoolCache[schoolKey];
        }
        const dept = await Department.findOne(filter).select("_id school").lean() as unknown as {
          _id: mongoose.Types.ObjectId;
          school?: mongoose.Types.ObjectId;
        } | null;
        if (!dept) return null;
        deptCache[key] = dept._id;
        if (dept.school) schoolCache[row.departmentName.toLowerCase()] = dept.school;
      }
      const deptId = deptCache[key];
      const schoolId = await getDepartmentSchool(deptId);
      return { deptId, schoolId };
    }

    return null;
  }

  const result: ImportResult = { created: 0, skipped: 0, errors: [] };

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const rowNum = i + 1;

    if (!row.name?.trim() || !row.studentId?.trim()) {
      result.errors.push({ row: rowNum, studentId: row.studentId ?? "", reason: "Name and Student ID are required" });
      continue;
    }

    const resolved = await resolveDept(row);
    if (!resolved) {
      result.errors.push({ row: rowNum, studentId: row.studentId, reason: "Department not found — check the Department and School columns" });
      continue;
    }

    // Duplicate check
    const existing = await Student.findOne({
      $or: [
        { studentId: row.studentId.trim() },
        ...(row.email ? [{ email: row.email.toLowerCase().trim() }] : []),
      ],
    }).select("_id").lean();

    if (existing) {
      result.skipped++;
      result.errors.push({ row: rowNum, studentId: row.studentId, reason: "Student ID or email already exists — skipped" });
      continue;
    }

    // Auto-enrol courses
    let enrolledCourses: mongoose.Types.ObjectId[] = [];
    if (activeSemester) {
      const deptCourses = await Course.find({
        department: resolved.deptId,
        semester: activeSemester._id,
      }).select("_id").lean();
      enrolledCourses = deptCourses.map((c) => c._id as mongoose.Types.ObjectId);
    } else {
      const deptCourses = await Course.find({ department: resolved.deptId }).select("_id").lean();
      enrolledCourses = deptCourses.map((c) => c._id as mongoose.Types.ObjectId);
    }

    try {
      await Student.create({
        name: row.name.trim(),
        studentId: row.studentId.trim(),
        email: row.email?.trim() || undefined,
        batch: (row.batch?.trim() || undefined) as "1st Year" | "2nd Year" | "3rd Year" | "4th Year" | "5th Year" | undefined,
        section: row.section?.trim() || undefined,
        school: resolved.schoolId ?? undefined,
        department: resolved.deptId,
        enrolledCourses,
      });
      result.created++;
    } catch (err: unknown) {
      const e = err as { code?: number };
      if (e?.code === 11000) {
        result.skipped++;
        result.errors.push({ row: rowNum, studentId: row.studentId, reason: "Duplicate key — skipped" });
      } else {
        result.errors.push({ row: rowNum, studentId: row.studentId, reason: "DB error — skipped" });
      }
    }
  }

  return NextResponse.json(result);
}
