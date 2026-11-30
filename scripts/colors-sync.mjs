// Rewrites the generated color-class list at the end of docs/colors.md from src/.
// Run it after the table above the list says what any changed color is for.
import { readFileSync, writeFileSync } from 'node:fs';
import { appColorClasses, docClasses, syncDoc } from './color-classes.mjs';

const DOC = 'docs/colors.md';
const doc = readFileSync(DOC, 'utf8');
const before = docClasses(doc) ?? [];
const after = appColorClasses('src');
writeFileSync(DOC, syncDoc(doc, after));
const added = after.filter((c) => !before.includes(c));
const removed = before.filter((c) => !after.includes(c));
console.log(`${DOC}: ${after.length} color classes (+${added.length} ${added.join(' ')}; -${removed.length} ${removed.join(' ')})`);
