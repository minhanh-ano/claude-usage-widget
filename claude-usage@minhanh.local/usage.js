// Phân tích phần chữ mà `claude -p "/usage"` in ra. Không phụ thuộc GNOME Shell để test được bằng gjs.
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

export function parseReset(text, now = new Date()) {
    const m = /^(?:([A-Z][a-z]{2}) (\d{1,2}),? (?:at )?)?(\d{1,2})(?::(\d{2}))?(am|pm)$/.exec(text.trim());
    if (!m)
        return null;
    const hour = Number(m[3]) % 12 + (m[5] === 'pm' ? 12 : 0);
    const d = new Date(now);
    d.setHours(hour, Number(m[4] ?? 0), 0, 0);
    if (m[1]) {
        const month = MONTHS.indexOf(m[1].toLowerCase());
        if (month < 0)
            return null;
        d.setMonth(month, Number(m[2]));
        // Cuối tháng 12, mốc reset tháng 1 là của năm sau.
        if (now - d > 180 * 86400e3)
            d.setFullYear(d.getFullYear() + 1);
    } else if (d < now) {
        d.setDate(d.getDate() + 1);
    }
    return d;
}

export function parseUsage(text, now = new Date()) {
    const limits = [];
    for (const line of text.split('\n')) {
        const m = /^Current (session|week)(?: \((.+?)\))?: (\d+(?:\.\d+)?)% used(.*)$/.exec(line.trim());
        if (!m)
            continue;
        let label = 'Phiên 5 giờ';
        if (m[1] === 'week')
            label = !m[2] || m[2] === 'all models' ? 'Tuần này' : `Tuần này · ${m[2]}`;
        const resetText = /resets (.+?)(?: \([^)]*\))?$/.exec(m[4])?.[1] ?? '';
        limits.push({label, percent: Number(m[3]), resetText, resetAt: parseReset(resetText, now)});
    }
    return limits;
}

export function formatReset({resetAt, resetText}, now = new Date()) {
    if (!resetAt)
        return resetText ? `Reset ${resetText}` : '';
    const mins = Math.ceil((resetAt - now) / 60000);
    if (mins <= 0)
        return 'Đã reset, chờ cập nhật';
    const d = Math.floor(mins / 1440), h = Math.floor(mins % 1440 / 60), m = mins % 60;
    if (d)
        return `Reset sau ${d} ngày ${h} giờ`;
    return h ? `Reset sau ${h} giờ ${m} phút` : `Reset sau ${m} phút`;
}
