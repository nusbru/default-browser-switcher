import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';

import {BUS_NAME, INTERFACE_XML, OBJECT_PATH} from './lib/dbus.js';
import {describeWindow, FocusTracker, now} from './lib/focusTracker.js';
import {findRule, selectSource, windowIds} from './lib/matching.js';
import {isValidTarget, readFallback, readRules, toVardict} from './lib/rules.js';

function packWindow(info) {
    const fields = {
        'app-id': info.appId,
        'name': info.name,
        'wm-class': info.wmClass,
        'wm-class-instance': info.wmClassInstance,
        'gtk-app-id': info.gtkAppId,
        'sandboxed-app-id': info.sandboxedAppId,
        'title': info.title,
    };
    return Object.fromEntries(Object.entries(fields)
        .map(([key, value]) => [key, new GLib.Variant('s', value)]));
}

class RouterService {
    constructor(settings) {
        this._settings = settings;
        this._tracker = new FocusTracker();
        this._changedId = settings.connect('changed', () => this._loadSettings());
        this._loadSettings();

        this._dbus = Gio.DBusExportedObject.wrapJSObject(INTERFACE_XML, this);
        this._dbus.export(Gio.DBus.session, OBJECT_PATH);
        this._nameId = Gio.DBus.session.own_name(BUS_NAME,
            Gio.BusNameOwnerFlags.NONE, null, null);
    }

    destroy() {
        Gio.DBus.session.unown_name(this._nameId);
        this._dbus.unexport();
        this._dbus = null;
        this._settings.disconnect(this._changedId);
        this._settings = null;
        this._tracker.destroy();
        this._tracker = null;
    }

    _loadSettings() {
        this._rules = readRules(this._settings);
        this._fallback = readFallback(this._settings);
        this._debug = this._settings.get_boolean('debug');
        this._browserIds = [...this._rules.map(rule => rule.target), this._fallback]
            .map(target => target?.['desktop-id'])
            .filter(Boolean);
    }

    _getSource() {
        return selectSource({
            current: this._tracker.current,
            previous: this._tracker.previous,
            now: now(),
            browserIds: this._browserIds,
        });
    }

    GetRoute() {
        const source = this._getSource();
        const rule = findRule(this._rules, source);
        const useRule = isValidTarget(rule?.target);
        const target = useRule ? rule.target : this._fallback;
        const reason = useRule ? 'rule' : 'fallback';
        const sourceId = source?.appId || source?.wmClass || '';

        if (this._debug) {
            console.log(`[App Link Router] ids=${[...windowIds(source)].join(',')} ` +
                `reason=${reason} target=${target['desktop-id'] ?? target.command?.[0] ?? 'none'}`);
        }
        return {
            ...toVardict(target),
            reason: new GLib.Variant('s', reason),
            source: new GLib.Variant('s', sourceId),
        };
    }

    GetActiveApp() {
        const source = this._getSource();
        return source ? packWindow(source) : {};
    }

    ListWindows() {
        return global.get_window_actors()
            .map(actor => actor.meta_window)
            .filter(window => window && !window.is_skip_taskbar())
            .map(window => packWindow(describeWindow(window)));
    }
}

export default class AppLinkRouterExtension extends Extension {
    enable() {
        this._service = new RouterService(this.getSettings());
    }

    disable() {
        this._service?.destroy();
        this._service = null;
    }
}
