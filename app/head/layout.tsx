import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/mongodb";
import User from "@/models/User";
import Sidebar from "@/components/Sidebar";

export default async function HeadLayout({ children }: { children: React.ReactNode }) {
  const session = await auth();
  if (!session) redirect("/login");
  const role = (session.user as { role?: string }).role;
  if (role === "admin") redirect("/admin");
  if (role === "teacher") redirect("/teacher");
  if (role !== "head") redirect("/login");

  // A head must be linked to a department
  await connectDB();
  const user = await User.findById((session.user as { id: string }).id)
    .select("name department")
    .populate("department", "name")
    .lean() as unknown as { name: string; department?: { name?: string } | null } | null;
  if (!user?.department) {
    return (
      <div className="p-8">
        <div className="bg-white rounded-xl border border-orange-100 shadow-sm p-10 text-center max-w-lg mx-auto mt-16">
          <div className="text-4xl mb-3">⚠️</div>
          <h1 className="text-lg font-semibold text-gray-700 mb-2">No department assigned</h1>
          <p className="text-gray-400 text-sm">
            Your account is a Department Head but is not linked to a department yet.
            Ask the admin to set your department on the Teachers page.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen">
      <Sidebar role="head" userName={session.user?.name ?? "Head"} />
      <main className="flex-1 overflow-auto pt-14 lg:pt-0">{children}</main>
    </div>
  );
}
