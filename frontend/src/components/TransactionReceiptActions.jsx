import { Receipt, Eye, Download, Printer, Share2 } from 'lucide-react';

/**
 * Compact per-transaction receipt action buttons:
 * - View Receipt
 * - Preview Receipt
 * - Download PDF
 * - Print Receipt
 * - Share Receipt
 */
const TransactionReceiptActions = ({ transaction, onAction, compact = false }) => {
  if (!transaction || !['Income', 'Expense'].includes(transaction.type)) return null;

  const isExpense = transaction.type === 'Expense';
  const titlePrefix = isExpense ? 'Voucher' : 'Receipt';

  const buttons = [
    { mode: 'view', icon: Receipt, label: `View ${titlePrefix}`, color: isExpense ? '#F87171' : '#4ADE80' },
    { mode: 'preview', icon: Eye, label: `Preview ${titlePrefix}`, color: '#60A5FA' },
    { mode: 'download', icon: Download, label: 'Download PDF', color: '#38BDF8' },
    { mode: 'print', icon: Printer, label: `Print ${titlePrefix}`, color: '#FBBF24' },
    { mode: 'share', icon: Share2, label: `Share ${titlePrefix}`, color: '#A78BFA' }
  ];

  return (
    <div style={{ display: 'inline-flex', alignItems: 'center', gap: compact ? '0.25rem' : '0.35rem', flexWrap: 'nowrap' }}>
      {buttons.map(({ mode, icon: Icon, label, color }) => (
        <button
          key={mode}
          type="button"
          className="btn-icon"
          onClick={(e) => {
            e.stopPropagation();
            onAction(transaction, mode);
          }}
          title={label}
          aria-label={label}
          style={{
            color,
            padding: compact ? '0.3rem' : '0.38rem',
            borderRadius: '7px'
          }}
        >
          <Icon size={compact ? 14 : 15} />
        </button>
      ))}
    </div>
  );
};

export default TransactionReceiptActions;
