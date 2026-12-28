import { useState, useRef, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Menu, ChevronDown, LayoutGrid, LogOut } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import NotificationBell from '../common/NotificationBell';

const pageTitles = {
  '/dashboard': 'Dashboard',
  '/machines': 'Machine Status',
  '/machines/inspection-schedule': 'Maintenance Calendar',
  '/machines/checksheet': 'Machine Checksheet',
  '/machines/inspection-history': 'Maintenance History',
  '/machines/pm-checksheet': 'PM Checksheet',
  '/breakdowns': 'Breakdown Management',
  '/breakdowns/rca': 'RCA Management',
  '/breakdowns/rca/form': 'RCA Report Form',
  '/breakdowns/rca/report': 'RCA Corrective Review',
  '/machines/details': 'Machine History',
  '/production': 'Production Monitoring',
  '/production/plan': 'Production Plan',
  '/pm/calendar': 'Maintenance Calendar',
  '/pm/checklist': 'PM Checklist',
  '/maintenance/history': 'Maintenance History',
  '/pm/history': 'Maintenance History',
  '/inventory/spare-parts': 'Spare Parts Inventory',
  '/inventory/tools': 'Tool Management',
  '/inventory/tools/details': 'Tool Details',
  '/notifications': 'Notifications',
  '/escalations': 'Escalation Management',
  '/admin/users': 'User Management',
  '/admin/roles': 'Roles & Permissions',
};

const Navbar = ({ onOpenMobileSidebar }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, activeRole, logout } = useAuth();
  const isAdmin =
    String(activeRole || user?.role || '')
      .trim()
      .toLowerCase() === 'admin';

  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const profileRef = useRef(null);

  const normalizedPath = location.pathname.replace(/\/+$/, '') || '/';
  const currentTitle =
    pageTitles[normalizedPath] ||
    (normalizedPath.startsWith('/machines/') ? 'Machine History' : 'Dashboard');

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (profileRef.current && !profileRef.current.contains(e.target)) {
        setIsProfileOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleLogout = async () => {
    setIsProfileOpen(false);
    await logout();
    navigate('/login', { replace: true });
  };

  return (
    <header className="sticky top-0 z-30 h-20 bg-white border-b border-[#edf1f7] px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
      {/* Left: Mobile Menu Button + Page Title */}
      <div className="flex items-center gap-3.5">
        <button
          type="button"
          onClick={onOpenMobileSidebar}
          className="lg:hidden p-2 rounded-xl text-[#334155] hover:bg-[#f4f7fb] hover:text-[#0f172a] transition-colors cursor-pointer"
          aria-label="Open mobile sidebar"
        >
          <Menu className="w-5 h-5" />
        </button>

        <h1 className="text-lg sm:text-[21px] font-extrabold text-[#0f172a] tracking-tight">
          {currentTitle}
        </h1>
      </div>

      {/* Right: Switch Module (Admin only) + Notification Bell + User Profile */}
      <div className="flex items-center gap-2.5 sm:gap-3.5">
        {isAdmin && (
          <button
            type="button"
            onClick={() => navigate('/modules')}
            title="Switch between Maintenance and Moulds"
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl border border-[#d6deeb] bg-[#f8fafc] hover:bg-[#eef4ff] hover:text-[#0c1bd6] hover:border-[#c7d9ff] text-[#334155] text-xs font-bold transition-colors cursor-pointer"
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Switch Module</span>
          </button>
        )}

        <NotificationBell />

        {/* User Profile Dropdown */}
        <div className="relative" ref={profileRef}>
          <button
            type="button"
            onClick={() => setIsProfileOpen(!isProfileOpen)}
            className="flex items-center gap-3 py-1 px-1.5 rounded-full hover:bg-[#f8fafc] transition-colors cursor-pointer"
          >
            <div className="w-9 h-9 rounded-full bg-[#0c1bd6] text-white font-bold text-xs flex items-center justify-center shadow-[0_4px_10px_rgba(12,27,214,0.22)]">
              {user?.initials || 'U'}
            </div>
            <div className="hidden sm:flex flex-col items-start text-left">
              <span className="text-[13px] font-bold text-[#0f172a] leading-tight">
                {user?.name || ''}
              </span>
              <span className="text-[11px] font-medium text-[#64748b] leading-tight mt-0.5">
                {user?.role || ''}
              </span>
            </div>
            <ChevronDown className="w-4 h-4 text-[#64748b] ml-0.5" />
          </button>

          {isProfileOpen && (
            <div className="absolute right-0 mt-3 w-60 bg-white rounded-2xl shadow-[0_20px_50px_rgba(15,23,42,0.12)] border border-[#edf1f7] overflow-hidden z-50">
              <div className="p-4 bg-[#f8fafc] border-b border-[#edf1f7]">
                <p className="text-sm font-bold text-[#0f172a]">{user?.name || ''}</p>
                <p className="text-xs text-[#64748b]">
                  {user?.email || user?.employeeCode || ''}
                </p>
                {user?.plant && (
                  <span className="inline-block mt-2 px-2.5 py-0.5 text-[10.5px] font-bold rounded-md bg-[#0c1bd6]/10 text-[#0c1bd6]">
                    {user.plant}
                  </span>
                )}
              </div>

              <div className="p-1.5">
                <button
                  type="button"
                  onClick={handleLogout}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Logout</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};

export default Navbar;
