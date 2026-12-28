/**
 * Finds the texts people see in the source code. Used by the tests and by `npm run texts`, never by
 * the app itself.
 */
const { execSync } = require('node:child_process');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const ts = require('typescript');

const ROOT = join(__dirname, '..');

/** Files whose words are for the AI, for programmers, or for the database. */
const NOT_SHOWN =
  /__tests__|test-support|src\/(about|ai\/(AiProvider|client|foodSchema|openai|claude|gemini|providers|keyStore|adapter)|chat\/(chatPrompt|details|chatStore)|backup\/(backup|replaceData|deleteEverything)|storage\/(migrations|StorageProvider|RestartProvider|settings|db)|i18n|theme|scan|steps\/(healthConnect|StepsProvider|stepStore)|foods\/(names|openFoodFacts|basicSearch|food\.|foodStore|parseFood)|nutrition\/profile|recommendations\/proteinFoods|workouts\/(exerciseList|workoutStore|WorkoutProvider)|profile|weight\/weightStore|diary\/(DiaryProvider|diaryStore|week|months))/;

const looksLikeText = (text) =>
  /[A-Za-z]{2}/.test(text) && (/\s/.test(text.trim()) || /^[A-Z][a-z]+/.test(text));

/** `used` has the texts given to t(). `lists` has those in fixed lists. `loose` has forgotten ones. */
function collectTexts() {
  const files = execSync('git ls-files --cached --others --exclude-standard src', { cwd: ROOT })
    .toString()
    .trim()
    .split('\n')
    .filter((file) => /\.tsx?$/.test(file) && !NOT_SHOWN.test(file));
  const used = new Set();
  const lists = new Set();
  const loose = [];
  for (const file of files) {
    const source = ts.createSourceFile(
      file,
      readFileSync(join(ROOT, file), 'utf8'),
      ts.ScriptTarget.Latest,
      true,
      file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
    );
    const where = (node) =>
      `${file}:${source.getLineAndCharacterOfPosition(node.getStart()).line + 1}`;
    const visit = (node, inFunction, inT) => {
      if (ts.isImportDeclaration(node) || ts.isTypeNode(node)) return;
      const call = ts.isCallExpression(node) && node.expression.getText() === 't';
      if (call) {
        visit(node.arguments[0], inFunction, true);
        node.arguments.slice(1).forEach((argument) => visit(argument, inFunction, false));
        return;
      }
      if (ts.isStringLiteral(node)) {
        const { parent } = node;
        const compared =
          ts.isBinaryExpression(parent) && /[=!]==/.test(parent.operatorToken.getText());
        if (inT && !compared) used.add(node.text);
        else if (looksLikeText(node.text) && !compared && !ts.isNewExpression(parent)) {
          if (inFunction) loose.push(`${where(node)} ${node.text}`);
          else lists.add(node.text);
        }
      } else if (ts.isJsxText(node) && /[A-Za-z]{2}/.test(node.text)) {
        loose.push(`${where(node)} ${node.text.trim()}`);
      } else if (ts.isTemplateExpression(node) && !inT) {
        const words = [node.head.text, ...node.templateSpans.map((span) => span.literal.text)];
        if (/[A-Za-z]{2}/.test(words.join('|'))) loose.push(`${where(node)} ${node.getText()}`);
      }
      const isFunction =
        ts.isFunctionDeclaration(node) ||
        ts.isArrowFunction(node) ||
        ts.isFunctionExpression(node) ||
        ts.isMethodDeclaration(node);
      ts.forEachChild(node, (child) =>
        visit(child, inFunction || isFunction, inT && !ts.isTemplateExpression(node)),
      );
    };
    visit(source, false, false);
  }
  return { used, lists, loose };
}

module.exports = { collectTexts };
