// Pure matching logic: no GI imports, so it runs in the Shell, prefs and tests.

/** A browser focused more recently than this probably stole focus. */
export const FOCUS_STEAL_MS = 300;
/** How long the previous window stays relevant once nothing is focused. */
export const PREVIOUS_MAX_AGE_MS = 3000;

const TRANSIENT_IDS = new Set([
    'xdg-desktop-portal-gnome',
    'xdg-desktop-portal-gtk',
    'org.freedesktop.impl.portal.desktop.gnome',
    'org.freedesktop.impl.portal.desktop.gtk',
]);

/**
 * All comparable spellings of an identifier. The ".desktop" suffix is removed
 * in addition to (not instead of) the original, because it can be a genuine
 * part of an app ID, as in org.telegram.desktop.
 */
export function idVariants(id) {
    const base = (id ?? '').trim().toLowerCase();
    if (!base)
        return [];

    const variants = new Set([base]);
    if (base.endsWith('.desktop'))
        variants.add(base.slice(0, -'.desktop'.length));

    // Snap launchers are named <snap>_<app>; collapse slack_slack to slack.
    for (const variant of [...variants]) {
        const [snap, app, ...rest] = variant.split('_');
        if (rest.length === 0 && snap && snap === app)
            variants.add(snap);
    }
    return [...variants];
}

/** Every identifier the compositor reported for a window. */
export function windowIds(info) {
    if (!info)
        return new Set();
    return new Set([
        info.appId,
        info.wmClass,
        info.wmClassInstance,
        info.gtkAppId,
        info.sandboxedAppId,
    ].flatMap(idVariants));
}

function globToRegExp(pattern) {
    const escaped = pattern.trim()
        .replace(/[.+?^${}()|[\]\\]/g, '\\$&')
        .replace(/\*+/g, '.*');
    return new RegExp(`^${escaped}$`, 'i');
}

export function ruleMatches(rule, info) {
    const ids = windowIds(info);
    if (ids.size === 0)
        return false;

    const wanted = [rule['desktop-id'], rule['wm-class']].flatMap(idVariants);
    if (wanted.some(id => ids.has(id)))
        return true;

    if (!rule.pattern?.trim())
        return false;
    const regex = globToRegExp(rule.pattern);
    return [...ids].some(id => regex.test(id));
}

export function findRule(rules, info) {
    return rules.find(rule => rule.enabled !== false && ruleMatches(rule, info)) ?? null;
}

/** Windows that never are the origin of a link, such as portal dialogs. */
export function isTransient(info) {
    return [...windowIds(info)].some(id => TRANSIENT_IDS.has(id));
}

/**
 * Decide which window a link came from.
 *
 * @param {object} state
 * @param {?object} state.current - focused window, with focusedAt
 * @param {?object} state.previous - last relevant window, with lostAt
 * @param {number} state.now - same monotonic clock, in ms
 * @param {string[]} state.browserIds - desktop IDs used as targets
 */
export function selectSource({current, previous, now, browserIds}) {
    if (current && isTransient(current))
        return previous ?? null;

    if (windowIds(current).size > 0) {
        const browsers = new Set(browserIds.flatMap(idVariants));
        const justFocused = now - current.focusedAt < FOCUS_STEAL_MS;
        if (previous && justFocused &&
            [...windowIds(current)].some(id => browsers.has(id)))
            return previous;
        return current;
    }

    if (previous && now - previous.lostAt < PREVIOUS_MAX_AGE_MS)
        return previous;
    return null;
}
