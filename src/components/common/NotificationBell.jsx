import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bell,
  CheckCheck,
  Trash2,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  Info,
  ArrowUpRight,
  Package,
} from 'lucide-react';
import { useNotifications } from '../../context/NotificationContext';
import { useInventory } from '../../context/InventoryContext';
import { getReorderStatus } from '../../features/maintenance/inventory/inventoryData';

const TYPE_META = {
  success: {
    iconBg: 'bg-[#e8f8ef] text-[#15803d]',
    Icon: CheckCircle2,
  },
  error: {
    iconBg: 'bg-[#feeceb] text-[#b91c1c]',
    Icon: AlertCircle,
  },
  warning: {
    iconBg: 'bg-[#fff4e5] text-[#c2410c]',
    Icon: AlertTriangle,
  },
  info: {
    iconBg: 'bg-[#eef4ff] text-[#0c1bd6]',
    Icon: Info,
  },
};

const formatTimestamp = (iso) => {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return String(iso);
  const diffMs = Date.now() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  if (diffMins < 1) return 'Just now';
  if (diffMins < 60) return `${diffMins}m ago`;
  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  return date.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
};

const NotificationBell = () => {
  const navigate = useNavigate();
  const {
    notifications,
    unreadCount,
    markAsRead,
    markAllAsRead,
    clearHistory,
  } = useNotifications();
  const { spareParts = [] } = useInventory();

  const [isOpen, setIsOpen] = useState(false);
  const [filterTab, setFilterTab] = useState('all'); // 'all' | 'unread' | 'reorder'
  const [confirmClear, setConfirmClear] = useState(false);
  const panelRef = useRef(null);

  const reorderAlerts = useMemo(() => {
    return spareParts
      .map((part) => {
        const alertLabel = getReorderStatus(
          part.availableStock,
          part.reorderLevel
        );
        if (!alertLabel) return null;
        return {
          ...part,
          alertLabel,
          isUrgent: Number(part.availableStock) <= 0,
        };
      })
      .filter(Boolean)
      .sort((a, b) => Number(b.isUrgent) - Number(a.isUrgent));
  }, [spareParts]);

  const totalBadgeCount = unreadCount + reorderAlerts.length;

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (panelRef.current && !panelRef.current.contains(e.target)) {
        setIsOpen(false);
        setConfirmClear(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const visibleItems = useMemo(() => {
    if (filterTab === 'unread') {
      return notifications.filter((n) => !n.read);
    }
    return notifications;
  }, [notifications, filterTab]);

  const handleItemClick = (item) => {
    if (!item.read) {
      markAsRead(item.id);
    }
    setIsOpen(false);
    setConfirmClear(false);
    if (item.route) {
      navigate(item.route);
    }
  };

  const handleConfirmClear = () => {
    clearHistory();
    setConfirmClear(false);
  };

  return (
    <div className="relative" ref={panelRef}>
      <button
        type="button"
        onClick={() => {
          setIsOpen((prev) => !prev);
          setConfirmClear(false);
        }}
        aria-label="Notifications"
        className="relative w-10 h-10 rounded-xl bg-[#f3f6fb] hover:bg-[#e8effa] text-[#334155] hover:text-[#0c1bd6] flex items-center justify-center transition-colors cursor-pointer"
      >
        <Bell className="w-[18px] h-[18px]" />
        {totalBadgeCount > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#dc2626] text-white text-[10px] font-extrabold flex items-center justify-center shadow-xs">
            {totalBadgeCount > 99 ? '99+' : totalBadgeCount}
          </span>
        )}
      </button>

      {isOpen && (
        <div className="absolute right-0 mt-3 w-[calc(100vw-2rem)] sm:w-96 bg-white rounded-2xl shadow-[0_20px_50px_rgba(15,23,42,0.14)] border border-[#edf1f7] overflow-hidden z-50">
          {/* Header */}
          <div className="px-4 py-3.5 bg-[#f8fafc] border-b border-[#edf1f7] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-extrabold text-[#0f172a]">
                Notifications
              </h3>
              {unreadCount > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-[#eef4ff] text-[#0c1bd6] text-[10.5px] font-extrabold">
                  {unreadCount} unread
                </span>
              )}
            </div>

            {unreadCount > 0 && (
              <button
                type="button"
                onClick={markAllAsRead}
                className="inline-flex items-center gap-1 text-[11px] font-bold text-[#0c1bd6] hover:text-[#07118c] cursor-pointer"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                <span>Mark all read</span>
              </button>
            )}
          </div>

          {/* All / Unread / Reorder Filter Tabs */}
          <div className="px-4 py-2 border-b border-[#f1f5f9] flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setFilterTab('all')}
              className={`px-3 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                filterTab === 'all'
                  ? 'bg-[#0c1bd6] text-white'
                  : 'bg-[#f3f6fb] text-[#475569] hover:bg-[#e8effa]'
              }`}
            >
              All ({notifications.length})
            </button>
            <button
              type="button"
              onClick={() => setFilterTab('unread')}
              className={`px-3 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                filterTab === 'unread'
                  ? 'bg-[#0c1bd6] text-white'
                  : 'bg-[#f3f6fb] text-[#475569] hover:bg-[#e8effa]'
              }`}
            >
              Unread ({unreadCount})
            </button>
            <button
              type="button"
              onClick={() => setFilterTab('reorder')}
              className={`px-3 py-1 rounded-lg text-xs font-bold inline-flex items-center gap-1 transition-colors cursor-pointer ${
                filterTab === 'reorder'
                  ? 'bg-[#dc2626] text-white'
                  : reorderAlerts.length > 0
                    ? 'bg-[#fef2f2] text-[#b91c1c] hover:bg-[#fee2e2]'
                    : 'bg-[#f3f6fb] text-[#475569] hover:bg-[#e8effa]'
              }`}
            >
              <Package className="w-3 h-3" />
              <span>Reorder ({reorderAlerts.length})</span>
            </button>
          </div>

          {/* Live Spare Parts Reorder Quick Strip (when viewing All/Unread and reorder items exist) */}
          {filterTab !== 'reorder' && reorderAlerts.length > 0 && (
            <div className="px-4 py-2.5 bg-[#fffbeb] border-b border-[#fde68a] flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setFilterTab('reorder')}
                className="inline-flex items-center gap-1.5 text-[11.5px] font-bold text-[#92400e] hover:text-[#78350f] cursor-pointer text-left"
              >
                <AlertTriangle className="w-3.5 h-3.5 text-[#d97706] shrink-0" />
                <span>
                  {reorderAlerts.length} spare part
                  {reorderAlerts.length > 1 ? 's' : ''} need reorder / refill
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsOpen(false);
                  navigate('/inventory/spare-parts?reorder=1');
                }}
                className="inline-flex items-center gap-0.5 text-[11px] font-extrabold text-[#0c1bd6] hover:underline shrink-0 cursor-pointer"
              >
                <span>Open</span>
                <ArrowUpRight className="w-3 h-3" />
              </button>
            </div>
          )}

          {/* Notification List */}
          <div className="max-h-80 overflow-y-auto divide-y divide-[#f1f5f9]">
            {filterTab === 'reorder' ? (
              reorderAlerts.length === 0 ? (
                <div className="py-10 px-4 text-center">
                  <Package className="w-7 h-7 text-[#cbd5e1] mx-auto mb-2" />
                  <p className="text-xs font-bold text-[#475569]">
                    All spare parts are above reorder level
                  </p>
                  <p className="text-[11px] text-[#94a3b8] mt-1">
                    Parts with Available ≤ Reorder Level appear here live.
                  </p>
                </div>
              ) : (
                <>
                  {reorderAlerts.map((part) => (
                    <button
                      key={`reorder-${part.partId}`}
                      type="button"
                      onClick={() => {
                        setIsOpen(false);
                        navigate('/inventory/spare-parts?reorder=1');
                      }}
                      className="w-full text-left px-4 py-3 flex items-start gap-3 bg-white hover:bg-[#f8fafc] transition-colors cursor-pointer"
                    >
                      <div
                        className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${
                          part.isUrgent
                            ? 'bg-[#feeceb] text-[#b91c1c]'
                            : 'bg-[#fff4e5] text-[#c2410c]'
                        }`}
                      >
                        {part.isUrgent ? (
                          <AlertCircle className="w-4 h-4" />
                        ) : (
                          <AlertTriangle className="w-4 h-4" />
                        )}
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-xs font-extrabold text-[#0f172a] truncate">
                            #{part.partId} — {part.partName}
                          </p>
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-bold shrink-0 ${
                              part.isUrgent
                                ? 'bg-[#fee2e2] text-[#b91c1c]'
                                : 'bg-[#fef3c7] text-[#b45309]'
                            }`}
                          >
                            {part.isUrgent ? 'Urgent Refill' : 'Reorder'}
                          </span>
                        </div>
                        <p className="text-[11px] font-semibold text-[#475569] mt-0.5">
                          Available:{' '}
                          <strong
                            className={
                              part.isUrgent
                                ? 'text-[#b91c1c]'
                                : 'text-[#c2410c]'
                            }
                          >
                            {part.availableStock}
                          </strong>{' '}
                          • Reorder Level:{' '}
                          <strong className="text-[#0f172a]">
                            {part.reorderLevel}
                          </strong>
                        </p>
                        <div className="flex flex-wrap items-center justify-between gap-2 mt-1 text-[10.5px] text-[#64748b]">
                          <span>
                            Lead: {part.leadTime || '-'} • Loc:{' '}
                            {part.storageLocation || '-'}
                          </span>
                          <span className="inline-flex items-center gap-0.5 font-bold text-[#0c1bd6]">
                            <span>Spare Parts</span>
                            <ArrowUpRight className="w-3 h-3" />
                          </span>
                        </div>
                      </div>
                    </button>
                  ))}
                  <div className="p-2.5 bg-[#f8fafc] text-center">
                    <button
                      type="button"
                      onClick={() => {
                        setIsOpen(false);
                        navigate('/inventory/spare-parts?reorder=1');
                      }}
                      className="text-xs font-bold text-[#0c1bd6] hover:underline inline-flex items-center gap-1 cursor-pointer"
                    >
                      <span>View All Reorder Parts in Spare Parts</span>
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </>
              )
            ) : visibleItems.length === 0 ? (
              <div className="py-10 px-4 text-center">
                <Bell className="w-7 h-7 text-[#cbd5e1] mx-auto mb-2" />
                <p className="text-xs font-bold text-[#475569]">
                  {filterTab === 'unread'
                    ? 'No unread notifications'
                    : 'No notifications yet'}
                </p>
                <p className="text-[11px] text-[#94a3b8] mt-1">
                  Workflow alerts and action updates will appear here.
                </p>
              </div>
            ) : (
              visibleItems.map((item) => {
                const meta = TYPE_META[item.type] || TYPE_META.info;
                const { Icon } = meta;

                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleItemClick(item)}
                    className={`w-full text-left px-4 py-3 flex items-start gap-3 transition-colors cursor-pointer ${
                      item.read
                        ? 'bg-white hover:bg-[#f8fafc]'
                        : 'bg-[#f4f8ff] hover:bg-[#eaf2ff]'
                    }`}
                  >
                    <div
                      className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${meta.iconBg}`}
                    >
                      <Icon className="w-4 h-4" />
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-xs font-extrabold text-[#0f172a] leading-snug">
                          {item.title}
                        </p>
                        {!item.read && (
                          <span className="w-2 h-2 rounded-full bg-[#0c1bd6] shrink-0 mt-1" />
                        )}
                      </div>
                      <p className="text-[11.5px] font-medium text-[#475569] mt-0.5 leading-relaxed break-words">
                        {item.message}
                      </p>
                      <div className="flex items-center justify-between gap-2 mt-1.5">
                        <span className="text-[10.5px] font-semibold text-[#94a3b8]">
                          {formatTimestamp(item.timestamp)}
                        </span>
                        {item.route && (
                          <span className="inline-flex items-center gap-0.5 text-[10.5px] font-bold text-[#0c1bd6]">
                            <span>View</span>
                            <ArrowUpRight className="w-3 h-3" />
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>

          {/* Footer: Clear History with confirmation */}
          {notifications.length > 0 && (
            <div className="px-4 py-2.5 bg-[#f8fafc] border-t border-[#edf1f7]">
              {confirmClear ? (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-[#b91c1c]">
                    Clear notification history?
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setConfirmClear(false)}
                      className="px-2.5 py-1 rounded-lg bg-white border border-[#d6deeb] text-[11px] font-bold text-[#475569] hover:bg-[#f1f5f9] cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleConfirmClear}
                      className="px-2.5 py-1 rounded-lg bg-[#dc2626] text-[11px] font-bold text-white hover:bg-[#b91c1c] cursor-pointer"
                    >
                      Confirm
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmClear(true)}
                  className="w-full inline-flex items-center justify-center gap-1.5 py-1 text-[11.5px] font-bold text-[#64748b] hover:text-[#dc2626] transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Clear History</span>
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default NotificationBell;
