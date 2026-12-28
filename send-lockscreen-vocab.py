"""Scheduled OneSignal single-bar Lock Screen vocabulary sender (stdlib only)."""
import datetime
import hashlib
import json
import os
from pathlib import Path
import re
import urllib.error
import urllib.request
from urllib.parse import quote
import uuid

SITE = 'https://trungxemcode.github.io/hsk/'
TAG = 'hsk-lockscreen-vocab'
LEVELS = ('1', '2', '3', '4', '5', '6', 'all')
INTERVALS = ('15', '30', '60', '120', '240')
PAREN_RE = re.compile(r'\([^()]*\)|（[^（）]*）')
HV_WRAP_RE = re.compile(r'^([^()]+)\(([^()]+)\)\s*$')
SPLIT_RE = re.compile(r'[;/,·|]+')


def load_words(path=None):
    target = Path(path) if path else Path(__file__).resolve().parent / 'content' / 'data' / 'words.js'
    text = target.read_text(encoding='utf-8')
    marker = 'const words = '
    idx = text.find(marker)
    if idx < 0:
        raise ValueError('Cannot locate words array in words.js')
    body = text[idx + len(marker):].strip()
    if body.endswith(';'):
        body = body[:-1].strip()
    data = json.loads(body)
    if not isinstance(data, list) or not data:
        raise ValueError('Parsed words array is empty or invalid')
    return data


def strip_parenthetical(text):
    out = str(text or '')
    while True:
        updated = PAREN_RE.sub(' ', out)
        if updated == out:
            break
        out = updated
    return re.sub(r'\s+', ' ', out).strip()


def short_meaning(word, max_senses=2, max_chars=56):
    limit = max(1, int(max_senses))
    char_limit = max(12, int(max_chars))
    base = str(word.get('primaryMean') or word.get('mean') or '').strip()
    if not base:
        return ''
    hv = str(word.get('hv') or '').strip()
    if hv:
        match = HV_WRAP_RE.match(base)
        if match and match.group(1).strip().casefold() == hv.casefold():
            base = match.group(2).strip()
    cleaned = strip_parenthetical(base)
    if not cleaned:
        cleaned = re.sub(r'\s+', ' ', re.sub(r'[()（）]', ' ', base)).strip()
    parts = [re.sub(r'\s+', ' ', p).strip() for p in SPLIT_RE.split(cleaned)]
    kept = []
    seen = set()
    lead_words = set()
    for part in parts:
        if not part:
            continue
        lower = part.casefold()
        if lower in seen:
            continue
        if ' ' not in lower and lower in lead_words:
            continue
        seen.add(lower)
        kept.append(part)
        if ' ' in lower:
            lead_words.add(lower.split(' ', 1)[0])
        if len(kept) >= limit:
            break
    if not kept:
        return ''
    result = ', '.join(kept)
    if len(result) > char_limit:
        if len(kept) > 1 and len(kept[0]) <= char_limit:
            return kept[0]
        sliced = result[:char_limit - 1]
        boundary = sliced.rfind(' ')
        cut = sliced[:boundary] if boundary > char_limit * 0.4 else sliced
        result = cut.rstrip(' ,;:.·-') + '…'
    return result


def word_key(word):
    return word.get('learningKey') or f"{word.get('hsk', '')}|{word.get('han', '')}|{word.get('pin', '')}"


def eligible_intervals(slot_index):
    minutes = int(slot_index) * 15
    return [iv for iv in INTERVALS if minutes % int(iv) == 0]


def pick_fallback_word(pool, slot_index, level):
    if not pool:
        raise ValueError('Cannot pick fallback word from empty pool')
    count = len(pool)
    cycle = int(slot_index) // count
    pos = int(slot_index) % count
    seed_bytes = hashlib.sha256(f'hsk-lock-vocab:{level}:{cycle}'.encode('utf-8')).digest()
    offset = int.from_bytes(seed_bytes[:8], 'big') % count
    # Pick a stride coprime to count so every cycle visits each index exactly once.
    stride = (int.from_bytes(seed_bytes[8:16], 'big') % max(1, count - 1)) + 1 if count > 1 else 1
    if count > 1:
        while True:
            a, b = stride, count
            while b:
                a, b = b, a % b
            if a == 1:
                break
            stride = (stride % (count - 1)) + 1
    idx = (offset + pos * stride) % count
    word = pool[idx]
    if count > 1 and pos == 0 and cycle > 0:
        prev_word = pick_fallback_word(pool, int(slot_index) - 1, level)
        if word_key(word) == word_key(prev_word):
            word = pool[(idx + 1) % count]
    return word


def build_filters(level, vn_hour, intervals):
    filters = []
    for i, iv in enumerate(intervals):
        if i > 0:
            filters.append({'operator': 'OR'})
        filters.extend([
            {'field': 'tag', 'key': 'hsk_lock_on', 'relation': '=', 'value': '1'},
            {'field': 'tag', 'key': 'hsk_lock_level', 'relation': '=', 'value': str(level)},
            {'field': 'tag', 'key': 'hsk_lock_from', 'relation': '<', 'value': str(int(vn_hour) + 1)},
            {'field': 'tag', 'key': 'hsk_lock_to', 'relation': '>', 'value': str(int(vn_hour))},
            {'field': 'tag', 'key': 'hsk_lock_every', 'relation': '=', 'value': str(iv)},
        ])
    return filters


def build_payload(app_id, word, level, now):
    slot_index = int(now.timestamp()) // 900
    vn_hour = (now + datetime.timedelta(hours=7)).hour
    intervals = eligible_intervals(slot_index)
    mean = short_meaning(word) or 'Xem nghĩa trong app'
    key = word_key(word)
    han = str(word.get('han', ''))
    pin = str(word.get('pin', ''))
    hsk = str(word.get('hsk', ''))
    return {
        'app_id': app_id,
        'target_channel': 'push',
        'web_push_topic': TAG,
        'collapse_id': TAG,
        'ttl': 1800,
        'headings': {'en': f'{han} · {pin}' if pin else han},
        'contents': {'en': f'{mean} · HSK {hsk}' if hsk else mean},
        'url': f'{SITE}app-hoc-hsk.html?mode=learn&lockWord={quote(key, safe="")}',
        'data': {
            'hsk_kind': 'lock_vocab',
            'han': han,
            'pin': pin,
            'mean': mean,
            'hsk': hsk,
            'key': key,
            'slot': slot_index,
        },
        'filters': build_filters(level, vn_hour, intervals),
        'idempotency_key': str(uuid.uuid5(uuid.NAMESPACE_URL, f'{app_id}/lock-vocab/{slot_index}/{level}')),
    }


def main():
    app_id = os.environ.get('ONESIGNAL_APP_ID', '')
    key = os.environ.get('ONESIGNAL_REST_API_KEY', '')
    if not app_id or not key:
        print('Skipped: OneSignal secrets are not configured.')
        return
    now = datetime.datetime.now(datetime.timezone.utc)
    slot_index = int(now.timestamp()) // 900
    words = load_words()
    for level in LEVELS:
        pool = words if level == 'all' else [w for w in words if str(w.get('hsk')) == level]
        if not pool:
            continue
        chosen = pick_fallback_word(pool, slot_index, level)
        body = build_payload(app_id, chosen, level, now)
        request = urllib.request.Request(
            'https://api.onesignal.com/notifications?c=push',
            data=json.dumps(body).encode('utf-8'),
            headers={'Authorization': 'Key ' + key, 'Content-Type': 'application/json'},
        )
        try:
            with urllib.request.urlopen(request, timeout=25) as response:
                result = json.load(response)
            errors = result.get('errors') or []
            no_audience = errors in (
                ['All included players are not subscribed'],
                ['All included subscriptions are not subscribed'],
            )
            if errors and not no_audience:
                redacted = json.dumps(errors).replace(key, '[REDACTED]')
                print(f'OneSignal validation errors (level {level}): {redacted}')
                raise SystemExit('OneSignal rejected lock screen vocab request.')
            print(f'Level {level}: ' + ('accepted.' if result.get('id') else 'no matching devices.'))
        except urllib.error.HTTPError as error:
            raise SystemExit(f'OneSignal lock screen vocab failed (level {level}): HTTP {error.code}') from None
        except (urllib.error.URLError, TimeoutError, ValueError):
            raise SystemExit(f'OneSignal lock screen vocab failed (level {level}): network or JSON error.') from None


if __name__ == '__main__':
    main()
