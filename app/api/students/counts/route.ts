import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/mongodb";
import Student from "@/models/Student";

// GET /api/students/counts
// Returns the number of students per department (used by the admin
// department cards, so the client does not need the full student list).
export async function GET() {
  const session = await auth();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  await connectDB();

  const rows = await Student.aggregate<{ _id: unknown; count: number }>([
    { $group: { _id: "$department", count: { $sum: 1 } } },
  ]);

  const counts: Record<string, number> = {};
  for (const r of rows) {
    counts[String(r._id)] = r.count;
  }

  return NextResponse.json(counts);
}
