import {parseUsage, parseReset, formatReset} from './claude-usage@minhanh.local/usage.js';
import {parseMeminfo, formatRam} from './claude-usage@minhanh.local/ram.js';
const eq = (a, b) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${JSON.stringify(a)} != ${JSON.stringify(b)}`); };
const now = new Date(2026, 11, 24, 13, 0);
const l = parseUsage(`Current session: 5% used · 7m of 5h · resets Dec 24, 5:50pm (Asia/Ho_Chi_Minh)
Current week (all models): 61% used · day 7 of 7 · resets Dec 25, 8am (Asia/Ho_Chi_Minh)
Current week (Opus): 100% used
  50%  See what fills`, now);
eq(l.map(x => [x.label, x.percent]), [['Phiên 5 giờ', 5], ['Tuần này', 61], ['Tuần này · Opus', 100]]);
eq(l.map(x => formatReset(x, now)), ['Reset sau 4 giờ 50 phút', 'Reset sau 19 giờ 0 phút', '']);
eq(parseReset('Jan 2, 12am', now).getTime(), new Date(2027, 0, 2).getTime());
eq(parseReset('9am', now).getTime(), new Date(2026, 11, 25, 9).getTime());
eq(parseReset('linh tinh', now), null);
eq(parseUsage('error'), []);
const ram = parseMeminfo('MemTotal:       16777216 kB\nMemFree:  1 kB\nMemAvailable:    4194304 kB\n');
eq(ram, {percent: 75, used: 12, total: 16});
eq(formatRam(ram), 'Đang dùng 12,0 / 16,0 GB');
eq(parseMeminfo('hỏng'), null);
print('ok');
