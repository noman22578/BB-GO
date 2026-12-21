
import {
  Home,
  Clapperboard,
  PlusSquare,
  MessageCircle,
  UserRound
} from "lucide-react";

const navigationItems = [
  { id: "home", label: "হোম", icon: Home },
  { id: "shorts", label: "রিলস", icon: Clapperboard },
  { id: "create", label: "তৈরি", icon: PlusSquare },
  { id: "chat", label: "চ্যাট", icon: MessageCircle },
  { id: "profile", label: "প্রোফাইল", icon: UserRound }
];

export default function BottomNavigation({
  activePage,
  onNavigate
}) {
  return (
    <nav className="bottom-navigation">
      {navigationItems.map(({ id, label, icon: Icon }) => (
        <button
          key={id}
          type="button"
          className={
            activePage === id ? "nav-item active" : "nav-item"
          }
          onClick={() => onNavigate(id)}
          aria-current={activePage === id ? "page" : undefined}
        >
          <Icon size={22} />
          <span>{label}</span>
        </button>
      ))}
    </nav>
  );
}
