"""Makes the sample pages from the real ones in ../site-train. Run it again after changing those: python make.py"""
import pathlib, re
here = pathlib.Path(__file__).parent; site = here.parent / 'site-train'
for page in ['admin', 'score', 'checkin', 'submit', 'team', 'ticket']:
    s = (site / f'{page}.html').read_text(encoding='utf-8')
    s = re.sub(r'\?v=\w+', '', s)   # sample pages are opened from disk
    s = re.sub(r'<script src="(live|account|assets/vendor/supabase)\.js"[^>]*></script>\n?', '', s)
    s = re.sub(rf'<script src="{page}\.js"></script>\n?', '', s)
    if page == 'ticket': s = s.replace('</body>', '<script src="demo.js"></script>\n<script src="office.js"></script>\n</body>')
    s = s.replace('<script src="staff.js"></script>', f'<script src="demo.js"></script>\n<script src="staff.js"></script>\n<script src="{page}.js"></script>')
    s = re.sub(r'(src|href)="(?!https?:|#|demo\.js)([^"]+)"', r'\1="../site-train/\2"', s)
    s = s.replace('</head>', '<link rel="stylesheet" href="demo.css">\n</head>')
    (here / f'{page}.html').write_text(s, encoding='utf-8', newline='\n')
