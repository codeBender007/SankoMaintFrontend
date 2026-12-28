import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { QrCode, ScanLine, ClipboardCheck } from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';
import GenerateQRTab from './GenerateQRTab';
import ScanQRTab from './ScanQRTab';
import ScannedChecksheetsTab from './ScannedChecksheetsTab';
import './machineQR.css';

const TABS = [
  { id: 'generate', label: 'Generate', icon: QrCode },
  { id: 'scan', label: 'Scan', icon: ScanLine },
  { id: 'checksheets', label: 'Checksheets', icon: ClipboardCheck },
];

const VALID_TAB_IDS = new Set(TABS.map((t) => t.id));

const MachineQRPage = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const { activeRole, user } = useAuth();
  const [lastScanResult, setLastScanResult] = useState(null);

  const normalizedRole = String(activeRole || user?.role || user?.roleName || '')
    .trim()
    .toLowerCase();
  const defaultTab = normalizedRole === 'technician' ? 'scan' : 'generate';

  const tabParam = String(searchParams.get('tab') || '').trim().toLowerCase();
  const activeTab = VALID_TAB_IDS.has(tabParam) ? tabParam : defaultTab;
  const tokenParam = String(searchParams.get('token') || '').trim();

  const handleSelectTab = (tabId) => {
    const next = new URLSearchParams();
    next.set('tab', tabId);
    if (tabId === 'checksheets' && tokenParam) {
      next.set('token', tokenParam);
    }
    setSearchParams(next);
  };

  const handleScanSuccess = (qrToken, scanData = null) => {
    if (scanData) {
      setLastScanResult(scanData);
    }
    const next = new URLSearchParams();
    next.set('tab', 'checksheets');
    next.set('token', qrToken);
    setSearchParams(next);
  };

  return (
    <div className="space-y-5">
      {/* Top 3-Tab Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3 qr-no-print">
        <div className="inline-flex items-center bg-white border border-[#edf1f7] p-1 rounded-2xl shadow-[0_2px_10px_rgba(15,23,42,0.03)] gap-1">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleSelectTab(tab.id)}
                className={`px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-2 transition-all cursor-pointer ${
                  isActive
                    ? 'bg-[#0c1bd6] text-white shadow-[0_4px_12px_rgba(12,27,214,0.22)]'
                    : 'text-[#475569] hover:text-[#0c1bd6] hover:bg-[#f3f6fb]'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Tab Content */}
      {activeTab === 'generate' && (
        <GenerateQRTab
          onOpenScannedToken={(token) => handleScanSuccess(token, null)}
        />
      )}

      {activeTab === 'scan' && <ScanQRTab onScanSuccess={handleScanSuccess} />}

      {activeTab === 'checksheets' && (
        <ScannedChecksheetsTab
          qrToken={tokenParam}
          initialScanData={lastScanResult}
          onGoToScan={() => handleSelectTab('scan')}
        />
      )}
    </div>
  );
};

export default MachineQRPage;
