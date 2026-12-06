import { Vector3 } from "three";
import { SimplexNoise } from "three/addons/math/SimplexNoise.js";

export type SwimObstacle = { x: number; z: number; radius: number; bottom: number; top: number };

export type Swimmer = {
  position: Vector3;
  velocity: Vector3;
  acceleration: Vector3;
  steering: Vector3;
  forward: Vector3;
  species: string;
  radius: number;
  bodyRadius: number;
  gold: boolean;
  seed: number;
  phase: number;
  effort: number;
  bank?: number;
};

const up = new Vector3(0, 1, 0);
const smooth = (value: number) => {
  const t = Math.max(0, Math.min(1, value));
  return t * t * (3 - 2 * t);
};

// Clearance is in tank units (0.1 unit per centimetre).
function softField(value: number) {
  const t = Math.max(0, Math.min(1, value));
  return Math.expm1(3 * t * t) / Math.expm1(3);
}

export function createSwimSimulation(
  halfWidth: number, halfDepth: number, ceiling: number, groundHeight: (x: number, z: number) => number,
) {
  const separation = new Vector3();
  const alignment = new Vector3();
  const cohesion = new Vector3();
  const direction = new Vector3();
  const avoidance = new Vector3();
  const normal = new Vector3();
  const desired = new Vector3();
  const relativeVelocity = new Vector3();
  const center = new Vector3();
  const offset = new Vector3();
  const noise = new SimplexNoise();
  const bodyStations = [-.62, 0, .62];
  const bodyProfile = [.72, 1, .79];

  function slide(agent: Swimmer, nx: number, ny: number, nz: number, penetration: number) {
    if (penetration <= 0) return;
    normal.set(nx, ny, nz);
    agent.position.addScaledVector(normal, penetration);
    const inward = agent.velocity.dot(normal);
    if (inward < 0) agent.velocity.addScaledVector(normal, -inward);
  }

  function constrainEnvironment(agent: Swimmer) {
    const { position, radius, bodyRadius, forward } = agent;
    const extentX = Math.min(radius * 1.04, radius * Math.abs(forward.x) + bodyRadius);
    const extentZ = Math.min(radius * 1.04, radius * Math.abs(forward.z) + bodyRadius);
    slide(agent, 1, 0, 0, -halfWidth + extentX - position.x);
    slide(agent, -1, 0, 0, position.x - halfWidth + extentX);
    slide(agent, 0, 0, 1, -halfDepth + extentZ - position.z);
    slide(agent, 0, 0, -1, position.z - halfDepth + extentZ);
    for (const [index, station] of bodyStations.entries()) {
      center.copy(position).addScaledVector(forward, radius * station);
      const localRadius = bodyRadius * bodyProfile[index];
      slide(agent, 0, 1, 0, groundHeight(center.x, center.z) + localRadius - center.y);
      slide(agent, 0, -1, 0, center.y + localRadius - ceiling);
      for (const obstacle of activeObstacles) {
        center.copy(position).addScaledVector(forward, radius * station);
        const reach = obstacle.radius + localRadius;
        const dx = center.x - obstacle.x, dz = center.z - obstacle.z;
        if (Math.abs(dx) >= reach || Math.abs(dz) >= reach) continue;
        const y = Math.max(obstacle.bottom, Math.min(obstacle.top, center.y));
        offset.set(dx, center.y - y, dz);
        const gap = offset.length();
        if (gap >= reach) continue;
        if (gap > .00001) offset.divideScalar(gap);
        else offset.set(0, 1, 0);
        slide(agent, offset.x, offset.y, offset.z, reach - gap);
      }
    }
  }

  function separateBodies(a: Swimmer, b: Swimmer) {
    if (a.position.distanceToSquared(b.position) > (a.radius + b.radius) ** 2 * 1.35) return;
    let overlap = 0;
    for (const [i, stationA] of bodyStations.entries()) {
      center.copy(a.position).addScaledVector(a.forward, stationA * a.radius);
      for (const [j, stationB] of bodyStations.entries()) {
        offset.copy(center).sub(b.position).addScaledVector(b.forward, -stationB * b.radius);
        const distance = offset.length();
        const depth = a.bodyRadius * bodyProfile[i] + b.bodyRadius * bodyProfile[j] - distance;
        if (depth <= overlap) continue;
        overlap = depth;
        if (distance > .00001) direction.copy(offset).divideScalar(distance);
        else direction.set(0, a.seed > b.seed ? 1 : -1, 0);
      }
    }
    if (overlap <= 0) return;
    const share = b.bodyRadius / (a.bodyRadius + b.bodyRadius);
    a.position.addScaledVector(direction, overlap * share);
    b.position.addScaledVector(direction, -overlap * (1 - share));
  }

  let activeObstacles: SwimObstacle[] = [];

  return function step(fish: Swimmer[], obstacles: SwimObstacle[], time: number, dt: number) {
    // Read the whole school before integrating so the iteration order cannot bias alignment.
    for (const [index, agent] of fish.entries()) {
      const { position, velocity, forward, radius, gold, seed, steering } = agent;
      const clock = time * (gold ? .24 : .34);
      const activity = .5 + .5 * noise.noise3d(clock, seed * .31, 1.7);
      const burst = smooth((activity - .35) / .56);
      const hover = smooth((noise.noise3d(clock * .43, seed * .21, 6.1) - .16) / .55);
      const individual = 1 + .20 * Math.sin(seed * 12.9898);
      const cruise = (gold ? .30 + burst * .36 : .37 + burst * .43) * individual * (1 - .93 * hover);
      const yaw = noise.noise3d(clock, seed * .27, 3.3) * .89;
      desired.copy(forward).applyAxisAngle(up, yaw);
      desired.y = desired.y * .52 + noise.noise3d(clock * .84, seed * .21, 11.2) * .31;
      const curiosity = time * (.065 + .023 * Math.sin(seed)) + seed * 2.3;
      direction.set(Math.sin(curiosity) * halfWidth * .67 - position.x,
        groundHeight(position.x, position.z) + .45 + (ceiling - .95) * (.5 + .5 * Math.sin(curiosity * .81)) - position.y,
        Math.cos(curiosity * 1.27) * halfDepth * .67 - position.z);
      desired.normalize().addScaledVector(direction.normalize(), .18 + hover * .20).normalize().multiplyScalar(cruise);
      steering.copy(desired).sub(velocity).multiplyScalar(gold ? .66 : .92);
      separation.set(0, 0, 0);
      alignment.set(0, 0, 0);
      cohesion.set(0, 0, 0);
      let neighbors = 0;
      for (const obi of fish) {
        if (obi === agent) continue;
        direction.subVectors(position, obi.position);
        const distanceSq = direction.lengthSq();
        const personal = radius + obi.radius + .27;
        relativeVelocity.subVectors(velocity, obi.velocity);
        const approach = Math.max(0, Math.min(.62, -direction.dot(relativeVelocity)
          / Math.max(.001, relativeVelocity.lengthSq())));
        direction.addScaledVector(relativeVelocity, approach);
        const predictedSq = direction.lengthSq();
        if (predictedSq < personal * personal) {
          const distance = Math.sqrt(predictedSq);
          if (distance > .00001) direction.multiplyScalar(1 / distance);
          else direction.set(0, seed > obi.seed ? 1 : -1, 0);
          separation.addScaledVector(direction, smooth((personal - distance) / personal) * 2.65);
        }
        if (gold || obi.species !== agent.species || distanceSq > 2.15 ** 2) continue;
        const weight = 1 - smooth(Math.sqrt(distanceSq) / 2.15);
        alignment.addScaledVector(obi.velocity, weight);
        cohesion.addScaledVector(obi.position, weight);
        neighbors += weight;
      }
      if (neighbors > .001) {
        alignment.multiplyScalar(1 / neighbors).sub(velocity);
        cohesion.multiplyScalar(1 / neighbors).sub(position);
        steering.addScaledVector(alignment, .63 + .17 * Math.sin(seed * 3.1)).addScaledVector(cohesion, .43);
      }
      steering.add(separation.clampLength(0, 2.25));

      const peek = .68 + (gold ? .17 : 0);
      const px = position.x + velocity.x * peek;
      const py = position.y + velocity.y * peek;
      const pz = position.z + velocity.z * peek;
      const wall = .55 + radius;
      const floor = groundHeight(px, pz) + radius;
      avoidance.set(
        2.5 * (softField((wall - (halfWidth + px)) / wall) - softField((wall - (halfWidth - px)) / wall)),
        2.7 * softField((floor + .60 - py) / .60) - 2.35 * softField((py - (ceiling - wall)) / wall),
        2.5 * (softField((wall - (halfDepth + pz)) / wall) - softField((wall - (halfDepth - pz)) / wall)),
      );
      // Remove the outward component of the cruising target as the fish approaches glass.
      // Tangential speed remains available for a glide along the pane.
      const nearX = smooth((wall - (halfWidth - Math.abs(px))) / wall);
      const nearZ = smooth((wall - (halfDepth - Math.abs(pz))) / wall);
      steering.x -= Math.sign(px) * nearX * Math.max(0, Math.sign(px) * velocity.x) * 1.8;
      steering.z -= Math.sign(pz) * nearZ * Math.max(0, Math.sign(pz) * velocity.z) * 1.8;
      for (const obstacle of obstacles) {
        const reach = obstacle.radius + radius + .55;
        const dx = px - obstacle.x, dz = pz - obstacle.z;
        if (Math.abs(dx) >= reach || Math.abs(dz) >= reach) continue;
        const y = Math.max(obstacle.bottom, Math.min(obstacle.top, py));
        normal.set(dx, py - y, dz);
        const distance = normal.length();
        if (distance >= reach) continue;
        if (distance > .00001) normal.divideScalar(distance);
        else normal.set(index % 2 ? 1 : -1, .35, 0).normalize();
        avoidance.addScaledVector(normal, 3.15 * softField((reach - distance) / .55));
      }
      steering.add(avoidance.clampLength(0, 3.1)).clampLength(0, gold ? 1.8 : 2.6);
      agent.effort = (gold ? .2 + .8 * burst : .38 + .62 * burst) * (1 - .72 * hover);
    }
    const response = 1 - Math.exp(-dt * 5.4);
    for (const agent of fish) {
      const { position, velocity, acceleration, steering, forward, gold } = agent;
      acceleration.lerp(steering, response);
      const speedScale = 1 + .20 * Math.sin(agent.seed * 12.9898);
      const stroke = Math.max(0, Math.sin(agent.phase)) ** 1.7;
      velocity.multiplyScalar(Math.pow(.96, dt * 24));
      velocity.addScaledVector(acceleration, dt)
        .addScaledVector(forward, dt * stroke * agent.effort * speedScale * 2.5)
        .clampLength(0, (gold ? .93 : 1.16) * speedScale);
      position.addScaledVector(velocity, dt);
      if (velocity.lengthSq() > .0225) {
        direction.copy(velocity).normalize();
        const previousYaw = Math.atan2(-forward.z, forward.x);
        const difference = Math.acos(Math.max(-1, Math.min(1, forward.dot(direction))));
        forward.lerp(direction, Math.min(1 - Math.exp(-dt * 4), dt * 1.6 / Math.max(.001, difference))).normalize();
        const yaw = Math.atan2(-forward.z, forward.x) - previousYaw;
        const turnRate = Math.atan2(Math.sin(yaw), Math.cos(yaw)) / dt;
        const bank = Math.max(-.35, Math.min(.35, -turnRate * .45));
        agent.bank = (agent.bank ?? 0) + (bank - (agent.bank ?? 0)) * (1 - Math.exp(-dt * 5));
      }
      else agent.bank = (agent.bank ?? 0) * Math.exp(-dt * 4);
      const speed = velocity.length();
      agent.phase += dt * speedScale * (gold ? 4.1 + 5.3 * speed : 5.7 + 7.2 * speed);
    }
    activeObstacles = obstacles;
    for (const agent of fish) constrainEnvironment(agent);
    // Resolve residual contacts after prediction, including fish spawned within a school.
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < fish.length; i++) {
        for (let j = i + 1; j < fish.length; j++) separateBodies(fish[i], fish[j]);
      }
      for (const agent of fish) constrainEnvironment(agent);
    }
  };
}
