"""Regression tests for the publication byte boundary (anonymous fixtures)."""
import contextlib
import importlib.util
import io
import os
import shutil
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

spec = importlib.util.spec_from_file_location('check_site', Path(__file__).with_name('check-site.py'))
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)

HTML = b'\xef\xbb\xbf<!doctype html>\r\n<html><script>const x=1;</script>\r\n</html>\r\n'

class StageIntegrityTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.root = Path(self.temp.name)
        self.site = self.root / '_site'
        (self.root / 'assets').mkdir()
        (self.root / 'index.html').write_bytes(HTML)
        (self.root / 'assets/social-preview.png').write_bytes(b'anonymous placeholder')
        self.addCleanup(self.temp.cleanup)

    def stage(self):
        with patch.object(module, 'ROOT', self.root), patch.object(sys, 'argv', ['check-site.py', '--out', str(self.site)]), contextlib.redirect_stdout(io.StringIO()):
            module.main()

    def test_validated_html_bytes_are_preserved_including_bom_crlf(self):
        source = self.root / 'index.html'
        source.chmod(0o640)
        os.utime(source, ns=(1700000000000000000, 1700000000000000000))
        self.stage()
        staged = self.site / 'index.html'
        self.assertEqual(staged.read_bytes(), HTML)
        self.assertEqual(staged.stat().st_mtime_ns, source.stat().st_mtime_ns)
        self.assertEqual(staged.stat().st_mode & 0o777, source.stat().st_mode & 0o777)
        self.assertTrue((self.site / '.nojekyll').is_file())

    def test_source_changed_after_validation_is_rejected(self):
        copy2 = shutil.copy2
        def changed(source, dest):
            if source == self.root / 'index.html':
                source.write_bytes(source.read_bytes().replace(b'x=1', b'x=;'))
            return copy2(source, dest)
        with patch.object(module.shutil, 'copy2', side_effect=changed):
            with self.assertRaisesRegex(ValueError, 'Staged HTML differs from verified input'):
                self.stage()
        self.assertFalse((self.site / '.nojekyll').exists())

    def test_corrupt_staged_html_is_rejected(self):
        copy2 = shutil.copy2
        def corrupt(source, dest):
            result = copy2(source, dest)
            if source == self.root / 'index.html':
                dest.write_bytes(dest.read_bytes().replace(b'x=1', b'x=2'))
            return result
        with patch.object(module.shutil, 'copy2', side_effect=corrupt):
            with self.assertRaisesRegex(ValueError, 'Staged HTML differs from verified input'):
                self.stage()
        self.assertFalse((self.site / '.nojekyll').exists())

    def test_missing_social_file_does_not_leave_publication_marker(self):
        (self.root / 'assets/social-preview.png').unlink()
        self.site.mkdir()
        (self.site / 'old.txt').write_text('prior staging output', encoding='utf-8')
        with self.assertRaises(FileNotFoundError):
            self.stage()
        old = list(self.root.glob('_site.previous-*'))
        self.assertEqual(len(old), 1)
        self.assertEqual((old[0] / 'old.txt').read_text(encoding='utf-8'), 'prior staging output')
        self.assertFalse((self.site / '.nojekyll').exists())

    def test_newline_only_copy_change_is_not_accepted(self):
        copy2 = shutil.copy2
        def change_newline(source, dest):
            result = copy2(source, dest)
            if source == self.root / 'index.html':
                dest.write_bytes(dest.read_bytes().replace(b'\r\n', b'\n'))
            return result
        with patch.object(module.shutil, 'copy2', side_effect=change_newline):
            with self.assertRaisesRegex(ValueError, 'Staged HTML differs from verified input'):
                self.stage()
        self.assertFalse((self.site / '.nojekyll').exists())

    def test_invalid_utf8_leaves_prior_stage_unchanged(self):
        self.site.mkdir()
        (self.site / 'old.txt').write_text('prior staging output', encoding='utf-8')
        (self.root / 'index.html').write_bytes(b'\xff')
        with self.assertRaises(UnicodeDecodeError):
            self.stage()
        self.assertEqual((self.site / 'old.txt').read_text(encoding='utf-8'), 'prior staging output')
        self.assertEqual(list(self.root.glob('_site.previous-*')), [])

    def test_lone_cr_and_utf8_are_preserved_as_original_bytes(self):
        raw = '<html>\r<!-- café -->\r<script>const x=1;\rconst y=2;</script>\r</html>'.encode('utf-8')
        (self.root / 'index.html').write_bytes(raw)
        self.stage()
        self.assertEqual((self.site / 'index.html').read_bytes(), raw)

    def test_staged_read_failure_does_not_leave_publication_marker(self):
        read_bytes = Path.read_bytes
        def fail_staged_read(path):
            if path == self.site / 'index.html':
                raise OSError('synthetic staged read failure')
            return read_bytes(path)
        with patch.object(Path, 'read_bytes', autospec=True, side_effect=fail_staged_read):
            with self.assertRaisesRegex(OSError, 'synthetic staged read failure'):
                self.stage()
        self.assertFalse((self.site / '.nojekyll').exists())

if __name__ == '__main__':
    unittest.main()
