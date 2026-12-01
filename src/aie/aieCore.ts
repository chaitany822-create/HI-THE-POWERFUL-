/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI 3.0 AI Core Engine
 * Foundational mathematical computing, tensor mathematics, activations, and hardware profiling
 */

import { Tensor, ActivationType } from './types';

export class AICoreEngine {
  /**
   * Create an n-dimensional tensor
   */
  public createTensor(shape: number[], initialValues?: number[] | Float32Array): Tensor {
    const size = shape.reduce((a, b) => a * b, 1);
    const data = initialValues
      ? (initialValues instanceof Float32Array ? initialValues : new Float32Array(initialValues))
      : new Float32Array(size);

    // Compute row-major strides
    const strides = new Array(shape.length);
    let s = 1;
    for (let i = shape.length - 1; i >= 0; i--) {
      strides[i] = s;
      s *= shape[i];
    }

    return { shape, data, strides };
  }

  /**
   * Matrix Multiplication: C = A (M x K) * B (K x N) -> (M x N)
   */
  public matmul(a: Tensor, b: Tensor): Tensor {
    if (a.shape.length !== 2 || b.shape.length !== 2) {
      throw new Error(`Matmul requires 2D tensors, got [${a.shape}] and [${b.shape}]`);
    }
    const [M, K1] = a.shape;
    const [K2, N] = b.shape;
    if (K1 !== K2) {
      throw new Error(`Incompatible inner dimensions for matmul: ${K1} !== ${K2}`);
    }

    const c = this.createTensor([M, N]);
    for (let i = 0; i < M; i++) {
      for (let k = 0; k < K1; k++) {
        const aVal = a.data[i * a.strides[0] + k];
        for (let j = 0; j < N; j++) {
          c.data[i * c.strides[0] + j] += aVal * b.data[k * b.strides[0] + j];
        }
      }
    }
    return c;
  }

  /**
   * Activation function evaluation
   */
  public activate(x: number, type: ActivationType): number {
    switch (type) {
      case 'relu':
        return Math.max(0, x);
      case 'sigmoid':
        return 1 / (1 + Math.exp(-Math.max(-45, Math.min(45, x))));
      case 'tanh':
        return Math.tanh(x);
      case 'gelu':
        // Approximation: 0.5 * x * (1 + tanh(sqrt(2/pi) * (x + 0.044715 * x^3)))
        return 0.5 * x * (1 + Math.tanh(Math.sqrt(2 / Math.PI) * (x + 0.044715 * Math.pow(x, 3))));
      case 'linear':
      default:
        return x;
    }
  }

  /**
   * Derivative of activation function
   */
  public activateDerivative(output: number, type: ActivationType): number {
    switch (type) {
      case 'relu':
        return output > 0 ? 1 : 0;
      case 'sigmoid':
        return output * (1 - output);
      case 'tanh':
        return 1 - output * output;
      case 'gelu':
        // Derivative approximation
        return output > 0 ? 1 : 0.05;
      case 'linear':
      default:
        return 1;
    }
  }

  /**
   * Vector Softmax
   */
  public softmax(vector: Float32Array): Float32Array {
    let max = -Infinity;
    for (let i = 0; i < vector.length; i++) {
      if (vector[i] > max) max = vector[i];
    }
    const result = new Float32Array(vector.length);
    let sum = 0;
    for (let i = 0; i < vector.length; i++) {
      result[i] = Math.exp(vector[i] - max);
      sum += result[i];
    }
    if (sum > 0) {
      for (let i = 0; i < vector.length; i++) {
        result[i] /= sum;
      }
    }
    return result;
  }

  /**
   * Inner (dot) product of equal-length tensors (Frobenius contraction)
   */
  public dot(a: Tensor, b: Tensor): number {
    if (a.data.length !== b.data.length) {
      throw new Error(`Incompatible lengths for dot: ${a.data.length} !== ${b.data.length}`);
    }
    let s = 0;
    for (let i = 0; i < a.data.length; i++) s += a.data[i] * b.data[i];
    return s;
  }

  public frobeniusNorm(t: Tensor): number {
    let sq = 0;
    for (let i = 0; i < t.data.length; i++) sq += t.data[i] * t.data[i];
    return Math.sqrt(sq);
  }

  public outer(a: Tensor, b: Tensor): Tensor {
    const out = this.createTensor([...a.shape, ...b.shape]);
    const bLen = b.data.length;
    for (let i = 0; i < a.data.length; i++) {
      const av = a.data[i];
      const off = i * bLen;
      for (let j = 0; j < bLen; j++) {
        out.data[off + j] = av * b.data[j];
      }
    }
    return out;
  }

  public hadamard(a: Tensor, b: Tensor): Tensor {
    if (a.shape.join(',') !== b.shape.join(',')) {
      throw new Error(`Hadamard requires identical shapes, got [${a.shape}] vs [${b.shape}]`);
    }
    const out = this.createTensor([...a.shape]);
    for (let i = 0; i < a.data.length; i++) out.data[i] = a.data[i] * b.data[i];
    return out;
  }

  public kronecker(a: Tensor, b: Tensor): Tensor {
    if (a.shape.length !== 2 || b.shape.length !== 2) {
      throw new Error(`Kronecker requires 2D matrices, got [${a.shape}] and [${b.shape}]`);
    }
    const [m, n] = a.shape;
    const [p, q] = b.shape;
    const out = this.createTensor([m * p, n * q]);
    for (let i = 0; i < m; i++) {
      for (let j = 0; j < n; j++) {
        const aij = a.data[i * n + j];
        for (let k = 0; k < p; k++) {
          for (let l = 0; l < q; l++) {
            out.data[(i * p + k) * (n * q) + (j * q + l)] = aij * b.data[k * q + l];
          }
        }
      }
    }
    return out;
  }

  public permute(t: Tensor, axes?: number[]): Tensor {
    const rank = t.shape.length;
    const perm = axes || Array.from({ length: rank }, (_, i) => rank - 1 - i);
    if (perm.length !== rank || new Set(perm).size !== rank) {
      throw new Error(`Invalid permutation axes [${perm}] for rank ${rank}`);
    }
    const newShape = perm.map((ax) => t.shape[ax]);
    const out = this.createTensor(newShape);
    const total = t.data.length;
    const coord = new Array<number>(rank).fill(0);
    for (let flat = 0; flat < total; flat++) {
      let rem = flat;
      for (let d = 0; d < rank; d++) {
        coord[d] = Math.floor(rem / t.strides[d]);
        rem %= t.strides[d];
      }
      let dstFlat = 0;
      for (let d = 0; d < rank; d++) {
        dstFlat += coord[perm[d]] * out.strides[d];
      }
      out.data[dstFlat] = t.data[flat];
    }
    return out;
  }

  public trace(a: Tensor): number {
    if (a.shape.length !== 2 || a.shape[0] !== a.shape[1]) {
      throw new Error(`Trace requires square 2D matrix, got [${a.shape}]`);
    }
    const n = a.shape[0];
    let tr = 0;
    for (let i = 0; i < n; i++) tr += a.data[i * n + i];
    return tr;
  }

  /**
   * General N-D Einstein summation (e.g., "ij,jk->ik", "bij,bjk->bik", "i,j->ij", "ii->", "ij->ji")
   */
  public einsum(equation: string, ...tensors: Tensor[]): Tensor {
    const cleanEq = equation.replace(/\s+/g, '');
    const arrowIdx = cleanEq.indexOf('->');
    const lhs = arrowIdx >= 0 ? cleanEq.slice(0, arrowIdx) : cleanEq;
    const inputsSpec = lhs.split(',');
    if (inputsSpec.length !== tensors.length) {
      throw new Error(`Einsum operand count mismatch: expected ${inputsSpec.length}, got ${tensors.length}`);
    }

    const labelSizes = new Map<string, number>();
    const labelCounts = new Map<string, number>();
    for (let op = 0; op < inputsSpec.length; op++) {
      const spec = inputsSpec[op];
      const tens = tensors[op];
      if (spec.length !== tens.shape.length) {
        throw new Error(`Einsum rank mismatch on operand ${op}: '${spec}' vs [${tens.shape}]`);
      }
      for (let ax = 0; ax < spec.length; ax++) {
        const ch = spec[ax];
        const dim = tens.shape[ax];
        const prev = labelSizes.get(ch);
        if (prev !== undefined && prev !== dim) {
          throw new Error(`Einsum dimension mismatch for index '${ch}': ${prev} vs ${dim}`);
        }
        labelSizes.set(ch, dim);
        labelCounts.set(ch, (labelCounts.get(ch) || 0) + 1);
      }
    }

    const rhs =
      arrowIdx >= 0
        ? cleanEq.slice(arrowIdx + 2)
        : Array.from(labelCounts.entries())
            .filter(([, cnt]) => cnt === 1)
            .map(([ch]) => ch)
            .join('');

    const outShape = rhs.length === 0 ? [1] : Array.from(rhs).map((ch) => labelSizes.get(ch)!);
    const out = this.createTensor(outShape);
    const allLabels = Array.from(labelSizes.keys());
    const dims = allLabels.map((ch) => labelSizes.get(ch)!);
    const idxMap = new Map<string, number>();
    for (let i = 0; i < allLabels.length; i++) idxMap.set(allLabels[i], 0);

    const stepLoop = (depth: number): void => {
      if (depth === allLabels.length) {
        let prod = 1;
        for (let op = 0; op < tensors.length; op++) {
          const tens = tensors[op];
          const spec = inputsSpec[op];
          let flat = 0;
          for (let ax = 0; ax < spec.length; ax++) {
            flat += (idxMap.get(spec[ax]) || 0) * tens.strides[ax];
          }
          prod *= tens.data[flat];
        }
        let outFlat = 0;
        for (let ax = 0; ax < rhs.length; ax++) {
          outFlat += (idxMap.get(rhs[ax]) || 0) * out.strides[ax];
        }
        out.data[outFlat] += prod;
        return;
      }
      const ch = allLabels[depth];
      const limit = dims[depth];
      for (let v = 0; v < limit; v++) {
        idxMap.set(ch, v);
        stepLoop(depth + 1);
      }
    };

    stepLoop(0);
    return rhs.length === 0 ? { shape: [], data: out.data.slice(0, 1), strides: [] } : out;
  }

  /**
   * Cosine Similarity between two 1D vectors
   */
  public cosineSimilarity(a: Float32Array, b: Float32Array): number {
    if (a.length !== b.length || a.length === 0) return 0;
    let dot = 0;
    let normA = 0;
    let normB = 0;
    for (let i = 0; i < a.length; i++) {
      dot += a[i] * b[i];
      normA += a[i] * a[i];
      normB += b[i] * b[i];
    }
    const denom = Math.sqrt(normA) * Math.sqrt(normB);
    return denom > 0 ? dot / denom : 0;
  }

  /**
   * Normalized Symmetric Graph Laplacian L = I - D^{-1/2} A D^{-1/2}
   */
  public graphNormalizedLaplacian(adjacency: number[][]): {
    laplacian: number[][];
    degrees: number[];
    isSymmetric: boolean;
  } {
    const n = adjacency.length;
    if (n === 0 || adjacency.some((r) => r.length !== n)) {
      throw new Error('graphNormalizedLaplacian requires a non-empty square N x N adjacency matrix.');
    }
    const degrees = new Array(n).fill(0);
    let isSymmetric = true;
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        if (Math.abs(adjacency[i][j] - adjacency[j][i]) > 1e-10) isSymmetric = false;
        degrees[i] += adjacency[i][j];
      }
    }
    const invSqrtD = degrees.map((d) => (d > 0 ? 1 / Math.sqrt(d) : 0));
    const laplacian: number[][] = Array.from({ length: n }, () => new Array(n).fill(0));
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        const identity = i === j ? 1 : 0;
        const normAdj = adjacency[i][j] * invSqrtD[i] * invSqrtD[j];
        laplacian[i][j] = Number((identity - normAdj).toFixed(12));
      }
    }
    return { laplacian, degrees, isSymmetric };
  }

  /**
   * Hypergraph Clique-Expanded Normalized Laplacian over Incidence Matrix H (|V| x |E|)
   * Computes unweighted/weighted L_H = I - D_v^{-1/2} H W_e D_e^{-1} H^T D_v^{-1/2}
   */
  public hypergraphLaplacian(incidenceMatrix: number[][], hyperedgeWeights?: number[]): {
    laplacian: number[][];
    vertexDegrees: number[];
    hyperedgeDegrees: number[];
  } {
    const numV = incidenceMatrix.length;
    const numE = numV > 0 ? incidenceMatrix[0].length : 0;
    if (numV === 0 || numE === 0 || incidenceMatrix.some((r) => r.length !== numE)) {
      throw new Error('hypergraphLaplacian requires a valid |V| x |E| incidence matrix.');
    }
    const wE = hyperedgeWeights && hyperedgeWeights.length === numE ? hyperedgeWeights : new Array(numE).fill(1);
    const dE = new Array(numE).fill(0);
    const dV = new Array(numV).fill(0);

    for (let e = 0; e < numE; e++) {
      for (let v = 0; v < numV; v++) {
        dE[e] += incidenceMatrix[v][e];
      }
    }
    for (let v = 0; v < numV; v++) {
      for (let e = 0; e < numE; e++) {
        dV[v] += incidenceMatrix[v][e] * wE[e];
      }
    }

    const laplacian: number[][] = Array.from({ length: numV }, () => new Array(numV).fill(0));
    for (let i = 0; i < numV; i++) {
      for (let j = 0; j < numV; j++) {
        let sum = 0;
        for (let e = 0; e < numE; e++) {
          if (dE[e] > 0) {
            sum += (incidenceMatrix[i][e] * wE[e] * incidenceMatrix[j][e]) / dE[e];
          }
        }
        const denom = dV[i] > 0 && dV[j] > 0 ? Math.sqrt(dV[i] * dV[j]) : 0;
        const normVal = denom > 0 ? sum / denom : 0;
        laplacian[i][j] = Number(((i === j ? 1 : 0) - normVal).toFixed(12));
      }
    }
    return { laplacian, vertexDegrees: dV, hyperedgeDegrees: dE };
  }

  /**
   * Classical Jacobi Eigenvalue & Eigenvector Solver for Real Symmetric Matrices (sorted ascending)
   */
  public jacobiSymmetricEigen(matrix: number[][], maxSweeps = 120): {
    eigenvalues: number[];
    eigenvectors: number[][];
    sweepsUsed: number;
    maxOffDiagonalResidual: number;
  } {
    const n = matrix.length;
    if (n === 0 || matrix.some((r) => r.length !== n)) {
      throw new Error('jacobiSymmetricEigen requires a square N x N symmetric matrix.');
    }
    const A = matrix.map((r) => [...r]);
    const V: number[][] = Array.from({ length: n }, (_, i) =>
      Array.from({ length: n }, (__, j) => (i === j ? 1 : 0))
    );

    let sweepsUsed = 0;
    let maxOff = 0;

    for (let sweep = 0; sweep < maxSweeps; sweep++) {
      sweepsUsed = sweep + 1;
      let p = 0;
      let q = 1;
      maxOff = 0;
      for (let i = 0; i < n; i++) {
        for (let j = i + 1; j < n; j++) {
          const v = Math.abs(A[i][j]);
          if (v > maxOff) {
            maxOff = v;
            p = i;
            q = j;
          }
        }
      }
      if (maxOff < 1e-12 || n < 2) break;

      const app = A[p][p];
      const aqq = A[q][q];
      const apq = A[p][q];
      const tau = (aqq - app) / (2 * apq);
      const t = tau >= 0 ? 1 / (tau + Math.sqrt(1 + tau * tau)) : -1 / (-tau + Math.sqrt(1 + tau * tau));
      const c = 1 / Math.sqrt(1 + t * t);
      const s = t * c;

      A[p][p] = app - t * apq;
      A[q][q] = aqq + t * apq;
      A[p][q] = 0;
      A[q][p] = 0;

      for (let r = 0; r < n; r++) {
        if (r !== p && r !== q) {
          const arp = A[r][p];
          const arq = A[r][q];
          A[r][p] = c * arp - s * arq;
          A[p][r] = A[r][p];
          A[r][q] = s * arp + c * arq;
          A[q][r] = A[r][q];
        }
        const vrp = V[r][p];
        const vrq = V[r][q];
        V[r][p] = c * vrp - s * vrq;
        V[r][q] = s * vrp + c * vrq;
      }
    }

    const pairs = Array.from({ length: n }, (_, idx) => ({
      val: Number(A[idx][idx].toFixed(10)),
      vec: V.map((row) => Number(row[idx].toFixed(10)))
    })).sort((a, b) => a.val - b.val);

    return {
      eigenvalues: pairs.map((p) => p.val),
      eigenvectors: pairs.map((p) => p.vec),
      sweepsUsed,
      maxOffDiagonalResidual: maxOff
    };
  }

  /**
   * Pairwise Cosine Semantic Distance Matrix over Embedding Manifold Rows
   */
  public cosineDistanceMatrix(vectors: number[][]): number[][] {
    const n = vectors.length;
    const mat: number[][] = Array.from({ length: n }, () => new Array(n).fill(0));
    for (let i = 0; i < n; i++) {
      const a = new Float32Array(vectors[i]);
      for (let j = i + 1; j < n; j++) {
        const b = new Float32Array(vectors[j]);
        const d = Number((1 - this.cosineSimilarity(a, b)).toFixed(10));
        mat[i][j] = d;
        mat[j][i] = d;
      }
    }
    return mat;
  }

  /**
   * Riemannian Geodesic Distance on Unit / Radius-R Sphere S^2 (Great-Circle Haversine)
   */
  public sphericalGeodesicDistance(
    lat1Deg: number,
    lon1Deg: number,
    lat2Deg: number,
    lon2Deg: number,
    radiusMeters = 6_371_000
  ): { centralAngleRad: number; geodesicMeters: number } {
    const toRad = (deg: number) => (deg * Math.PI) / 180;
    const phi1 = toRad(lat1Deg);
    const phi2 = toRad(lat2Deg);
    const dPhi = toRad(lat2Deg - lat1Deg);
    const dLam = toRad(lon2Deg - lon1Deg);
    const a =
      Math.sin(dPhi / 2) * Math.sin(dPhi / 2) +
      Math.cos(phi1) * Math.cos(phi2) * Math.sin(dLam / 2) * Math.sin(dLam / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)));
    return {
      centralAngleRad: Number(c.toFixed(10)),
      geodesicMeters: Number((radiusMeters * c).toFixed(4))
    };
  }

  /**
   * Estimate device compute capability profile
   */
  public getDeviceProfile(): {
    concurrency: number;
    platform: string;
    hasWebAssembly: boolean;
    hasSIMD: boolean;
    estimatedTFLOPS: number;
  } {
    const isBrowser = typeof window !== 'undefined';
    const concurrency = isBrowser && navigator.hardwareConcurrency ? navigator.hardwareConcurrency : 4;
    const hasWebAssembly = typeof WebAssembly !== 'undefined';
    return {
      concurrency,
      platform: isBrowser ? navigator.platform : 'Node.js/Server',
      hasWebAssembly,
      hasSIMD: true,
      estimatedTFLOPS: Math.round(concurrency * 0.045 * 100) / 100 // CPU GFLOPS proxy
    };
  }
}

export const globalAICore = new AICoreEngine();
