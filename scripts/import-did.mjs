// Import the published Markdown from a single Git revision, never from local edits.
import { deepStrictEqual } from 'node:assert';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { load } from 'js-yaml';

const { values } = parseArgs({
  options: {
    src: { type: 'string', default: '../did-bsv' },
    ref: { type: 'string', default: 'origin/main' },
    check: { type: 'boolean' },
  },
});
const git = (...args) => execFileSync('git', ['-C', values.src, ...args], { encoding: 'utf8' });
const revision = git('rev-parse', '--verify', '--end-of-options', values.ref + '^{commit}').trim();
const source = file => git('show', revision + ':' + file);
const repo = 'https://github.com/bsv-blockchain/did-bsv';

// The public paths predate the import. Keep the specification at /did/ and
// preserve the case of the three project pages even on a case-sensitive host.
const pages = {
  'spec/did-bsv.md': ['index', 'The did:bsv DID Method', 'Method specification',
    'Specification for decentralised identifiers on BSV Mainnet, including DID syntax, resolution, key rotation and deactivation.'],
  'README.md': ['overview', 'Get started with did:bsv', 'Overview',
    'Resolve a decentralised identifier, read its document and follow a key change on BSV Mainnet.'],
  'docs/hosted-resolver.md': ['guides/hosted-resolver', 'Resolve a DID with the hosted resolver', 'Use the hosted resolver',
    'Look up a DID document on Mainnet, select a historical version and check whether the DID is still active.'],
  'docs/verify-by-hand.md': ['guides/verify-by-hand', 'Verify a DID by hand', 'Verify a DID by hand',
    'Follow a recorded Mainnet transaction history and check the keys and signatures independently.'],
  'docs/producing.md': ['guides/producing', 'Issue, update and deactivate a DID', 'Issue and manage a DID',
    'Start offline, then build, sign, update and deactivate a DID using the producer library.'],
  'docs/self-hosting.md': ['guides/self-hosting', 'Run your own DID resolver', 'Run your own resolver',
    'Configure a Mainnet resolver, choose a source of transaction data and check the service.'],
  'docs/compatibility.md': ['guides/compatibility', 'Check compatibility before upgrading a DID resolver', 'Compatibility and upgrades',
    'Check existing DID histories and compare responses before switching resolvers.'],
  'docs/dif.md': ['guides/dif', 'Check a DIF Universal Resolver driver', 'DIF Universal Resolver',
    'Test the DIF Universal Resolver driver against recorded Mainnet histories and check its HTTP responses.'],
  'vectors/README.md': ['vectors/index', 'Mainnet test vectors for did:bsv', 'Mainnet test vectors',
    'Download the public transactions and expected responses for three DID histories, including key rotation and deactivation.'],
  'CHANGELOG.md': ['CHANGELOG', 'Changes to did:bsv', 'Changelog',
    'Track changes to the method specification and the reference resolver.'],
  'CONTRIBUTING.md': ['CONTRIBUTING', 'Contribute to did:bsv', 'Contributing',
    'Propose a specification change, add a test vector or update the resolver.'],
  'SECURITY.md': ['SECURITY', 'Report a did:bsv security issue', 'Security',
    'Report a problem with the specification, resolver or test vectors privately.'],
};

// Preserve bookmarks to sections renamed in the 0.2.1 documentation.
const previousIds = new Map([
  ['CHANGELOG.md:## Resolver 0.2.0 (deployed 2026-12-12)', 'resolver-020'],
  ['docs/compatibility.md:## Inline context terms in 0.2.1', 'known-limitation-in-020'],
]);

// A new, renamed or removed page needs a matching entry in both sites.
function navFiles(item) {
  if (typeof item === 'string') return [item];
  return item && typeof item === 'object' ? Object.values(item).flatMap(navFiles) : [];
}
const sourceNav = load(source('mkdocs.yml')).nav;
deepStrictEqual(navFiles(sourceNav).sort(), Object.keys(pages).sort(), 'Check the did-bsv navigation against the import map');
const docsNav = JSON.parse(readFileSync('writedocs.json', 'utf8')).navigation;
const destinations = Object.values(pages).map(([slug]) => 'did/' + slug.toLowerCase());
deepStrictEqual(navFiles(docsNav).filter(file => file.startsWith('did/')).sort(), destinations.sort(), 'Check the did:bsv pages in writedocs.json');

const vectors = git('ls-tree', '--name-only', revision, 'vectors/').trim().split('\n')
  .filter(file => file.endsWith('.json'));
const url = slug => ('/did/' + slug + '/').replace(/\/index\/$/, '/');
function link(from, href) {
  if (/^(?:#|[a-z]+:)/i.test(href)) return href;
  const [file, hash = ''] = href.split(/(?=#)/);
  const to = path.posix.join(path.posix.dirname(from), file);
  if (pages[to]) return url(pages[to][0]) + hash;
  if (vectors.includes(to)) return '/did/' + to + hash;
  if (to === 'LICENSE') return repo + '/blob/' + revision + '/LICENSE';
  throw new Error(`Unmapped link in ${from}: ${href}`);
}

function output(file, text) {
  if (values.check) {
    if (!existsSync(file) || readFileSync(file, 'utf8') !== text) {
      console.error('Out of date: ' + file);
      process.exitCode = 1;
    }
    return;
  }
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, text);
}

for (const [file, [slug, title, sidebarTitle, description]] of Object.entries(pages)) {
  const [heading, ...lines] = source(file).split('\n');
  if (!heading.startsWith('# ')) throw new Error('Expected a title in ' + file);
  // WriteDocs renders the title itself. Keep the old MkDocs heading anchor.
  const id = heading.slice(2).toLowerCase().replace(/[^a-z0-9 -]/g, '').replaceAll(' ', '-');
  const frontmatter = { title, sidebarTitle, description };
  if (slug !== slug.toLowerCase()) frontmatter.slug = 'did/' + slug;
  const fields = Object.entries(frontmatter).map(([key, value]) => key + ': ' + JSON.stringify(value));
  let inCode = false;
  let body = lines.map(line => {
    if (line.startsWith('```')) {
      inCode = !inCode;
      return inCode && line === '```' ? '```text' : line;
    }
    if (inCode) return line;
    const previousId = previousIds.get(file + ':' + line);
    if (previousId) return `<span id="${previousId}" />\n\n${line}`;
    return line.replace(/\]\(([^)]+)\)/g, (_, href) => '](' + link(file, href) + ')');
  }).join('\n').trim();
  if (inCode) throw new Error('Unclosed code block in ' + file);
  if (file === 'SECURITY.md') {
    const reportUrl = repo + '/security/advisories/new';
    body = body.replace(
      "**Report a vulnerability** form on this repository's Security tab",
      `[**Report a vulnerability**](${reportUrl}) form for [bsv-blockchain/did-bsv](${repo})`,
    );
    if (!body.includes(reportUrl)) throw new Error('Check the private reporting link in SECURITY.md');
  }
  const original = repo + '/blob/' + revision + '/' + file;
  // Help readers find the specification even when a shorter guide has more matches.
  const intro = slug === 'index' ? [
    '<span data-pagefind-weight="10">Use the did:bsv method specification to implement decentralised identifiers (DIDs) on BSV.</span> For a working example, [resolve a DID](/did/guides/hosted-resolver/).', '',
  ] : [];
  output('did/' + slug.toLowerCase() + '.mdx', [
    '---', ...fields, '---', '',
    '{/* Imported by scripts/import-did.mjs. Update the source in did-bsv. */}', '',
    `<span id="${id}" />`, '', ...intro, body, '',
    '---', '', `[Source document](${original}) · [did:bsv repository](${repo})`, '',
  ].join('\n'));
}

for (const file of [...vectors, 'LICENSE']) output('public/did/' + file, source(file));
console.log(`${values.check ? 'Checked' : 'Imported'} ${Object.keys(pages).length} pages and ${vectors.length} vectors from did-bsv at ${revision}`);
