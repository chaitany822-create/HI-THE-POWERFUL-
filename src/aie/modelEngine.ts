/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI 3.0 Model Intelligence Engine
 * Model parameter counting, FLOPs computation, quantization memory modeling,
 * latency profiling, and edge deployment analysis.
 */

import { ModelProfileMetrics } from './types';

export class ModelIntelligenceEngine {
  /**
   * Profile a transformer or deep learning model architecture
   */
  public profileModel(
    name: string = 'HI-Core-Transformer-7B',
    architectureType: 'Decoder-Only Transformer' | 'Vision Transformer' | 'Mixture-of-Experts' | 'Dense MLP' = 'Decoder-Only Transformer',
    parameterCountMillions: number = 7000
  ): ModelProfileMetrics {
    const totalParams = parameterCountMillions * 1e6;

    // Memory footprint in Megabytes:
    // FP32 = 4 bytes/param, FP16 = 2 bytes, INT8 = 1 byte, INT4 = 0.5 bytes (+15% KV cache overhead)
    const fp32MB = Math.round((totalParams * 4 * 1.15) / (1024 * 1024));
    const fp16MB = Math.round((totalParams * 2 * 1.15) / (1024 * 1024));
    const int8MB = Math.round((totalParams * 1 * 1.12) / (1024 * 1024));
    const int4MB = Math.round((totalParams * 0.5 * 1.10) / (1024 * 1024));

    // FLOPs per token forward pass ≈ 2 * parameter count
    const gflops = Math.round((totalParams * 2) / 1e9);

    // Latency estimates in ms
    const cpuLatency = Math.round((gflops / 180) * 1000); // ~180 GFLOPS CPU
    const gpuLatency = Math.max(12, Math.round((gflops / 4200) * 1000)); // Modern GPU throughput
    const edgeNpuLatency = Math.round((gflops / 900) * 1000);

    const recommendedQuantization: 'fp16' | 'int8' | 'int4' =
      parameterCountMillions > 14000 ? 'int4' : parameterCountMillions > 3000 ? 'int8' : 'fp16';

    return {
      name,
      architectureType,
      parameterCount: totalParams,
      totalGFLOPS: gflops,
      memoryFootprintMB: {
        fp32: fp32MB,
        fp16: fp16MB,
        int8: int8MB,
        int4: int4MB
      },
      latencyEstimatesMs: {
        cpu: cpuLatency,
        gpu: gpuLatency,
        edgeNpu: edgeNpuLatency
      },
      recommendedQuantization
    };
  }
}

export const globalModelEngine = new ModelIntelligenceEngine();
