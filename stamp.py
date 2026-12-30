"""Run this after changing anything in site-train or site-train-v2: python stamp.py
Adds a code made from each file's contents to its link (base.css?v=1a2b3c4d), so browsers never mix an old saved file with a new page.
Then remakes the sample pages in demo/."""
import hashlib, pathlib, re, runpy
root = pathlib.Path(__file__).parent
def link(m):
    code = hashlib.sha256((site / m[2]).read_bytes().replace(b'\r\n', b'\n')).hexdigest()[:8]
    return f'{m[1]}="{m[2]}?v={code}"'
for page in [p for name in ('site-train', 'site-train-v2') for p in (root / name).glob('*.html')]:
    site = page.parent
    old = page.read_text(encoding='utf-8')
    new = re.sub(r'\b(src|href|data-then)="((?!https?:)[^"?]+\.(?:js|css))(?:\?v=\w+)?"', link, old)
    if new != old: page.write_text(new, encoding='utf-8', newline='\n'); print('updated', site.name, page.name)
runpy.run_path(str(root / 'demo' / 'make.py'))
