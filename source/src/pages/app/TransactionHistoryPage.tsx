import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, ArrowLeft, History, Loader2, Search } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { renderPaymentStatusBadge } from '@/components/wallet/NonFoodCheckoutModal';
import { useAuth } from '@/contexts/AuthContext';
import { formatDateShort, formatINR } from '@/lib/dashboardService';
import { fetchWalletTransactionsPage } from '@/lib/walletService';
import type { WalletTransactionRow, WalletTxStatus, WalletTxType } from '@/types/database';

const PAGE_SIZE = 10;

export const TransactionHistoryPage: React.FC = () => {
  const { user } = useAuth();
  const [items, setItems] = useState<WalletTransactionRow[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | WalletTxStatus>('all');
  const [typeFilter, setTypeFilter] = useState<'all' | WalletTxType>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadPage = useCallback(async () => {
    if (!user?.id) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetchWalletTransactionsPage({
        userId: user.id,
        search,
        status: statusFilter,
        type: typeFilter,
        page,
        pageSize: PAGE_SIZE,
      });
      setItems(res.items);
      setTotalCount(res.totalCount);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load wallet transactions.');
    } finally {
      setLoading(false);
    }
  }, [page, search, statusFilter, typeFilter, user?.id]);

  useEffect(() => {
    void loadPage();
  }, [loadPage]);

  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));

  return (
    <div className="space-y-6">
      <Card variant="mint" padding="lg">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <Link
              to="/wallet"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-blue hover:underline"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Wallet Overview
            </Link>
            <h1 className="mt-2 text-2xl font-extrabold text-brand-navy">
              Wallet Transaction Ledger
            </h1>
            <p className="mt-1 text-xs text-muted">
              Auditable ledger for eligible non-food sales, escrow releases, withdrawals, and refunds.
            </p>
          </div>
          <Badge variant="navy">{totalCount} Records</Badge>
        </div>
      </Card>

      <Card padding="md">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
          <div className="md:col-span-6">
            <Input
              aria-label="Search transactions"
              placeholder="Search reference code or notes..."
              value={search}
              onChange={(e) => {
                setPage(1);
                setSearch(e.target.value);
              }}
              leftIcon={<Search className="h-4 w-4" />}
            />
          </div>
          <div className="md:col-span-3">
            <select
              aria-label="Filter transaction status"
              value={statusFilter}
              onChange={(e) => {
                setPage(1);
                setStatusFilter(e.target.value as 'all' | WalletTxStatus);
              }}
              className="h-11 w-full rounded-xl border border-border-subtle bg-white px-3 text-sm text-brand-navy"
            >
              <option value="all">All Statuses</option>
              <option value="pending">Pending</option>
              <option value="credited">Credited</option>
              <option value="withdrawn">Withdrawn</option>
              <option value="failed">Failed</option>
              <option value="refunded">Refunded</option>
            </select>
          </div>
          <div className="md:col-span-3">
            <select
              aria-label="Filter transaction type"
              value={typeFilter}
              onChange={(e) => {
                setPage(1);
                setTypeFilter(e.target.value as 'all' | WalletTxType);
              }}
              className="h-11 w-full rounded-xl border border-border-subtle bg-white px-3 text-sm text-brand-navy"
            >
              <option value="all">All Types</option>
              <option value="sale_escrow">Escrow Hold</option>
              <option value="sale_released">Escrow Released</option>
              <option value="withdrawal_requested">Withdrawal Requested</option>
              <option value="withdrawal_paid">Withdrawal Settled</option>
              <option value="refund">Refund / Reversal</option>
            </select>
          </div>
        </div>
      </Card>

      {loading ? (
        <Card padding="lg">
          <div className="flex items-center gap-2 text-xs text-muted">
            <Loader2 className="h-4 w-4 animate-spin text-brand-blue" />
            Loading wallet transactions...
          </div>
        </Card>
      ) : error ? (
        <Card padding="lg" className="border-red-200">
          <div className="flex items-start gap-2 text-xs text-red-700">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        </Card>
      ) : items.length === 0 ? (
        <Card padding="lg" className="text-center">
          <History className="mx-auto h-9 w-9 text-muted" />
          <p className="mt-2 text-sm font-bold text-brand-navy">
            No transactions match your filters
          </p>
          <p className="mt-1 text-xs text-muted">
            Verified non-food sales and payout entries appear here automatically.
          </p>
        </Card>
      ) : (
        <Card padding="md" className="space-y-3">
          {items.map((tx) => (
            <div
              key={tx.id}
              className="flex flex-col justify-between gap-2 rounded-2xl border border-border-subtle p-4 sm:flex-row sm:items-center"
            >
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-extrabold text-brand-navy">
                    {tx.type.replace(/_/g, ' ')}
                  </span>
                  {renderPaymentStatusBadge(tx.status)}
                  {tx.category_snapshot && (
                    <Badge variant="neutral">{tx.category_snapshot}</Badge>
                  )}
                </div>
                <p className="mt-1 text-xs text-muted">{tx.notes || 'Ledger entry'}</p>
                <p className="mt-0.5 text-[11px] text-muted">
                  {formatDateShort(tx.created_at)}
                  {tx.reference_code ? ` · Ref: ${tx.reference_code}` : ''}
                </p>
              </div>
              <div className="text-right">
                <p className="text-base font-extrabold text-brand-navy">
                  {formatINR(tx.amount)}
                </p>
                <p className="text-[11px] text-muted uppercase">{tx.payment_provider}</p>
              </div>
            </div>
          ))}

          <div className="flex items-center justify-between border-t border-border-subtle pt-3 text-xs">
            <span className="text-muted">
              Page {page} of {totalPages}
            </span>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Previous
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                Next
              </Button>
            </div>
          </div>
        </Card>
      )}
    </div>
  );
};
