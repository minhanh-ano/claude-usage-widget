// Đọc /proc/meminfo. "Đang dùng" = MemTotal - MemAvailable, không tính bộ nhớ đệm có thể thu hồi.
export function parseMeminfo(text) {
    const kb = name => Number(new RegExp(`^${name}:\\s+(\\d+) kB`, 'm').exec(text)?.[1] ?? NaN);
    const total = kb('MemTotal'), available = kb('MemAvailable');
    if (!(total > 0) || Number.isNaN(available))
        return null;
    const used = total - available;
    return {percent: Math.round(used / total * 100), used: used / 1024 ** 2, total: total / 1024 ** 2};
}

export function formatRam({used, total}) {
    const n = v => v.toFixed(1).replace('.', ',');
    return `Đang dùng ${n(used)} / ${n(total)} GB`;
}
