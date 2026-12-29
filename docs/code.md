# Code editor and extensions

**Code** in the bar on top (Ctrl E, or in the ⋯ menu on a phone) opens an editor for your own C code. The code is part of the design: it is saved with it, goes into every export, and an AI can write it through the [MCP server](mcp.md).

![The code window: it knows the functions of zerolag-ui and found a missing ;](screens/code.png)

## Your files

| In the list | What it is |
|---|---|
| `ui_user.c` | what happens when a button is pressed, a slider moves, a screen opens. Studio starts it with an empty function for every widget. |
| **+** | more files: `.c`, `.cpp` (compiled with the project), `.h`, `.hpp`, and `.txt`, `.md`, `.json`, `.csv`, `.ini`, `.py` |
| **Made by Studio** | `ui_gen.c`, `ui_gen.h`: only to read, always up to date with the design |
| **Whole project** | every file of the export, only to read |

**Widget function** adds the function of a widget that you made later. What you write is one step in Studio's undo for each file; inside the window Ctrl Z works letter by letter.

**Export to folder** writes your files into the project. When a different `ui_user.c` is there, it stays as `ui_user.c.old`.

## What it helps with

- **Completes** names of zerolag-ui (1,100 functions, types and constants), of your widgets (`ui_...`), pieces of code and your own words. In a call it shows which value comes next.
- **Explains** a name when the mouse rests on it.
- **Checks while you write:** brackets, a forgotten `;`, a name that is not there (with the right one to choose), a wrong number of values, functions of widgets that are gone. It is a quick look, **not a compiler**: types, and names that are not zerolag-ui's, are checked by your compiler. Your C code does not run in Play.
- Search and replace in one file (Ctrl F) or in all (Ctrl Shift F), more than one cursor (Ctrl D, Alt + drag), folding, tidy (Shift Alt F), go to a line, colour themes, letters bigger and smaller. **F1** or Ctrl Shift P shows every command.
- On a phone a row with `{ } ( ) ;` and other signs is over the keyboard.

<img src="screens/code-phone.png" width="260" alt="The code window on a phone">

## Extensions

![Extensions: a VS Code colour theme in use](screens/code-extensions.png)

**Extensions** (the third sign on the left) can add colour themes, snippets, languages, commands, side panels, checks, completion and explanations.

| Get one | |
|---|---|
| **New extension** | a small example that works, in the editor. Change it, press Ctrl S, it runs. |
| **From a file** | a `.zip` or `.vsix` file, or a colour theme as `.json` |
| **From a link** | a repository on GitHub, or the address of a `.zip` or `.vsix` file |
| **Find on Open VSX** | the open shop of VS Code extensions |

**VS Code extensions:** their themes, snippets, languages and TextMate grammars work. **Their programs do not** (Python, C/C++ debugging and others need the whole of VS Code).

The three small buttons: download it as `.zip` to give it to others, keep it with the design (whoever opens the design gets it), remove it.

### Safe

The program of an extension runs in a closed box (a worker in an `<iframe sandbox>`): it can not reach Studio's page, your other extensions or this browser's storage. It asks Studio for everything, and Studio looks at the permissions that you saw when you installed it. An endless loop stops only that extension. A program that comes with a design does not run before you press **Allow**, and after any change of its files you are asked again.

## Write your own

An extension is a folder:

```
my-extension/
  package.json     name, what it adds, what it may do
  extension.js     its program (only when it has one)
```

```json
{
  "name": "my-extension",
  "displayName": "Count widgets",
  "version": "1.0.0",
  "engines": { "zerolag-ui-studio": "1" },
  "main": "extension.js",
  "permissions": ["design.read"],
  "contributes": {
    "commands": [{ "command": "count.go", "title": "Count my widgets", "menu": "studio" }],
    "keybindings": [{ "command": "count.go", "key": "ctrl+alt+c" }]
  }
}
```

```js
studio.commands.register('count.go', async () => {
	const design = await studio.design.run('getDesign');
	const n = design.screens.reduce((a, s) => a + s.widgets.length, 0);
	studio.ui.message(n + ' widgets');
});
```

`contributes` has the same words as in VS Code: `themes`, `snippets`, `languages`, `grammars` (`.json`), `commands` (`"menu": "studio"` puts one into Studio's ⋯ menu too) and `keybindings`.

| Permission | The program may |
|---|---|
| (none) | read and change the file that is open |
| `files` | read and change all your code files, export |
| `design.read` | read the design |
| `design.write` | change the design |
| `network` | use `fetch` with `https` addresses |

| `studio.` | |
|---|---|
| `commands` | `register(id, fn)`, `run(id, ...values)` |
| `editor` | `text()`, `setText(text)`, `selection()`, `insert(text)`, `file()`, `open(name, line)`, `onChange(fn)`, `onSave(fn)`, `onOpen(fn)` |
| `languages` | `completion(language, fn)`, `hover(language, fn)`, `diagnostics(language, fn)`, `formatter(language, fn)`; `"*"` for every language |
| `files` | `list()`, `read(name)`, `write(name, text)` |
| `design` | `run(command, arguments)`: every command of the [Command API](api.md); `onChange(fn)` |
| `ui` | `message(text, isError)`, `input({ title, value })`, `pick(items, title)`, `confirm(text)`, `status(text, command)`, `button({ text, command })`, `panel({ title, html })` |
| `storage` | `get(key)`, `set(key, value)`, in this browser |

Every call gives a promise. `require('./other.js')` works; `import` does not. `console.log` shows in **Output**. What each function gets and gives is in the window: F1, **How to write an extension**. An AI gets the same text from `extensionGuide`.

## Inside

[CodeMirror 6](https://codemirror.net) (MIT) is the text field, [vscode-textmate](https://github.com/microsoft/vscode-textmate) with [Oniguruma](https://github.com/microsoft/vscode-oniguruma) (MIT) reads the grammars of extensions. They are loaded when you open the window (270 KB over the net; Oniguruma only for a grammar) and are not part of exports. The C check, the list of names (`tools/make-api-data.mjs` makes it from zerolag-ui's headers) and the extensions are Studio's own: `editor/js/core/code.js`, `editor/js/core/ext.js`, `editor/js/ide/`.
