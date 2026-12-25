/**
 * Fully Customisable QR Code Poster Designer — Defaults, Templates, Readability Validator & Export Presets
 * Default template reproduces the sleek gradient Aurora poster style from the reference design.
 * Zero hardcoded agency names or automatic "PRIVATE DEMO" badges.
 */

export const QR_FONT_OPTIONS = [
  { value: "'Poppins', 'Noto Serif Malayalam', sans-serif", label: 'Poppins (Modern Clean)' },
  { value: "'Inter', 'Noto Serif Malayalam', sans-serif", label: 'Inter (Geometric)' },
  { value: "'Noto Serif Malayalam', 'Noto Serif', serif", label: 'Noto Serif Malayalam' },
  { value: "'Libre Baskerville', 'Noto Serif Malayalam', serif", label: 'Libre Baskerville (Classic)' },
  { value: "'EB Garamond', 'Noto Serif Malayalam', serif", label: 'EB Garamond (Editorial)' },
  { value: "'Manrope', 'Noto Serif Malayalam', sans-serif", label: 'Manrope (Rounded)' },
  { value: "'Plus Jakarta Sans', 'Noto Serif Malayalam', sans-serif", label: 'Plus Jakarta Sans' }
];

export const QR_DOT_STYLES = [
  { id: 'rounded', label: 'Rounded (Reference)' },
  { id: 'dots', label: 'Dots' },
  { id: 'classy', label: 'Classy' },
  { id: 'classy-rounded', label: 'Classy Rounded' },
  { id: 'extra-rounded', label: 'Extra Rounded' },
  { id: 'square', label: 'Square (Classic)' }
];

export const QR_CORNER_SQUARE_STYLES = [
  { id: 'extra-rounded', label: 'Extra Rounded' },
  { id: 'square', label: 'Square' },
  { id: 'dot', label: 'Circle Dot' }
];

export const QR_CORNER_DOT_STYLES = [
  { id: 'square', label: 'Square' },
  { id: 'dot', label: 'Circle Dot' }
];

export const BACKGROUND_PATTERNS = [
  { id: 'aurora-waves', label: 'Wave Ribbons & Sparkles (Ref)' },
  { id: 'subtle-dots', label: 'Subtle Dot Grid' },
  { id: 'diagonal-lines', label: 'Fine Diagonal Lines' },
  { id: 'concentric', label: 'Radial Rings' },
  { id: 'none', label: 'None (Clean)' }
];

export const EXPORT_PRESETS = [
  { id: 'instagram-post', label: 'Instagram Post / Reference (1080 × 1350)', width: 1080, height: 1350, type: 'poster' },
  { id: 'instagram-story', label: 'Instagram Story (1080 × 1920)', width: 1080, height: 1920, type: 'poster' },
  { id: 'a4-print', label: 'A4 Print Ready (2480 × 3508)', width: 2480, height: 3508, type: 'a4' },
  { id: '4k-poster', label: '4K Ultra HD (2160 × 2700)', width: 2160, height: 2700, type: 'poster' },
  { id: 'qr-only', label: 'QR Code Only (1200 × 1200)', width: 1200, height: 1200, type: 'qr' },
  { id: 'custom', label: 'Custom Resolution', width: 1200, height: 1500, type: 'poster' }
];

export const makeTextBlock = (id, overrides = {}) => ({
  id,
  label: overrides.label || 'Text',
  text: overrides.text || '',
  visible: overrides.visible !== undefined ? overrides.visible : true,
  placement: overrides.placement || 'top', // 'top' | 'bottom'
  fontFamily: overrides.fontFamily || "'Poppins', 'Noto Serif Malayalam', sans-serif",
  fontSize: overrides.fontSize || 18,
  color: overrides.color || '#FFFFFF',
  bold: overrides.bold !== undefined ? overrides.bold : false,
  italic: overrides.italic !== undefined ? overrides.italic : false,
  underline: overrides.underline !== undefined ? overrides.underline : false,
  uppercase: overrides.uppercase !== undefined ? overrides.uppercase : false,
  align: overrides.align || 'center',
  letterSpacing: overrides.letterSpacing !== undefined ? overrides.letterSpacing : 0,
  lineHeight: overrides.lineHeight !== undefined ? overrides.lineHeight : 1.25,
  isPill: !!overrides.isPill,
  offsetX: 0,
  offsetY: 0
});

/**
 * Built-in Professional Poster Templates
 */
export const QR_TEMPLATES = {
  'aurora-gradient': {
    name: 'Aurora Gradient (Reference)',
    background: {
      mode: 'gradient',
      solidColor: '#251783',
      gradientType: 'aurora', // deep indigo + teal glow + coral glow
      gradColor1: '#1E1B8B',
      gradColor2: '#2D1A8E',
      gradColor3: '#0D9488',
      gradColor4: '#E11D48',
      gradAngle: 135,
      imageUrl: '',
      imageOpacity: 0.45,
      pattern: 'aurora-waves',
      sparkles: true,
      borderColor: 'rgba(255,255,255,0.18)',
      borderWidth: 0,
      borderRadius: 0,
      paddingTop: 34,
      paddingBottom: 30,
      paddingX: 34
    },
    qr: {
      size: 360,
      cardBg: '#FFFFFF',
      cardRadius: 34,
      cardPadding: 26,
      cardShadow: true,
      cardBorderWidth: 0,
      cardBorderColor: '#E2E8F0',
      useGradient: true,
      fgColor: '#1E3A8A',
      gradColor1: '#0D6E6E',
      gradColor2: '#2B3A9E',
      gradColor3: '#B91C5C',
      gradAngle: 45,
      dotStyle: 'rounded',
      cornerSquareStyle: 'extra-rounded',
      cornerDotStyle: 'square',
      cornerColor: '#1E3A8A',
      useCornerGradient: true,
      errorCorrection: 'H',
      logoMode: 'org', // 'org' | 'custom' | 'none'
      customLogoUrl: '',
      logoSize: 0.24,
      logoMargin: 6,
      logoBgColor: '#FFFFFF',
      logoBorderColor: '#E2E8F0',
      logoBorderWidth: 2,
      logoRadius: 14
    },
    textColors: {
      header: '#FDE68A',
      orgName: '#FFFFFF',
      subheading: '#E0E7FF',
      statementTitle: '#FFFFFF',
      description: '#E2E8F0',
      scanInstruction: '#FFFFFF',
      footerText: '#CBD5E1',
      badge: '#FFFFFF'
    }
  },
  'midnight-gold': {
    name: 'Midnight Navy & Gold',
    background: {
      mode: 'gradient',
      solidColor: '#0F172A',
      gradientType: 'linear',
      gradColor1: '#0B1220',
      gradColor2: '#1E293B',
      gradColor3: '#0B1220',
      gradColor4: '#78350F',
      gradAngle: 145,
      imageUrl: '',
      imageOpacity: 0.4,
      pattern: 'concentric',
      sparkles: true,
      borderColor: '#D4AF37',
      borderWidth: 6,
      borderRadius: 16,
      paddingTop: 38,
      paddingBottom: 32,
      paddingX: 36
    },
    qr: {
      size: 350,
      cardBg: '#FFFDF7',
      cardRadius: 24,
      cardPadding: 26,
      cardShadow: true,
      cardBorderWidth: 3,
      cardBorderColor: '#D4AF37',
      useGradient: true,
      fgColor: '#0F172A',
      gradColor1: '#0F172A',
      gradColor2: '#1E3A8A',
      gradColor3: '#92400E',
      gradAngle: 45,
      dotStyle: 'classy-rounded',
      cornerSquareStyle: 'extra-rounded',
      cornerDotStyle: 'dot',
      cornerColor: '#92400E',
      useCornerGradient: true,
      errorCorrection: 'H',
      logoMode: 'org',
      customLogoUrl: '',
      logoSize: 0.24,
      logoMargin: 6,
      logoBgColor: '#FFFFFF',
      logoBorderColor: '#D4AF37',
      logoBorderWidth: 2,
      logoRadius: 12
    },
    textColors: {
      header: '#FCD34D',
      orgName: '#FFFFFF',
      subheading: '#FDE68A',
      statementTitle: '#FFFFFF',
      description: '#CBD5E1',
      scanInstruction: '#FDE68A',
      footerText: '#94A3B8',
      badge: '#FCD34D'
    }
  },
  'emerald-classic': {
    name: 'Emerald Heritage',
    background: {
      mode: 'gradient',
      solidColor: '#064E3B',
      gradientType: 'linear',
      gradColor1: '#064E3B',
      gradColor2: '#047857',
      gradColor3: '#065F46',
      gradColor4: '#0D9488',
      gradAngle: 135,
      imageUrl: '',
      imageOpacity: 0.35,
      pattern: 'diagonal-lines',
      sparkles: false,
      borderColor: 'rgba(255,255,255,0.28)',
      borderWidth: 3,
      borderRadius: 14,
      paddingTop: 36,
      paddingBottom: 30,
      paddingX: 34
    },
    qr: {
      size: 350,
      cardBg: '#FFFFFF',
      cardRadius: 28,
      cardPadding: 24,
      cardShadow: true,
      cardBorderWidth: 0,
      cardBorderColor: '#A7F3D0',
      useGradient: true,
      fgColor: '#065F46',
      gradColor1: '#064E3B',
      gradColor2: '#047857',
      gradColor3: '#0F766E',
      gradAngle: 45,
      dotStyle: 'rounded',
      cornerSquareStyle: 'extra-rounded',
      cornerDotStyle: 'square',
      cornerColor: '#064E3B',
      useCornerGradient: false,
      errorCorrection: 'H',
      logoMode: 'org',
      customLogoUrl: '',
      logoSize: 0.24,
      logoMargin: 6,
      logoBgColor: '#FFFFFF',
      logoBorderColor: '#D1FAE5',
      logoBorderWidth: 2,
      logoRadius: 12
    },
    textColors: {
      header: '#A7F3D0',
      orgName: '#FFFFFF',
      subheading: '#D1FAE5',
      statementTitle: '#FFFFFF',
      description: '#ECFDF5',
      scanInstruction: '#FFFFFF',
      footerText: '#A7F3D0',
      badge: '#FFFFFF'
    }
  },
  'clean-minimal': {
    name: 'Clean White Minimal',
    background: {
      mode: 'solid',
      solidColor: '#F8FAFC',
      gradientType: 'linear',
      gradColor1: '#FFFFFF',
      gradColor2: '#F1F5F9',
      gradColor3: '#E2E8F0',
      gradColor4: '#FFFFFF',
      gradAngle: 180,
      imageUrl: '',
      imageOpacity: 0.25,
      pattern: 'subtle-dots',
      sparkles: false,
      borderColor: '#1E3A8A',
      borderWidth: 6,
      borderRadius: 12,
      paddingTop: 36,
      paddingBottom: 30,
      paddingX: 34
    },
    qr: {
      size: 360,
      cardBg: '#FFFFFF',
      cardRadius: 22,
      cardPadding: 24,
      cardShadow: true,
      cardBorderWidth: 1,
      cardBorderColor: '#CBD5E1',
      useGradient: false,
      fgColor: '#0F172A',
      gradColor1: '#0F172A',
      gradColor2: '#1E3A8A',
      gradColor3: '#1E3A8A',
      gradAngle: 45,
      dotStyle: 'square',
      cornerSquareStyle: 'square',
      cornerDotStyle: 'square',
      cornerColor: '#1E3A8A',
      useCornerGradient: false,
      errorCorrection: 'H',
      logoMode: 'org',
      customLogoUrl: '',
      logoSize: 0.22,
      logoMargin: 6,
      logoBgColor: '#FFFFFF',
      logoBorderColor: '#CBD5E1',
      logoBorderWidth: 1,
      logoRadius: 10
    },
    textColors: {
      header: '#2563EB',
      orgName: '#0F172A',
      subheading: '#475569',
      statementTitle: '#1E3A8A',
      description: '#475569',
      scanInstruction: '#0F172A',
      footerText: '#64748B',
      badge: '#1E3A8A'
    }
  },
  'sunset-coral': {
    name: 'Sunset Festival',
    background: {
      mode: 'gradient',
      solidColor: '#881337',
      gradientType: 'linear',
      gradColor1: '#4C1D95',
      gradColor2: '#BE123C',
      gradColor3: '#EA580C',
      gradColor4: '#F59E0B',
      gradAngle: 145,
      imageUrl: '',
      imageOpacity: 0.35,
      pattern: 'aurora-waves',
      sparkles: true,
      borderColor: 'rgba(255,255,255,0.2)',
      borderWidth: 0,
      borderRadius: 0,
      paddingTop: 34,
      paddingBottom: 30,
      paddingX: 34
    },
    qr: {
      size: 360,
      cardBg: '#FFFFFF',
      cardRadius: 34,
      cardPadding: 26,
      cardShadow: true,
      cardBorderWidth: 0,
      cardBorderColor: '#FECDD3',
      useGradient: true,
      fgColor: '#7E22CE',
      gradColor1: '#4C1D95',
      gradColor2: '#BE123C',
      gradColor3: '#EA580C',
      gradAngle: 45,
      dotStyle: 'extra-rounded',
      cornerSquareStyle: 'extra-rounded',
      cornerDotStyle: 'dot',
      cornerColor: '#BE123C',
      useCornerGradient: true,
      errorCorrection: 'H',
      logoMode: 'org',
      customLogoUrl: '',
      logoSize: 0.24,
      logoMargin: 6,
      logoBgColor: '#FFFFFF',
      logoBorderColor: '#FECDD3',
      logoBorderWidth: 2,
      logoRadius: 14
    },
    textColors: {
      header: '#FEF08A',
      orgName: '#FFFFFF',
      subheading: '#FFE4E6',
      statementTitle: '#FFFFFF',
      description: '#FFF1F2',
      scanInstruction: '#FFFFFF',
      footerText: '#FFE4E6',
      badge: '#FFFFFF'
    }
  }
};

/**
 * Create a brand-new default design matching the reference Aurora poster,
 * seeded with the user's real organisation & statement data (NO hardcoded demo text!).
 */
export const createDefaultQrDesign = ({
  orgName = '',
  subheading = '',
  statementTitle = 'Income & Expense Statement',
  description = '',
  footerText = ''
} = {}) => {
  const tpl = QR_TEMPLATES['aurora-gradient'];
  return {
    templateId: 'aurora-gradient',
    background: { ...tpl.background },
    qr: { ...tpl.qr },
    blocks: [
      makeTextBlock('header', {
        label: 'Main Header',
        text: '',
        visible: true,
        placement: 'top',
        fontSize: 18,
        color: tpl.textColors.header,
        bold: true,
        uppercase: true,
        letterSpacing: 3.5,
        lineHeight: 1.2
      }),
      makeTextBlock('orgName', {
        label: 'Organisation Name',
        text: orgName || '',
        visible: true,
        placement: 'top',
        fontSize: 23,
        color: tpl.textColors.orgName,
        bold: true,
        uppercase: true,
        letterSpacing: 2.2,
        lineHeight: 1.2
      }),
      makeTextBlock('subheading', {
        label: 'Subheading',
        text: subheading || '',
        visible: true,
        placement: 'top',
        fontSize: 11.5,
        color: tpl.textColors.subheading,
        bold: true,
        uppercase: true,
        letterSpacing: 2.4,
        lineHeight: 1.3
      }),
      makeTextBlock('statementTitle', {
        label: 'Statement Title',
        text: statementTitle || 'Income & Expense Statement',
        visible: true,
        placement: 'top',
        fontSize: 26,
        color: tpl.textColors.statementTitle,
        bold: true,
        letterSpacing: 0,
        lineHeight: 1.2
      }),
      makeTextBlock('description', {
        label: 'Description',
        text: description || '',
        visible: !!description,
        placement: 'top',
        fontSize: 12.5,
        color: tpl.textColors.description,
        bold: false,
        lineHeight: 1.35
      }),
      makeTextBlock('scanInstruction', {
        label: 'Scan Instruction',
        text: 'Scan to view the statement',
        visible: true,
        placement: 'bottom',
        fontSize: 17,
        color: tpl.textColors.scanInstruction,
        bold: true,
        letterSpacing: 0.3,
        lineHeight: 1.3
      }),
      makeTextBlock('footerText', {
        label: 'Footer Text',
        text: footerText || '',
        visible: !!footerText,
        placement: 'bottom',
        fontSize: 11,
        color: tpl.textColors.footerText,
        bold: false,
        letterSpacing: 0.6,
        lineHeight: 1.3
      }),
      // Custom Badge — STRICTLY OFF by default (no "PRIVATE DEMO" auto-added!)
      makeTextBlock('badge', {
        label: 'Custom Badge',
        text: '',
        visible: false,
        placement: 'bottom',
        fontSize: 11,
        color: tpl.textColors.badge,
        bold: true,
        uppercase: true,
        letterSpacing: 2,
        isPill: true,
        lineHeight: 1.2
      })
    ]
  };
};

/**
 * Apply a built-in template's colors, background, and QR styling while keeping user's edited texts!
 */
export const applyTemplateToDesign = (currentDesign, templateId) => {
  const tpl = QR_TEMPLATES[templateId];
  if (!tpl) return currentDesign;
  return {
    ...currentDesign,
    templateId,
    background: {
      ...tpl.background,
      // Keep user's uploaded custom bg image only if template uses image mode
      imageUrl: currentDesign.background?.imageUrl || ''
    },
    qr: {
      ...tpl.qr,
      logoMode: currentDesign.qr?.logoMode || tpl.qr.logoMode,
      customLogoUrl: currentDesign.qr?.customLogoUrl || ''
    },
    blocks: (currentDesign.blocks || []).map((b) => ({
      ...b,
      color: tpl.textColors[b.id] || b.color
    }))
  };
};

// ── WCAG Contrast & QR Readability Validator ──────────────────────────────────
const hexToRgb = (hex) => {
  if (!hex || typeof hex !== 'string') return null;
  const clean = hex.replace('#', '').trim();
  if (clean.length === 3) {
    return [
      parseInt(clean[0] + clean[0], 16),
      parseInt(clean[1] + clean[1], 16),
      parseInt(clean[2] + clean[2], 16)
    ];
  }
  if (clean.length === 6) {
    return [
      parseInt(clean.slice(0, 2), 16),
      parseInt(clean.slice(2, 4), 16),
      parseInt(clean.slice(4, 6), 16)
    ];
  }
  return null;
};

const luminance = (rgb) => {
  if (!rgb) return 0;
  const vals = rgb.map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * vals[0] + 0.7152 * vals[1] + 0.0722 * vals[2];
};

const contrastRatio = (hex1, hex2) => {
  const l1 = luminance(hexToRgb(hex1));
  const l2 = luminance(hexToRgb(hex2));
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
};

/**
 * Validates that the QR design remains reliably scannable on real phone cameras.
 * Returns { score: 'good' | 'warn' | 'critical', minContrast, warnings: string[] }
 */
export const validateQrReadability = (design) => {
  const qr = design?.qr || {};
  const warnings = [];
  let score = 'good';

  const bg = qr.cardBg || '#FFFFFF';
  const fgSamples = qr.useGradient
    ? [qr.gradColor1 || '#0D6E6E', qr.gradColor2 || '#2B3A9E', qr.gradColor3 || '#B91C5C']
    : [qr.fgColor || '#0F172A'];

  const ratios = fgSamples.map((c) => contrastRatio(c, bg));
  const minContrast = Math.min(...ratios);

  if (minContrast < 2.2) {
    score = 'critical';
    warnings.push(`Very low QR contrast (${minContrast.toFixed(1)}:1). Cameras may fail to scan! Use darker QR dots or a lighter card background.`);
  } else if (minContrast < 3.5) {
    if (score !== 'critical') score = 'warn';
    warnings.push(`Moderate QR contrast (${minContrast.toFixed(1)}:1). Slightly darker QR colours improve low-light scanning.`);
  }

  if (qr.logoMode !== 'none' && (qr.logoSize || 0) > 0.34) {
    score = 'critical';
    warnings.push('Centre logo is too large (>34%). Shrink logo below 30% to protect QR data modules.');
  } else if (qr.logoMode !== 'none' && (qr.logoSize || 0) > 0.28) {
    if (score !== 'critical') score = 'warn';
    warnings.push('Centre logo is fairly large. Keep Error Correction at High (H).');
  }

  if (qr.logoMode !== 'none' && qr.errorCorrection !== 'H') {
    if (score !== 'critical') score = 'warn';
    warnings.push('High (H) error correction is strongly recommended whenever a centre logo is enabled.');
  }

  if ((qr.size || 300) < 180) {
    if (score !== 'critical') score = 'warn';
    warnings.push('QR size is quite small for print posters. Recommended ≥ 260px.');
  }

  return { score, minContrast, warnings };
};
