import * as vscode from "vscode"
import { computeTokens, tokenModifiers, tokenTypes } from "./semantic"

const legend = new vscode.SemanticTokensLegend(tokenTypes, tokenModifiers)

class RockstarSemanticTokensProvider implements vscode.DocumentSemanticTokensProvider {
	private cache = new Map<string, { version: number, tokens: vscode.SemanticTokens }>()

	provideDocumentSemanticTokens(doc: vscode.TextDocument): vscode.SemanticTokens {
		const key = doc.uri.toString()
		const hit = this.cache.get(key)
		if (hit && hit.version === doc.version) return hit.tokens
		const builder = new vscode.SemanticTokensBuilder(legend)
		for (const tok of computeTokens(doc.getText())) {
			builder.push(tok.line, tok.char, tok.length, tok.type, tok.modifiers)
		}
		const tokens = builder.build()
		this.cache.set(key, { version: doc.version, tokens })
		return tokens
	}

	forget(doc: vscode.TextDocument) {
		this.cache.delete(doc.uri.toString())
	}
}

export function activate(context: vscode.ExtensionContext) {
	const provider = new RockstarSemanticTokensProvider()
	context.subscriptions.push(
		vscode.languages.registerDocumentSemanticTokensProvider(
			[{ language: "rockstar", scheme: "file" }, { language: "rockstar", scheme: "untitled" }],
			provider, legend),
		vscode.workspace.onDidCloseTextDocument(doc => provider.forget(doc))
	)
}

export function deactivate() { }
