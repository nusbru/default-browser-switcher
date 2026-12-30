import Adw from 'gi://Adw?version=1';
import GObject from 'gi://GObject';
import Gtk from 'gi://Gtk?version=4.0';

import {lookupApp, packageFormat} from '../lib/apps.js';
import {formatArgs, parseArgs} from '../lib/exec.js';
import {appImage, pickBrowser} from './appPicker.js';

/** Editor for a target: a browser with extra arguments, or a custom command. */
export const TargetGroup = GObject.registerClass({
    Signals: {'edited': {}},
}, class TargetGroup extends Adw.PreferencesGroup {
    constructor(params, target = {}) {
        super(params);
        this._browserId = target['desktop-id'] ?? '';

        this._browserRow = new Adw.ActionRow({
            title: 'Navegador', use_markup: false, activatable: true,
        });
        this._browserRow.add_suffix(new Gtk.Image({icon_name: 'go-next-symbolic'}));
        this._browserRow.connect('activated', () => pickBrowser(this, app => {
            this._browserId = app.get_id();
            this._showBrowser();
            this.emit('edited');
        }));
        this._argsRow = new Adw.EntryRow({
            title: 'Argumentos extras (ex.: --profile-directory=Work)',
            text: formatArgs(target['extra-args']),
        });
        this._customRow = new Adw.SwitchRow({
            title: 'Usar comando personalizado',
            subtitle: 'Use {url} para posicionar o link; sem ele, o link vai no fim',
            active: Boolean(target.command?.length),
        });
        this._commandRow = new Adw.EntryRow({
            title: 'Comando',
            text: formatArgs(target.command),
        });

        for (const row of [this._browserRow, this._argsRow, this._customRow, this._commandRow])
            this.add(row);
        this._argsRow.connect('changed', () => this._onEdited());
        this._commandRow.connect('changed', () => this._onEdited());
        this._customRow.connect('notify::active', () => {
            this._syncVisibility();
            this._onEdited();
        });
        this._syncVisibility();
        this._showBrowser();
    }

    _syncVisibility() {
        const custom = this._customRow.active;
        this._browserRow.visible = !custom;
        this._argsRow.visible = !custom;
        this._commandRow.visible = custom;
    }

    _showBrowser() {
        const app = lookupApp(this._browserId);
        if (this._icon)
            this._browserRow.remove(this._icon);
        this._icon = appImage(app);
        this._browserRow.add_prefix(this._icon);
        if (app)
            this._browserRow.subtitle = `${app.get_name()} (${packageFormat(app)})`;
        else
            this._browserRow.subtitle = this._browserId
                ? `${this._browserId} (não instalado)` : 'Nenhum selecionado';
    }

    _onEdited() {
        for (const row of [this._argsRow, this._commandRow]) {
            row.remove_css_class('error');
            try {
                parseArgs(row.text);
            } catch {
                row.add_css_class('error'); // e.g. unbalanced quotes
            }
        }
        this.emit('edited');
    }

    /** @returns {?object} the target, or null while it is incomplete */
    getTarget() {
        try {
            if (this._customRow.active) {
                const command = parseArgs(this._commandRow.text);
                return command.length ? {command} : null;
            }
            const args = parseArgs(this._argsRow.text);
            return this._browserId
                ? {'desktop-id': this._browserId, 'extra-args': args} : null;
        } catch {
            return null;
        }
    }
});

export function describeTarget(target) {
    if (target?.command?.length)
        return formatArgs(target.command);
    const id = target?.['desktop-id'];
    const name = lookupApp(id)?.get_name() ?? `${id || 'nenhum'} (não instalado)`;
    const args = formatArgs(target?.['extra-args']);
    return args ? `${name} ${args}` : name;
}
