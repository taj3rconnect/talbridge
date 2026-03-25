import { NavLink } from 'react-router-dom';
import {
  LayoutDashboard, Link2, Key, TestTube, BookOpen, BarChart3,
  Boxes, Sun, Moon, Zap, ChevronLeft, ChevronRight, FlaskConical,
} from 'lucide-react';
import { useState } from 'react';

const NAV_MAIN = [
  { to: '/dashboard', icon: LayoutDashboard, label: 'Dashboard' },
  { to: '/connections', icon: Link2, label: 'Connections' },
  { to: '/providers', icon: Boxes, label: 'Providers' },
  { to: '/test', icon: FlaskConical, label: 'ATS Test' },
];

const NAV_DEV = [
  { to: '/api-keys', icon: Key, label: 'API Keys' },
  { to: '/playground', icon: TestTube, label: 'Playground' },
  { to: '/docs', icon: BookOpen, label: 'Docs' },
  { to: '/usage', icon: BarChart3, label: 'Usage' },
];

interface SidebarProps {
  isDark: boolean;
  toggleTheme: () => void;
}

export function Sidebar({ isDark, toggleTheme }: SidebarProps) {
  const [collapsed, setCollapsed] = useState(false);
  const w = collapsed ? 64 : 240;

  return (
    <aside
      className="fixed left-0 top-0 h-screen flex flex-col z-40 transition-all duration-300"
      style={{ width: w, background: '#111125' }}
    >
      {/* Logo */}
      <div className="flex items-center gap-3 px-5 h-16 shrink-0">
        <div className="w-9 h-9 rounded-2xl flex items-center justify-center shrink-0" style={{ background: 'linear-gradient(135deg, #3B82F6, #6366F1)' }}>
          <Zap className="w-4 h-4 text-white" />
        </div>
        {!collapsed && (
          <span className="text-[16px] font-bold tracking-tight" style={{ color: '#E2E0FC', fontFamily: 'var(--font-display)' }}>
            TalBridge
          </span>
        )}
      </div>

      {/* Nav */}
      <nav className="flex-1 py-4 px-3 overflow-y-auto">
        <div className="space-y-1">
          {NAV_MAIN.map(({ to, icon: Icon, label }) => (
            <NavLink
              key={to}
              to={to}
              className="flex items-center gap-3 px-3 py-2.5 rounded-2xl text-[13px] font-medium transition-all duration-200"
              style={({ isActive }) => ({
                background: isActive ? '#1E1E32' : 'transparent',
                color: isActive ? '#E2E0FC' : '#6B6985',
              })}
            >
              <Icon className="w-[18px] h-[18px] shrink-0" />
              {!collapsed && <span>{label}</span>}
            </NavLink>
          ))}
        </div>

        {/* Section label */}
        <div className="mt-6 mb-2">
          {!collapsed && (
            <p className="text-[10px] font-bold uppercase tracking-[0.15em] px-3" style={{ color: '#464554' }}>
              Developer
            </p>
          )}
        </div>

        <div className="space-y-1">
          {NAV_DEV.map(({ to, icon: Icon, label }) => (
            <NavLink
              key={to}
              to={to}
              className="flex items-center gap-3 px-3 py-2.5 rounded-2xl text-[13px] font-medium transition-all duration-200"
              style={({ isActive }) => ({
                background: isActive ? '#1E1E32' : 'transparent',
                color: isActive ? '#E2E0FC' : '#6B6985',
              })}
            >
              <Icon className="w-[18px] h-[18px] shrink-0" />
              {!collapsed && <span>{label}</span>}
            </NavLink>
          ))}
        </div>
      </nav>

      {/* Bottom */}
      <div className="p-3 space-y-1">
        <button
          onClick={toggleTheme}
          className="flex items-center gap-3 px-3 py-2.5 rounded-2xl text-[13px] font-medium w-full transition-all duration-200 hover:bg-[#1A1A2E]"
          style={{ color: '#6B6985' }}
        >
          {isDark ? <Sun className="w-[18px] h-[18px]" /> : <Moon className="w-[18px] h-[18px]" />}
          {!collapsed && <span>{isDark ? 'Light' : 'Dark'}</span>}
        </button>
        <button
          onClick={() => setCollapsed(!collapsed)}
          className="flex items-center gap-3 px-3 py-2.5 rounded-2xl text-[13px] font-medium w-full transition-all duration-200 hover:bg-[#1A1A2E]"
          style={{ color: '#464554' }}
        >
          {collapsed ? <ChevronRight className="w-[18px] h-[18px]" /> : <ChevronLeft className="w-[18px] h-[18px]" />}
          {!collapsed && <span>Collapse</span>}
        </button>
      </div>
    </aside>
  );
}
