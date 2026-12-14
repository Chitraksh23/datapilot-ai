from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from functools import partial
import webbrowser

class LocalApp(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, '.mjs': 'text/javascript', '.wasm': 'application/wasm'}

with ThreadingHTTPServer(('127.0.0.1', 0), partial(LocalApp, directory=str(Path(__file__).parent / 'dist'))) as server:
    url = f'http://127.0.0.1:{server.server_port}/'
    print('DataPilot is running at', url, '  Close this window to stop.')
    webbrowser.open(url)
    server.serve_forever()
