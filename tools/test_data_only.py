import gzip
import unittest
from data_only import classify


class ContentScope(unittest.TestCase):
    def test_allowlist(self):
        p = 'content/data/words.js'
        raw = b'const words = [{"han":"x"}];'
        def fast(files):
            try:
                return classify(set(files), files.get, files.get)
            except ValueError:
                return False
        self.assertTrue(fast({p:raw,p+'.gz':gzip.compress(raw)}))
        self.assertTrue(fast({'lesson-content-hsk3.json':b'[]'}))
        self.assertTrue(fast({p:raw+b'\n// License'}))
        self.assertFalse(fast({p:raw+b'// License\nalert(1)'}))
        self.assertFalse(fast({p:raw+b'alert(1)'}))
        self.assertFalse(fast({p:raw,p+'.gz':gzip.compress(b'[]')}))
        for name in ['app.js','site-design-config.json','studio-layout.css','offline.js','.github/workflows/studio-ui.yml']:
            self.assertFalse(fast({p:raw,name:b'{}'}))
        self.assertFalse(fast({}))

    def test_only_generated_worker_versions(self):
        old = {'app-version.json':b'{"version":"hsk-offline-1-2-3"}','OneSignalSDKWorker.js':b'importScripts("offline-worker.js?v=1-2-3");'}
        new = {k:v.replace(b'1-2-3',b'1-2-4') for k,v in old.items()}
        new['lessons-data.json'] = b'[]'
        self.assertTrue(classify(set(new),old.get,new.get))
        new['OneSignalSDKWorker.js'] += b'alert(1)'
        self.assertFalse(classify(set(new),old.get,new.get))
