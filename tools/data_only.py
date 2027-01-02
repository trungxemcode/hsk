"""Conservative fast path for explicitly scoped content PRs. Never execute data."""
import gzip
import json
import re
import subprocess
import sys
from pathlib import Path

DATA = re.compile(r'(?:lesson(?:s-data|-mini-data|-content-hsk[1-6])|writing-starter|handwriting-(?:learned|external|data)|content/(?:podcast|drive-hsk)/[\w./-]+)\.json')
SCRIPT = re.compile(r'content/data/(words|checkedPracticeExamples|confusableGroups|contextQuizBank|dictionarySupplement|exampleMetadata|hskConfusionIndex|usageFactsData|visualConfusions|wordFrequency|wordRelationsData)\.js')
WORKERS = {'offline-worker.js', 'offline.js', 'OneSignalSDKWorker.js'}


def classify(paths, old, new):
    content = False
    for name in paths:
        if name in WORKERS:
            if 'app-version.json' not in paths:
                return False
            before = json.loads(old('app-version.json'))['version']
            after = json.loads(new('app-version.json'))['version']
            if not all(re.fullmatch(r'hsk-offline-\d+-\d+-\d+', x) for x in (before, after)):
                return False
            expected = old(name).replace(before.encode(), after.encode())
            if name == 'OneSignalSDKWorker.js':
                expected = expected.replace(('?v='+before[12:]).encode(), ('?v='+after[12:]).encode())
            if expected != new(name):
                return False
            continue
        if name == 'app-version.json':
            if set(json.loads(old(name))) != set(json.loads(new(name))):
                return False
            continue
        source = name.removesuffix('.gz')
        match = SCRIPT.fullmatch(source)
        if not match and not DATA.fullmatch(source):
            return False
        raw = new(source)
        if name != source and gzip.decompress(new(name)) != raw:
            return False
        text = raw.decode('utf-8').strip()
        if match:
            prefix = re.match(r'(?://[^\r\n\u2028\u2029]*\r?\n)?const\s+'+match[1]+r'\s*=\s*', text)
            if not prefix:
                return False
            text = re.sub(r';\s*//[^\r\n\u2028\u2029]*\Z', ';', text[prefix.end():]).removesuffix(';')
        if not isinstance(json.loads(text), (dict, list)):
            return False
        content = True
    return content


def main(base):
    def git(*args):
        return subprocess.check_output(['git', *args])
    changes = git('diff', '--no-renames', '--name-status', '-z', base, 'HEAD').decode().split('\0')[:-1]
    if any(s not in ('A', 'M') for s in changes[::2]):
        return False
    paths = set(changes[1::2])
    if any(Path(p).is_symlink() or not Path(p).is_file() for p in paths):
        return False
    return classify(paths, lambda p: git('show',base+':'+p), lambda p: Path(p).read_bytes())


if __name__ == '__main__':
    try:
        print('yes' if main(sys.argv[1]) else 'no')
    except (ValueError, KeyError, TypeError, OSError, EOFError, subprocess.CalledProcessError):
        print('no')
