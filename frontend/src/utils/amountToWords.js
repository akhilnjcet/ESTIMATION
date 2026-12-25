/**
 * Indian Currency Formatting & Number-to-Words Utilities
 * Supports Ones, Tens, Hundreds, Thousands, Lakhs, Crores, Arab, and Paise.
 * Includes English and Malayalam output helpers.
 */

const ONES_EN = [
  '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
  'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen',
  'Seventeen', 'Eighteen', 'Nineteen'
];

const TENS_EN = [
  '', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'
];

const twoDigitsToEn = (num) => {
  if (num === 0) return '';
  if (num < 20) return ONES_EN[num];
  const tens = Math.floor(num / 10);
  const ones = num % 10;
  return ones > 0 ? `${TENS_EN[tens]} ${ONES_EN[ones]}` : TENS_EN[tens];
};

const threeDigitsToEn = (num, includeAnd = false) => {
  const hundreds = Math.floor(num / 100);
  const rest = num % 100;
  const parts = [];
  if (hundreds > 0) parts.push(`${ONES_EN[hundreds]} Hundred`);
  if (rest > 0) {
    if (hundreds > 0 || includeAnd) parts.push(`and ${twoDigitsToEn(rest)}`);
    else parts.push(twoDigitsToEn(rest));
  }
  return parts.join(' ');
};

/**
 * Format number in Indian currency style with 2 decimals
 * e.g. 12550 -> "12,550.00", 1250000 -> "12,50,000.00"
 */
export const formatINR = (amount, decimals = 2) => {
  const num = Number(amount);
  if (!isFinite(num)) return decimals > 0 ? `0.${'0'.repeat(decimals)}` : '0';
  return num.toLocaleString('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals
  });
};

/**
 * Convert an integer into Indian system words (supports Crores, Lakhs, Thousands, Hundreds)
 */
export const integerToIndianWordsEn = (n) => {
  const num = Math.floor(Math.abs(Number(n) || 0));
  if (num === 0) return 'Zero';

  const crore = Math.floor(num / 10000000);
  const lakh = Math.floor((num % 10000000) / 100000);
  const thousand = Math.floor((num % 100000) / 1000);
  const remainder = num % 1000;

  const parts = [];
  if (crore > 0) {
    const croreWords = crore >= 100 ? integerToIndianWordsEn(crore) : twoDigitsToEn(crore);
    parts.push(`${croreWords} Crore`);
  }
  if (lakh > 0) parts.push(`${twoDigitsToEn(lakh)} Lakh`);
  if (thousand > 0) parts.push(`${twoDigitsToEn(thousand)} Thousand`);

  if (remainder > 0) {
    const hasHigher = parts.length > 0;
    const includeAnd = hasHigher && remainder < 100;
    parts.push(threeDigitsToEn(remainder, includeAnd));
  }

  return parts.join(' ').replace(/\s+/g, ' ').trim();
};

/**
 * Convert amount to Indian currency words.
 * Example: 12550 -> "Rupees Twelve Thousand Five Hundred and Fifty Only."
 * Example: 12550.50 -> "Rupees Twelve Thousand Five Hundred and Fifty and Paise Fifty Only."
 */
export const numberToIndianWords = (amount) => {
  const raw = Number(amount);
  if (!isFinite(raw) || raw < 0) return 'Rupees Zero Only.';

  const rounded = Math.round(raw * 100) / 100;
  const rupees = Math.floor(rounded);
  const paise = Math.round((rounded - rupees) * 100);

  const rupeeText = integerToIndianWordsEn(rupees);
  if (paise > 0) {
    const paiseText = twoDigitsToEn(paise);
    return `Rupees ${rupeeText} and Paise ${paiseText} Only.`;
  }
  return `Rupees ${rupeeText} Only.`;
};

/**
 * Malayalam number words (clean Indian system for Malayalam & Bilingual receipts)
 */
const ONES_ML = [
  '', 'ഒന്ന്', 'രണ്ട്', 'മൂന്ന്', 'നാല്', 'അഞ്ച്', 'ആറ്', 'ഏഴ്', 'എട്ട്', 'ഒൻപത്',
  'പത്ത്', 'പതിനൊന്ന്', 'പന്ത്രണ്ട്', 'പതിമൂന്ന്', 'പതിനാല്', 'പതിനഞ്ച്', 'പതിനാറ്',
  'പതിനേഴ്', 'പതിനെട്ട്', 'പത്തൊൻപത്'
];

const TENS_ML = [
  '', '', 'ഇരുപത്', 'മുപ്പത്', 'നാൽപ്പത്', 'അൻപത്', 'അറുപത്', 'എഴുപത്', 'എൺപത്', 'തൊണ്ണൂറ്'
];

const TENS_ML_PREFIX = [
  '', '', 'ഇരുപത്തി', 'മുപ്പത്തി', 'നാൽപ്പത്തി', 'അൻപത്തി', 'അറുപത്തി', 'എഴുപത്തി', 'എൺപത്തി', 'തൊണ്ണൂറ്റി'
];

const twoDigitsToMl = (num) => {
  if (num === 0) return '';
  if (num < 20) return ONES_ML[num];
  const t = Math.floor(num / 10);
  const o = num % 10;
  return o > 0 ? `${TENS_ML_PREFIX[t]}${ONES_ML[o]}` : TENS_ML[t];
};

const integerToIndianWordsMl = (n) => {
  const num = Math.floor(Math.abs(Number(n) || 0));
  if (num === 0) return 'പൂജ്യം';

  const crore = Math.floor(num / 10000000);
  const lakh = Math.floor((num % 10000000) / 100000);
  const thousand = Math.floor((num % 100000) / 1000);
  const hundred = Math.floor((num % 1000) / 100);
  const rest = num % 100;

  const parts = [];
  if (crore > 0) parts.push(`${twoDigitsToMl(crore)} കോടി`);
  if (lakh > 0) parts.push(`${twoDigitsToMl(lakh)} ലക്ഷം`);
  if (thousand > 0) parts.push(`${twoDigitsToMl(thousand)} ആയിരം`);
  if (hundred > 0) {
    const hundredsMap = ['', 'നൂറ്', 'ഇരുന്നൂറ്', 'മുന്നൂറ്', 'നാനൂറ്', 'അഞ്ഞൂറ്', 'അറുനൂറ്', 'എഴുനൂറ്', 'എണ്ണൂറ്', 'തൊള്ളായിരം'];
    parts.push(hundredsMap[hundred] || `${ONES_ML[hundred]} നൂറ്`);
  }
  if (rest > 0) parts.push(twoDigitsToMl(rest));
  return parts.join(' ').trim();
};

export const numberToMalayalamWords = (amount) => {
  const raw = Number(amount);
  if (!isFinite(raw) || raw < 0) return 'പൂജ്യം രൂപ മാത്രം.';

  const rounded = Math.round(raw * 100) / 100;
  const rupees = Math.floor(rounded);
  const paise = Math.round((rounded - rupees) * 100);

  const rupeeText = integerToIndianWordsMl(rupees);
  if (paise > 0) {
    const paiseText = twoDigitsToMl(paise);
    return `${rupeeText} രൂപ ${paiseText} പൈസ മാത്രം.`;
  }
  return `${rupeeText} രൂപ മാത്രം.`;
};
