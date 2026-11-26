import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import { connectDB } from "@/lib/mongodb";
import User from "@/models/User";
import Department from "@/models/Department";
import AssignCoursesManager from "@/components/AssignCoursesManager";

export default async function HeadAssignCoursesPage() {
  const session = await auth();
  if (!session) redirect("/login");

  await connectDB();
  const user = (await User.findById((session.user as { id: string }).id)
    .select("department")
    .lean()) as unknown as { department?: string } | null;
  if (!user?.department) redirect("/head");

  const dept = (await Department.findById(user.department)
    .select("name")
    .lean()) as unknown as { name: string } | null;

  return (
    <AssignCoursesManager
      lockedDeptId={String(user.department)}
      lockedDeptName={dept?.name ?? "Your department"}
    />
  );
}
