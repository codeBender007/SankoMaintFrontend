import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  CameraOff,
  AlertCircle,
  Loader2,
  ScanLine,
  Search,
} from 'lucide-react';
import { Html5Qrcode } from 'html5-qrcode';
import qrCodeApiService, {
  extractQrApiError,
  parseScannedQrToken,
} from './qrCodeApiService';

const SCANNER_ELEMENT_ID = 'machine-qr-scanner-reader';

const ScanQRTab = ({ onScanSuccess }) => {
  const scannerRef = useRef(null);
  const isHandlingScanRef = useRef(false);

  const [isCameraActive, setIsCameraActive] = useState(false);
  const [isStartingCamera, setIsStartingCamera] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [manualToken, setManualToken] = useState('');

  const stopCamera = useCallback(async () => {
    const instance = scannerRef.current;
    scannerRef.current = null;
    if (instance) {
      try {
        if (instance.isScanning) {
          await instance.stop();
        }
      } catch {
        // Ignore stop errors if stream already closed
      }
      try {
        await instance.clear();
      } catch {
        // Ignore DOM clear errors
      }
    }
    setIsCameraActive(false);
    setIsStartingCamera(false);
  }, []);

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  const verifyAndRedirect = useCallback(
    async (rawDecodedText) => {
      const token = parseScannedQrToken(rawDecodedText);
      if (!token) {
        setErrorMessage('Scanned QR code is empty or invalid.');
        return;
      }

      setIsVerifying(true);
      setErrorMessage('');
      try {
        const scanData = await qrCodeApiService.scanMachineQr(token);
        await stopCamera();
        onScanSuccess(scanData?.qr?.qr_token || token, scanData);
      } catch (err) {
        setErrorMessage(
          extractQrApiError(
            err,
            `Invalid QR code "${token}". Please scan a registered Sanko machine QR code.`
          )
        );
      } finally {
        setIsVerifying(false);
      }
    },
    [onScanSuccess, stopCamera]
  );

  const handleStartCamera = async () => {
    setErrorMessage('');
    setIsStartingCamera(true);
    isHandlingScanRef.current = false;

    try {
      await stopCamera();
      setIsCameraActive(true);

      // Wait one paint frame so the container div is mounted and visible
      await new Promise((resolve) => setTimeout(resolve, 60));

      const html5Qr = new Html5Qrcode(SCANNER_ELEMENT_ID);
      scannerRef.current = html5Qr;

      const scanConfig = {
        fps: 10,
        qrbox: { width: 240, height: 240 },
        aspectRatio: 1.333,
      };

      const onDecoded = async (decodedText) => {
        if (isHandlingScanRef.current) return;
        isHandlingScanRef.current = true;
        await stopCamera();
        await verifyAndRedirect(decodedText);
        isHandlingScanRef.current = false;
      };

      try {
        await html5Qr.start(
          { facingMode: 'environment' },
          scanConfig,
          onDecoded,
          () => {}
        );
      } catch {
        // Fallback to any available device camera (e.g., laptop front webcam)
        const cameras = await Html5Qrcode.getCameras();
        if (!cameras || cameras.length === 0) {
          throw new Error('No camera device detected on this device.');
        }
        await html5Qr.start(cameras[0].id, scanConfig, onDecoded, () => {});
      }
    } catch (err) {
      await stopCamera();
      const rawMsg = String(err?.message || err || '');
      if (rawMsg.toLowerCase().includes('permission')) {
        setErrorMessage(
          'Camera permission was denied. Please allow camera access in your browser settings and try again.'
        );
      } else {
        setErrorMessage(
          rawMsg ||
            'Unable to start camera. Please verify camera access or enter the QR token manually below.'
        );
      }
    } finally {
      setIsStartingCamera(false);
    }
  };

  const handleManualLookup = async (e) => {
    e.preventDefault();
    if (!manualToken.trim() || isVerifying) return;
    await verifyAndRedirect(manualToken.trim());
  };

  return (
    <div className="max-w-2xl mx-auto space-y-5">
      <div className="bg-white rounded-2xl border border-[#edf1f7] shadow-[0_2px_12px_rgba(15,23,42,0.03)] p-6 sm:p-8 text-center space-y-5">
        <div className="w-14 h-14 rounded-2xl bg-[#eef4ff] text-[#0c1bd6] flex items-center justify-center mx-auto">
          <ScanLine className="w-7 h-7" />
        </div>

        <div>
          <h2 className="text-lg font-extrabold text-[#0f172a]">
            Scan Machine QR Code
          </h2>
          <p className="text-xs sm:text-sm text-[#64748b] mt-1 max-w-md mx-auto">
            Point your device or tablet camera at the QR sticker mounted on the
            machine to load its scheduled checksheets immediately.
          </p>
        </div>

        {errorMessage && (
          <div className="p-3.5 rounded-xl bg-[#feeceb] border border-[#fecaca] text-[#b91c1c] text-xs font-bold flex items-center justify-center gap-2 text-left">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        {isVerifying && (
          <div className="p-3.5 rounded-xl bg-[#eef4ff] border border-[#c7d9ff] text-[#0c1bd6] text-xs font-bold inline-flex items-center gap-2">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Verifying QR code and loading machine checksheets...</span>
          </div>
        )}

        {/* Primary Centered Camera CTA / Live Camera Frame */}
        {!isCameraActive ? (
          <div className="py-4">
            <button
              type="button"
              onClick={handleStartCamera}
              disabled={isStartingCamera || isVerifying}
              className="h-12 px-7 rounded-2xl bg-[#0c1bd6] hover:bg-[#0915ad] text-white text-sm font-extrabold inline-flex items-center justify-center gap-2.5 shadow-[0_8px_20px_rgba(12,27,214,0.28)] transition-all cursor-pointer disabled:opacity-50"
            >
              {isStartingCamera ? (
                <Loader2 className="w-5 h-5 animate-spin" />
              ) : (
                <Camera className="w-5 h-5" />
              )}
              <span>
                {isStartingCamera
                  ? 'Starting Camera...'
                  : 'Start Camera & Scan QR'}
              </span>
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="relative rounded-2xl overflow-hidden border-2 border-[#0c1bd6] bg-[#0f172a] max-w-md mx-auto">
              <div id={SCANNER_ELEMENT_ID} />
            </div>

            <button
              type="button"
              onClick={stopCamera}
              className="h-11 px-6 rounded-xl bg-[#dc2626] hover:bg-[#b91c1c] text-white text-xs font-bold inline-flex items-center justify-center gap-2 shadow-[0_4px_12px_rgba(220,38,38,0.25)] transition-all cursor-pointer"
            >
              <CameraOff className="w-4 h-4" />
              <span>Stop Camera</span>
            </button>
          </div>
        )}

        {/* Fallback Manual Token Input */}
        <div className="pt-5 border-t border-[#f1f5f9]">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#94a3b8] mb-2.5">
            Or Enter QR Token Manually
          </p>
          <form
            onSubmit={handleManualLookup}
            className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 max-w-md mx-auto"
          >
            <input
              type="text"
              value={manualToken}
              onChange={(e) => setManualToken(e.target.value)}
              placeholder="e.g. SK-QR-1300F4D6"
              className="flex-1 h-10 px-3.5 bg-[#f8fafc] border border-[#d6deeb] rounded-xl text-xs font-bold font-mono text-[#0f172a] focus:outline-none focus:border-[#0c1bd6]"
            />
            <button
              type="submit"
              disabled={!manualToken.trim() || isVerifying}
              className="h-10 px-4 rounded-xl bg-[#f3f6fb] hover:bg-[#e8effa] text-[#0c1bd6] text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
            >
              <Search className="w-3.5 h-3.5" />
              <span>Lookup</span>
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};

export default ScanQRTab;
