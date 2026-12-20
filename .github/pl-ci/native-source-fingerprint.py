"""Deterministic source identity for native test evidence. No user data."""
import hashlib, json
from pathlib import Path

def fingerprint(root: Path) -> str:
    manifest=json.loads((root/'production-release-manifest.json').read_text(encoding='utf-8'))
    files=set(manifest['rootFiles'])
    files.update({'.github/pl-ci/round187-native-fullapp-restore-browser.py',
                  '.github/pl-ci/round251-native-result-attestation.py',
                  '.github/pl-ci/native-source-fingerprint.py'})
    entries={}
    for rel in sorted(files):
        path=(root/rel).resolve()
        if not path.is_relative_to(root.resolve()) or not path.is_file():
            raise ValueError('Missing or invalid source path: '+rel)
        entries[rel]=hashlib.sha256(path.read_bytes()).hexdigest()
    return hashlib.sha256(json.dumps(entries,sort_keys=True,separators=(',',':')).encode()).hexdigest()
