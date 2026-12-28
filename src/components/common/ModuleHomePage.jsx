import { useNavigate } from 'react-router-dom';
import { ArrowRight, Boxes, LogOut, Wrench } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import loginLogo from '../../assets/images/login-logo.png';
import appBg from '../../assets/images/bg.png';

const MODULE_CARDS = [
  {
    id: 'maintenance',
    title: 'Maintenance',
    path: '/dashboard',
    icon: Wrench,
    iconBoxClass: 'bg-[#eef4ff] text-[#2563eb]',
    buttonClass: 'bg-[#1d4ed8] hover:bg-[#1e40af] text-white',
    ctaLabel: 'Open Maintenance',
  },
  {
    id: 'moulds',
    title: 'Moulds',
    path: '/moulds',
    icon: Boxes,
    iconBoxClass: 'bg-[#ecfdf5] text-[#059669]',
    buttonClass: 'bg-[#059669] hover:bg-[#047857] text-white',
    ctaLabel: 'Open Moulds',
  },
];

const ModuleHomePage = () => {
  const navigate = useNavigate();
  const { user, activeRole, logout } = useAuth();

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  const displayRoleOrName =
    activeRole || user?.role || user?.name || user?.fullName || 'User';

  return (
    <div className="relative min-h-screen w-full overflow-hidden bg-[#eef4ff] text-[#0f172a] font-sans flex flex-col">
      {/* Existing App Background Asset + Soft Light-Blue Diagonal Geometric Overlay */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-cover bg-center opacity-25"
        style={{ backgroundImage: `url(${appBg})` }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'linear-gradient(135deg, rgba(220,234,254,0.88) 0%, rgba(240,246,255,0.86) 35%, rgba(248,251,255,0.9) 65%, rgba(214,230,255,0.88) 100%)',
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 -left-24 w-[420px] h-[220px] -rotate-45 bg-white/55"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-[18%] -left-28 w-[380px] h-[160px] -rotate-45 bg-[#dbeafe]/45"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-24 -right-20 w-[440px] h-[180px] -rotate-45 bg-white/55"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-[12%] -right-28 w-[420px] h-[190px] -rotate-45 bg-[#dbeafe]/45"
      />

      {/* Top White Header Bar */}
      <header className="relative z-10 h-16 bg-white border-b border-[#e2e8f0] px-4 sm:px-7 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <img
            src={loginLogo}
            alt="Sanko Gosei"
            className="h-7 w-auto object-contain shrink-0"
          />
          <span className="text-sm sm:text-[15px] font-bold text-[#0f172a] tracking-tight truncate">
            Sanko Gosei Technology India Pvt Ltd
          </span>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-full bg-[#1d4ed8] text-white font-bold text-xs flex items-center justify-center">
              {user?.initials || 'U'}
            </div>
            <span className="hidden sm:inline text-xs font-semibold text-[#1e293b]">
              {displayRoleOrName}
            </span>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-[#e2e8f0] bg-white hover:bg-[#f8fafc] text-[#334155] text-xs font-semibold transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5 text-[#64748b]" />
            <span>Logout</span>
          </button>
        </div>
      </header>

      {/* Centered 2-Card Module Selector */}
      <main className="relative z-10 flex-1 flex items-center justify-center px-4 sm:px-6 py-10">
        <div className="w-full max-w-[740px] grid grid-cols-1 sm:grid-cols-2 gap-6">
          {MODULE_CARDS.map((card) => {
            const Icon = card.icon;
            return (
              <div
                key={card.id}
                onClick={() => navigate(card.path)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    navigate(card.path);
                  }
                }}
                className="group bg-white rounded-2xl border border-[#e8eef7] p-7 sm:p-8 shadow-[0_12px_32px_rgba(15,23,42,0.06)] hover:shadow-[0_18px_40px_rgba(15,23,42,0.10)] hover:-translate-y-0.5 transition-all duration-200 flex flex-col items-center text-center cursor-pointer"
              >
                <div
                  className={`w-14 h-14 rounded-xl ${card.iconBoxClass} flex items-center justify-center mb-5 transition-transform duration-200 group-hover:scale-105`}
                >
                  <Icon className="w-7 h-7" strokeWidth={1.9} />
                </div>

                <h2 className="text-lg font-extrabold text-[#0f172a] tracking-tight mb-6">
                  {card.title}
                </h2>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    navigate(card.path);
                  }}
                  className={`w-full h-10 px-4 rounded-lg ${card.buttonClass} text-xs sm:text-[13px] font-semibold inline-flex items-center justify-center gap-2 shadow-xs transition-colors cursor-pointer`}
                >
                  <span>{card.ctaLabel}</span>
                  <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-0.5" />
                </button>
              </div>
            );
          })}
        </div>
      </main>
    </div>
  );
};

export default ModuleHomePage;
