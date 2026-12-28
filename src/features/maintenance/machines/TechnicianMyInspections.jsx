import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ClipboardCheck, ArrowUpRight, CalendarClock } from 'lucide-react';
import { useMachines } from '../../../context/MachineContext';
import { useAuth } from '../../../context/AuthContext';
import StatusBadge from '../../../components/common/StatusBadge';
import {
  TASK_STATUS_VARIANTS,
  FREQUENCY_BADGE_VARIANTS,
  isSameTechnician,
} from './inspectionScheduleService';

const TABS = [
  { id: 'due_today', label: 'Due Today' },
  { id: 'upcoming', label: 'Upcoming' },
  { id: 'overdue', label: 'Overdue' },
  { id: 'submitted', label: 'Submitted' },
  { id: 'completed', label: 'Completed' },
];

const TechnicianMyInspections = () => {
  const navigate = useNavigate();
  const { inspectionTasks } = useMachines();
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState('due_today');

  // Strictly scope to the authenticated Technician's assigned inspection tasks
  const myTasks = useMemo(
    () => inspectionTasks.filter((t) => isSameTechnician(t, user)),
    [inspectionTasks, user]
  );

  const grouped = useMemo(
    () => ({
      due_today: myTasks.filter((t) => t.isDueToday && t.status === 'Pending'),
      upcoming: myTasks.filter((t) => t.status === 'Upcoming'),
      overdue: myTasks.filter((t) => t.status === 'Overdue'),
      submitted: myTasks.filter(
        (t) => t.status === 'Submitted' || t.status === 'Under Review'
      ),
      completed: myTasks.filter((t) => t.status === 'Completed'),
    }),
    [myTasks]
  );

  const visibleTasks = grouped[activeTab] || [];

  const handleOpenInspection = (task) => {
    const params = new URLSearchParams();
    params.set('id', task.machineId);
    params.set('taskId', task.taskId);
    if (task.scheduleId) params.set('scheduleId', task.scheduleId);
    if (task.frequency) params.set('frequency', task.frequency);
    if (task.scheduledDueDate) params.set('dueDate', task.scheduledDueDate);
    if (task.checksheetRecordId) {
      params.set('recordId', task.checksheetRecordId);
    }
    navigate(`/machines/checksheet?${params.toString()}`);
  };

  return (
    <section className="bg-white rounded-2xl border border-[#e8eef5] shadow-[0_1px_3px_rgba(15,23,42,0.03)] overflow-hidden">
      <div className="p-5 sm:p-6 border-b border-[#f1f5f9] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <ClipboardCheck className="w-5 h-5 text-[#0c1bd6]" />
              <h3 className="text-base font-extrabold text-[#0f172a]">
                My Inspections
              </h3>
            </div>
            <p className="text-xs font-medium text-[#64748b] mt-0.5">
              Scheduled machine inspections assigned to{' '}
              <strong className="text-[#0f172a]">
                {user?.name || 'Technician'}
              </strong>
              . Open a task to complete the applicable frequency checkpoints.
            </p>
          </div>

          <button
            type="button"
            onClick={() => navigate('/pm/calendar?tab=inspection')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#eef4ff] hover:bg-[#0c1bd6] text-[#0c1bd6] hover:text-white text-xs font-bold transition-all cursor-pointer self-start sm:self-auto"
          >
            <CalendarClock className="w-3.5 h-3.5" />
            <span>View Full Schedule</span>
          </button>
        </div>

        {/* Filter Tabs */}
        <div className="flex flex-wrap items-center gap-2">
          {TABS.map((tab) => {
            const count = grouped[tab.id]?.length || 0;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition-all cursor-pointer ${
                  isActive
                    ? 'bg-[#0c1bd6] text-white shadow-xs'
                    : 'bg-[#f3f6fb] text-[#475569] hover:bg-[#e8effa] hover:text-[#0c1bd6]'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`px-1.5 py-0.5 rounded-md text-[10.5px] font-extrabold ${
                    isActive
                      ? 'bg-white/20 text-white'
                      : 'bg-white text-[#334155]'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Tasks Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-[#f8fafc] border-b border-[#f1f5f9] text-[11px] font-bold text-[#64748b] uppercase tracking-wider">
              <th className="py-3 px-5 whitespace-nowrap">Machine</th>
              <th className="py-3 px-5 whitespace-nowrap">Frequency</th>
              <th className="py-3 px-5 whitespace-nowrap">Scheduled Due Date</th>
              <th className="py-3 px-5 whitespace-nowrap">Status</th>
              <th className="py-3 px-5 text-right whitespace-nowrap">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#f1f5f9] text-[13px]">
            {visibleTasks.map((task) => (
              <tr key={task.taskId} className="hover:bg-[#f8fafc] transition-colors">
                <td className="py-3 px-5 whitespace-nowrap">
                  <p className="font-bold text-[#0c1bd6]">{task.machineId}</p>
                  <p className="text-[11.5px] font-medium text-[#334155]">
                    {task.machineName}
                  </p>
                </td>
                <td className="py-3 px-5 whitespace-nowrap">
                  <StatusBadge
                    status={task.frequency}
                    variant={FREQUENCY_BADGE_VARIANTS[task.frequency] || 'blue'}
                    className="px-2.5 py-0.5 text-xs"
                  />
                </td>
                <td className="py-3 px-5 font-semibold text-[#0f172a] whitespace-nowrap">
                  {task.scheduledDueDate}
                </td>
                <td className="py-3 px-5 whitespace-nowrap">
                  <div className="flex items-center gap-1.5">
                    <StatusBadge
                      status={task.status}
                      variant={TASK_STATUS_VARIANTS[task.status] || 'slate'}
                      showDot
                      className="px-2.5 py-0.5 text-xs"
                    />
                    {task.hasDraft && (
                      <span className="text-[10.5px] font-bold text-[#64748b]">
                        (Draft)
                      </span>
                    )}
                  </div>
                </td>
                <td className="py-3 px-5 text-right whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => handleOpenInspection(task)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#eef4ff] hover:bg-[#0c1bd6] text-[#0c1bd6] hover:text-white text-xs font-bold transition-all cursor-pointer"
                  >
                    <span>
                      {task.status === 'Submitted' ||
                      task.status === 'Under Review' ||
                      task.status === 'Completed'
                        ? 'View Inspection'
                        : task.hasDraft
                          ? 'Continue Draft'
                          : 'Open Inspection'}
                    </span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                </td>
              </tr>
            ))}

            {visibleTasks.length === 0 && (
              <tr>
                <td colSpan={5} className="py-10 text-center text-xs font-medium text-[#64748b]">
                  {myTasks.length === 0
                    ? 'No machine inspections are currently scheduled for you.'
                    : `No inspections in "${TABS.find((t) => t.id === activeTab)?.label || ''}".`}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
};

export default TechnicianMyInspections;
