import { useState, useEffect, useRef, useCallback } from 'react';
import { Calculator as CalcIcon, X, Minus, Delete, RotateCcw } from 'lucide-react';

const formatNumber = (num) => {
  if (!Number.isFinite(num)) return null;
  // Eliminate IEEE-754 floating-point drift (e.g. 0.1 + 0.2 -> 0.3)
  const cleaned = Number(num.toPrecision(12));
  if (Object.is(cleaned, -0)) return '0';
  return String(cleaned);
};

/**
 * Safe, zero-eval expression evaluator supporting +, -, ×, ÷, decimals,
 * negative operands, left-to-right associativity, and standard operator precedence.
 */
const evaluateExpression = (expression) => {
  const normalized = String(expression || '')
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/−/g, '-')
    .trim();

  if (!normalized) return { ok: true, value: 0 };

  // Tokenize numbers (including unary leading minus) and binary operators
  const rawTokens = normalized.split(/\s+/).filter(Boolean);
  const tokens = [];

  for (let i = 0; i < rawTokens.length; i += 1) {
    const tok = rawTokens[i];
    if (['+', '-', '*', '/'].includes(tok)) {
      if (tokens.length === 0) return { ok: false, error: 'Error' };
      // If trailing/duplicate operator somehow appears, replace last operator
      if (['+', '-', '*', '/'].includes(tokens[tokens.length - 1])) {
        tokens[tokens.length - 1] = tok;
      } else {
        tokens.push(tok);
      }
    } else {
      const n = Number(tok);
      if (!Number.isFinite(n)) return { ok: false, error: 'Error' };
      tokens.push(n);
    }
  }

  // Drop trailing operator if user hits "=" immediately after an operator
  if (tokens.length > 0 && ['+', '-', '*', '/'].includes(tokens[tokens.length - 1])) {
    tokens.pop();
  }
  if (tokens.length === 0) return { ok: true, value: 0 };

  // Pass 1: Multiply & Divide (left-to-right)
  const pass1 = [tokens[0]];
  for (let i = 1; i < tokens.length; i += 2) {
    const op = tokens[i];
    const right = tokens[i + 1];
    if (op === '*' || op === '/') {
      const left = pass1.pop();
      if (op === '/' && right === 0) {
        return { ok: false, error: 'Cannot divide by 0' };
      }
      const res = op === '*' ? left * right : left / right;
      if (!Number.isFinite(res)) return { ok: false, error: 'Error' };
      pass1.push(res);
    } else {
      pass1.push(op, right);
    }
  }

  // Pass 2: Add & Subtract (left-to-right)
  let total = pass1[0];
  for (let i = 1; i < pass1.length; i += 2) {
    const op = pass1[i];
    const right = pass1[i + 1];
    total = op === '+' ? total + right : total - right;
  }

  const formatted = formatNumber(total);
  if (formatted === null) return { ok: false, error: 'Error' };
  return { ok: true, value: Number(formatted), formatted };
};

const isErrorDisplay = (val) => val === 'Error' || val === 'Cannot divide by 0';

const QuickCalculator = () => {
  const [isOpen, setIsOpen] = useState(false);
  const [display, setDisplay] = useState('0');
  const [equation, setEquation] = useState('');
  const [waitingForOperand, setWaitingForOperand] = useState(false);
  const [justEvaluated, setJustEvaluated] = useState(false);
  const [history, setHistory] = useState([]);
  const [showHistory, setShowHistory] = useState(false);

  // Dragging state
  const [position, setPosition] = useState({ x: 20, y: 80 });
  const [isDragging, setIsDragging] = useState(false);
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });
  const calculatorRef = useRef(null);

  const handleClear = useCallback(() => {
    setDisplay('0');
    setEquation('');
    setWaitingForOperand(false);
    setJustEvaluated(false);
  }, []);

  const handleNum = useCallback((num) => {
    if (isErrorDisplay(display)) {
      setEquation('');
      setJustEvaluated(false);
      setWaitingForOperand(false);
      setDisplay(num === '.' ? '0.' : num);
      return;
    }

    if (justEvaluated) {
      setEquation('');
      setJustEvaluated(false);
      setWaitingForOperand(false);
      setDisplay(num === '.' ? '0.' : num);
      return;
    }

    if (waitingForOperand) {
      setWaitingForOperand(false);
      setDisplay(num === '.' ? '0.' : num);
      return;
    }

    if (num === '.') {
      if (display.includes('.')) return;
      setDisplay(display + '.');
      return;
    }

    if (display === '0') {
      setDisplay(num);
    } else if (display === '-0') {
      setDisplay('-' + num);
    } else {
      setDisplay(display + num);
    }
  }, [display, justEvaluated, waitingForOperand]);

  const handleOp = useCallback((op) => {
    if (isErrorDisplay(display)) return;

    // Normalize display value (strip trailing dot e.g. "12." -> "12")
    const cleanDisplay = display.endsWith('.') ? display.slice(0, -1) : display;

    // Starting fresh or chaining from the previous "=" result
    if (justEvaluated) {
      setEquation(`${cleanDisplay} ${op} `);
      setDisplay(cleanDisplay);
      setWaitingForOperand(true);
      setJustEvaluated(false);
      return;
    }

    // Prevent duplicate operators: replace trailing operator instead of appending or wiping equation
    if (waitingForOperand && equation.trim() !== '') {
      const trimmed = equation.trim();
      const parts = trimmed.split(/\s+/);
      parts[parts.length - 1] = op;
      setEquation(parts.join(' ') + ' ');
      return;
    }

    // Preserve previous operands and pending operations for continuous chained calculations
    const nextEquation = equation + cleanDisplay + ' ' + op + ' ';
    setEquation(nextEquation);
    setWaitingForOperand(true);

    // Show live running preview result on the main readout (only if safe; final precedence preserved in equation)
    const preview = evaluateExpression(equation + cleanDisplay);
    if (preview.ok && preview.formatted !== undefined) {
      setDisplay(preview.formatted);
    } else {
      setDisplay(cleanDisplay);
    }
  }, [display, equation, justEvaluated, waitingForOperand]);

  const handleCalc = useCallback(() => {
    if (isErrorDisplay(display)) {
      handleClear();
      return;
    }

    if (justEvaluated || !equation.trim()) {
      return;
    }

    // If user presses "=" right after an operator, drop the trailing operator
    const fullExpr = waitingForOperand
      ? equation.trim().replace(/\s+[+\-×÷]\s*$/, '').replace(/\s+[+\-×÷]$/, '')
      : `${equation}${display.endsWith('.') ? display.slice(0, -1) : display}`.trim();

    const evalRes = evaluateExpression(fullExpr);
    if (!evalRes.ok) {
      setEquation(fullExpr);
      setDisplay(evalRes.error);
      setWaitingForOperand(false);
      setJustEvaluated(true);
      return;
    }

    const resultStr = evalRes.formatted ?? formatNumber(evalRes.value) ?? '0';
    setHistory((prev) => [...prev, { eq: fullExpr, res: resultStr }]);
    setEquation(`${fullExpr} =`);
    setDisplay(resultStr);
    setWaitingForOperand(false);
    setJustEvaluated(true);
  }, [display, equation, justEvaluated, waitingForOperand, handleClear]);

  const handleBackspace = useCallback(() => {
    if (isErrorDisplay(display) || justEvaluated) {
      handleClear();
      return;
    }
    if (waitingForOperand) return;
    if (display.length > 1) {
      const next = display.slice(0, -1);
      setDisplay(next === '-' ? '0' : next);
    } else {
      setDisplay('0');
    }
  }, [display, justEvaluated, waitingForOperand, handleClear]);

  const handleToggleSign = useCallback(() => {
    if (isErrorDisplay(display) || display === '0') return;
    if (justEvaluated) {
      setEquation('');
      setJustEvaluated(false);
    }
    setDisplay(display.startsWith('-') ? display.slice(1) : '-' + display);
  }, [display, justEvaluated]);

  const handlePercent = useCallback(() => {
    if (isErrorDisplay(display)) return;
    const currentVal = parseFloat(display);
    if (!Number.isFinite(currentVal)) return;

    // For + / - expressions (e.g. 200 + 10%), calculate % of the evaluated preceding base
    let percentVal = currentVal / 100;
    const trimmedEq = equation.trim();
    if (!waitingForOperand && !justEvaluated && trimmedEq) {
      const parts = trimmedEq.split(/\s+/);
      const lastOp = parts[parts.length - 1];
      if (lastOp === '+' || lastOp === '-') {
        const baseExpr = parts.slice(0, -1).join(' ');
        const baseRes = evaluateExpression(baseExpr);
        if (baseRes.ok && Number.isFinite(baseRes.value)) {
          percentVal = (baseRes.value * currentVal) / 100;
        }
      }
    }

    const formatted = formatNumber(percentVal);
    if (formatted !== null) {
      setDisplay(formatted);
      setWaitingForOperand(false);
      if (justEvaluated) {
        setEquation('');
        setJustEvaluated(false);
      }
    }
  }, [display, equation, waitingForOperand, justEvaluated]);

  // Keyboard Support & Close on Escape
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        if (showHistory) setShowHistory(false);
        else setIsOpen(false);
        return;
      }

      if (!isOpen || showHistory) return;

      const key = e.key;
      if (/^[0-9.]$/.test(key)) {
        handleNum(key);
      } else if (key === '+' || key === '-') {
        handleOp(key);
      } else if (key === '*' || key.toLowerCase() === 'x') {
        handleOp('×');
      } else if (key === '/') {
        e.preventDefault();
        handleOp('÷');
      } else if (key === '%') {
        handlePercent();
      } else if (key === 'Enter' || key === '=') {
        e.preventDefault();
        handleCalc();
      } else if (key === 'Backspace') {
        handleBackspace();
      } else if (key.toLowerCase() === 'c') {
        handleClear();
      }
    };

    if (isOpen) {
      window.addEventListener('keydown', handleKeyDown);
    }
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, showHistory, handleNum, handleOp, handleCalc, handleBackspace, handleClear, handlePercent]);

  // Drag handlers
  const handlePointerDown = (e) => {
    if (e.target.closest('button')) return;
    setIsDragging(true);
    setDragOffset({
      x: e.clientX - position.x,
      y: e.clientY - position.y
    });
    if (e.target.setPointerCapture) {
      e.target.setPointerCapture(e.pointerId);
    }
  };

  const handlePointerMove = (e) => {
    if (!isDragging) return;
    let newX = e.clientX - dragOffset.x;
    let newY = e.clientY - dragOffset.y;

    if (calculatorRef.current) {
      const rect = calculatorRef.current.getBoundingClientRect();
      newX = Math.max(0, Math.min(newX, window.innerWidth - rect.width));
      newY = Math.max(0, Math.min(newY, window.innerHeight - rect.height));
    }

    setPosition({ x: newX, y: newY });
  };

  const handlePointerUp = (e) => {
    setIsDragging(false);
    if (e.target.hasPointerCapture?.(e.pointerId)) {
      e.target.releasePointerCapture(e.pointerId);
    }
  };

  const expressionDisplay = justEvaluated
    ? equation
    : (waitingForOperand ? equation : (equation ? `${equation}${display}` : ''));

  return (
    <>
      {/* Toggle Button */}
      <button
        className="btn-icon"
        onClick={() => setIsOpen(!isOpen)}
        title="Quick Calculator"
        style={{
          background: isOpen ? 'rgba(255, 255, 255, 0.1)' : 'transparent',
          position: 'relative',
          zIndex: 1040
        }}
      >
        <CalcIcon size={17} />
      </button>

      {/* Calculator Window */}
      <div
        ref={calculatorRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        style={{
          display: isOpen ? 'flex' : 'none',
          position: 'fixed',
          top: position.y,
          left: position.x,
          width: '280px',
          maxWidth: 'calc(100vw - 20px)',
          background: 'rgba(30, 30, 30, 0.95)',
          border: '1px solid rgba(255, 255, 255, 0.15)',
          borderRadius: '24px',
          boxShadow: '0 20px 40px rgba(0, 0, 0, 0.3), inset 0 1px 0 rgba(255, 255, 255, 0.15)',
          padding: '1.2rem',
          zIndex: 1050,
          flexDirection: 'column',
          gap: '1rem',
          backdropFilter: 'blur(16px)',
          WebkitBackdropFilter: 'blur(16px)',
          touchAction: 'none',
          cursor: isDragging ? 'grabbing' : 'grab'
        }}
      >
        {/* Header Controls */}
        <div className="calc-controls" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'default' }}>
          <button onClick={() => setShowHistory(!showHistory)} style={{ background: 'transparent', border: 'none', padding: '0.4rem', color: showHistory ? '#fff' : 'rgba(255,255,255,0.6)', cursor: 'pointer', display: 'flex' }} title="History">
            <RotateCcw size={18} />
          </button>
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            <button onClick={() => setIsOpen(false)} style={{ background: 'transparent', border: 'none', padding: '0.4rem', color: 'rgba(255,255,255,0.6)', cursor: 'pointer', display: 'flex' }} title="Minimize">
              <Minus size={18} />
            </button>
            <button onClick={() => setIsOpen(false)} style={{ background: 'transparent', border: 'none', padding: '0.4rem', color: 'rgba(255,255,255,0.6)', cursor: 'pointer', display: 'flex' }} title="Close">
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Display */}
        <div style={{
          padding: '0.5rem 0.5rem',
          textAlign: 'right',
          minHeight: '80px',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'flex-end',
          cursor: 'default'
        }}>
          <div style={{
            fontSize: '0.92rem',
            color: 'rgba(255, 255, 255, 0.6)',
            minHeight: '24px',
            letterSpacing: '0.5px',
            overflowX: 'auto',
            whiteSpace: 'nowrap',
            scrollbarWidth: 'none'
          }}>
            {expressionDisplay}
          </div>
          <div style={{
            fontSize: isErrorDisplay(display) ? '1.35rem' : display.length > 15 ? '1.2rem' : display.length > 11 ? '1.6rem' : display.length > 8 ? '2.1rem' : '3rem',
            fontWeight: '400',
            color: isErrorDisplay(display) ? '#ff6b6b' : '#fff',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
            lineHeight: '1.15'
          }}>
            {display}
          </div>
        </div>

        {/* Keypad or History */}
        {showHistory ? (
          <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '0.5rem', minHeight: '320px', paddingRight: '4px' }}>
            {history.length === 0 ? (
              <div style={{ color: 'rgba(255,255,255,0.5)', textAlign: 'center', marginTop: '2rem' }}>No history yet</div>
            ) : (
              history.map((item, i) => (
                <div
                  key={i}
                  style={{ textAlign: 'right', padding: '0.5rem', background: 'rgba(255,255,255,0.05)', borderRadius: '8px', cursor: 'pointer', transition: 'background 0.2s' }}
                  onClick={() => {
                    setDisplay(String(item.res));
                    setShowHistory(false);
                    setEquation('');
                    setWaitingForOperand(false);
                    setJustEvaluated(false);
                  }}
                  onMouseOver={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,0.1)'; }}
                  onMouseOut={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,0.05)'; }}
                >
                  <div style={{ fontSize: '0.8rem', color: 'rgba(255,255,255,0.5)' }}>{item.eq}</div>
                  <div style={{ fontSize: '1.2rem', color: '#fff' }}>= {item.res}</div>
                </div>
              ))
            )}
            {history.length > 0 && (
              <button onClick={() => setHistory([])} style={{ marginTop: 'auto', background: 'rgba(239, 68, 68, 0.15)', color: '#ff4444', border: '1px solid rgba(239, 68, 68, 0.3)', padding: '0.75rem', borderRadius: '12px', cursor: 'pointer', fontWeight: '500' }}>Clear History</button>
            )}
          </div>
        ) : (
          <div className="calc-btn" style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(4, 1fr)',
            gap: '10px',
            cursor: 'default'
          }}>
            {/* Row 1 */}
            <CalcBtn icon={<Delete size={20} />} onClick={handleBackspace} type="secondary" />
            <CalcBtn val="AC" onClick={handleClear} type="secondary" />
            <CalcBtn val="%" onClick={handlePercent} type="secondary" />
            <CalcBtn val="÷" onClick={() => handleOp('÷')} type="operator" />

            {/* Row 2 */}
            <CalcBtn val="7" onClick={() => handleNum('7')} />
            <CalcBtn val="8" onClick={() => handleNum('8')} />
            <CalcBtn val="9" onClick={() => handleNum('9')} />
            <CalcBtn val="×" onClick={() => handleOp('×')} type="operator" />

            {/* Row 3 */}
            <CalcBtn val="4" onClick={() => handleNum('4')} />
            <CalcBtn val="5" onClick={() => handleNum('5')} />
            <CalcBtn val="6" onClick={() => handleNum('6')} />
            <CalcBtn val="-" onClick={() => handleOp('-')} type="operator" />

            {/* Row 4 */}
            <CalcBtn val="1" onClick={() => handleNum('1')} />
            <CalcBtn val="2" onClick={() => handleNum('2')} />
            <CalcBtn val="3" onClick={() => handleNum('3')} />
            <CalcBtn val="+" onClick={() => handleOp('+')} type="operator" />

            {/* Row 5 */}
            <CalcBtn val="+/-" onClick={handleToggleSign} type="number" />
            <CalcBtn val="0" onClick={() => handleNum('0')} />
            <CalcBtn val="." onClick={() => handleNum('.')} />
            <CalcBtn val="=" onClick={handleCalc} type="operator" />
          </div>
        )}
      </div>
    </>
  );
};

const CalcBtn = ({ val, icon, onClick, type = 'number' }) => {
  let bg = 'rgba(255, 255, 255, 0.15)';
  const color = '#fff';

  if (type === 'operator') {
    bg = '#ff9f0a';
  } else if (type === 'secondary') {
    bg = 'rgba(255, 255, 255, 0.3)';
  }

  return (
    <button
      onClick={onClick}
      style={{
        width: '100%',
        aspectRatio: '1/1',
        borderRadius: '50%',
        background: bg,
        color,
        border: 'none',
        fontWeight: type === 'operator' ? '600' : '400',
        fontSize: '1.4rem',
        cursor: 'pointer',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        transition: 'all 0.1s ease',
        userSelect: 'none'
      }}
      onPointerDown={(e) => {
        e.currentTarget.style.filter = 'brightness(1.3)';
      }}
      onPointerUp={(e) => {
        e.currentTarget.style.filter = 'none';
      }}
      onPointerLeave={(e) => {
        e.currentTarget.style.filter = 'none';
      }}
    >
      {icon || val}
    </button>
  );
};

export default QuickCalculator;
