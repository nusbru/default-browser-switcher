import GLib from 'gi://GLib';
import Shell from 'gi://Shell';

import {isTransient, windowIds} from './matching.js';

export function now() {
    return GLib.get_monotonic_time() / 1000;
}

/** Copy the identifiers of a Meta.Window so the window itself is not kept. */
export function describeWindow(window) {
    const app = Shell.WindowTracker.get_default().get_window_app(window);
    const appId = app?.get_id() ?? '';
    return {
        // Windows without a desktop entry get a synthetic "window:N" ID.
        appId: appId.startsWith('window:') ? '' : appId,
        name: app?.get_name() ?? '',
        wmClass: window.get_wm_class() ?? '',
        wmClassInstance: window.get_wm_class_instance() ?? '',
        gtkAppId: window.get_gtk_application_id() ?? '',
        sandboxedAppId: window.get_sandboxed_app_id() ?? '',
        title: window.get_title() ?? '',
    };
}

/** Remembers the focused window and the relevant one before it. */
export class FocusTracker {
    constructor() {
        this.current = null;
        this.previous = null;
        this._window = null;
        this._wmClassId = 0;
        this._focusId = global.display.connect('notify::focus-window',
            () => this._onFocusChanged());
        this._onFocusChanged();
    }

    destroy() {
        global.display.disconnect(this._focusId);
        this._focusId = 0;
        this._releaseWindow();
        this.current = null;
        this.previous = null;
    }

    _releaseWindow() {
        if (this._wmClassId)
            this._window.disconnect(this._wmClassId);
        this._wmClassId = 0;
        this._window = null;
    }

    _onFocusChanged() {
        const window = global.display.focus_window;
        if (window && window === this._window)
            return;

        this._releaseWindow();
        if (windowIds(this.current).size > 0 && !isTransient(this.current))
            this.previous = {...this.current, lostAt: now()};

        this.current = null;
        if (!window)
            return;

        const focusedAt = now();
        this.current = {...describeWindow(window), focusedAt};
        this._window = window;
        // Wayland clients may set their app_id after being focused.
        this._wmClassId = window.connect('notify::wm-class', () => {
            this.current = {...describeWindow(window), focusedAt};
        });
    }
}
