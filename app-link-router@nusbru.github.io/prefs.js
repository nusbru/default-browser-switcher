import Adw from 'gi://Adw?version=1';

import {ExtensionPreferences} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

import {GeneralPage} from './ui/generalPage.js';
import {RulesPage} from './ui/rulesPage.js';

export default class AppLinkRouterPreferences extends ExtensionPreferences {
    fillPreferencesWindow(window) {
        const settings = this.getSettings();
        const toast = title =>
            window.add_toast(new Adw.Toast({title, use_markup: false}));

        window.set_default_size(680, 720);
        window.add(new RulesPage(settings));
        window.add(new GeneralPage(settings, this.path, toast));
    }
}
