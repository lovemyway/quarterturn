"""Drives the built app with a simulated GAN i4. Usage: python3 e2e/run.py [url]"""
import os, sys
from playwright.sync_api import sync_playwright, expect

URL = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:4173/'
FAKE = os.environ.get('FAKE', '/tmp/s/fake.js')
SHOTS = os.environ.get('SHOTS', '/tmp/s')

FLIP = {'U': 'D', 'D': 'U', 'R': 'L', 'L': 'R', 'F': 'F', 'B': 'B'}
YAW = {'F': 'R', 'R': 'B', 'B': 'L', 'L': 'F', 'U': 'U', 'D': 'D'}  # after y, what is in front was on the right


def quarters(alg, spin=0):
    """Moves seen yellow up → what the cube itself feels, one quarter turn at a time"""
    out = []
    for m in alg.split():
        face = m[0]
        for _ in range(spin):
            face = YAW[face]
        n = 2 if m.endswith('2') else 1
        out += [FLIP[face] + ("'" if m.endswith("'") else '')] * n
    return out


with sync_playwright() as p:
    browser = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=[
        '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    context = browser.new_context(viewport={'width': 390, 'height': 780}, device_scale_factor=1.5, has_touch=True)
    context.add_init_script(path=FAKE)
    page = context.new_page()
    problems = []
    page.on('pageerror', lambda e: problems.append(str(e)))
    page.on('console', lambda m: problems.append(m.text) if m.type == 'error' and 'Failed to load' not in m.text else None)

    def turn(moves, pause=70):
        for m in moves:
            page.evaluate('m => fake.turn(m)', m)
            page.wait_for_timeout(pause)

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
    expect(page.get_by_text('Take back')).to_be_visible()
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
    def ua_turns(spin):
        # M2 = R2 L2 as felt; the hold tips by x' for every M, so U alternates between sides
        page_moves, tip = [], 0
        ring = ['U', 'F', 'D', 'B']  # what is on top after tipping by x once, twice, …
        for m in ua.split():
            if m[0] == 'M':
                n = {'M': 1, "M'": 3, 'M2': 2}[m]
                page_moves += {1: ["R", "L'"], 3: ["R'", 'L'], 2: ['R', "L'", 'R', "L'"]}[n]
                tip = (tip - n) % 4
            else:
                n = 2 if m.endswith('2') else 1
                page_moves += [ring[tip]] * n
        return [q for m in page_moves for q in quarters(m, spin)]
    turn(ua_turns(1))
    expect(page.get_by_text('Clean,')).to_be_visible(timeout=2000)
    shot('ua')
    page.wait_for_timeout(1200)
    turn(ua_turns(3))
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
    turn(quarters("R U2 F' L D2 B' R2 U' F D L' B2 U R' F2"), 40)
    expect(page.get_by_text('Plan again now')).to_be_visible()
    shot('lost')
    page.wait_for_timeout(4200)
    assert not page.locator('.undo').count(), 'the coach did not plan again'
    shot('guided')
    for i in range(60):
        if page.get_by_role('heading', name='You solved it').count():
            break
        moves = page.locator('.move').all_inner_texts()
        hold = text('.quiet span')
        front = {'green': 0, 'orange': 1, 'blue': 2, 'red': 3}[hold.split(', ')[1].split()[0]]
        spin, felt = front, []
        for m in moves:
            m = m.replace('’', "'")
            if m[0] == 'y':
                spin = (spin + {'': 1, '2': 2, "'": 3}[m[1:]]) % 4
            else:
                felt += quarters(m, spin)
        if i in (4, 9, 14):
            shot(f'guided-{i}')
        turn(felt, 25)
        assert not page.locator('.undo').count(), f'step {i} went wrong: {moves}, {hold}'
        page.wait_for_function("!document.querySelector('.move[data-state=past]') && !document.querySelector('.strip-box [data-done]')", timeout=4000)
        page.wait_for_timeout(60)
    expect(page.get_by_role('heading', name='You solved it')).to_be_visible()
    assert page.evaluate("fake.cube.every((v, i) => v === i)")
    step(f'guided solve finishes in {i} steps and the cube really is solved')

    # ---------------------------------------------------------------- timed solve
    page.goto(URL + '#timer')
    page.wait_for_timeout(400)
    scramble = [m.replace('’', "'") for m in page.locator('.move').all_inner_texts()]
    shot('mix')
    turn(quarters(' '.join(scramble)), 25)
    expect(page.get_by_role('heading', name='Ready')).to_be_visible(timeout=3000)
    undo = [m if m.endswith('2') else m[0] if m.endswith("'") else m + "'" for m in reversed(scramble)]
    turn(quarters(' '.join(undo)), 60)
    expect(page.get_by_role('button', name='Watch it again')).to_be_visible(timeout=2000)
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
            turn(quarters(' '.join(plain(m) for m in page.locator('.move').all_inner_texts())), 20)
            page.wait_for_timeout(1150)
        assert not page.locator('.undo').count(), name
    expect(page.get_by_text('Longest so far: 6 moves')).to_be_visible()
    step('notation drills')

    # ---------------------------------------------------------------- algorithm drills
    page.goto(URL + '#practice')
    page.get_by_role('button', name='Full PLL').click()
    page.get_by_role('button', name='F2L').click()
    page.get_by_role('button', name='Read and turn').click()
    page.wait_for_timeout(300)
    for i in range(6):
        moves = [plain(m) for m in page.locator('.move').all_inner_texts()]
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
    page.get_by_role('button', name='Sune', exact=True).click()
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
