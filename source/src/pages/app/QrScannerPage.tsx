import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Html5Qrcode } from 'html5-qrcode';
import {
  AlertCircle,
  Camera,
  CameraOff,
  CheckCircle2,
  History,
  KeyRound,
  Loader2,
  QrCode,
  ShieldCheck,
} from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { VerificationGateNotice } from '@/components/organization/VerificationGateNotice';
import { useAuth } from '@/contexts/AuthContext';
import { verifyCollectionQr } from '@/lib/collectionService';
import { canAccessReceiverActions } from '@/lib/roleUtils';
import type { CollectionRow } from '@/types/database';

function classifyQrError(message: string): string {
  const lower = message.toLowerCase();
  if (lower.includes('already been used')) {
    return 'Already Used: This QR pass has already been verified and cannot be reused.';
  }
  if (lower.includes('expired')) {
    return 'Token Expired: This QR code has expired. Ask the donor to issue a fresh pickup QR.';
  }
  if (lower.includes('revoked')) {
    return 'Token Revoked: This QR pass was cancelled or replaced by a newer code.';
  }
  if (lower.includes('forbidden') || lower.includes('different receiver')) {
    return 'Unauthorized: This QR pass belongs to another organization or you lack approval.';
  }
  if (lower.includes('invalid')) {
    return 'Invalid Token: Check the scanned QR or backup code and try again.';
  }
  return message;
}

export const QrScannerPage: React.FC = () => {
  const { profile, organization } = useAuth();
  const isApproved = canAccessReceiverActions(profile, organization);

  const [manualCode, setManualCode] = useState('');
  const [scanning, setScanning] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [verifiedCollection, setVerifiedCollection] = useState<CollectionRow | null>(null);

  const scannerRef = useRef<Html5Qrcode | null>(null);
  const scannerRegionId = 'surplusly-qr-reader';

  const stopCamera = async () => {
    if (scannerRef.current) {
      try {
        await scannerRef.current.stop();
        scannerRef.current.clear();
      } catch {
        // Ignore stop errors if camera was not active
      }
      scannerRef.current = null;
    }
    setScanning(false);
  };

  useEffect(() => {
    return () => {
      void stopCamera();
    };
  }, []);

  const submitToken = async (tokenOrCode: string) => {
    setVerifyError(null);
    setVerifying(true);
    try {
      const collection = await verifyCollectionQr(tokenOrCode);
      setVerifiedCollection(collection);
      setManualCode('');
      await stopCamera();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Verification failed.';
      setVerifyError(classifyQrError(msg));
    } finally {
      setVerifying(false);
    }
  };

  const handleStartCamera = async () => {
    setCameraError(null);
    setVerifyError(null);

    try {
      const scanner = new Html5Qrcode(scannerRegionId);
      scannerRef.current = scanner;
      setScanning(true);

      await scanner.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 220, height: 220 } },
        (decodedText) => {
          void submitToken(decodedText);
        },
        () => {
          // Ignore per-frame decode misses
        }
      );
    } catch (err) {
      setScanning(false);
      scannerRef.current = null;
      const raw = err instanceof Error ? err.message : '';
      if (raw.toLowerCase().includes('permission') || raw.toLowerCase().includes('notallowed')) {
        setCameraError(
          'Camera permission was denied. Allow camera access or enter the donor backup code below.'
        );
      } else {
        setCameraError(
          'No active camera detected in this environment. Use the manual verification code input below.'
        );
      }
    }
  };

  const handleManualSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    void submitToken(manualCode);
  };

  if (!isApproved) {
    return (
      <div className="space-y-6">
        <Card variant="mint" padding="lg">
          <h1 className="text-2xl font-extrabold text-brand-navy">Scan Pickup QR</h1>
          <p className="mt-1 text-sm text-muted">
            Verified organization approval is required before verifying pickup collections.
          </p>
        </Card>
        <VerificationGateNotice organization={organization} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Card variant="mint" padding="lg">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <Badge variant="mint" icon={<QrCode className="h-3.5 w-3.5" />}>
              Single-Use Collection Verification
            </Badge>
            <h1 className="mt-3 text-2xl font-extrabold text-brand-navy">
              Scan Pickup QR Code
            </h1>
            <p className="mt-1 text-sm text-muted">
              Scan the donor&rsquo;s single-use QR pass at pickup or enter the 8-character backup
              code. Verification runs atomically on Supabase.
            </p>
          </div>
          <Link
            to="/collections"
            className="inline-flex h-10 shrink-0 items-center gap-2 rounded-full border border-border-subtle bg-white px-4 text-xs font-semibold text-brand-navy hover:bg-surface-canvas"
          >
            <History className="h-4 w-4 text-brand-blue" />
            Collection History
          </Link>
        </div>
      </Card>

      {verifiedCollection && (
        <Card variant="mint" padding="lg">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-brand-teal" />
              <div>
                <h2 className="text-base font-extrabold text-brand-navy">
                  Collection Verified &amp; Recorded
                </h2>
                <p className="mt-1 text-xs text-muted">
                  Verified Quantity:{' '}
                  <strong className="text-brand-navy">
                    {verifiedCollection.collected_quantity}
                  </strong>{' '}
                  · Timestamp:{' '}
                  <strong className="text-brand-navy">
                    {new Date(verifiedCollection.verified_at).toLocaleString('en-IN')}
                  </strong>
                </p>
              </div>
            </div>
            <Link
              to="/collections"
              className="inline-flex h-10 items-center rounded-full bg-brand-teal px-5 text-xs font-semibold text-white hover:bg-[#00917B]"
            >
              View Collection History
            </Link>
          </div>
        </Card>
      )}

      {verifyError && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-2xl border border-red-200 bg-red-50 p-4 text-xs font-semibold text-red-700"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{verifyError}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Camera Scanner Panel */}
        <Card padding="lg" className="space-y-4 lg:col-span-6">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Camera className="h-5 w-5 text-brand-blue" />
              <h2 className="text-base font-extrabold text-brand-navy">Camera QR Scanner</h2>
            </div>
            {scanning ? (
              <Button
                variant="outline"
                size="sm"
                leftIcon={<CameraOff className="h-3.5 w-3.5" />}
                onClick={() => void stopCamera()}
              >
                Stop Camera
              </Button>
            ) : (
              <Button
                variant="primary"
                size="sm"
                leftIcon={<Camera className="h-3.5 w-3.5" />}
                disabled={verifying}
                onClick={() => void handleStartCamera()}
              >
                Start Camera Scan
              </Button>
            )}
          </div>

          <div
            id={scannerRegionId}
            className="flex min-h-[240px] items-center justify-center overflow-hidden rounded-2xl border border-dashed border-border-subtle bg-surface-subtle p-4 text-center"
          >
            {!scanning && (
              <div className="space-y-2 text-xs text-muted">
                <QrCode className="mx-auto h-10 w-10 text-brand-blue/60" />
                <p className="font-semibold text-brand-navy">Camera scanner idle</p>
                <p>Click &ldquo;Start Camera Scan&rdquo; or use manual code fallback.</p>
              </div>
            )}
          </div>

          {cameraError && (
            <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <span>{cameraError}</span>
            </div>
          )}
        </Card>

        {/* Manual Token / Backup Code Fallback */}
        <Card padding="lg" className="space-y-4 lg:col-span-6">
          <div className="flex items-center gap-2">
            <KeyRound className="h-5 w-5 text-brand-teal" />
            <h2 className="text-base font-extrabold text-brand-navy">
              Manual Verification Code Fallback
            </h2>
          </div>
          <p className="text-xs leading-relaxed text-muted">
            If camera scanning is unavailable, enter the donor&rsquo;s single-use backup code
            (e.g. <code>SLY-XXXXXX</code>) or scanned QR payload.
          </p>

          <form onSubmit={handleManualSubmit} className="space-y-4">
            <Input
              label="Pickup Verification Code or QR Token *"
              placeholder="e.g. SLY-A1B2C3 or SLYQR-..."
              value={manualCode}
              onChange={(e) => setManualCode(e.target.value)}
              disabled={verifying}
            />

            <Button
              type="submit"
              variant="teal"
              size="lg"
              fullWidth
              disabled={verifying || manualCode.trim().length === 0}
              leftIcon={
                verifying ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <ShieldCheck className="h-4 w-4" />
                )
              }
            >
              {verifying ? 'Verifying on Supabase...' : 'Verify Pickup & Complete Collection'}
            </Button>
          </form>

          <div className="rounded-2xl border border-border-subtle bg-surface-subtle p-4 text-[11px] text-muted">
            Tokens are validated server-side against your verified organization, request status,
            and expiry timestamp. Single-use tokens cannot be replayed.
          </div>
        </Card>
      </div>
    </div>
  );
};
