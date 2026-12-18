namespace FrameworkFixture.Runtime;

/// <summary>
/// A shared widget. See <see cref="Companion"/>.
/// </summary>
/// <remarks>
/// <code>FrameworkFixture.Runtime.AVeryLongUnbrokenIdentifierThatMustNotDetermineTheWidthOfTheMobileActionBar</code>
/// External reference:
/// <a href="https://example.invalid/documentation/reference/very-long-external-url-segment-that-must-wrap-cleanly-across-mobile-viewports/index.html">https://example.invalid/documentation/reference/very-long-external-url-segment-that-must-wrap-cleanly-across-mobile-viewports/index.html</a>.
/// Related APIs:
/// <a href="FrameworkFixture.Runtime.ModernFeature.html">modern feature link</a>,
/// <a href="FrameworkFixture.Runtime.StandardFeature.html">standard feature link</a>,
/// <a href="FrameworkFixture.Runtime.LegacyFeature.html">legacy feature link</a>,
/// <a href="../modern/FrameworkFixture.ModernApi.Endpoint.html?source=remarks#details">Modern Endpoint link</a>,
/// <a href="../standard/FrameworkFixture.StandardApi.Adapter.html?source=remarks#details">Standard Adapter link</a>,
/// <a href="FrameworkFixture.Runtime.MissingPage.html">missing page link</a>.
/// </remarks>
public class Widget : System.Collections.Generic.SortedDictionary<string, Companion>, IExplicitGenericContract<string, Companion>
{
    /// <summary>Resets the widget.</summary>
    public void Reset() { }

#if NET11_0 || NET10_0 || NETSTANDARD2_1
    /// <summary>Resets a numbered widget.</summary>
    public void Reset(int number) { }
#endif

    /// <summary>Configures benchmark workspace options with a long PascalCase name.</summary>
    public void ConfigureBenchmarkWorkspace() { }

    /// <summary>Copies nested generic key-value pairs into a destination buffer.</summary>
    public void CopyTo(System.Collections.Generic.KeyValuePair<string, System.Collections.Generic.IReadOnlyList<Companion>>[] destination, int index) { }

    public void UndocumentedMember() { }

    void IExplicitGenericContract<string, Companion>.ApplyExplicitMapping(System.Collections.Generic.KeyValuePair<string, Companion> pair) { }
}

/// <summary>A generic interface for explicit implementation layout tests.</summary>
public interface IExplicitGenericContract<TKey, TValue>
{
    /// <summary>Applies an explicit mapping.</summary>
    void ApplyExplicitMapping(System.Collections.Generic.KeyValuePair<TKey, TValue> pair);
}

/// <summary>A companion for the widget.</summary>
public class Companion { }

#if NET11_0 || NET10_0
/// <summary>An API documented in two newer views.</summary>
public class ModernFeature { }
#endif

#if NETSTANDARD2_1 || NETSTANDARD2_0
/// <summary>An API documented only in .NET Standard views.</summary>
public class StandardFeature { }
#endif

#if NET48
/// <summary>An API documented in the .NET Framework view.</summary>
public class LegacyFeature { }
#endif
