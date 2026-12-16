import React, { useState } from "react";
import {
  Home,
  Clapperboard,
  PlusSquare,
  MessageCircle,
  UserRound
} from "lucide-react";

const navigation = [
  { id: "home", label: "Home", icon: Home },
  { id: "shorts", label: "Shorts", icon: Clapperboard },
  { id: "create", label: "Create", icon: PlusSquare },
  { id: "chat", label: "Chat", icon: MessageCircle },
  { id: "profile", label: "Profile", icon: UserRound }
];

function PageContent({ page }) {
  const titles = {
    home: "Home",
    shorts: "Shorts",
    create: "Create",
    chat: "Chat",
    profile: "Profile"
  };

  return (
    <section className="page-content">
      <h2>{titles[page]}</h2>
      <p>
        {page === "home" && "BB GO video feed will appear here."}
        {page === "shorts" && "Short videos will appear here."}
        {page === "create" && "Create and upload content."}
        {page === "chat" && "Your private conversations will appear here."}
        {page === "profile" && "Your profile will appear here."}
      </p>
      <small>এই অংশটি পরবর্তী ধাপে বাস্তব Backend-এর সঙ্গে যুক্ত হবে।</small>
    </section>
  );
}

export default function App() {
  const [activePage, setActivePage] = useState("home");

  return (
    <main className="app">
      <header className="app-header">
        <h1>BB GO</h1>
      </header>

      <PageContent page={activePage} />

      <nav className="bottom-navigation">
        {navigation.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            className={activePage === id ? "nav-item active" : "nav-item"}
            onClick={() => setActivePage(id)}
            aria-label={label}
            aria-current={activePage === id ? "page" : undefined}
          >
            <Icon size={22} />
            <span>{label}</span>
          </button>
        ))}
      </nav>
    </main>
  );
}
