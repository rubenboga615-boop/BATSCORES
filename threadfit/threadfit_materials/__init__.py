"""ThreadFit fabric recipes. Import and name lookup need only Python 3.10+."""
from __future__ import annotations

import json, math
from dataclasses import dataclass, asdict
from pathlib import Path
from typing import NamedTuple

_PATH = Path(__file__).with_name('materials.json')
SCHEMA = 'threadfit.materials.v1'
__all__ = ['get', 'names', 'catalog', 'load', 'Material', 'Physics', 'Surface',
           'make_swatch', 'make_panel', 'grid_families', 'apply_layer', 'retarget', 'compile_panel','wind_preset','source']


class Compliance(NamedTuple):
    warp: float
    weft: float
    shear: float
    bend: float


@dataclass(frozen=True)
class Physics:
    gsm: float
    air: float
    tangent: float
    return_k: float
    damping: float
    friction: float
    preload: float
    compliance: Compliance
    free_gap_mm: float = 5.0

    @property
    def rho(self):
        return self.gsm * .001


@dataclass(frozen=True)
class Surface:
    color: str
    weave: str
    visual_mm: float
    sheen: float
    opacity: float
    pitch_mm: float


@dataclass(frozen=True)
class Material:
    id: str
    name: str
    aliases: tuple[str, ...]
    feel: str
    use: str
    physics: Physics
    surface: Surface

    def as_dict(self):
        d = asdict(self)
        d['physics']['compliance'] = self.physics.compliance._asdict()
        d['aliases'] = list(self.aliases)
        return d

    def grid_kwargs(self, *, air_mask=1., return_scale=1., damping_scale=1., preload_scale=1.):
        """Keyword arguments for ThreadFit tailor.grid. Author the cut and range separately."""
        p = self.physics
        return dict(rho=p.rho, air=p.air * air_mask, tangent=p.tangent, k=p.return_k * return_scale,
                    damp=p.damping * damping_scale, mu=p.friction, gravity=p.preload * preload_scale,
                    mat=tuple(p.compliance))

    def panel_kwargs(self):
        """Keyword arguments for the earlier ThreadFit make_panel.build function."""
        p = self.physics
        return dict(mass=p.gsm, air=p.air, k=p.return_k, damping=p.damping,
                    friction=p.friction, compliance=tuple(p.compliance))


def _positive(values):
    return all(type(x) in (float, int) and math.isfinite(x) and x > 0 for x in values)


def _parse(d):
    p = dict(d['physics'])
    p['compliance'] = Compliance(**p['compliance'])
    phy = Physics(**p)
    vis = Surface(**d['surface'])
    if not _positive([phy.gsm, phy.air, phy.return_k, phy.damping, phy.friction,
                      phy.tangent, phy.preload, phy.free_gap_mm, *phy.compliance]):
        raise ValueError('Material parameters must be positive finite values')
    if not _positive([vis.visual_mm,vis.pitch_mm,vis.opacity]) or not (0<=vis.sheen<=1 and vis.opacity<=1):
        raise ValueError('Invalid render properties')
    if len(vis.color)!=7 or vis.color[0]!='#' or any(ch not in '0123456789abcdefABCDEF' for ch in vis.color[1:]):
        raise ValueError('Expected a #RRGGBB tint')
    if not d['id'].isascii() or not d['id'].isidentifier() or not d['name'].strip():
        raise ValueError('Material id must be a portable identifier')
    return Material(d['id'],d['name'],tuple(d.get('aliases',[])),d['feel'],d['use'],phy,vis)


def load(path=_PATH):
    """Load a library file or the single material recipe exported by the lab."""
    root = json.loads(Path(path).read_text('utf-8-sig'))
    if root.get('schema') != SCHEMA:
        raise ValueError('Unsupported material schema')
    items = tuple(_parse(d) for d in root['materials'])
    lookup = {}
    for m in items:
        for key in (m.id,m.name,*m.aliases):
            token = key.strip().casefold()
            if not token or token in lookup:
                raise ValueError('Empty or duplicate material alias ' + key)
            lookup[token] = m
    if not items:
        raise ValueError('Empty material catalog')
    return items


catalog = load()
_lookup = {s.strip().casefold():m for m in catalog for s in (m.name,m.id,*m.aliases)}


def wind_preset(model='worn'):
    """Return an independent set of SI wind defaults, separate from a material."""
    if model not in ('free','worn','legacy'):raise ValueError('Use free, worn or legacy')
    w=json.loads(_PATH.with_name('wind.json').read_text('utf-8-sig'))
    return dict(w[model],model=model,seed=w['seed'],intensity=w['intensity'],
                step_hz=w['params']['stepHz'],nominal_max=w['nominalMax'],instant_max=w['instantMax'])


def source(speed=2.4,angle=0.,zone=0,limits=(.934,.158,.166)):
    """Pack one source. 0 degrees is front to back (+Y). Limits are z0, h, w."""
    z,h,w=limits
    if not all(map(math.isfinite,(speed,angle,z,h,w))) or not(0<=speed<=13.8 and h>0 and w>0):
        raise ValueError('Invalid wind speed, angle or area')
    if type(zone)is not int or zone not in range(5):raise ValueError('Use 0 full, 1 upper, 2 lower, 3 left or 4 right')
    if speed==0:return (0.,)*7
    masks=[(0,0,0,1),(0,0,.5/h,.5-.5*z/h),(0,0,-.5/h,.5+.5*z/h),(-.5/w,0,0,.5),(.5/w,0,0,.5)]
    a=math.radians(angle)
    return math.sin(a)*speed,math.cos(a)*speed,0.,*masks[zone]


def names():
    return tuple(m.name for m in catalog)


def get(name: str | Material) -> Material:
    if isinstance(name, Material):
        return name
    if isinstance(name, str) and name.strip().casefold() in _lookup:
        return _lookup[name.strip().casefold()]
    raise KeyError(f'Unknown fabric {name!r}. Available: '+', '.join(names()))


# Keep NumPy optional for callers who only consume recipes.
def make_swatch(*args, **kwargs):
    from .adapter import make_swatch
    return make_swatch(*args, **kwargs)


def make_panel(*args, **kwargs):
    from .adapter import make_panel
    return make_panel(*args, **kwargs)


def apply_layer(*args, **kwargs):
    from .adapter import apply_layer
    return apply_layer(*args, **kwargs)


def grid_families(*args, **kwargs):
    from .adapter import grid_families
    return grid_families(*args, **kwargs)


def retarget(*args, **kwargs):
    from .adapter import retarget
    return retarget(*args, **kwargs)


def compile_panel(*args, **kwargs):
    from .adapter import compile_panel
    return compile_panel(*args, **kwargs)
