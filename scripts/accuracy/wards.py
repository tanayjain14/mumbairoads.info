"""Secondary location audit only. A historic boundary cannot relocate a road."""
import hashlib
import json
import subprocess
import sys
from collections import Counter
from pathlib import Path

from shapely.affinity import scale
from shapely.geometry import shape


def metres(geometry):
    # Local planar approximation at 19° N. Only used to screen kilometre-scale offsets.
    return scale(shape(geometry), 105000, 111200, origin=(0, 0))


def audit(read):
    listed = {p['id']: p for p in read('projects.json') if p['status'] != 'Deleted'}
    mapped = set()
    tested = 0
    exceptions = []
    for feature in read('roads.geojson')['features']:
        props = feature['properties']
        project = listed.get(props['projectId'])
        if not project or project['ward'] not in wards:
            continue
        for points in feature['geometry']['coordinates']:
            if len(set(map(tuple, points))) < 2:
                continue
            mapped.add(project['id'])
            tested += 1
            line = metres({'type': 'LineString', 'coordinates': points})
            gap = line.distance(wards[project['ward']])
            if gap > 1000:
                exceptions.append(dict(project=project['id'], feature=props['id'], ward=project['ward'],
                                       metres=round(gap), intersects=[w for w, area in wards.items() if area.intersects(line)]))
    return dict(scrapedAt=read('meta.json')['scrapedAt'], listed=len(listed), checked=len(mapped),
                byStatus=Counter(listed[k]['status'] for k in mapped), wards=len({listed[k]['ward'] for k in mapped}),
                lines=tested, exceptions=exceptions)


source = Path(sys.argv[1]).read_bytes()
if hashlib.sha256(source).hexdigest() != 'f8472efd6bfd6c845a9d8c540c675ea41c173c03de61e8475353cd0dc8242f10':
    raise ValueError('Expected the pinned DataMeet ward file (see README)')
wards = {f['properties']['name']: metres(f['geometry']) for f in json.loads(source)['features']}
baseline = '786c36ceb91fa27b846a64bc6295b0740d0a536d'
before = audit(lambda f: json.loads(subprocess.check_output(['git', 'show', f'{baseline}:public/data/{f}'])))
after = audit(lambda f: json.loads((Path(sys.argv[2]) / f).read_bytes()))
if before['scrapedAt'] != after['scrapedAt']:
    raise ValueError('Different scrapes are not paired')
print(json.dumps(dict(before=before, after=after), indent=2, sort_keys=True))
