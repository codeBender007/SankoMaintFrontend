import { CheckCircle2, AlertCircle, AlertTriangle, Info, X } from 'lucide-react';
import { useNotifications } from '../../context/NotificationContext';

const TOAST_STYLES = {
  success: {
    container: 'bg-white border-[#bbf7d0] text-[#0f172a]',
    iconWrap: 'bg-[#e8f8ef] text-[#15803d]',
    accent: 'bg-[#16a34a]',
    Icon: CheckCircle2,
  },
  error: {
    container: 'bg-white border-[#fecaca] text-[#0f172a]',
    iconWrap: 'bg-[#feeceb] text-[#b91c1c]',
    accent: 'bg-[#dc2626]',
    Icon: AlertCircle,
  },
  warning: {
    container: 'bg-white border-[#fed7aa] text-[#0f172a]',
    iconWrap: 'bg-[#fff4e5] text-[#c2410c]',
    accent: 'bg-[#ea580c]',
    Icon: AlertTriangle,
  },
  info: {
    container: 'bg-white border-[#bfdbfe] text-[#0f172a]',
    iconWrap: 'bg-[#eef4ff] text-[#0c1bd6]',
    accent: 'bg-[#0c1bd6]',
    Icon: Info,
  },
};

const NotificationToast = () => {
  const { toasts, dismissToast } = useNotifications();

  if (!toasts || toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      aria-atomic="false"
      className="fixed top-5 right-5 z-[100] flex flex-col gap-2.5 w-[calc(100vw-2.5rem)] max-w-sm pointer-events-none"
    >
      {toasts.map((toast) => {
        const style = TOAST_STYLES[toast.type] || TOAST_STYLES.info;
        const { Icon } = style;

        return (
          <div
            key={toast.id}
            role="status"
            className={`pointer-events-auto relative overflow-hidden rounded-2xl border p-3.5 shadow-[0_14px_34px_rgba(15,23,42,0.12)] flex items-start gap-3 transition-all ${style.container}`}
          >
            <span
              className={`absolute left-0 top-0 bottom-0 w-1 ${style.accent}`}
            />

            <div
              className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ml-1 ${style.iconWrap}`}
            >
              <Icon className="w-4 h-4" />
            </div>

            <div className="flex-1 min-w-0">
              <p className="text-xs font-extrabold text-[#0f172a] leading-snug">
                {toast.title}
              </p>
              <p className="text-[11.5px] font-medium text-[#475569] mt-0.5 leading-relaxed break-words">
                {toast.message}
              </p>
            </div>

            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              aria-label="Close notification"
              className="p-1 rounded-lg text-[#64748b] hover:text-[#0f172a] hover:bg-[#f1f5f9] transition-colors shrink-0 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
};

export default NotificationToast;
