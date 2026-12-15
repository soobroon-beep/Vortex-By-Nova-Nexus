// VORTEX · arma vendor/cm6.js (editor de código). Uso: npm i @codemirror/{state,view,commands,language,autocomplete,search,lint,merge} @lezer/highlight esbuild
//   npx esbuild entry.js --bundle --minify --format=iife --global-name=CM6 --target=es2020 --outfile=vendor/cm6.js
export {EditorState, Compartment, StateEffect} from '@codemirror/state';
export {EditorView, keymap, lineNumbers, highlightActiveLine, highlightActiveLineGutter, drawSelection, hoverTooltip, placeholder} from '@codemirror/view';
export {defaultKeymap, history, historyKeymap, indentWithTab, undo, redo, undoDepth, redoDepth} from '@codemirror/commands';
export {StreamLanguage, HighlightStyle, syntaxHighlighting, indentUnit, bracketMatching} from '@codemirror/language';
export {autocompletion, completionKeymap, closeBrackets, closeBracketsKeymap} from '@codemirror/autocomplete';
export {search, searchKeymap, highlightSelectionMatches, openSearchPanel} from '@codemirror/search';
export {setDiagnostics, lintGutter} from '@codemirror/lint';
export {unifiedMergeView, acceptChunk, rejectChunk, getChunks} from '@codemirror/merge';
export {tags} from '@lezer/highlight';
