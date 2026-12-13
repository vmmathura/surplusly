import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Clock, Copy, Check, QrCode, ShieldCheck } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import type { PickupQrPass } from '@/types/database';

interface DonorPickupQrModalProps {
  isOpen: boolean;
  onClose: () => void;
  pass: PickupQrPass | null;
  donationTitle: string;
  organizationName: string;
}

export const DonorPickupQrModal: React.FC<DonorPickupQrModalProps> = ({
  isOpen,
  onClose,
  pass,
  donationTitle,
  organizationName,
}) => {
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  useEffect(() => {
    if (!isOpen || !pass?.qr_token) {
      setQrDataUrl(null);
      return;
    }

    let active = true;
    QRCode.toDataURL(pass.qr_token, {
      width: 240,
      margin: 2,
      color: {
        dark: '#0F2942',
        light: '#FFFFFF',
      },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl(null);
      });

    return () => {
      active = false;
    };
  }, [isOpen, pass]);

  const handleCopyBackup = async () => {
    if (!pass?.backup_code) return;
    try {
      await navigator.clipboard.writeText(pass.backup_code);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      setCopiedCode(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen && pass !== null}
      onClose={onClose}
      title="Pickup Handover QR Pass"
      subtitle="Single-use verification code for the receiver organization at collection."
    >
      {pass && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-border-subtle bg-surface-subtle p-3.5 text-xs">
            <p className="font-extrabold text-brand-navy">{donationTitle}</p>
            <p className="mt-0.5 text-muted">
              Authorized Receiver: <strong className="text-brand-navy">{organizationName}</strong>
            </p>
          </div>

          <div className="flex flex-col items-center rounded-2xl border border-[#cdece5] bg-surplusly-mint-card p-5">
            {qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt="Single-use pickup verification QR code"
                className="h-48 w-48 rounded-xl border border-white bg-white p-2 shadow-sm"
              />
            ) : (
              <div className="flex h-48 w-48 items-center justify-center rounded-xl bg-white text-muted">
                <QrCode className="h-12 w-12" />
              </div>
            )}

            <div className="mt-4 flex items-center gap-2">
              <Badge variant="navy" className="font-mono text-xs tracking-wider">
                {pass.backup_code}
              </Badge>
              <button
                type="button"
                onClick={() => void handleCopyBackup()}
                className="inline-flex items-center gap-1 rounded-full border border-border-subtle bg-white px-2.5 py-1 text-[11px] font-semibold text-brand-blue hover:bg-surface-canvas"
              >
                {copiedCode ? <Check className="h-3 w-3 text-brand-teal" /> : <Copy className="h-3 w-3" />}
                {copiedCode ? 'Copied' : 'Copy Code'}
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 text-[11px] text-muted">
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3.5 w-3.5 text-brand-blue" />
              Expires: {new Date(pass.expires_at).toLocaleString('en-IN')}
            </span>
            <span className="inline-flex items-center gap-1 font-semibold text-[#007B68]">
              <ShieldCheck className="h-3.5 w-3.5" />
              Single-Use Token
            </span>
          </div>

          <div className="flex justify-end">
            <Button variant="primary" size="sm" onClick={onClose}>
              Done
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
};
