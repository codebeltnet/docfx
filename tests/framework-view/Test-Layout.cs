#:property PublishAot=false
#:package Microsoft.Playwright@1.65.2
using Microsoft.Playwright;

if (args.Length == 0) throw new ArgumentException("Supply at least one framework API page URL.");
using var playwright = await Playwright.CreateAsync();
await using var browser = await playwright.Chromium.LaunchAsync();
foreach (var url in args)
{
    var page = await browser.NewPageAsync();
    // initializeSelector() adds no options when the site has only one framework,
    // so learn that once per URL instead of timing out on every viewport.
    bool? hasFrameworkOptions = null;
    foreach (var width in new[] { 390, 768, 1280 })
    {
        await page.SetViewportSizeAsync(width, 844);
        if (await page.GotoAsync(url) is not { Ok: true }) throw new Exception($"Cannot load {url}");
        await page.Locator("#breadcrumb a").First.WaitForAsync();
        if (hasFrameworkOptions != false)
        {
            var wait = new LocatorWaitForOptions { State = WaitForSelectorState.Attached };
            if (hasFrameworkOptions is null) wait.Timeout = 5000;
            try
            {
                await page.Locator("#framework-view-select option").First.WaitForAsync(wait);
                hasFrameworkOptions = true;
            }
            catch (TimeoutException)
            {
                if (hasFrameworkOptions is not null) throw;
                // No framework choice (single-framework site): continue without
                // waiting. A choice that appeared after the timeout also counts.
                hasFrameworkOptions = await page.Locator("#framework-view-select option").CountAsync() > 0;
            }
        }
        var metrics = await page.EvaluateAsync<string>("""
            async () => {
                await document.fonts.ready;
                const root = document.documentElement;
                const content = document.querySelector('main > .content');
                const bar = content.querySelector('.actionbar');
                const rect = bar.getBoundingClientRect();
                const size = [root.scrollWidth, content.clientWidth, rect.width, rect.height].join('/');
                if (root.scrollWidth > root.clientWidth || rect.left < 0 || rect.right > root.clientWidth + 0.5 ||
                    !rect.height || rect.width < content.clientWidth - 1 ||
                    !document.querySelector('#breadcrumb').innerText.trim() ||
                    !bar.querySelector('button[aria-label]').ariaLabel ||
                    (innerWidth < 768 && content.clientWidth < root.clientWidth - 40))
                    throw Error('Invalid document/content/actionbar width/height: ' + size);
                return size;
            }
            """);
        Console.WriteLine($"{url} at {width}px: {metrics}");
    }
    await page.CloseAsync();
}
