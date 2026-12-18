// Danh sách 9 kiểu cảnh. Mỗi kiểu xuất: type, label, fields (cho trình sửa), defaults(), html(), css(), anim(), validate() (tuỳ chọn).
import * as hookBoard from './hook-board.js';
import * as mythFact from './myth-fact.js';
import * as route from './route.js';
import * as card from './card.js';
import * as rule from './rule.js';
import * as cta from './cta.js';
import * as point from './point.js';
import * as chat from './chat.js';
import * as quiz from './quiz.js';
import * as showcase from './showcase.js';

export const SCENE_TYPES = {
  'hook-board': hookBoard,
  'myth-fact': mythFact,
  route,
  card,
  rule,
  cta,
  point,
  chat,
  quiz,
  showcase,
};

export const TYPE_NAMES = Object.keys(SCENE_TYPES);
