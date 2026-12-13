"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { NAV_ITEMS } from "@/lib/nav";
import { SignOutButton } from "@/components/SignOutButton";

export function NavBar({ userEmail }: { userEmail?: string }) {
  const pathname = usePathname();

  return (
    <>
      {/* 데스크탑: 상단 탭 네비게이션 */}
      <nav className="hidden sm:flex items-center gap-1 border-b border-zinc-200 bg-white px-4 dark:border-zinc-800 dark:bg-black">
        {NAV_ITEMS.map((item) => {
          const active = pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex items-center gap-1.5 px-4 py-3 text-sm font-medium border-b-2 transition-colors ${
                active
                  ? "border-foreground text-foreground"
                  : "border-transparent text-zinc-500 hover:text-foreground"
              }`}
            >
              <span>{item.icon}</span>
              <span>{item.label}</span>
            </Link>
          );
        })}
        <div className="ml-auto flex items-center gap-3">
          {userEmail && <span className="text-xs text-zinc-500">{userEmail}</span>}
          <SignOutButton />
        </div>
      </nav>

      {/* 모바일: 하단 탭 네비게이션 */}
      <nav className="sm:hidden fixed bottom-0 inset-x-0 z-10 flex border-t border-zinc-200 bg-white dark:border-zinc-800 dark:bg-black">
        {NAV_ITEMS.map((item) => {
          const active = pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex flex-1 flex-col items-center gap-0.5 py-2 text-[11px] font-medium ${
                active ? "text-foreground" : "text-zinc-500"
              }`}
            >
              <span className="text-lg leading-none">{item.icon}</span>
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>
    </>
  );
}
