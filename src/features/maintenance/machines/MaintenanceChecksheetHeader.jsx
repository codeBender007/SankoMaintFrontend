import { ArrowLeft, Lock, Printer, RotateCcw, Save, Send } from 'lucide-react';
import StatusBadge from '../../../components/common/StatusBadge';

const MaintenanceChecksheetHeader = ({
  backLabel = 'PM Schedule',
  onBack,
  recordCode = '',
  status = '',
  statusVariant = 'blue',
  machineId = '',
  machineName = '',
  frequency = '',
  scheduledDate = '',
  checkpointCount = 0,
  assignedTechnician = '',
  isEditable = false,
  isSavingDraft = false,
  isSubmitting = false,
  onClear,
  onSaveDraft,
  onSubmit,
  onPrint = () => window.print(),
  extraActions = null,
}) => {
  const frequencyTitle = frequency ? `${frequency} Maintenance` : '';

  return (
    <section className="bg-white rounded-2xl border border-[#edf1f7] p-4 shadow-[0_2px_12px_rgba(15,23,42,0.03)] flex flex-col xl:flex-row xl:items-center justify-between gap-3 print:hidden">
      <div className="flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          onClick={onBack}
          className="h-9 px-3 rounded-xl bg-[#f3f6fb] hover:bg-[#e8effa] text-[#334155] hover:text-[#0c1bd6] text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>{backLabel}</span>
        </button>

        {recordCode && (
          <span className="px-2.5 py-1 rounded-lg bg-[#eef4ff] text-[#0c1bd6] text-xs font-extrabold">
            {recordCode}
          </span>
        )}

        {status && (
          <StatusBadge status={status} variant={statusVariant} showDot />
        )}

        {(machineId || machineName) && (
          <span className="text-xs font-bold text-[#0f172a]">
            {machineId}
            {machineId && machineName ? ' — ' : ''}
            {machineName}
          </span>
        )}

        {frequencyTitle && (
          <StatusBadge
            status={frequencyTitle}
            variant="blue"
            className="px-2.5 py-1 text-xs"
          />
        )}

        {(scheduledDate || checkpointCount > 0 || assignedTechnician) && (
          <span className="text-xs font-medium text-[#64748b]">
            {scheduledDate ? `• ${scheduledDate}` : ''}
            {checkpointCount > 0 ? ` (${checkpointCount} checkpoints)` : ''}
            {assignedTechnician ? ` • Tech: ${assignedTechnician}` : ''}
          </span>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {extraActions}

        {isEditable ? (
          <>
            {onClear && (
              <button
                type="button"
                disabled={isSavingDraft || isSubmitting}
                onClick={onClear}
                className="h-9 px-3 rounded-xl bg-white border border-[#d6deeb] hover:bg-[#f3f6fb] disabled:opacity-60 text-[#334155] hover:text-[#0c1bd6] text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:cursor-not-allowed"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Clear</span>
              </button>
            )}
            {onSaveDraft && (
              <button
                type="button"
                disabled={isSavingDraft || isSubmitting}
                onClick={onSaveDraft}
                className="h-9 px-3.5 rounded-xl bg-white border border-[#d6deeb] hover:bg-[#f8fafc] disabled:opacity-60 text-[#334155] text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:cursor-wait"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{isSavingDraft ? 'Saving...' : 'Save Draft'}</span>
              </button>
            )}
            {onSubmit && (
              <button
                type="button"
                disabled={isSubmitting || isSavingDraft}
                onClick={onSubmit}
                className="h-9 px-4 rounded-xl bg-[#0c1bd6] hover:bg-[#0915ad] disabled:opacity-60 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-[0_4px_12px_rgba(12,27,214,0.22)] transition-all cursor-pointer disabled:cursor-wait"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{isSubmitting ? 'Submitting...' : 'Submit Checksheet'}</span>
              </button>
            )}
          </>
        ) : (
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#f1f5f9] text-[#475569] text-xs font-bold">
            <Lock className="w-3.5 h-3.5" />
            <span>Read-Only</span>
          </span>
        )}

        <button
          type="button"
          onClick={onPrint}
          className="h-9 px-3.5 rounded-xl bg-white border border-[#d6deeb] hover:bg-[#f3f6fb] text-[#334155] hover:text-[#0c1bd6] text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
        >
          <Printer className="w-3.5 h-3.5" />
          <span>Print</span>
        </button>
      </div>
    </section>
  );
};

export default MaintenanceChecksheetHeader;
