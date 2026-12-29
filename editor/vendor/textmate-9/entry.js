import * as tm from 'vscode-textmate'; import * as onig from 'vscode-oniguruma';
export const Registry = tm.Registry, INITIAL = tm.INITIAL, parseRawGrammar = tm.parseRawGrammar, loadWASM = onig.loadWASM, OnigScanner = onig.OnigScanner, OnigString = onig.OnigString;
