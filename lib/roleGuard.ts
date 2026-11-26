import mongoose from "mongoose";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/mongodb";
import User from "@/models/User";
import Department from "@/models/Department";

export type GuardResult =
  | { ok: false; status: number; error: string }
  | { ok: true; role: "admin" }
  | { ok: true; role: "head"; deptId: mongoose.Types.ObjectId };

/**
 * Returns who is writing: an admin (full access) or a department head
 * (access restricted to their own department). Teachers get 403.
 */
export async function getWriterRole(): Promise<GuardResult> {
  const session = await auth();
  if (!session) return { ok: false, status: 401, error: "Unauthorized" };

  const role = (session.user as { role?: string }).role;
  if (role === "admin") return { ok: true, role: "admin" };

  if (role === "head") {
    await connectDB();
    const user = (await User.findById((session.user as { id: string }).id)
      .select("department")
      .lean()) as unknown as { department?: string } | null;
    if (!user?.department) {
      return { ok: false, status: 403, error: "No department assigned to this head" };
    }
    return {
      ok: true,
      role: "head",
      deptId: new mongoose.Types.ObjectId(String(user.department)),
    };
  }

  return { ok: false, status: 403, error: "Forbidden" };
}

/** School of a department (heads inherit it when creating records). */
export async function getDepartmentSchool(deptId: mongoose.Types.ObjectId) {
  const dept = (await Department.findById(deptId)
    .select("school")
    .lean()) as unknown as { school?: string } | null;
  return dept?.school ? new mongoose.Types.ObjectId(String(dept.school)) : null;
}
