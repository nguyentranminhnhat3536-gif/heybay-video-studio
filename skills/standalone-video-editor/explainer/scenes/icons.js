// Biểu tượng nét đơn sắc dùng trong cảnh "rule" (không emoji, màu lấy từ currentColor).
const S = (inner) => `<svg viewBox="0 0 120 120" class="ico">${inner}</svg>`;
const stroke = 'fill="none" stroke="currentColor" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"';

export const ICONS = {
  suitcase: S(`<rect x="18" y="34" width="84" height="66" rx="10" fill="none" stroke="currentColor" stroke-width="6"/><path d="M44 34 V22 a6 6 0 0 1 6-6 h20 a6 6 0 0 1 6 6 V34" fill="none" stroke="currentColor" stroke-width="6"/><line x1="40" y1="34" x2="40" y2="100" stroke="currentColor" stroke-width="6"/><line x1="80" y1="34" x2="80" y2="100" stroke="currentColor" stroke-width="6"/>`),
  swap: S(`<path d="M20 42 H92 M78 26 L96 42 L78 58" fill="none" stroke="currentColor" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/><path d="M100 80 H28 M42 64 L24 80 L42 96" fill="none" stroke="currentColor" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>`),
  plane: S(`<path d="M104 60 L72 52 L50 14 L38 14 L52 52 L26 48 L18 32 L8 32 L12 60 L8 88 L18 88 L26 72 L52 68 L38 106 L50 106 L72 68 L104 60Z" ${stroke}/>`),
  clock: S(`<circle cx="60" cy="60" r="42" ${stroke}/><path d="M60 34 V62 L80 74" ${stroke}/>`),
  check: S(`<circle cx="60" cy="60" r="42" ${stroke}/><path d="M38 62 L54 78 L84 44" ${stroke}/>`),
  document: S(`<path d="M32 12 H72 L92 32 V108 H32 Z" ${stroke}/><path d="M72 12 V32 H92" ${stroke}/><path d="M44 58 H80 M44 74 H80 M44 90 H68" ${stroke}/>`),
  passport: S(`<rect x="28" y="12" width="64" height="96" rx="8" ${stroke}/><circle cx="60" cy="52" r="15" ${stroke}/><path d="M42 88 H78" ${stroke}/>`),
  shield: S(`<path d="M60 10 L100 26 V58 C100 84 82 100 60 110 C38 100 20 84 20 58 V26 Z" ${stroke}/><path d="M42 60 L56 74 L80 46" ${stroke}/>`),
};

export const ICON_NAMES = Object.keys(ICONS);
export const ICON_LABELS = { suitcase: 'Va li', swap: 'Đổi chiều', plane: 'Máy bay', clock: 'Đồng hồ', check: 'Dấu tick', document: 'Giấy tờ', passport: 'Hộ chiếu', shield: 'Khiên' };

export const PLANE = `<svg viewBox="0 0 64 64" class="plane-svg"><path d="M60 30 L40 26 L26 6 L20 6 L28 26 L12 24 L8 16 L4 16 L6 32 L4 48 L8 48 L12 40 L28 38 L20 58 L26 58 L40 38 L60 34 Q64 32 60 30Z" fill="currentColor"/></svg>`;
