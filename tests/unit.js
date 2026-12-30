import System from 'system';

import {buildCommandArgv, buildDesktopArgv, formatArgs, isRoutableUrl, parseArgs}
    from '../app-link-router@nusbru.github.io/lib/exec.js';
import {findRule, ruleMatches, selectSource}
    from '../app-link-router@nusbru.github.io/lib/matching.js';
import {equal, summary, test} from './harness.js';

const URL = 'https://example.com/a?b=1&c=$(id);d';
const CHROMIUM = '/usr/bin/flatpak run --branch=stable --arch=x86_64 ' +
    '--command=/app/bin/chromium --file-forwarding org.chromium.Chromium @@u %U @@';

const slack = {appId: 'slack_slack.desktop', wmClass: 'Slack'};
const zapzap = {appId: 'com.rtosta.zapzap.desktop', wmClass: 'com.rtosta.zapzap'};
const chromium = {appId: 'org.chromium.Chromium.desktop', wmClass: 'chromium-browser'};

test('snap matches by desktop ID and by bare app_id', () => {
    const rule = {'desktop-id': 'slack_slack.desktop'};
    equal(ruleMatches(rule, slack), true);
    equal(ruleMatches(rule, {wmClass: 'slack'}), true);
});
test('flatpak matches by app_id only', () => {
    equal(ruleMatches({'desktop-id': 'com.rtosta.zapzap.desktop'},
        {wmClass: 'com.rtosta.zapzap'}), true);
});
test('app IDs that end in .desktop match', () => {
    equal(ruleMatches({'desktop-id': 'org.telegram.desktop.desktop'},
        {wmClass: 'org.telegram.desktop'}), true);
});
test('StartupWMClass is case-insensitive', () => {
    equal(ruleMatches({'wm-class': 'ORCA-IDE'}, {wmClass: 'orca-ide'}), true);
});
test('no implicit substring match', () => {
    equal(ruleMatches({'wm-class': 'code'}, {wmClass: 'opencode'}), false);
    equal(ruleMatches({pattern: 'code'}, {wmClass: 'opencode'}), false);
});
test('patterns support * and escape other metacharacters', () => {
    equal(ruleMatches({pattern: 'YT-*'}, {wmClass: 'yt-downloader'}), true);
    equal(ruleMatches({pattern: 'a.b'}, {wmClass: 'axb'}), false);
});
test('empty rules and empty windows never match', () => {
    equal(ruleMatches({pattern: '', 'desktop-id': '', 'wm-class': ''}, slack), false);
    equal(ruleMatches({pattern: '*'}, {wmClass: ''}), false);
    equal(ruleMatches({pattern: '*'}, null), false);
});
test('first enabled rule wins', () => {
    const rules = [
        {name: 'off', enabled: false, 'wm-class': 'Slack'},
        {name: 'first', enabled: true, pattern: 'sl*'},
        {name: 'second', enabled: true, 'wm-class': 'Slack'},
    ];
    equal(findRule(rules, slack).name, 'first');
    equal(findRule(rules, zapzap), null);
});

const pick = (current, previous, now = 10000) => selectSource({
    current, previous, now, browserIds: ['org.chromium.Chromium.desktop'],
})?.appId ?? null;

test('focused window is the source', () => {
    equal(pick({...slack, focusedAt: 9990}, {...zapzap, lostAt: 9990}), slack.appId);
});
test('a browser that just took focus yields to the previous window', () => {
    equal(pick({...chromium, focusedAt: 9900}, {...slack, lostAt: 9900}), slack.appId);
    equal(pick({...chromium, focusedAt: 5000}, {...slack, lostAt: 5000}), chromium.appId);
});
test('without focus, previous counts only while recent', () => {
    equal(pick(null, {...slack, lostAt: 9000}), slack.appId);
    equal(pick(null, {...slack, lostAt: 1000}), null);
    equal(pick(null, null), null);
});
test('portal dialogs defer to the window behind them', () => {
    equal(pick({wmClass: 'xdg-desktop-portal-gnome', focusedAt: 1000},
        {...zapzap, lostAt: 1000}), zapzap.appId);
});

test('flatpak Exec keeps forwarding markers and gets extra args first', () => {
    equal(buildDesktopArgv(CHROMIUM, ['--profile-directory=Profile 1'], URL).slice(-5), [
        'org.chromium.Chromium', '--profile-directory=Profile 1', '@@u', URL, '@@']);
});
test('native Exec', () => {
    equal(buildDesktopArgv('/usr/bin/brave-origin-stable %U', ['--incognito'], URL),
        ['/usr/bin/brave-origin-stable', '--incognito', URL]);
});
test('Exec with --, other field codes, %% and no URL code', () => {
    equal(buildDesktopArgv('app -- @@u %u @@', ['-x'], URL), ['app', '-x', '--', '@@u', URL, '@@']);
    equal(buildDesktopArgv('app %i --p=%% %u', [], URL), ['app', '--p=%', URL]);
    equal(buildDesktopArgv('app', ['50%u'], URL), ['app', '50%u', URL]);
});
test('replacement patterns in the URL stay literal', () => {
    equal(buildDesktopArgv('app %u', [], 'http://h/$&$1'), ['app', 'http://h/$&$1']);
    equal(buildCommandArgv(['app', '--u={url}'], 'http://h/$&'), ['app', '--u=http://h/$&']);
});
test('custom command appends the URL as a single argument', () => {
    equal(buildCommandArgv(['firefox', '-P', 'work'], URL), ['firefox', '-P', 'work', URL]);
});
test('URL validation', () => {
    for (const url of [URL, 'HTTP://x.y', 'https://x/"a\' b', 'http://[::1]:80/'])
        equal(isRoutableUrl(url), true);
    for (const url of ['file:///etc/passwd', 'javascript:alert(1)', '--incognito',
        'https://', 'http:foo', 'https://x/\n--y', '', undefined])
        equal(isRoutableUrl(url), false);
});
test('arguments round-trip through the text entry', () => {
    const args = ['--profile-directory=Profile 1', '-P', "it's"];
    equal(parseArgs(formatArgs(args)), args);
    equal(parseArgs('  '), []);
});

System.exit(summary());
