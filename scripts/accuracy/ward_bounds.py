"""Generate conservative extents for the dashboard's legacy ward labels (see locations.md)."""
import hashlib
import json
import sys
from pathlib import Path

from shapely.geometry import shape

source = Path(sys.argv[1]).read_bytes()
if hashlib.sha256(source).hexdigest() != '5e2ee8a525819a791fb4a75f841855d76a8ee7b3643e69a97054564cbf7bdbe4':
    raise ValueError('Expected the pinned OpenCity ward map via Bharat Atlas (see locations.md)')

bounds = {f['properties']['Name'].strip(): shape(f['geometry']).bounds for f in json.loads(source)['features']}
print('{\n  ' + ',\n  '.join(f'"{ward}": {json.dumps(bounds[ward])}' for ward in sorted(bounds)) + '\n}')
