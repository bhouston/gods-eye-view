// Calls the calculations with generated inputs. The properties cover what the contracts cannot
// state: round trips between two functions, and functions that VerifyScript cannot verify.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isDeepStrictEqual as eq } from 'node:util';
import { findCounterexample } from '@verifyscript/core';
import * as E from './geo/ellipsoid.js';
import * as V from './geo/vector.js';
import * as J from './geo/julian.js';
import * as P from './geo/polyline.js';
import * as R from './geo/rhumb.js';
import * as G from './geo/geodesic.js';
import * as SP from './geo/sphere.js';
import * as Q from './geo/quaternion.js';
import * as Fr from './geo/frames.js';
import * as VF from './geo/viewFrame.js';
import * as D from './geoDistance.js';
import * as A from './data/areaGeometry.js';
import * as S from './data/satellitePasses.js';
import * as M from './data/motionModel.js';
import * as I from './data/iconTrueSize.js';
import { LAYER_STATE_REGISTRY as L } from './data/layerState.js';
import * as Z from './data/railTimeZones.js';
import * as RS from './data/railSchedule.js';
import * as FC from './data/firmsCsv.js';
import * as FI from './data/firmsIntensity.js';
import * as GF from './data/geoImportFit.js';
import * as TC from './data/trailContinuity.js';
import * as MR from './data/aircraftMotionRegime.js';
import { approxDistanceKm } from './data/approxDistance.js';
import * as CM from './cockpitMath.js';
import * as CO from './cockpitOrbital.js';
import * as CS from './cockpitSwath.js';
import * as Mo from './render/motion/iconMotion.js';
import * as Fo from './share/follow.js';
import * as W from './share/wire.js';
import * as C from './share/viewCodec.js';

const holds = (name, generate, property, options = {}) =>
  test(name, () => {
    const failure = findCounterexample(generate, property, {
      numRuns: 2000,
      ...options,
    });
    assert.ok(!failure, JSON.stringify(failure));
  });
const near = (a, b, e) => Math.abs(a - b) <= e;
const dl = (a, b) => Math.abs(V.norm180(a - b));
holds(
  'julian round trip 1ms',
  (i) => ({ ms: i(-2000000000, 2000000000) * 1000 + i(0, 999) }),
  ({ ms }) => near(J.julianToEpochMs(J.julianFromEpochMs(ms)), ms, 1),
);
holds(
  'degrees round trip',
  (i) => ({
    lon: i(-1800, 1800) / 10,
    lat: i(-900, 900) / 10,
    h: i(-400, 9000),
  }),
  ({ lon, lat, h }) => {
    const c = E.toLonLatH(E.fromDegrees(lon, lat, h));
    return (
      near(c.lat, lat, 1e-7) &&
      near(c.height, h, 1e-3) &&
      (Math.abs(lat) === 90 || dl(c.lon, lon) < 1e-7)
    );
  },
);
holds(
  'toLonLatInto',
  (i) => ({
    lon: i(-1800, 1800) / 10,
    lat: i(-900, 900) / 10,
    h: i(-400, 100000),
  }),
  ({ lon, lat, h }) => {
    const o = new E.LonLat();
    E.toLonLatInto(E.fromDegrees(lon, lat, h), o);
    return (
      near(o.lat, lat, 1e-7) && (Math.abs(lat) === 90 || dl(o.lon, lon) < 1e-7)
    );
  },
);
const line = (i) =>
  Array.from({ length: i(2, 6) }, () => ({
    x: i(-5, 5),
    y: i(-5, 5),
    z: i(-5, 5),
  }));
holds(
  'alongLength/lengthFraction',
  (i) => ({ p: line(i), f: i(1, 100) / 100 }),
  ({ p, f }) => {
    const a = P.alongLength(p, f);
    return (
      a === null ||
      (a.t >= 0 && a.t <= 1 && near(P.lengthFraction(p, a.index, a.t), f, 1e-9))
    );
  },
);
const rad = V.toRadians;
holds(
  'rhumb end',
  (i) => ({ a: [i(-180, 180), i(-85, 85)], b: [i(-180, 180), i(-85, 85)] }),
  ({ a, b }) => {
    const l = R.rhumbLine(
      { lon: rad(a[0]), lat: rad(a[1]) },
      { lon: rad(b[0]), lat: rad(b[1]) },
    );
    if (l.distance === 0) return true;
    const e = l.at(l.distance);
    return (
      near(e.lat, rad(b[1]), 1e-6) &&
      Math.abs(V.negativePiToPi(e.lon - rad(b[0]))) < 1e-6
    );
  },
);
holds(
  'geodesic end',
  (i) => ({ a: [i(-180, 180), i(-85, 85)], b: [i(-180, 180), i(-85, 85)] }),
  ({ a, b }) => {
    const e = G.geodesicAt(rad(a[0]), rad(a[1]), rad(b[0]), rad(b[1]), 1);
    return (
      near(e.lat, rad(b[1]), 1e-5) &&
      Math.abs(V.negativePiToPi(e.lon - rad(b[0]))) < 1e-5
    );
  },
  {
    accepts: ({ a, b }) =>
      Math.abs(a[0] - b[0]) <= 170 && (a[0] !== b[0] || a[1] !== b[1]),
  },
);
holds(
  'geodesic end wrap',
  (i) => ({ a: [i(-180, 180), i(-85, 85)], b: [i(-180, 180), i(-85, 85)] }),
  ({ a, b }) => {
    const d = G.surfaceDistance(
      { lon: rad(a[0]), lat: rad(a[1]) },
      { lon: rad(b[0]), lat: rad(b[1]) },
    );
    return near(
      d,
      D.greatCircleMeters({ lon: a[0], lat: a[1] }, { lon: b[0], lat: b[1] }),
      0.006 * d + 1,
    );
  },
  {
    accepts: ({ a, b }) =>
      D.greatCircleKm({ lon: a[0], lat: a[1] }, { lon: b[0], lat: b[1] }) <
      18000,
  },
);
holds(
  'circle contains centre',
  (i) => ({
    lat: i(-895, 895) / 10,
    lon: i(-1800, 1800) / 10,
    r: i(10, 20000),
  }),
  ({ lat, lon, r }) =>
    A.pointInPreparedArea(A.prepareArea([A.circleRing(lat, lon, r)]), lat, lon),
);
holds(
  'circle area',
  (i) => ({
    lat: i(-800, 800) / 10,
    lon: i(-1800, 1800) / 10,
    r: i(100, 20000),
  }),
  ({ lat, lon, r }) => {
    const a = A.multiPolygonAreaKm2([A.circleRing(lat, lon, r)]);
    const e = (Math.PI * r * r) / 1e6;
    return near(a / e, 1, 0.03);
  },
);
const box = (i) => {
  const w = i(-180, 180),
    s = i(-90, 89);
  const wd = i(1, 170);
  const h = i(1, 40);
  const n = Math.min(90, s + h);
  const e = w + wd > 180 ? w + wd - 360 : w + wd;
  return { w, s, e, n, wd };
};
holds(
  'box area crossing',
  (i) => box(i),
  ({ w, s, e, n, wd }) => {
    const a = A.multiPolygonAreaKm2([
      [
        [w, s],
        [e, s],
        [e, n],
        [w, n],
        [w, s],
      ],
    ]);
    const x = 6371 * 6371 * rad(wd) * (Math.sin(rad(n)) - Math.sin(rad(s)));
    return near(a / x, 1, 1e-6);
  },
);
holds(
  'box bbox',
  (i) => box(i),
  ({ w, s, e, n, wd }) => {
    const p = A.prepareArea([
      [
        [w, s],
        [e, s],
        [e, n],
        [w, n],
        [w, s],
      ],
    ]);
    return (
      near(p.bbox[1], s, 1e-9) &&
      near(p.bbox[3], n, 1e-9) &&
      dl(p.bbox[0], w) < 1e-9 &&
      dl(p.bbox[2], e) < 1e-9 &&
      A.pointInPreparedArea(p, (s + n) / 2, V.wrapLongitude(w + wd / 2))
    );
  },
);
holds(
  'bbox area contains',
  (i) => box(i),
  ({ w, s, e, n, wd }) => {
    const p = A.prepareBboxArea([w, s, e, n]);
    return (
      A.pointInPreparedArea(p, (s + n) / 2, V.wrapLongitude(w + wd / 2)) &&
      (wd > 300 ||
        !A.pointInPreparedArea(p, (s + n) / 2, V.wrapLongitude(w - 1)))
    );
  },
);
holds(
  'uncross idempotent',
  (i) => ({
    r: (() => {
      const p = Array.from({ length: i(4, 7) }, () => [i(0, 8), i(0, 8)]);
      return [...p, p[0]];
    })(),
  }),
  ({ r }) => {
    const u = A.uncrossedRing(r);
    return JSON.stringify(A.uncrossedRing(u)) === JSON.stringify(u);
  },
);
holds(
  'displayParts fits',
  (i) => ({ n: i(10, 200), m: i(8, 60), s: i(1, 1000) }),
  ({ n, m, s }) => {
    let x = s;
    const rnd = () => (x = (x * 16807) % 2147483647) / 2147483647;
    const r = Array.from({ length: n }, (_, k) => {
      const a = (k / n) * 2 * Math.PI;
      const q = 5 + rnd() * 3;
      return [q * Math.cos(a), q * Math.sin(a)];
    });
    r.push(r[0]);
    return A.displayParts([r], { maxVertices: m }).parts[0].outer.length <= m;
  },
);
holds(
  'cross track side',
  (i) => ({
    at: { lat: i(-80, 80), lon: i(-180, 180) },
    h: i(0, 359),
    d: i(1, 9),
    b: i(0, 359),
  }),
  ({ at, h, d, b }) => {
    const nx = D.destinationPoint(at.lat, at.lon, h, 7000);
    const p = D.destinationPoint(at.lat, at.lon, b, d * 20000);
    const c = S.crossTrackKm({ ...at, headingDeg: h }, p);
    if (Math.abs(c) < 8) return true;
    return (c > 0 ? 'right' : 'left') === S.sideOfTrack(at, nx, p);
  },
);
holds(
  'incidence round trip',
  (i) => ({ alt: i(200, 36000), inc: i(0, 89) }),
  ({ alt, inc }) =>
    near(
      S.incidenceAtGroundKm(alt, S.groundRangeAtIncidenceKm(alt, inc)),
      inc,
      1e-6,
    ),
);
holds(
  'offnadir round trip',
  (i) => ({ alt: i(200, 36000), o: i(0, 60) }),
  ({ alt, o }) => {
    const g = S.groundRangeAtOffNadirKm(alt, o);
    return g === null || near(S.offNadirAtGroundKm(alt, g), o, 1e-6);
  },
);
holds(
  'rise radius elevation',
  (i) => ({ alt: i(200, 36000), e: i(0, 89) }),
  ({ alt, e }) =>
    near(S.elevationAtGroundKm(alt, S.riseRadiusKm(alt, e)), e, 1e-6),
);
holds(
  'pass coverage ring',
  (i) => {
    const a = i(0, 900),
      b = a + i(1, 900),
      c = i(-1500, 1500);
    const inner = i(0, 500);
    const u = i(0, 1)
      ? { innerKm: a + i(0, 50), outerKm: Math.max(a + 51, b - i(0, 50)) }
      : undefined;
    return {
      field: {
        kind: 'reach',
        innerKm: a,
        outerKm: b,
        side: [null, 'left', 'right'][i(0, 2)],
        ...(u ? { usual: u } : {}),
      },
      acrossKm: [c, c + i(0, 300)],
    };
  },
  (p) => {
    const r = S.passCoverage({ ...p, sensor: {}, sunDeg: 50 });
    if (!r) return true;
    const k = Math.abs(r.aimKm);
    return (
      k >= r.ring.innerKm &&
      k <= r.ring.outerKm &&
      r.aimKm >= p.acrossKm[0] &&
      r.aimKm <= p.acrossKm[1]
    );
  },
);
holds(
  'course between',
  (i) => ({
    lat: i(-85, 85),
    lon: i(-180, 180),
    b: i(0, 359),
    d: i(100, 5000),
  }),
  ({ lat, lon, b, d }) => {
    const t = D.destinationPoint(lat, lon, b, d);
    const c = M.courseBetweenCartesians(
      E.fromDegrees(lon, lat, 0),
      E.fromDegrees(t.lon, t.lat, 0),
    );
    return dl(c, b) < 0.6;
  },
);
holds(
  'corridor spacing',
  (i) => ({ v: i(1, 300), t: i(-4, 4), s: i(1, 120), c: i(0, 359) }),
  ({ v, t, s, c }) => {
    const p = M.corridorPathLatLon({
      extrapolating: true,
      displayLat: 10,
      displayLon: 20,
      courseDeg: c,
      speedMps: v,
      turnRateDps: t,
      fixLat: 10,
      fixLon: 20,
      lookaheadSec: s,
    });
    let L = 0;
    for (let k = 1; k < p.length; k++) {
      const d = D.greatCircleMeters(p[k - 1], p[k]);
      if (d > 56) return false;
      L += d;
    }
    return L <= 1305;
  },
);
holds(
  'dissolve reverse',
  (i) => ({
    ex: {
      startedAtMs: 1e12,
      durationMs: i(50, 400),
      direction: ['in', 'out'][i(0, 1)],
    },
    n: ['in', 'out'][i(0, 1)],
    dt: i(0, 500),
    d: i(50, 400),
  }),
  ({ ex, n, dt, d }) => {
    const al = (e, t) =>
      I.iconDissolveAlpha(
        I.wallClockSeconds(t),
        I.wallClockSeconds(e.startedAtMs),
        (e.direction === 'in' ? 1 : -1) / (e.durationMs / 1000),
      );
    const t = 1e12 + dt;
    return near(al(ex, t), al(I.iconDissolveReverse(ex, n, t, d), t), 1e-4);
  },
);
holds(
  'smooth max monotone',
  (i) => ({ a: i(0, 400) / 10, b: i(0, 400) / 10 }),
  ({ a, b }) => I.iconSmoothMax(a, b + 0.1) >= I.iconSmoothMax(a, b) - 1e-12,
);
holds(
  'model match size',
  (i) => ({ symPx: i(1, 60), truePx: i(1, 100), q: i(1, 50), m: i(1, 50) }),
  ({ symPx, truePx, q, m }) => {
    const p = I.iconModelMatchMinPixelSize({
      symPx,
      truePx,
      trueSizeM: q,
      modelDiameterM: m,
    });
    return p <= truePx * (m / q) * 1.6 + 1e-9;
  },
);
holds(
  'follow round trip',
  (i) => ({ range: i(1, 100000), heading: i(0, 359), pitch: i(-89, 89) }),
  (o) => {
    const r = Fo.followOffsetFromEnu(Fo.followOffsetToEnu(o));
    return (
      r.heading === o.heading % 360 &&
      r.pitch === o.pitch &&
      near(r.range, o.range, 1)
    );
  },
  { accepts: (o) => o.range > 300 },
);
holds(
  'base64',
  (i) => ({ b: Array.from({ length: i(1, 9) }, () => i(0, 255)) }),
  ({ b }) =>
    JSON.stringify([
      ...W.decodeBase64Url(W.encodeBase64Url(Uint8Array.from(b))),
    ]) === JSON.stringify(b),
);
holds(
  'sphere holds points',
  (i) => ({ p: line(i) }),
  ({ p }) => {
    const s = SP.sphereFromPoints(p);
    return p.every((q) => V.distance(q, s.center) <= s.radius + 1e-9);
  },
);
holds(
  'sphere union',
  (i) => ({
    l: { center: { x: i(-5, 5), y: i(-5, 5), z: i(-5, 5) }, radius: i(0, 6) },
    r: { center: { x: i(-5, 5), y: i(-5, 5), z: i(-5, 5) }, radius: i(0, 6) },
  }),
  ({ l, r }) => {
    const s = SP.sphereUnion(l, r);
    return [l, r].every(
      (q) => V.distance(q.center, s.center) + q.radius <= s.radius + 1e-9,
    );
  },
);
holds(
  'nearest on segment',
  (i) => ({
    p: { lon: i(-180, 180), lat: i(-80, 80) },
    a: [i(-180, 180), i(-80, 80)],
    b: [i(-180, 180), i(-80, 80)],
  }),
  ({ p, a, b }) => {
    const n = D.nearestOnSegment(p, a, b, 1, 1);
    return (
      Math.abs(n.lon) <= 180 &&
      n.lat >= Math.min(a[1], b[1]) - 1e-9 &&
      n.lat <= Math.max(a[1], b[1]) + 1e-9
    );
  },
);
holds(
  'box reach',
  (i) => {
    const s = i(-90, 89),
      n = i(s + 1, 90),
      w = i(-180, 179),
      e = i(w + 1, 180);
    return { s, n, w, e, f: i(0, 10) / 10, g: i(0, 10) / 10 };
  },
  ({ s, n, w, e, f, g }) =>
    D.greatCircleKm(
      { lat: (s + n) / 2, lon: (w + e) / 2 },
      { lat: s + (n - s) * f, lon: w + (e - w) * g },
    ) /
      6371.0088 <=
    VF.boxReach({ south: s, north: n, west: w, east: e }) + 1e-9,
);
holds(
  'axes hpr',
  (i) => ({
    lon: i(-180, 180),
    lat: i(-89, 89),
    h: i(0, 359),
    p: i(-89, 89),
    r: i(-179, 180),
  }),
  ({ lon, lat, h, p, r }) => {
    const o = E.fromDegrees(lon, lat, 100);
    const f = Q.headingPitchRollFrame(o, {
      heading: rad(h),
      pitch: rad(p),
      roll: rad(r),
    });
    const a = Fr.headingPitchRollOfAxes(o, f);
    const d = (x, y) => Math.abs(V.norm180(V.toDegrees(x) - y));
    return (
      d(a.heading, h) < 1e-6 && d(a.pitch, p) < 1e-6 && d(a.roll, r) < 1e-6
    );
  },
);
const styles = ['normal', 'retro', 'surveillance', 'thermal', 'anime', 'noir'];
const shareState = (i) => {
  const p = (a) => a[i(0, a.length - 1)],
    m = (f) => (i(0, 2) === 0 ? undefined : f());
  const kind = p(['aircraft', 'military_aircraft', 'vessel', 'satellite']);
  const id =
    kind === 'satellite'
      ? String(i(1, 99999))
      : kind === 'vessel'
        ? p([
            String(i(1, 999999999)),
            '0' + i(1, 99999),
            '12345678-1234-1234-1234-123456789abc',
            'ab-' + i(0, 99),
          ])
        : i(0, 0xffffff)
            .toString(16)
            .padStart(p([6, 6, 5]), '0');
  const s = {
    lat: i(-900001, 900001) / 10000,
    lon: i(-3700000, 3700000) / 10000,
    alt: i(-500, 20000000),
    heading: i(-720, 7200) / 10,
    pitch: i(-95, 95),
    roll: i(-1800, 1800) / 10,
    style: p(styles),
    bloom: m(() => !!i(0, 1)),
    sharpen: m(() => !!i(0, 1)),
    hudVisible: m(() => !!i(0, 1)),
    celestialRing: m(() => !!i(0, 1)),
    bloomIntensity: m(() => i(0, 300)),
    sharpenIntensity: m(() => i(0, 300)),
    hudVariant: m(() => p(['tactical', 'minimal', 'cyber', 'x1'])),
    detectionMode: m(() =>
      p(['OFF', 'SPARSE', 'BALANCED', 'DENSE', 'ON', 'x']),
    ),
    detectionDensity: m(() => i(0, 120)),
    detectionAllocation: m(() => p(['ELASTIC', 'WEIGHTED'])),
    detectionFadePct: m(() => i(0, 50)),
    detectionOutsideOpacityPct: m(() => i(0, 100)),
    scopeFeatherPct: m(() => i(0, 100)),
    scopeOpacityPct: m(() => i(0, 100)),
    scopeTerminusPct: m(() => i(90, 101)),
    mapStack: m(() => p(['photoreal', 'osm', 'a-b'])),
    sharedAtMs: m(() => i(0, 2000000000) * 1000),
    worldTime: m(() => i(0, 2000000000) * 1000),
    panelState: m(() => ({
      specs: C.SHARE_VIEW_PANELS.filter(() => i(0, 1)).map((q) => ({
        id: q.id,
        collapsed: !!i(0, 1),
        pinned: p([true, false, null]),
      })),
    })),
    library: m(() => Array.from({ length: i(1, 4) }, () => 'a' + i(0, 9))),
    layerState: m(() => ({
      enabledLayerIds: L.filter(() => i(0, 5) === 0).map((e) => e.id),
      options: {},
    })),
    styleParams: m(() =>
      Object.fromEntries(
        Object.values(C.SHARE_VIEW_STYLE_PARAMS)
          .flat()
          .filter(() => i(0, 2) === 0)
          .map((q) => [q.key, i(0, 1000) / 100]),
      ),
    ),
    view: m(() => ({
      kind: 'thing',
      entity: { kind, id },
      followed: !!i(0, 1),
      offset: m(() => ({
        range: i(1, 1e8),
        heading: i(-400, 400),
        pitch: i(-100, 100),
      })),
      lastKnown: m(() => ({
        lat: i(-900000, 900000) / 10000,
        lon: i(-1800000, 1800000) / 10000,
        alt: i(-100, 12000),
        observedAtMs: m(() => i(0, 2000000000) * 1000),
      })),
    })),
  };
  for (const k in s) if (s[k] === undefined) delete s[k];
  return s;
};
holds('share round trip', shareState, (s) => {
  const b = C.decodeShareView(C.encodeShareView(s), { nowMs: Infinity });
  return b.ok && eq(b.state, C.normalizeShareViewState(s));
});
holds('normalize idempotent', shareState, (s) => {
  const a = C.normalizeShareViewState(s);
  return eq(C.normalizeShareViewState(a), a);
});
holds(
  'token numbers',
  (i) => ({ n: i(0, 1331) }),
  ({ n }) => C.layerTokenNumber(C.layerTokenFromNumber(n)) === n,
);
// A glide onto a course that turns itself can last longer than motionEndsAt says, so the slope is 0 here.
holds(
  'no turn after the end of motion',
  (i) => ({
    motion: {
      kind: 'lerp',
      t0: 0,
      t1: 1000 * i(1, 30),
      course0Deg: i(0, 359),
      courseSlopeDeg: 0,
    },
    courseGlide: { fromCourseDeg: i(0, 359), t0: 0, rateDps: i(12, 60) },
  }),
  (item) =>
    Math.abs(
      Mo.iconCourse(item, Mo.motionEndsAt(item)) -
        Mo.iconCourse(item, Mo.motionEndsAt(item) + 60000),
    ) < 1e-6,
);

const H = 3600000;
const zones = [
  'America/New_York',
  'Europe/Berlin',
  'Europe/London',
  'Asia/Tokyo',
  'Asia/Kolkata',
  'Australia/Sydney',
  'Australia/Lord_Howe',
  'America/Los_Angeles',
  'Pacific/Auckland',
  'America/St_Johns',
  'UTC',
  'Pacific/Kiritimati',
  'Africa/Casablanca',
  'America/Santiago',
];
const wall = (p) =>
  Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
holds(
  'service day noon',
  (i) => ({
    z: zones[i(0, zones.length - 1)],
    w: Date.UTC(2024, 0, 1) + i(0, 365 * 4) * 24 * H,
  }),
  ({ z, w }) => {
    const o = Z.serviceDayOriginMs(new Date(w).toISOString().slice(0, 10), z);
    return wall(Z.zonedParts(o + 12 * H, z)) === w + 12 * H;
  },
);
holds(
  'day number round trip',
  (i) => ({ n: i(-20000, 60000) }),
  ({ n }) => Z.dayNumberOf(Z.dateFromDayNumber(n)) === n,
);
const sched = (i) => {
  const n = i(2, 6);
  const off = [];
  let t = 0;
  for (let k = 0; k < n; k++) {
    off.push(t);
    t += i(0, 3) * 30;
    off.push(t);
    t += i(0, 10) * 60;
  }
  const ups = Array.from({ length: i(0, 4) }, () => {
    const u = { stopSequence: i(1, n) };
    const m = i(0, 5);
    if (m === 0) u.relationship = 'SKIPPED';
    else if (m === 1) u.relationship = 'NO_DATA';
    else {
      if (i(0, 1)) u.arrival = { delay: i(-10, 30) * 30 };
      if (i(0, 1)) u.departure = { delay: i(-10, 30) * 30 };
    }
    return u;
  }).sort((a, b) => a.stopSequence - b.stopSequence);
  return {
    off,
    start: i(0, 30) * 3600,
    ups,
    delay: [undefined, i(-5, 20) * 60][i(0, 1)],
    shape: [null, 0][i(0, 1)],
    ts: Array.from({ length: 6 }, () => i(-3600, 9000)),
  };
};
const mk = (s) =>
  RS.createSchedule({
    version: 1,
    feedId: 'f',
    timezone: 'Europe/Berlin',
    stops: s.off
      .filter((_, k) => k % 2 === 0)
      .map((_, k) => ({
        id: 's' + k,
        name: 'S' + k,
        lat: 50 + k,
        lon: 10 + k,
      })),
    patterns: [
      {
        stops: s.off.filter((_, k) => k % 2 === 0).map((_, k) => k),
        shape: s.shape,
        dist: s.off.filter((_, k) => k % 2 === 0).map((_, k) => k * 1000),
      },
    ],
    profiles: [s.off],
    trips: { T: { pattern: 0, profile: 0, startSec: s.start, service: 'x' } },
    services: { x: ['2026-06-10'] },
  });
const org = Z.serviceDayOriginMs('2026-06-10', 'Europe/Berlin');
const dly = (s) =>
  s.ups.length || s.delay !== undefined
    ? { T: { delaySec: s.delay, stops: s.ups } }
    : null;
holds('schedule position never goes back', sched, (s) => {
  const c = mk(s),
    d = dly(s);
  let last = -1;
  for (const t of [...s.ts].sort((a, b) => a - b)) {
    const p = RS.scheduledPosition(c, 'T', org + (s.start + t) * 1000, d);
    if (!(
      p.s >= last &&
      p.s <= 1000 * (s.off.length / 2 - 1) &&
      p.fraction >= 0 &&
      p.fraction <= 1
    ))
      return false;
    last = p.s;
  }
  return true;
});
holds('pack end', sched, (s) => {
  const c = mk(s);
  return (
    c.instances[0].endMs ===
    RS.schedulePackEndMs({
      window: { to: '2026-06-10' },
      timezone: 'Europe/Berlin',
      profiles: [s.off],
      trips: { T: { profile: 0, startSec: s.start, service: 'x' } },
      services: { x: ['20260610'] },
    })
  );
});
holds(
  'relative chip',
  (i) => ({ d: i(-9000, 9000) * 1000 }),
  ({ d }) => {
    const m = /^T([−+])(?:(\d+):)?(\d+)$/.exec(RS.formatRelative(d));
    const n = (m[2] ? +m[2] * 60 : 0) + +m[3];
    return m[1] === '−'
      ? d > 0 && n * 60000 >= d && (n - 1) * 60000 < d
      : d <= 0 && n * 60000 <= -d && (n + 1) * 60000 > -d;
  },
);
holds(
  'trailing window',
  (i) => ({
    t: Array.from({ length: i(1, 5) }, () => [
      i(1, 5),
      i(0, 23) * 100 + i(0, 59),
    ]),
    h: i(0, 110),
    q: i(0, 100),
  }),
  ({ t, h, q }) => {
    const rec = t.map(([d, m]) => ({
      acqDate: `2026-03-0${d}`,
      acqTime: String(m),
    }));
    const now = Date.UTC(2026, 2, 1) + h * H;
    const w = FC.trailing24hWindow(rec, now);
    if (!(w.from <= now && now <= w.until)) return false;
    const other = Math.round(
      Math.max(w.from, now - 30 * H) +
        ((Math.min(w.until, now + 30 * H) - Math.max(w.from, now - 30 * H)) *
          q) /
          100,
    );
    return (
      FC.trailing24hWindow(rec, other).kept.length === w.kept.length &&
      FC.trailing24hWindow(rec, other).kept.every((x, k) => x === w.kept[k])
    );
  },
);
holds(
  'ramp stop',
  (i) => ({ f: i(0, 4000) / 10 }),
  ({ f }) => {
    const s = FI.frpRampStop(f);
    const k = FI.FRP_RAMP.indexOf(s);
    return s.minFrp <= f && (k === 5 || FI.FRP_RAMP[k + 1].minFrp > f);
  },
);
holds(
  'csv',
  (i) => ({
    lat: i(-900, 900) / 10,
    lon: i(-1800, 1800) / 10,
    f: i(0, 1000) / 10,
  }),
  ({ lat, lon, f }) => {
    const r = FC.parseFirmsCsv(
      `\r\nlatitude,longitude,bright_ti4,acq_date,acq_time,confidence,frp\r\n${lat},${lon},300,2026-03-01,45,n,${f}\r\n`,
    );
    return (
      r.length === 1 && r[0].lat === lat && r[0].lon === lon && r[0].frp === f
    );
  },
);
const lineFc = (i) => ({
  m: i(4, 30),
  fc: {
    type: 'FeatureCollection',
    features: Array.from({ length: i(1, 3) }, () => {
      const n = i(2, 20),
        t = i(0, 1);
      const c = Array.from({ length: n }, () => [
        i(0, 50) / 1000,
        i(0, 50) / 1000,
      ]);
      if (t && n > 3) {
        c.push(c[0]);
        return {
          type: 'Feature',
          geometry: { type: 'Polygon', coordinates: [c] },
        };
      }
      return {
        type: 'Feature',
        geometry: { type: 'LineString', coordinates: c },
      };
    }),
  },
});
holds('simplify fits', lineFc, ({ m, fc }) => {
  const p = GF.simplifyToFit(fc, { maxPositions: m });
  if (!p) return true;
  const c = structuredClone(fc);
  const got = GF.simplifyGeoJson(c, p.tolerance);
  return (
    p.positions <= m &&
    (p.tolerance === 0 || got === p.positions) &&
    c.features.every((f, k) =>
      f.geometry.type === 'LineString'
        ? f.geometry.coordinates.length >= 2
        : f.geometry.coordinates[0].length >= 4,
    )
  );
});
holds(
  'rounded tolerance',
  (i) => ({ t: i(1, 10000000) / 1000 }),
  ({ t }) => {
    const r = GF.roundedTolerance(t);
    return r >= t - 1e-6 && Number.isInteger(r) && (r <= 1 || r <= t * 1.1 + 1);
  },
);
holds(
  'slew heading',
  (i) => ({ c: i(0, 3599) / 10, t: i(0, 3599) / 10, s: i(0, 400) / 10 }),
  ({ c, t, s }) => {
    const r = CM.slewHeading(c, t, s);
    return (
      near(dl(r, t), Math.max(0, dl(c, t) - s), 1e-9) && dl(r, c) <= s + 1e-9
    );
  },
);
holds(
  'compass tape',
  (i) => ({ h: i(-7200, 7200) / 10 }),
  ({ h }) => {
    const d = CM.scrollingCompassDivisions(h);
    return (
      d.length === 9 &&
      d.filter((x) => x.nearest).length === 1 &&
      d.every(
        (x) =>
          Math.abs(x.slot) <= 4.5 &&
          near(dl(h + x.slot * 30, x.heading), 0, 0.002),
      ) &&
      Math.abs(d[4].slot) <= 0.5
    );
  },
);
holds(
  'compass marker',
  (i) => ({ h: i(0, 3599) / 10, t: i(0, 3599) / 10 }),
  ({ h, t }) => {
    const s = CM.compassMarkerSlot(h, t);
    return s === null ? dl(h, t) > 89.99 : near(dl(t + s * 30, h), 0, 0.002);
  },
);
holds(
  'altitude ticks',
  (i) => ({ a: i(-1000, 45000), c: i(1, 15) }),
  ({ a, c }) => {
    const t = CM.altitudeRulerTicks(a, c);
    return (
      t.length % 2 === 1 &&
      t.length >= 3 &&
      t.every(
        (x) =>
          x.valueFt <= 0 ||
          near(x.valueFt, Math.max(0, a) + x.slot * x.stepFt, 1e-6),
      )
    );
  },
);
holds(
  'ease lift',
  (i) => ({
    p: [null, i(0, 100) / 10][i(0, 1)],
    t: i(-50, 100) / 10,
    h: i(-50, 100) / 10,
    d: i(0, 30) / 10,
  }),
  ({ p, t, h, d }) => {
    const r = CM.easeCockpitLift(p, t, h, d);
    return r >= 0 && r >= h && (p === null || r <= Math.max(p, t, h, 0) + 1e-9);
  },
);
holds(
  'anchor step',
  (i) => ({ d: i(0, 10000) / 10, s: i(0, 300), t: i(0, 40) / 10 }),
  ({ d, s, t }) => {
    const r = CM.cockpitAnchorCorrectionStep(d, s, t);
    return r >= 0 && r <= d;
  },
);
holds(
  'bearing agrees',
  (i) => ({ a: i(-89, 89), b: i(-180, 180), c: i(-89, 89), d: i(-180, 180) }),
  ({ a, b, c, d }) => {
    const x = CM.bearingBetweenCoordinates(a, b, c, d);
    return x === null || near(dl(x, D.initialBearingDeg(a, b, c, d)), 0, 1e-6);
  },
);
holds(
  'ground range same as passes',
  (i) => ({ h: i(200, 36000), e: i(0, 60) }),
  ({ h, e }) => {
    const a = CS.groundRangeKm(h * 1000, e),
      b = S.groundRangeAtOffNadirKm(h, e);
    return a === null || b === null ? a === b : near(a, b, 1e-3);
  },
);
holds(
  'incidence inverse',
  (i) => ({ h: i(200, 36000), e: i(0, 89) }),
  ({ h, e }) => {
    const eta = CS.offNadirForIncidenceDeg(h * 1000, e);
    const g = CS.groundRangeKm(h * 1000, eta);
    return near(S.incidenceAtGroundKm(h, g), e, 1e-3);
  },
);
const track = (i) => {
  const la = i(-80, 80),
    lo = i(-180, 180),
    b = i(0, 359);
  return {
    t: Array.from({ length: i(2, 6) }, (_, k) => {
      const p = CO.orbitalDestination(la, lo, b, k * 400000);
      return { latitude: p.lat, longitude: p.lon, atMs: k * 60000 };
    }),
    f: i(-1500, 0),
    w: i(1, 1500),
  };
};
holds('band edges distance', track, ({ t, f, w }) => {
  const e = CS.bandEdges(t, { fromKm: f, toKm: f + w });
  return t.every((p, k) =>
    [
      [e.from[k], f],
      [e.to[k], f + w],
    ].every(([q, km]) =>
      near(
        D.greatCircleKm(
          { lat: p.latitude, lon: p.longitude },
          { lat: q.latitude, lon: q.longitude },
        ),
        Math.abs(km),
        1e-3,
      ),
    ),
  );
});
holds(
  'track breaks',
  (i) => ({ s: i(1, 10), t: Array.from({ length: i(0, 8) }, () => i(1, 30)) }),
  ({ s, t }) => {
    let a = 0;
    const tr = t.map((d) => ({ atMs: (a += d) }));
    const b = CS.trackBreaks(tr, s);
    return b.every((x, k) => x > 0 && x < tr.length && (!k || x > b[k - 1]));
  },
);
holds(
  'pole in cap',
  (i) => ({ lat: i(-88, 88), lon: i(-180, 180), r: i(1, 12) }),
  ({ lat, lon, r }) => {
    const ps = [0, 60, 120, 180, 240, 300].map((b) => {
      const p = CO.orbitalDestination(lat, lon, b, r * 111195);
      return { latitude: p.lat, longitude: p.lon };
    });
    const d = 90 - Math.abs(lat);
    if (Math.abs(d - r) < 0.2 * r + 0.2) return true;
    return CS.polygonHoldsPole(ps) === d < r;
  },
);
holds(
  'sensor zoom',
  (i) => ({
    h: i(300, 36000),
    s: i(1, 500),
    a: i(5, 25) / 10,
    m: [8, 16, 32, 64, 128][i(0, 4)],
  }),
  ({ h, s, a, m }) => {
    const z = CO.sensorSwathZoom(h * 1000, s, a, m);
    return (
      z === null ||
      (z >= 1 && z <= m && near(CO.viewWidthKm(h * 1000, z, a) / s, 1, 0.02))
    );
  },
);
holds(
  'max zoom',
  (i) => ({ h: i(300, 36000), s: i(1, 500), a: i(5, 25) / 10 }),
  ({ h, s, a }) => {
    const z = CO.orbitalMaxZoom(h * 1000, s, a);
    return (
      CO.ORBITAL_ZOOM_LADDER.includes(z) &&
      (z === 8 || CO.viewWidthKm(h * 1000, z, a) >= s * 0.999)
    );
  },
);
holds(
  'footprint grows with fov',
  (i) => ({ h: i(300, 36000), f: i(1, 100), a: i(5, 25) / 10 }),
  ({ h, f, a }) => {
    const r = (x) => (x * Math.PI) / 180;
    return (
      CO.footprintWidthKm(h * 1000, r(f), a) <=
      CO.footprintWidthKm(h * 1000, r(f + 1), a) + 1e-9
    );
  },
);
holds(
  'zoom progress',
  (i) => ({ e: i(-10, 900) }),
  ({ e }) => {
    const a = CO.zoomTransitionProgress(e),
      b = CO.zoomTransitionProgress(e + 1);
    return a >= 0 && b <= 1 && a <= b + 1e-15;
  },
);
holds(
  'interpolate ends',
  (i) => ({ a: i(1, 120), b: i(1, 120), p: i(0, 10) / 10 }),
  ({ a, b, p }) => {
    const r = (x) => (x * Math.PI) / 180;
    const v = CO.interpolateZoomFov(r(a), r(b), p);
    return v >= r(Math.min(a, b)) - 1e-9 && v <= r(Math.max(a, b)) + 1e-9;
  },
);
holds(
  'nadir axes',
  (i) => ({
    lon: i(-180, 180),
    lat: i(-90, 90),
    h: [null, i(-360, 720)][i(0, 1)],
  }),
  ({ lon, lat, h }) => {
    const p = E.fromDegrees(lon, lat, 500000);
    const o = CO.nadirOrientation(p, { headingDeg: h });
    return (
      ['direction', 'up', 'right', 'north'].every((k) =>
        near(V.magnitude(o[k]), 1, 1e-9),
      ) &&
      near(V.dot(o.direction, o.up), 0, 1e-9) &&
      near(V.dot(o.up, o.right), 0, 1e-9)
    );
  },
);
holds(
  'off nadir',
  (i) => ({ n: i(-60, 60), e: i(-60, 60) }),
  ({ n, e }) => {
    const o = CO.nadirOrientation({ x: 7e6, y: 0, z: 1e6 });
    const t = CO.offNadirOrientation(o, { northDeg: n, eastDeg: e });
    return (
      near(
        V.toDegrees(V.acosClamped(V.dot(o.direction, t.direction))),
        CO.offNadirAngleDeg({ northDeg: n, eastDeg: e }),
        1e-5,
      ) &&
      near(V.dot(t.direction, t.up), 0, 1e-9) &&
      CO.offNadirSwathScale({ northDeg: n, eastDeg: e }) >= 1
    );
  },
);
holds(
  'trail parked',
  (i) => ({ ms: i(1, 4 * 3600) * 1000, m: i(0, 400) }),
  ({ ms, m }) =>
    TC.trailPairBreaks(ms, m) ===
    (m / 1852 <= 0.1
      ? ms > 3 * H
      : ms > 48 * 60000 || m / 1852 / (ms / H) > 1500),
);
holds(
  'approx distance',
  (i) => ({ a: i(-80, 80), b: i(-180, 180), t: i(0, 359), d: i(1, 300) }),
  ({ a, b, t, d }) => {
    const q = D.destinationPoint(a, b, t, d * 1000);
    if (Math.abs(a) > 70) return true;
    return near(approxDistanceKm(a, b, q.lat, q.lon) / d, 1, 0.03);
  },
);
holds(
  'chord weight',
  (i) => ({ c: i(0, 500) / 10 }),
  ({ c }) => {
    const a = MR.chordCourseWeight(c),
      b = MR.chordCourseWeight(c + 0.1);
    return a >= 0 && b <= 1 && a <= b;
  },
);
holds(
  'slider round trip above 1 MW',
  (i) => ({ m: i(2, 1000) }),
  ({ m }) => FI.frpForSliderPosition(FI.sliderPositionForFrp(m)) === m,
);
