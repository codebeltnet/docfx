#:property PublishAot=false
#:package Microsoft.Playwright@1.65.2
using Microsoft.Playwright;

if (args.Length == 0) throw new ArgumentException("Supply at least one served documentation page URL.");
using var playwright = await Playwright.CreateAsync();
await using var browser = await playwright.Chromium.LaunchAsync();
foreach (var url in args)
{
    var page = await browser.NewPageAsync();
    foreach (var width in new[] { 390, 768, 1280 })
    {
        await page.SetViewportSizeAsync(width, 844);
        if (await page.GotoAsync(url) is not { Ok: true }) throw new Exception($"Cannot load {url}");
        await page.Locator("#breadcrumb a").First.WaitForAsync();
        var views = await page.EvaluateAsync<string[]>("""
            async () => {
                const response = await fetch('/framework-views.json');
                if (response.status === 404) return [];
                if (!response.ok) throw Error('Manifest HTTP ' + response.status);
                const manifest = await response.json();
                const views = Object.keys(manifest.views);
                if (!views.length) throw Error('Empty framework manifest');
                return location.pathname.startsWith(manifest.apiPath) ? views : [];
            }
            """);
        if (views.Length > 1)
        {
            var selector = page.Locator("#framework-view-select");
            await selector.Locator("option").Nth(views.Length - 1).WaitForAsync(new() { State = WaitForSelectorState.Attached });
            var options = await selector.EvaluateAsync<string[]>("s => Array.from(s.options, o => o.value)");
            if (!views.Order().SequenceEqual(options.Order())) throw new Exception($"Invalid framework choices at {url}");
        }
        var metrics = await page.EvaluateAsync<string>("""
            async () => {
                await document.fonts.ready;
                const root = document.documentElement;
                const content = document.querySelector('main > .content');
                const bar = content.querySelector('.actionbar');
                const rect = bar.getBoundingClientRect();
                const size = [root.scrollWidth, root.clientWidth, content.scrollWidth, content.clientWidth, rect.width, rect.height].join('/');
                if (root.scrollWidth > root.clientWidth || content.scrollWidth > content.clientWidth + 1 ||
                    rect.left < 0 || rect.right > root.clientWidth + 0.5 ||
                    !rect.height || rect.width < content.clientWidth - 1 ||
                    !document.querySelector('#breadcrumb').innerText.trim() ||
                    !bar.querySelector('button[aria-label]').ariaLabel ||
                    (innerWidth < 768 && content.clientWidth < root.clientWidth - 40))
                    throw Error('Invalid document/content/actionbar width/height: ' + size);
                for (const el of document.querySelectorAll('article .facts dt, article table th, article table td')) {
                    const text = el.textContent.trim();
                    if (!text || /\s/.test(text) || text.length > 20) continue;
                    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
                    const lines = [];
                    for (let node; (node = walker.nextNode()); ) {
                        if (!node.nodeValue.trim()) continue;
                        const range = document.createRange();
                        range.selectNodeContents(node);
                        for (const r of range.getClientRects()) {
                            if (r.width > 0 && r.height > 0 && !lines.some(y => Math.abs(y - r.top) < 2))
                                lines.push(r.top);
                        }
                    }
                    if (lines.length > 1)
                        throw Error(`Single word wrapped across ${lines.length} lines (${text})`);
                }
                return size;
            }
            """);
        Console.WriteLine($"{url} at {width}px: {metrics}");
    }
    await page.CloseAsync();
}
