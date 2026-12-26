import { useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutGrid,
  Cpu,
  Activity,
  AlertTriangle,
  Factory,
  BarChart3,
  ClipboardList,
  ShieldCheck,
  Calendar,
  History,
  Boxes,
  Package,
  // Wrench,
  Users,
  KeyRound,
  FileText,
  ChevronDown,
  ChevronRight,
  PanelLeftClose,
  LogOut,
  X,
  Layers,
  QrCode,
} from 'lucide-react';
import loginLogo from '../../assets/images/login-logo.png';
import { useAuth } from '../../context/AuthContext';

const mainMenus = [
  {
    id: 'dashboard',
    name: 'Dashboard',
    path: '/dashboard',
    icon: LayoutGrid,
    permission: 'dashboard.view',
  },
  {
    id: 'asset-management',
    name: 'Asset Management',
    icon: Layers,
    subMenus: [
      {
        id: 'machine-management',
        name: 'Machine Management',
        icon: Cpu,
        subMenus: [
          {
            name: 'Machine Status',
            path: '/machines',
            activePaths: ['/machines', '/machines/details'],
            icon: Activity,
            permission: 'machines.view_status',
          },
          {
            name: 'Breakdown Management',
            path: '/breakdowns',
            icon: AlertTriangle,
            permission: 'breakdowns.view',
            excludedRoles: ['Technician'],
          },
          {
            name: 'RCA Management',
            path: '/breakdowns/rca',
            activePaths: [
              '/breakdowns/rca',
              '/breakdowns/rca/form',
              '/breakdowns/rca/report',
            ],
            icon: FileText,
            anyPermissions: ['breakdowns.submit_rca', 'breakdowns.close'],
            excludedRoles: ['Technician'],
          },
        ],
      },
      {
        id: 'moulds-management',
        name: 'Moulds Management',
        icon: Boxes,
        subMenus: [
          {
            name: 'Moulds Status',
            path: '/assets/moulds',
            activePaths: ['/assets/moulds', '/assets/moulds/details'],
            icon: Activity,
          },
          {
            name: 'Breakdown Management',
            path: '/assets/moulds/breakdowns',
            icon: AlertTriangle,
            excludedRoles: ['Technician'],
          },
          {
            name: 'RCA Management',
            path: '/assets/moulds/rca',
            icon: FileText,
            excludedRoles: ['Technician'],
          },
        ],
      },
    ],
  },
  {
    id: 'production',
    name: 'Production',
    icon: Factory,
    subMenus: [
      {
        name: 'Production Plan',
        path: '/production/plan',
        icon: ClipboardList,
        permission: 'production.view_plan',
      },
      {
        name: 'Production Monitoring',
        path: '/production',
        icon: BarChart3,
        permission: 'production.view_monitoring',
      },
    ],
  },
  {
    id: 'preventive-maintenance',
    name: 'Preventive Maintenance',
    icon: ShieldCheck,
    subMenus: [
      {
        name: 'Schedule Maintenance',
        path: '/pm/calendar',
        activePaths: [
          '/pm/calendar',
          '/machines/checksheet',
          '/machines/pm-checksheet',
          '/pm/checklist',
        ],
        icon: Calendar,
        anyPermissions: ['pm.view_calendar', 'inspections.view'],
        allowedRoles: ['Admin', 'Engineer', 'Technician'],
        excludedRoles: ['Production Engineer'],
      },
      {
        name: 'Maintenance History',
        path: '/maintenance/history',
        activePaths: [
          '/maintenance/history',
          '/machines/inspection-history',
          '/pm/history',
        ],
        icon: History,
        anyPermissions: ['inspections.view', 'pm.view_history'],
        allowedRoles: ['Admin', 'Engineer', 'Technician'],
        excludedRoles: ['Production Engineer'],
      },
    ],
  },
  {
    id: 'inventory-management',
    name: 'Inventory Management',
    icon: Boxes,
    subMenus: [
      {
        name: 'Spare Parts Inventory',
        path: '/inventory/spare-parts',
        icon: Package,
        permission: 'inventory.view_spare_parts',
      },
      // {
      //   name: 'Tool Management',
      //   path: '/inventory/tools',
      //   icon: Wrench,
      //   permission: 'inventory.view_tools',
      // },
    ],
  },
  {
    id: 'user-management',
    name: 'User Management',
    path: '/admin/users',
    icon: Users,
    permission: 'admin.manage_users',
  },
  {
    id: 'roles-permissions',
    name: 'Roles & Permissions',
    path: '/admin/roles',
    icon: KeyRound,
    permission: 'admin.manage_roles',
  },
  {
    id: 'machine-qr',
    name: 'QR Code',
    path: '/machine-qr',
    icon: QrCode,
    allowedRoles: ['Admin', 'Engineer', 'Maintenance Engineer', 'Technician'],
  },
];

const Sidebar = ({ isCollapsed, setIsCollapsed, isMobileOpen, setIsMobileOpen }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const { activeRole, hasPermission, logout } = useAuth();

  const handleLogout = async () => {
    setIsMobileOpen(false);
    await logout();
    navigate('/login', { replace: true });
  };

  const normalizedRole = String(activeRole || '').trim().toLowerCase();

  const isItemPermitted = (item) => {
    if (
      Array.isArray(item.excludedRoles) &&
      item.excludedRoles.some((r) => String(r).trim().toLowerCase() === normalizedRole)
    ) {
      return false;
    }
    if (
      Array.isArray(item.allowedRoles) &&
      item.allowedRoles.some((r) => String(r).trim().toLowerCase() === normalizedRole)
    ) {
      return true;
    }
    if (Array.isArray(item.anyPermissions) && item.anyPermissions.length > 0) {
      return item.anyPermissions.some((key) => hasPermission(key));
    }
    return hasPermission(item.permission);
  };

  const visibleMenus = mainMenus
    .map((menu) => {
      if (menu.subMenus) {
        const allowedSubMenus = menu.subMenus
          .map((sub) => {
            if (sub.subMenus) {
              const allowedLeafs = sub.subMenus.filter(isItemPermitted);
              return allowedLeafs.length > 0 ? { ...sub, subMenus: allowedLeafs } : null;
            }
            return isItemPermitted(sub) ? sub : null;
          })
          .filter(Boolean);
        return allowedSubMenus.length > 0
          ? { ...menu, subMenus: allowedSubMenus }
          : null;
      }
      return isItemPermitted(menu) ? menu : null;
    })
    .filter(Boolean);

  const isFromHistory =
    new URLSearchParams(location.search).get('from') === 'history';

  const isLeafActive = (item, pathname) => {
    if (
      pathname === '/machines/checksheet' ||
      pathname === '/machines/pm-checksheet'
    ) {
      return isFromHistory
        ? item.path === '/maintenance/history'
        : item.path === '/pm/calendar';
    }
    if (Array.isArray(item.activePaths)) {
      return item.activePaths.includes(pathname);
    }
    return pathname === item.path;
  };

  const menuMatchesPath = (menu, pathname) => {
    if (!menu.subMenus) return pathname === menu.path;
    return menu.subMenus.some((sub) =>
      sub.subMenus
        ? sub.subMenus.some((leaf) => isLeafActive(leaf, pathname))
        : isLeafActive(sub, pathname)
    );
  };

  const activeParentId =
    visibleMenus.find((menu) => menu.subMenus && menuMatchesPath(menu, location.pathname))?.id ||
    null;

  const activeSectionId =
    visibleMenus
      .flatMap((menu) => menu.subMenus || [])
      .find(
        (sub) =>
          sub.subMenus && sub.subMenus.some((leaf) => isLeafActive(leaf, location.pathname))
      )?.id || null;

  const [menuSelection, setMenuSelection] = useState({
    pathname: location.pathname,
    menuId: activeParentId,
  });

  const [sectionSelection, setSectionSelection] = useState({
    pathname: location.pathname,
    sectionId: activeSectionId,
  });

  const expandedMenu =
    menuSelection.pathname === location.pathname
      ? menuSelection.menuId
      : activeParentId;

  const expandedSection =
    sectionSelection.pathname === location.pathname
      ? sectionSelection.sectionId
      : activeSectionId;

  const setExpandedMenu = (next) => {
    setMenuSelection((prev) => {
      const current = prev.pathname === location.pathname ? prev.menuId : activeParentId;
      const nextId = typeof next === 'function' ? next(current) : next;
      return { pathname: location.pathname, menuId: nextId };
    });
  };

  const setExpandedSection = (next) => {
    setSectionSelection((prev) => {
      const current =
        prev.pathname === location.pathname ? prev.sectionId : activeSectionId;
      const nextId = typeof next === 'function' ? next(current) : next;
      return { pathname: location.pathname, sectionId: nextId };
    });
  };

  // Toggle accordion Main Menu (only one expanded at a time)
  const handleMainMenuClick = (menuId) => {
    if (isCollapsed) {
      setIsCollapsed(false);
      setExpandedMenu(menuId);
      return;
    }
    setExpandedMenu((prev) => (prev === menuId ? null : menuId));
  };

  const handleSubSectionClick = (sectionId) => {
    setExpandedSection((prev) => (prev === sectionId ? null : sectionId));
  };

  return (
    <>
      {/* Mobile Backdrop */}
      {isMobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-[#0f172a]/35 backdrop-blur-xs lg:hidden"
          onClick={() => setIsMobileOpen(false)}
        />
      )}

      {/* Sidebar Container */}
      <aside
        className={`fixed top-0 left-0 z-50 h-screen bg-white border-r border-[#edf1f7] flex flex-col transition-all duration-300 ease-in-out ${isCollapsed ? 'w-20' : 'w-68'
          } ${isMobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}`}
      >
        {/* Top Brand / Logo Section with Toggle UI on the right side of Logo */}
        <div
          className={`h-22 flex items-center border-b border-[#f1f5f9] shrink-0 ${isCollapsed ? 'px-2 justify-center gap-1' : 'px-3.5 justify-between gap-2'
            }`}
        >
          {!isCollapsed ? (
            <div className="flex items-center overflow-hidden flex-1">
              <img
                src={loginLogo}
                alt="Sanko Gosei Ltd."
                className="h-12 w-auto max-w-[180px] object-contain object-left mix-blend-multiply"
              />
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setIsCollapsed(false)}
              title="Expand Sidebar"
              className="flex items-center justify-center cursor-pointer"
            >
              <img
                src={loginLogo}
                alt="Sanko Gosei"
                className="w-11 h-11 object-contain mix-blend-multiply"
              />
            </button>
          )}

          {/* Desktop Toggle Button on the right side of Logo (Hidden when collapsed) */}
          {!isCollapsed && (
            <button
              type="button"
              onClick={() => setIsCollapsed(true)}
              className="hidden lg:flex items-center justify-center w-9 h-9 rounded-xl bg-white border border-[#e2e8f0] text-[#64748b] hover:bg-[#f8fafc] hover:text-[#0c1bd6] hover:border-[#cbd5e1] shadow-2xs transition-all cursor-pointer shrink-0"
              aria-label="Collapse sidebar"
              title="Collapse Sidebar"
            >
              <PanelLeftClose className="w-[18px] h-[18px]" strokeWidth={2.2} />
            </button>
          )}

          {/* Mobile Close Button */}
          <button
            type="button"
            onClick={() => setIsMobileOpen(false)}
            className="lg:hidden p-1.5 rounded-lg text-[#64748b] hover:text-[#0f172a] hover:bg-[#f1f5f9] transition-colors cursor-pointer"
            aria-label="Close sidebar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Accordion Navigation Links */}
        <div className="flex-1 overflow-y-auto py-4 px-3.5">
          <ul className="space-y-1.5">
            {visibleMenus.map((menu) => {
              const Icon = menu.icon;
              const hasSubMenus = Boolean(menu.subMenus && menu.subMenus.length > 0);
              const isExpanded = expandedMenu === menu.id;
              const isParentActive =
                hasSubMenus && menuMatchesPath(menu, location.pathname);

              // Direct navigation item (Dashboard)
              if (!hasSubMenus) {
                return (
                  <li key={menu.id}>
                    <NavLink
                      to={menu.path}
                      onClick={() => {
                        setExpandedMenu(null);
                        setIsMobileOpen(false);
                      }}
                      title={isCollapsed ? menu.name : ''}
                      className={({ isActive }) =>
                        `group flex items-center gap-3.5 px-3.5 py-2.5 rounded-xl text-[13.5px] transition-all ${isCollapsed ? 'justify-center' : ''
                        } ${isActive
                          ? 'bg-[#0c1bd6] text-white font-semibold shadow-[0_6px_16px_rgba(12,27,214,0.25)]'
                          : 'text-[#334155] font-medium hover:bg-[#f4f7fb] hover:text-[#0f172a]'
                        }`
                      }
                    >
                      {({ isActive }) => (
                        <>
                          <Icon
                            className={`w-[18px] h-[18px] shrink-0 transition-colors ${isActive
                              ? 'text-white'
                              : 'text-[#475569] group-hover:text-[#0f172a]'
                              }`}
                          />
                          {!isCollapsed && <span className="truncate">{menu.name}</span>}
                        </>
                      )}
                    </NavLink>
                  </li>
                );
              }

              // Expandable Accordion Main Menu
              return (
                <li key={menu.id} className="space-y-1">
                  <button
                    type="button"
                    onClick={() => handleMainMenuClick(menu.id)}
                    title={isCollapsed ? menu.name : ''}
                    className={`w-full group flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl text-[13.5px] transition-all cursor-pointer ${isCollapsed ? 'justify-center' : ''
                      } ${isParentActive
                        ? 'bg-[#0c1bd6] text-white font-semibold shadow-[0_6px_16px_rgba(12,27,214,0.25)]'
                        : isExpanded
                          ? 'bg-[#eef4ff] text-[#0c1bd6] font-semibold'
                          : 'text-[#334155] font-medium hover:bg-[#f4f7fb] hover:text-[#0f172a]'
                      }`}
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <Icon
                        className={`w-[18px] h-[18px] shrink-0 transition-colors ${isParentActive
                          ? 'text-white'
                          : isExpanded
                            ? 'text-[#0c1bd6]'
                            : 'text-[#475569] group-hover:text-[#0f172a]'
                          }`}
                      />
                      {!isCollapsed && <span className="truncate">{menu.name}</span>}
                    </div>

                    {!isCollapsed && (
                      <span className="shrink-0">
                        {isExpanded ? (
                          <ChevronDown
                            className={`w-4 h-4 transition-transform duration-200 ${isParentActive ? 'text-white' : 'text-[#0c1bd6]'
                              }`}
                          />
                        ) : (
                          <ChevronRight className="w-4 h-4 text-[#94a3b8] group-hover:text-[#475569] transition-transform duration-200" />
                        )}
                      </span>
                    )}
                  </button>

                  {/* Animated Expandable Sub-Menus */}
                  {!isCollapsed && (
                    <div
                      className={`grid transition-all duration-300 ease-in-out ${isExpanded
                        ? 'grid-rows-[1fr] opacity-100 mt-1'
                        : 'grid-rows-[0fr] opacity-0'
                        }`}
                    >
                      <div className="overflow-hidden">
                        <ul className="ml-5 pl-3 border-l-2 border-[#e2e8f0] space-y-1 py-0.5">
                          {menu.subMenus.map((sub) => {
                            const SubIcon = sub.icon;
                            const hasNestedSubMenus = Boolean(sub.subMenus && sub.subMenus.length > 0);

                            if (hasNestedSubMenus) {
                              const isSectionExpanded = expandedSection === sub.id;
                              const isSectionActive = sub.subMenus.some((leaf) =>
                                isLeafActive(leaf, location.pathname)
                              );
                              return (
                                <li key={sub.id} className="space-y-1">
                                  <button
                                    type="button"
                                    onClick={() => handleSubSectionClick(sub.id)}
                                    className={`w-full group flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-[13px] transition-all cursor-pointer ${isSectionActive
                                      ? 'bg-[#eef4ff] text-[#0c1bd6] font-bold'
                                      : isSectionExpanded
                                        ? 'bg-[#f8fafc] text-[#0f172a] font-semibold'
                                        : 'text-[#475569] font-semibold hover:bg-[#f8fafc] hover:text-[#0f172a]'
                                      }`}
                                  >
                                    <span className="flex items-center gap-2.5 min-w-0">
                                      <SubIcon
                                        className={`w-4 h-4 shrink-0 ${isSectionActive
                                          ? 'text-[#0c1bd6]'
                                          : 'text-[#64748b] group-hover:text-[#0f172a]'
                                          }`}
                                      />
                                      <span className="truncate">{sub.name}</span>
                                    </span>
                                    {isSectionExpanded ? (
                                      <ChevronDown className="w-3.5 h-3.5 shrink-0 text-[#0c1bd6]" />
                                    ) : (
                                      <ChevronRight className="w-3.5 h-3.5 shrink-0 text-[#94a3b8]" />
                                    )}
                                  </button>

                                  <div
                                    className={`grid transition-all duration-300 ease-in-out ${isSectionExpanded
                                      ? 'grid-rows-[1fr] opacity-100'
                                      : 'grid-rows-[0fr] opacity-0'
                                      }`}
                                  >
                                    <div className="overflow-hidden">
                                      <ul className="ml-3.5 pl-2.5 border-l border-[#e2e8f0] space-y-0.5 py-0.5">
                                        {sub.subMenus.map((leaf) => {
                                          const LeafIcon = leaf.icon;
                                          const leafActive = isLeafActive(leaf, location.pathname);
                                          return (
                                            <li key={leaf.path}>
                                              <NavLink
                                                to={leaf.path}
                                                end
                                                onClick={() => setIsMobileOpen(false)}
                                                className={`group flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-[12.5px] transition-all ${leafActive
                                                  ? 'bg-[#0c1bd6]/10 text-[#0c1bd6] font-bold'
                                                  : 'text-[#64748b] font-medium hover:bg-[#f8fafc] hover:text-[#0f172a]'
                                                  }`}
                                              >
                                                <LeafIcon
                                                  className={`w-3.5 h-3.5 shrink-0 ${leafActive
                                                    ? 'text-[#0c1bd6]'
                                                    : 'text-[#94a3b8] group-hover:text-[#475569]'
                                                    }`}
                                                />
                                                <span className="truncate">{leaf.name}</span>
                                              </NavLink>
                                            </li>
                                          );
                                        })}
                                      </ul>
                                    </div>
                                  </div>
                                </li>
                              );
                            }

                            const subActive = isLeafActive(sub, location.pathname);
                            return (
                              <li key={sub.path}>
                                <NavLink
                                  to={sub.path}
                                  end
                                  onClick={() => setIsMobileOpen(false)}
                                  className={`group flex items-center gap-2.5 px-3 py-2 rounded-xl text-[13px] transition-all ${subActive
                                    ? 'bg-[#eef4ff] text-[#0c1bd6] font-bold'
                                    : 'text-[#64748b] font-medium hover:bg-[#f8fafc] hover:text-[#0f172a]'
                                    }`}
                                >
                                  <SubIcon
                                    className={`w-4 h-4 shrink-0 transition-colors ${subActive
                                      ? 'text-[#0c1bd6]'
                                      : 'text-[#94a3b8] group-hover:text-[#475569]'
                                      }`}
                                  />
                                  <span className="truncate">{sub.name}</span>
                                </NavLink>
                              </li>
                            );
                          })}
                        </ul>
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </div>

        {/* Bottom Logout Section */}
        <div className="p-3.5 border-t border-[#f1f5f9] shrink-0">
          <button
            type="button"
            onClick={handleLogout}
            title={isCollapsed ? 'Logout' : ''}
            className={`w-full group flex items-center gap-3.5 px-3.5 py-2.5 rounded-xl text-[13.5px] font-semibold text-red-600 hover:bg-red-50 transition-all cursor-pointer ${isCollapsed ? 'justify-center' : ''
              }`}
          >
            <LogOut className="w-[18px] h-[18px] shrink-0" />
            {!isCollapsed && <span className="truncate">Logout</span>}
          </button>
        </div>
      </aside>
    </>
  );
};

export default Sidebar;
