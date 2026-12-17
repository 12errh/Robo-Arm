import { clamp, WORKSPACE_BOUNDS, type Vec3 } from './kinematics';

export type PayloadShape = 'cube' | 'cylinder' | 'hex' | 'sphere';

export interface LabObject {
  id: string;
  name: string;
  shape: PayloadShape;
  color: string;
  halfHeight: number;
  radius: number;
  position: Vec3;
  homePosition: Vec3;
  targetZoneId: string;
  grasped: boolean;
  placedZoneId: string | null;
  placementErrorMm: number | null;
}

export interface TargetZone {
  id: string;
  label: string;
  color: string;
  position: Vec3; // center on workbench top
  radius: number;
}

export const TARGET_ZONES: TargetZone[] = [
  {
    id: 'zone-a',
    label: 'Station A',
    color: '#06b6d4',
    position: { x: 1.04, y: WORKSPACE_BOUNDS.workbenchY, z: 0.84 },
    radius: 0.112,
  },
  {
    id: 'zone-b',
    label: 'Station B',
    color: '#f59e0b',
    position: { x: 1.04, y: WORKSPACE_BOUNDS.workbenchY, z: 0.58 },
    radius: 0.112,
  },
  {
    id: 'zone-c',
    label: 'Station C',
    color: '#10b981',
    position: { x: 0.94, y: WORKSPACE_BOUNDS.workbenchY, z: 0.34 },
    radius: 0.112,
  },
];

export function createInitialObjects(): LabObject[] {
  const wbY = WORKSPACE_BOUNDS.workbenchY;
  return [
    {
      id: 'obj-cube',
      name: 'Alloy Calibration Cube',
      shape: 'cube',
      color: '#0ea5e9',
      halfHeight: 0.055,
      radius: 0.055,
      position: { x: 0.63, y: wbY + 0.055, z: 0.83 },
      homePosition: { x: 0.63, y: wbY + 0.055, z: 0.83 },
      targetZoneId: 'zone-a',
      grasped: false,
      placedZoneId: null,
      placementErrorMm: null,
    },
    {
      id: 'obj-cyl',
      name: 'Brass Rotor Core',
      shape: 'cylinder',
      color: '#f59e0b',
      halfHeight: 0.06,
      radius: 0.05,
      position: { x: 0.75, y: wbY + 0.06, z: 0.64 },
      homePosition: { x: 0.75, y: wbY + 0.06, z: 0.64 },
      targetZoneId: 'zone-b',
      grasped: false,
      placedZoneId: null,
      placementErrorMm: null,
    },
    {
      id: 'obj-hex',
      name: 'Titanium Hex Coupling',
      shape: 'hex',
      color: '#10b981',
      halfHeight: 0.052,
      radius: 0.06,
      position: { x: 0.64, y: wbY + 0.052, z: 0.40 },
      homePosition: { x: 0.64, y: wbY + 0.052, z: 0.40 },
      targetZoneId: 'zone-c',
      grasped: false,
      placedZoneId: null,
      placementErrorMm: null,
    },
    {
      id: 'obj-sphere',
      name: 'Optical Sensor Sphere',
      shape: 'sphere',
      color: '#e2e8f0',
      halfHeight: 0.053,
      radius: 0.053,
      position: { x: 0.88, y: wbY + 0.053, z: 0.87 },
      homePosition: { x: 0.88, y: wbY + 0.053, z: 0.87 },
      targetZoneId: 'zone-a',
      grasped: false,
      placedZoneId: null,
      placementErrorMm: null,
    },
  ];
}

export interface PhysicsStepInput {
  objects: LabObject[];
  tcpPosition: Vec3;
  gripperOpenAmount: number; // 0 = closed, 1 = open
  dt: number;
}

export interface PhysicsStepResult {
  objects: LabObject[];
  graspedObjectId: string | null;
  nearestObjectId: string | null;
  nearestDistance: number;
  placedCount: number;
}

/**
 * Steps pick-and-place physics:
 * - Grasp triggers when gripper closes (< 0.38) within grasp envelope of an object's center
 * - Carried object tracks TCP cleanly
 * - Release triggers when gripper opens (> 0.52); object settles smoothly onto workbench
 * - Evaluates target station alignment and placement accuracy in millimeters
 */
export function stepPickAndPlace(input: PhysicsStepInput): PhysicsStepResult {
  const { tcpPosition, gripperOpenAmount, dt } = input;
  const gripperClosed = gripperOpenAmount < 0.38;
  const gripperOpen = gripperOpenAmount > 0.52;

  let graspedObjectId: string | null = null;
  let nearestObjectId: string | null = null;
  let nearestDistance = Infinity;

  // Check if any object is currently grasped
  const currentlyGrasped = input.objects.find((o) => o.grasped);
  if (currentlyGrasped) {
    graspedObjectId = currentlyGrasped.id;
  }

  // Find nearest ungrasped object to TCP
  for (const obj of input.objects) {
    const d = Math.hypot(
      obj.position.x - tcpPosition.x,
      obj.position.y - tcpPosition.y,
      obj.position.z - tcpPosition.z
    );
    if (d < nearestDistance) {
      nearestDistance = d;
      nearestObjectId = obj.id;
    }
  }

  const nextObjects = input.objects.map((obj) => {
    const updated = { ...obj, position: { ...obj.position } };

    if (updated.grasped) {
      if (gripperOpen) {
        // Release object
        updated.grasped = false;
        graspedObjectId = null;
      } else {
        // Follow TCP smoothly
        updated.position.x = clamp(
          tcpPosition.x,
          WORKSPACE_BOUNDS.minX - 0.1,
          WORKSPACE_BOUNDS.maxX + 0.1
        );
        updated.position.y = Math.max(
          WORKSPACE_BOUNDS.workbenchY + updated.halfHeight,
          tcpPosition.y - 0.01
        );
        updated.position.z = clamp(
          tcpPosition.z,
          WORKSPACE_BOUNDS.minZ - 0.1,
          WORKSPACE_BOUNDS.maxZ + 0.1
        );
        updated.placedZoneId = null;
        updated.placementErrorMm = null;
        return updated;
      }
    } else if (!graspedObjectId && gripperClosed) {
      // Attempt grasp if TCP is close enough to object center
      const dx = Math.abs(updated.position.x - tcpPosition.x);
      const dz = Math.abs(updated.position.z - tcpPosition.z);
      const dy = Math.abs(updated.position.y - tcpPosition.y);
      if (Math.hypot(dx, dz) < 0.125 && dy < 0.14) {
        updated.grasped = true;
        graspedObjectId = updated.id;
        updated.placedZoneId = null;
        updated.placementErrorMm = null;
        return updated;
      }
    }

    // Gravity settle onto workbench surface
    const floorY = WORKSPACE_BOUNDS.workbenchY + updated.halfHeight;
    if (updated.position.y > floorY) {
      updated.position.y = Math.max(
        floorY,
        updated.position.y - Math.max(0.8, 3.2 * dt) * dt * 2.5
      );
    } else {
      updated.position.y = floorY;
    }

    // Check target zone placement when resting on workbench
    if (!updated.grasped && Math.abs(updated.position.y - floorY) < 0.015) {
      let matchedZone: TargetZone | null = null;
      let bestDist = Infinity;
      for (const zone of TARGET_ZONES) {
        const distXZ = Math.hypot(
          updated.position.x - zone.position.x,
          updated.position.z - zone.position.z
        );
        if (distXZ <= zone.radius && distXZ < bestDist) {
          bestDist = distXZ;
          matchedZone = zone;
        }
      }
      if (matchedZone) {
        updated.placedZoneId = matchedZone.id;
        updated.placementErrorMm = Math.round(bestDist * 1000);
      } else {
        updated.placedZoneId = null;
        updated.placementErrorMm = null;
      }
    }

    return updated;
  });

  const placedCount = nextObjects.filter((o) => o.placedZoneId !== null).length;

  return {
    objects: nextObjects,
    graspedObjectId,
    nearestObjectId,
    nearestDistance,
    placedCount,
  };
}
