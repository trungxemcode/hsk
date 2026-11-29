import importlib.util
import hashlib
import json
from pathlib import Path
import unittest
from unittest.mock import patch


ROOT = Path(__file__).resolve().parents[1]


def load(name, filename):
    spec = importlib.util.spec_from_file_location(name, ROOT / 'tools' / filename)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


guard = load('pwa_guard_tested', 'check-pwa-release.py')
live = load('pwa_live_tested', 'verify-live-pwa.py')
prepare = load('pwa_prepare_tested', 'prepare-pwa-release.py')


class PwaReleaseGuardTests(unittest.TestCase):
    def test_next_patch_release_helper(self):
        self.assertEqual(prepare.next_release('3.3.6', 'patch'), '3.3.7')
        self.assertEqual(prepare.next_release('3.3.6', 'minor'), '3.4.1')
        self.assertEqual(prepare.next_release('5.5.9', 'patch'), '5.6.1')
        self.assertEqual(prepare.next_release('5.3.57', 'patch'), '5.4.1')
        with self.assertRaises(ValueError):
            prepare.next_release('3.3', 'patch')

    def test_actual_checkout_is_consistent(self):
        data = guard.ensure_release_integrity()
        self.assertGreaterEqual(len(data['assets']), 150)
        self.assertRegex(data['release'], r'^\d+\.\d+\.\d+$')
        self.assertRegex(data['version'], '^hsk-offline-' + data['release'].replace('.', '-') + r'(?:-r[1-9]\d*)?$')

    def test_assets_classify_ui_and_backend(self):
        names = set(guard.ensure_release_integrity()['assets'])
        self.assertTrue(guard.is_client_change('index.html', names))
        self.assertTrue(guard.is_client_change('src/modules/reading/real-reading.js', names))
        self.assertTrue(guard.is_client_change('fresh-client-feature.js', names))
        self.assertTrue(guard.is_client_change('vendor/fonts/fresh-font.woff2', names))
        self.assertFalse(guard.is_client_change('server/reading-service.mjs', names))
        self.assertFalse(guard.is_client_change('docs/ai/TASK_STATE.md', names))
        self.assertFalse(guard.is_client_change('.github/workflows/pwa-release-guard.yml', names))

    def test_font_metadata_preserves_binary_bytes(self):
        manifest = guard.ensure_release_integrity()
        fonts = [name for name in manifest['assets'] if name.endswith('.woff2')]
        self.assertTrue(fonts)
        for name in fonts:
            raw = (ROOT / name).read_bytes()
            self.assertEqual(manifest['assets'][name]['bytes'], len(raw), name)
            self.assertEqual(manifest['assets'][name]['sha256'], hashlib.sha256(raw).hexdigest(), name)

    def test_unversioned_frontend_change_is_rejected(self):
        current = guard.ensure_release_integrity()
        previous = {'version': current['version'], 'release': current['release'],
                    'assets': current['assets']}
        calls = [json.dumps(previous), 'index.html']
        with patch.object(guard, '_run', side_effect=calls):
            with self.assertRaisesRegex(ValueError, 'FRONTEND CHANGED WITHOUT PWA'):
                guard.compare_with_base('old-head', current)

    def test_backend_only_push_does_not_force_ios_download(self):
        current = guard.ensure_release_integrity()
        previous = {'version': current['version'], 'release': current['release'],
                    'assets': current['assets']}
        calls = [json.dumps(previous), 'server/reading-service.mjs\nserver/translator-worker.mjs']
        with patch.object(guard, '_run', side_effect=calls):
            self.assertEqual(guard.compare_with_base('old-head', current), [])

    def test_new_release_allows_frontend_update(self):
        current = guard.ensure_release_integrity()
        previous = {'version': 'hsk-offline-3-3-5', 'release': '3.3.5',
                    'assets': current['assets']}
        with patch.object(guard, '_run', side_effect=[json.dumps(previous), 'index.html']):
            self.assertEqual(guard.compare_with_base('old-head', current), ['index.html'])

    def test_new_public_patch_outside_range_is_rejected(self):
        assets = {}
        previous = {'release': '5.5.9', 'version': 'hsk-offline-5-5-9', 'assets': assets}
        invalid = {'release': '5.5.10', 'version': 'hsk-offline-5-5-10', 'assets': assets}
        with patch.object(guard, '_run', side_effect=[json.dumps(previous), 'index.html']):
            with self.assertRaisesRegex(ValueError, 'patch number from 1 to 9'):
                guard.compare_with_base('old-head', invalid)

    def test_legacy_public_patch_can_keep_advancing_internal_revision(self):
        previous = {'release': '5.3.57', 'version': 'hsk-offline-5-3-57', 'assets': {}}
        updated = {**previous, 'version': 'hsk-offline-5-3-57-r1'}
        with patch.object(guard, '_run', side_effect=[json.dumps(previous), 'index.html']):
            self.assertEqual(guard.compare_with_base('old-head', updated), ['index.html'])

    def test_version_without_new_semantic_release_is_rejected(self):
        current = guard.ensure_release_integrity()
        previous = {'version': 'hsk-offline-3-3-5', 'release': current['release'],
                    'assets': current['assets']}
        with patch.object(guard, '_run', side_effect=[json.dumps(previous), 'index.html']):
            with self.assertRaisesRegex(ValueError, 'new release'):
                guard.compare_with_base('old-head', current)

    def test_semantic_release_cannot_go_backwards(self):
        current = guard.ensure_release_integrity()
        parts = [int(part) for part in current['release'].split('.')]
        parts[-1] += 1
        future = '.'.join(map(str, parts))
        previous = {'version': 'hsk-offline-' + future.replace('.', '-'), 'release': future,
                    'assets': current['assets']}
        with patch.object(guard, '_run', side_effect=[json.dumps(previous), 'index.html']):
            with self.assertRaisesRegex(ValueError, 'newer semantic release'):
                guard.compare_with_base('old-head', current)

    def test_small_ui_update_advances_internal_revision(self):
        current = guard.ensure_release_integrity()
        prefix = 'hsk-offline-' + current['release'].replace('.', '-')
        previous = {**current, 'version': prefix + '-r1'}
        updated = {**current, 'version': prefix + '-r2'}
        with patch.object(guard, '_run', side_effect=[json.dumps(previous), 'index.html']):
            self.assertEqual(guard.compare_with_base('old-head', updated), ['index.html'])
        with patch.object(guard, '_run', side_effect=[json.dumps(updated), 'index.html']):
            with self.assertRaisesRegex(ValueError, 'new release or newer internal'):
                guard.compare_with_base('old-head', previous)

    def test_hash_mismatch_caught_with_single_changed_asset(self):
        current = guard.ensure_release_integrity()
        with patch.object(guard, 'source_assets', return_value=['index.html']):
            with self.assertRaisesRegex(ValueError, 'OFFLINE_FILES differs'):
                guard.ensure_release_integrity()

    def test_public_verifier_rejects_stale_deployment(self):
        current = guard.ensure_release_integrity()
        with self.assertRaisesRegex(ValueError, 'Stale public PWA version'):
            live.inspect(live.DEFAULT_SITE, current,
                         lambda url: json.dumps({'version': 'hsk-offline-3-3-3'}).encode())

    def test_public_verifier_accepts_identical_assets(self):
        current = guard.ensure_release_integrity()
        def mock_site(url):
            if 'app-version.json' in url:
                return json.dumps(current).encode()
            name = url.split('?')[0].split('/hsk/', 1)[1]
            return (ROOT / name).read_bytes()
        self.assertEqual(live.inspect(live.DEFAULT_SITE, current, mock_site),
                         current['version'])

    def test_public_verifier_detects_partial_pages_deployment(self):
        current = guard.ensure_release_integrity()
        def partial(url):
            if 'app-version.json' in url:
                return json.dumps(current).encode()
            name = url.split('?')[0].split('/hsk/', 1)[1]
            if name == 'offline-worker.js':
                return b'old cached worker'
            return (ROOT / name).read_bytes()
        with self.assertRaisesRegex(ValueError, 'Public Pages asset out of sync'):
            live.inspect(live.DEFAULT_SITE, current, partial)

    def test_public_verifier_rejects_normalized_binary_font(self):
        current = guard.ensure_release_integrity()
        def corrupted(url):
            if 'app-version.json' in url:
                return json.dumps(current).encode()
            name = url.split('?')[0].split('/hsk/', 1)[1]
            raw = (ROOT / name).read_bytes()
            return raw.replace(b'\r\n', b'\n') if name.endswith('.woff2') else raw
        with self.assertRaisesRegex(ValueError, 'Public Pages asset out of sync: vendor/fonts/'):
            live.inspect(live.DEFAULT_SITE, current, corrupted)


if __name__ == '__main__':
    unittest.main()
