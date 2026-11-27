import { describe, it, expect } from "vitest";
import {
  initializeCentroids,
  assignClusters,
  updateCentroids,
  kMeansCluster,
  calculateSilhouette,
  suggestK,
  selectOptimalK,
} from "./kmeans";

// ---------------------------------------------------------------------------
// initializeCentroids (K-Means++)
// ---------------------------------------------------------------------------

describe("initializeCentroids", () => {
  it("returns k centroids", () => {
    const vectors = [[0, 0], [1, 1], [2, 2], [10, 10], [11, 11]];
    const centroids = initializeCentroids(vectors, 3);
    expect(centroids.length).toBe(3);
  });

  it("returns copies, not references to original vectors", () => {
    const vectors = [[1, 2], [3, 4]];
    const centroids = initializeCentroids(vectors, 2);
    centroids[0]![0] = 999;
    expect(vectors[0]![0]).toBe(1);
  });

  it("returns all vectors when k >= n", () => {
    const vectors = [[1, 2], [3, 4]];
    const centroids = initializeCentroids(vectors, 5);
    expect(centroids.length).toBe(2);
  });

  it("returns empty array for k <= 0", () => {
    expect(initializeCentroids([[1, 2]], 0)).toEqual([]);
    expect(initializeCentroids([[1, 2]], -1)).toEqual([]);
  });

  it("produces deterministic results with same seed", () => {
    const vectors = [[0, 0], [1, 1], [5, 5], [6, 6], [10, 10]];
    const c1 = initializeCentroids(vectors, 3, 42);
    const c2 = initializeCentroids(vectors, 3, 42);
    expect(c1).toEqual(c2);
  });

  it("produces different results with different seeds", () => {
    const vectors = Array.from({ length: 20 }, (_, i) => [i * 10, i * 10]);
    const c1 = initializeCentroids(vectors, 3, 42);
    const c2 = initializeCentroids(vectors, 3, 123);
    const same = c1.every((v, i) => v.every((x, j) => x === c2[i]![j]));
    expect(same).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// assignClusters
// ---------------------------------------------------------------------------

describe("assignClusters", () => {
  it("assigns each vector to its nearest centroid", () => {
    const vectors = [[0, 0], [1, 0], [10, 10], [11, 10]];
    const centroids = [[0, 0], [10, 10]];
    const labels = assignClusters(vectors, centroids);
    expect(labels[0]).toBe(0);
    expect(labels[1]).toBe(0);
    expect(labels[2]).toBe(1);
    expect(labels[3]).toBe(1);
  });

  it("returns one label per vector", () => {
    const vectors = [[1, 2], [3, 4], [5, 6]];
    const centroids = [[0, 0], [10, 10]];
    const labels = assignClusters(vectors, centroids);
    expect(labels.length).toBe(3);
  });
});

// ---------------------------------------------------------------------------
// updateCentroids
// ---------------------------------------------------------------------------

describe("updateCentroids", () => {
  it("computes mean position of cluster members", () => {
    const vectors = [[0, 0], [2, 0], [10, 10], [12, 10]];
    const assignments = [0, 0, 1, 1];
    const centroids = updateCentroids(vectors, assignments, 2);
    expect(centroids[0]).toEqual([1, 0]);   // mean of [0,0] and [2,0]
    expect(centroids[1]).toEqual([11, 10]); // mean of [10,10] and [12,10]
  });

  it("preserves previous centroid for empty clusters", () => {
    const vectors = [[0, 0], [1, 1]];
    const assignments = [0, 0]; // cluster 1 is empty
    const previous = [[0.5, 0.5], [99, 99]];
    const centroids = updateCentroids(vectors, assignments, 2, previous);
    expect(centroids[1]).toEqual([99, 99]); // preserved from previous
  });

  it("handles empty vectors array", () => {
    const previous = [[1, 2]];
    const centroids = updateCentroids([], [], 1, previous);
    expect(centroids.length).toBe(1);
  });
});

// ---------------------------------------------------------------------------
// kMeansCluster
// ---------------------------------------------------------------------------

describe("kMeansCluster", () => {
  it("produces the requested number of clusters", () => {
    const vectors = [
      [1, 0], [1.1, 0.1], [0.9, 0.05],   // Cluster A
      [0, 1], [0.1, 1.1], [0.05, 0.9],   // Cluster B
      [5, 5], [5.1, 5.1], [4.9, 4.95],   // Cluster C
    ];
    const result = kMeansCluster(vectors, 3);
    expect(result.centroids.length).toBe(3);
    expect(result.labels.length).toBe(9);
  });

  it("assigns nearby points to the same cluster", () => {
    const vectors = [
      [0, 0], [0.1, 0],    // Should be together
      [10, 10], [10.1, 10], // Should be together
    ];
    const result = kMeansCluster(vectors, 2);
    expect(result.labels[0]).toBe(result.labels[1]);
    expect(result.labels[2]).toBe(result.labels[3]);
    expect(result.labels[0]).not.toBe(result.labels[2]);
  });

  it("handles single-document edge case", () => {
    const result = kMeansCluster([[1, 2, 3]], 1);
    expect(result.centroids.length).toBe(1);
    expect(result.labels).toEqual([0]);
  });

  it("converges within maxIterations", () => {
    const vectors = Array.from({ length: 50 }, (_, i) => [
      Math.sin(i) * 10,
      Math.cos(i) * 10,
    ]);
    const result = kMeansCluster(vectors, 5, 100);
    expect(result.iterations).toBeLessThanOrEqual(100);
  });

  it("returns converged=true when assignments stabilize", () => {
    // Very well-separated clusters should converge quickly
    const vectors = [
      [0, 0], [0.01, 0.01],
      [100, 100], [100.01, 100.01],
    ];
    const result = kMeansCluster(vectors, 2);
    expect(result.converged).toBe(true);
  });

  it("handles empty input", () => {
    const result = kMeansCluster([], 3);
    expect(result.labels).toEqual([]);
    expect(result.centroids).toEqual([]);
    expect(result.converged).toBe(true);
  });

  it("clamps k to number of data points", () => {
    const vectors = [[1, 2], [3, 4]];
    const result = kMeansCluster(vectors, 10);
    expect(result.centroids.length).toBe(2);
  });

  it("is deterministic with same seed", () => {
    const vectors = Array.from({ length: 20 }, (_, i) => [i, i * 2]);
    const r1 = kMeansCluster(vectors, 3, 100, 42);
    const r2 = kMeansCluster(vectors, 3, 100, 42);
    expect(r1.labels).toEqual(r2.labels);
  });
});

// ---------------------------------------------------------------------------
// calculateSilhouette
// ---------------------------------------------------------------------------

describe("calculateSilhouette", () => {
  it("returns score between -1 and 1", () => {
    const vectors = [[0, 0], [0.1, 0], [10, 10], [10.1, 10]];
    const labels = [0, 0, 1, 1];
    const score = calculateSilhouette(vectors, labels);
    expect(score).toBeGreaterThanOrEqual(-1);
    expect(score).toBeLessThanOrEqual(1);
  });

  it("returns high score for well-separated clusters", () => {
    const vectors = [[0, 0], [0.1, 0], [100, 100], [100.1, 100]];
    const labels = [0, 0, 1, 1];
    const score = calculateSilhouette(vectors, labels);
    expect(score).toBeGreaterThan(0.9);
  });

  it("returns 0 for single point", () => {
    expect(calculateSilhouette([[1, 2]], [0])).toBe(0);
  });

  it("returns 0 when all points in one cluster", () => {
    const vectors = [[0, 0], [1, 1], [2, 2]];
    const labels = [0, 0, 0];
    expect(calculateSilhouette(vectors, labels)).toBe(0);
  });

  it("returns low score for poorly separated clusters", () => {
    // Overlapping clusters
    const vectors = [[0, 0], [1, 1], [2, 2], [3, 3]];
    const labels = [0, 1, 0, 1]; // alternating — bad clustering
    const score = calculateSilhouette(vectors, labels);
    expect(score).toBeLessThan(0.5);
  });
});

// ---------------------------------------------------------------------------
// suggestK
// ---------------------------------------------------------------------------

describe("suggestK", () => {
  it("returns 2 for very small datasets", () => {
    expect(suggestK([[1, 2]])).toBeLessThanOrEqual(2);
    expect(suggestK([[1], [2], [3]])).toBe(2);
  });

  it("returns a value between 2 and min(10, sqrt(n))", () => {
    const vectors = Array.from({ length: 100 }, (_, i) => [i, i * 2]);
    const k = suggestK(vectors);
    expect(k).toBeGreaterThanOrEqual(2);
    expect(k).toBeLessThanOrEqual(10);
  });
});

// ---------------------------------------------------------------------------
// selectOptimalK (BIC)
// ---------------------------------------------------------------------------

describe("selectOptimalK", () => {
  it("returns optimalK and bicScores", () => {
    const vectors = Array.from({ length: 30 }, (_, i) => [
      i < 15 ? i : i + 50,
      i < 15 ? i * 2 : i * 2 + 50,
    ]);
    const result = selectOptimalK(vectors, 8);
    expect(result.optimalK).toBeGreaterThanOrEqual(2);
    expect(result.bicScores.length).toBeGreaterThan(0);
    expect(result.bicScores[0]).toHaveProperty("k");
    expect(result.bicScores[0]).toHaveProperty("bic");
  });

  it("returns K=2 for very small datasets", () => {
    const result = selectOptimalK([[1], [2], [3]], 5);
    expect(result.optimalK).toBe(2);
  });

  it("BIC scores are finite numbers", () => {
    const vectors = Array.from({ length: 20 }, (_, i) => [i, i]);
    const result = selectOptimalK(vectors, 6);
    for (const entry of result.bicScores) {
      expect(Number.isFinite(entry.bic)).toBe(true);
    }
  });

  it("respects kMax upper bound", () => {
    const vectors = Array.from({ length: 50 }, (_, i) => [i, i]);
    const result = selectOptimalK(vectors, 4);
    // Should only test K=2,3,4
    const testedKs = result.bicScores.map((s) => s.k);
    expect(Math.max(...testedKs)).toBeLessThanOrEqual(4);
  });
});
