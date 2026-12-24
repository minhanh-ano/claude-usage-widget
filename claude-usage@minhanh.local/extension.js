import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import St from 'gi://St';

import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {Mascot} from './mascot.js';
import {parseMeminfo, formatRam} from './ram.js';
import {parseUsage, formatReset} from './usage.js';

// ---- Chỉnh ở đây ----
const REFRESH_MINUTES = 5;
const CORNER = 'top-right'; // top-left | top-right | bottom-left | bottom-right
const MARGIN = 32;
const BAR_WIDTH = 248;
const RAM_SECONDS = 3;
const RAM_HOT_PERCENT = 85; // từ mức này con Claude toát mồ hôi
// ---------------------

const TIMEOUT_SECONDS = 60;

export default class ClaudeUsageExtension extends Extension {
    enable() {
        this._limits = [];
        this._updatedAt = null;
        this._failed = false;

        this._box = new St.BoxLayout({orientation: Clutter.Orientation.VERTICAL});
        this._mascot = new Mascot();
        this._box.add_child(this._mascot.actor);
        const card = new St.BoxLayout({
            style_class: 'claude-usage',
            orientation: Clutter.Orientation.VERTICAL,
        });
        this._box.add_child(card);
        const header = new St.BoxLayout();
        header.add_child(new St.Label({text: 'Claude', style_class: 'claude-usage-title', x_expand: true}));
        this._status = new St.Label({
            text: 'Đang tải…', style_class: 'claude-usage-dim', y_align: Clutter.ActorAlign.CENTER,
        });
        header.add_child(this._status);
        card.add_child(header);
        this._rows = new St.BoxLayout({
            style_class: 'claude-usage-rows',
            orientation: Clutter.Orientation.VERTICAL,
        });
        card.add_child(this._rows);
        this._ramBox = new St.BoxLayout({style_class: 'claude-usage-rows'});
        card.add_child(this._ramBox);

        // Lớp hình nền: luôn nằm dưới mọi cửa sổ.
        Main.layoutManager._backgroundGroup.add_child(this._box);
        this._box.connect('notify::size', () => this._place());
        global.display.connectObject('workareas-changed', () => this._place(), this);
        this._place();

        this._ramNote = null;
        this._updateRam();
        this._ramId = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT_IDLE, RAM_SECONDS, () => {
            this._updateRam();
            return GLib.SOURCE_CONTINUE;
        });

        this._refresh();
        this._refreshId = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, REFRESH_MINUTES * 60, () => {
            this._refresh();
            return GLib.SOURCE_CONTINUE;
        });
        this._tickId = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, 30, () => {
            this._render();
            return GLib.SOURCE_CONTINUE;
        });
    }

    disable() {
        for (const id of [this._refreshId, this._tickId, this._ramId, this._killId]) {
            if (id)
                GLib.source_remove(id);
        }
        this._refreshId = this._tickId = this._ramId = this._killId = null;
        global.display.disconnectObject(this);
        this._proc?.force_exit();
        this._proc = null;
        this._box?.destroy();
        this._box = this._mascot = this._rows = this._ramBox = this._status = null;
        this._limits = null;
    }

    _place() {
        const monitor = Main.layoutManager.primaryIndex;
        if (!this._box || monitor < 0)
            return;
        const area = Main.layoutManager.getWorkAreaForMonitor(monitor);
        const [w, h] = this._box.get_size();
        this._box.set_position(
            CORNER.endsWith('left') ? area.x + MARGIN : area.x + area.width - w - MARGIN,
            CORNER.startsWith('top') ? area.y + MARGIN : area.y + area.height - h - MARGIN);
    }

    _refresh() {
        if (this._proc)
            return;
        const local = GLib.build_filenamev([GLib.get_home_dir(), '.local', 'bin', 'claude']);
        const bin = GLib.file_test(local, GLib.FileTest.IS_EXECUTABLE)
            ? local : GLib.find_program_in_path('claude');
        if (!bin) {
            this._failed = true;
            this._render();
            return;
        }

        let proc;
        try {
            const launcher = new Gio.SubprocessLauncher({
                flags: Gio.SubprocessFlags.STDOUT_PIPE | Gio.SubprocessFlags.STDERR_SILENCE,
            });
            launcher.set_cwd(GLib.get_user_runtime_dir());
            // Lệnh /usage chạy tại chỗ, không gọi model nên không tốn token.
            proc = launcher.spawnv([bin, '-p', '/usage', '--output-format', 'json',
                '--safe-mode', '--no-session-persistence']);
        } catch (e) {
            console.error(`[claude-usage] ${e.message}`);
            this._failed = true;
            this._render();
            return;
        }
        this._proc = proc;
        this._killId = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, TIMEOUT_SECONDS, () => {
            this._killId = null;
            proc.force_exit();
            return GLib.SOURCE_REMOVE;
        });
        proc.communicate_utf8_async(null, null, (p, res) => {
            let limits = [];
            try {
                const [, out] = p.communicate_utf8_finish(res);
                limits = parseUsage(JSON.parse(out).result ?? '');
            } catch (e) {
                console.error(`[claude-usage] ${e.message}`);
            }
            if (this._proc !== p) // đã disable trong lúc chờ
                return;
            this._proc = null;
            if (this._killId)
                GLib.source_remove(this._killId);
            this._killId = null;
            this._failed = limits.length === 0;
            if (!this._failed) {
                this._limits = limits;
                this._updatedAt = GLib.DateTime.new_now_local();
                this._mascot.showMail();
            }
            this._render();
        });
    }

    _render() {
        const time = this._updatedAt?.format('%H:%M');
        if (this._failed)
            this._status.text = time ? `Lỗi · số lúc ${time}` : 'Không lấy được';
        else
            this._status.text = time ?? 'Đang tải…';

        this._rows.destroy_all_children();
        for (const limit of this._limits) {
            this._rows.add_child(this._makeRow(limit.label, limit.percent, formatReset(limit)));
        }
    }

    _makeRow(label, percent, note) {
        const level = percent >= 95 ? 'critical' : percent >= 80 ? 'warning' : 'normal';
        const row = new St.BoxLayout({
            style_class: 'claude-usage-row', orientation: Clutter.Orientation.VERTICAL,
        });
        const top = new St.BoxLayout();
        top.add_child(new St.Label({
            text: label, style_class: 'claude-usage-label', x_expand: true,
            y_align: Clutter.ActorAlign.CENTER,
        }));
        top.add_child(new St.Label({text: `${percent}%`, style_class: 'claude-usage-percent'}));
        row.add_child(top);

        const track = new St.Widget({
            style_class: 'claude-usage-track', style: `width: ${BAR_WIDTH}px;`,
        });
        const fill = Math.round(BAR_WIDTH * Math.min(percent, 100) / 100);
        if (fill > 0) {
            track.add_child(new St.Widget({
                style_class: `claude-usage-fill ${level}`, style: `width: ${Math.max(fill, 6)}px;`,
            }));
        }
        row.add_child(track);
        row.add_child(new St.Label({text: note, style_class: 'claude-usage-dim'}));
        return row;
    }

    _updateRam() {
        let ram = null;
        try {
            // /proc nằm trong bộ nhớ nên đọc đồng bộ không chờ ổ đĩa.
            const [, bytes] = GLib.file_get_contents('/proc/meminfo');
            ram = parseMeminfo(new TextDecoder().decode(bytes));
        } catch (e) {
            console.error(`[claude-usage] ${e.message}`);
        }
        const note = ram ? formatRam(ram) : '';
        if (!ram || note === this._ramNote)
            return;
        this._ramNote = note;
        this._mascot.hot = ram.percent >= RAM_HOT_PERCENT;
        this._ramBox.destroy_all_children();
        this._ramBox.add_child(this._makeRow('RAM', ram.percent, note));
    }
}
