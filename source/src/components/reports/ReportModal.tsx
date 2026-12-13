import React, { useState } from 'react';
import { AlertCircle, CheckCircle2, Flag, Loader2, Upload } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { useAuth } from '@/contexts/AuthContext';
import {
  REPORT_REASONS,
  safetyReportSchema,
  submitSafetyReport,
  uploadReportEvidence,
  validateReportEvidenceFile,
} from '@/lib/adminService';
import type { ReportTargetType } from '@/types/database';

interface ReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  targetType: ReportTargetType;
  targetId: string;
  targetTitle: string;
}

export const ReportModal: React.FC<ReportModalProps> = ({
  isOpen,
  onClose,
  targetType,
  targetId,
  targetTitle,
}) => {
  const { user } = useAuth();
  const [reason, setReason] = useState<string>(REPORT_REASONS[0]);
  const [description, setDescription] = useState('');
  const [evidenceFile, setEvidenceFile] = useState<File | null>(null);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [statusBanner, setStatusBanner] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] ?? null;
    if (!file) {
      setEvidenceFile(null);
      return;
    }
    const err = validateReportEvidenceFile(file);
    if (err) {
      setFieldError(err);
      setEvidenceFile(null);
      return;
    }
    setFieldError(null);
    setEvidenceFile(file);
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setStatusBanner(null);
    setFieldError(null);

    const parsed = safetyReportSchema.safeParse({ reason, description });
    if (!parsed.success) {
      setFieldError(parsed.error.issues[0]?.message ?? 'Invalid report input.');
      return;
    }

    if (!user?.id) {
      setStatusBanner({ type: 'error', text: 'Authentication required to submit reports.' });
      return;
    }

    setSubmitting(true);
    try {
      let evidencePath: string | null = null;
      if (evidenceFile) {
        evidencePath = await uploadReportEvidence(user.id, evidenceFile);
      }

      await submitSafetyReport({
        targetType,
        targetId,
        reason: parsed.data.reason,
        description: parsed.data.description,
        evidencePath,
      });

      setDescription('');
      setEvidenceFile(null);
      setStatusBanner({
        type: 'success',
        text: 'Safety report submitted to Platform Admins. Thank you for keeping Surplusly trustworthy.',
      });
    } catch (err) {
      setStatusBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to submit report.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Report Safety or Policy Issue"
      subtitle={`Reporting ${targetType}: ${targetTitle}`}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {statusBanner && (
          <div
            role="status"
            className={`flex items-start gap-2 rounded-xl border p-3 text-xs font-semibold ${
              statusBanner.type === 'success'
                ? 'border-[#cdece5] bg-brand-mint-soft text-[#007B68]'
                : 'border-red-200 bg-red-50 text-red-700'
            }`}
          >
            {statusBanner.type === 'success' ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            ) : (
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            )}
            <span>{statusBanner.text}</span>
          </div>
        )}

        <div>
          <label
            htmlFor="report-reason-select"
            className="mb-1.5 block text-xs font-bold text-brand-navy"
          >
            Reason *
          </label>
          <select
            id="report-reason-select"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className="h-11 w-full rounded-xl border border-border-subtle bg-white px-3 text-sm text-brand-navy"
          >
            {REPORT_REASONS.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="report-description"
            className="mb-1.5 block text-xs font-bold text-brand-navy"
          >
            Details (Min 10 characters) *
          </label>
          <textarea
            id="report-description"
            rows={3}
            placeholder="Describe the safety, pricing violation (e.g., paid food), or duplicate concern..."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full rounded-xl border border-border-subtle bg-white p-3 text-sm text-brand-navy focus:border-brand-blue focus:outline-none"
          />
        </div>

        <div>
          <label
            htmlFor="report-evidence-input"
            className="mb-1.5 block text-xs font-bold text-brand-navy"
          >
            Private Evidence (Optional · JPG, PNG, WebP, or PDF up to 5 MB)
          </label>
          <label
            htmlFor="report-evidence-input"
            className="flex cursor-pointer items-center gap-2 rounded-xl border border-dashed border-border-subtle bg-surface-subtle px-3.5 py-2.5 text-xs font-semibold text-brand-navy hover:bg-brand-blue-soft/40"
          >
            <Upload className="h-4 w-4 text-brand-blue" />
            <span>{evidenceFile ? evidenceFile.name : 'Attach screenshot or document'}</span>
            <input
              id="report-evidence-input"
              type="file"
              accept=".jpg,.jpeg,.png,.webp,.pdf"
              onChange={handleFileChange}
              className="sr-only"
            />
          </label>
          <p className="mt-1 text-[11px] text-muted">
            Evidence uploads to private storage (`report-evidence`) accessible strictly to you and Admins.
          </p>
        </div>

        {fieldError && (
          <p role="alert" className="text-xs font-semibold text-red-600">
            {fieldError}
          </p>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" size="md" onClick={onClose} disabled={submitting}>
            Close
          </Button>
          <Button
            type="submit"
            variant="primary"
            size="md"
            disabled={submitting}
            leftIcon={
              submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Flag className="h-4 w-4" />
              )
            }
          >
            {submitting ? 'Submitting...' : 'Submit Report'}
          </Button>
        </div>
      </form>
    </Modal>
  );
};
