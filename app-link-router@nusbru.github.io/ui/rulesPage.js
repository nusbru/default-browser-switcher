import Adw from 'gi://Adw?version=1';
import Gdk from 'gi://Gdk?version=4.0';
import GObject from 'gi://GObject';
import Gtk from 'gi://Gtk?version=4.0';

import {lookupApp} from '../lib/apps.js';
import {readRules, writeRules} from '../lib/rules.js';
import {appImage} from './appPicker.js';
import {editRule} from './ruleDialog.js';
import {describeTarget} from './targetGroup.js';

function flatButton(iconName, tooltip, onClicked, sensitive = true) {
    const button = new Gtk.Button({
        icon_name: iconName, tooltip_text: tooltip, sensitive,
        valign: Gtk.Align.CENTER, css_classes: ['flat'],
    });
    button.connect('clicked', onClicked);
    return button;
}

export const RulesPage = GObject.registerClass(
class RulesPage extends Adw.PreferencesPage {
    constructor(settings) {
        super({title: 'Regras', icon_name: 'view-list-symbolic'});
        this._settings = settings;
        this._rows = [];

        const add = new Gtk.Button({
            child: new Adw.ButtonContent({icon_name: 'list-add-symbolic', label: 'Adicionar'}),
            css_classes: ['flat'],
        });
        add.connect('clicked', () => editRule(this, null,
            rule => this._update(rules => rules.push(rule))));

        this._group = new Adw.PreferencesGroup({
            title: 'Regras',
            description: 'A primeira regra que corresponder ao aplicativo é usada',
            header_suffix: add,
        });
        this.add(this._group);

        const changedId = settings.connect('changed::rules', () => this._rebuild());
        this.connect('destroy', () => settings.disconnect(changedId));
        this._rebuild();
    }

    _update(change) {
        const rules = readRules(this._settings);
        change(rules);
        writeRules(this._settings, rules);
    }

    _move(from, to) {
        this._update(rules => rules.splice(to, 0, ...rules.splice(from, 1)));
    }

    _rebuild() {
        this._rows.forEach(row => this._group.remove(row));
        const rules = readRules(this._settings);
        this._rows = rules.map((rule, index) => this._createRow(rule, index, rules.length));
        if (rules.length === 0) {
            this._rows.push(new Adw.ActionRow({
                title: 'Nenhuma regra', subtitle: 'Todos os links usam o navegador padrão',
            }));
        }
        this._rows.forEach(row => this._group.add(row));
    }

    _createRow(rule, index, count) {
        const row = new Adw.ActionRow({
            title: rule.name || rule['desktop-id'],
            subtitle: `→ ${describeTarget(rule.target)}`,
            use_markup: false,
        });
        row.add_prefix(appImage(lookupApp(rule['desktop-id'])));
        row.add_prefix(new Gtk.Image({icon_name: 'list-drag-handle-symbolic'}));

        const toggle = new Gtk.Switch({
            active: rule.enabled, valign: Gtk.Align.CENTER, tooltip_text: 'Ativar regra',
        });
        toggle.connect('notify::active', () =>
            this._update(rules => (rules[index].enabled = toggle.active)));

        row.add_suffix(flatButton('go-up-symbolic', 'Mover para cima',
            () => this._move(index, index - 1), index > 0));
        row.add_suffix(flatButton('go-down-symbolic', 'Mover para baixo',
            () => this._move(index, index + 1), index < count - 1));
        row.add_suffix(flatButton('document-edit-symbolic', 'Editar',
            () => editRule(this, rule, edited =>
                this._update(rules => (rules[index] = edited)))));
        row.add_suffix(flatButton('user-trash-symbolic', 'Remover',
            () => this._update(rules => rules.splice(index, 1))));
        row.add_suffix(toggle);

        const source = new Gtk.DragSource({actions: Gdk.DragAction.MOVE});
        source.connect('prepare', () => {
            const value = new GObject.Value();
            value.init(GObject.TYPE_INT);
            value.set_int(index);
            return Gdk.ContentProvider.new_for_value(value);
        });
        source.connect('drag-begin', () =>
            source.set_icon(new Gtk.WidgetPaintable({widget: row}), 0, 0));
        row.add_controller(source);

        const drop = Gtk.DropTarget.new(GObject.TYPE_INT, Gdk.DragAction.MOVE);
        drop.connect('drop', (_drop, from) => {
            if (from === index)
                return false;
            this._move(from, index);
            return true;
        });
        row.add_controller(drop);
        return row;
    }
});
