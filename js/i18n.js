// All pages, including errors served at nested URLs, share the same dictionaries.
const I18n = (() => {
    'use strict';
    const script = new URL(document.currentScript.src);
    const picker = document.getElementById('languageSelect');
    const languages = new Set(Array.from(picker.options, option => option.value));
    const dictionaries = new Map();
    let messages = {};
    let revision = 0;

    function preferredLanguage() {
        try {
            const saved = localStorage.getItem('lang');
            if (languages.has(saved)) return saved;
        } catch {} // Browsers may block storage.
        for (const tag of navigator.languages?.length ? navigator.languages : [navigator.language]) {
            const [base, ...subtags] = tag.toLowerCase().split('-');
            if (base === 'zh') {
                if (subtags.includes('hans')) return 'zh-CN';
                return subtags.some(s => ['hant', 'tw', 'hk', 'mo'].includes(s)) ? 'zh-TW' : 'zh-CN';
            }
            if (languages.has(base)) return base;
        }
        return 'ko';
    }

    function load(lang) {
        if (!dictionaries.has(lang)) {
            const url = new URL('../locales/' + lang + '.json', script);
            url.search = script.search;
            const result = fetch(url, {cache: 'no-cache'}).then(async response => {
                if (!response.ok) throw new Error('Locale unavailable: ' + lang);
                const data = await response.json();
                if (!data || typeof data.language !== 'string') throw new Error('Invalid locale: ' + lang);
                return data;
            }).catch(error => {
                dictionaries.delete(lang);
                console.warn(error);
                return null;
            });
            dictionaries.set(lang, result);
        }
        return dictionaries.get(lang);
    }

    // Only explicit labels are translated. Never parse translation text as HTML.
    function translate(root) {
        for (const el of root.querySelectorAll('[data-i18n]')) {
            const key = el.dataset.i18n;
            const text = messages[key];
            if (typeof text !== 'string') continue;
            if (key.startsWith('terms.') && text.includes('**')) {
                const parts = text.split('**').map((part, i) => {
                    if (i % 2 === 0) return part;
                    const strong = document.createElement('strong');
                    strong.textContent = part;
                    return strong;
                });
                el.replaceChildren(...parts);
            } else {
                el.textContent = text.replace(/\{(amount|shown|total)\}/g, (_, name) => el.dataset[name] ?? '');
            }
        }
        for (const [suffix, attr] of [['title', 'title'], ['label', 'aria-label'], ['placeholder', 'placeholder'], ['content', 'content']]) {
            const source = 'data-i18n-' + suffix;
            for (const el of root.querySelectorAll('[' + source + ']')) {
                const value = messages[el.getAttribute(source)];
                if (typeof value === 'string') el.setAttribute(attr, value);
            }
        }
    }

    async function setLanguage(lang, remember) {
        if (!languages.has(lang)) return;
        const request = ++revision;
        const [base, chosen] = await Promise.all([load('ja'), load(lang)]);
        if (request !== revision) return;
        if (!chosen && (!base || remember)) {
            picker.value = document.documentElement.lang;
            return;
        }
        const active = chosen ? lang : 'ja';
        messages = { ...base, ...chosen };
        document.documentElement.lang = active;
        picker.value = active;
        const og = document.querySelector('meta[property="og:locale"]');
        if (og) og.content = {ko:'ko_KR', ja:'ja_JP', en:'en_US', 'zh-CN':'zh_CN', 'zh-TW':'zh_TW'}[active];
        translate(document);
        if (remember) {
            try { localStorage.setItem('lang', active); } catch {}
        }
    }

    function count(shown, total) {
        const el = document.getElementById('profileCount');
        Object.assign(el.dataset, { i18n: 'count', shown, total });
        el.textContent = (messages.count || '{shown} / {total}').replace('{shown}', shown).replace('{total}', total);
    }

    // These values are part of the editor's data format, not translated search keys.
    const labels = new Map([
        ['無料', 'free'], ['単体有料', 'paid'], ['アバター同梱', 'bundled'],
        ['未対応', 'unsupported'], ['不明', 'unknown'], ['もちふぃった～同梱', 'withTool'],
        ['アバター別梱', 'separate'], ['プロフィール一覧はダウンロードリンクをご参照', 'seeLink'],
        ['アバター同梱、もちふぃった～同梱', 'withBoth'], ['スプレッドシート', 'sheet'],
        ['Discordファンサーバー限定公開', 'fans'], ['Discord限定公開', 'discord']
    ]);

    function labelAttribute(value) {
        return labels.has(value) ? ' data-i18n="' + labels.get(value) + '"' : '';
    }

    picker.addEventListener('change', () => setLanguage(picker.value, true));
    const initial = preferredLanguage();
    picker.value = initial;
    setLanguage(initial, false);
    return {translate, count, labelAttribute};
})();
