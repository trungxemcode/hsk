"""Unit tests for send-lockscreen-vocab.py."""
import datetime
import importlib.util
import io
import json
import os
import unittest
from unittest import mock

spec = importlib.util.spec_from_file_location('lock_vocab', 'send-lockscreen-vocab.py')
mod = importlib.util.module_from_spec(spec)
spec.loader.exec_module(mod)


class LockScreenVocabPushTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.words = mod.load_words()
        cls.by_han = {}
        for w in cls.words:
            cls.by_han.setdefault(w['han'], w)

    def test_short_meaning_on_real_words(self):
        cases = {
            '制定': ('lập ra, thiết lập', 2),
            '缩短': ('thu hẹp, rút ngắn', 2),
            '有点儿': ('hơi, có chút', 2),
            '并': ('và, đồng thời', 2),
            '爱': ('yêu', 1),
        }
        for han, (expected, max_parts) in cases.items():
            word = self.by_han[han]
            got = mod.short_meaning(word)
            self.assertEqual(got, expected, f'unexpected short meaning for {han}: {got!r}')
            self.assertNotIn('(', got)
            self.assertNotIn(')', got)
            self.assertLessEqual(len([p for p in got.split(',') if p.strip()]), max_parts)

    def test_eligible_intervals_by_slot(self):
        self.assertEqual(mod.eligible_intervals(0), ['15', '30', '60', '120', '240'])
        self.assertEqual(mod.eligible_intervals(1), ['15'])
        self.assertEqual(mod.eligible_intervals(2), ['15', '30'])
        self.assertEqual(mod.eligible_intervals(4), ['15', '30', '60'])
        self.assertEqual(mod.eligible_intervals(8), ['15', '30', '60', '120'])
        self.assertEqual(mod.eligible_intervals(16), ['15', '30', '60', '120', '240'])

    def test_payload_single_bar_and_active_hours_filters(self):
        # 2026-12-28 01:00 UTC -> 08:00 Vietnam time (UTC+7), slot index divisible by 4.
        now = datetime.datetime(2026, 12, 28, 1, 0, tzinfo=datetime.timezone.utc)
        word = self.by_han['制定']
        payload = mod.build_payload('f041b500-da77-4200-8595-179ba2c4a256', word, '5', now)
        self.assertEqual(payload['web_push_topic'], 'hsk-lockscreen-vocab')
        self.assertEqual(payload['collapse_id'], 'hsk-lockscreen-vocab')
        self.assertEqual(payload['ttl'], 1800)
        self.assertEqual(payload['data']['hsk_kind'], 'lock_vocab')
        self.assertEqual(payload['headings']['en'], '制定 · zhì dìng')
        self.assertEqual(payload['contents']['en'], 'lập ra, thiết lập · HSK 5')
        self.assertIn('lockWord=', payload['url'])
        filters = payload['filters']
        self.assertIn({'field': 'tag', 'key': 'hsk_lock_on', 'relation': '=', 'value': '1'}, filters)
        self.assertIn({'field': 'tag', 'key': 'hsk_lock_level', 'relation': '=', 'value': '5'}, filters)
        self.assertIn({'field': 'tag', 'key': 'hsk_lock_from', 'relation': '<', 'value': '9'}, filters)
        self.assertIn({'field': 'tag', 'key': 'hsk_lock_to', 'relation': '>', 'value': '8'}, filters)
        self.assertIn({'operator': 'OR'}, filters)

    def test_hours_boundaries_midnight_and_late_night(self):
        for utc_hour, expected_vn in [(17, 0), (16, 23)]:
            now = datetime.datetime(2026, 12, 28, utc_hour, 15, tzinfo=datetime.timezone.utc)
            payload = mod.build_payload('f041b500-da77-4200-8595-179ba2c4a256', self.by_han['爱'], '1', now)
            self.assertIn({'field': 'tag', 'key': 'hsk_lock_from', 'relation': '<', 'value': str(expected_vn + 1)}, payload['filters'])
            self.assertIn({'field': 'tag', 'key': 'hsk_lock_to', 'relation': '>', 'value': str(expected_vn)}, payload['filters'])
            every_tags = [f['value'] for f in payload['filters'] if f.get('key') == 'hsk_lock_every']
            self.assertEqual(every_tags, ['15'])

    def test_consecutive_slots_rotate_without_repeating(self):
        pool = [w for w in self.words if str(w.get('hsk')) == '1']
        base_slot = 10000
        keys = [mod.word_key(mod.pick_fallback_word(pool, base_slot + i, '1')) for i in range(20)]
        for i in range(1, len(keys)):
            self.assertNotEqual(keys[i], keys[i - 1], 'consecutive slots must not repeat word')
        self.assertGreaterEqual(len(set(keys)), 15)

    def test_skips_when_secrets_missing(self):
        with mock.patch.dict(os.environ, {}, clear=True):
            buf = io.StringIO()
            with mock.patch('sys.stdout', buf):
                mod.main()
            self.assertIn('Skipped', buf.getvalue())

    def test_empty_audience_passes_and_errors_redact_secret(self):
        def make_resp(data):
            resp = mock.MagicMock()
            resp.__enter__.return_value = io.StringIO(json.dumps(data))
            return resp

        with mock.patch.dict(os.environ, {'ONESIGNAL_APP_ID': 'f041b500-da77-4200-8595-179ba2c4a256', 'ONESIGNAL_REST_API_KEY': 'super-secret-key'}):
            with mock.patch('urllib.request.urlopen', side_effect=lambda *a, **kw: make_resp({'errors': ['All included subscriptions are not subscribed']})):
                mod.main()

        buf = io.StringIO()
        with mock.patch.dict(os.environ, {'ONESIGNAL_APP_ID': 'f041b500-da77-4200-8595-179ba2c4a256', 'ONESIGNAL_REST_API_KEY': 'super-secret-key'}):
            with mock.patch('urllib.request.urlopen', side_effect=lambda *a, **kw: make_resp({'errors': ['bad super-secret-key']})):
                with mock.patch('sys.stdout', buf):
                    with self.assertRaises(SystemExit):
                        mod.main()
        self.assertNotIn('super-secret-key', buf.getvalue())
        self.assertIn('[REDACTED]', buf.getvalue())


if __name__ == '__main__':
    unittest.main()
