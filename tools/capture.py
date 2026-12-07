"""Render social videos of the tree, frame by frame.

    python3 tools/capture.py story        # 1080x1920 (Instagram / Threads stories)
    python3 tools/capture.py landscape    # 1920x1080 (X feed)

Serves the site on port 8766, opens the capture page in your browser, saves
each frame the page sends, then joins them into an MP4 with ffmpeg. Keep the
browser tab open until it says done. Videos land in ./videos/.
"""
import http.server
import os
import shutil
import subprocess
import sys
import threading
import webbrowser

PORT = 8766
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(os.getcwd(), 'videos')
done = threading.Event()


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k):
        super().__init__(*a, directory=ROOT, **k)

    def log_message(self, *a):
        pass

    def do_POST(self):
        parts = self.path.strip('/').split('/')
        body = self.rfile.read(int(self.headers.get('Content-Length', 0)))
        if len(parts) == 3 and parts[0] == 'frame' and parts[1].isalnum() and parts[2].isdigit():
            d = os.path.join(OUT, 'frames-' + parts[1])
            os.makedirs(d, exist_ok=True)
            with open(os.path.join(d, 'f%05d.jpg' % int(parts[2])), 'wb') as f:
                f.write(body)
        elif len(parts) == 3 and parts[0] == 'done' and parts[1].isalnum() and parts[2].isdigit():
            try:
                encode(parts[1], int(parts[2]))
            finally:
                done.set()
        else:
            self.send_response(400); self.end_headers(); return
        self.send_response(204)
        self.end_headers()


def encode(name, fps):
    frames = os.path.join(OUT, 'frames-' + name)
    mp4 = os.path.join(OUT, f'minnesota-seasons-tree-{name}.mp4')
    subprocess.run([
        'ffmpeg', '-y', '-loglevel', 'error', '-framerate', str(fps),
        '-i', os.path.join(frames, 'f%05d.jpg'),
        '-c:v', 'libx264', '-profile:v', 'high', '-pix_fmt', 'yuv420p',
        '-crf', '20', '-maxrate', '12M', '-bufsize', '24M', '-preset', 'slow', '-movflags', '+faststart', mp4,
    ], check=True)
    shutil.rmtree(frames)
    print('Saved', mp4)


if __name__ == '__main__':
    name = sys.argv[1] if len(sys.argv) > 1 else 'story'
    if name not in ('story', 'landscape', 'storydemo', 'landscapedemo'):
        sys.exit('Use: python3 tools/capture.py story|landscape|storydemo|landscapedemo')
    # Claim the port first, so a second copy can't clear a running render's frames.
    server = http.server.ThreadingHTTPServer(('127.0.0.1', PORT), Handler)
    shutil.rmtree(os.path.join(OUT, 'frames-' + name), ignore_errors=True)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    url = f'http://localhost:{PORT}/?capture={name}'
    print('Rendering', name, 'at', url, '(keep the tab open)')
    if '--no-open' not in sys.argv:
        webbrowser.open(url)
    done.wait()
    server.shutdown()
