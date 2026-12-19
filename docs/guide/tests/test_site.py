"""Dependency-free checks. Run with --media to require the final JA/EN assets."""
import argparse
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlsplit
import re

SITE = Path(__file__).resolve().parents[1]
BOUNDARIES = [0, 5, 11, 18, 25, 32, 39, 45, 48]

class Page(HTMLParser):
    def __init__(self):
        super().__init__()
        self.nodes = []
        self.copy = []
    def handle_starttag(self, tag, attrs):
        self.nodes.append((tag, dict(attrs)))
    def handle_data(self, data):
        self.copy.append(data)

def check(page, lang, media):
    p = Page()
    src = (SITE / page).read_text(encoding='utf-8')
    p.feed(src)
    one = lambda tag: [a for t,a in p.nodes if t==tag]
    assert one('html')[0]['lang'] == lang
    assert len(one('h1')) == 1 and len(one('h2')) == 1 and len(one('h3')) == 8
    ids = [a['id'] for _,a in p.nodes if 'id' in a]
    assert len(set(ids)) == len(ids)
    chapters = [a for t,a in p.nodes if t=='section' and a.get('class')=='step']
    assert [int(a['data-start']) for a in chapters]+[int(chapters[-1]['data-end'])] == BOUNDARIES
    assert [int(a['data-end']) for a in chapters] == BOUNDARIES[1:]
    assert [a['id'] for a in chapters] == [f'ch-{i}' for i in range(1,9)]
    hrefs = [a['href'] for _,a in p.nodes if 'href' in a]
    assert all(hrefs.count('#ch-'+str(i)) == 2 for i in range(1,9))
    assert any(a.get('aria-current')=='page' and a.get('hreflang')==lang for a in one('a'))
    assert {a['hreflang'] for a in one('link') if 'hreflang' in a} == {'ja','en'}
    assert len(one('video')) == 1
    film = one('video')[0]
    assert all(k in film for k in ('controls','muted','playsinline','poster','src','aria-label'))
    assert 'autoplay' not in film
    assert film['src']==f'./assets/agent-pr-bus-preview-{lang}.mp4'
    assert film['poster']==f'./assets/agent-pr-bus-poster-{lang}.jpg'
    assert hrefs.count(film['src']) >= 3
    assert len(one('noscript')) == 1 and one('button')[0]['type']=='button'
    for _,a in p.nodes:
        for attr in ('aria-labelledby','aria-controls'):
            if attr in a:
                assert all(ref in ids for ref in a[attr].split()), (attr,a)
        for attr in ('href','src','poster'):
            if attr in a:
                link = a[attr]
                u=urlsplit(link)
                assert not u.scheme and not u.netloc and not u.path.startswith('/'), link
                if u.fragment: assert u.fragment in ids, link
                if u.path:
                    f = (SITE / u.path).resolve()
                    assert f.is_relative_to(SITE)
                    if media or f.suffix not in {'.mp4','.jpg'}: assert f.is_file(), link
    assert not re.search(r'\son(?:click|load|error|scroll)\s*=',src,re.I)
    for word in ['REQUEST','ACK','REPORT','cid','MICA','ASTER','aster-7','Webhook' if lang=='ja' else 'webhook']:
        assert word in ''.join(p.copy),word

if __name__=='__main__':
    parser=argparse.ArgumentParser();parser.add_argument('--media',action='store_true');args=parser.parse_args()
    for name,lang in [('index.html','ja'),('en.html','en')]:
        check(name,lang,args.media)
    script=(SITE/'story.js').read_text();style=(SITE/'story.css').read_text()
    assert not re.search(r'\b(fetch|XMLHttpRequest|WebSocket|sendBeacon)\s*\(',script)
    assert not re.search(r'addEventListener\([\x22\x27](wheel|touchmove|keydown)',script)
    assert 'preventDefault(' not in script
    assert 'prefers-reduced-motion: reduce' in script
    assert 'position:sticky' in style and '@media print' in style
    assert not re.search(r'@import|https?://',style)
    assert (SITE/'.nojekyll').is_file()
    print('PASS: bilingual content, chapter intervals, fallback player, accessibility references, local links, no navigation interception'+(', final media present.' if args.media else ' (media presence not required).'))
