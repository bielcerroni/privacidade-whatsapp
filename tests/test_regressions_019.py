"""Regressões de interface v0.1.9 com conteúdo sintético, sem dados de contatos reais."""
from pathlib import Path
from playwright.sync_api import sync_playwright
from test_extension import setup_wa

CHROMIUM = '/usr/bin/chromium' if Path('/usr/bin/chromium').exists() else None

def test_real_archived_drawer():
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path=CHROMIUM,headless=True,args=['--no-sandbox'])
        try:
            page=b.new_page(viewport={'width':1024,'height':900});setup_wa(page)
            page.evaluate("""() => {
              document.querySelector('#app').insertAdjacentHTML('beforeend', '<div data-testid="archived-drawer" style="position:absolute;top:0;left:0;width:310px"><h2>Arquivadas</h2><div data-testid="archived-chatlist" style="margin-top:145px"><div role="listitem" data-testid="list-item-0"><div data-testid="cell-frame-container" style="height:80px;display:flex;align-items:center"><img id="archive-photo" width="40" height="40" src="data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs="><div><div data-testid="cell-frame-label"><span id="archive-label" title="Equipe Alfa">Equipe Alfa</span><span data-testid="chat-list-timestamp" id="archive-time">16:34</span></div><div data-testid="cell-frame-title"><span title="Grupo Exemplo" id="archive-name">Grupo Exemplo</span></div><div data-testid="cell-frame-secondary" id="archive-preview">Mensagem de teste</div></div></div></div></div></div>');
            }""")
            page.wait_for_function("document.querySelector('#archive-name')?.dataset.nbNameMask === 'true'")
            assert page.locator('#archive-name').evaluate('e=>getComputedStyle(e).color')=='rgba(0, 0, 0, 0)'
            assert page.locator('#archive-label').evaluate('e=>getComputedStyle(e).color')=='rgba(0, 0, 0, 0)'
            for selector in ['#archive-photo','#archive-time','#archive-preview']:
                assert page.locator(selector).evaluate('e=>getComputedStyle(e).filter').startswith('blur(')
            page.locator('#archive-preview').hover()
            page.wait_for_function("getComputedStyle(document.querySelector('#archive-preview')).filter === 'none'")
        finally:b.close()

def test_group_subtitle_outside_button():
    with sync_playwright() as p:
        b=p.chromium.launch(executable_path=CHROMIUM,headless=True,args=['--no-sandbox'])
        try:
            page=b.new_page(viewport={'width':1024,'height':900});setup_wa(page)
            page.evaluate("""() => {
              document.querySelector('#main header [data-testid="conversation-info-header-button"]').insertAdjacentHTML('afterend','<div data-testid="conversation-info-header-content"><div data-testid="chat-subtitle" id="participants">Pessoa A, Pessoa B, Você</div></div>');
            }""")
            assert page.locator('#participants').evaluate('e=>getComputedStyle(e).filter').startswith('blur(')
            page.locator('#participants').hover()
            page.wait_for_function("getComputedStyle(document.querySelector('#participants')).filter === 'none'")
        finally:b.close()

def test_pinned_strip_symbol_detection():
    with sync_playwright() as p:
        b=p.chromium.launch(executable_path=CHROMIUM,headless=True,args=['--no-sandbox'])
        try:
            page=b.new_page(viewport={'width':1024,'height':900});setup_wa(page)
            page.evaluate("""() => {
              document.querySelector('#main header').insertAdjacentHTML('afterend','<section style="height:46px;display:flex;align-items:center"><span id="pin-control">📌</span><div id="pinned-content" style="display:flex;gap:10px;align-items:center"><span dir="auto">Pessoa Exemplo</span><div data-testid="chat-msg-symbol">☷</div><span dir="ltr">Conteúdo fixado de teste</span></div></section>');
            }""")
            page.wait_for_function("document.querySelector('#pinned-content')?.dataset.nbPinnedPreview === 'true'")
            assert page.locator('#pinned-content').evaluate('e=>getComputedStyle(e).filter').startswith('blur(')
            assert page.locator('#pin-control').evaluate('e=>getComputedStyle(e).filter')=='none'
            page.locator('#pinned-content').hover()
            page.wait_for_function("getComputedStyle(document.querySelector('#pinned-content')).filter === 'none'")
        finally:b.close()

def test_grouped_stickers_each_one_remains_independent():
    with sync_playwright() as p:
        b=p.chromium.launch(executable_path=CHROMIUM,headless=True,args=['--no-sandbox'])
        try:
            page=b.new_page(viewport={'width':1024,'height':900});setup_wa(page)
            page.evaluate("""() => {
              const group=document.createElement('div');
              group.dataset.id='grouped-sticker--A-B';group.style.cssText='display:flex;gap:20px;margin-top:20px';
              for(let i=0;i<2;i++){
                const item=document.createElement('div');item.dataset.testid='grouped-sticker-item';
                item.id='sticker-'+i;item.style.cssText='width:150px;height:160px';
                item.innerHTML='<div data-testid="sticker_media_control"><span data-testid="sticker-container"><button><img width="120" height="120" src="data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs="></button></span></div><div data-testid="msg-meta">16:29 ✓✓</div>';
                group.append(item);
              }
              document.querySelector('#main header').after(group);
            }""")
            first=page.locator('#sticker-0');second=page.locator('#sticker-1')
            assert first.evaluate('e=>getComputedStyle(e).filter').startswith('blur(')
            assert second.evaluate('e=>getComputedStyle(e).filter').startswith('blur(')
            assert first.locator('[data-testid="msg-meta"]').evaluate('e=>getComputedStyle(e).filter').startswith('blur(')
            first.hover()
            page.wait_for_function("getComputedStyle(document.querySelector('#sticker-0')).filter === 'none'")
            assert second.evaluate('e=>getComputedStyle(e).filter').startswith('blur(')
            page.mouse.move(850,600)
            page.wait_for_function("getComputedStyle(document.querySelector('#sticker-0')).filter.startsWith('blur(')")
        finally:b.close()
