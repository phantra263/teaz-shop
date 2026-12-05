type LanePoint = { x: number; y: number; z: number };

function randomUnit(seed: number) {
  let hash = seed | 0;
  hash = Math.imul(hash ^ (hash >>> 16), 0x21f0aaad);
  hash = Math.imul(hash ^ (hash >>> 15), 0x735a2d97);
  return ((hash ^ (hash >>> 15)) >>> 0) / 4294967296;
}

function spline(a: number, b: number, c: number, d: number, t: number) {
  const slope = c - a;
  const curve = a - 2 * b + c;
  const bend = -a + 3 * b - 3 * c + d;
  return {
    position: (a + 4 * b + c + t * (3 * slope + t * (3 * curve + t * bend))) / 6,
    velocity: (slope + t * (2 * curve + t * bend)) * .5,
  };
}

export function createSwimRoute(species: number, individual: number, speed: number, layer: number, lengthCm: number) {
  const seed = (species + 1) * 13997 + (individual + 1) * 239;
  const random = (offset: number) => randomUnit(seed + offset * 91);
  const school = Math.floor(individual / (lengthCm > 10 ? 2 : 5));
  const schoolSeed = (species + 1) * 17791 + school * 74267;
  const phase = randomUnit(schoolSeed) * 6 + (random(1) - .5) * .19;
  const pace = (.070 + speed * .064) * (.90 + random(2) * .20);
  const wobble = random(3) * Math.PI * 2;
  const heightOffset = (random(6) - .5) * .48;
  const depthOffset = (random(7) - .5) * .59;
  const glideRate = .84 + random(8) * .55;
  const glidePhase = random(9) * Math.PI * 2;
  const tailRate = (lengthCm > 10 ? 5.1 : 7.6) + random(10) * 1.7;
  const tailPhase = random(11) * Math.PI * 2;
  const breathingRate = (lengthCm > 10 ? 5.3 : 7.0) + random(12) * 1.75;
  const breathingPhase = random(13) * Math.PI * 2;
  let cachedSegment = Number.NaN;
  let points: LanePoint[] = [];

  function waypoint(index: number): LanePoint {
    const id = schoolSeed + index * 28513;
    // Alternate broadly across the tank, with local excursions and stops
    // introduced by neighboring control points and individual pace.
    const side = index % 2 === 0 ? 1 : -1;
    return {
      x: side * (1.05 + randomUnit(id + 17) * 3.3) + (randomUnit(id + 39) - .5) * 1.65,
      y: layer + (randomUnit(id + 59) - .5) * 1.24,
      z: (randomUnit(id + 71) - .5) * 3.7,
    };
  }

  return (time: number) => {
    const glide = time * glideRate + glidePhase;
    const second = glide * 2 + .7;
    const effort = .5 + .5 * Math.sin(glide);
    const surge = pace * (
      .43 * (Math.cos(glidePhase) - Math.cos(glide)) / glideRate
      + .13 * (Math.sin(second) - Math.sin(glidePhase * 2 + .7)) / (2 * glideRate)
    );
    const progress = phase + time * pace + surge;
    const rate = pace * (1 + .43 * Math.sin(glide) + .13 * Math.cos(second));
    const segment = Math.floor(progress);
    if (segment !== cachedSegment) {
      points = [waypoint(segment - 1), waypoint(segment), waypoint(segment + 1), waypoint(segment + 2)];
      cachedSegment = segment;
    }
    const [a, b, c, d] = points;
    const t = progress - segment;
    const x = spline(a.x, b.x, c.x, d.x, t);
    const y = spline(a.y, b.y, c.y, d.y, t);
    const z = spline(a.z, b.z, c.z, d.z, t);
    const drift = time * .27 + wobble;
    const vx = x.velocity * rate + Math.cos(drift) * .047;
    const vy = y.velocity * rate + Math.cos(drift * .68) * .018;
    const vz = z.velocity * rate - Math.sin(drift) * .038;
    const motion = Math.min(1, Math.hypot(vx, vz) / (lengthCm > 10 ? .92 : .67));
    const thrust = motion * (.23 + .77 * effort ** 1.65);
    return {
      x: x.position + Math.sin(drift) * .175,
      y: y.position + heightOffset + Math.sin(drift * .68) * .10,
      z: z.position + depthOffset + Math.cos(drift) * .14,
      vx, vy, vz,
      roll: Math.sin(drift) * .036 * motion,
      tailPhase: time * tailRate + tailPhase - .35 * Math.cos(glide),
      tailPower: .21 + .76 * thrust,
      breathing: (.48 + .36 * motion) * (.5 + .5 * Math.sin(
        time * breathingRate + breathingPhase - Math.cos(glide) * .35,
      )) ** 1.45,
      finPower: (.26 + .65 * (1 - motion)) * (.5 + .5 * Math.sin(time * 11.5 + wobble)),
    };
  };
}
