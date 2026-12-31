"""Plays the built app without a cube: swipes, drags and taps. Usage: python3 e2e/touch.py [url]"""
import os, re, sys
from playwright.sync_api import sync_playwright, expect

URL = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:4173/'
SHOTS = os.environ.get('SHOTS', '/tmp/s')

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=[
        '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    context = browser.new_context(viewport={'width': 390, 'height': 780}, device_scale_factor=1.5, has_touch=True, is_mobile=True)
    page = context.new_page()
    problems = []
    page.on('pageerror', lambda e: problems.append(str(e)))
    page.on('console', lambda m: problems.append(m.text) if m.type == 'error' and 'Failed to load' not in m.text else None)
    cdp = context.new_cdp_session(page)

    def swipe(x, y, dx, dy, steps=8, pause=12, until=None):
        """A finger on the picture. x and y from the middle of it, in parts of its shorter side"""
        box = page.locator('.cube canvas').bounding_box()
        size = min(box['width'], box['height'])
        at = lambda k: [{'x': box['x'] + box['width'] / 2 + (x + dx * k) * size, 'y': box['y'] + box['height'] / 2 + (y + dy * k) * size}]
        cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': at(0)})
        for i in range(1, steps + 1):
            cdp.send('Input.dispatchTouchEvent', {'type': 'touchMove', 'touchPoints': at(i / steps)})
            page.wait_for_timeout(pause)
        if until:
            until()
        cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})

    # From one sticker to another: on the front for its columns and rows, on the top for F and B
    FRONT = {
        'R': (0.01, 0.342, 0.001, -0.345),
        "R'": (0.011, -0.003, -0.001, 0.345),
        'L': (-0.324, -0.103, 0.026, 0.326),
        "L'": (-0.298, 0.223, -0.026, -0.326),
        'U': (0.011, -0.003, -0.335, -0.1),
        "U'": (-0.324, -0.103, 0.335, 0.1),
        'D': (-0.298, 0.223, 0.308, 0.119),
        "D'": (0.01, 0.342, -0.308, -0.119),
        'M': (-0.164, -0.055, 0.014, 0.335),
        "M'": (-0.15, 0.28, -0.014, -0.335),
        'F': (-0.268, -0.227, 0.335, 0.087),
        "F'": (0.067, -0.139, -0.335, -0.087),
        'B': (0.255, -0.272, -0.31, -0.067),
        "B'": (-0.054, -0.339, 0.31, 0.067),
    }
    line = lambda: [m.replace('’', "'") for m in (page.locator('.move').all_inner_texts() or page.locator('.now > button').all_inner_texts())]
    slipped = lambda: page.locator('.undo, .now[data-kind=back]').count()
    shot = lambda name: page.screenshot(path=f'{SHOTS}/touch-{name}.png')
    step = lambda name: print('ok  ', name)

    # ---------------------------------------------------------------- lesson: the swipe has to be the move that is asked for
    page.goto(URL + '#lesson-right-top')
    page.wait_for_timeout(500)
    page.get_by_role('button', name='Next').click()
    expect(page.get_by_text('Swipe the layer on the cube, or tap here')).to_be_visible()
    shot('tip')
    done = []
    for _ in range(4):
        page.wait_for_timeout(250)
        for move in line():
            swipe(*FRONT[move])
            page.wait_for_timeout(200)
            assert not slipped(), f'{move} was taken for something else: {page.locator(".now strong").inner_text()}'
            done.append(move)
        page.wait_for_timeout(1000)
    assert not page.get_by_text('Swipe the layer on the cube').count()
    step(f"swipes are read as {' '.join(done)}")
    page.goto(URL + '#lesson-four-more')
    page.wait_for_timeout(300)
    seen = []
    for _ in range(12):
        if page.get_by_role('button', name='Next', exact=True).count():
            page.get_by_role('button', name='Next', exact=True).click()
        elif page.locator('.now').count():
            # A line of several moves: the one that is due
            move = page.locator('.now > button').inner_text().replace('’', "'")
            seen.append(move)
            swipe(*FRONT[move])
            page.wait_for_timeout(150)
            assert not slipped(), move
            page.wait_for_timeout(850)
        elif page.locator('.options button').count():
            page.locator('.options button').first.click()
        page.wait_for_timeout(200)
    step(f"{' '.join(seen)} by swipe as well")

    # ---------------------------------------------------------------- free play
    page.goto(URL + '#play')
    # The lessons left their turns on it
    page.get_by_role('button', name='Reset').click()
    expect(page.get_by_role('heading', name='All yours')).to_be_visible()
    swipe(*FRONT['R'])
    expect(page.get_by_text('1 quarter turn so far')).to_be_visible()
    expect(page.locator('.now strong')).to_have_text('Right side up')
    swipe(*FRONT["R'"])
    page.wait_for_timeout(200)
    expect(page.get_by_role('heading', name='All yours')).to_be_visible()
    # A small pull springs back, a flick does not have to be long
    swipe(*FRONT['R'][:2], 0, -0.05, steps=6, pause=60)
    page.wait_for_timeout(300)
    expect(page.get_by_role('heading', name='All yours')).to_be_visible()
    swipe(*FRONT['R'][:2], 0, -0.09, steps=3, pause=8)
    expect(page.get_by_text('3 quarter turns')).to_be_visible()
    # Two swipes right after each other, the second one before the first has come to rest
    swipe(*FRONT['U'], steps=4, pause=5)
    swipe(*FRONT['U'], steps=4, pause=5)
    expect(page.get_by_text('5 quarter turns')).to_be_visible()
    # The middle column is one slice, and two turns of the outer sides
    swipe(*FRONT['M'])
    expect(page.get_by_text('7 quarter turns')).to_be_visible()
    expect(page.locator('.now strong')).to_have_text('Middle slice down')
    swipe(*FRONT['R'][:2], 0, -0.17, until=lambda: (page.wait_for_timeout(120), shot('held')))
    page.wait_for_timeout(300)
    shot('play')
    # Whole cube around, then everything back one by one
    before = page.locator('.cube canvas').screenshot()
    swipe(0.42, 0.42, -0.45, 0, until=lambda: page.wait_for_timeout(150))
    page.wait_for_timeout(700)
    assert page.locator('.cube canvas').screenshot() != before, 'the cube did not stay turned around'
    swipe(*FRONT['L'])
    page.wait_for_timeout(200)
    for _ in range(12):
        if page.get_by_role('heading', name='All yours').count():
            break
        page.get_by_role('button', name='Undo').click()
        page.wait_for_timeout(350)
    expect(page.get_by_role('heading', name='All yours')).to_be_visible()
    page.wait_for_timeout(600)
    shot('undone')
    step('free play: pull, flick, quick swipes, slices, the whole cube, and undo back to solved')

    page.get_by_role('button', name='Mix').click()
    page.wait_for_timeout(2200)
    expect(page.get_by_role('heading', name='Go on')).to_be_visible()
    shot('mixed')
    page.get_by_role('button', name='Solve it with hints').click()
    expect(page.get_by_role('heading', name='Your turn')).to_be_visible()

    # ---------------------------------------------------------------- a whole solve with hints, on screen, turned around in between
    for i in range(60):
        if page.get_by_role('heading', name='You solved it').count():
            break
        if i % 4 == 1:
            swipe(0.42, 0.42, -0.45, 0)
            page.wait_for_timeout(500)
        for name in ('Which step is this?', 'What do I look for?', 'Show the moves'):
            page.get_by_role('button', name=name).click()
        page.locator('.now').wait_for(timeout=3000)
        if i == 5:
            page.wait_for_timeout(900)
            shot('own')
        for _ in range(60):
            tile = page.locator('.now > button')
            if not tile.count():
                break
            tile.click()
            page.wait_for_timeout(25)
        page.wait_for_function("!document.querySelector('.now') && !document.querySelector('.second:disabled')", timeout=4000)
        page.wait_for_timeout(60)
    expect(page.get_by_role('heading', name='You solved it')).to_be_visible(timeout=3000)
    page.wait_for_timeout(900)
    shot('solved')
    step(f'a solve with hints in {i} steps, tapping the tile')

    # ---------------------------------------------------------------- guided, timed, one step and the cross, all without hands
    page.goto(URL + '#guided')
    page.get_by_role('button', name='Mix it up').click()
    page.locator('.now').wait_for(timeout=5000)
    for i in range(1500):
        if page.get_by_role('heading', name='You solved it').count():
            break
        if page.locator('.now > button').count():
            page.locator('.now > button').click(timeout=2000)
        page.wait_for_timeout(30)
    expect(page.get_by_role('heading', name='You solved it')).to_be_visible(timeout=3000)
    step('guided solve')

    page.goto(URL + '#timer')
    page.get_by_role('button', name='No cube at hand? Solve on screen').click()
    expect(page.get_by_role('heading', name='Ready')).to_be_visible(timeout=5000)
    swipe(*FRONT['R'])
    expect(page.get_by_role('heading', name='Solving')).to_be_visible()
    shot('timer')
    page.goto(URL + '#cross-plan')
    expect(page.get_by_text('away')).to_be_visible(timeout=4000)
    swipe(0.42, 0.42, -0.45, 0)
    page.wait_for_timeout(500)
    page.get_by_role('button', name='Show the way from here').click()
    page.wait_for_timeout(700)
    shot('cross')
    for _ in range(9):
        moves = page.locator('.move').all_inner_texts()
        if not moves or page.get_by_role('button', name='Next cross').count():
            break
        m = moves[0]
        for _ in range(2 if m.endswith('2') else 1):
            page.locator('.pad').get_by_text(m[0] + ('’' if m.endswith('’') else ''), exact=True).dispatch_event('pointerdown')
        page.wait_for_timeout(120)
    expect(page.get_by_role('button', name='Next cross')).to_be_visible(timeout=3000)
    page.goto(URL + '#step-top-cross')
    expect(page.get_by_role('button', name='What do I look for?')).to_be_visible(timeout=3000)
    step('timer, cross drill and single steps start mixed')

    # ---------------------------------------------------------------- the first screen
    page.goto(URL + '#learn')
    page.wait_for_timeout(500)
    shot('learn')
    page.goto(URL + '#solve')
    page.wait_for_timeout(300)
    page.screenshot(path=f'{SHOTS}/touch-hub.png', full_page=True)

    print('problems:', problems or 'none')
    browser.close()
    sys.exit(1 if problems else 0)
