// Generates sample NOI-DUNG.json for new HeyBay styles 3, 4, 5 (explainer engine).
// Usage: node gen-heybay-345.mjs <baseDir>   (writes <baseDir>/<style>/NOI-DUNG.json)
import fs from 'node:fs';
import path from 'node:path';

const base = process.argv[2];

const brand = {
  primary: '#32B67A',
  button: '#2F9E1F',
  primaryLight: '#7FD8A8',
  bgDark: '#0A261B',
  danger: '#EF4444',
  fontHeading: 'Montserrat',
  fontBody: 'Be Vietnam Pro',
  logo: 'assets/logo.png',
  hotline: '0365 036 006',
  source: 'https://heybay.vn',
  bar: { enabled: true, tagline: 'Săn vé rẻ, bay thật dễ · Hỗ trợ 0h–24h', right: 'Zalo 0365 036 006', style: 'zalo' },
  bgOverlay: 'neutral',
};

const common = (slug, title, vocab) => ({
  version: 1,
  slug,
  title,
  aspects: ['9:16'],
  theme: 'pop',
  brand,
  voice: { engine: 'edge-tts', voice: 'vi-VN-HoaiMyNeural', rate: '+10%', vocab: ['HeyBay', 'Zalo', ...vocab] },
  music: { file: 'auto', volume: 0.5, duck: true, fadeOut: 1.5 },
});

const bg = (file, pos916 = '50% 50%') => ({ file: `assets/${file}`, pos916, pos169: '50% 50%', bw: false });

// ---------------------------------------------------------------- STYLE 3
const s3 = {
  ...common('mau-3-meo-san-ve', 'Mẫu style 3 HeyBay — 3 mẹo săn vé', ['giữ chỗ', 'cao điểm', 'tháng Chạp']),
  sfx: [
    { scene: 's01', at: 'stamp', file: 'auto-thump', volume: 0.45 },
    { scene: 's02', at: 'react1', file: 'auto-scratch', volume: 0.35 },
    { scene: 's03', at: 'chip', file: 'auto-ding', volume: 0.35 },
    { scene: 's04', at: 'chip', file: 'auto-ding', volume: 0.35 },
  ],
  captions: { highlight: ['3 mẹo', '24 giờ', 'hơn 50 hãng', 'cả tháng', '22/01', '20/02', 'HeyBay', 'Zalo'] },
  post: {
    caption: [
      '3 mẹo săn vé mà ai hay bay cũng nên biết: giữ chỗ 24 giờ, so sánh nhiều hãng, đặt sớm mùa cao điểm.',
      'Lưu lại cho chuyến sau nhé. Cần báo giá hôm nay: nhắn HeyBay.',
      'Zalo/Hotline: 0365 036 006',
      '',
      '#HeyBay #VeMayBay #MeoSanVe',
    ],
  },
  scenes: [
    {
      id: 's01', type: 'hook-board',
      voice: 'Ba mẹo săn vé mà người hay bay ít khi chia sẻ. Lưu lại ngay nhé.',
      captionOverrides: [{ say: 'Ba mẹo', show: '3 mẹo' }],
      bg: bg('bg-cta.jpg', '40% 50%'),
      kicker: 'Mẹo đặt vé · Lưu lại dùng dần',
      board: { head: ['MẸO', 'KẾT QUẢ'], rows: [['MẸO 1 · GIỮ CHỖ', '?'], ['MẸO 2 · SO SÁNH', '?'], ['MẸO 3 · ĐẶT SỚM', '?']] },
      stamp: { text: '3 MẸO SĂN VÉ', showAt: 'Lưu lại' },
    },
    {
      id: 's02', type: 'card',
      voice: 'Mẹo một: chưa chốt lịch thì khoan thanh toán. HeyBay giữ chỗ miễn phí trong hai mươi bốn giờ để anh chị cân nhắc.',
      captionOverrides: [{ say: 'Mẹo một', show: 'Mẹo 1' }, { say: 'hai mươi bốn giờ', show: '24 giờ' }],
      react: [{ text: 'KHOAN ĐÃ!', at: 'khoan thanh toán', style: 'pop' }],
      bg: bg('bg-cau-cuoi.jpg', '60% 50%'),
      kicker: 'Mẹo', name: 'GIỮ CHỖ', watermark: '24H', counter: '1/3',
      chip: { text: 'MIỄN PHÍ 24 GIỜ', showAt: 'giữ chỗ miễn phí' },
      line1: 'Chưa chốt lịch bay?', line2: 'Giữ chỗ trước, cân nhắc trong 24 giờ', linesAt: 'giữ chỗ miễn phí +0.4',
      badge: { text: '24H', showAt: 'hai mươi bốn giờ' },
    },
    {
      id: 's03', type: 'card',
      voice: 'Mẹo hai: đừng chỉ xem một hãng. HeyBay so sánh từ hơn năm mươi hãng hàng không cùng lúc.',
      captionOverrides: [{ say: 'Mẹo hai', show: 'Mẹo 2' }, { say: 'năm mươi', show: '50' }],
      bg: bg('bg-cta.jpg', '70% 50%'),
      kicker: 'Mẹo', name: 'SO SÁNH', watermark: '50+', counter: '2/3',
      chip: { text: 'HƠN 50 HÃNG', showAt: 'so sánh' },
      line1: 'Đừng chỉ xem một hãng', line2: 'So sánh nhiều hãng cùng lúc', linesAt: 'so sánh +0.4',
      badge: { text: '', showAt: '' },
    },
    {
      id: 's04', type: 'card',
      voice: 'Mẹo ba: mùa cao điểm thì đặt sớm. Cao điểm Tết hai không hai bảy kéo dài cả tháng, từ hai mươi hai tháng Một đến hai mươi tháng Hai.',
      captionOverrides: [{ say: 'Mẹo ba', show: 'Mẹo 3' }, { say: 'hai không hai bảy', show: '2027' }, { say: 'hai mươi hai tháng Một', show: '22/01' }, { say: 'hai mươi tháng Hai', show: '20/02' }],
      bg: bg('bg-chat.jpg', '30% 50%'),
      kicker: 'Mẹo', name: 'ĐẶT SỚM', watermark: 'TẾT', counter: '3/3',
      chip: { text: 'CAO ĐIỂM CẢ THÁNG', showAt: 'cả tháng' },
      line1: 'Cao điểm Tết · Nguồn: Vietnam Airlines', line2: '22/01 – 20/02/2027', linesAt: 'cả tháng +0.4',
      badge: { text: '', showAt: '' },
    },
    {
      id: 's05', type: 'cta',
      voice: 'Muốn áp dụng cả ba mẹo, nhắn Zalo trên màn hình để HeyBay báo giá hôm nay nhé.',
      bg: bg('bg-cta.jpg', '38% 50%'),
      logo: '', sub: 'Săn vé rẻ, bay thật dễ', question: 'Áp dụng ngay\ncả 3 mẹo?',
      button: { text: 'Nhắn HeyBay giữ chỗ', showAt: 'nhắn Zalo' },
      hotline: { label: 'ZALO / HOTLINE', number: '', showAt: 'trên màn hình' },
    },
  ],
};

// ---------------------------------------------------------------- STYLE 4
const s4 = {
  ...common('mau-pov-dat-ve', 'Mẫu style 4 HeyBay — POV: những tình huống đặt vé ai cũng gặp', ['OTP', 'mã đặt chỗ', 'đổi giờ bay']),
  sfx: [
    { scene: 's01', at: 'stamp', file: 'auto-thump', volume: 0.45 },
    { scene: 's02', at: 'react1', file: 'auto-scratch', volume: 0.35 },
    { scene: 's03', at: 'react1', file: 'auto-scratch', volume: 0.35 },
    { scene: 's04', at: 'react1', file: 'auto-scratch', volume: 0.35 },
  ],
  captions: { highlight: ['POV', 'OTP', 'mã đặt chỗ', '0h–24h', '24 giờ', 'HeyBay', 'Zalo'] },
  post: {
    caption: [
      'POV: 3 tình huống đặt vé ai cũng từng gặp. Bạn từng gặp chuyện giống vậy chưa?',
      'Kể cho HeyBay nghe ở phần bình luận nhé. Cần đặt vé hoặc đổi vé: nhắn HeyBay, hỗ trợ 0h–24h.',
      'Zalo/Hotline: 0365 036 006',
      '',
      '#HeyBay #VeMayBay #POV',
    ],
  },
  scenes: [
    {
      id: 's01', type: 'hook-board',
      voice: 'Ba tình huống đặt vé ai cũng từng gặp. Bạn đã gặp cái nào chưa?',
      captionOverrides: [{ say: 'Ba tình huống', show: '3 tình huống' }],
      bg: bg('bg-san-khau.jpg', '50% 60%'),
      kicker: 'POV · Chuyện đặt vé',
      board: { head: ['TÌNH HUỐNG', 'XỬ LÝ'], rows: [['VÉ RẺ BẤT NGỜ', '?'], ['ĐỔI GIỜ BAY ĐÊM', '?'], ['SỢ HẾT VÉ', '?']] },
      stamp: { text: 'BẠN GẶP CHƯA?', showAt: 'gặp cái nào' },
    },
    {
      id: 's02', type: 'point',
      voice: 'Tình huống một: thấy vé Tết rẻ bất ngờ trên mạng, người bán giục chuyển khoản ngay. Dừng lại! Không đọc mã OTP cho ai, và tự tra mã đặt chỗ trên trang của hãng.',
      captionOverrides: [{ say: 'Tình huống một', show: 'POV 1' }],
      react: [{ text: 'DỪNG LẠI!', at: 'Dừng lại', style: 'shake' }],
      bg: bg('bg-chat.jpg', '40% 50%'),
      label: 'POV 1/3',
      title: 'Thấy vé Tết\n**rẻ bất ngờ** trên mạng',
      body: 'Người bán giục chuyển khoản ngay',
      bodyAt: 'người bán giục',
      panel: 'proof', panelAt: 'Không đọc mã',
      proof: { source: 'Công an tỉnh Quảng Ninh · 08/01/2026', quote: 'Không đọc mã OTP cho ai. Tự nhập mã đặt chỗ trên trang chính thức của hãng.', note: '' },
    },
    {
      id: 's03', type: 'point',
      voice: 'Tình huống hai: mười một giờ đêm cần đổi giờ bay, không biết hỏi ai. Bình tĩnh! HeyBay hỗ trợ không giờ đến hai mươi bốn giờ, kiểm tra điều kiện vé giúp anh chị.',
      captionOverrides: [{ say: 'Tình huống hai', show: 'POV 2' }, { say: 'mười một giờ đêm', show: '11 giờ đêm' }, { say: 'không giờ đến hai mươi bốn giờ', show: '0h–24h' }],
      react: [{ text: 'BÌNH TĨNH!', at: 'Bình tĩnh', style: 'pop' }],
      bg: bg('bg-san-khau.jpg', '50% 60%'),
      label: 'POV 2/3',
      title: '11 giờ đêm cần\n**đổi giờ bay**',
      body: 'Không biết hỏi ai lúc này',
      bodyAt: 'không biết hỏi ai',
      panel: 'proof', panelAt: 'HeyBay hỗ trợ',
      proof: { source: 'HeyBay · Dịch vụ đặt vé', quote: 'Hỗ trợ 0h–24h qua Zalo, kể cả cuối tuần và ngày lễ. HeyBay kiểm tra điều kiện vé giúp anh chị.', note: '' },
    },
    {
      id: 's04', type: 'point',
      voice: 'Tình huống ba: chưa chốt lịch nghỉ mà sợ hết vé. Khỏi lo! HeyBay giữ chỗ miễn phí hai mươi bốn giờ để cả nhà cân nhắc.',
      captionOverrides: [{ say: 'Tình huống ba', show: 'POV 3' }, { say: 'hai mươi bốn giờ', show: '24 giờ' }],
      react: [{ text: 'KHỎI LO!', at: 'Khỏi lo', style: 'zoom' }],
      bg: bg('bg-cau-cuoi.jpg', '55% 50%'),
      label: 'POV 3/3',
      title: 'Chưa chốt lịch nghỉ\nmà **sợ hết vé**',
      body: 'Đặt luôn thì sợ đổi, chờ thì sợ hết',
      bodyAt: 'chưa chốt lịch',
      panel: 'proof', panelAt: 'giữ chỗ miễn phí',
      proof: { source: 'HeyBay · Dịch vụ đặt vé', quote: 'Giữ chỗ miễn phí trong 24 giờ để anh chị cân nhắc trước khi thanh toán.', note: '' },
    },
    {
      id: 's05', type: 'cta',
      voice: 'Bạn từng gặp chuyện giống vậy chưa? Kể cho HeyBay nghe nhé. Cần đặt vé, nhắn Zalo trên màn hình.',
      bg: bg('bg-cta.jpg', '38% 50%'),
      logo: '', sub: 'Hỗ trợ 0h–24h', question: 'Bạn từng gặp\nchuyện giống vậy?',
      button: { text: 'Kể cho HeyBay nghe', showAt: 'Kể' },
      hotline: { label: 'ZALO / HOTLINE', number: '', showAt: 'trên màn hình' },
    },
  ],
};

// ---------------------------------------------------------------- STYLE 5
const s5 = {
  ...common('mau-lich-bay-cao-diem', 'Mẫu style 5 HeyBay — Lịch bay mùa cao điểm (ví dụ: Tết 2027)', ['giao thừa', 'tháng Chạp', 'rằm tháng Giêng', 'cao điểm']),
  sfx: [
    { scene: 's01', at: 'stamp', file: 'auto-thump', volume: 0.45 },
    { scene: 's02', at: 'chip', file: 'auto-ding', volume: 0.35 },
    { scene: 's03', at: 'fact', file: 'auto-chime', volume: 0.35 },
  ],
  captions: { highlight: ['Tết 2027', '22/01', '05/02', '20/02', '29 ngày', 'cả tháng', '24 giờ', 'HeyBay', 'Zalo'] },
  post: {
    caption: [
      'Lịch bay Tết 2027: cao điểm từ 22/01 đến 20/02/2027, giao thừa thứ Sáu 05/02/2027 (tối 29 Tết).',
      'Lưu lại để đặt vé không bị trễ nhé. Cần báo giá hôm nay: nhắn HeyBay.',
      'Zalo/Hotline: 0365 036 006',
      '',
      '#HeyBay #VeMayBay #VeTet2027',
    ],
  },
  scenes: [
    {
      id: 's01', type: 'hook-board',
      voice: 'Lịch bay Tết hai không hai bảy. Lưu lại ngay để đặt vé không bị trễ.',
      captionOverrides: [{ say: 'hai không hai bảy', show: '2027' }],
      bg: bg('bg-chat.jpg', '30% 50%'),
      kicker: 'Lịch bay mùa cao điểm · Tết 2027',
      board: { head: ['MỐC', 'NGÀY'], rows: [['BẮT ĐẦU CAO ĐIỂM', '22/01'], ['GIAO THỪA', '05/02'], ['HẾT CAO ĐIỂM', '20/02']] },
      stamp: { text: 'LƯU LẠI NGAY', showAt: 'Lưu lại' },
    },
    {
      id: 's02', type: 'route',
      voice: 'Cao điểm bắt đầu từ rằm tháng Chạp, hai mươi hai tháng Một, và kéo dài cả tháng tới rằm tháng Giêng, hai mươi tháng Hai.',
      captionOverrides: [{ say: 'hai mươi hai tháng Một', show: '22/01' }, { say: 'hai mươi tháng Hai', show: '20/02' }],
      bg: bg('bg-cta.jpg', '50% 60%'),
      title: 'Cao điểm Tết 2027',
      labels: { start: '22/01', mid: 'GIAO THỪA 05/02', end: '20/02' },
      chip: { text: 'CAO ĐIỂM CẢ THÁNG', showAt: 'cả tháng' },
      fly: { startAt: '', endAt: '' },
    },
    {
      id: 's03', type: 'myth-fact',
      voice: 'Nhiều người nghĩ năm nào cũng có ba mươi Tết. Thực tế tháng Chạp năm nay chỉ có hai mươi chín ngày, giao thừa là thứ Sáu, năm tháng Hai.',
      captionOverrides: [{ say: 'ba mươi Tết', show: '30 Tết' }, { say: 'hai mươi chín ngày', show: '29 ngày' }, { say: 'năm tháng Hai', show: '05/02' }],
      bg: bg('bg-chat.jpg', '60% 50%'),
      title: 'Tết 2027\ncó ngày 30 Tết?',
      myth: { tag: 'NHIỀU NGƯỜI NGHĨ', text: 'Năm nào cũng có ngày 30 Tết', strikeAt: 'Thực tế' },
      fact: { tag: 'THỰC TẾ', text: 'Tháng Chạp chỉ có **29 ngày**: giao thừa thứ Sáu 05/02/2027', showAt: 'hai mươi chín ngày' },
    },
    {
      id: 's04', type: 'rule',
      voice: 'Mẹo nhỏ: chốt lịch nghỉ trước, rồi nhờ HeyBay giữ chỗ hai mươi bốn giờ để cả nhà cân nhắc.',
      captionOverrides: [{ say: 'hai mươi bốn giờ', show: '24 giờ' }],
      bg: bg('bg-cau-cuoi.jpg', '50% 50%'),
      title: 'Mẹo đặt vé Tết',
      tiles: [
        { icon: 'clock', text: 'Chốt lịch', showAt: 'chốt lịch nghỉ' },
        { icon: 'check', text: 'Giữ chỗ 24h', showAt: 'giữ chỗ' },
      ],
      or: { text: 'rồi', showAt: 'rồi nhờ' },
      result: { text: '= KHÔNG TRỄ VÉ', sub: 'Giữ chỗ miễn phí, cả nhà cân nhắc', showAt: 'cả nhà cân nhắc' },
    },
    {
      id: 's05', type: 'cta',
      voice: 'Tết này anh chị bay ngày nào? Nhắn Zalo trên màn hình để HeyBay báo giá hôm nay nhé.',
      bg: bg('bg-cta.jpg', '38% 50%'),
      logo: '', sub: 'Săn vé rẻ, bay thật dễ', question: 'Tết này\nbay ngày nào?',
      button: { text: 'Nhắn HeyBay đặt vé Tết', showAt: 'Nhắn Zalo' },
      hotline: { label: 'ZALO / HOTLINE', number: '', showAt: 'trên màn hình' },
    },
  ],
};

for (const [dir, spec] of [['3-meo-san-ve', s3], ['4-pov-dat-ve', s4], ['5-lich-bay-cao-diem', s5]]) {
  const d = path.join(base, dir);
  fs.mkdirSync(d, { recursive: true });
  fs.writeFileSync(path.join(d, 'NOI-DUNG.json'), JSON.stringify(spec, null, 2), 'utf8');
}
console.log('ok');
