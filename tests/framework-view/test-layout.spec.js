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
        response.writeHead(body ? 200 : 404, { 'Content-Type': 'text/html' }).end(body);
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    origin = `http://127.0.0.1:${server.address().port}`;
});
test.beforeEach(() => { manifestStatus = 404; });
test.afterAll(() => server.close());

// Run the script the way consumers do, so the assertions cover the process exit code.
function validate(names, env = {}) {
    const args = ['run', '--file', script, '--', ...names.map(name => new URL(name, origin).href)];
    return new Promise(resolve => execFile('dotnet', args, { env: { ...process.env, GITHUB_ACTIONS: '', ...env } },
        (error, stdout, stderr) => resolve({ code: error ? error.code : 0, stdout, output: stdout + stderr })));
}

test('a clean layout and normal prose wrapping pass without warnings', async () => {
    const { code, output } = await validate(['/clean.html', '/prose.html']);
    expect(code, output).toBe(0);
    expect(output).not.toContain('warning: ');
    for (const name of ['/clean.html', '/prose.html']) {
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
    const { code, stdout, output } = await validate(['/desktop-wbr.html']);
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
    test(`a desktop blocking finding fails at 1280px: ${name}`, async () => {
        const { code, output } = await validate([name]);
        expect(code, output).not.toBe(0);
        expect(output).toContain(`${name} at 1280px: ${finding}`);
        expect(output).not.toContain('warning: ');
    });
}

test('mixed <wbr> and arbitrary mid-word breaks in one identifier fail on desktop without hiding the warning', async () => {
    const { code, output } = await validate(['/desktop-mixed-breaks.html']);
    expect(code, output).not.toBe(0);
    expect(output).toMatch(/^warning: .*at 1280px: Wrapped at <wbr> \(m\|N\) in "EnumNamingConvention"/m);
    expect(output).toMatch(/Exception: .*at 1280px: Arbitrary mid-word break \(.*\) in "EnumNamingConvention"/);
});

test('a mobile or tablet warning never suppresses a desktop failure', async () => {
    for (const names of [['/all-midword.html'], ['/mobile-wbr.html', '/desktop-midword-long.html']]) {
        const { code, output } = await validate(names);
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
