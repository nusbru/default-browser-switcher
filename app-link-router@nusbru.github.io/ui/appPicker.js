import Adw from 'gi://Adw?version=1';
import Gio from 'gi://Gio';
import Gtk from 'gi://Gtk?version=4.0';

import {listApps, listBrowsers, packageFormat} from '../lib/apps.js';

const FALLBACK_ICON = Gio.ThemedIcon.new('application-x-executable');

export function appImage(app, size = 32) {
    return new Gtk.Image({gicon: app?.get_icon() ?? FALLBACK_ICON, pixel_size: size});
}

/**
 * Searchable list dialog.
 *
 * @param {Gtk.Widget} parent
 * @param {string} title
 * @param {{title: string, subtitle: string, app: ?object, value: any}[]} items
 * @param {(value: any) => void} onPicked
 */
export function pickFromList(parent, title, items, onPicked) {
    const dialog = new Adw.Dialog({title, content_width: 460, content_height: 560});
    const search = new Gtk.SearchEntry({
        placeholder_text: 'Pesquisar',
        margin_start: 12, margin_end: 12, margin_top: 6, margin_bottom: 6,
    });
    const list = new Gtk.ListBox({
        selection_mode: Gtk.SelectionMode.NONE,
        valign: Gtk.Align.START,
        css_classes: ['boxed-list'],
        margin_start: 12, margin_end: 12, margin_top: 6, margin_bottom: 12,
    });
    list.set_placeholder(new Gtk.Label({
        label: 'Nenhum resultado', margin_top: 24, margin_bottom: 24,
    }));

    const itemOf = new Map();
    for (const item of items) {
        const row = new Adw.ActionRow({
            title: item.title,
            subtitle: item.subtitle,
            use_markup: false,
            activatable: true,
        });
        row.add_prefix(appImage(item.app));
        itemOf.set(row, item);
        list.append(row);
    }

    list.set_filter_func(row => {
        const {title: name, subtitle} = itemOf.get(row);
        return `${name} ${subtitle}`.toLowerCase().includes(search.text.trim().toLowerCase());
    });
    search.connect('search-changed', () => list.invalidate_filter());
    list.connect('row-activated', (_list, row) => {
        dialog.close();
        onPicked(itemOf.get(row).value);
    });

    const view = new Adw.ToolbarView({
        content: new Gtk.ScrolledWindow({child: list, hscrollbar_policy: Gtk.PolicyType.NEVER}),
    });
    view.add_top_bar(new Adw.HeaderBar());
    view.add_top_bar(search);
    dialog.child = view;
    dialog.focus_widget = search;
    dialog.present(parent);
}

function toItems(apps) {
    return apps.map(app => ({
        title: app.get_name(),
        subtitle: `${packageFormat(app)} · ${app.get_id()}`,
        app,
        value: app,
    }));
}

export function pickApp(parent, onPicked) {
    pickFromList(parent, 'Escolher aplicativo', toItems(listApps()), onPicked);
}

export function pickBrowser(parent, onPicked) {
    pickFromList(parent, 'Escolher navegador', toItems(listBrowsers()), onPicked);
}
