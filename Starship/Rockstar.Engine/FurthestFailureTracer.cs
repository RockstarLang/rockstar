using Pegasus.Common;
using Pegasus.Common.Tracing;

namespace Rockstar.Engine;

/// <summary>
/// Pegasus tracer that records the furthest position the parser reached,
/// and which (human-meaningful) rules it was attempting there. Used to
/// relocate generic parse errors to where parsing actually broke down.
/// </summary>
public class FurthestFailureTracer : ITracer {
	private static readonly HashSet<string> meaningfulRules = new(StringComparer.OrdinalIgnoreCase) {
		"statement", "expression", "variable", "assignable"
	};

	private readonly HashSet<string> expected = new();

	public Cursor? Furthest { get; private set; }

	public IReadOnlyCollection<string> Expected => expected;

	private void Reached(Cursor cursor, string? rule) {
		if (Furthest == null || cursor.Location > Furthest.Location) {
			Furthest = cursor;
			expected.Clear();
		}
		if (rule != null && cursor.Location == Furthest.Location && meaningfulRules.Contains(rule)) expected.Add(rule);
	}

	public void TraceRuleEnter(string ruleName, Cursor cursor) => Reached(cursor, ruleName);

	public void TraceRuleExit<T>(string ruleName, Cursor cursor, IParseResult<T> parseResult) {
		if (parseResult != null) Reached(parseResult.EndCursor, null);
	}

	public void TraceCacheHit<T>(string ruleName, Cursor cursor, CacheKey cacheKey, IParseResult<T> parseResult) {
		if (parseResult != null) Reached(parseResult.EndCursor, null);
	}

	public void TraceCacheMiss(string ruleName, Cursor cursor, CacheKey cacheKey) { }

	public void TraceInfo(string ruleName, Cursor cursor, string info) { }
}
