import { useRef } from 'react';
import { Upload, X, Loader2 } from 'lucide-react';
import sankoLogo from '../../assets/images/login-logo.png';
import { createDefaultProblemAnalysisSheet } from './problemAnalysisSheetData';

const cellInputCls =
  'w-full bg-transparent text-[11px] leading-[1.35] text-black font-normal focus:outline-none focus:bg-[#eef4ff]/60 px-1 py-0.5 disabled:cursor-default';
const cellTextareaCls =
  'w-full bg-transparent text-[11px] leading-[1.35] text-black font-normal focus:outline-none focus:bg-[#eef4ff]/60 px-1 py-0.5 resize-none disabled:cursor-default';

const ProblemAnalysisSheet = ({
  sheet: sheetProp,
  onChange,
  isReadOnly = false,
  onPhotoFileSelect,
  isUploadingPhoto = false,
}) => {
  const sheet = sheetProp || createDefaultProblemAnalysisSheet();
  const leftPhotoInputRef = useRef(null);
  const rightPhotoInputRef = useRef(null);

  const updateSheet = (updater) => {
    if (isReadOnly || typeof onChange !== 'function') return;
    const next = typeof updater === 'function' ? updater(sheet) : updater;
    onChange(next);
  };

  const handleToggleFoundAt = (field) => {
    if (isReadOnly) return;
    updateSheet((prev) => ({
      ...prev,
      foundAt: {
        ...prev.foundAt,
        [field]: !prev.foundAt?.[field],
      },
    }));
  };

  const handlePhotoUpload = (side, file) => {
    if (!file || isReadOnly) return;
    if (typeof onPhotoFileSelect === 'function') {
      onPhotoFileSelect(side, file);
    }
    const reader = new FileReader();
    reader.onload = () => {
      updateSheet((prev) => ({
        ...prev,
        [side === 'left' ? 'photoLeftUrl' : 'photoRightUrl']: reader.result,
      }));
    };
    reader.readAsDataURL(file);
  };

  const handleImmediateActionChange = (index, field, value) => {
    updateSheet((prev) => {
      const next = [...prev.immediateActions];
      next[index] = { ...next[index], [field]: value };
      return { ...prev, immediateActions: next };
    });
  };

  const handleFiveWhyChange = (track, index, value) => {
    updateSheet((prev) => {
      const nextTrack = [...prev.fiveWhy[track]];
      nextTrack[index] = value;
      return {
        ...prev,
        fiveWhy: {
          ...prev.fiveWhy,
          [track]: nextTrack,
        },
      };
    });
  };

  const handleCapaChange = (index, field, value) => {
    updateSheet((prev) => {
      const next = [...prev.capaActions];
      next[index] = { ...next[index], [field]: value };
      return { ...prev, capaActions: next };
    });
  };

  const handleVerificationChange = (index, field, value) => {
    updateSheet((prev) => {
      const next = [...prev.verificationCheckpoints];
      next[index] = { ...next[index], [field]: value };
      return { ...prev, verificationCheckpoints: next };
    });
  };

  return (
    <div className="overflow-x-auto p-1 bg-white">
      <div className="min-w-[1220px] bg-white text-black font-sans select-text">
        {/* ==================== TOP HEADER + METADATA + FOUND AT ==================== */}
        <table className="w-full border-collapse table-fixed">
          <colgroup>
            <col className="w-[14%]" />
            <col className="w-[45%]" />
            <col className="w-[18%]" />
            <col className="w-[23%]" />
          </colgroup>
          <tbody>
            <tr>
              <td
                rowSpan={3}
                className="border border-[#d1d5db] align-middle p-2"
              >
                <img
                  src={sankoLogo}
                  alt="Sanko Gosei Logo"
                  className="h-10 w-auto object-contain"
                />
              </td>
              <td
                rowSpan={3}
                colSpan={2}
                className="border border-black text-center align-middle font-bold text-[19px] tracking-wide"
              >
                PROBLEM ANALYSIS SHEET
              </td>
              <td className="border border-black bg-[#ffff00] px-1.5 py-0.5">
                <input
                  type="text"
                  disabled={isReadOnly}
                  value={sheet.docNo}
                  onChange={(e) =>
                    updateSheet({ ...sheet, docNo: e.target.value })
                  }
                  className={`${cellInputCls} font-medium`}
                />
              </td>
            </tr>
            <tr>
              <td className="border border-black bg-[#ffff00] px-1.5 py-0.5">
                <input
                  type="text"
                  disabled={isReadOnly}
                  value={sheet.revNo}
                  onChange={(e) =>
                    updateSheet({ ...sheet, revNo: e.target.value })
                  }
                  className={`${cellInputCls} font-medium`}
                />
              </td>
            </tr>
            <tr>
              <td className="border border-black bg-[#ffff00] px-1.5 py-0.5">
                <input
                  type="text"
                  disabled={isReadOnly}
                  value={sheet.revDate}
                  onChange={(e) =>
                    updateSheet({ ...sheet, revDate: e.target.value })
                  }
                  className={`${cellInputCls} font-medium`}
                />
              </td>
            </tr>

            <tr>
              <td className="border border-[#d1d5db] border-t-black px-2 py-1.5 text-[11px] font-bold align-middle">
                PROBLEM DESCRIPTION :-
              </td>
              <td className="border border-black px-1.5 py-1 align-top">
                <textarea
                  rows={3}
                  disabled={isReadOnly}
                  value={sheet.problemDescription}
                  onChange={(e) =>
                    updateSheet({
                      ...sheet,
                      problemDescription: e.target.value,
                    })
                  }
                  className={cellTextareaCls}
                />
              </td>
              <td className="border-0 bg-white" />
              <td rowSpan={2} className="border-2 border-black p-0 align-top">
                <table className="w-full h-full border-collapse">
                  <tbody>
                    <tr>
                      <td
                        colSpan={3}
                        className="border-b border-black text-center text-[11px] font-medium py-1"
                      >
                        FOUND AT:
                      </td>
                    </tr>
                    <tr>
                      {['INCOMING', 'FINAL', 'OTHERS'].map((item) => (
                        <td
                          key={item}
                          className="border-b border-r last:border-r-0 border-[#d1d5db] px-1.5 py-1 text-[10px] whitespace-nowrap"
                        >
                          <label className="inline-flex items-center gap-1 cursor-pointer">
                            <input
                              type="checkbox"
                              disabled={isReadOnly}
                              checked={Boolean(sheet.foundAt?.[item])}
                              onChange={() => handleToggleFoundAt(item)}
                              className="w-3 h-3 accent-[#0b57d0]"
                            />
                            <span>{item}</span>
                          </label>
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td className="border-r border-[#d1d5db] px-1.5 py-1 text-[10px] whitespace-nowrap">
                        <label className="inline-flex items-center gap-1 cursor-pointer">
                          <input
                            type="checkbox"
                            disabled={isReadOnly}
                            checked={Boolean(sheet.foundAt?.INPROCESS)}
                            onChange={() => handleToggleFoundAt('INPROCESS')}
                            className="w-3 h-3 accent-[#0b57d0]"
                          />
                          <span>INPROCESS</span>
                        </label>
                      </td>
                      <td className="border-r border-[#d1d5db] px-1.5 py-1 text-[10px] whitespace-nowrap">
                        <label className="inline-flex items-center gap-1 cursor-pointer">
                          <input
                            type="checkbox"
                            disabled={isReadOnly}
                            checked={Boolean(sheet.foundAt?.CUSTOMER)}
                            onChange={() => handleToggleFoundAt('CUSTOMER')}
                            className="w-3 h-3 accent-[#0b57d0]"
                          />
                          <span>CUSTOMER</span>
                        </label>
                      </td>
                      <td className="px-1.5 py-1 text-[10px]">&nbsp;</td>
                    </tr>
                  </tbody>
                </table>
              </td>
            </tr>

            <tr>
              <td className="border border-[#d1d5db] px-2 py-1 text-[11px] font-bold align-middle">
                DATE OF OCCURRENCE :-
              </td>
              <td className="border border-[#d1d5db] px-1.5 py-1 align-middle">
                <input
                  type="text"
                  disabled={isReadOnly}
                  value={sheet.dateOfOccurrence}
                  onChange={(e) =>
                    updateSheet({
                      ...sheet,
                      dateOfOccurrence: e.target.value,
                    })
                  }
                  className={cellInputCls}
                />
              </td>
              <td className="border-0 bg-white" />
            </tr>

            <tr>
              <td className="border border-[#d1d5db] px-2 py-1.5 text-[11px] font-bold align-middle">
                TEAM MEMBERS :-
              </td>
              <td className="border border-[#d1d5db] px-1.5 py-1 align-middle">
                <textarea
                  rows={2}
                  disabled={isReadOnly}
                  value={sheet.teamMembers}
                  onChange={(e) =>
                    updateSheet({ ...sheet, teamMembers: e.target.value })
                  }
                  className={cellTextareaCls}
                />
              </td>
              <td className="border-0 bg-white" />
              <td className="border border-[#d1d5db]" />
            </tr>
          </tbody>
        </table>

        {/* ==================== PROBLEM SKETCH / PHOTO + IMMEDIATE ACTION ==================== */}
        <div className="grid grid-cols-12 gap-3 mt-1">
          <div className="col-span-7 border-2 border-black flex flex-col">
            <div className="text-center text-[13px] font-bold py-1 border-b border-[#e5e7eb]">
              PROBLEM SKETCH / PHOTO
            </div>
            <div className="grid grid-cols-2 gap-4 p-3 flex-1 min-h-[170px] items-center">
              <div className="relative h-36 border border-dashed border-[#cbd5e1] rounded flex items-center justify-center bg-[#f8fafc] overflow-hidden group">
                <input
                  ref={leftPhotoInputRef}
                  type="file"
                  accept="image/*"
                  disabled={isReadOnly}
                  className="hidden"
                  onChange={(e) =>
                    handlePhotoUpload('left', e.target.files?.[0])
                  }
                />
                {sheet.photoLeftUrl ? (
                  <>
                    <img
                      src={sheet.photoLeftUrl}
                      alt="Problem Sketch Left"
                      className="w-full h-full object-contain"
                    />
                    {!isReadOnly && (
                      <button
                        type="button"
                        onClick={() => {
                          updateSheet({ ...sheet, photoLeftUrl: null });
                          if (typeof onPhotoFileSelect === 'function') {
                            onPhotoFileSelect('left', null);
                          }
                        }}
                        title="Remove photo"
                        className="print:hidden absolute top-1 right-1 p-1 rounded-full bg-black/60 text-white opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                    {isUploadingPhoto && (
                      <div className="print:hidden absolute inset-0 bg-white/75 flex items-center justify-center gap-1.5 text-[11px] font-bold text-[#0b57d0]">
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Uploading...</span>
                      </div>
                    )}
                  </>
                ) : (
                  !isReadOnly && (
                    <button
                      type="button"
                      onClick={() => leftPhotoInputRef.current?.click()}
                      className="print:hidden flex flex-col items-center gap-1 text-[11px] text-[#64748b] hover:text-[#0b57d0] cursor-pointer"
                    >
                      <Upload className="w-4 h-4" />
                      <span>Upload HMI / Problem Photo 1</span>
                    </button>
                  )
                )}
              </div>

              <div className="relative h-36 border border-dashed border-[#cbd5e1] rounded flex items-center justify-center bg-[#f8fafc] overflow-hidden group">
                <input
                  ref={rightPhotoInputRef}
                  type="file"
                  accept="image/*"
                  disabled={isReadOnly}
                  className="hidden"
                  onChange={(e) =>
                    handlePhotoUpload('right', e.target.files?.[0])
                  }
                />
                {sheet.photoRightUrl ? (
                  <>
                    <img
                      src={sheet.photoRightUrl}
                      alt="Problem Sketch Right"
                      className="w-full h-full object-contain"
                    />
                    {!isReadOnly && (
                      <button
                        type="button"
                        onClick={() =>
                          updateSheet({ ...sheet, photoRightUrl: null })
                        }
                        title="Remove photo"
                        className="print:hidden absolute top-1 right-1 p-1 rounded-full bg-black/60 text-white opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </>
                ) : (
                  !isReadOnly && (
                    <button
                      type="button"
                      onClick={() => rightPhotoInputRef.current?.click()}
                      className="print:hidden flex flex-col items-center gap-1 text-[11px] text-[#64748b] hover:text-[#0b57d0] cursor-pointer"
                    >
                      <Upload className="w-4 h-4" />
                      <span>Upload Sketch / Photo 2</span>
                    </button>
                  )
                )}
              </div>
            </div>
          </div>

          <div className="col-span-5 border-2 border-black">
            <table className="w-full h-full border-collapse table-fixed">
              <colgroup>
                <col className="w-[12%]" />
                <col className="w-[46%]" />
                <col className="w-[24%]" />
                <col className="w-[18%]" />
              </colgroup>
              <thead>
                <tr className="border-b border-black text-[12px] font-bold text-center">
                  <th className="border-r border-black py-1.5 px-1">S.NO.</th>
                  <th className="border-r border-black py-1.5 px-1">
                    IMMEDIATE ACTION
                  </th>
                  <th className="border-r border-black py-1.5 px-1">
                    RESPONSIBILITY
                  </th>
                  <th className="py-1.5 px-1">DATE</th>
                </tr>
              </thead>
              <tbody>
                {sheet.immediateActions.map((row, idx) => (
                  <tr
                    key={idx}
                    className="border-b last:border-b-0 border-black"
                  >
                    <td className="border-r border-black px-1 py-1 align-middle">
                      <input
                        type="text"
                        disabled={isReadOnly}
                        value={row.sno}
                        onChange={(e) =>
                          handleImmediateActionChange(
                            idx,
                            'sno',
                            e.target.value
                          )
                        }
                        className={`${cellInputCls} font-bold`}
                      />
                    </td>
                    <td className="border-r border-black px-1 py-1 align-middle">
                      <textarea
                        rows={idx === 0 ? 3 : 1}
                        disabled={isReadOnly}
                        value={row.action}
                        onChange={(e) =>
                          handleImmediateActionChange(
                            idx,
                            'action',
                            e.target.value
                          )
                        }
                        className={cellTextareaCls}
                      />
                    </td>
                    <td className="border-r border-black px-1 py-1 align-middle">
                      <input
                        type="text"
                        disabled={isReadOnly}
                        value={row.responsibility}
                        onChange={(e) =>
                          handleImmediateActionChange(
                            idx,
                            'responsibility',
                            e.target.value
                          )
                        }
                        className={cellInputCls}
                      />
                    </td>
                    <td className="px-1 py-1 align-middle">
                      <input
                        type="text"
                        disabled={isReadOnly}
                        value={row.date}
                        onChange={(e) =>
                          handleImmediateActionChange(
                            idx,
                            'date',
                            e.target.value
                          )
                        }
                        className={cellInputCls}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* ==================== 5-WHY ANALYSIS ==================== */}
        <div className="mt-2 border border-black">
          <table className="w-full border-collapse table-fixed">
            <colgroup>
              <col className="w-[15%]" />
              <col className="w-[17%]" />
              <col className="w-[17%]" />
              <col className="w-[17%]" />
              <col className="w-[17%]" />
              <col className="w-[17%]" />
            </colgroup>
            <thead>
              <tr>
                <th
                  colSpan={6}
                  className="border-b border-black text-center text-[12px] font-bold py-1.5"
                >
                  5-WHY ANALYSIS
                </th>
              </tr>
              <tr className="border-b border-black text-[12px] font-bold text-center">
                <th className="border-r border-black py-1" />
                <th className="border-r border-black py-1">1</th>
                <th className="border-r border-black py-1">2</th>
                <th className="border-r border-black py-1">3</th>
                <th className="border-r border-black py-1">4</th>
                <th className="py-1">5</th>
              </tr>
            </thead>
            <tbody>
              <tr className="border-b border-black">
                <td className="border-r border-black px-2 py-2 text-[11px] font-bold align-middle">
                  OCCURRENCE
                </td>
                {sheet.fiveWhy.occurrence.map((val, idx) => (
                  <td
                    key={idx}
                    className="border-r last:border-r-0 border-black p-1.5 align-middle"
                  >
                    <textarea
                      rows={4}
                      disabled={isReadOnly}
                      value={val}
                      onChange={(e) =>
                        handleFiveWhyChange('occurrence', idx, e.target.value)
                      }
                      className={cellTextareaCls}
                    />
                  </td>
                ))}
              </tr>
              <tr>
                <td className="border-r border-black px-2 py-2 text-[11px] font-bold align-middle">
                  OUTFLOW
                </td>
                {sheet.fiveWhy.outflow.map((val, idx) => (
                  <td
                    key={idx}
                    className="border-r last:border-r-0 border-black p-1.5 align-middle"
                  >
                    <textarea
                      rows={4}
                      disabled={isReadOnly}
                      value={val}
                      onChange={(e) =>
                        handleFiveWhyChange('outflow', idx, e.target.value)
                      }
                      className={cellTextareaCls}
                    />
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>

        {/* ==================== CORRECTIVE AND PREVENTIVE ACTION + VERIFICATION / CHECK POINT ==================== */}
        <div className="grid grid-cols-12 gap-3 mt-2">
          <div className="col-span-7 border-2 border-black">
            <table className="w-full h-full border-collapse table-fixed">
              <colgroup>
                <col className="w-[11%]" />
                <col className="w-[53%]" />
                <col className="w-[23%]" />
                <col className="w-[13%]" />
              </colgroup>
              <thead>
                <tr className="border-b border-black text-[12px] font-bold text-center">
                  <th className="border-r border-black py-2 px-1">S.NO.</th>
                  <th className="border-r border-black py-2 px-1">
                    CORRECTIVE AND PREVENTIVE ACTION
                  </th>
                  <th className="border-r border-black py-2 px-1">
                    RESPONSIBILITY
                  </th>
                  <th className="py-2 px-1">DATE</th>
                </tr>
              </thead>
              <tbody>
                {sheet.capaActions.map((row, idx) => (
                  <tr
                    key={idx}
                    className="border-b last:border-b-0 border-black"
                  >
                    <td className="border-r border-black px-1 py-1 align-middle">
                      <input
                        type="text"
                        disabled={isReadOnly}
                        value={row.sno}
                        onChange={(e) =>
                          handleCapaChange(idx, 'sno', e.target.value)
                        }
                        className={cellInputCls}
                      />
                    </td>
                    <td className="border-r border-black px-1 py-1 align-middle">
                      <textarea
                        rows={idx < 5 ? 3 : 1}
                        disabled={isReadOnly}
                        value={row.action}
                        onChange={(e) =>
                          handleCapaChange(idx, 'action', e.target.value)
                        }
                        className={cellTextareaCls}
                      />
                    </td>
                    <td className="border-r border-black px-1 py-1 align-middle">
                      <input
                        type="text"
                        disabled={isReadOnly}
                        value={row.responsibility}
                        onChange={(e) =>
                          handleCapaChange(
                            idx,
                            'responsibility',
                            e.target.value
                          )
                        }
                        className={cellInputCls}
                      />
                    </td>
                    <td className="px-1 py-1 align-middle">
                      <input
                        type="text"
                        disabled={isReadOnly}
                        value={row.date}
                        onChange={(e) =>
                          handleCapaChange(idx, 'date', e.target.value)
                        }
                        className={cellInputCls}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="col-span-5 border-2 border-black">
            <table className="w-full h-full border-collapse table-fixed">
              <colgroup>
                <col className="w-[18%]" />
                <col className="w-[50%]" />
                <col className="w-[16%]" />
                <col className="w-[16%]" />
              </colgroup>
              <thead>
                <tr>
                  <th
                    colSpan={4}
                    className="border-b border-black py-1 px-1 text-center text-[11px] font-bold"
                  >
                    VERIFICATION / CHECK POINT (Implementation of countermeasures
                    in process &amp; documentation with data)
                  </th>
                </tr>
                <tr className="border-b border-black text-[11px] font-semibold text-center">
                  <th className="border-r border-black py-1 px-1">
                    Process Documents
                  </th>
                  <th className="border-r border-black py-1 px-1">
                    Description / Standardization
                  </th>
                  <th className="border-r border-black py-1 px-1">
                    Target Date
                  </th>
                  <th className="py-1 px-1">Status</th>
                </tr>
              </thead>
              <tbody>
                {sheet.verificationCheckpoints.map((row, idx) => (
                  <tr
                    key={idx}
                    className="border-b last:border-b-0 border-black"
                  >
                    <td className="border-r border-black px-1 py-1 text-center align-middle">
                      <textarea
                        rows={idx === 4 ? 2 : 1}
                        disabled={isReadOnly}
                        value={row.processDocument}
                        onChange={(e) =>
                          handleVerificationChange(
                            idx,
                            'processDocument',
                            e.target.value
                          )
                        }
                        className={`${cellTextareaCls} text-center`}
                      />
                    </td>
                    <td className="border-r border-black px-1 py-1 align-middle">
                      <textarea
                        rows={idx < 5 ? 3 : 1}
                        disabled={isReadOnly}
                        value={row.description}
                        onChange={(e) =>
                          handleVerificationChange(
                            idx,
                            'description',
                            e.target.value
                          )
                        }
                        className={`${cellTextareaCls} font-semibold`}
                      />
                    </td>
                    <td className="border-r border-black px-1 py-1 align-middle">
                      <input
                        type="text"
                        disabled={isReadOnly}
                        value={row.targetDate}
                        onChange={(e) =>
                          handleVerificationChange(
                            idx,
                            'targetDate',
                            e.target.value
                          )
                        }
                        className={cellInputCls}
                      />
                    </td>
                    <td className="px-1 py-1 align-middle">
                      <input
                        type="text"
                        disabled={isReadOnly}
                        value={row.status}
                        onChange={(e) =>
                          handleVerificationChange(
                            idx,
                            'status',
                            e.target.value
                          )
                        }
                        className={cellInputCls}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* ==================== EFFECTIVENESS CHECK + HORIZONTAL DEPLOYMENT + STATUS + REVISION ==================== */}
        <div className="mt-2 border border-black">
          <table className="w-full border-collapse table-fixed">
            <colgroup>
              <col className="w-[30%]" />
              <col className="w-[10%]" />
              <col className="w-[10%]" />
              <col className="w-[35%]" />
              <col className="w-[7.5%]" />
              <col className="w-[7.5%]" />
            </colgroup>
            <tbody>
              <tr className="border-b border-black">
                <td
                  colSpan={3}
                  className="border-r border-black text-center text-[11px] font-bold py-1"
                >
                  Effectiveness Check
                </td>
                <td
                  rowSpan={3}
                  className="border-r border-black px-2 py-1.5 align-top"
                >
                  <div className="text-[11px] font-bold text-black mb-0.5">
                    Horizontal Deployment -
                  </div>
                  <textarea
                    rows={2}
                    disabled={isReadOnly}
                    value={sheet.horizontalDeployment}
                    onChange={(e) =>
                      updateSheet({
                        ...sheet,
                        horizontalDeployment: e.target.value,
                      })
                    }
                    className={`${cellTextareaCls} font-bold`}
                  />
                </td>
                <td
                  colSpan={2}
                  className="text-center text-[11px] font-bold py-1"
                >
                  STATUS
                </td>
              </tr>
              <tr className="border-b border-black text-[10px]">
                <td className="border-r border-black text-center py-0.5">
                  Month -1
                </td>
                <td className="border-r border-black text-center py-0.5">
                  Month -2
                </td>
                <td className="border-r border-black text-center py-0.5">
                  Month -3
                </td>
                <td
                  rowSpan={2}
                  onClick={() =>
                    !isReadOnly &&
                    updateSheet({
                      ...sheet,
                      overallStatus:
                        sheet.overallStatus === 'OPEN' ? '' : 'OPEN',
                    })
                  }
                  className={`border-r border-black p-1.5 text-[10px] font-bold align-middle ${!isReadOnly ? 'cursor-pointer' : ''
                    } ${sheet.overallStatus === 'OPEN' ? 'bg-[#eef4ff]/60' : ''}`}
                >
                  OPEN -
                </td>
                <td
                  rowSpan={2}
                  onClick={() =>
                    !isReadOnly &&
                    updateSheet({
                      ...sheet,
                      overallStatus:
                        sheet.overallStatus === 'CLOSED' ? '' : 'CLOSED',
                    })
                  }
                  className={`p-1.5 text-[10px] font-bold align-middle ${!isReadOnly ? 'cursor-pointer' : ''
                    } ${sheet.overallStatus === 'CLOSED' ? 'bg-[#dcfce7]/60' : ''
                    }`}
                >
                  CLOSED -
                </td>
              </tr>
              <tr className="border-b border-black">
                <td className="border-r border-black px-1 py-1">
                  <input
                    type="text"
                    disabled={isReadOnly}
                    value={sheet.effectivenessCheck.month1}
                    onChange={(e) =>
                      updateSheet({
                        ...sheet,
                        effectivenessCheck: {
                          ...sheet.effectivenessCheck,
                          month1: e.target.value,
                        },
                      })
                    }
                    className={cellInputCls}
                  />
                </td>
                <td className="border-r border-black px-1 py-1">
                  <input
                    type="text"
                    disabled={isReadOnly}
                    value={sheet.effectivenessCheck.month2}
                    onChange={(e) =>
                      updateSheet({
                        ...sheet,
                        effectivenessCheck: {
                          ...sheet.effectivenessCheck,
                          month2: e.target.value,
                        },
                      })
                    }
                    className={cellInputCls}
                  />
                </td>
                <td className="border-r border-black px-1 py-1">
                  <input
                    type="text"
                    disabled={isReadOnly}
                    value={sheet.effectivenessCheck.month3}
                    onChange={(e) =>
                      updateSheet({
                        ...sheet,
                        effectivenessCheck: {
                          ...sheet.effectivenessCheck,
                          month3: e.target.value,
                        },
                      })
                    }
                    className={cellInputCls}
                  />
                </td>
              </tr>
            </tbody>
          </table>

          <table className="w-full border-collapse table-fixed">
            <colgroup>
              <col className="w-[30%]" />
              <col className="w-[27%]" />
              <col className="w-[14%]" />
              <col className="w-[14%]" />
              <col className="w-[15%]" />
            </colgroup>
            <thead>
              <tr className="border-b border-black text-[11px] font-bold text-center">
                <th className="border-r border-black py-1 px-1">Revision No.</th>
                <th className="border-r border-black py-1 px-1">
                  Revision Details
                </th>
                <th className="border-r border-black py-1 px-1">
                  Revision Date
                </th>
                <th className="border-r border-black py-1 px-1">Revised By</th>
                <th className="py-1 px-1">Approved By</th>
              </tr>
            </thead>
            <tbody>
              <tr className="border-b border-black bg-[#ffff00]">
                <td className="border-r border-black px-1 py-1 text-center">
                  <input
                    type="text"
                    disabled={isReadOnly}
                    value={sheet.revisionRowYellow.revisionNo}
                    onChange={(e) =>
                      updateSheet({
                        ...sheet,
                        revisionRowYellow: {
                          ...sheet.revisionRowYellow,
                          revisionNo: e.target.value,
                        },
                      })
                    }
                    className={`${cellInputCls} text-center`}
                  />
                </td>
                <td className="border-r border-black px-1 py-1 text-center">
                  <textarea
                    rows={2}
                    disabled={isReadOnly}
                    value={sheet.revisionRowYellow.revisionDetails}
                    onChange={(e) =>
                      updateSheet({
                        ...sheet,
                        revisionRowYellow: {
                          ...sheet.revisionRowYellow,
                          revisionDetails: e.target.value,
                        },
                      })
                    }
                    className={`${cellTextareaCls} text-center`}
                  />
                </td>
                <td className="border-r border-black px-1 py-1 text-center">
                  <input
                    type="text"
                    disabled={isReadOnly}
                    value={sheet.revisionRowYellow.revisionDate}
                    onChange={(e) =>
                      updateSheet({
                        ...sheet,
                        revisionRowYellow: {
                          ...sheet.revisionRowYellow,
                          revisionDate: e.target.value,
                        },
                      })
                    }
                    className={`${cellInputCls} text-center`}
                  />
                </td>
                <td className="border-r border-black px-1 py-1 text-center">
                  <input
                    type="text"
                    disabled={isReadOnly}
                    value={sheet.revisionRowYellow.revisedBy}
                    onChange={(e) =>
                      updateSheet({
                        ...sheet,
                        revisionRowYellow: {
                          ...sheet.revisionRowYellow,
                          revisedBy: e.target.value,
                        },
                      })
                    }
                    className={`${cellInputCls} text-center`}
                  />
                </td>
                <td className="px-1 py-1 text-center">
                  <input
                    type="text"
                    disabled={isReadOnly}
                    value={sheet.revisionRowYellow.approvedBy}
                    onChange={(e) =>
                      updateSheet({
                        ...sheet,
                        revisionRowYellow: {
                          ...sheet.revisionRowYellow,
                          approvedBy: e.target.value,
                        },
                      })
                    }
                    className={`${cellInputCls} text-center`}
                  />
                </td>
              </tr>

              <tr className="border-b border-black">
                <td className="border-r border-black px-1.5 py-1.5 align-middle">
                  <textarea
                    rows={3}
                    disabled={isReadOnly}
                    value={sheet.revisionRowCurrent.revisionNo}
                    onChange={(e) =>
                      updateSheet({
                        ...sheet,
                        revisionRowCurrent: {
                          ...sheet.revisionRowCurrent,
                          revisionNo: e.target.value,
                        },
                      })
                    }
                    className={cellTextareaCls}
                  />
                </td>
                <td className="border-r border-black px-1.5 py-1.5 align-middle">
                  <textarea
                    rows={3}
                    disabled={isReadOnly}
                    value={sheet.revisionRowCurrent.revisionDetails}
                    onChange={(e) =>
                      updateSheet({
                        ...sheet,
                        revisionRowCurrent: {
                          ...sheet.revisionRowCurrent,
                          revisionDetails: e.target.value,
                        },
                      })
                    }
                    className={cellTextareaCls}
                  />
                </td>
                <td className="border-r border-black px-1.5 py-1.5 align-middle">
                  <input
                    type="text"
                    disabled={isReadOnly}
                    value={sheet.revisionRowCurrent.revisionDate}
                    onChange={(e) =>
                      updateSheet({
                        ...sheet,
                        revisionRowCurrent: {
                          ...sheet.revisionRowCurrent,
                          revisionDate: e.target.value,
                        },
                      })
                    }
                    className={cellInputCls}
                  />
                </td>
                <td className="border-r border-black px-1.5 py-1.5 align-middle">
                  <input
                    type="text"
                    disabled={isReadOnly}
                    value={sheet.revisionRowCurrent.revisedBy}
                    onChange={(e) =>
                      updateSheet({
                        ...sheet,
                        revisionRowCurrent: {
                          ...sheet.revisionRowCurrent,
                          revisedBy: e.target.value,
                        },
                      })
                    }
                    className={cellInputCls}
                  />
                </td>
                <td className="px-1.5 py-1.5 align-middle">
                  <input
                    type="text"
                    disabled={isReadOnly}
                    value={sheet.revisionRowCurrent.approvedBy}
                    onChange={(e) =>
                      updateSheet({
                        ...sheet,
                        revisionRowCurrent: {
                          ...sheet.revisionRowCurrent,
                          approvedBy: e.target.value,
                        },
                      })
                    }
                    className={cellInputCls}
                  />
                </td>
              </tr>

              <tr>
                <td colSpan={2} className="border-r border-black px-2 py-1.5">
                  <div className="flex items-center gap-1">
                    <span className="text-[11px] font-medium whitespace-nowrap">
                      Prepared By -
                    </span>
                    <input
                      type="text"
                      disabled={isReadOnly}
                      value={sheet.preparedBy}
                      onChange={(e) =>
                        updateSheet({ ...sheet, preparedBy: e.target.value })
                      }
                      className={cellInputCls}
                    />
                  </div>
                </td>
                <td
                  colSpan={2}
                  className="border-r border-black bg-[#ffff00] px-2 py-1.5"
                >
                  <div className="flex items-center gap-1">
                    <span className="text-[11px] font-medium whitespace-nowrap">
                      Verified By Prod. HOD / Maintenance HOD-
                    </span>
                    <input
                      type="text"
                      disabled={isReadOnly}
                      value={sheet.verifiedByHod}
                      onChange={(e) =>
                        updateSheet({
                          ...sheet,
                          verifiedByHod: e.target.value,
                        })
                      }
                      className={cellInputCls}
                    />
                  </div>
                </td>
                <td className="bg-[#ffff00] px-2 py-1.5">
                  <div className="flex items-center gap-1">
                    <span className="text-[11px] font-medium whitespace-nowrap">
                      Approved by QA HOD -
                    </span>
                    <input
                      type="text"
                      disabled={isReadOnly}
                      value={sheet.approvedByQaHod}
                      onChange={(e) =>
                        updateSheet({
                          ...sheet,
                          approvedByQaHod: e.target.value,
                        })
                      }
                      className={cellInputCls}
                    />
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default ProblemAnalysisSheet;

