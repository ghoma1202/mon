export interface NavItem {
  href: string;
  label: string;
  icon: string;
}

export const NAV_ITEMS: NavItem[] = [
  { href: "/timer", label: "타이머", icon: "⏱️" },
  { href: "/room", label: "내 방", icon: "🏠" },
  { href: "/collection", label: "캐릭터 도감", icon: "📖" },
  { href: "/shop", label: "상점", icon: "🛒" },
  { href: "/multi", label: "멀티 스터디룸", icon: "👥" },
  { href: "/report", label: "학습 리포트", icon: "📊" },
];
