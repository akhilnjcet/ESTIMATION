import { useEffect, useRef, forwardRef, useImperativeHandle, useMemo } from 'react';
import QRCodeStyling from 'qr-code-styling';
import { resolveAssetUrl } from '../utils/receiptHelpers';

const SparkleStar = ({ style, size = 16, color = '#FDE68A' }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" style={{ position: 'absolute', pointerEvents: 'none', ...style }}>
    <path
      d="M12 1C12.8 7.6 16.4 11.2 23 12C16.4 12.8 12.8 16.4 12 23C11.2 16.4 7.6 12.8 1 12C7.6 11.2 11.2 7.6 12 1Z"
      fill={color}
      fillOpacity="0.92"
    />
  </svg>
);

const WaveRibbonsSvg = () => (
  <svg
    viewBox="0 0 540 675"
    preserveAspectRatio="none"
    style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none', opacity: 0.28 }}
  >
    {Array.from({ length: 16 }).map((_, i) => {
      const shift = i * 6.5;
      return (
        <path
          key={`tr-${i}`}
          d={`M ${340 + shift * 0.6} -20 C ${380 + shift} ${120 - shift * 0.2}, ${430 + shift * 0.3} ${240 + shift * 0.4}, 580 ${290 + shift * 0.7}`}
          fill="none"
          stroke="#FFFFFF"
          strokeWidth="1"
          strokeOpacity={0.7 - i * 0.03}
        />
      );
    })}
    {Array.from({ length: 16 }).map((_, i) => {
      const shift = i * 6.5;
      return (
        <path
          key={`bl-${i}`}
          d={`M -30 ${380 - shift * 0.6} C ${90 + shift * 0.3} ${440 + shift * 0.2}, ${150 + shift * 0.8} ${560 + shift * 0.1}, ${230 + shift * 0.5} 710`}
          fill="none"
          stroke="#FFFFFF"
          strokeWidth="1"
          strokeOpacity={0.7 - i * 0.03}
        />
      );
    })}
  </svg>
);

const PatternOverlay = ({ pattern }) => {
  if (!pattern || pattern === 'none') return null;
  if (pattern === 'aurora-waves') return <WaveRibbonsSvg />;
  if (pattern === 'subtle-dots') {
    return (
      <div
        style={{
          position: 'absolute',
          inset: 0,
          pointerEvents: 'none',
          backgroundImage: 'radial-gradient(rgba(255,255,255,0.22) 1.2px, transparent 1.2px)',
          backgroundSize: '18px 18px',
          opacity: 0.45
        }}
      />
    );
  }
  if (pattern === 'diagonal-lines') {
    return (
      <div
        style={{
          position: 'absolute',
          inset: 0,
          pointerEvents: 'none',
          backgroundImage: 'repeating-linear-gradient(135deg, rgba(255,255,255,0.08) 0px, rgba(255,255,255,0.08) 1px, transparent 1px, transparent 14px)',
          opacity: 0.7
        }}
      />
    );
  }
  if (pattern === 'concentric') {
    return (
      <div
        style={{
          position: 'absolute',
          inset: 0,
          pointerEvents: 'none',
          backgroundImage: 'repeating-radial-gradient(circle at 50% 55%, rgba(255,255,255,0.07) 0px, rgba(255,255,255,0.07) 1.5px, transparent 1.5px, transparent 28px)',
          opacity: 0.7
        }}
      />
    );
  }
  return null;
};

/**
 * Pixel-accurate Reference-Style QR Poster Canvas
 * Uses `qr-code-styling` for true rounded dots, extra-rounded corner eyes, multi-stop gradients,
 * high error correction ('H'), and crisp centered logo.
 */
const QrPosterCanvas = forwardRef(({
  value = 'https://example.com',
  design,
  orgLogo = '',
  width = 540,
  height = 675,
  interactiveDrag = false,
  selectedBlockId = null,
  onSelectBlock = null,
  onMoveBlock = null
}, ref) => {
  const posterRef = useRef(null);
  const qrMountRef = useRef(null);
  const qrInstanceRef = useRef(null);
  const dragStateRef = useRef(null);

  const bg = useMemo(() => design?.background || {}, [design]);
  const qr = useMemo(() => design?.qr || {}, [design]);
  const blocks = useMemo(() => (Array.isArray(design?.blocks) ? design.blocks : []), [design]);

  const effectiveLogo = useMemo(() => {
    if (qr.logoMode === 'none') return '';
    if (qr.logoMode === 'custom') return resolveAssetUrl(qr.customLogoUrl || '');
    return resolveAssetUrl(orgLogo || '');
  }, [qr.logoMode, qr.customLogoUrl, orgLogo]);

  // Scale QR pixel size cleanly relative to poster width (540px logical base)
  const scaleFactor = width / 540;
  const renderedQrSize = Math.round((qr.size || 355) * scaleFactor);

  // Build `qr-code-styling` options
  const buildQrOptions = (overrideSize = renderedQrSize) => {
    const gradRotation = ((Number(qr.gradAngle) || 45) * Math.PI) / 180;
    const dotGradient = qr.useGradient
      ? {
          type: 'linear',
          rotation: gradRotation,
          colorStops: [
            { offset: 0, color: qr.gradColor1 || '#0D6E6E' },
            { offset: 0.48, color: qr.gradColor2 || '#2B3A9E' },
            { offset: 1, color: qr.gradColor3 || '#B91C5C' }
          ]
        }
      : undefined;

    const cornerSquareOptions = {
      type: qr.cornerSquareStyle || 'extra-rounded',
      ...(qr.useCornerGradient && dotGradient
        ? { gradient: dotGradient }
        : { color: qr.cornerColor || qr.fgColor || '#1E3A8A' })
    };

    const cornerDotOptions = {
      type: qr.cornerDotStyle || 'square',
      ...(qr.useCornerGradient && dotGradient
        ? { gradient: dotGradient }
        : { color: qr.cornerColor || qr.fgColor || '#1E3A8A' })
    };

    return {
      width: overrideSize,
      height: overrideSize,
      type: 'svg',
      data: value || 'https://example.com',
      margin: 4,
      qrOptions: {
        errorCorrectionLevel: qr.errorCorrection || 'H'
      },
      dotsOptions: {
        type: qr.dotStyle || 'rounded',
        ...(dotGradient ? { gradient: dotGradient } : { color: qr.fgColor || '#0F172A' })
      },
      cornersSquareOptions: cornerSquareOptions,
      cornersDotOptions: cornerDotOptions,
      backgroundOptions: {
        color: qr.cardBg || '#FFFFFF'
      },
      ...(effectiveLogo
        ? {
            image: effectiveLogo,
            imageOptions: {
              crossOrigin: effectiveLogo.startsWith('data:') ? undefined : 'anonymous',
              margin: Number(qr.logoMargin) >= 0 ? Number(qr.logoMargin) : 6,
              imageSize: Math.min(0.4, Math.max(0.12, Number(qr.logoSize) || 0.24)),
              hideBackgroundDots: true
            }
          }
        : { image: undefined })
    };
  };

  useEffect(() => {
    const mount = qrMountRef.current;
    if (!mount) return;
    const opts = buildQrOptions(renderedQrSize);
    if (!qrInstanceRef.current) {
      qrInstanceRef.current = new QRCodeStyling(opts);
      mount.innerHTML = '';
      qrInstanceRef.current.append(mount);
    } else {
      qrInstanceRef.current.update(opts);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    value,
    renderedQrSize,
    qr.dotStyle,
    qr.cornerSquareStyle,
    qr.cornerDotStyle,
    qr.useGradient,
    qr.fgColor,
    qr.gradColor1,
    qr.gradColor2,
    qr.gradColor3,
    qr.gradAngle,
    qr.cornerColor,
    qr.useCornerGradient,
    qr.cardBg,
    qr.errorCorrection,
    qr.logoSize,
    qr.logoMargin,
    effectiveLogo
  ]);

  useImperativeHandle(ref, () => ({
    getPosterElement: () => posterRef.current,
    getQrInstance: () => qrInstanceRef.current,
    createHighResQrInstance: (sizePx = 1200) => new QRCodeStyling(buildQrOptions(sizePx))
  }));

  // Compute CSS background matching reference Aurora style seamlessly
  const computedBackground = useMemo(() => {
    if (bg.mode === 'solid') return bg.solidColor || '#251783';
    if (bg.mode === 'gradient') {
      if (bg.gradientType === 'aurora') {
        const c1 = bg.gradColor1 || '#1E1B8B';
        const c2 = bg.gradColor2 || '#2D1A8E';
        const c3 = bg.gradColor3 || '#0D9488';
        const c4 = bg.gradColor4 || '#E11D48';
        return [
          `radial-gradient(circle at 8% 92%, ${c3} 0%, transparent 46%)`,
          `radial-gradient(circle at 92% 10%, ${c4} 0%, transparent 44%)`,
          `radial-gradient(circle at 85% 92%, ${c2} 0%, transparent 50%)`,
          `linear-gradient(${bg.gradAngle || 135}deg, ${c1} 0%, ${c2} 55%, #1E1B7A 100%)`
        ].join(', ');
      }
      return `linear-gradient(${bg.gradAngle || 135}deg, ${bg.gradColor1 || '#1E1B8B'} 0%, ${bg.gradColor2 || '#2D1A8E'} 45%, ${bg.gradColor3 || '#0D9488'} 100%)`;
    }
    return bg.solidColor || '#1E1B8B';
  }, [bg]);

  const bgImageUrl = bg.mode === 'image' ? resolveAssetUrl(bg.imageUrl || '') : '';

  const startDrag = (e, block) => {
    if (!interactiveDrag || !onMoveBlock) return;
    e.stopPropagation();
    if (onSelectBlock) onSelectBlock(block.id);
    const pt = e.touches ? e.touches[0] : e;
    dragStateRef.current = {
      id: block.id,
      startX: pt.clientX,
      startY: pt.clientY,
      origX: Number(block.offsetX) || 0,
      origY: Number(block.offsetY) || 0
    };

    const handleMove = (ev) => {
      if (!dragStateRef.current) return;
      const p = ev.touches ? ev.touches[0] : ev;
      const dx = (p.clientX - dragStateRef.current.startX) / scaleFactor;
      const dy = (p.clientY - dragStateRef.current.startY) / scaleFactor;
      onMoveBlock(
        dragStateRef.current.id,
        Math.round(dragStateRef.current.origX + dx),
        Math.round(dragStateRef.current.origY + dy)
      );
    };
    const handleUp = () => {
      dragStateRef.current = null;
      window.removeEventListener('mousemove', handleMove);
      window.removeEventListener('mouseup', handleUp);
      window.removeEventListener('touchmove', handleMove);
      window.removeEventListener('touchend', handleUp);
    };
    window.addEventListener('mousemove', handleMove);
    window.addEventListener('mouseup', handleUp);
    window.addEventListener('touchmove', handleMove, { passive: true });
    window.addEventListener('touchend', handleUp);
  };

  const renderBlock = (b) => {
    if (!b.visible || !String(b.text || '').trim()) return null;
    const isSelected = interactiveDrag && selectedBlockId === b.id;
    const textStyle = {
      fontFamily: b.fontFamily || "'Poppins', 'Noto Serif Malayalam', sans-serif",
      fontSize: `${(Number(b.fontSize) || 16) * scaleFactor}px`,
      color: b.color || '#FFFFFF',
      fontWeight: b.bold ? 800 : 500,
      fontStyle: b.italic ? 'italic' : 'normal',
      textDecoration: b.underline ? 'underline' : 'none',
      textTransform: b.uppercase ? 'uppercase' : 'none',
      textAlign: b.align || 'center',
      letterSpacing: `${(Number(b.letterSpacing) || 0) * scaleFactor}px`,
      lineHeight: Number(b.lineHeight) || 1.25,
      transform: `translate(${(Number(b.offsetX) || 0) * scaleFactor}px, ${(Number(b.offsetY) || 0) * scaleFactor}px)`,
      cursor: interactiveDrag ? 'move' : 'default',
      userSelect: 'none',
      position: 'relative',
      zIndex: 5,
      width: b.isPill ? 'auto' : '100%',
      display: b.isPill ? 'inline-block' : 'block',
      margin: b.isPill ? `${4 * scaleFactor}px auto 0` : '0',
      padding: b.isPill ? `${5 * scaleFactor}px ${18 * scaleFactor}px` : `${1 * scaleFactor}px 0`,
      borderRadius: b.isPill ? '999px' : '4px',
      border: b.isPill
        ? `${1.2 * scaleFactor}px solid rgba(255,255,255,0.45)`
        : (isSelected ? '1.5px dashed rgba(253,230,138,0.9)' : '1.5px dashed transparent'),
      background: b.isPill ? 'rgba(255,255,255,0.08)' : 'transparent',
      wordBreak: 'break-word'
    };

    return (
      <div
        key={b.id}
        style={{ width: '100%', textAlign: b.align || 'center' }}
        onMouseDown={(e) => startDrag(e, b)}
        onTouchStart={(e) => startDrag(e, b)}
        onClick={(e) => {
          if (interactiveDrag && onSelectBlock) {
            e.stopPropagation();
            onSelectBlock(b.id);
          }
        }}
      >
        <div style={textStyle}>{b.text}</div>
      </div>
    );
  };

  const topBlocks = blocks.filter((b) => b.placement !== 'bottom');
  const bottomBlocks = blocks.filter((b) => b.placement === 'bottom');

  return (
    <div
      ref={posterRef}
      style={{
        width: `${width}px`,
        height: `${height}px`,
        background: computedBackground,
        position: 'relative',
        overflow: 'hidden',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        alignItems: 'center',
        padding: `${(bg.paddingTop ?? 34) * scaleFactor}px ${(bg.paddingX ?? 34) * scaleFactor}px ${(bg.paddingBottom ?? 30) * scaleFactor}px`,
        border: (Number(bg.borderWidth) || 0) > 0
          ? `${(Number(bg.borderWidth) || 0) * scaleFactor}px solid ${bg.borderColor || '#FFFFFF'}`
          : 'none',
        borderRadius: `${(Number(bg.borderRadius) || 0) * scaleFactor}px`,
        boxSizing: 'border-box'
      }}
    >
      {/* Optional custom uploaded background image */}
      {bgImageUrl && (
        <img
          src={bgImageUrl}
          alt=""
          {...(!bgImageUrl.startsWith('data:') ? { crossOrigin: 'anonymous' } : {})}
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            opacity: bg.imageOpacity !== undefined ? Number(bg.imageOpacity) : 0.45,
            pointerEvents: 'none'
          }}
        />
      )}

      {/* Decorative wave ribbons / patterns */}
      <PatternOverlay pattern={bg.pattern || 'aurora-waves'} />

      {/* 4 subtle sparkle stars matching reference */}
      {bg.sparkles !== false && (
        <>
          <SparkleStar size={14 * scaleFactor} style={{ top: '10%', left: '8%' }} />
          <SparkleStar size={14 * scaleFactor} style={{ top: '10%', right: '8%' }} />
          <SparkleStar size={14 * scaleFactor} style={{ bottom: '10%', left: '8%' }} />
          <SparkleStar size={14 * scaleFactor} style={{ bottom: '10%', right: '8%' }} />
        </>
      )}

      {/* Top Text Stack */}
      <div style={{ width: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: `${4 * scaleFactor}px`, zIndex: 4 }}>
        {topBlocks.map(renderBlock)}
      </div>

      {/* Central Crisp White Rounded QR Card */}
      <div
        style={{
          background: qr.cardBg || '#FFFFFF',
          borderRadius: `${(qr.cardRadius ?? 34) * scaleFactor}px`,
          padding: `${(qr.cardPadding ?? 24) * scaleFactor}px`,
          boxShadow: qr.cardShadow !== false ? `0 ${18 * scaleFactor}px ${44 * scaleFactor}px rgba(10, 12, 40, 0.34)` : 'none',
          border: (Number(qr.cardBorderWidth) || 0) > 0
            ? `${(Number(qr.cardBorderWidth) || 0) * scaleFactor}px solid ${qr.cardBorderColor || '#CBD5E1'}`
            : 'none',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          position: 'relative',
          zIndex: 4,
          maxWidth: '100%'
        }}
      >
        <div
          ref={qrMountRef}
          style={{
            width: `${renderedQrSize}px`,
            height: `${renderedQrSize}px`,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center'
          }}
        />
        {/* Styled logo badge border overlay so centre logo looks framed exactly like reference */}
        {effectiveLogo && (
          <div
            style={{
              position: 'absolute',
              top: '50%',
              left: '50%',
              transform: 'translate(-50%, -50%)',
              width: `${renderedQrSize * (Math.min(0.4, Math.max(0.12, Number(qr.logoSize) || 0.24)) + 0.03)}px`,
              height: `${renderedQrSize * (Math.min(0.4, Math.max(0.12, Number(qr.logoSize) || 0.24)) + 0.03)}px`,
              borderRadius: `${(qr.logoRadius ?? 14) * scaleFactor}px`,
              border: `${(Number(qr.logoBorderWidth) || 0) * scaleFactor}px solid ${qr.logoBorderColor || '#E2E8F0'}`,
              background: qr.logoBgColor || '#FFFFFF',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: `${5 * scaleFactor}px`,
              boxShadow: `0 ${4 * scaleFactor}px ${12 * scaleFactor}px rgba(0,0,0,0.08)`,
              pointerEvents: 'none'
            }}
          >
            <img
              src={effectiveLogo}
              alt="QR Logo"
              {...(!effectiveLogo.startsWith('data:') ? { crossOrigin: 'anonymous' } : {})}
              style={{ width: '100%', height: '100%', objectFit: 'contain', borderRadius: `${Math.max(0, (qr.logoRadius ?? 14) - 4) * scaleFactor}px` }}
            />
          </div>
        )}
      </div>

      {/* Bottom Text Stack */}
      <div style={{ width: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: `${6 * scaleFactor}px`, zIndex: 4 }}>
        {bottomBlocks.map(renderBlock)}
      </div>
    </div>
  );
});

QrPosterCanvas.displayName = 'QrPosterCanvas';

export default QrPosterCanvas;
