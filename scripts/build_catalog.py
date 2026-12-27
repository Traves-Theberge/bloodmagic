#!/usr/bin/env python3
"""Build the gallery, CATALOG.md and the generated README blocks from catalog/*.txt.

    python3 scripts/build_catalog.py          write the files
    python3 scripts/build_catalog.py --check  fail if anything is stale or missing

Every workspace library, tool and browser studio needs exactly one line in
catalog/. A core package may only depend on other core packages.
"""
import html
import os
import re
import sys

os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SITE = 'https://voidfab.github.io/bloodmagic/'
TIERS = {'core': 'Core', 'app': 'App', 'lab': 'Experimental', 'tool': 'Tool'}
errors = []


def read(path):
    with open(path, encoding='utf-8') as f:
        return f.read()


def rows(path):
    """Yield (line, is_heading) without comments or blanks."""
    for line in read(path).splitlines():
        if line.strip() and not line.startswith('# '):
            yield line.strip(), line.startswith(('== ', '-- '))


def need(ok, message):
    if not ok:
        errors.append(message)


def compare(what, listed, actual):
    twice = sorted({x for x in listed if listed.count(x) > 1})
    need(not twice, f'{what} listed twice: {", ".join(twice)}')
    missing, extra = sorted(set(actual) - set(listed)), sorted(set(listed) - set(actual))
    need(not missing, f'{what} missing from catalog/: {", ".join(missing)}')
    need(not extra, f'{what} in catalog/ but not in the repo: {", ".join(extra)}')


members = re.findall(r'"((?:libs|tools|web|examples)/[^"]+)"', read('workspace.blood'))
path = {m.split('/')[-1]: m for m in members}
libs = [m.split('/')[-1] for m in members if m.startswith('libs/')]
tools = [m.split('/')[-1] for m in members if m.startswith('tools/')]
examples = [m.split('/')[-1] for m in members if m.startswith('examples/')]

# Packages
packages, sections = {}, []
for line, heading in rows('catalog/packages.txt'):
    if line.startswith('== '):
        name, where, about = (x.strip() for x in line[3:].split('|'))
        sections.append((name, where, about, []))
    elif heading:
        sections[-1][3].append((line[3:], []))
    else:
        tier, name, about = (x.strip() for x in line.split('|'))
        need(tier in TIERS, f'{name}: unknown tier {tier}')
        if not sections[-1][3]:
            sections[-1][3].append(('', []))
        sections[-1][3][-1][1].append(name)
        need(name not in packages, f'{name} listed twice')
        packages[name] = (tier, about)
compare('packages', list(packages), libs + tools)
for name, (tier, _) in packages.items():
    if tier == 'core' and name in path:
        for dep in re.findall(r'Dep\s*\{\s*name:\s*"([^"]+)"', read(f'{path[name]}/package.blood')):
            if dep in packages and packages[dep][0] != 'core':
                errors.append(f'core package {name} depends on {packages[dep][0]} package {dep}')

# Studios
walls = []
for line, heading in rows('catalog/studios.txt'):
    if heading:
        walls.append((line[3:], []))
    else:
        tier, slug, title, about = (x.strip() for x in line.split('|'))
        need(tier in ('core', 'lab'), f'{slug}: a studio is core or lab')
        walls[-1][1].append((tier, slug, title, about))
studios = [s for _, w in walls for s in w]
compare('studios', [s[1] for s in studios],
        [d[4:] for d in os.listdir('docs') if d.startswith('web_') and os.path.exists(f'docs/{d}/index.html')])
for tier, slug, _, about in studios:
    if tier == 'core':
        need(about, f'{slug}: a core studio needs a line')
        need(os.path.exists(f'docs/covers/{slug}.webp'), f'{slug}: a core studio needs docs/covers/{slug}.webp')


def link(name):
    return f'| [`{name}`]({path.get(name, "")}/) | {packages[name][1]} |\n'


def table(names):
    return '| Package | What it does |\n| --- | --- |\n' + ''.join(map(link, names))


def of(tier):
    return [n for n, p in packages.items() if p[0] == tier]


def studio_table(tier):
    out = '| | Studios |\n| --- | --- |\n'
    for name, wall in walls:
        items = [f'[{t}]({SITE}web_{s}/)' for k, s, t, _ in wall if k == tier]
        if items:
            out += f'| **{name.removeprefix("Lab: ")}** | {" · ".join(items)} |\n'
    return out


# Examples
groups = [tuple(x.strip() for x in line.split('|')) for line, _ in rows('catalog/examples.txt')]
grouped = [x for _, g in groups for x in g.split()]
need(set(grouped) <= set(examples), f'unknown examples: {sorted(set(grouped) - set(examples))}')
groups.append(('Topic studios', ' '.join(sorted(set(examples) - set(grouped)))))
example_table = '| Group | Run with `blood run NAME.main` |\n| --- | --- |\n' + ''.join(
    f'| **{g}** | ' + ' · '.join(f'[`{x}`](examples/{x}/)' for x in v.split()) + ' |\n' for g, v in groups)

ncore, nlab = (sum(s[0] == t for s in studios) for t in ('core', 'lab'))
blocks = {
    'studios': f'{ncore} core studios. Each one opens in the browser.\n\n{studio_table("core")}\n'
               f'<details>\n<summary>{nlab} experimental studios</summary>\n\nThese exercise one or more packages. '
               f'They work, but they are test benches and may change or go away.\n\n{studio_table("lab")}\n</details>',
    'packages': f'### Core\n\n{len(of("core"))} packages to build on. A core package depends only on other core packages.\n\n{table(of("core"))}\n'
                f'<details>\n<summary>{len(of("app"))} app packages that power the core studios</summary>\n\n{table(of("app"))}\n</details>\n\n'
                f'The other {len(of("lab"))} libraries are experimental. [CATALOG.md](CATALOG.md) lists all {len(libs)} libraries and {len(tools)} tools.',
    'examples': example_table.rstrip(),
}
readme = read('README.md')
for key, body in blocks.items():
    pattern = re.compile(rf'(<!-- {key}:begin[^\n]*-->\n).*?(\n<!-- {key}:end -->)', re.S)
    need(len(pattern.findall(readme)) == 1, f'README.md needs one {key} block')
    readme = pattern.sub(lambda m: m[1] + body + m[2], readme)

catalog = (f'# Package catalog\n\n{len(libs)} libraries and {len(tools)} tools, generated from '
           '[`catalog/packages.txt`](catalog/packages.txt) by `scripts/build_catalog.py`.\n\n'
           '- **Core**: supported foundations. Depends only on other core packages.\n'
           '- **App**: powers a core studio. Usable, but shaped by that studio.\n'
           '- **Experimental**: works and has tests, but may change, merge or go away.\n')
for name, where, about, parts in sections:
    n = sum(len(p) for _, p in parts)
    catalog += f'\n## {name}\n\n{n} packages in {where}: {about}.\n'
    for title, names in parts:
        catalog += (f'\n### {title}\n' if title and len(parts) > 1 else '') + '\n| Package | Tier | What it does |\n| --- | --- | --- |\n'
        catalog += ''.join(f'| [`{x}`]({path.get(x, "")}/) | {TIERS[packages[x][0]]} | {packages[x][1]} |\n' for x in names)

# Gallery
e = html.escape
wall_html = ''
first = True
for name, wall in walls:
    core = [s for s in wall if s[0] == 'core']
    if not core:
        continue
    cards = ''
    for _, slug, title, about in core:
        lazy = '' if first else ' loading="lazy"'
        cards += (f'<li><a href="web_{slug}/"><img src="covers/{slug}.webp" width="1200" height="750" alt=""{lazy}>'
                  f'<b>{e(title)}</b><span>{e(about)}</span></a></li>\n')
        first = False
    wall_html += f'<section class="n{len(core)}">\n<h2>{e(name)}</h2>\n<ul>\n{cards}</ul>\n</section>\n'
lab_html = ''.join(
    f'<div><h3>{e(name.removeprefix("Lab: "))}</h3><ul>' + ''.join(f'<li><a href="web_{s}/">{e(t)}</a></li>' for k, s, t, _ in wall if k == 'lab') + '</ul></div>\n'
    for name, wall in walls if any(s[0] == 'lab' for s in wall))
gallery = read('catalog/gallery.html')
for key, value in (('WALLS', wall_html), ('LAB', lab_html), ('NLAB', str(nlab)), ('NCORE', str(len(of('core')))), ('NLIB', str(len(libs)))):
    gallery = gallery.replace('{{' + key + '}}', value)

outputs = {'README.md': readme, 'CATALOG.md': catalog, 'docs/index.html': gallery}
for name in ('README.md', 'NOTES.md', 'CATALOG.md', 'CONTRIBUTING.md'):
    text = outputs.get(name) or read(name)
    for target in re.findall(r'\]\(([^)\s]+)\)', text):
        if target.startswith(SITE):
            local = 'docs/' + re.split(r'[?#]', target[len(SITE):])[0]
        elif re.match(r'[a-z]+:|#', target):
            continue
        else:
            local = target.split('#')[0]
        need(os.path.exists(local) or local in outputs, f'{name}: broken link {target}')

if '--check' in sys.argv:
    for name, text in outputs.items():
        need(os.path.exists(name) and read(name) == text, f'{name} is stale. Run python3 scripts/build_catalog.py')
if errors:
    sys.exit('\n'.join(errors))
if '--check' not in sys.argv:
    for name, text in outputs.items():
        with open(name, 'w', encoding='utf-8') as f:
            f.write(text)
print(f'Catalog: {len(of("core"))} core, {len(of("app"))} app, {len(of("lab"))} experimental libraries; {ncore} core and {nlab} experimental studios.')
