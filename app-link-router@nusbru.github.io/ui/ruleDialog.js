import Adw from 'gi://Adw?version=1';
import Gio from 'gi://Gio';
import GioUnix from 'gi://GioUnix';
import Gtk from 'gi://Gtk?version=4.0';

import {lookupApp, packageFormat} from '../lib/apps.js';
import {appImage, pickApp} from './appPicker.js';
import {TargetGroup} from './targetGroup.js';
import {pickWindow} from './windowPicker.js';

function linkRow(title, subtitle, onActivated) {
    const row = new Adw.ActionRow({title, subtitle, activatable: true});
    row.add_suffix(new Gtk.Image({icon_name: 'go-next-symbolic'}));
    row.connect('activated', onActivated);
    return row;
}

/** Create or edit a rule; onSaved receives the complete rule. */
export function editRule(parent, rule, onSaved) {
    const draft = {
        'enabled': true, 'name': '', 'desktop-id': '', 'wm-class': '', 'pattern': '',
        ...rule,
    };
    const dialog = new Adw.Dialog({
        title: rule ? 'Editar regra' : 'Nova regra',
        content_width: 520, content_height: 640,
    });
    const toasts = new Adw.ToastOverlay();
    const toast = title => toasts.add_toast(new Adw.Toast({title, use_markup: false}));

    const origin = new Adw.PreferencesGroup({
        title: 'Origem',
        description: 'O aplicativo em que o link é clicado',
    });
    const appRow = linkRow('Aplicativo', '', () => pickApp(dialog, setApp));
    appRow.use_markup = false;
    const wmClassRow = new Adw.EntryRow({title: 'wm_class / app_id'});
    const patternRow = new Adw.EntryRow({title: 'Padrão alternativo (aceita *)'});
    let icon = null;

    origin.add(appRow);
    origin.add(linkRow('Escolher janela aberta',
        'Para AppImages e apps fora da lista: abra o app antes',
        () => pickWindow(dialog, setWindow, toast)));
    origin.add(linkRow('Selecionar arquivo .desktop', '', openDesktopFile));
    origin.add(wmClassRow);
    origin.add(patternRow);

    const target = new TargetGroup({title: 'Destino'}, draft.target);
    const save = new Gtk.Button({label: 'Salvar', css_classes: ['suggested-action']});

    function sync() {
        const app = lookupApp(draft['desktop-id']);
        if (icon)
            appRow.remove(icon);
        icon = appImage(app);
        appRow.add_prefix(icon);
        if (app)
            appRow.subtitle = `${app.get_name()} (${packageFormat(app)})`;
        else
            appRow.subtitle = draft.name || draft['desktop-id'] || 'Nenhum selecionado';
        validate();
    }

    function validate() {
        const hasOrigin = draft['desktop-id'] || wmClassRow.text.trim() || patternRow.text.trim();
        save.sensitive = Boolean(hasOrigin && target.getTarget());
    }

    function setApp(app) {
        // Entries loaded from a file outside the standard folders have no ID.
        draft['desktop-id'] = app.get_id() ??
            Gio.File.new_for_path(app.get_filename()).get_basename();
        draft.name = app.get_name();
        wmClassRow.text = app.get_startup_wm_class() ?? '';
        sync();
    }

    function setWindow(window) {
        draft['desktop-id'] = window['app-id'];
        draft.name = window.name || window['wm-class'];
        wmClassRow.text = window['wm-class'];
        sync();
    }

    function openDesktopFile() {
        const filter = new Gtk.FileFilter({name: 'Atalhos de aplicativo (.desktop)'});
        filter.add_pattern('*.desktop');
        const filters = new Gio.ListStore({item_type: Gtk.FileFilter});
        filters.append(filter);
        const chooser = new Gtk.FileDialog({title: 'Selecionar .desktop', filters});
        chooser.open(parent.get_root(), null, (_chooser, result) => {
            let path;
            try {
                path = chooser.open_finish(result).get_path();
            } catch {
                return; // Dismissed
            }
            let app = null;
            try {
                app = GioUnix.DesktopAppInfo.new_from_filename(path);
            } catch {
                // Handled below
            }
            if (app)
                setApp(app);
            else
                toast('Este arquivo .desktop não é válido');
        });
    }

    wmClassRow.text = draft['wm-class'];
    patternRow.text = draft.pattern;
    wmClassRow.connect('changed', validate);
    patternRow.connect('changed', validate);
    target.connect('edited', validate);
    save.connect('clicked', () => {
        const wmClass = wmClassRow.text.trim();
        const pattern = patternRow.text.trim();
        dialog.close();
        onSaved({
            ...draft,
            'name': draft.name || wmClass || pattern,
            'wm-class': wmClass,
            pattern,
            'target': target.getTarget(),
        });
    });

    const cancel = new Gtk.Button({label: 'Cancelar'});
    cancel.connect('clicked', () => dialog.close());
    const header = new Adw.HeaderBar({show_start_title_buttons: false, show_end_title_buttons: false});
    header.pack_start(cancel);
    header.pack_end(save);

    const page = new Adw.PreferencesPage();
    page.add(origin);
    page.add(target);
    toasts.child = page;
    const view = new Adw.ToolbarView({content: toasts});
    view.add_top_bar(header);
    dialog.child = view;
    sync();
    dialog.present(parent);
}
