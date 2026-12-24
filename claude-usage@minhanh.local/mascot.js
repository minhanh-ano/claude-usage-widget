// Con Claude pixel. Lưới thân: 8 ô ngang x 6 ô cao, chân 2 ô, tay thò 2 ô mỗi bên.
import GLib from 'gi://GLib';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

const FPS = 10;
const UNIT = 3;          // px mỗi ô
const STAGE_ROWS = 16;   // chiều cao sân khấu, tính bằng ô
const BODY = [0.847, 0.463, 0.345];
const SWEAT = [0.49, 0.78, 0.95];
const DARK = [0.11, 0.105, 0.10];

const ACTIONS = {idle: 25, walk: 0, wave: 24, hop: 16, mail: 60}; // số khung hình; walk tự dừng khi tới nơi

export class Mascot {
    constructor() {
        this._scale = St.ThemeContext.get_for_stage(global.stage).scale_factor;
        this.actor = new St.DrawingArea({
            height: STAGE_ROWS * UNIT * this._scale, x_expand: true,
        });
        this.actor.connect('repaint', area => this._draw(area));
        this.actor.connect('destroy', () => this._stop());
        this._x = null;
        this._dir = -1;
        this._blink = 0;
        this.hot = false; // RAM gần đầy
        this._frame = 0;
        this._start('idle');
        this._timer = GLib.timeout_add(GLib.PRIORITY_DEFAULT_IDLE, 1000 / FPS, () => {
            this._step();
            return GLib.SOURCE_CONTINUE;
        });
    }

    _stop() {
        if (this._timer)
            GLib.source_remove(this._timer);
        this._timer = null;
    }

    showMail() {
        this._start('mail');
    }

    _start(action) {
        this._action = action;
        this._t = 0;
    }

    // Biên trái/phải của thân, tính bằng ô; chừa chỗ cho tay và góc bo của thẻ.
    _range() {
        const cols = Math.floor(this.actor.width / (UNIT * this._scale));
        return [7, Math.max(7, cols - 15)];
    }

    _step() {
        const paused = !St.Settings.get().enable_animations ||
            Main.overview.visible ||
            global.display.get_monitor_in_fullscreen(Main.layoutManager.primaryIndex);
        if (paused || !this.actor.mapped)
            return;

        const [min, max] = this._range();
        this._x ??= max;
        this._t++;
        this._frame++;
        this._blink = this._blink > 0 ? this._blink - 1 : Math.random() < 0.025 ? 2 : 0;

        if (this._action === 'walk') {
            this._x += this._dir * 0.5;
            if (Math.abs(this._x - this._target) < 0.5 || this._x <= min || this._x >= max) {
                this._x = Math.round(Math.min(max, Math.max(min, this._x)));
                this._start('idle');
            }
        } else if (this._t >= ACTIONS[this._action]) {
            const r = Math.random();
            if (this._action !== 'idle') {
                this._start('idle');
            } else if (r < 0.6) {
                this._target = min + Math.floor(Math.random() * (max - min + 1));
                this._dir = this._target < this._x ? -1 : 1;
                this._start('walk');
            } else {
                this._start(r < 0.8 ? 'wave' : 'hop');
            }
        }
        this.actor.queue_repaint();
    }

    _draw(area) {
        const cr = area.get_context();
        const [, h] = area.get_surface_size();
        const u = UNIT * this._scale;
        const ground = Math.floor(h / u);
        const px = (color, x, y, w = 1, hh = 1) => {
            cr.setSourceRGBA(...color, 1);
            cr.rectangle(Math.round(x * u), Math.round(y * u), Math.round(w * u), Math.round(hh * u));
            cr.fill();
        };

        const a = this._action, t = this._t;
        const x = this._x ?? this._range()[1];
        const walking = a === 'walk';
        const phase = Math.floor(t / 2) % 2;
        let lift = 0;
        if (a === 'hop')
            lift = Math.max(0, Math.sin(t % 8 / 8 * Math.PI)) * 3;
        const bob = walking ? phase / 3 : a === 'idle' && t % 12 >= 6 ? -1 / 3 : 0;
        const top = ground - 8 - lift - bob;

        // Chân: luôn chạm đất trừ khi nhảy; lúc đi thì nhấc so le.
        [0, 2, 5, 7].forEach((lx, i) => {
            const up = walking && i % 2 === phase ? 1 : 0;
            px(BODY, x + lx, top + 5, 1, ground - lift - up - top - 5);
        });
        px(BODY, x, top, 8, 6);

        // Tay
        const mail = a === 'mail', wave = a === 'wave';
        px(BODY, x - 2, top + (a === 'hop' && lift > 1 ? 1 : 3 - (walking ? phase / 3 : 0)), 2, 2);
        if (mail) {
            px(BODY, x + 6, top - 2, 2, 2);
        } else if (wave) {
            const hi = Math.floor(t / 3) % 2;
            px(BODY, x + 8, top, 1, 3);
            px(BODY, x + 8 + hi, top - 1, 1, 2);
        } else {
            px(BODY, x + 8, top + (a === 'hop' && lift > 1 ? 1 : 3 - (walking ? phase / 3 : 0)), 2, 2);
        }

        // Mắt liếc theo hướng đi
        const look = walking ? this._dir / 3 : 0;
        for (const ex of [1, 6]) {
            if (this._blink)
                px(DARK, x + ex + look, top + 2, 1, 1 / 3);
            else
                px(DARK, x + ex + look, top + 1, 1, 4 / 3);
        }

        // Hai giọt mồ hôi văng ra từ hai bên đầu, lệch nhịp nhau
        if (this.hot) {
            [[-1, -1], [8, 1]].forEach(([sx, dir], i) => {
                const p = (this._frame + i * 6) % 12;
                if (p < 9)
                    px(SWEAT, x + sx + dir * p / 6, top - 1.5 + p * p / 27, 2 / 3, 1);
            });
        }

        if (mail)
            this._drawMail(px, x + 4, top - 6 - (Math.floor(t / 5) % 2) / 3);
        cr.$dispose();
    }

    _drawMail(px, x, y) {
        const s = 1 / 3;
        px([0.75, 0.73, 0.70], x, y, 6, 4);
        px([0.95, 0.95, 0.92], x + s, y + s, 6 - 2 * s, 4 - 2 * s);
        for (let i = 0; i < 7; i++) {
            const dy = s + i * s * 0.8;
            px([0.62, 0.61, 0.58], x + s + i * s, y + dy, s, s);
            px([0.62, 0.61, 0.58], x + 6 - 2 * s - i * s, y + dy, s, s);
        }
        px([0.84, 0.32, 0.32], x + 2.5, y + 1.6, 1, 1);
        px([0.60, 0.22, 0.22], x + 2.5 + s, y + 1.6 + s, 1 - s, 1 - s);
    }
}
