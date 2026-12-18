import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  Save,
  Send,
  Lock,
  AlertTriangle,
  Printer,
  Loader2,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useBreakdowns } from '../../context/BreakdownContext';
import { useNotifications } from '../../context/NotificationContext';
import StatusBadge from '../../components/common/StatusBadge';
import { RCA_STATUS_VARIANTS } from './rcaData';
import {
  createDefaultProblemAnalysisSheet,
  buildProblemAnalysisSheetFromReport,
} from './problemAnalysisSheetData';
import { extractRcaApiError } from './rcaService';
import ProblemAnalysisSheet from './ProblemAnalysisSheet';

const RCAForm = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const breakdownIdParam = searchParams.get('breakdownId');
  const rcaIdParam = searchParams.get('rcaId');

  const { user, hasPermission } = useAuth();
  const { notify } = useNotifications();
  const {
    breakdowns,
    rcaEligibleBreakdowns,
    getRcaByBreakdownId,
    fetchBreakdownById,
    fetchRcaByBreakdown,
    fetchRcaById,
    saveRcaReport,
    uploadRcaImage,
  } = useBreakdowns();

  const contextBreakdown =
    breakdowns.find((b) => b.breakdownId === breakdownIdParam) ||
    (!breakdownIdParam && !rcaIdParam ? rcaEligibleBreakdowns[0] || null : null);

  const [fetchedBreakdown, setFetchedBreakdown] = useState(null);
  const [savedRca, setSavedRca] = useState(() =>
    contextBreakdown ? getRcaByBreakdownId(contextBreakdown.breakdownId) : null
  );
  const [sheet, setSheet] = useState(() => {
    const initialRca = contextBreakdown
      ? getRcaByBreakdownId(contextBreakdown.breakdownId)
      : null;
    return initialRca
      ? buildProblemAnalysisSheetFromReport(initialRca, contextBreakdown)
      : createDefaultProblemAnalysisSheet();
  });
  const [pendingPhotoFile, setPendingPhotoFile] = useState(null);
  const [isLoading, setIsLoading] = useState(
    Boolean(breakdownIdParam || rcaIdParam)
  );
  const [loadError, setLoadError] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const breakdown = contextBreakdown || fetchedBreakdown;

  useEffect(() => {
    if (!breakdownIdParam && !rcaIdParam) {
      return undefined;
    }

    let isMounted = true;
    const loadRcaData = async () => {
      setIsLoading(true);
      setLoadError('');
      try {
        let loadedRca = null;
        if (rcaIdParam) {
          loadedRca = await fetchRcaById(rcaIdParam);
        } else if (breakdownIdParam) {
          loadedRca = await fetchRcaByBreakdown(breakdownIdParam);
        }

        const targetBreakdownId =
          breakdownIdParam || loadedRca?.breakdownId || null;
        if (
          targetBreakdownId &&
          !breakdowns.some((b) => b.breakdownId === targetBreakdownId)
        ) {
          try {
            const bd = await fetchBreakdownById(targetBreakdownId);
            if (isMounted && bd) {
              setFetchedBreakdown(bd);
            }
          } catch {
            // Breakdown summary may still be present on loadedRca.breakdown
          }
        }

        if (!isMounted) return;

        if (loadedRca) {
          setSavedRca(loadedRca);
          setSheet(buildProblemAnalysisSheetFromReport(loadedRca, breakdown));
        } else {
          setSavedRca(null);
          setSheet(createDefaultProblemAnalysisSheet());
        }
      } catch (err) {
        if (isMounted) {
          setLoadError(
            extractRcaApiError(err, 'Failed to load RCA sheet from server.')
          );
        }
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    };

    loadRcaData();

    return () => {
      isMounted = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [breakdownIdParam, rcaIdParam]);

  if (isLoading) {
    return (
      <div className="bg-white rounded-2xl border border-[#edf1f7] p-8 text-center space-y-3">
        <Loader2 className="w-6 h-6 animate-spin text-[#0b57d0] mx-auto" />
        <p className="text-sm font-semibold text-[#64748b]">
          Loading Problem Analysis Sheet from server...
        </p>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="bg-white rounded-2xl border border-[#edf1f7] p-8 text-center space-y-4">
        <p className="text-sm font-bold text-[#b91c1c]">{loadError}</p>
        <div className="flex items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={() => navigate('/breakdowns/rca')}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-[#d6deeb] text-[#334155] text-xs font-bold cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to RCA Management</span>
          </button>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0b57d0] text-white text-xs font-bold cursor-pointer"
          >
            <span>Retry</span>
          </button>
        </div>
      </div>
    );
  }

  const effectiveBreakdownId =
    breakdown?.breakdownId || savedRca?.breakdownId || breakdownIdParam || '';
  const effectiveMachineId =
    breakdown?.machineId ?? savedRca?.machineId ?? savedRca?.breakdown?.machine_id ?? '';
  const effectiveMachineName =
    breakdown?.machineName || savedRca?.machineName || savedRca?.breakdown?.machine_name || '';

  if (!effectiveBreakdownId) {
    return (
      <div className="bg-white rounded-2xl border border-[#edf1f7] p-8 text-center space-y-4">
        <p className="text-sm font-semibold text-[#64748b]">
          Breakdown record not found for RCA.
        </p>
        <button
          type="button"
          onClick={() => navigate('/breakdowns/rca')}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0b57d0] text-white text-xs font-bold cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to RCA Management</span>
        </button>
      </div>
    );
  }

  const currentStatus = savedRca ? savedRca.status : 'RCA Required';
  const isSubmittedOrClosed =
    currentStatus === 'Pending Admin Review' || currentStatus === 'Closed';
  const canEditRca =
    hasPermission('breakdowns.submit_rca') && !isSubmittedOrClosed;
  const isReadOnly = !canEditRca;

  const handlePhotoFileSelect = async (_side, file) => {
    if (!file) {
      setPendingPhotoFile(null);
      return;
    }

    // If the RCA already exists on backend (Draft), upload immediately via POST /api/rca/{id}/upload-image
    if (savedRca?.rcaId) {
      setIsUploadingPhoto(true);
      setErrorMsg('');
      try {
        const res = await uploadRcaImage(savedRca.rcaId, file);
        if (res?.rca) {
          setSavedRca(res.rca);
          const syncedPhoto =
            res.problemImageUrl ||
            res.rca.problemImageUrl ||
            res.rca.problemAnalysisSheet?.photoLeftUrl ||
            null;
          if (syncedPhoto) {
            setSheet((prev) => ({
              ...prev,
              photoLeftUrl: syncedPhoto,
            }));
          }
        } else if (res?.problemImageUrl) {
          setSheet((prev) => ({
            ...prev,
            photoLeftUrl: res.problemImageUrl,
          }));
        }
        setPendingPhotoFile(null);
        notify({
          type: 'success',
          title: 'Problem Photo Uploaded',
          message: res?.message || 'Problem image uploaded to server.',
          route: '/breakdowns/rca',
        });
      } catch (err) {
        setErrorMsg(
          extractRcaApiError(err, 'Failed to upload problem photo to server.')
        );
      } finally {
        setIsUploadingPhoto(false);
      }
      return;
    }

    // Queue file for upload immediately after POST /api/rca creates the RCA record
    setPendingPhotoFile(file);
  };

  const persistRca = async (mode) => {
    if (isSaving || isReadOnly) return;
    if (!String(sheet.problemDescription || '').trim()) {
      setErrorMsg(
        mode === 'Draft'
          ? 'Please enter Problem Description before saving a draft.'
          : 'Please complete Problem Description before submitting the RCA sheet.'
      );
      return;
    }

    setErrorMsg('');
    setIsSaving(true);
    try {
      const res = await saveRcaReport({
        breakdownId: effectiveBreakdownId,
        sheet,
        mode,
        existingRcaId: savedRca?.rcaId || null,
        preparedByName: user?.fullName || user?.name || '',
      });

      let latestRca = res?.rca || null;

      // Upload queued problem photo once RCA record exists on backend
      if (pendingPhotoFile && latestRca?.rcaId) {
        setIsUploadingPhoto(true);
        try {
          const uploadRes = await uploadRcaImage(
            latestRca.rcaId,
            pendingPhotoFile
          );
          if (uploadRes?.rca) {
            latestRca = uploadRes.rca;
          } else if (uploadRes?.problemImageUrl) {
            latestRca = {
              ...latestRca,
              problemImageUrl: uploadRes.problemImageUrl,
              problemAnalysisSheet: {
                ...latestRca.problemAnalysisSheet,
                photoLeftUrl: uploadRes.problemImageUrl,
              },
            };
          }
          setPendingPhotoFile(null);
        } catch (uploadErr) {
          setErrorMsg(
            `RCA saved, but photo upload failed: ${extractRcaApiError(
              uploadErr,
              'Unable to upload image.'
            )}`
          );
        } finally {
          setIsUploadingPhoto(false);
        }
      }

      if (latestRca) {
        setSavedRca(latestRca);
        setSheet(buildProblemAnalysisSheetFromReport(latestRca, breakdown));
      }

      notify({
        type: mode === 'Submit' ? 'success' : 'info',
        title:
          mode === 'Submit' ? 'RCA Report Submitted' : 'RCA Draft Saved',
        message:
          res?.message ||
          (mode === 'Submit'
            ? `RCA Report ${latestRca?.rcaId || ''} submitted for Admin review.`
            : `Draft saved successfully (${latestRca?.rcaId || ''}).`),
        roles: mode === 'Submit' ? ['Engineer', 'Admin'] : ['Engineer'],
        route: '/breakdowns/rca',
      });
    } catch (err) {
      setErrorMsg(
        extractRcaApiError(
          err,
          mode === 'Submit'
            ? 'Failed to submit RCA sheet.'
            : 'Failed to save RCA draft.'
        )
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveDraft = () => {
    persistRca('Draft');
  };

  const handleSubmitRca = (e) => {
    e.preventDefault();
    persistRca('Submit');
  };

  return (
    <div className="space-y-4">
      {/* Top Action Bar */}
      <div className="print:hidden flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => navigate('/breakdowns/rca')}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0b57d0] hover:text-[#0947ab] cursor-pointer w-fit"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to RCA Action Plans</span>
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <span className="px-2.5 py-1 rounded-lg bg-[#eef4ff] text-[#0b57d0] text-xs font-extrabold">
            {effectiveBreakdownId}
          </span>
          {(effectiveMachineId || effectiveMachineName) && (
            <span className="px-2.5 py-1 rounded-lg bg-[#f8fafc] border border-[#e2e8f0] text-[#334155] text-xs font-bold">
              {effectiveMachineId}
              {effectiveMachineId && effectiveMachineName ? ' — ' : ''}
              {effectiveMachineName}
            </span>
          )}
          {savedRca?.rcaId && (
            <span className="px-2.5 py-1 rounded-lg bg-[#eef4ff] text-[#0b57d0] text-xs font-extrabold">
              {savedRca.rcaId}
            </span>
          )}
          <StatusBadge
            status={currentStatus}
            variant={RCA_STATUS_VARIANTS[currentStatus] || 'blue'}
            showDot
          />
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#d6deeb] bg-white hover:bg-[#f8fafc] text-[#334155] text-xs font-bold cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print</span>
          </button>
        </div>
      </div>

      {/* Error Banner */}
      {errorMsg && (
        <div className="print:hidden p-4 rounded-xl bg-[#feeceb] border border-[#fecaca] text-[#b91c1c] text-xs font-bold flex items-center gap-2.5">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {isReadOnly && (
        <div className="print:hidden p-3.5 rounded-xl bg-[#f8fafc] border border-[#cbd5e1] text-[#334155] text-xs font-semibold flex items-center gap-2">
          <Lock className="w-4 h-4 text-[#0b57d0] shrink-0" />
          <span>
            {isSubmittedOrClosed
              ? `This RCA report is ${currentStatus} and is locked in read-only mode.`
              : 'Read-only mode: You do not have permission to edit or submit this RCA.'}
          </span>
        </div>
      )}

      <form
        onSubmit={handleSubmitRca}
        className="bg-white border border-[#cbd5e1] shadow-xs overflow-hidden"
      >
        {/* Exact PROBLEM ANALYSIS SHEET */}
        <ProblemAnalysisSheet
          sheet={sheet}
          onChange={setSheet}
          isReadOnly={isReadOnly}
          onPhotoFileSelect={handlePhotoFileSelect}
          isUploadingPhoto={isUploadingPhoto}
        />

        {/* Form Footer Actions */}
        {!isReadOnly && (
          <div className="print:hidden px-5 sm:px-6 py-4 bg-[#f8fafc] border-t border-[#f1f5f9] flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-3">
            <p className="text-[11px] font-semibold text-[#64748b]">
              Save as draft to continue later, or submit the Problem Analysis
              Sheet for Admin review.
            </p>
            <div className="flex items-center gap-2 sm:gap-3">
              <button
                type="button"
                disabled={isSaving || isUploadingPhoto}
                onClick={handleSaveDraft}
                className="flex-1 sm:flex-none h-10 px-5 rounded-xl border border-[#d6deeb] bg-white hover:bg-[#f1f5f9] text-[#334155] text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
              >
                {isSaving ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Save className="w-4 h-4" />
                )}
                <span>{isSaving ? 'Saving...' : 'Save Draft'}</span>
              </button>
              <button
                type="submit"
                disabled={isSaving || isUploadingPhoto}
                className="flex-1 sm:flex-none h-10 px-6 rounded-xl bg-[#0b57d0] hover:bg-[#0947ab] text-white text-xs font-bold shadow-[0_6px_16px_rgba(11,87,208,0.22)] inline-flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-60"
              >
                {isSaving ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Send className="w-4 h-4" />
                )}
                <span>{isSaving ? 'Submitting...' : 'Submit RCA'}</span>
              </button>
            </div>
          </div>
        )}
      </form>
    </div>
  );
};

export default RCAForm;
