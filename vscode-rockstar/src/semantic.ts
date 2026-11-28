// Turns Rockstar source into VS Code semantic tokens, using the Lezer parser
// and highlight tags from codemirror-lang-rockstar (a port of rockstar.peg).
// Nothing in here depends on the vscode module, so it can be tested in Node.
import { highlightTree, tagHighlighter, tags as t } from "@lezer/highlight"
// @ts-ignore - generated JS module, no type declarations
import { parser } from "../../codemirror-lang-rockstar/src/grammars/rockstar.js"

export const tokenTypes = [
	"variable", "parameter", "function", "number", "string",
	"comment", "operator", "keyword", "constant"
]
export const tokenModifiers = ["declaration", "defaultLibrary", "poetic", "controlFlow"]

// Lezer tag -> "type.modifier.modifier". More specific tags win over the
// base tags they're derived from, so e.g. function(variableName) beats variableName.
const highlighter = tagHighlighter([
	{ tag: t.variableName, class: "variable" },
	{ tag: t.self, class: "variable.defaultLibrary" },
	{ tag: t.special(t.variableName), class: "parameter.defaultLibrary" },
	{ tag: t.function(t.variableName), class: "function" },
	{ tag: t.function(t.definition(t.variableName)), class: "function.declaration" },
	{ tag: t.definition(t.variableName), class: "parameter.declaration" },
	{ tag: t.number, class: "number" },
	{ tag: t.special(t.number), class: "number.poetic" },
	{ tag: t.string, class: "string" },
	{ tag: t.special(t.string), class: "string.poetic" },
	{ tag: [t.bool, t.null, t.constant(t.string)], class: "constant" },
	{ tag: t.comment, class: "comment" },
	{ tag: t.operator, class: "operator" },
	{ tag: t.keyword, class: "keyword" },
	{ tag: t.controlKeyword, class: "keyword.controlFlow" },
])

export interface SemanticToken {
	line: number
	char: number
	length: number
	type: number
	modifiers: number
}

function encode(cls: string): { type: number, modifiers: number } | null {
	// If several tags matched, tagHighlighter joins classes with spaces; take the first.
	const [type, ...mods] = cls.split(" ")[0].split(".")
	const typeIndex = tokenTypes.indexOf(type)
	if (typeIndex < 0) return null
	let modifiers = 0
	for (const m of mods) {
		const i = tokenModifiers.indexOf(m)
		if (i >= 0) modifiers |= 1 << i
	}
	return { type: typeIndex, modifiers }
}

export function computeTokens(text: string): SemanticToken[] {
	const lineStarts = [0]
	for (let i = 0; i < text.length; i++) if (text[i] === "\n") lineStarts.push(i + 1)

	const result: SemanticToken[] = []
	const tree = parser.parse(text)
	let line = 0
	highlightTree(tree, highlighter, (from: number, to: number, cls: string) => {
		const enc = encode(cls)
		if (!enc) return
		// Tokens come in document order, so the line cursor only moves forward.
		while (line + 1 < lineStarts.length && lineStarts[line + 1] <= from) line++
		// Semantic tokens can't span lines: split block comments etc. per line.
		let start = from
		let l = line
		while (start < to) {
			const lineEnd = l + 1 < lineStarts.length ? lineStarts[l + 1] - 1 : text.length
			let end = Math.min(to, lineEnd)
			if (end > start && text[end - 1] === "\r") end--
			if (end > start) result.push({ line: l, char: start - lineStarts[l], length: end - start, ...enc })
			if (to <= lineEnd) break
			l++
			start = lineStarts[l]
		}
	})
	return result
}
