export const GHOST_HZ = 10;

export function formatSplitDelta(delta) {
  const value = Math.abs(delta).toFixed(2);
  return delta <= 0 ? `−${value} s` : `+${value} s`;
}

export function createSplitTracker(gates, prevSplits = null) {
  const splits = [];
  let lastGate = 0;

  return {
    recordGate(gate, time) {
      if (!Number.isFinite(time) || time < 0 || gate <= lastGate || gate > gates) {
        return null;
      }

      const roundedTime = Number(time.toFixed(3));
      for (let i = lastGate; i < gate; i += 1) {
        splits[i] = roundedTime;
      }
      lastGate = gate;

      const delta =
        Array.isArray(prevSplits) && Number.isFinite(prevSplits[gate - 1])
          ? time - prevSplits[gate - 1]
          : null;

      return {
        gate,
        time,
        delta,
        ahead: delta !== null ? delta <= 0 : null,
        label: delta !== null ? formatSplitDelta(delta) : null,
      };
    },
    getSplits() {
      return [...splits];
    },
  };
}

export function createGhostRecorder(hz = GHOST_HZ) {
  const frames = [];
  const interval = 1 / Math.max(1, hz);
  let nextSampleTime = 0;

  return {
    sample(time, driver) {
      if (!driver || !Number.isFinite(time) || time < 0 || time < nextSampleTime) {
        return;
      }

      frames.push([
        Math.round(driver.x * 10),
        Math.round(((driver.deck || 0) + (driver.y || 0)) * 100),
        Math.round(driver.z * 10),
        Math.round(driver.yaw * 1000),
      ]);
      nextSampleTime = Math.floor(time / interval + 1) * interval;
    },
    exportFrames() {
      return { hz, frames };
    },
  };
}

export function sampleGhostPose(ghostData, time, out) {
  if (!ghostData?.frames?.length || !Number.isFinite(time) || time < 0) {
    return null;
  }

  const hz = ghostData.hz || GHOST_HZ;
  const f = time * hz;
  if (f >= ghostData.frames.length - 1) {
    return null;
  }

  const i = Math.floor(f);
  const u = f - i;
  const a = ghostData.frames[i];
  const b = ghostData.frames[i + 1];

  const x = (a[0] + (b[0] - a[0]) * u) / 10;
  const y = (a[1] + (b[1] - a[1]) * u) / 100;
  const z = (a[2] + (b[2] - a[2]) * u) / 10;
  const ya = a[3] / 1000;
  const yb = b[3] / 1000;
  const yaw = ya + Math.atan2(Math.sin(yb - ya), Math.cos(yb - ya)) * u;

  if (out) {
    out.x = x;
    out.y = y;
    out.z = z;
    out.yaw = yaw;
    return out;
  }
  return { x, y, z, yaw };
}

export function trimGhostStorage(ghostMap, keepKey, maxEntries = 12) {
  if (!ghostMap || typeof ghostMap !== 'object') {
    return ghostMap;
  }

  while (Object.keys(ghostMap).length > maxEntries) {
    const keyToDelete = Object.keys(ghostMap).find((key) => key !== keepKey);
    if (keyToDelete === undefined) {
      break;
    }
    delete ghostMap[keyToDelete];
  }

  return ghostMap;
}
