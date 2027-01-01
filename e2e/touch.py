"""Plays the built app without a cube: swipes, drags and taps. Usage: python3 e2e/touch.py [url]"""
import io, os, re, sys, time
from PIL import Image, ImageChops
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

    def two(x, y, u, v, dx, dy, steps=8):
        """Two fingers that move together"""
        box = page.locator('.cube canvas').bounding_box()
        size = min(box['width'], box['height'])
        at = lambda k: [{'id': i, 'x': box['x'] + box['width'] / 2 + (a + dx * k) * size, 'y': box['y'] + box['height'] / 2 + (b + dy * k) * size}
                        for i, (a, b) in enumerate(((x, y), (u, v)))]
        cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': at(0)[:1]})
        cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': at(0)})
        for i in range(1, steps + 1):
            cdp.send('Input.dispatchTouchEvent', {'type': 'touchMove', 'touchPoints': at(i / steps)})
            page.wait_for_timeout(12)
        cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})

    def picture():
        return Image.open(io.BytesIO(page.locator('.cube canvas').screenshot())).convert('RGB')

    def differs(a, b):
        """More than a few pixels along the edges"""
        d = ImageChops.difference(a, b).convert('L').point(lambda v: 255 if v > 60 else 0)
        return sum(d.histogram()[128:]) > a.width * a.height * 0.004

    # From one sticker to another: on the front for its columns and rows, on the top for F and B
    FRONT = {
        'R': (-0.041, 0.379, -0.005, -0.327),
        "R'": (-0.046, 0.052, 0.005, 0.327),
        'L': (-0.357, -0.108, 0.036, 0.313),
        "L'": (-0.322, 0.206, -0.036, -0.313),
        'U': (-0.046, 0.052, -0.311, -0.16),
        "U'": (-0.357, -0.108, 0.311, 0.16),
        'D': (-0.322, 0.206, 0.281, 0.173),
        "D'": (-0.041, 0.379, -0.281, -0.173),
        'M': (-0.21, -0.032, 0.022, 0.32),
        "M'": (-0.188, 0.288, -0.022, -0.32),
        'F': (-0.29, -0.237, 0.318, 0.145),
        "F'": (0.028, -0.092, -0.318, -0.145),
        'B': (0.285, -0.261, -0.307, -0.115),
        "B'": (-0.022, -0.376, 0.307, 0.115),
    }
    line = lambda: [m.replace('’', "'") for m in (page.locator('.move').all_inner_texts() or page.locator('.now > button').all_inner_texts())]
    slipped = lambda: page.locator('.undo, .now[data-kind=back]').count()
    shot = lambda name: page.screenshot(path=f'{SHOTS}/touch-{name}.png')
    step = lambda name: print('ok  ', name)

    # ---------------------------------------------------------------- the first thing there is: how a solve works
    page.goto(URL)
    page.get_by_role('button', name='Watch', exact=True).click()
    pictures = 1
    while page.get_by_role('button', name='Next', exact=True).count():
        page.wait_for_timeout(250)
        page.get_by_role('button', name='Next', exact=True).click()
        pictures += 1
    page.get_by_role('button', name='Previous picture').click()
    page.get_by_role('button', name='Pause').click()
    page.get_by_role('button', name='The goal').click()
    expect(page.get_by_role('heading', name='This is where you want to go')).to_be_visible()
    page.get_by_role('button', name='What now').click()
    # Each thing leads to the next one
    expect(page.get_by_text('Next: Three kinds of pieces')).to_be_visible()
    page.get_by_role('button', name='Go on').click()
    expect(page.get_by_role('heading', name='Three kinds of pieces')).to_be_visible()
    page.get_by_role('button', name='Close').click()
    next_up = lambda: page.locator('.hero h2').inner_text()
    where = lambda: page.locator('.hero small').inner_text()
    assert (next_up(), where()) == ('Three kinds of pieces', 'Stage 1 of 4, part 2 of 6'), (next_up(), where())
    for name in ('The letters R and U', 'The letters F, L, D and B', 'A 2 behind the letter', 'Your first solve', 'Watch “Daisy”'):
        page.get_by_role('button', name='Skip').click()
        assert next_up() == name, (next_up(), name)
    assert where() == 'Stage 2 of 4, step 1 of 8', where()
    step(f'the plan in {pictures} pictures, then one thing after the other')
    page.get_by_role('button', name='Watch', exact=True).click()
    page.get_by_role('button', name='Next', exact=True).wait_for()
    while page.get_by_role('button', name='Next', exact=True).count():
        page.get_by_role('button', name='Next', exact=True).click()
    expect(page.get_by_text('Next: Learn “Daisy”')).to_be_visible()
    page.get_by_role('button', name='To your path').click()
    assert next_up() == 'Learn “Daisy”', next_up()
    shot('path')

    def watch(name):
        '''Opens a step on the path, and its moving pictures'''
        if not page.get_by_role('button', name=f'Watch “{name}”').count():
            page.locator('.step-of > button').filter(has_text=name).click()
        page.get_by_role('button', name=f'Watch “{name}”').click()
    # Slow enough to follow: every turn is announced, takes its time, and stays when it is done
    button = lambda name: page.get_by_role('button', name=name, exact=True)
    watch('White corners')
    button('White on top').click()
    button('Next').click()
    count = lambda: page.locator('.turns [data-state=past]').count()
    began = time.time()
    seen = []
    while not button('Play again').count():
        if len(seen) < count():
            seen.append(round(time.time() - began, 1))
        assert time.time() - began < 25, seen
        page.wait_for_timeout(30)
    assert seen[0] > 2, f'no time to read: {seen}'
    assert all(b - a > 1.6 for a, b in zip(seen, seen[1:])), f'too fast: {seen}'
    page.wait_for_timeout(1500)
    assert count() == 4 and button('Play again').count(), 'it does not stay'
    # One turn at a time, back and on, and from any move
    button('One move back').click()
    page.wait_for_timeout(900)
    assert count() == 3
    page.wait_for_timeout(2500)
    assert count() == 3, 'it went on by itself'
    page.locator('.turns .move').first.click()
    assert count() == 0
    for _ in range(2):
        button('One move on').click()
    page.wait_for_timeout(1500)
    assert count() == 2
    # Half the speed takes twice as long, and is remembered
    for name in ('Speed 1', 'Speed 1.5', 'Speed 2'):
        button(name).click()
    began = time.time()
    button('Play').click()
    page.wait_for_function("document.querySelectorAll('.turns [data-state=past]').length === 3")
    assert time.time() - began > 3, time.time() - began
    page.goto(URL + '#story-plan')
    expect(button('Speed 0.5')).to_be_visible()
    button('Speed 0.5').click()
    page.goto(URL)
    step(f'moves are shown at {seen} seconds, one at a time if wanted, and slower or faster')
    watch('Twist corners')
    page.get_by_role('group', name='Go to').get_by_role('button').last.click()
    while page.get_by_role('button', name='Next', exact=True).count():
        page.get_by_role('button', name='Next', exact=True).click()
    page.get_by_role('button', name='To your path').click()
    page.locator('.step-of > button').filter(has_text='Twist corners').click()
    page.get_by_role('button', name='Practise “Twist corners”').click()
    expect(page.get_by_text('Without help: 0 of 3')).to_be_visible()
    expect(page.get_by_role('button', name='What do I look for?')).to_be_visible(timeout=3000)
    page.get_by_role('button', name='Explain this step').click()
    expect(page.get_by_role('heading', name='The last corners turn yellow up')).to_be_visible()
    step('one step explained, practised and explained again')

    # ---------------------------------------------------------------- lesson: the swipe has to be the move that is asked for
    page.goto(URL + '#lesson-right-top')
    page.wait_for_timeout(500)
    page.get_by_role('button', name='Next').click()
    expect(page.get_by_text('Swipe the layer on the cube, or tap here')).to_be_visible()
    shot('tip')
    # Shown first, then asked for again
    page.get_by_role('button', name='Show me').click()
    page.get_by_role('button', name='Stop').wait_for()
    began = time.time()
    page.get_by_role('button', name='Show me').wait_for(timeout=9000)
    assert time.time() - began > 1.7, 'shown too fast'
    page.wait_for_timeout(300)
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
    # The back layer from just behind its edge, where its stickers are small
    swipe(0.393, -0.332, -0.301, -0.103)
    expect(page.locator('.now strong')).to_have_text('Back, its top to the left')
    swipe(0.465, -0.218, -0.043, 0.302)
    expect(page.locator('.now strong')).to_have_text('Back, its top to the right')
    # Two fingers take the whole cube, wherever they land
    reset, front = page.get_by_role('button', name='Reset view'), page.get_by_role('button', name='To the front')
    count = lambda: page.get_by_text(re.compile('quarter turns? so far')).inner_text()
    was = count()
    page.wait_for_timeout(400)
    before = picture()
    two(-0.1, 0, 0.1, 0.1, -0.3, 0.1)
    page.wait_for_timeout(700)
    assert differs(picture(), before), 'two fingers did not turn the cube'
    assert count() == was, 'two fingers turned a layer'
    # The view stays exactly as it is when the finger lets go: sideways, up, down, and over the back layer's edge
    for name, drag in {'right': (0.46, 0.4, -0.3, 0), 'up': (-0.46, 0.35, 0.02, -0.3), 'down': (-0.46, -0.3, 0, 0.35), 'over the back layer': (0.47, -0.1, -0.35, 0.03)}.items():
        reset.click()
        expect(reset).to_have_count(0)
        page.wait_for_timeout(700)
        usual = picture()
        held = []
        swipe(*drag, until=lambda: (page.wait_for_timeout(250), held.append(picture())))
        page.wait_for_timeout(900)
        assert differs(held[0], usual), f'{name}: nothing turned'
        assert not differs(picture(), held[0]), f'{name}: the view did not stay'
        assert count() == was, f'{name}: a layer was turned'
        expect(reset).to_be_visible()
    shot('kept')
    reset.click()
    page.wait_for_timeout(700)
    # The corners: a tap for the next side, a drag like beside the cube
    usual = picture()
    page.get_by_role('button', name='See the right side').tap()
    page.wait_for_timeout(900)
    assert differs(picture(), usual)
    expect(page.locator('.now strong')).to_have_text('Whole cube to the left, like U')
    expect(reset).to_have_count(0)
    page.get_by_role('button', name='See the left side').tap()
    page.wait_for_timeout(900)
    assert not differs(picture(), usual), 'right and left again is not where it began'
    corner = page.get_by_role('button', name='See the left side').bounding_box()
    box = page.locator('.cube canvas').bounding_box()
    size = min(box['width'], box['height'])
    swipe((corner['x'] + 24 - box['x'] - box['width'] / 2) / size, (corner['y'] + 24 - box['y'] - box['height'] / 2) / size, 0.2, -0.1)
    expect(reset).to_be_visible()
    reset.click()
    page.wait_for_timeout(700)
    # Everything back one by one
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
    page.get_by_role('button', name='Go on').wait_for(timeout=5000)
    shot('goal')
    # What the step is for, in moving pictures, and back to the same solve
    page.get_by_role('button', name='See examples').click()
    expect(page.get_by_role('button', name='Next', exact=True)).to_be_visible()
    page.get_by_role('button', name='Close').click()
    # Another view stays from one step to the next. When it is about another side than the front, it says so.
    page.get_by_role('button', name='Go on').click()
    page.locator('.now > button').wait_for()
    page.wait_for_timeout(500)
    swipe(-0.46, 0.4, 0.25, -0.1)
    expect(reset).to_be_visible()
    page.get_by_role('button', name='See the right side').tap()
    page.get_by_role('button', name='See the right side').tap()
    expect(front).to_be_visible()
    title = page.locator('.about h2').inner_text()
    for _ in range(200):
        if page.locator('.about h2').count() and page.locator('.about h2').inner_text() != title:
            break
        if page.locator('.now > button').count():
            page.locator('.now > button').click(timeout=2000)
        page.wait_for_timeout(60)
    page.wait_for_timeout(300)
    expect(front).to_be_visible()
    shot('front')
    front.click()
    expect(front).to_have_count(0)
    expect(reset).to_have_count(0)
    step('the view stays the way it is left, through a layer turn and into the next step')
    goals = 1
    for i in range(1500):
        if page.get_by_role('heading', name='You solved it').count():
            break
        if page.get_by_role('button', name='Go on').count():
            page.get_by_role('button', name='Go on').click(timeout=2000)
            goals += 1
        if page.locator('.now > button').count():
            page.locator('.now > button').click(timeout=2000)
        page.wait_for_timeout(30)
    expect(page.get_by_role('heading', name='You solved it')).to_be_visible(timeout=3000)
    assert goals >= 5, goals
    step(f'guided solve, {goals} steps explained on the way')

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
