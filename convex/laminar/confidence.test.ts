import { describe, it, expect } from "vitest";
import {
  distancesToProbabilities,
  classifyConfidence,
  computeDocumentConfidence,
  silhouetteToStabilityConfidence,
} from "./confidence";
import type { ClusterMembership } from "./confidence";

// ---------------------------------------------------------------------------
// distancesToProbabilities
// ---------------------------------------------------------------------------

describe("distancesToProbabilities", () => {
  it("returns probabilities that sum to 1", () => {
    const probs = distancesToProbabilities([1.0, 2.0, 3.0]);
    const sum = probs.reduce((a, b) => a + b, 0);
    expect(sum).toBeCloseTo(1.0, 5);
  });

  it("assigns highest probability to nearest centroid (smallest distance)", () => {
    const probs = distancesToProbabilities([0.1, 5.0, 10.0]);
    expect(probs[0]).toBeGreaterThan(probs[1]!);
    expect(probs[1]).toBeGreaterThan(probs[2]!);
  });

  it("returns [1.0] for single distance", () => {
    expect(distancesToProbabilities([5.0])).toEqual([1.0]);
  });

  it("returns empty array for empty input", () => {
    expect(distancesToProbabilities([])).toEqual([]);
  });

  it("produces sharper distribution with lower temperature", () => {
    const probsHigh = distancesToProbabilities([1.0, 2.0], 5.0);
    const probsLow = distancesToProbabilities([1.0, 2.0], 0.1);
    // Low temperature: first prob should be much closer to 1.0
    expect(probsLow[0]).toBeGreaterThan(probsHigh[0]!);
  });

  it("produces uniform distribution for equal distances", () => {
    const probs = distancesToProbabilities([5.0, 5.0, 5.0]);
    expect(probs[0]).toBeCloseTo(1 / 3, 5);
    expect(probs[1]).toBeCloseTo(1 / 3, 5);
    expect(probs[2]).toBeCloseTo(1 / 3, 5);
  });
});

// ---------------------------------------------------------------------------
// classifyConfidence
// ---------------------------------------------------------------------------

describe("classifyConfidence", () => {
  it("returns high confidence for single dominant cluster", () => {
    const memberships: ClusterMembership[] = [
      { clusterId: "c1", probability: 0.9 },
      { clusterId: "c2", probability: 0.1 },
    ];
    const result = classifyConfidence(memberships);
    expect(result.confidence).toBe(0.9);
    expect(result.isAmbiguous).toBe(false);
  });

  it("flags ambiguity when top two are close", () => {
    const memberships: ClusterMembership[] = [
      { clusterId: "c1", probability: 0.52 },
      { clusterId: "c2", probability: 0.48 },
    ];
    const result = classifyConfidence(memberships);
    expect(result.isAmbiguous).toBe(true);
  });

  it("handles single membership (not ambiguous)", () => {
    const memberships: ClusterMembership[] = [
      { clusterId: "c1", probability: 1.0 },
    ];
    const result = classifyConfidence(memberships);
    expect(result.confidence).toBe(1.0);
    expect(result.isAmbiguous).toBe(false);
  });

  it("handles empty memberships", () => {
    const result = classifyConfidence([]);
    expect(result.confidence).toBe(0);
    expect(result.isAmbiguous).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// computeDocumentConfidence
// ---------------------------------------------------------------------------

describe("computeDocumentConfidence", () => {
  it("returns primaryCluster as the nearest centroid", () => {
    const docVec = [0, 0];
    const centroids = [[0, 0.1], [10, 10]];
    const clusterIds = ["near", "far"];
    const result = computeDocumentConfidence(docVec, centroids, clusterIds);
    expect(result.primaryCluster).toBe("near");
  });

  it("memberships sum to approximately 1", () => {
    const docVec = [5, 5];
    const centroids = [[0, 0], [10, 10], [5, 0]];
    const clusterIds = ["a", "b", "c"];
    const result = computeDocumentConfidence(docVec, centroids, clusterIds);
    const sum = result.memberships.reduce((s, m) => s + m.probability, 0);
    expect(sum).toBeCloseTo(1.0, 5);
  });

  it("memberships are sorted descending by probability", () => {
    const docVec = [1, 1];
    const centroids = [[0, 0], [10, 10], [100, 100]];
    const clusterIds = ["a", "b", "c"];
    const result = computeDocumentConfidence(docVec, centroids, clusterIds);
    for (let i = 1; i < result.memberships.length; i++) {
      expect(result.memberships[i - 1]!.probability).toBeGreaterThanOrEqual(
        result.memberships[i]!.probability
      );
    }
  });

  it("confidence matches the highest membership probability", () => {
    const docVec = [0, 0];
    const centroids = [[0, 0], [10, 10]];
    const clusterIds = ["a", "b"];
    const result = computeDocumentConfidence(docVec, centroids, clusterIds);
    expect(result.confidence).toBe(result.memberships[0]!.probability);
  });

  it("detects ambiguity when document is between two centroids", () => {
    // Place document exactly between two centroids
    const docVec = [5, 5];
    const centroids = [[0, 0], [10, 10]];
    const clusterIds = ["a", "b"];
    const result = computeDocumentConfidence(docVec, centroids, clusterIds);
    expect(result.isAmbiguous).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// silhouetteToStabilityConfidence
// ---------------------------------------------------------------------------

describe("silhouetteToStabilityConfidence", () => {
  it("maps high silhouette to 'Highly stable'", () => {
    const result = silhouetteToStabilityConfidence(0.85);
    expect(result.confidence).toBe(0.95);
    expect(result.label).toBe("Highly stable");
  });

  it("maps moderate silhouette to 'Stable'", () => {
    const result = silhouetteToStabilityConfidence(0.55);
    expect(result.confidence).toBe(0.80);
    expect(result.label).toBe("Stable");
  });

  it("maps forming silhouette to 'Forming'", () => {
    const result = silhouetteToStabilityConfidence(0.35);
    expect(result.confidence).toBe(0.65);
    expect(result.label).toBe("Forming");
  });

  it("maps VELA baseline (~0.15) to 'Still forming'", () => {
    const result = silhouetteToStabilityConfidence(0.1531);
    expect(result.confidence).toBe(0.50);
    expect(result.label).toBe("Still forming");
  });

  it("maps low silhouette to 'Unstable — reorganizing'", () => {
    const result = silhouetteToStabilityConfidence(0.03);
    expect(result.confidence).toBe(0.30);
    expect(result.label).toBe("Unstable — reorganizing");
  });

  it("maps negative silhouette to 'Unstable — reorganizing'", () => {
    const result = silhouetteToStabilityConfidence(-0.5);
    expect(result.confidence).toBe(0.30);
    expect(result.label).toBe("Unstable — reorganizing");
  });

  it("maps boundary value 0.70 to 'Highly stable'", () => {
    const result = silhouetteToStabilityConfidence(0.70);
    expect(result.confidence).toBe(0.95);
    expect(result.label).toBe("Highly stable");
  });

  it("maps boundary value 0.15 to 'Still forming'", () => {
    const result = silhouetteToStabilityConfidence(0.15);
    expect(result.confidence).toBe(0.50);
    expect(result.label).toBe("Still forming");
  });
});
