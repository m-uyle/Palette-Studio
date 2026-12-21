/**
 * DataVis Categorical Palette Optimizer
 * Evaluates perceptual separation in OKLab (including CVD) and optimizes
 * swatch spacing via damped Coulomb repulsion with HK lightness balancing.
 */

import {
  clamp,
  cloneColor,
  hkLightness,
  rgbToOklab,
  rgbToOklch,
} from "../color/conversions.js";
import { simulateCvd } from "../color/cvd.js";
import { gamutSafe } from "../gamut/mapping.js";
import { oklabToOklch } from "./shared.js";

const calcDeltaEOK = (rgbA, rgbB) => {
  if (!(rgbA && rgbB)) {
    return 0;
  }
  const [l1, a1, b1] = rgbToOklab(rgbA);
  const [l2, a2, b2] = rgbToOklab(rgbB);
  return Math.hypot(l1 - l2, a1 - a2, b1 - b2);
};

/**
 * Evaluates categorical palette distinguishability metrics.
 * @param {number[][]} colors Array of [r, g, b]
 * @returns {{ minDist: number, avgDist: number, minCvdDist: number, isSafe: boolean, pair: [number, number] }}
 */
export function evaluateCategoricalDistances(colors) {
  if (!colors || colors.length < 2) {
    return {
      minDist: 1.0,
      avgDist: 1.0,
      minCvdDist: 1.0,
      isSafe: true,
      pair: [0, 0],
    };
  }

  let minD = Number.POSITIVE_INFINITY;
  let minCvdD = Number.POSITIVE_INFINITY;
  let totalD = 0;
  let count = 0;
  let minPair = [0, 1];

  const protans = colors.map((c) => rgbToOklab(simulateCvd(c, "protanopia")));
  const deutans = colors.map((c) => rgbToOklab(simulateCvd(c, "deuteranopia")));

  for (let i = 0; i < colors.length; i += 1) {
    for (let j = i + 1; j < colors.length; j += 1) {
      const d = calcDeltaEOK(colors[i], colors[j]);
      if (d < minD) {
        minD = d;
        minPair = [i, j];
      }
      const dp = Math.hypot(
        protans[i][0] - protans[j][0],
        protans[i][1] - protans[j][1],
        protans[i][2] - protans[j][2]
      );
      const dd = Math.hypot(
        deutans[i][0] - deutans[j][0],
        deutans[i][1] - deutans[j][1],
        deutans[i][2] - deutans[j][2]
      );
      minCvdD = Math.min(minCvdD, dp, dd);
      totalD += d;
      count += 1;
    }
  }

  const avgDist = count > 0 ? totalD / count : minD;
  // Perceptual threshold: ΔE in OKLab >= 0.12 & CVD >= 0.07 ensures comfortable separation in charts
  return {
    minDist: Number(minD.toFixed(3)),
    avgDist: Number(avgDist.toFixed(3)),
    minCvdDist: Number(minCvdD.toFixed(3)),
    isSafe: minD >= 0.12 && minCvdD >= 0.07,
    pair: minPair,
  };
}

const breakParticleCollisions = (particles) => {
  const n = particles.length;
  for (let i = 0; i < n; i += 1) {
    if (particles[i].locked) {
      continue;
    }
    for (let j = 0; j < i; j += 1) {
      const d = Math.hypot(
        particles[i].l - particles[j].l,
        particles[i].a - particles[j].a,
        particles[i].b - particles[j].b
      );
      if (d < 1e-4) {
        const theta = (i * 2.399_963 + j * 0.785) % (Math.PI * 2);
        particles[i].a += 0.06 * Math.cos(theta);
        particles[i].b += 0.06 * Math.sin(theta);
        particles[i].l = clamp(
          particles[i].l + (i % 2 === 0 ? 0.05 : -0.05),
          0.26,
          0.84
        );
      }
    }
  }
};

const applyPairwiseRepulsion = (particles, forces, i, j, checkCvd, pLabs) => {
  const pA = particles[i];
  const pB = particles[j];
  const dl = pA.l - pB.l;
  const da = pA.a - pB.a;
  const db = pA.b - pB.b;
  const distSq = dl * dl + da * da + db * db + 0.000_05;
  const dist = Math.sqrt(distSq);

  let force = 1 / distSq;
  if (checkCvd && pLabs) {
    const cvdDist = Math.hypot(
      pLabs[i][0] - pLabs[j][0],
      pLabs[i][1] - pLabs[j][1],
      pLabs[i][2] - pLabs[j][2]
    );
    if (cvdDist < 0.095) {
      force += 1.4 / (cvdDist * cvdDist + 0.0005);
    }
  }

  const fallbackNx = i % 2 === 0 ? 0.5 : -0.5;
  const nx = dist > 1e-6 ? dl / dist : fallbackNx;
  const ny = dist > 1e-6 ? da / dist : Math.cos(i * 1.9);
  const nz = dist > 1e-6 ? db / dist : Math.sin(i * 1.9);

  if (!pA.locked) {
    forces[i].dl += nx * force;
    forces[i].da += ny * force;
    forces[i].db += nz * force;
  }
  if (!pB.locked) {
    forces[j].dl -= nx * force;
    forces[j].da -= ny * force;
    forces[j].db -= nz * force;
  }
};

const accumulateRepulsionForces = (particles, forces, checkCvd, pLabs) => {
  const n = particles.length;
  for (let i = 0; i < n; i += 1) {
    for (let j = i + 1; j < n; j += 1) {
      applyPairwiseRepulsion(particles, forces, i, j, checkCvd, pLabs);
    }
  }
};

const applyParticleStep = (particles, forces, step, minChroma, maxChroma) => {
  const n = particles.length;
  let meanVis = 0;
  const visList = particles.map((p) => {
    const [, ch, hu] = oklabToOklch(p.l, p.a, p.b);
    const vis = hkLightness(p.l, ch, hu);
    meanVis += vis;
    return vis;
  });
  meanVis /= n;

  for (let i = 0; i < n; i += 1) {
    if (particles[i].locked) {
      continue;
    }
    const p = particles[i];
    const f = forces[i];
    const hkPull = (meanVis - visList[i]) * 0.35;
    const fMag = Math.hypot(f.dl, f.da, f.db) || 1;
    const scale = Math.min(1, 2.5 / fMag) * step;

    p.l = clamp(p.l + f.dl * 0.65 * scale + hkPull * step, 0.24, 0.86);
    p.a += f.da * scale;
    p.b += f.db * scale;

    const curC = Math.hypot(p.a, p.b);
    if (curC > 0.0001) {
      const clampedC = clamp(curC, minChroma, maxChroma);
      p.a = (p.a / curC) * clampedC;
      p.b = (p.b / curC) * clampedC;
    } else {
      const theta = (i * 2.399_963) % (Math.PI * 2);
      p.a = minChroma * Math.cos(theta);
      p.b = minChroma * Math.sin(theta);
    }
  }
};

const materializeParticles = (particles, colors, targetGamut) =>
  particles.map((p) => {
    if (p.locked) {
      return cloneColor(colors[p.idx]);
    }
    const [l, c, h] = oklabToOklch(p.l, p.a, p.b);
    return gamutSafe(l, c, h, targetGamut);
  });

const initParticles = (colors, lockedMask) =>
  colors.map((c, idx) => {
    const [l, a, b] = rgbToOklab(c);
    const [, chroma, hue] = rgbToOklch(c);
    return {
      idx,
      l,
      a,
      b,
      chroma,
      hue,
      locked: Boolean(lockedMask?.[idx]),
    };
  });

const computeDeutanLabs = (particles, targetGamut) =>
  particles.map((p) => {
    const [l, ch, hu] = oklabToOklch(p.l, p.a, p.b);
    const sRgb = gamutSafe(l, ch, hu, targetGamut);
    return rgbToOklab(simulateCvd(sRgb, "deuteranopia"));
  });

const resolveOptimizerOptions = (options = {}) => ({
  targetGamut: options.targetGamut || "p3",
  iterations: options.iterations || 70,
  initialStep: options.stepSize || 0.038,
  coolingRate: options.coolingRate || 0.96,
  minChroma: options.minChroma ?? 0.06,
  maxChroma: options.maxChroma ?? 0.24,
});

/**
 * Optimizes categorical palette distinguishability via damped Coulomb repulsion
 * with deuteranopia separation and HK lightness balancing.
 *
 * @param {number[][]} colors Current palette colors [r, g, b][]
 * @param {boolean[]} [lockedMask=[]] Boolean array indicating locked swatches
 * @param {object} [options={}] Configuration options
 * @returns {{ colors: number[][], beforeMinDist: number, afterMinDist: number, isSafe: boolean, improved: boolean }}
 */
export function optimizeCategoricalPalette(
  colors,
  lockedMask = [],
  options = {}
) {
  const n = colors.length;
  if (n <= 1) {
    return {
      colors: colors.map((c) => cloneColor(c)),
      beforeMinDist: 1.0,
      afterMinDist: 1.0,
      isSafe: true,
      improved: false,
    };
  }

  const {
    targetGamut,
    iterations,
    initialStep,
    coolingRate,
    minChroma,
    maxChroma,
  } = resolveOptimizerOptions(options);

  const initialEval = evaluateCategoricalDistances(colors);
  let bestColors = colors.map((c) => cloneColor(c));
  let bestEval = initialEval;
  let bestScore = initialEval.minDist + 0.35 * initialEval.minCvdDist;

  const particles = initParticles(colors, lockedMask);
  breakParticleCollisions(particles);

  let step = initialStep;
  for (let it = 0; it < iterations; it += 1) {
    const forces = particles.map(() => ({ dl: 0, da: 0, db: 0 }));
    const checkCvd = it % 2 === 0;
    const pLabs = checkCvd ? computeDeutanLabs(particles, targetGamut) : null;

    accumulateRepulsionForces(particles, forces, checkCvd, pLabs);
    applyParticleStep(particles, forces, step, minChroma, maxChroma);
    step *= coolingRate;

    if (it % 4 === 3 || it === iterations - 1) {
      const snapColors = materializeParticles(particles, colors, targetGamut);
      const snapEval = evaluateCategoricalDistances(snapColors);
      const snapScore = snapEval.minDist + 0.35 * snapEval.minCvdDist;
      if (snapScore > bestScore && snapEval.minDist >= initialEval.minDist) {
        bestScore = snapScore;
        bestEval = snapEval;
        bestColors = snapColors;
      }
    }
  }

  const improved =
    bestEval.minDist > initialEval.minDist ||
    bestEval.minCvdDist > initialEval.minCvdDist;

  return {
    colors: improved ? bestColors : colors.map((c) => cloneColor(c)),
    beforeMinDist: initialEval.minDist,
    afterMinDist: improved ? bestEval.minDist : initialEval.minDist,
    isSafe: improved ? bestEval.isSafe : initialEval.isSafe,
    improved,
  };
}
