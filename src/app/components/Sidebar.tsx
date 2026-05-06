import { NavLink, useNavigate } from 'react-router-dom';
import { 
  BellRing,
  Building2,
  LayoutDashboard, 
  MessageSquareText,
  PlusCircle, 
  Settings,
  Target, 
  TrendingUp, 
  LogOut,
  Menu,
  X,
  Wallet
} from 'lucide-react';
import { useState } from 'react';
import { clearAuthToken, getAuthRole } from '@/app/api/client';

const baseNavItems = [
  { to: '/dashboard', icon: LayoutDashboard, label: 'Dashboard' },
  { to: '/add-transaction', icon: PlusCircle, label: 'Add Transaction' },
  { to: '/accounts', icon: Building2, label: 'Bank Accounts' },
  { to: '/sms-import', icon: MessageSquareText, label: 'SMS Import' },
  { to: '/budget', icon: Target, label: 'Budget & Goals' },
  { to: '/forecast-alerts', icon: BellRing, label: 'Forecast Alerts' },
  { to: '/analytics', icon: TrendingUp, label: 'Analytics' },
  { to: '/profile', icon: Settings, label: 'Settings' },
];

export function Sidebar() {
  const [isOpen, setIsOpen] = useState(false);
  const navigate = useNavigate();

  const role = getAuthRole();
  const navItems =
    role === 'admin'
      ? [...baseNavItems.slice(0, 1), { to: '/admin', icon: LayoutDashboard, label: 'Admin' }, ...baseNavItems.slice(1)]
      : baseNavItems;

  const logout = () => {
    clearAuthToken();
    navigate('/login', { replace: true });
  };

  return (
    <>
      {/* Mobile Menu Button */}
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="fixed top-4 left-4 z-50 lg:hidden bg-card p-2.5 rounded-xl border border-border shadow-lg shadow-black/20"
      >
        {isOpen ? <X className="w-5 h-5 text-foreground/80" /> : <Menu className="w-5 h-5 text-foreground/80" />}
      </button>

      {/* Overlay for mobile */}
      {isOpen && (
        <div
          className="fixed inset-0 bg-overlay backdrop-blur-sm z-30 lg:hidden"
          onClick={() => setIsOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`
          fixed top-0 left-0 h-full bg-sidebar border-r border-border z-40
          transition-transform duration-300 ease-in-out transition-colors duration-200
          ${isOpen ? 'translate-x-0' : '-translate-x-full'}
          lg:translate-x-0 w-64
        `}
      >
        <div className="flex flex-col h-full">
          {/* Logo */}
          <div className="p-6 border-b border-border">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-gradient-to-br from-[#3b82f6] to-[#6366f1] rounded-xl flex items-center justify-center shadow-lg shadow-blue-500/20">
                <Wallet className="w-5 h-5 text-white" />
              </div>
              <div>
                <h1 className="text-lg font-semibold text-foreground tracking-tight">FinanceFlow</h1>
                <p className="text-xs text-muted-foreground">Manage Your Money</p>
              </div>
            </div>
          </div>

          {/* Navigation */}
          <nav className="flex-1 p-3 space-y-1 mt-2">
            {navItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={() => setIsOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-4 py-2.5 rounded-xl transition-all duration-200 ${
                    isActive
                      ? 'bg-gradient-to-r from-[#3b82f6]/15 to-[#6366f1]/10 text-foreground border border-blue-500/20 shadow-sm shadow-blue-500/5'
                      : 'text-muted-foreground hover:text-foreground hover:bg-muted/50'
                  }`
                }
              >
                <item.icon className="w-[18px] h-[18px]" />
                <span className="text-sm">{item.label}</span>
              </NavLink>
            ))}
          </nav>

          {/* Footer */}
          <div className="p-4 border-t border-border">
            <button
              onClick={logout}
              className="w-full mb-3 flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-border text-muted-foreground hover:text-foreground hover:bg-muted/50 transition-all duration-200 text-sm"
            >
              <LogOut className="w-4 h-4" />
              Sign out
            </button>
            <div className="text-[11px] text-muted-foreground/60 text-center">
              &copy; 2026 FinanceFlow
            </div>
          </div>
        </div>
      </aside>
    </>
  );
}
