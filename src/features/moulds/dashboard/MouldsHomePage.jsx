import { useNavigate } from 'react-router-dom';
import { Boxes, LayoutGrid, LogOut } from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';
import loginLogo from '../../../assets/images/login-logo.png';

const MouldsHomePage = () => {
  const navigate = useNavigate();
  const { user, activeRole, logout } = useAuth();

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  return (
    <div className="min-h-screen bg-[#f4f7fb] text-[#0f172a] font-sans flex flex-col">
      <header className="h-20 bg-white border-b border-[#e2e8f0] px-4 sm:px-8 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <img
            src={loginLogo}
            alt="Sanko Gosei"
            className="h-9 w-auto object-contain"
          />
          <div>
            <h1 className="text-base font-extrabold text-[#0f172a] leading-tight">
              Moulds Module
            </h1>
            <p className="text-[11px] font-semibold text-[#64748b]">
              Sanko Gosei Technology India Pvt Ltd
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => navigate('/modules')}
            className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl border border-[#d6deeb] bg-[#f8fafc] hover:bg-[#ecfdf5] hover:text-[#059669] hover:border-[#a7f3d0] text-[#334155] text-xs font-bold transition-colors cursor-pointer"
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            <span>Switch Module</span>
          </button>

          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl border border-[#fecaca] bg-[#fff5f5] hover:bg-[#feeceb] text-[#b91c1c] text-xs font-bold transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Logout</span>
          </button>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-6">
        <div className="bg-white rounded-2xl border border-[#e2e8f0] shadow-[0_8px_24px_rgba(15,23,42,0.04)] p-8 sm:p-10 max-w-lg w-full text-center space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-[#ecfdf5] text-[#047857] flex items-center justify-center mx-auto">
            <Boxes className="w-7 h-7" />
          </div>
          <h2 className="text-xl font-extrabold text-[#0f172a]">
            Moulds Workspace Ready
          </h2>
          <p className="text-xs sm:text-sm text-[#64748b] leading-relaxed">
            Signed in as{' '}
            <strong className="text-[#0f172a]">
              {user?.name || user?.fullName || 'Employee'}
            </strong>{' '}
            ({activeRole || user?.role || 'User'}). The Moulds module workspace
            is set up and ready for upcoming Moulds features.
          </p>
          <div className="pt-2 flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={() => navigate('/modules')}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#059669] hover:bg-[#047857] text-white text-xs font-bold shadow-[0_6px_16px_rgba(5,150,105,0.22)] transition-all cursor-pointer"
            >
              <LayoutGrid className="w-4 h-4" />
              <span>Back to Module Hub</span>
            </button>
          </div>
        </div>
      </main>
    </div>
  );
};

export default MouldsHomePage;
