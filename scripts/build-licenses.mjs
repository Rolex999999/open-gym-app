// Collects the license of every library inside the built app. Run after a release build:
//   node scripts/build-licenses.mjs           writes the list
//   node scripts/build-licenses.mjs --check   only fails when the list is out of date
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const BUILD = 'android/app/build';
const SOURCE_MAP = `${BUILD}/generated/sourcemaps/react/release/index.android.bundle.map`;
const ANDROID_LIBRARIES = `${BUILD}/intermediates/metadata_library_dependencies_report/release/collectReleaseDependencies/dependencies.pb`;
const CACHE = join(process.env.GRADLE_USER_HOME ?? join(homedir(), '.gradle'), 'caches/modules-2/files-2.1');
const OUTPUT = 'src/licenses/licenses.json';

const texts = {};
const parts = [];
const problems = [];

function keep(name, version, license, text) {
  const clean = text.replace(/\r\n/g, '\n').trim();
  const id = createHash('sha256').update(clean).digest('hex').slice(0, 12);
  texts[id] = clean;
  parts.push({ name, version, license, text: id });
}

// JavaScript: the source map names every file that went in.
const packageOf = (path) => {
  const at = path.lastIndexOf('node_modules/');
  if (at < 0) return null;
  const [first, second] = path.slice(at + 'node_modules/'.length).split('/');
  const name = first.startsWith('@') ? `${first}/${second}` : first;
  return path.slice(0, at + 'node_modules/'.length) + name;
};
const { sources } = JSON.parse(readFileSync(SOURCE_MAP, 'utf8'));
const folders = new Set(sources.map(packageOf).filter(Boolean));
const asLocal = (folder) => folder.slice(folder.indexOf('node_modules/'));
// These bring Android code, also when none of their JavaScript is used.
const { dependencies } = JSON.parse(readFileSync('package.json', 'utf8'));
for (const name of Object.keys(dependencies)) {
  if (existsSync(`node_modules/${name}/android`)) folders.add(`node_modules/${name}`);
}
for (const name of readdirSync('node_modules/@expo-google-fonts')) {
  folders.add(`node_modules/@expo-google-fonts/${name}`);
}

// Packages that name their license, but do not include its text.
const holderOf = (info) =>
  (typeof info.author === 'object' ? info.author?.name : info.author) ?? `the authors of ${info.name}`;
const MIT = readFileSync('LICENSE', 'utf8').replace(/^[\s\S]*?(?=Permission is hereby)/, '');

for (const folder of new Set([...folders].map(asLocal))) {
  const info = JSON.parse(readFileSync(`${folder}/package.json`, 'utf8'));
  const files = readdirSync(folder).filter((name) => /^(licen[cs]e|copying)/i.test(name));
  const license = typeof info.license === 'string' ? info.license : info.license?.type;
  if (!license) problems.push(`${info.name}: no license named`);
  else if (files.length > 0) {
    const all = files.map((file) => readFileSync(`${folder}/${file}`, 'utf8').trim());
    keep(info.name, info.version, license, all.join('\n\n---\n\n'));
  }
  else if (license === 'MIT') {
    keep(info.name, info.version, license, `MIT License\n\nCopyright (c) ${holderOf(info)}\n\n${MIT}`);
  } else problems.push(`${info.name}: ${license}, but without its text`);
}

// Android: the build writes a small protobuf file with every Maven library.
function* fields(bytes) {
  let at = 0;
  const number = () => {
    let value = 0;
    for (let shift = 0; ; shift += 7) {
      const byte = bytes[at++];
      value += (byte & 127) * 2 ** shift;
      if (byte < 128) return value;
    }
  };
  while (at < bytes.length) {
    const tag = number();
    if ((tag & 7) === 0) yield [tag >> 3, number()];
    else if ((tag & 7) === 2) {
      const length = number();
      yield [tag >> 3, bytes.subarray(at, (at += length))];
    } else throw new Error(`Unknown field type ${tag & 7}`);
  }
}
const libraries = [];
for (const [field, library] of fields(readFileSync(ANDROID_LIBRARIES))) {
  if (field !== 1) continue;
  for (const [kind, maven] of fields(library)) {
    if (kind !== 1) continue;
    const found = Object.fromEntries([...fields(maven)].map(([key, value]) => [key, value.toString()]));
    libraries.push({ group: found[1], artifact: found[2], version: found[5] });
  }
}

const LOCAL_REPOSITORIES = readdirSync('node_modules')
  .map((name) => `node_modules/${name}/local-maven-repo`)
  .filter(existsSync);
function readPom({ group, artifact, version }) {
  const folder = join(CACHE, group, artifact, version);
  if (existsSync(folder)) {
    for (const hash of readdirSync(folder)) {
      const pom = readdirSync(join(folder, hash)).find((name) => name.endsWith('.pom'));
      if (pom) return readFileSync(join(folder, hash, pom), 'utf8');
    }
  }
  for (const repository of LOCAL_REPOSITORIES) {
    const pom = join(repository, group.replaceAll('.', '/'), artifact, version, `${artifact}-${version}.pom`);
    if (existsSync(pom)) return readFileSync(pom, 'utf8');
  }
  return null;
}
const inside = (xml, tag) => xml?.match(new RegExp(`<${tag}>\\s*([\\s\\S]*?)\\s*</${tag}>`))?.[1];
function licenseOf(library) {
  const pom = readPom(library);
  if (!pom) return null;
  const named = inside(pom, 'licenses');
  if (named) return `${inside(named, 'name') ?? ''} ${inside(named, 'url') ?? ''}`.trim();
  const parent = inside(pom, 'parent');
  return parent
    ? licenseOf({
        group: inside(parent, 'groupId'),
        artifact: inside(parent, 'artifactId'),
        version: inside(parent, 'version'),
      })
    : null;
}

const describe = (named) => {
  if (/apache/i.test(named)) return 'Apache-2.0';
  if (/\bmit\b/i.test(named)) return 'MIT';
  if (/ml.?kit/i.test(named)) return 'ML Kit Terms of Service';
  if (/android software development kit|developer\.android\.com\/studio\/terms/i.test(named)) return 'Android SDK License';
  if (/bsd/i.test(named)) return 'BSD';
  return null;
};
const APACHE = readFileSync('scripts/licenses/apache-2.0.txt', 'utf8');
// Copied from the projects' own pages, because their packages only name the license.
const OWN_TEXTS = [
  [/^com\.github\.bumptech\.glide:/, 'glide.txt'],
  [/^com\.parse\.bolts:/, 'bolts.txt'],
  [/external-protobuf$/, 'protobuf.txt'],
].map(([names, file]) => [names, readFileSync(`scripts/licenses/${file}`, 'utf8')]);
const LINKS = {
  'ML Kit Terms of Service': 'https://developers.google.com/ml-kit/terms',
  'Android SDK License': 'https://developer.android.com/studio/terms',
};
for (const library of libraries) {
  const name = `${library.group}:${library.artifact}`;
  const named = licenseOf(library);
  const license = named && describe(named);
  const own = OWN_TEXTS.find(([names]) => names.test(name));
  if (license === 'BSD' && own) keep(name, library.version, license, own[1]);
  else if (license === 'Apache-2.0') keep(name, library.version, license, APACHE);
  else if (license === 'MIT') keep(name, library.version, license, `MIT License\n\nCopyright (c) the authors of ${name}\n\n${MIT}`);
  else if (LINKS[license]) keep(name, library.version, license, `Used under the ${license}: ${LINKS[license]}`);
  else problems.push(`${name}:${library.version}: ${named ?? 'no license named'}`);
}

if (problems.length > 0) {
  console.error(`Not written. Look at these first:\n${problems.join('\n')}`);
  process.exit(1);
}
parts.sort((a, b) => a.name.localeCompare(b.name, 'en'));
const list = `${JSON.stringify({ parts, texts }, null, 1)}\n`;
if (process.argv.includes('--check')) {
  if (readFileSync(OUTPUT, 'utf8').replace(/\r\n/g, '\n') !== list) {
    console.error(`${OUTPUT} is out of date. Run this without --check, look at the changes and commit them.`);
    process.exit(1);
  }
} else writeFileSync(OUTPUT, list);
console.log(`${parts.length} parts, ${Object.keys(texts).length} texts`);
