#:property PublishAot=false
#:package Microsoft.Playwright@1.65.2
using Microsoft.Playwright;

var advisoryLayout = false;
var urls = new List<string>();
foreach (var arg in args)
{
    if (arg == "--advisory-layout")
    {
        advisoryLayout = true;
    }
    else if (arg.StartsWith('-'))
    {
        throw new ArgumentException($"Unknown argument: {arg}");
    }
    else if (!Uri.TryCreate(arg, UriKind.Absolute, out var uri) ||
        (uri.Scheme != Uri.UriSchemeHttp && uri.Scheme != Uri.UriSchemeHttps))
    {
        throw new ArgumentException($"Invalid documentation page URL: {arg}");
    }
    else
    {
        urls.Add(arg);
    }
}
if (urls.Count == 0) throw new ArgumentException("Supply at least one served documentation page URL.");
// Presentation findings below desktop width and legitimate <wbr> breaks are advisory.
// Desktop overflow/sizing and arbitrary mid-word breaks fail by default, or warn when --advisory-layout is supplied.
// Functional and infrastructure errors always fail the run at every viewport.
const int DesktopWidth = 992;
var warning = Environment.GetEnvironmentVariable("GITHUB_ACTIONS") == "true" ? "::warning title=Layout::" : "warning: ";
using var playwright = await Playwright.CreateAsync();
await using var browser = await playwright.Chromium.LaunchAsync();
foreach (var url in urls)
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
        var result = await page.EvaluateAsync<LayoutEvaluation>("""
            async () => {
                await document.fonts.ready;
                const root = document.documentElement;
                const content = document.querySelector('main > .content');
                const bar = content.querySelector('.actionbar');
                const rect = bar.getBoundingClientRect();
                const size = [root.scrollWidth, root.clientWidth, content.scrollWidth, content.clientWidth, rect.width, rect.height].join('/');
                if (!rect.height || rect.right <= 0 || rect.left >= root.clientWidth ||
                    !document.querySelector('#breadcrumb').innerText.trim() ||
                    !bar.querySelector('button[aria-label]').ariaLabel)
                    throw Error('Missing breadcrumb or actionbar content: ' + size);
                const cosmetic = [];
                const advisory = [];
                if (root.scrollWidth > root.clientWidth || content.scrollWidth > content.clientWidth + 1 ||
                    rect.left < 0 || rect.right > root.clientWidth + 0.5 ||
                    rect.width < content.clientWidth - 1 ||
                    (innerWidth < 768 && content.clientWidth < root.clientWidth - 40))
                    cosmetic.push('Invalid document/content/actionbar width/height: ' + size);

                const wordChar = /[\p{L}\p{N}_]/u;
                const naturalBreakChar = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Bopomofo}\p{Script=Yi}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}]/u;
                const softBreak = /[\s\u00AD\u200B]/;
                const charRect = (node, index) => {
                    const r = document.createRange();
                    r.setStart(node, index);
                    r.setEnd(node, index + 1);
                    return r.getBoundingClientRect();
                };
                const isNewLine = (prevRect, nextRect, rtl) => {
                    const sameHorizontalFlow = rtl
                        ? nextRect.right <= prevRect.left + 1
                        : nextRect.left >= prevRect.right - 1;
                    if (sameHorizontalFlow) return false;
                    return nextRect.top >= prevRect.bottom - 2 ||
                        (nextRect.top >= prevRect.top + 2 &&
                            (Math.min(prevRect.bottom, nextRect.bottom) - Math.max(prevRect.top, nextRect.top)) <= Math.min(prevRect.height, nextRect.height) * 0.5);
                };
                const closestBlock = (node, rootEl) => {
                    for (let p = node.parentElement; p && p !== rootEl; p = p.parentElement) {
                        const d = getComputedStyle(p).display;
                        if (d !== 'inline' && d !== 'contents') return p;
                    }
                    return rootEl;
                };
                const betweenKind = (aNode, aOffset, bNode, bOffset, rootEl) => {
                    if (closestBlock(aNode, rootEl) !== closestBlock(bNode, rootEl)) return 'block';
                    const r = document.createRange();
                    r.setStart(aNode, aOffset);
                    r.setEnd(bNode, bOffset);
                    const frag = r.cloneContents();
                    if (frag.querySelector('wbr') !== null) return 'wbr';
                    if (frag.querySelector('br') !== null || softBreak.test(frag.textContent)) return 'space';
                    return 'none';
                };
                const classifyBoundary = (prevCh, nextCh, kind, midBreaks, wbrBreaks) => {
                    if (kind === 'wbr') {
                        wbrBreaks.push(`${prevCh}|${nextCh}`);
                    } else if (kind === 'none' && !softBreak.test(prevCh) && !softBreak.test(nextCh) &&
                        !naturalBreakChar.test(prevCh) && !naturalBreakChar.test(nextCh) &&
                        wordChar.test(prevCh) && wordChar.test(nextCh)) {
                        midBreaks.push(`${prevCh}|${nextCh}`);
                    }
                };

                for (const el of document.querySelectorAll('article .facts dt, article table th, article table td')) {
                    const text = el.textContent.trim();
                    if (!text) continue;
                    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
                    const nodes = [];
                    const lineTops = [];
                    for (let node; (node = walker.nextNode()); ) {
                        if (!node.nodeValue.trim()) continue;
                        const r = document.createRange();
                        r.selectNodeContents(node);
                        const rects = Array.from(r.getClientRects()).filter(x => x.width > 0 && x.height > 0);
                        if (!rects.length) continue;
                        nodes.push({ node, rects });
                        for (const x of rects) {
                            if (!lineTops.some(y => Math.abs(y - x.top) < 2)) lineTops.push(x.top);
                        }
                    }
                    if (lineTops.length <= 1) continue;

                    const rtl = getComputedStyle(el).direction === 'rtl';
                    const midBreaks = [];
                    const wbrBreaks = [];
                    let prevVisible = null;

                    for (const { node, rects } of nodes) {
                        const value = node.nodeValue;
                        // Find first and last rendered (non-zero-size) characters in this text node.
                        let firstIdx = 0;
                        while (firstIdx < value.length) {
                            const cr = charRect(node, firstIdx);
                            if (cr.width > 0 && cr.height > 0) break;
                            firstIdx++;
                        }
                        if (firstIdx >= value.length) continue;

                        let lastIdx = value.length - 1;
                        while (lastIdx > firstIdx) {
                            const cr = charRect(node, lastIdx);
                            if (cr.width > 0 && cr.height > 0) break;
                            lastIdx--;
                        }

                        const firstRect = charRect(node, firstIdx);
                        if (prevVisible && isNewLine(prevVisible.rect, firstRect, rtl)) {
                            const kind = betweenKind(prevVisible.node, prevVisible.index + 1, node, firstIdx, el);
                            classifyBoundary(prevVisible.ch, value[firstIdx], kind, midBreaks, wbrBreaks);
                        }

                        // If this text node spans multiple lines, find exact line-change indices via binary search.
                        const distinctNodeLines = [];
                        for (const x of rects) {
                            if (!distinctNodeLines.some(y => Math.abs(y - x.top) < 2)) distinctNodeLines.push(x.top);
                        }
                        if (distinctNodeLines.length > 1) {
                            let curIdx = firstIdx;
                            let curTop = firstRect.top;
                            while (curIdx < lastIdx) {
                                // Binary search for first character in (curIdx, lastIdx] on a different line.
                                let lo = curIdx + 1;
                                let hi = lastIdx;
                                let found = -1;
                                while (lo <= hi) {
                                    const mid = (lo + hi) >> 1;
                                    // Scan forward from mid if mid is zero-width (collapsed whitespace).
                                    let probe = mid;
                                    let pr = charRect(node, probe);
                                    while (probe < hi && (pr.width === 0 || pr.height === 0)) {
                                        probe++;
                                        pr = charRect(node, probe);
                                    }
                                    if (pr.width > 0 && pr.height > 0 && Math.abs(pr.top - curTop) >= 2) {
                                        found = probe;
                                        hi = mid - 1;
                                    } else {
                                        lo = probe + 1;
                                    }
                                }
                                if (found === -1) break;
                                const prevCh = value[found - 1];
                                const nextCh = value[found];
                                classifyBoundary(prevCh, nextCh, 'none', midBreaks, wbrBreaks);
                                curIdx = found;
                                curTop = charRect(node, curIdx).top;
                            }
                        }

                        prevVisible = {
                            node,
                            index: lastIdx,
                            ch: value[lastIdx],
                            rect: charRect(node, lastIdx)
                        };
                    }

                    const snippet = text.replace(/\s+/g, ' ').slice(0, 80);
                    if (midBreaks.length)
                        cosmetic.push(`Arbitrary mid-word break (${midBreaks.join(', ')}) in "${snippet}"`);
                    if (wbrBreaks.length)
                        advisory.push(`Wrapped at <wbr> (${wbrBreaks.join(', ')}) in "${snippet}"`);
                }

                return { size, cosmetic, advisory };
            }
            """);

        var treatCosmeticAsAdvisory = advisoryLayout || width < DesktopWidth;
        var warnings = treatCosmeticAsAdvisory
            ? result.Cosmetic.Concat(result.Advisory).ToArray()
            : result.Advisory;
        if (warnings.Length > 0)
            Console.WriteLine($"{warning}{url} at {width}px: {string.Join("; ", warnings)}");
        if (!treatCosmeticAsAdvisory && result.Cosmetic.Length > 0)
            throw new Exception($"{url} at {width}px: {string.Join("; ", result.Cosmetic)}");
        Console.WriteLine($"{url} at {width}px: {result.Size}");
    }
    await page.CloseAsync();
}

sealed class LayoutEvaluation
{
    public string Size { get; set; } = "";
    public string[] Cosmetic { get; set; } = [];
    public string[] Advisory { get; set; } = [];
}
