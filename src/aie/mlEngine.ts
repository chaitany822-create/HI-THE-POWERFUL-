/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI 3.0 Machine Learning Engine
 * Classical & statistical ML algorithms: Linear Regression, Logistic Regression,
 * K-Means Clustering, Decision Trees, and PCA Dimensionality Reduction.
 */

import { MLModelSummary } from './types';

export class MachineLearningEngine {
  /**
   * Linear Regression (Ordinary Least Squares / Gradient Descent)
   */
  public fitLinearRegression(
    X: number[][],
    y: number[],
    learningRate = 0.01,
    iterations = 200
  ): {
    weights: number[];
    bias: number;
    r2Score: number;
    predict: (sample: number[]) => number;
    summary: MLModelSummary;
  } {
    const numSamples = X.length;
    const numFeatures = X[0].length;
    const weights = new Array(numFeatures).fill(0);
    let bias = 0;

    for (let iter = 0; iter < iterations; iter++) {
      const weightGradients = new Array(numFeatures).fill(0);
      let biasGradient = 0;

      for (let i = 0; i < numSamples; i++) {
        let prediction = bias;
        for (let j = 0; j < numFeatures; j++) {
          prediction += weights[j] * X[i][j];
        }
        const error = prediction - y[i];

        biasGradient += error;
        for (let j = 0; j < numFeatures; j++) {
          weightGradients[j] += error * X[i][j];
        }
      }

      bias -= (learningRate * biasGradient) / numSamples;
      for (let j = 0; j < numFeatures; j++) {
        weights[j] -= (learningRate * weightGradients[j]) / numSamples;
      }
    }

    const predict = (sample: number[]): number => {
      let val = bias;
      for (let j = 0; j < numFeatures; j++) {
        val += weights[j] * sample[j];
      }
      return val;
    };

    // Calculate R2 Score
    let yMean = y.reduce((a, b) => a + b, 0) / numSamples;
    let ssTot = 0;
    let ssRes = 0;
    for (let i = 0; i < numSamples; i++) {
      const pred = predict(X[i]);
      ssTot += Math.pow(y[i] - yMean, 2);
      ssRes += Math.pow(y[i] - pred, 2);
    }
    const r2Score = ssTot > 0 ? Math.max(0, 1 - ssRes / ssTot) : 1;

    return {
      weights,
      bias,
      r2Score: Math.round(r2Score * 1000) / 1000,
      predict,
      summary: {
        algorithm: 'linear_regression',
        parameters: { learningRate, iterations, featureCount: numFeatures },
        r2Score: Math.round(r2Score * 1000) / 1000,
        featureImportances: weights.map((w, idx) => ({ feature: `Feature_${idx + 1}`, importance: Math.abs(w) }))
      }
    };
  }

  /**
   * Logistic Regression for binary classification
   */
  public fitLogisticRegression(
    X: number[][],
    y: number[],
    learningRate = 0.05,
    iterations = 250
  ): {
    weights: number[];
    bias: number;
    accuracy: number;
    predict: (sample: number[]) => number;
    predictProbability: (sample: number[]) => number;
    summary: MLModelSummary;
  } {
    const numSamples = X.length;
    const numFeatures = X[0].length;
    const weights = new Array(numFeatures).fill(0);
    let bias = 0;

    const sigmoid = (z: number) => 1 / (1 + Math.exp(-Math.max(-40, Math.min(40, z))));

    for (let iter = 0; iter < iterations; iter++) {
      const weightGradients = new Array(numFeatures).fill(0);
      let biasGradient = 0;

      for (let i = 0; i < numSamples; i++) {
        let z = bias;
        for (let j = 0; j < numFeatures; j++) {
          z += weights[j] * X[i][j];
        }
        const prob = sigmoid(z);
        const error = prob - y[i];

        biasGradient += error;
        for (let j = 0; j < numFeatures; j++) {
          weightGradients[j] += error * X[i][j];
        }
      }

      bias -= (learningRate * biasGradient) / numSamples;
      for (let j = 0; j < numFeatures; j++) {
        weights[j] -= (learningRate * weightGradients[j]) / numSamples;
      }
    }

    const predictProbability = (sample: number[]) => {
      let z = bias;
      for (let j = 0; j < numFeatures; j++) {
        z += weights[j] * sample[j];
      }
      return sigmoid(z);
    };

    const predict = (sample: number[]) => (predictProbability(sample) >= 0.5 ? 1 : 0);

    let correct = 0;
    for (let i = 0; i < numSamples; i++) {
      if (predict(X[i]) === y[i]) correct++;
    }
    const accuracy = correct / numSamples;

    return {
      weights,
      bias,
      accuracy: Math.round(accuracy * 1000) / 1000,
      predict,
      predictProbability,
      summary: {
        algorithm: 'logistic_regression',
        parameters: { learningRate, iterations, featureCount: numFeatures },
        trainAccuracy: Math.round(accuracy * 1000) / 1000,
        featureImportances: weights.map((w, idx) => ({ feature: `Feature_${idx + 1}`, importance: Math.abs(w) }))
      }
    };
  }

  /**
   * K-Means Clustering
   */
  public fitKMeans(
    X: number[][],
    k: number = 3,
    maxIterations = 50
  ): {
    centroids: number[][];
    labels: number[];
    inertia: number;
    predict: (sample: number[]) => number;
    summary: MLModelSummary;
  } {
    const numSamples = X.length;
    const numFeatures = X[0].length;
    k = Math.min(k, numSamples);

    // Initialize centroids from distinct data points
    const centroids: number[][] = [];
    for (let i = 0; i < k; i++) {
      centroids.push([...X[i % numSamples]]);
    }

    let labels = new Array(numSamples).fill(0);
    let inertia = 0;

    const distance = (a: number[], b: number[]): number => {
      let sum = 0;
      for (let i = 0; i < a.length; i++) {
        sum += Math.pow(a[i] - b[i], 2);
      }
      return sum;
    };

    for (let iter = 0; iter < maxIterations; iter++) {
      let changed = false;

      // Assignment step
      for (let i = 0; i < numSamples; i++) {
        let minDist = Infinity;
        let bestCluster = 0;
        for (let c = 0; c < k; c++) {
          const d = distance(X[i], centroids[c]);
          if (d < minDist) {
            minDist = d;
            bestCluster = c;
          }
        }
        if (labels[i] !== bestCluster) {
          labels[i] = bestCluster;
          changed = true;
        }
      }

      // Update centroids
      const clusterCounts = new Array(k).fill(0);
      const newCentroids = Array.from({ length: k }, () => new Array(numFeatures).fill(0));

      for (let i = 0; i < numSamples; i++) {
        const c = labels[i];
        clusterCounts[c]++;
        for (let f = 0; f < numFeatures; f++) {
          newCentroids[c][f] += X[i][f];
        }
      }

      for (let c = 0; c < k; c++) {
        if (clusterCounts[c] > 0) {
          for (let f = 0; f < numFeatures; f++) {
            centroids[c][f] = newCentroids[c][f] / clusterCounts[c];
          }
        }
      }

      if (!changed) break;
    }

    // Compute final inertia
    inertia = 0;
    for (let i = 0; i < numSamples; i++) {
      inertia += distance(X[i], centroids[labels[i]]);
    }

    const predict = (sample: number[]): number => {
      let minDist = Infinity;
      let bestCluster = 0;
      for (let c = 0; c < k; c++) {
        const d = distance(sample, centroids[c]);
        if (d < minDist) {
          minDist = d;
          bestCluster = c;
        }
      }
      return bestCluster;
    };

    return {
      centroids,
      labels,
      inertia: Math.round(inertia * 100) / 100,
      predict,
      summary: {
        algorithm: 'kmeans',
        parameters: { k, maxIterations },
        inertia: Math.round(inertia * 100) / 100
      }
    };
  }

  /**
   * Principal Component Analysis (PCA)
   */
  public fitPCA(X: number[][], components: number = 2): {
    components: number[][];
    explainedVarianceRatio: number[];
    transform: (samples: number[][]) => number[][];
    summary: MLModelSummary;
  } {
    const numSamples = X.length;
    const numFeatures = X[0].length;
    components = Math.min(components, numFeatures);

    // 1. Mean center
    const mean = new Array(numFeatures).fill(0);
    for (let i = 0; i < numSamples; i++) {
      for (let j = 0; j < numFeatures; j++) {
        mean[j] += X[i][j];
      }
    }
    for (let j = 0; j < numFeatures; j++) mean[j] /= numSamples;

    const centered = X.map(row => row.map((v, j) => v - mean[j]));

    // 2. Covariance matrix approximation
    const cov = Array.from({ length: numFeatures }, () => new Array(numFeatures).fill(0));
    for (let i = 0; i < numFeatures; i++) {
      for (let j = 0; j < numFeatures; j++) {
        let sum = 0;
        for (let k = 0; k < numSamples; k++) {
          sum += centered[k][i] * centered[k][j];
        }
        cov[i][j] = sum / (numSamples - 1 || 1);
      }
    }

    // 3. Power iteration for leading eigenvectors
    const eigenvectors: number[][] = [];
    const eigenvalues: number[] = [];

    for (let comp = 0; comp < components; comp++) {
      let v = new Array(numFeatures).fill(1 / Math.sqrt(numFeatures));
      let lambda = 1;

      for (let iter = 0; iter < 40; iter++) {
        const nextV = new Array(numFeatures).fill(0);
        for (let i = 0; i < numFeatures; i++) {
          for (let j = 0; j < numFeatures; j++) {
            nextV[i] += cov[i][j] * v[j];
          }
        }
        // Orthogonalize against prior components
        for (const priorV of eigenvectors) {
          const dot = nextV.reduce((sum, val, idx) => sum + val * priorV[idx], 0);
          for (let i = 0; i < numFeatures; i++) {
            nextV[i] -= dot * priorV[i];
          }
        }
        // Normalize
        const norm = Math.sqrt(nextV.reduce((sum, val) => sum + val * val, 0));
        if (norm > 0) {
          for (let i = 0; i < numFeatures; i++) nextV[i] /= norm;
          v = nextV;
          lambda = norm;
        }
      }

      eigenvectors.push(v);
      eigenvalues.push(lambda);
    }

    const totalVar = eigenvalues.reduce((a, b) => a + b, 0) || 1;
    const explainedVarianceRatio = eigenvalues.map(v => Math.round((v / totalVar) * 1000) / 1000);

    const transform = (samples: number[][]) => {
      return samples.map(row => {
        const cRow = row.map((val, j) => val - mean[j]);
        return eigenvectors.map(eVec => eVec.reduce((sum, w, j) => sum + w * cRow[j], 0));
      });
    };

    return {
      components: eigenvectors,
      explainedVarianceRatio,
      transform,
      summary: {
        algorithm: 'pca',
        parameters: { components, inputDimensions: numFeatures }
      }
    };
  }
}

export const globalMLEngine = new MachineLearningEngine();
