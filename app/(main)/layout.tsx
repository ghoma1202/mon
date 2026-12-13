import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/utils/supabase/server";
import { NavBar } from "@/components/NavBar";
import { UserProvider } from "@/contexts/UserContext";

export default async function MainLayout({ children }: { children: React.ReactNode }) {
  const cookieStore = await cookies();
  const supabase = createClient(cookieStore);
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  return (
    <UserProvider user={{ id: user.id, email: user.email ?? null }}>
      <div className="flex flex-1 flex-col">
        <NavBar userEmail={user.email ?? undefined} />
        <main className="flex-1 pb-16 sm:pb-0">{children}</main>
      </div>
    </UserProvider>
  );
}
