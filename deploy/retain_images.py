#!/usr/bin/env python3
"""Remove only unused OskarLab release tags outside current + one successful fallback."""
import json
import re
import subprocess
from pathlib import Path

ROOT = Path('/opt/oskar-lab')


def retained(current, history, component):
    keep = {current}
    for line in reversed(history.splitlines()):
        parts = line.split()
        if len(parts) != 3 or parts[1] != component or not re.fullmatch(r'[0-9a-f]{40}', parts[2]):
            continue
        image = f'oskar-lab-{component}:{parts[2]}'
        if image != current:
            keep.add(image)
            break
    return keep


def main():
    env = dict(line.split('=', 1) for line in (ROOT / 'images.env').read_text().splitlines() if '=' in line)
    history = (ROOT / 'releases/history.log').read_text()
    container_ids = subprocess.check_output(['docker', 'ps', '-aq'], text=True).split()
    used = set()
    if container_ids:
        used = {c['Image'] for c in json.loads(subprocess.check_output(['docker', 'inspect', *container_ids]))}
    for component in ('frontend', 'backend'):
        current = env[component.upper() + '_IMAGE']
        if not re.fullmatch(f'oskar-lab-{component}:[0-9a-f]{{40}}', current):
            raise RuntimeError('Unexpected current release; refusing cleanup')
        keep = retained(current, history, component)
        refs = subprocess.check_output(['docker', 'image', 'ls', f'oskar-lab-{component}', '--format', '{{.Repository}}:{{.Tag}}'], text=True).splitlines()
        for ref in sorted(set(refs)):
            if ref in keep or not re.fullmatch(f'oskar-lab-{component}:[0-9a-f]{{40}}', ref):
                continue
            image = json.loads(subprocess.check_output(['docker', 'image', 'inspect', ref]))[0]
            if image['Id'] in used:
                print('Keeping container-referenced image:', ref)
                continue
            # No force: Docker also refuses removal if a new container began using it.
            subprocess.run(['docker', 'image', 'rm', ref], check=True)


if __name__ == '__main__':
    main()
