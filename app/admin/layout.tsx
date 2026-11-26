import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import Sidebar from "@/components/Sidebar";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const session = await auth();
  if (!session) redirect("/login");
  const role = (session.user as { role?: string }).role;
  if (role === "teacher") redirect("/teacher");
  if (role === "head") redirect("/head");
  if (role !== "admin") redirect("/login");

  return (
    <div className="flex min-h-screen">
      <Sidebar role="admin" userName={session.user?.name ?? "Admin"} />
      <main className="flex-1 overflow-auto pt-14 lg:pt-0">{children}</main>
    </div>
  );
}
