#!/usr/bin/env python3
"""Run the tests for part of the workspace.

    python3 scripts/test_packages.py --changed origin/main   packages changed since a commit
    python3 scripts/test_packages.py --shard 3/12            one slice of every package

A changed browser file or build script also runs bm_browser_check. Changes to the
workspace or lock file are covered by `blood check` and the nightly suite.
"""
import argparse
import os
import re
import subprocess
import sys

os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
which = parser.add_mutually_exclusive_group(required=True)
which.add_argument('--changed', metavar='COMMIT')
which.add_argument('--shard', metavar='N/TOTAL')
parser.add_argument('--list', action='store_true', help='print the packages without testing')
args = parser.parse_args()

with open('workspace.blood', encoding='utf-8') as f:
    members = re.findall(r'"((?:libs|tools|web|examples)/[^"]+)"', f.read())
if args.shard:
    n, total = map(int, args.shard.split('/'))
    if not 1 <= n <= total:
        sys.exit('The shard must be between 1 and the total.')
    chosen = members[n - 1::total]
else:
    base = args.changed
    if not base.strip('0') or subprocess.run(['git', 'cat-file', '-e', base + '^{commit}'], capture_output=True).returncode:
        base = 'HEAD~1'  # a new branch, or a commit this clone does not have
    diff = subprocess.run(['git', 'diff', '--name-only', base + '...HEAD'], capture_output=True, text=True, check=True)
    files = diff.stdout.splitlines()
    chosen = [m for m in members if any(f.startswith(m + '/') for f in files)]
    if any(f.startswith(('docs/', 'scripts/', 'web/')) for f in files):
        chosen.append('tools/bm_browser_check')
names = sorted({m.split('/')[-1] for m in chosen})
print(f'{len(names)} packages: {" ".join(names)}', flush=True)
if names and not args.list:
    sys.exit(subprocess.run(['blood', '--frozen', 'test', *names, '--all-reaching', '--timeout', '180']).returncode)
