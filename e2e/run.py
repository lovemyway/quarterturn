"""Drives the built app with a simulated GAN i4. Usage: python3 e2e/run.py [url]"""
import math, os, re, sys
from playwright.sync_api import sync_playwright, expect

URL = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:4173/'
FAKE = os.environ.get('FAKE', '/tmp/s/fake.js')
SHOTS = os.environ.get('SHOTS', '/tmp/s')

FACES = 'URFDLB'
# What is in each place after the whole cube is turned once
AFTER = {'x': dict(U='F', F='D', D='B', B='U', R='R', L='L'),
         'y': dict(F='R', R='B', B='L', L='F', U='U', D='D'),
         'z': dict(U='L', R='U', D='R', L='D', F='F', B='B')}
# Slices and wide turns as a smart cube feels them: outer faces, then the whole cube
FELT = {'M': (['R', "L'"], "x'"), 'E': (['U', "D'"], "y'"), 'S': (["F'", 'B'], 'z'),
        'r': (['L'], 'x'), 'l': (['R'], "x'"), 'u': (['D'], 'y'), 'd': (['U'], "y'"), 'f': (['B'], 'z'), 'b': (['F'], "z'")}
YELLOW = dict(U='D', R='L', F='F', D='U', L='R', B='B')


def turned(hold, rotation):
    for _ in range({'': 1, '2': 2, "'": 3}[rotation[1:]]):
        hold = {place: hold[AFTER[rotation[0]][place]] for place in FACES}
    return hold


def quarters(alg, spin=0):
    """Moves seen yellow up, turned around `spin` times → what the cube feels, one quarter turn at a time"""
    hold = YELLOW
    for _ in range(spin):
        hold = turned(hold, 'y')
    out = []
    for m in alg.split():
        times = {'': 1, '2': 2, "'": 3}[m[1:]]
        if m[0] in 'xyz':
            hold = turned(hold, m)
            continue
        faces, rotation = FELT.get(m[0], ([m[0]], None))
        if times == 3:
            faces = [f[0] if f.endswith("'") else f + "'" for f in faces]
            rotation = rotation and (rotation[0] if rotation.endswith("'") else rotation + "'")
        for _ in range(2 if times == 2 else 1):
            out += [hold[f[0]] + f[1:] for f in faces]
            if rotation:
                hold = turned(hold, rotation)
    return out


with sync_playwright() as p:
    browser = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=[
        '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    context = browser.new_context(viewport={'width': 390, 'height': 780}, device_scale_factor=1.5, has_touch=True)
    context.add_init_script(path=FAKE)
    # What would be said, instead of a voice
    context.add_init_script('''
      window.said = [];
      Object.defineProperty(window, 'speechSynthesis', { value: { getVoices: () => [], cancel() {}, speak(u) { said.push(u.text); setTimeout(() => u.onend?.(), 5) } } });
    ''')
    page = context.new_page()
    problems = []
    page.on('pageerror', lambda e: problems.append(str(e)))
    page.on('console', lambda m: problems.append(m.text) if m.type == 'error' and 'Failed to load' not in m.text else None)

    def turn(moves, pause=70):
        for m in moves:
            page.evaluate('m => fake.turn(m)', m)
            page.wait_for_timeout(pause)

    slipped = lambda: page.locator('.undo, .now[data-kind=back]').count()
    # A single move is only on the card
    line = lambda: page.locator('.move').all_inner_texts() or page.locator('.now > b').all_inner_texts()
    card = lambda: page.locator('.now strong').inner_text()

    def settled():
        """The step is over and the next one is on screen"""
        page.wait_for_function("!document.querySelector('.move[data-state=past], .now[data-kind=done]')", timeout=4000)
        page.wait_for_timeout(60)

    def shot(name):
        page.screenshot(path=f'{SHOTS}/e2e-{name}.png')

    def text(sel):
        return page.locator(sel).first.inner_text()

    def step(name):
        print('ok  ', name)

    # ---------------------------------------------------------------- connect
    page.goto(URL)
    page.get_by_role('button', name='Connect cube').click()
    page.wait_for_timeout(200)
    shot('sheet')
    page.get_by_role('button', name='Find my cube').click()
    expect(page.get_by_label('Address, ends in A2:6E')).to_be_visible()
    shot('address')
    page.locator('#mac').fill('0c3d5ebda26f')
    expect(page.get_by_text('should end in A2:6E')).to_be_visible()
    page.get_by_role('button', name='Connect', exact=True).click()
    expect(page.get_by_text('No readable answer')).to_be_visible(timeout=8000)
    page.locator('#mac').fill('0c3d5ebda26e')
    page.get_by_role('button', name='Connect', exact=True).click()
    expect(page.get_by_role('heading', name='GANi4_A26E')).to_be_visible(timeout=6000)
    expect(page.get_by_text('Battery 73%, GANi4 firmware 1.12')).to_be_visible()
    shot('connected')
    page.get_by_role('dialog').get_by_role('button', name='Close').click()
    step('connects, rejects a wrong address, accepts the right one')

    # ---------------------------------------------------------------- lesson
    page.goto(URL + '#lesson-right-top')
    turn(["B"] * 4)
    expect(page.get_by_role('heading', name='R turns the right side up')).to_be_visible()
    turn(quarters('F'))
    expect(page.get_by_text('Take that turn back')).to_be_visible()
    shot('slip')
    turn(quarters("F'") + quarters('R'))
    expect(page.get_by_role('heading', name='R’ turns it back down')).to_be_visible(timeout=3000)
    turn(quarters("R'"))
    expect(page.get_by_role('heading', name='U turns the top')).to_be_visible(timeout=3000)
    step('lesson: full circle goes on, a slip is explained, the right turn advances')

    # ---------------------------------------------------------------- learn a case, green not in front
    page.goto(URL + '#train-pll-ua')
    page.wait_for_timeout(400)
    ua = "M2 U M U2 M' U M2"
    turn(quarters(ua, 1))
    expect(page.get_by_text('Clean,')).to_be_visible(timeout=2000)
    shot('ua')
    page.wait_for_timeout(1200)
    turn(quarters(ua, 3))
    expect(page.get_by_text('Clean,')).to_be_visible(timeout=2000)
    step('slices are followed from two different sides')

    # ---------------------------------------------------------------- lost packets
    page.goto(URL + '#train-tr-right')
    page.wait_for_timeout(400)
    page.evaluate('fake.lose = 1')
    turn(quarters("R U R' U'"))
    expect(page.get_by_text('Clean,')).to_be_visible(timeout=2000)
    step('a lost notification is recovered from the history')
    page.wait_for_timeout(1300)
    turn(quarters("R U R'"))
    page.evaluate('fake.lose = 1')
    turn(quarters("U'"))
    expect(page.get_by_text('Clean,')).to_be_visible(timeout=3000)
    step('a lost last turn is recovered from the next state')

    # ---------------------------------------------------------------- half visible, then from memory
    page.wait_for_timeout(1300)
    for _ in range(4):
        turn(quarters("R U R' U'"))
        page.wait_for_timeout(1200)
    expect(page.get_by_role('heading', name='Right trigger from memory')).to_be_visible()
    shot('learned')
    step('the ladder ends with the case learned')

    # ---------------------------------------------------------------- guided solve from a real mess
    page.goto(URL + '#guided')
    page.wait_for_timeout(300)
    # The goal of a step comes first, once. A full circle goes on without a hand on the phone.
    goal = page.get_by_role('button', name='Go on')
    expect(goal).to_be_visible()
    shot('goal')
    turn(['U'] * 4)
    expect(goal).to_have_count(0)
    turn(quarters("R U2 F' L D2 B' R2 U' F D L' B2 U R' F2"), 40)
    expect(page.get_by_text('Plan again now')).to_be_visible()
    shot('lost')
    page.wait_for_timeout(4200)
    assert not slipped(), 'the coach did not plan again'
    shot('guided')
    def follow(name, shots=()):
        """Do whatever the coach says until the cube is solved"""
        seen = []
        for i in range(60):
            if page.get_by_role('heading', name='You solved it').count():
                break
            if goal.count():
                goal.click()
                page.locator('.now').wait_for()
            moves = [m.replace('’', "'") for m in line()]
            title = text('.step h2')
            front = ['green', 'orange', 'blue', 'red'].index(text('.tally').split(', ')[1].split()[0])
            if i in shots:
                shot(f'{name}-{i}')
            seen.append(title)
            turn(quarters(' '.join(moves), front), 25)
            assert not slipped(), f'{name} step {i} went wrong: {title}: {moves}, front {front}'
            settled()
        expect(page.get_by_role('heading', name='You solved it')).to_be_visible()
        assert page.evaluate("fake.cube.every((v, i) => v === i)")
        return seen

    steps = follow('guided', (4, 9, 14))
    step(f'guided solve finishes in {len(steps)} steps and the cube really is solved')

    # ---------------------------------------------------------------- turning the whole cube
    def hold_like(heading):
        """Yellow up, turned to the left by `heading` degrees, as the cube reports it"""
        # Red to the left, blue away, white down. The world of the sensor: x right, y away, z up.
        half = math.radians(-heading) / 2
        c, k = math.cos(half), math.sin(half)
        # (turn around z) times (half turn around y)
        page.evaluate('q => fake.tilt(...q)', [-k, c, 0, 0])

    page.goto(URL + '#guided')
    page.wait_for_timeout(300)
    turn(quarters("R U2 F' L D2 B' R2 U' F D L' B2 U R' F2"), 25)
    page.wait_for_timeout(1700)
    heading, noticed, fronts = 0, 0, ['green', 'orange', 'blue', 'red']
    for i in range(60):
        hold_like(heading)
        if page.get_by_role('heading', name='You solved it').count():
            break
        moves = [m.replace('’', "'") for m in line()]
        front = fronts.index(text('.tally').split(', ')[1].split()[0])
        done = 0
        for k, m in enumerate(moves):
            if m[0] != 'y':
                continue
            turn(quarters(' '.join(moves[done:k]), front), 25)
            page.wait_for_timeout(80)
            quarter = {'': 1, '2': 2, "'": 3}[m[1:]]
            front = (front + quarter) % 4
            expect(page.locator('.now strong')).to_have_text(f'Whole cube: {fronts[front]} side to the front')
            if noticed == 0:
                page.wait_for_timeout(900)
                shot('spin')
            way = {'': 90, '2': 180, "'": -90}[m[1:]]
            for part in (0.3, 0.6):
                hold_like(heading + way * part * 0.7)
            page.wait_for_timeout(60)
            assert card().startswith('Whole cube'), 'noticed before the cube was turned'
            heading += way
            hold_like(heading + 9)
            expect(page.locator('.now strong')).not_to_have_text(re.compile('Whole cube'), timeout=600)
            expect(page.locator('.tally')).to_have_text(f'Yellow on top, {fronts[front]} in front')
            noticed += 1
            if noticed == 1:
                page.wait_for_timeout(900)
                shot('spun')
            done = k + 1
        turn(quarters(' '.join(moves[done:]), front), 25)
        assert not slipped(), moves
        settled()
    expect(page.get_by_role('heading', name='You solved it')).to_be_visible()
    assert noticed > 2
    step(f'the app notices all {noticed} turns of the whole cube, and only once they are made')
    page.evaluate('fake.drop()')
    expect(page.get_by_role('button', name=re.compile('73'))).to_be_visible(timeout=5000)

    # ---------------------------------------------------------------- guided solve with chosen algorithms
    page.goto(URL + '#solve')
    page.get_by_text('Chosen sets', exact=True).click()
    page.get_by_text('Solve the cross without the daisy').click()
    shot('method')
    for sets in (['F2L', 'Two-look OLL', 'Two-look PLL'], ['F2L', 'Full OLL', 'Full PLL']):
        page.goto(URL + '#solve')
        for chip in page.locator('.method .chips button').all():
            if (chip.get_attribute('aria-pressed') == 'true') != (chip.inner_text() in sets):
                chip.click()
        for mix in ("R U2 F' L D2 B' R2 U' F D L' B2 U R' F2 U2 L", "L2 B U' R F2 D' L' U2 B' R2 F U L D2 R' B U'"):
            page.goto(URL + '#guided')
            expect(page.get_by_role('heading', name=re.compile('You solved it|Your cube is solved'))).to_be_visible()
            turn(quarters(mix), 25)
            page.wait_for_timeout(1700)
            steps = follow('sets-' + sets[1].split()[0].lower(), (0, 1, 2, 5, 6, 7))
            assert any('pair' in s for s in steps) and any(s.startswith(('Finish', 'Corners first')) for s in steps), steps
            assert not any('petal' in s or 'corner,' in s for s in steps), steps
        step(f"guided solve with {', '.join(sets)}: {len(steps)} steps")

    # ---------------------------------------------------------------- fewest turns
    page.goto(URL + '#solve')
    page.get_by_text('Fewest turns', exact=True).click()
    shot('fewest-method')
    page.goto(URL + '#guided')
    turn(quarters("R U2 F' L D2 B' R2 U' F D L' B2 U R' F2 U2 L B D' R"), 25)
    read = lambda: [m.replace('’', "'") for m in line()]
    expect(page.get_by_text('Solved in')).to_be_visible(timeout=20000)
    shot('fewest-first')
    expect(page.get_by_text('A half turn counts as one')).to_be_visible(timeout=15000)
    shot('fewest')
    plan = read()
    assert len(plan) <= 21, plan
    turn(quarters(' '.join(plan[:5])), 25)
    page.get_by_role('button', name='Change method').click()
    page.get_by_role('button', name='Back to the solve').click()
    expect(page.get_by_text(f'{len(plan) - 5} turns left')).to_be_visible()
    # Wander off: a new way has to come up from wherever the cube is then
    other = [f for f in 'RUF' if f not in (plan[4][0], plan[5][0])][0]
    turn(quarters(f"{other} L {other}' B U2"), 25)
    expect(page.get_by_text('Look again now')).to_be_visible()
    page.get_by_role('button', name='Look again now').click()
    expect(page.get_by_text('Solved in')).to_be_visible(timeout=8000)
    page.wait_for_timeout(300)
    # Start before the search is over: the plan must not change any more
    turn(quarters(read()[0]), 25)
    second = read()
    page.wait_for_timeout(4500)
    assert read() == second, 'the plan changed after the first turn'
    turn(quarters(' '.join(second[1:])), 25)
    expect(page.get_by_role('heading', name='You solved it')).to_be_visible(timeout=3000)
    assert page.evaluate("fake.cube.every((v, i) => v === i)")
    step(f'fewest turns: {len(plan)}, and {len(second)} after wandering off')
    page.goto(URL + '#solve')
    page.get_by_text('Beginner', exact=True).click()

    # ---------------------------------------------------------------- on your own
    heading = lambda: text('.step h2')
    ask = lambda name: page.get_by_role('button', name=name).click()

    def do_shown():
        """The moves on screen, from the hold that is written above the picture"""
        moves = [m.replace('’', "'") for m in line()]
        front = ['green', 'orange', 'blue', 'red'].index(text('.tally').split(', ')[1].split()[0])
        turn(quarters(' '.join(moves), front), 25)
        assert not slipped(), moves

    page.goto(URL + '#own')
    expect(page.get_by_role('heading', name='Mix the cube first')).to_be_visible()
    turn(quarters('R U F'), 25)
    expect(page.get_by_role('heading', name='Your turn')).to_be_visible(timeout=3000)
    turn(quarters("F' U' R'"), 60)
    expect(page.get_by_role('heading', name='Solved, all by yourself')).to_be_visible(timeout=3000)
    turn(quarters("R U2 F' L D2 B' R2 U' F D L' B2 U R' F2"), 25)
    expect(page.get_by_role('heading', name='Your turn')).to_be_visible(timeout=3000)
    shot('own')
    asked = []
    for i in range(45):
        if page.get_by_role('heading', name='You solved it').count():
            break
        ask('Which step is this?')
        name = heading()
        if i == 0:
            shot('own-step')
        ask('What do I look for?')
        title = heading()
        if name == 'White corners' and 'White corners' not in [n for n, _ in asked]:
            shot('own-look')
            # Turning the top while thinking does not change what this is about
            turn(quarters('U'), 25)
            ask('Show the moves')
            assert text('.about h2') == title, (title, text('.about h2'))
            page.wait_for_timeout(700)
            shot('own-moves')
        else:
            ask('Show the moves')
        asked.append((name, title))
        do_shown()
        page.wait_for_function("!document.querySelector('.now')", timeout=4000)
        page.wait_for_timeout(80)
        if name == 'Middle layer' and not any(n == 'lost' for n, _ in asked):
            # Get lost, and find the way back
            asked.append(('lost', ''))
            turn(quarters("R U R' F"), 25)
            expect(page.get_by_role('heading', name='Something finished has come apart')).to_be_visible(timeout=5000)
            shot('own-lost')
            ask('Take back 4 turns')
            do_shown()
            expect(page.get_by_role('heading', name='Your turn')).to_be_visible(timeout=3000)
    expect(page.get_by_role('heading', name='You solved it')).to_be_visible(timeout=3000)
    assert page.evaluate("fake.cube.every((v, i) => v === i)")
    names = [n for i, (n, _) in enumerate(asked) if n != 'lost' and n not in [m for m, _ in asked[:i]]]
    assert names[:4] == ['Daisy', 'White cross', 'White corners', 'Middle layer'], names
    page.wait_for_timeout(300)
    shot('own-done')
    step(f'on your own: hints name {len(names)} steps, stay with one piece, and lead back after getting lost')

    # ---------------------------------------------------------------- one step at a time
    page.goto(URL + '#practice')
    shot('practice')
    lengths = {}
    before = {id: page.evaluate('(id) => JSON.parse(localStorage.quarterturn).state.steps[id]?.done ?? 0', id) for id in ('daisy', 'cross', 'corners', 'middle', 'top-cross', 'top-edges', 'place', 'twist')}
    for id in ('daisy', 'cross', 'corners', 'middle', 'top-cross', 'top-edges', 'place', 'twist'):
        page.goto(URL + '#step-' + id)
        for round in range(1, 3):
            begins = page.get_by_role('button', name='What do I look for?')
            expect(page.locator('.now').or_(begins)).to_be_visible(timeout=9000)
            page.wait_for_timeout(100)
            # A cube that is at this step already needs no setting up
            setup = [] if begins.count() else [m.replace('’', "'") for m in line()]
            lengths.setdefault(id, []).append(len(setup))
            if id == 'middle':
                shot(f'step-setup-{round}')
            turn(quarters(' '.join(setup)), 25)
            expect(page.get_by_role('button', name='What do I look for?')).to_be_visible(timeout=3000)
            if id == 'middle' and round == 1:
                page.wait_for_timeout(300)
                shot('step-go')
            for _ in range(14):
                ask('What do I look for?')
                ask('Show the moves')
                do_shown()
                page.wait_for_timeout(950)
                if not page.get_by_role('button', name='What do I look for?').count():
                    break
            page.wait_for_function('([id, n]) => JSON.parse(localStorage.quarterturn).state.steps[id]?.done === n', arg=[id, before[id] + round], timeout=9000)
            expect(page.get_by_text(re.compile(r'Without help: \d of 3|done, 0 without help'))).to_be_visible(timeout=9000)
    assert all(n[1] for n in lengths.values()), lengths
    step(f'every step can be repeated, set up in {lengths}')

    # Three times without help, and the step is yours. Turning the set-up back does it.
    page.evaluate("fake.cube = Uint8Array.from({ length: 54 }, (_, i) => i); fake.state()")
    page.goto(URL + '#learn')
    page.wait_for_timeout(500)
    page.goto(URL + '#step-middle')
    for round in range(3):
        expect(page.get_by_text(f'Without help: {round} of 3')).to_be_visible(timeout=9000)
        expect(page.locator('.now')).to_be_visible(timeout=9000)
        page.wait_for_timeout(100)
        setup = quarters(' '.join(m.replace('’', "'") for m in line()))
        turn(setup, 25)
        expect(page.get_by_role('button', name='What do I look for?')).to_be_visible(timeout=3000)
        page.wait_for_timeout(200)
        turn([m[0] if m.endswith("'") else m + "'" for m in reversed(setup)], 60)
    expect(page.get_by_role('heading', name='“Middle layer” is yours')).to_be_visible(timeout=4000)
    page.wait_for_timeout(1200)
    shot('reached')
    page.get_by_role('button', name=re.compile('^Next: ')).click()
    page.wait_for_timeout(500)
    assert not page.get_by_role('heading', name='“Middle layer” is yours').count()
    step('three times without help make a step yours, and the path goes on')

    # ---------------------------------------------------------------- read aloud
    page.goto(URL + '#lesson-right-top')
    page.wait_for_timeout(300)
    assert page.evaluate('said.length') == 0, 'speaks without being asked'
    turn(["B"] * 4)
    page.get_by_role('button', name='Read moves aloud').click()
    page.wait_for_timeout(300)
    turn(quarters('F') + quarters("F'"), 400)
    turn(quarters('R'), 50)
    page.wait_for_timeout(1400)
    said = page.evaluate('said')
    assert said == ['Right side up', 'Back: Front counter-clockwise', 'Right side up', 'Right side down'], said
    page.get_by_role('button', name=re.compile('73')).click()
    page.wait_for_timeout(200)
    shot('voice')
    page.get_by_role('button', name='“R”').click()
    page.wait_for_timeout(300)
    assert page.evaluate('said.at(-1)') in ('R', 'R prime'), page.evaluate('said')
    page.get_by_role('button', name='Off', exact=True).click()
    page.get_by_role('dialog').get_by_role('button', name='Close').click()
    step('moves are read aloud, in words and by letter')

    # ---------------------------------------------------------------- ten minutes a day
    page.evaluate("fake.cube = Uint8Array.from({ length: 54 }, (_, i) => i); fake.state()")
    page.wait_for_timeout(500)
    page.goto(URL + '#learn')
    page.wait_for_timeout(300)
    shot('learn')
    page.locator('.today button').click()
    page.wait_for_timeout(300)
    shot('today')
    parts = page.locator('.parts b').all_inner_texts()
    for part in parts:
        page.locator('.foot .primary').click()
        page.wait_for_timeout(500)
        if part == 'Reviews':
            for _ in range(20):
                if page.locator('.parts').count():
                    break
                # Looking it up brings a case back, but only twice when time is short
                ask('Show the moves')
                turn(quarters(' '.join(m.replace('’', "'") for m in line())), 25)
                page.wait_for_timeout(1500)
        elif part == 'Letters':
            for _ in range(15):
                turn(quarters(text('.letter').replace('’', "'")), 20)
                page.wait_for_timeout(420)
        elif part == 'A guided solve':
            page.evaluate("fake.cube = Uint8Array.from({ length: 54 }, (_, i) => i); fake.state()")
            page.wait_for_timeout(600)
            turn(quarters("R U2 F' L D2 B'"), 25)
            page.wait_for_timeout(1700)
            follow('today')
            page.get_by_role('button', name='Go on').click()
        elif part == 'A solve on your own':
            page.evaluate("fake.cube = Uint8Array.from({ length: 54 }, (_, i) => i); fake.state()")
            page.wait_for_timeout(600)
            turn(quarters("R U F'"), 25)
            page.wait_for_timeout(1700)
            turn(quarters("F U' R'"), 60)
            page.get_by_role('button', name='Go on').click()
        else:
            for _ in range(3):
                begins = page.get_by_role('button', name='What do I look for?')
                expect(page.locator('.now').or_(begins)).to_be_visible(timeout=9000)
                page.wait_for_timeout(100)
                # The cube may be at this step already
                if not begins.count():
                    turn(quarters(' '.join(m.replace('’', "'") for m in line())), 25)
                expect(begins).to_be_visible(timeout=3000)
                for _ in range(14):
                    ask('What do I look for?')
                    ask('Show the moves')
                    do_shown()
                    page.wait_for_timeout(950)
                    if not page.get_by_role('button', name='What do I look for?').count():
                        break
        expect(page.locator('.parts')).to_be_visible(timeout=4000)
    expect(page.get_by_role('heading', name='That is it for today')).to_be_visible()
    shot('today-done')
    page.get_by_role('button', name='Done', exact=True).click()
    expect(page.get_by_text('Repeated for today')).to_be_visible()
    step(f"ten minutes: {', '.join(parts)}")

    # ---------------------------------------------------------------- cross drill
    page.goto(URL + '#cross-plan')
    for round in range(3):
        page.wait_for_timeout(300)
        turn(quarters(' '.join(m.replace('’', "'") for m in line())), 25)
        expect(page.get_by_text('away')).to_be_visible(timeout=3000)
        if round == 0:
            shot('cross')
        page.get_by_role('button', name='Show the way from here').click()
        for _ in range(9):
            moves = page.locator('.move').all_inner_texts()
            if not moves:
                break
            turn(quarters(moves[0].replace('’', "'")), 25)
            page.wait_for_timeout(80)
            if page.get_by_role('button', name='Next cross').count():
                break
        expect(page.get_by_role('button', name='Next cross')).to_be_visible(timeout=2000)
        if round == 0:
            page.get_by_role('button', name='Watch the shortest way').click()
            page.wait_for_timeout(600)
            shot('cross-done')
        page.get_by_role('button', name='Next cross').click()
    step('cross drill')

    # ---------------------------------------------------------------- timed solve
    page.wait_for_timeout(500)
    page.evaluate("fake.cube = Uint8Array.from({ length: 54 }, (_, i) => i); fake.state()")
    page.goto(URL + '#timer')
    page.wait_for_timeout(400)
    scramble = [m.replace('’', "'") for m in line()]
    shot('mix')
    turn(quarters(' '.join(scramble)), 25)
    expect(page.get_by_role('heading', name='Ready')).to_be_visible(timeout=3000)
    undo = [m if m.endswith('2') else m[0] if m.endswith("'") else m + "'" for m in reversed(scramble)]
    turn(quarters(' '.join(undo)), 60)
    expect(page.get_by_role('button', name='Watch it again')).to_be_visible(timeout=2000)
    page.get_by_role('button', name='Next solve').click()
    page.wait_for_timeout(300)
    # A solve that ends with a Sune and a T: both cases should be named afterwards
    ending = "R U R' R U R' U R U2 R' U R U R' U' R' F R2 U' R' U' R U R' F'".split()
    turn(quarters(' '.join(m if m.endswith('2') else m[0] if m.endswith("'") else m + "'" for m in reversed(ending))), 25)
    page.wait_for_timeout(300)
    page.get_by_role('button', name='Already mixed, start from here').click()
    turn(quarters(' '.join(ending)), 60)
    expect(page.get_by_text('These cases came up')).to_be_visible(timeout=2000)
    expect(page.locator('.came-up b').nth(0)).to_have_text('Sune')
    expect(page.locator('.came-up b').nth(1)).to_have_text('T')
    shot('solved')
    page.get_by_role('button', name='Watch it again').click()
    page.wait_for_timeout(1500)
    shot('replay')
    step('scramble, solve, splits and replay')

    # ---------------------------------------------------------------- notation drills
    plain = lambda m: m.replace('’', "'")
    inverse = lambda m: m if m.endswith('2') else m[0] if m.endswith("'") else m + "'"
    page.goto(URL + '#turn-it')
    page.wait_for_timeout(300)
    for _ in range(14):
        turn(quarters(plain(text('.letter'))), 20)
        page.wait_for_timeout(420)
    expect(page.get_by_text('14 in a row')).to_be_visible()
    shot('turn-it')
    page.goto(URL + '#undo-it')
    for _ in range(4):
        expect(page.get_by_text('Now turn it back')).to_be_visible()
        turn(quarters(inverse(plain(text('.letter')))), 20)
        page.wait_for_timeout(500)
    expect(page.get_by_text('4 in a row')).to_be_visible()
    for name, rounds in (('read-line', 3), ('keep-it', 4)):
        page.goto(URL + '#' + name)
        page.wait_for_timeout(300)
        for _ in range(rounds):
            turn(quarters(' '.join(plain(m) for m in line())), 20)
            page.wait_for_timeout(1150)
        assert not slipped(), name
    expect(page.get_by_text('Longest so far: 6 moves')).to_be_visible()
    step('notation drills')

    # ---------------------------------------------------------------- algorithm drills
    page.goto(URL + '#practice')
    page.get_by_role('button', name='Full PLL').click()
    page.get_by_role('button', name='F2L').click()
    page.get_by_role('button', name='Read and turn').click()
    page.wait_for_timeout(300)
    for i in range(6):
        moves = [plain(m) for m in line()]
        if any(m[0] not in 'URFDLB' for m in moves):
            page.goto(URL + '#practice')
            page.get_by_role('button', name='Read and turn').click()
            page.wait_for_timeout(300)
            continue
        turn(quarters(' '.join(moves), i % 4), 20)
        expect(page.get_by_text('Clean,')).to_be_visible(timeout=1500)
        page.wait_for_timeout(1100)
    for name in ('From memory', 'Finish it', 'Which algorithm?'):
        page.goto(URL + '#practice')
        page.get_by_role('button', name=name).click()
        page.wait_for_timeout(400)
        shot(name.lower().replace(' ', '-').replace('?', ''))
    page.locator('.options button').first.click()
    step('algorithm drills')

    # ---------------------------------------------------------------- back button and tabs
    page.goto(URL + '#algorithms')
    page.get_by_role('button', name='Full OLL').click()
    page.get_by_role('button', name=re.compile('^Sune')).click()
    page.get_by_role('button', name='Close').click()
    expect(page.get_by_role('heading', name='Full OLL')).to_be_visible()
    page.get_by_role('button', name='Back', exact=True).click()
    expect(page.get_by_role('heading', name='Algorithms')).to_be_visible()
    step('closing a screen leads back to where it was opened')

    # ---------------------------------------------------------------- reconnect
    page.goto(URL + '#learn')
    page.evaluate('fake.drop()')
    expect(page.get_by_role('button', name='Reconnecting…')).to_be_visible()
    expect(page.get_by_role('button', name='Cube 73%')).to_be_visible(timeout=5000)
    step('comes back by itself after a dropped connection')

    print('problems:', problems or 'none')
    browser.close()
    sys.exit(1 if problems else 0)
