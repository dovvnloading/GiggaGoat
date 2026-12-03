#!/usr/bin/env python3
"""Serve only the staged reserve and its local Three.js viewer dependency.

Run from any directory:
    python3 asset-library/billy-isle-reserve/source/serve.py
Open http://127.0.0.1:4187. Install the repository's npm dependencies for 3D.
No asset is registered with the game and no build configuration is changed.
"""
from argparse import ArgumentParser
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlsplit

LIBRARY = Path(__file__).resolve().parents[1]
REPO = Path(__file__).resolve().parents[3]
THREE = REPO / 'node_modules' / 'three'


class CatalogueHandler(SimpleHTTPRequestHandler):
    extensions_map = {
        **SimpleHTTPRequestHandler.extensions_map,
        '.glb': 'model/gltf-binary', '.gltf': 'model/gltf+json',
        '.mjs': 'text/javascript', '.js': 'text/javascript',
        '.json': 'application/json', '.blend': 'application/octet-stream',
        '.md': 'text/plain; charset=utf-8', '.py': 'text/plain; charset=utf-8',
    }

    def translate_path(self, path):
        # Limit resolution to exactly the library and local Three.js package.
        url_path = unquote(urlsplit(path).path)
        if url_path in ('', '/'):
            return str(LIBRARY / 'catalogue' / 'index.html')
        if url_path.startswith('/vendor/three/'):
            root, relative = THREE, url_path[len('/vendor/three/'):]
        else:
            root, relative = LIBRARY, url_path.lstrip('/')
        candidate = (root / relative).resolve()
        if not candidate.is_relative_to(root.resolve()):
            return str(LIBRARY / '__not_found__')
        return str(candidate)

    def end_headers(self):
        self.send_header('Cache-Control', 'no-cache')
        self.send_header('X-Content-Type-Options', 'nosniff')
        super().end_headers()

    def list_directory(self, path):
        self.send_error(404, 'Open the asset catalogue at /.')
        return None


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('--port', type=int, default=4187)
    args = parser.parse_args()
    if not (1 <= args.port <= 65535):
        parser.error('--port must be between 1 and 65535')
    if not (LIBRARY / 'manifest.json').is_file():
        print('Manifest not found yet; finish the reserve build before browsing.')
    if not (THREE / 'build' / 'three.module.js').is_file():
        print('Three.js is not installed. Run npm ci in the repository for the interactive viewer.')
        print('The catalogue and rendered thumbnails still work without WebGL or Three.js.')
    handler = partial(CatalogueHandler, directory=str(LIBRARY))
    with ThreadingHTTPServer(('127.0.0.1', args.port), handler) as server:
        print(f'Billy Isle Reserve: http://127.0.0.1:{args.port}', flush=True)
        print('Serving the staged asset library. Ctrl+C to stop.', flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            print('\nCatalogue closed.')


if __name__ == '__main__':
    main()
