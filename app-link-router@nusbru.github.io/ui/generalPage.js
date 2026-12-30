import Adw from 'gi://Adw?version=1';
import Gio from 'gi://Gio';
import GObject from 'gi://GObject';

import {readFallback, writeFallback} from '../lib/rules.js';
import {activate, deactivate, installHandler, isActive} from '../lib/systemHandler.js';
import {TargetGroup} from './targetGroup.js';

export const GeneralPage = GObject.registerClass(
class GeneralPage extends Adw.PreferencesPage {
    constructor(settings, extensionPath, toast) {
        super({title: 'Geral', icon_name: 'preferences-system-symbolic'});
        this._settings = settings;
        this._extensionPath = extensionPath;
        this._toast = toast;
        this._fallbackGroup = null;

        const router = new Adw.PreferencesGroup({title: 'Roteador'});
        this._activeRow = new Adw.SwitchRow({
            title: 'Usar como navegador padrão do sistema',
            subtitle: 'Desligar restaura o navegador padrão anterior',
            active: isActive(),
        });
        this._activeRow.connect('notify::active', () => this._onToggled());
        router.add(this._activeRow);

        const debug = new Adw.SwitchRow({
            title: 'Registrar diagnóstico',
            subtitle: 'Grava aplicativo, regra e destino no journal, nunca o link',
        });
        settings.bind('debug', debug, 'active', Gio.SettingsBindFlags.DEFAULT);
        router.add(debug);

        this.add(router);
        this._showFallback();

        // An update may have dropped the script's executable bit.
        if (this._activeRow.active)
            this._try(() => installHandler(extensionPath));
    }

    _try(action) {
        try {
            action();
        } catch (e) {
            console.error(e);
            this._toast(e.message);
        }
    }

    _showFallback() {
        if (this._fallbackGroup)
            this.remove(this._fallbackGroup);
        this._fallbackGroup = new TargetGroup({
            title: 'Navegador padrão',
            description: 'Usado quando nenhuma regra corresponde',
        }, readFallback(this._settings));
        this._fallbackGroup.connect('edited', group => {
            const target = group.getTarget();
            if (target)
                writeFallback(this._settings, target);
        });
        this.add(this._fallbackGroup);
    }

    _onToggled() {
        const wanted = this._activeRow.active;
        if (wanted === isActive())
            return;
        this._try(() => {
            if (wanted) {
                activate(this._extensionPath, this._settings);
                this._showFallback();
            } else {
                deactivate(this._settings);
            }
        });
        this._activeRow.active = isActive();
    }
});
