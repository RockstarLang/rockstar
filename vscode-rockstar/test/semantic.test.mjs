import { test } from "node:test"
import assert from "node:assert/strict"
import { createRequire } from "node:module"
import { readFileSync, readdirSync, statSync } from "node:fs"
import { join } from "node:path"

const require = createRequire(import.meta.url)
const { computeTokens, tokenTypes, tokenModifiers } = require("../dist/semantic.cjs")

// Decode tokens back into { text, kind } pairs, e.g. { text: "Midnight", kind: "function.declaration" }
function decode(source) {
	const lines = source.split("\n")
	return computeTokens(source).map(tok => {
		const mods = tokenModifiers.filter((_, i) => tok.modifiers & (1 << i))
		return {
			text: lines[tok.line].substr(tok.char, tok.length),
			kind: [tokenTypes[tok.type], ...mods].join(".")
		}
	})
}

function kindOf(source, text) {
	const tok = decode(source).find(t => t.text === text)
	assert.ok(tok, `no token for "${text}" in: ${JSON.stringify(decode(source))}`)
	return tok.kind
}

test("function definitions and parameters", () => {
	const src = "Midnight takes your heart and your soul\nGive back your heart\n\nSay Midnight taking 1, 2\n"
	assert.equal(kindOf(src, "Midnight"), "function.declaration")
	assert.equal(kindOf(src, "takes"), "keyword")
	assert.equal(kindOf(src, "your heart"), "parameter.declaration")
})

test("poetic literals", () => {
	const src = "My dreams are like a superhero\nTommy says we got a lotta love\n"
	assert.equal(kindOf(src, "superhero"), "number.poetic")
	assert.equal(kindOf(src, "we got a lotta love"), "string.poetic")
})

test("comments, strings, numbers, constants", () => {
	const src = "(this is a comment) Shout \"hello\"\nLet X be 42\nLet Y be true\n# line comment\n"
	assert.equal(kindOf(src, "(this is a comment)"), "comment")
	assert.equal(kindOf(src, "\"hello\""), "string")
	assert.equal(kindOf(src, "42"), "number")
	assert.equal(kindOf(src, "true"), "constant")
	assert.equal(kindOf(src, "# line comment"), "comment")
})

test("control flow keywords", () => {
	const src = "If X is 5\nShout X\nElse\nWhisper X\n"
	assert.equal(kindOf(src, "If"), "keyword.controlFlow")
	assert.equal(kindOf(src, "Else"), "keyword.controlFlow")
})

test("delete keywords", () => {
	for (const keyword of ["Delete", "Remove", "Forget", "Destroy"]) {
		const src = `${keyword} Rush at "drums"\n`
		assert.equal(kindOf(src, keyword), "keyword")
		assert.equal(kindOf(src, "Rush"), "variable")
	}
	// ...but they aren't reserved, so they can still be variables
	assert.equal(kindOf("Remove is 5\n", "Remove"), "variable")
})

test("increment and decrement aliases, with optional up/down", () => {
	for (const keyword of ["Build", "Knock", "Increment", "Decrement", "Raise", "Grow", "Lower", "Tear"]) {
		const src = `${keyword} Rush\n`
		assert.equal(kindOf(src, keyword), "keyword")
		assert.equal(kindOf(src, "Rush"), "variable")
	}
	const src = "Tear my heart down\n"
	assert.equal(kindOf(src, "Tear"), "keyword")
	assert.equal(kindOf(src, "down"), "keyword")
	// raise, grow and tear aren't reserved, so they can still be variables
	assert.equal(kindOf("Raise is 5\n", "Raise"), "variable")
	assert.equal(kindOf("Shout grow\n", "grow"), "variable")
})

test("increment and decrement array elements", () => {
	const src = "Build the counts at 0 up, up\nKnock Rush at \"drums\" down\n"
	assert.equal(kindOf(src, "Build"), "keyword")
	assert.equal(kindOf(src, "the counts"), "variable")
	assert.equal(kindOf(src, "up"), "keyword")
	assert.equal(kindOf(src, "Knock"), "keyword")
	assert.equal(kindOf(src, "Rush"), "variable")
	assert.equal(kindOf(src, "down"), "keyword")
})

test("multi-line block comments are split per line", () => {
	const src = "(one\r\ntwo)\r\nShout 1\r\n"
	const toks = computeTokens(src).filter(t => tokenTypes[t.type] === "comment")
	assert.deepEqual(toks.map(t => [t.line, t.char, t.length]), [[0, 0, 4], [1, 0, 4]])
})

test("static extension files are valid JSON and the grammar's regexes compile", () => {
	for (const f of ["package.json", "language-configuration.json", "syntaxes/rockstar.tmLanguage.json"]) {
		JSON.parse(readFileSync(new URL(`../${f}`, import.meta.url), "utf8"))
	}
	const grammar = JSON.parse(readFileSync(new URL("../syntaxes/rockstar.tmLanguage.json", import.meta.url), "utf8"))
	const walk = node => {
		if (!node || typeof node !== "object") return
		for (const key of ["match", "begin", "end"]) if (typeof node[key] === "string") new RegExp(node[key])
		Object.values(node).forEach(walk)
	}
	walk(grammar)
})

function* rockFiles(dir) {
	for (const name of readdirSync(dir)) {
		const path = join(dir, name)
		if (statSync(path).isDirectory()) yield* rockFiles(path)
		else if (name.endsWith(".rock")) yield path
	}
}

test("every example program tokenizes into sorted, non-overlapping, single-line tokens", () => {
	const examples = new URL("../../codewithrockstar.com/examples", import.meta.url)
	let count = 0
	for (const file of rockFiles(examples.pathname.replace(/^\/([A-Za-z]:)/, "$1"))) {
		const src = readFileSync(file, "utf8")
		const lines = src.split("\n")
		let prevLine = -1, prevEnd = 0
		for (const tok of computeTokens(src)) {
			assert.ok(tok.length > 0, file)
			assert.ok(tok.char + tok.length <= lines[tok.line].length, `${file}: token past end of line ${tok.line + 1}`)
			if (tok.line === prevLine) assert.ok(tok.char >= prevEnd, `${file}: overlap on line ${tok.line + 1}`)
			else assert.ok(tok.line > prevLine, `${file}: unsorted at line ${tok.line + 1}`)
			prevLine = tok.line
			prevEnd = tok.char + tok.length
		}
		count++
	}
	assert.ok(count > 50, `only found ${count} example files`)
})
