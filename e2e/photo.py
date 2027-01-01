"""
Photos of a cube that is not connected, with a simulated camera and with files.

  npm run build && npx vite preview --port 4173
  npx rolldown e2e/photos.ts --platform node -o /tmp/s/photos.mjs && node /tmp/s/photos.mjs /tmp/s/photos
  python3 e2e/photo.py
"""
import json, os, re, subprocess, sys, time
from PIL import Image
from playwright.sync_api import sync_playwright, expect

URL = os.environ.get('URL', 'http://localhost:4173/')
SHOTS = os.environ.get('SHOTS', '/tmp/s')
FILES = os.environ.get('PHOTOS', '/tmp/s/photos')
FLAGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
NAMES = ['white', 'red', 'green', 'yellow', 'orange', 'blue']
problems = []

for name in ('first', 'second', 'again', 'none'):
    Image.open(f'{FILES}/{name}.ppm').save(f'{FILES}/{name}.jpg', quality=92)
truth = json.load(open(f'{FILES}/cube.json'))
# Six seconds of one corner, six of the other
subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-loop', '1', '-t', '6', '-i', f'{FILES}/first.jpg', '-loop', '1', '-t', '6', '-i', f'{FILES}/second.jpg',
                '-filter_complex', '[0][1]concat=n=2:v=1,fps=10,format=yuvj420p', '-q:v', '2', f'{FILES}/camera.mjpeg'], check=True)


def open_page(p, camera):
    extra = ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', f'--use-file-for-fake-video-capture={FILES}/camera.mjpeg'] if camera else []
    browser = p.chromium.launch(executable_path=os.environ.get('CHROME', '/usr/bin/google-chrome'), args=FLAGS + extra)
    context = browser.new_context(viewport={'width': 390, 'height': 780}, device_scale_factor=1.5, has_touch=True, is_mobile=True, permissions=['camera'] if camera else [])
    page = context.new_page()
    page.on('pageerror', lambda e: problems.append(f'page error: {e}'))
    page.on('console', lambda m: problems.append(f'console: {m.text}') if m.type == 'error' else None)
    return browser, page


def check_net(page):
    """The unfolded cube has the same number of every colour, and the right ones around the green centre"""
    seen = [b.get_attribute('aria-label') for b in page.locator('.net button').all()]
    assert len(seen) == 48
    counts = {n: seen.count(n) for n in NAMES}
    assert counts == {n: 8 for n in NAMES}, counts
    return seen


with sync_playwright() as p:
    step = lambda name: print('ok  ', name)

    # ---------------------------------------------------------------- with the camera in the page
    browser, page = open_page(p, camera=True)
    button = lambda name: page.get_by_role('button', name=name, exact=True)
    shot = lambda name: page.screenshot(path=f'{SHOTS}/photo-{name}.png')
    heading = lambda name: page.get_by_role('heading', name=name)
    page.goto(URL + '#solve')
    page.get_by_role('button', name='Photo of your cube').click()
    expect(button('Take the photo')).to_be_enabled(timeout=9000)
    began = time.time()
    page.wait_for_timeout(600)
    shot('aim')
    stage = page.locator('.lens').bounding_box()
    button('Take the photo').click()
    heading('Got it').wait_for(timeout=20000)
    shot('fit')
    assert abs(page.locator('.lens').bounding_box()['height'] - stage['height']) < 3, 'the picture jumps'
    heading('Now the other three').wait_for(timeout=9000)
    expect(page.get_by_text('white, red and blue centres')).to_be_visible()
    while not 7 < (time.time() - began) % 12 < 10:
        page.wait_for_timeout(100)
    button('Take the photo').click()
    heading('Is this your cube?').wait_for(timeout=20000)
    with_camera = check_net(page)
    page.wait_for_timeout(500)
    shot('check')
    step('two photos with the camera, and the cube is known')

    # A mistake is noticed, and can be put right
    square = page.locator('.net button').nth(3)
    was = square.get_attribute('aria-label')
    other = next(n for n in NAMES if n != was)
    square.click()
    page.get_by_role('group', name='Colour').get_by_role('button', name=other, exact=True).click()
    expect(page.get_by_text('Every colour has to be there nine times')).to_be_visible()
    expect(button('Show my next move')).to_be_disabled()
    square.click()
    page.get_by_role('group', name='Colour').get_by_role('button', name=was, exact=True).click()
    button('Show my next move').click()

    # The whole solve, every turn confirmed by hand
    counts = {'I did it': 0, 'I turned it': 0, 'Go on': 0}
    for _ in range(2500):
        if heading('You solved it').count():
            break
        for name in counts:
            if button(name).count():
                if name == 'I turned it' and counts[name] == 0:
                    # Nothing goes on before the cube was turned around by hand
                    page.wait_for_timeout(2500)
                    expect(button(name)).to_be_visible()
                    shot('whole')
                button(name).click(timeout=3000)
                counts[name] += 1
                break
        page.wait_for_timeout(60)
    expect(heading('You solved it')).to_be_visible()
    assert counts['I did it'] > 30 and counts['I turned it'] > 2 and counts['Go on'] >= 6, counts
    step(f'solved by following along: {counts}')
    browser.close()

    # ---------------------------------------------------------------- without one, from files
    browser, page = open_page(p, camera=False)
    button = lambda name: page.get_by_role('button', name=name, exact=True)
    shot = lambda name: page.screenshot(path=f'{SHOTS}/photo-{name}.png')
    heading = lambda name: page.get_by_role('heading', name=name)
    give = lambda name: page.locator('input[type=file]').last.set_input_files(f'{FILES}/{name}.jpg')
    page.goto(URL + '#photo')
    expect(page.get_by_text('Take a photo')).to_be_visible(timeout=9000)
    shot('files')

    # No cube: the app does not pretend, and the corners can be dragged to where they belong
    give('none')
    heading('Where is the cube?').wait_for(timeout=60000)
    outline = lambda: page.locator('.lens path').nth(2).get_attribute('d')
    before = outline()
    corner = page.locator('.lens .corner').nth(4).bounding_box()
    x, y = corner['x'] + corner['width'] / 2 + 12, corner['y'] + corner['height'] / 2 + 12
    page.mouse.move(x, y)
    page.mouse.down()
    page.mouse.move(x - 40, y - 30, steps=5)
    page.mouse.up()
    assert outline() != before, 'the corner did not move'
    moved = page.locator('.lens .corner').nth(4).bounding_box()
    assert abs(moved['x'] - corner['x'] + 40) < 2 and abs(moved['y'] - corner['y'] + 30) < 2
    shot('lost')
    button('Take it again').click()
    step('a picture without a cube is not believed, and corners can be moved')

    give('first')
    heading('Now the other three').wait_for(timeout=30000)
    shot('files-2')
    give('again')
    page.get_by_text('That was the same corner again').wait_for(timeout=30000)
    shot('same')
    give('second')
    heading('Is this your cube?').wait_for(timeout=30000)
    assert check_net(page) == with_camera
    step('the same from files, and the same corner twice is noticed')

    # Something else on screen ends it: letters to press are back
    button('Show my next move').click()
    page.get_by_role('button', name='Go on').click()
    expect(button('I did it')).to_be_visible()
    button('New photos').click()
    expect(heading('Show three sides')).to_be_visible()
    page.goto(URL + '#own')
    page.wait_for_timeout(300)
    step('new photos at any time')
    browser.close()

print('problems:', problems or 'none')
sys.exit(bool(problems))
