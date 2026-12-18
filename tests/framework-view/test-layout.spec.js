const { test, expect } = require('@playwright/test');
const { execFile } = require('node:child_process');
const http = require('node:http');
const path = require('node:path');

const script = path.resolve(__dirname, '../../tools/Test-Layout.cs');
const mobile = '@media (max-width: 767.98px)';
const belowDesktop = '@media (max-width: 991.98px)';
const tablet = '@media (min-width: 768px) and (max-width: 991.98px)';
const desktop = '@media (min-width: 992px)';
const narrow = 'td { display: block; width: 6rem; overflow-wrap: break-word; }';
const chop = 'td { display: block; width: 4rem; overflow-wrap: anywhere; }';
const overflow = 'article { width: 200vw; }';
const manifest = JSON.stringify({ apiPath: '/broken/', views: {} });

const render = (style = '', cell = 'Json<wbr>Converter<wbr>Factory') => `<!DOCTYPE html><html><head><style>
    body { margin: 0; font: 16px monospace; }
    .actionbar { height: 40px; }
    #breadcrumb a { display: inline-block; width: 4rem; height: 1rem; }
    ${style}
</style></head><body><main><div class="content">
    <div class="actionbar"><button aria-label="Table of contents">=</button></div>
    <nav id="breadcrumb"><a href="/"><span>Home</span></a></nav>
    <article><table><tr><td>${cell}</td></tr></table></article>
</div></main></body></html>`;

const pages = {
    '/clean.html': render(),
    '/prose.html': render('td { display: block; width: 12rem; }', '<p>Gets a non-empty <a href="#">Stream</a> <a href="#">Buffer</a> value.</p><p>Second paragraph.</p>'),
    '/cjk-prose.html': render('td { display: block; width: 10rem; }', '<p>日本語のドキュメント説明文が複数行に折り返されます。</p><p>中文说明文本在桌面表格单元格中正常换行显示。</p>'),
    '/sup-sub.html': render('td { display: block; width: 14rem; } sub, sup { position: relative; font-size: 0.75em; line-height: 0; vertical-align: baseline; } sub { bottom: -0.25em; } sup { top: -0.5em; }', '<p>Water (H<sub>2</sub>O) and complexity O(n<sup>2</sup>) fit on one line or wrap cleanly between words.</p>'),
    '/sup-sub-default.html': render('', 'H<sub>2</sub>O and x<sup>2</sup>y'),
    '/mobile-wbr.html': render(`${mobile} { ${narrow} }`),
    '/tablet-wbr.html': render(`${tablet} { ${narrow} }`),
    '/desktop-wbr.html': render(`${desktop} { td { display: block; width: 7rem; overflow-wrap: break-word; } }`, 'EnumNaming<wbr>Convention'),
    '/mobile-overflow.html': render(`${mobile} { ${overflow} }`),
    '/tablet-overflow.html': render(`${tablet} { ${overflow} }`),
    '/mobile-both.html': render(`${mobile} { ${narrow} ${overflow} }`),
    '/tablet-midword.html': render(`${tablet} { ${chop} }`, 'BenchmarkWorkspaceOptions'),
    '/desktop-midword-short.html': render(`${desktop} { ${chop} }`, 'Namespace:'),
    '/desktop-midword-long.html': render(`${desktop} { td { display: block; width: 9rem; overflow-wrap: anywhere; } }`, 'BenchmarkWorkspaceOptions'),
    '/desktop-mixed-breaks.html': render(`${desktop} { td { display: block; width: 6rem; overflow-wrap: anywhere; } }`, 'Enum<wbr>NamingConvention'),
    '/desktop-overflow.html': render(`${desktop} { ${overflow} }`),
    '/all-midword.html': render(chop, 'BenchmarkWorkspaceOptions'),
    '/mobile-no-breadcrumb.html': render(`${mobile} { #breadcrumb span { display: none; } ${narrow} }`),
    '/mobile-no-actionbar.html': render(`${mobile} { .actionbar { height: 0; } }`),
    '/mobile-offscreen-actionbar.html': render(`${mobile} { .actionbar { position: relative; left: 200vw; } }`),
    '/desktop-no-breadcrumb.html': render(`${belowDesktop} { ${overflow} } ${desktop} { #breadcrumb span { display: none; } }`),
    '/no-content.html': render().replace('class="content"', 'class="other"'),
    '/broken/manifest.html': render()
};

let server;
let origin;
let manifestStatus;

test.setTimeout(120_000);
test.beforeAll(async () => {
    server = http.createServer((request, response) => {
        if (request.url === '/framework-views.json') return response.writeHead(manifestStatus).end(manifest);
        const body = pages[request.url];
        response.writeHead(body ? 200 : 404, { 'Content-Type': 'text/html; charset=utf-8' }).end(body);
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    origin = `http://127.0.0.1:${server.address().port}`;
});
test.beforeEach(() => { manifestStatus = 404; });
test.afterAll(() => server.close());

// Run the script the way consumers do, so the assertions cover the process exit code.
function validateRaw(cliArgs, env = {}) {
    const args = ['run', '--file', script, '--', ...cliArgs];
    return new Promise(resolve => execFile('dotnet', args, { env: { ...process.env, GITHUB_ACTIONS: '', ...env } },
        (error, stdout, stderr) => resolve({ code: error ? error.code : 0, stdout, output: stdout + stderr })));
}

function validate(names, env = {}, extraArgs = []) {
    return validateRaw([...extraArgs, ...names.map(name => new URL(name, origin).href)], env);
}

test('a clean layout, normal prose, CJK prose, and inline superscripts/subscripts pass without warnings', async () => {
    const names = ['/clean.html', '/prose.html', '/cjk-prose.html', '/sup-sub.html', '/sup-sub-default.html'];
    const { code, output } = await validate(names);
    expect(code, output).toBe(0);
    expect(output).not.toContain('warning: ');
    for (const name of names) {
        for (const width of [390, 768, 1280]) expect(output).toContain(`${name} at ${width}px: `);
    }
});

test('cosmetic findings below 992px warn, list every finding and pass', async () => {
    const { code, stdout, output } = await validate([
        '/mobile-wbr.html',
        '/mobile-overflow.html',
        '/mobile-both.html',
        '/tablet-wbr.html',
        '/tablet-overflow.html',
        '/tablet-midword.html'
    ]);
    expect(code, output).toBe(0);
    const warnings = stdout.split(/\r?\n/).filter(line => line.startsWith('warning: '));
    expect(warnings).toHaveLength(6);
    expect(warnings[0]).toContain('/mobile-wbr.html at 390px: Wrapped at <wbr>');
    expect(warnings[1]).toContain('/mobile-overflow.html at 390px: Invalid document/content/actionbar width/height: ');
    expect(warnings[2]).toMatch(/mobile-both\.html at 390px: Invalid document.*; Wrapped at <wbr>/);
    expect(warnings[3]).toContain('/tablet-wbr.html at 768px: Wrapped at <wbr>');
    expect(warnings[4]).toContain('/tablet-overflow.html at 768px: Invalid document/content/actionbar width/height: ');
    expect(warnings[5]).toContain('/tablet-midword.html at 768px: Arbitrary mid-word break');
});

test('legitimate <wbr> breaks are advisory at desktop width too', async () => {
    const { code, stdout, output } = await validate(['/desktop-wbr.html'], {}, ['--strict-layout']);
    expect(code, output).toBe(0);
    const warnings = stdout.split(/\r?\n/).filter(line => line.startsWith('warning: '));
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toContain('/desktop-wbr.html at 1280px: Wrapped at <wbr> (g|C) in "EnumNamingConvention"');
});

test('advisory warnings become GitHub annotations in a workflow', async () => {
    const { code, stdout, output } = await validate(['/mobile-wbr.html'], { GITHUB_ACTIONS: 'true' });
    expect(code, output).toBe(0);
    expect(stdout).toMatch(/^::warning title=Layout::http.*at 390px: Wrapped at <wbr>/m);
});

for (const [name, finding] of [
    ['/desktop-midword-short.html', 'Arbitrary mid-word break'],
    ['/desktop-midword-long.html', 'Arbitrary mid-word break'],
    ['/desktop-overflow.html', 'Invalid document/content/actionbar']
]) {
    test(`a desktop finding fails with --strict-layout at 1280px: ${name}`, async () => {
        const { code, output } = await validate([name], {}, ['--strict-layout']);
        expect(code, output).not.toBe(0);
        expect(output).toContain(`${name} at 1280px: ${finding}`);
        expect(output).not.toContain('warning: ');
    });
}

test('mixed <wbr> and arbitrary mid-word breaks in one identifier fail on desktop without hiding the warning', async () => {
    const { code, output } = await validate(['/desktop-mixed-breaks.html'], {}, ['--strict-layout']);
    expect(code, output).not.toBe(0);
    expect(output).toMatch(/^warning: .*at 1280px: Wrapped at <wbr> \(m\|N\) in "EnumNamingConvention"/m);
    expect(output).toMatch(/Exception: .*at 1280px: Arbitrary mid-word break \(.*\) in "EnumNamingConvention"/);
});

test('a mobile or tablet warning never suppresses a desktop failure', async () => {
    for (const names of [['/all-midword.html'], ['/mobile-wbr.html', '/desktop-midword-long.html']]) {
        const { code, output } = await validate(names, {}, ['--strict-layout']);
        expect(code, output).not.toBe(0);
        expect(output).toMatch(/^warning: .*at 390px: /m);
        expect(output).toMatch(/Exception: .*at 1280px: Arbitrary mid-word break/);
    }
});

for (const [name, reason] of [
    ['/mobile-no-breadcrumb.html', 'Missing breadcrumb or actionbar content'],
    ['/mobile-no-actionbar.html', 'Missing breadcrumb or actionbar content'],
    ['/mobile-offscreen-actionbar.html', 'Missing breadcrumb or actionbar content'],
    ['/missing.html', 'Cannot load'],
    ['/no-content.html', 'TypeError'],
    ['/broken/manifest.html', 'Empty framework manifest'],
    ['http://127.0.0.1:1/', 'ERR_']
]) {
    test(`a functional or infrastructure failure on mobile still fails: ${name}`, async () => {
        manifestStatus = name.startsWith('/broken') ? 200 : 404;
        const { code, output } = await validate([name]);
        expect(code, output).not.toBe(0);
        expect(output).toContain(reason);
        expect(output).not.toContain('at 768px');
    });
}

test('desktop cosmetic findings become warnings and exit 0 by default across multiple URLs', async () => {
    const names = [
        '/desktop-midword-short.html',
        '/desktop-midword-long.html',
        '/desktop-overflow.html',
        '/desktop-mixed-breaks.html',
        '/all-midword.html'
    ];
    const { code, stdout, output } = await validate(names);
    expect(code, output).toBe(0);
    const warnings = stdout.split(/\r?\n/).filter(line => line.startsWith('warning: '));
    expect(warnings).toHaveLength(7);
    expect(warnings[0]).toContain('/desktop-midword-short.html at 1280px: Arbitrary mid-word break');
    expect(warnings[1]).toContain('/desktop-midword-long.html at 1280px: Arbitrary mid-word break');
    expect(warnings[2]).toContain('/desktop-overflow.html at 1280px: Invalid document/content/actionbar width/height: ');
    expect(warnings[3]).toMatch(/desktop-mixed-breaks\.html at 1280px: Arbitrary mid-word break .*; Wrapped at <wbr> \(m\|N\) in "EnumNamingConvention"/);
    expect(warnings[4]).toContain('/all-midword.html at 390px: Arbitrary mid-word break');
    expect(warnings[5]).toContain('/all-midword.html at 768px: Arbitrary mid-word break');
    expect(warnings[6]).toContain('/all-midword.html at 1280px: Arbitrary mid-word break');
    for (const name of names) {
        for (const width of [390, 768, 1280]) expect(output).toContain(`${name} at ${width}px: `);
    }
});

test('advisory desktop warnings become GitHub annotations by default', async () => {
    const { code, stdout, output } = await validate(['/desktop-overflow.html', '/desktop-wbr.html'], { GITHUB_ACTIONS: 'true' });
    expect(code, output).toBe(0);
    expect(stdout).toMatch(/^::warning title=Layout::http.*\/desktop-overflow\.html at 1280px: Invalid document\/content\/actionbar/m);
    expect(stdout).toMatch(/^::warning title=Layout::http.*\/desktop-wbr\.html at 1280px: Wrapped at <wbr> \(g\|C\) in "EnumNamingConvention"/m);
});

test('mobile and tablet findings remain advisory with --strict-layout', async () => {
    const { code, stdout, output } = await validate(['/mobile-overflow.html', '/tablet-midword.html', '/mobile-wbr.html'], {}, ['--strict-layout']);
    expect(code, output).toBe(0);
    const warnings = stdout.split(/\r?\n/).filter(line => line.startsWith('warning: '));
    expect(warnings).toHaveLength(3);
    expect(warnings[0]).toContain('/mobile-overflow.html at 390px: Invalid document/content/actionbar width/height: ');
    expect(warnings[1]).toContain('/tablet-midword.html at 768px: Arbitrary mid-word break');
    expect(warnings[2]).toContain('/mobile-wbr.html at 390px: Wrapped at <wbr>');
});

for (const [name, reason] of [
    ['/mobile-no-breadcrumb.html', 'Missing breadcrumb or actionbar content'],
    ['/mobile-no-actionbar.html', 'Missing breadcrumb or actionbar content'],
    ['/mobile-offscreen-actionbar.html', 'Missing breadcrumb or actionbar content'],
    ['/missing.html', 'Cannot load'],
    ['/no-content.html', 'TypeError'],
    ['/broken/manifest.html', 'Empty framework manifest'],
    ['http://127.0.0.1:1/', 'ERR_']
]) {
    test(`a functional or infrastructure failure remains blocking with --strict-layout: ${name}`, async () => {
        manifestStatus = name.startsWith('/broken') ? 200 : 404;
        const { code, output } = await validate([name], {}, ['--strict-layout']);
        expect(code, output).not.toBe(0);
        expect(output).toContain(reason);
    });
}

test('mixed cosmetic warnings and functional failures remain blocking by default', async () => {
    const single = await validate(['/desktop-no-breadcrumb.html']);
    expect(single.code, single.output).not.toBe(0);
    expect(single.output).toMatch(/^warning: .*\/desktop-no-breadcrumb\.html at 390px: Invalid document/m);
    expect(single.output).toMatch(/^warning: .*\/desktop-no-breadcrumb\.html at 768px: Invalid document/m);
    expect(single.output).toContain('Missing breadcrumb or actionbar content');

    const multi = await validate(['/desktop-overflow.html', '/mobile-no-breadcrumb.html']);
    expect(multi.code, multi.output).not.toBe(0);
    expect(multi.output).toMatch(/^warning: .*\/desktop-overflow\.html at 1280px: Invalid document/m);
    expect(multi.output).toContain('Missing breadcrumb or actionbar content');
});

test('invalid arguments fail without silently disabling validation', async () => {
    const cleanUrl = new URL('/clean.html', origin).href;
    for (const [cliArgs, expected] of [
        [[], 'Supply at least one served documentation page URL.'],
        [['--strict-layout'], 'Supply at least one served documentation page URL.'],
        [['--advisory-layout', cleanUrl], 'Unknown argument: --advisory-layout'],
        [['--unknown-flag', cleanUrl], 'Unknown argument: --unknown-flag'],
        [['--strict-layout=true', cleanUrl], 'Unknown argument: --strict-layout=true'],
        [['strict-layout', cleanUrl], 'Invalid documentation page URL: strict-layout']
    ]) {
        const { code, output } = await validateRaw(cliArgs);
        expect(code, output).not.toBe(0);
        expect(output).toContain(expected);
    }
});
