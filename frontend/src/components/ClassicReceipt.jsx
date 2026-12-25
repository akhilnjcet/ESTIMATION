import { forwardRef } from 'react';
import './ClassicReceipt.css';
import { formatINR, numberToIndianWords, numberToMalayalamWords } from '../utils/amountToWords';
import {
  RECEIPT_LABELS,
  getPartyInfo,
  getPaymentMethodLabel,
  getReceiptHeading,
  formatReceiptDate,
  getDisplayTransactionId,
  getVisibleFields,
  isCategoryVisible,
  resolveFooterConfig,
  resolveAssetUrl
} from '../utils/receiptHelpers';

const CornerOrnament = ({ position, color = '#7B1E28' }) => {
  const transforms = {
    'tl': 'none',
    'tr': 'scaleX(-1)',
    'bl': 'scaleY(-1)',
    'br': 'scale(-1, -1)'
  };
  const styles = {
    'tl': { top: '5px', left: '5px' },
    'tr': { top: '5px', right: '5px' },
    'bl': { bottom: '5px', left: '5px' },
    'br': { bottom: '5px', right: '5px' }
  };
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      style={{
        position: 'absolute',
        ...styles[position],
        transform: transforms[position],
        pointerEvents: 'none',
        zIndex: 2
      }}
    >
      <path d="M2 22V6C2 3.8 3.8 2 6 2H22" stroke={color} strokeWidth="1.5" />
      <path d="M6 18V8C6 6.9 6.9 6 8 6H18" stroke={color} strokeWidth="0.9" strokeOpacity="0.7" />
      <circle cx="6" cy="6" r="1.6" fill={color} />
    </svg>
  );
};

/**
 * Classic Indian Receipt Book & Payment Voucher Component
 * - Single original receipt per transaction (no counterfoil / no duplicate side)
 * - Uses historical snapshot when issued (`useLiveSettings` = true for Settings live preview)
 * - Graceful blank spaces for handwritten signatures when digital signatures disabled
 * - Never renders null / undefined values
 */
const ClassicReceipt = forwardRef(({
  transaction,
  receipt,
  settings,
  program,
  useLiveSettings = false,
  overrideOptions = {}
}, ref) => {
  const tx = transaction || {};
  const isExpense = tx.type === 'Expense';

  // Always resolve seal from live settings first (so newly uploaded/enabled seals appear on all receipts)
  // while preserving historical signatories & snapshot fallback when settings aren't loaded.
  const effectiveSealUrl = resolveAssetUrl(
    useLiveSettings
      ? settings?.sealUrl
      : (settings?.sealUrl || receipt?.organisationSnapshot?.sealUrl || '')
  );
  const effectiveLogoUrl = resolveAssetUrl(
    useLiveSettings
      ? (settings?.logo || program?.logo || '')
      : (receipt?.organisationSnapshot?.logo || settings?.logo || program?.logo || '')
  );

  // Choose data source: live settings (for Settings preview) OR immutable receipt snapshot (for issued receipts)
  const orgSnap = useLiveSettings
    ? {
        name: settings?.organisationName || program?.name || '',
        address: settings?.address || program?.address || '',
        contactNumber: settings?.contactNumber || program?.phone || '',
        email: settings?.email || program?.email || '',
        registrationNumber: settings?.registrationNumber || program?.gstNumber || '',
        logo: effectiveLogoUrl,
        sealUrl: effectiveSealUrl
      }
    : {
        name: receipt?.organisationSnapshot?.name || settings?.organisationName || program?.name || '',
        address: receipt?.organisationSnapshot?.address || settings?.address || program?.address || '',
        contactNumber: receipt?.organisationSnapshot?.contactNumber || settings?.contactNumber || program?.phone || '',
        email: receipt?.organisationSnapshot?.email || settings?.email || program?.email || '',
        registrationNumber: receipt?.organisationSnapshot?.registrationNumber || settings?.registrationNumber || program?.gstNumber || '',
        logo: effectiveLogoUrl,
        sealUrl: effectiveSealUrl
      };

  const cleanSigText = (val) => {
    const s = val === null || val === undefined ? '' : String(val).trim();
    if (!s || s.toLowerCase() === 'null' || s.toLowerCase() === 'undefined') return '';
    return s;
  };

  const extractSig = (src, fallbackLabel) => {
    if (!src) return { name: '', memberId: '', designation: fallbackLabel, signatureUrl: '', showSignature: true };
    const memberObj = src.memberRef && typeof src.memberRef === 'object' ? src.memberRef : null;
    const rawName = src.mode === 'member' && memberObj?.name ? memberObj.name : src.name;
    const rawMemberId = src.mode === 'member' && memberObj?.memberId ? memberObj.memberId : src.memberId;
    return {
      name: cleanSigText(rawName),
      memberId: cleanSigText(rawMemberId),
      designation: cleanSigText(src.designation) || fallbackLabel,
      signatureUrl: src.signatureUrl || '',
      showSignature: src.showSignature !== false
    };
  };

  const resolveSig = (roleKey, fallbackLabel) => {
    const live = extractSig(settings?.[roleKey], fallbackLabel);
    if (useLiveSettings) return live;

    // Preserve historical signatory snapshot when present;
    // ONLY fall back to current saved settings if the historical snapshot name is empty (legacy blank record)!
    const snap = extractSig(receipt?.signatoriesSnapshot?.[roleKey], fallbackLabel);
    return {
      name: snap.name || live.name,
      memberId: snap.name ? (snap.memberId || live.memberId) : live.memberId,
      designation: snap.designation || live.designation || fallbackLabel,
      signatureUrl: snap.signatureUrl || live.signatureUrl,
      showSignature: snap.showSignature !== false && live.showSignature !== false
    };
  };

  const secretary = resolveSig('secretary', 'Secretary');
  const president = resolveSig('president', 'President');
  const treasurer = resolveSig('treasurer', 'Treasurer');

  const displayCfg = useLiveSettings
    ? {
        enableDigitalSignatures: !!settings?.enableDigitalSignatures,
        enableSeal: !!settings?.enableSeal,
        showSignatoryNames: settings?.showSignatoryNames !== false,
        showMemberId: settings?.showMemberId !== false,
        theme: settings?.theme || 'cream',
        language: settings?.language || 'en',
        footerMessage: settings?.footerMessage ?? ''
      }
    : {
        enableDigitalSignatures: settings?.enableDigitalSignatures !== undefined
          ? !!settings.enableDigitalSignatures
          : !!receipt?.displayConfigSnapshot?.enableDigitalSignatures,
        enableSeal: settings?.enableSeal !== undefined
          ? !!settings.enableSeal
          : !!receipt?.displayConfigSnapshot?.enableSeal,
        showSignatoryNames: settings?.showSignatoryNames !== undefined
          ? settings.showSignatoryNames !== false
          : (receipt?.displayConfigSnapshot?.showSignatoryNames !== false),
        showMemberId: settings?.showMemberId !== undefined
          ? settings.showMemberId !== false
          : (receipt?.displayConfigSnapshot?.showMemberId !== false),
        theme: overrideOptions.theme || receipt?.displayConfigSnapshot?.theme || settings?.theme || 'cream',
        language: overrideOptions.language || receipt?.displayConfigSnapshot?.language || settings?.language || 'en',
        footerMessage: receipt?.displayConfigSnapshot?.footerMessage ?? settings?.footerMessage ?? ''
      };

  const effectiveTheme = overrideOptions.theme || displayCfg.theme || 'cream';
  const effectiveLang = overrideOptions.language || displayCfg.language || 'en';
  const labels = RECEIPT_LABELS[effectiveLang] || RECEIPT_LABELS.en;
  const visible = { ...getVisibleFields(settings), ...(overrideOptions.visibleFields || {}) };
  const showCategory = isCategoryVisible(tx.type || 'Income', visible);
  const showDescription = !!visible.description;
  const footerCfg = resolveFooterConfig(tx.type || 'Income', settings, receipt, useLiveSettings);
  const showFooter = visible.footerMessage !== false && footerCfg.enabled && !!footerCfg.message;

  const party = getPartyInfo(tx);
  const paymentMethod = getPaymentMethodLabel(tx);
  const heading = getReceiptHeading(tx.type || 'Income', paymentMethod, effectiveLang);
  const amountNum = Number(tx.amount) || 0;
  const pendingNum = Number(tx.pendingAmount) || 0;
  const isCancelled = tx.status === 'Cancelled' || receipt?.status === 'Cancelled';
  const isPendingStatus = !isCancelled && (tx.status === 'Pending' || tx.status === 'Due');

  const amountWordsEn = numberToIndianWords(amountNum);
  const amountWordsMl = numberToMalayalamWords(amountNum);
  const receiptNumber = receipt?.receiptNumber || tx.receiptNumber || (isExpense ? 'EXP-DRAFT' : 'INC-DRAFT');
  const displayTxnId = getDisplayTransactionId(tx);
  const accountName = tx.account && typeof tx.account === 'object'
    ? (tx.account.name || '')
    : (typeof tx.account === 'string' && tx.account.length < 30 ? tx.account : '');

  // Colors based on Classic Cream vs Classic White theme
  const paperBg = effectiveTheme === 'white' ? '#FFFFFF' : '#FDF9EE';
  const paperInnerBg = effectiveTheme === 'white' ? '#FFFFFF' : '#FEFBF3';
  const navy = '#0F2547';
  const maroon = '#7B1E28';
  const crimson = '#B91C1C';
  const mutedInk = '#3B4D6B';

  const sigColumns = [];
  if (isExpense && visible.receiverSignature) {
    sigColumns.push({
      key: 'receiver',
      label: labels.receiverSig,
      name: party.name && party.name !== '-' ? party.name : '',
      memberId: '',
      signatureUrl: '',
      isReceiver: true
    });
  }
  sigColumns.push(
    { key: 'secretary', label: labels.secretary, ...secretary },
    { key: 'president', label: labels.president, ...president },
    { key: 'treasurer', label: labels.treasurer, ...treasurer }
  );

  const contactLineParts = [];
  if (visible.contactNumber && orgSnap.contactNumber) {
    contactLineParts.push(`${labels.phone}: ${orgSnap.contactNumber}`);
  }
  if (visible.email && orgSnap.email) {
    contactLineParts.push(orgSnap.email);
  }
  if (visible.registrationNumber && orgSnap.registrationNumber) {
    contactLineParts.push(`${labels.regNo}: ${orgSnap.registrationNumber}`);
  }

  const orgDisplayName = orgSnap.name || (useLiveSettings ? '[Organisation Name]' : '');

  return (
    <div
      ref={ref}
      className="classic-receipt-root"
      style={{
        width: '100%',
        maxWidth: '794px', // ~210mm A5 Landscape width at 96dpi
        minHeight: '510px',
        background: paperBg,
        color: navy,
        padding: '10px',
        position: 'relative',
        margin: '0 auto',
        boxShadow: '0 8px 30px rgba(0,0,0,0.18)',
        overflow: 'hidden',
        display: 'flex',
        flexDirection: 'column'
      }}
    >
      {/* Outer Frame */}
      <div
        style={{
          border: `2.5px solid ${navy}`,
          padding: '4px',
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          position: 'relative'
        }}
      >
        {/* Inner Frame */}
        <div
          style={{
            border: `1px solid ${navy}`,
            background: paperInnerBg,
            padding: '16px 22px 14px 22px',
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            position: 'relative'
          }}
        >
          {/* Decorative Corner Ornaments */}
          <CornerOrnament position="tl" color={maroon} />
          <CornerOrnament position="tr" color={maroon} />
          <CornerOrnament position="bl" color={maroon} />
          <CornerOrnament position="br" color={maroon} />

          {/* Cancelled Watermark */}
          {isCancelled && (
            <div
              style={{
                position: 'absolute',
                top: '50%',
                left: '50%',
                transform: 'translate(-50%, -50%) rotate(-18deg)',
                border: `4px solid ${crimson}`,
                padding: '6px 28px',
                color: crimson,
                fontSize: '36px',
                fontWeight: '800',
                letterSpacing: '0.22em',
                opacity: 0.28,
                pointerEvents: 'none',
                zIndex: 10,
                background: effectiveTheme === 'white' ? 'rgba(255,255,255,0.4)' : 'rgba(253,249,238,0.4)',
                whiteSpace: 'nowrap'
              }}
            >
              {labels.cancelled}
            </div>
          )}

          {/* ── HEADER SECTION ── */}
          <div>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '14px',
                position: 'relative',
                paddingBottom: '8px',
                borderBottom: `1.5px solid ${maroon}`
              }}
            >
              {visible.logo && orgSnap.logo && (
                <div style={{ flexShrink: 0, width: '62px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <img
                    src={orgSnap.logo}
                    alt="Organisation Logo"
                    {...(!orgSnap.logo.startsWith('data:') ? { crossOrigin: 'anonymous' } : {})}
                    style={{
                      maxWidth: '58px',
                      maxHeight: '58px',
                      width: 'auto',
                      height: 'auto',
                      objectFit: 'contain',
                      mixBlendMode: 'multiply'
                    }}
                  />
                </div>
              )}

              <div style={{ textAlign: 'center', flex: 1 }}>
                <div
                  className="heading-font"
                  style={{
                    fontSize: orgDisplayName.length > 32 ? '18px' : '21px',
                    fontWeight: '700',
                    color: navy,
                    letterSpacing: '0.04em',
                    textTransform: 'uppercase',
                    lineHeight: 1.2
                  }}
                >
                  {orgDisplayName}
                </div>

                {visible.address && orgSnap.address && (
                  <div
                    style={{
                      fontSize: '11.5px',
                      color: mutedInk,
                      marginTop: '3px',
                      lineHeight: 1.3
                    }}
                  >
                    {orgSnap.address}
                  </div>
                )}

                {contactLineParts.length > 0 && (
                  <div
                    style={{
                      fontSize: '10.5px',
                      color: mutedInk,
                      marginTop: '2px',
                      letterSpacing: '0.02em'
                    }}
                  >
                    {contactLineParts.join('  •  ')}
                  </div>
                )}
              </div>

              {/* Optical right spacer so org name remains truly centered when logo is present */}
              {visible.logo && orgSnap.logo && (
                <div style={{ width: '62px', flexShrink: 0 }} />
              )}
            </div>

            {/* Thin second double-rule accent */}
            <div style={{ borderBottom: `0.75px solid ${maroon}`, marginTop: '2px', opacity: 0.6 }} />

            {/* ── RECEIPT TITLE & NUMBER ROW ── */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                marginTop: '10px',
                marginBottom: '12px',
                gap: '10px'
              }}
            >
              {/* Left: Receipt / Voucher Number in RED */}
              <div style={{ flex: '1 1 32%', textAlign: 'left' }}>
                <div style={{ fontSize: '11px', color: mutedInk, fontWeight: '600' }}>
                  {isExpense ? labels.voucherNo : labels.receiptNo}
                </div>
                <div
                  style={{
                    fontSize: '14.5px',
                    fontWeight: '800',
                    color: crimson,
                    letterSpacing: '0.04em',
                    marginTop: '1px'
                  }}
                >
                  {receiptNumber}
                </div>
                {visible.transactionId && (
                  <div style={{ fontSize: '9.5px', color: mutedInk, marginTop: '1px' }}>
                    {labels.txnId}: <span style={{ color: navy, fontWeight: '700' }}>{displayTxnId}</span>
                  </div>
                )}
              </div>

              {/* Center: Classic Maroon Heading Plaque */}
              <div style={{ flex: '0 0 auto', textAlign: 'center' }}>
                <div
                  className="heading-font"
                  style={{
                    display: 'inline-block',
                    borderTop: `1.5px solid ${maroon}`,
                    borderBottom: `1.5px solid ${maroon}`,
                    padding: '4px 18px',
                    background: effectiveTheme === 'white' ? '#FAF5F5' : '#F6EBD8',
                    color: maroon,
                    fontSize: '15px',
                    fontWeight: '700',
                    letterSpacing: '0.1em',
                    textTransform: 'uppercase'
                  }}
                >
                  {heading.title}
                </div>
                {heading.subtitle && (
                  <div
                    className={effectiveLang !== 'en' ? 'ml-font' : ''}
                    style={{
                      fontSize: '10px',
                      color: maroon,
                      marginTop: '2px',
                      fontWeight: '600',
                      letterSpacing: '0.04em'
                    }}
                  >
                    {heading.subtitle}
                  </div>
                )}
              </div>

              {/* Right: Date + optional Status badge */}
              <div style={{ flex: '1 1 32%', textAlign: 'right' }}>
                <div style={{ fontSize: '11px', color: mutedInk, fontWeight: '600' }}>
                  {labels.date}
                </div>
                <div
                  style={{
                    fontSize: '13.5px',
                    fontWeight: '700',
                    color: navy,
                    letterSpacing: '0.03em',
                    marginTop: '1px',
                    borderBottom: `1px dotted ${navy}`,
                    display: 'inline-block',
                    minWidth: '90px',
                    textAlign: 'center'
                  }}
                >
                  {formatReceiptDate(tx.date || tx.createdAt)}
                </div>
                {isPendingStatus && (
                  <div style={{ marginTop: '3px' }}>
                    <span
                      style={{
                        border: `1px solid ${maroon}`,
                        color: maroon,
                        fontSize: '9px',
                        fontWeight: '700',
                        padding: '1px 6px',
                        letterSpacing: '0.08em'
                      }}
                    >
                      {tx.status === 'Due' ? labels.due : labels.pending}
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* ── MAIN BODY (CLASSIC DOTTED LINES) ── */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '9px', fontSize: '12.5px' }}>
              {/* Line 1: Received From / Paid To + Member ID */}
              <div style={{ display: 'flex', alignItems: 'baseline', gap: '8px', flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: '6px', flex: '1 1 65%', minWidth: '240px' }}>
                  <span style={{ color: mutedInk, whiteSpace: 'nowrap', fontStyle: 'italic' }}>
                    {isExpense ? labels.paidTo : labels.receivedFrom}
                  </span>
                  <span className="classic-receipt-dotted-line" style={{ fontSize: '13.5px', fontWeight: '700' }}>
                    {party.name || '-'}
                  </span>
                </div>

                {visible.memberId && party.memberId && (
                  <div style={{ display: 'flex', alignItems: 'baseline', gap: '5px', flex: '0 0 auto' }}>
                    <span style={{ color: mutedInk, whiteSpace: 'nowrap', fontSize: '11.5px', fontStyle: 'italic' }}>
                      {labels.memberId}:
                    </span>
                    <span
                      className="classic-receipt-dotted-line"
                      style={{ minWidth: '88px', textAlign: 'center', fontSize: '12px', fontWeight: '700' }}
                    >
                      {party.memberId}
                    </span>
                  </div>
                )}
              </div>

              {/* Line 2: Amount in Words */}
              {visible.amountInWords && (
                <div style={{ display: 'flex', alignItems: 'baseline', gap: '6px' }}>
                  <span style={{ color: mutedInk, whiteSpace: 'nowrap', fontStyle: 'italic' }}>
                    {isExpense ? labels.paidSumOf : labels.sumOf}
                  </span>
                  <span
                    className={`classic-receipt-dotted-line ${effectiveLang === 'ml' ? 'ml-font' : ''}`}
                    style={{ fontSize: '12.5px', fontWeight: '700', lineHeight: 1.5 }}
                  >
                    {effectiveLang === 'ml'
                      ? amountWordsMl
                      : effectiveLang === 'bilingual'
                        ? `${amountWordsEn}  /  ${amountWordsMl}`
                        : amountWordsEn}
                  </span>
                </div>
              )}

              {/* Line 3: Category (separately toggleable for Income/Expense) & Purpose / Description */}
              {(showCategory || showDescription) && (
                <div style={{ display: 'flex', alignItems: 'baseline', gap: showCategory && showDescription ? '10px' : '0', flexWrap: 'wrap' }}>
                  {showCategory && (
                    <div style={{ display: 'flex', alignItems: 'baseline', gap: '6px', flex: showDescription ? '0 1 38%' : '1 1 100%', minWidth: showDescription ? '170px' : '200px' }}>
                      <span style={{ color: mutedInk, whiteSpace: 'nowrap', fontStyle: 'italic' }}>
                        {labels.category}:
                      </span>
                      <span className="classic-receipt-dotted-line" style={{ fontSize: '12px' }}>
                        {tx.category || '-'}
                      </span>
                    </div>
                  )}

                  {showDescription && (
                    <div style={{ display: 'flex', alignItems: 'baseline', gap: '6px', flex: showCategory ? '1 1 55%' : '1 1 100%', minWidth: '210px' }}>
                      <span style={{ color: mutedInk, whiteSpace: 'nowrap', fontStyle: 'italic' }}>
                        {labels.towards}:
                      </span>
                      <span className="classic-receipt-dotted-line" style={{ fontSize: '12px' }}>
                        {tx.description || '-'}
                      </span>
                    </div>
                  )}
                </div>
              )}

              {/* Line 4: Account, Payment Method, Reference No */}
              {(visible.account || visible.paymentMethod || (visible.paymentReference && tx.paymentReference)) && (
                <div style={{ display: 'flex', alignItems: 'baseline', gap: '10px', flexWrap: 'wrap' }}>
                  {visible.account && (
                    <div style={{ display: 'flex', alignItems: 'baseline', gap: '6px', flex: '1 1 34%', minWidth: '150px' }}>
                      <span style={{ color: mutedInk, whiteSpace: 'nowrap', fontStyle: 'italic' }}>
                        {isExpense ? labels.paymentAccount : labels.account}:
                      </span>
                      <span className="classic-receipt-dotted-line" style={{ fontSize: '12px' }}>
                        {accountName || '-'}
                      </span>
                    </div>
                  )}

                  {visible.paymentMethod && (
                    <div style={{ display: 'flex', alignItems: 'baseline', gap: '6px', flex: '0 1 28%', minWidth: '130px' }}>
                      <span style={{ color: mutedInk, whiteSpace: 'nowrap', fontStyle: 'italic' }}>
                        {labels.paymentMethod}:
                      </span>
                      <span className="classic-receipt-dotted-line" style={{ fontSize: '12px' }}>
                        {paymentMethod || '-'}
                      </span>
                    </div>
                  )}

                  {visible.paymentReference && tx.paymentReference && (
                    <div style={{ display: 'flex', alignItems: 'baseline', gap: '6px', flex: '1 1 28%', minWidth: '140px' }}>
                      <span style={{ color: mutedInk, whiteSpace: 'nowrap', fontStyle: 'italic' }}>
                        {labels.referenceNo}:
                      </span>
                      <span className="classic-receipt-dotted-line" style={{ fontSize: '12px' }}>
                        {tx.paymentReference}
                      </span>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* ── AMOUNT BOX + OPTIONAL SEAL ROW ── */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                marginTop: '14px',
                gap: '12px'
              }}
            >
              {/* Classic Bordered Amount Box */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '14px', flexWrap: 'wrap' }}>
                <div
                  style={{
                    border: `2px solid ${navy}`,
                    padding: '2px',
                    display: 'inline-block',
                    background: '#FFFFFF'
                  }}
                >
                  <div
                    style={{
                      border: `1px solid ${navy}`,
                      display: 'flex',
                      alignItems: 'stretch'
                    }}
                  >
                    <div
                      style={{
                        background: maroon,
                        color: '#FFFFFF',
                        padding: '6px 12px',
                        fontSize: '19px',
                        fontWeight: '700',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center'
                      }}
                    >
                      ₹
                    </div>
                    <div
                      style={{
                        padding: '6px 18px',
                        fontSize: '19px',
                        fontWeight: '800',
                        color: navy,
                        letterSpacing: '0.03em',
                        minWidth: '130px',
                        textAlign: 'right',
                        background: effectiveTheme === 'white' ? '#FFFFFF' : '#FDF9EE'
                      }}
                    >
                      {formatINR(amountNum, 2)}
                    </div>
                  </div>
                </div>

                {/* Pending Balance displayed separately when applicable */}
                {visible.pendingBalance && pendingNum > 0 && (
                  <div
                    style={{
                      border: `1px dashed ${crimson}`,
                      padding: '4px 10px',
                      background: '#FFF8F8',
                      fontSize: '11.5px',
                      color: crimson,
                      fontWeight: '700'
                    }}
                  >
                    {labels.pendingBalance}: ₹ {formatINR(pendingNum, 2)}
                  </div>
                )}
              </div>

              {/* Organisation Seal (only if enabled & uploaded; preserves original aspect ratio & transparency) */}
              {displayCfg.enableSeal && orgSnap.sealUrl && (
                <div style={{ paddingRight: '10px', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <img
                    src={orgSnap.sealUrl}
                    alt="Organisation Seal"
                    {...(!orgSnap.sealUrl.startsWith('data:') ? { crossOrigin: 'anonymous' } : {})}
                    className="classic-receipt-seal-img"
                    style={{
                      width: 'auto',
                      height: 'auto',
                      maxWidth: '88px',
                      maxHeight: '88px',
                      objectFit: 'contain'
                    }}
                  />
                </div>
              )}
            </div>
          </div>

          {/* ── SIGNATURES SECTION ── */}
          <div style={{ marginTop: '20px' }}>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: `repeat(${sigColumns.length}, 1fr)`,
                gap: '14px',
                alignItems: 'end'
              }}
            >
              {sigColumns.map((sig) => {
                const showImg =
                  !sig.isReceiver &&
                  displayCfg.enableDigitalSignatures &&
                  sig.showSignature !== false &&
                  sig.signatureUrl;

                return (
                  <div key={sig.key} style={{ textAlign: 'center', minWidth: 0 }}>
                    {/* Signature image OR clean blank handwritten space */}
                    <div
                      style={{
                        height: '46px',
                        display: 'flex',
                        alignItems: 'flex-end',
                        justifyContent: 'center',
                        paddingBottom: '2px'
                      }}
                    >
                      {showImg ? (
                        <img
                          src={sig.signatureUrl}
                          alt={`${sig.label} Signature`}
                          {...(!sig.signatureUrl.startsWith('data:') ? { crossOrigin: 'anonymous' } : {})}
                          className="classic-receipt-sig-img"
                        />
                      ) : null}
                    </div>

                    {/* Signature line */}
                    <div
                      style={{
                        borderTop: `1px solid ${navy}`,
                        paddingTop: '4px',
                        margin: '0 6px'
                      }}
                    >
                      <div
                        className="heading-font"
                        style={{
                          fontSize: '10.5px',
                          fontWeight: '700',
                          color: maroon,
                          letterSpacing: '0.07em',
                          textTransform: 'uppercase'
                        }}
                      >
                        {sig.label}
                      </div>

                      {displayCfg.showSignatoryNames && sig.name && (
                        <div
                          style={{
                            fontSize: '10.5px',
                            fontWeight: '700',
                            color: navy,
                            marginTop: '1px',
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis'
                          }}
                        >
                          {sig.name}
                        </div>
                      )}

                      {!sig.isReceiver && displayCfg.showSignatoryNames && displayCfg.showMemberId && sig.memberId && (
                        <div style={{ fontSize: '9px', color: mutedInk }}>
                          ({sig.memberId})
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Subtle centre-aligned italic serif footer message (supports Malayalam & English) */}
            {showFooter && (
              <div
                className="ml-font"
                style={{
                  marginTop: '11px',
                  paddingTop: '6px',
                  borderTop: `0.75px dotted ${mutedInk}`,
                  textAlign: 'center',
                  fontSize: '10.5px',
                  lineHeight: 1.45,
                  color: mutedInk,
                  fontStyle: 'italic',
                  letterSpacing: '0.015em',
                  whiteSpace: 'pre-line'
                }}
              >
                {footerCfg.message}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
});

ClassicReceipt.displayName = 'ClassicReceipt';

export default ClassicReceipt;
