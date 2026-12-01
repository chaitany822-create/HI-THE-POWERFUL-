/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI 3.0 Deep Learning Engine
 * Multi-layer perceptrons, forward pass, automatic backpropagation,
 * Adam/SGD optimizers, activations, and gradient updates.
 */

import { NeuralLayer, ActivationType, TrainingConfig, TrainingMetricsEpoch } from './types';
import { globalAICore } from './aieCore';

export interface DLNetworkConfig {
  inputDimension: number;
  layers: {
    units: number;
    activation: ActivationType;
    type?: 'dense';
  }[];
}

export class DeepLearningEngine {
  /**
   * Initialize a sequential feedforward neural network
   */
  public createNetwork(config: DLNetworkConfig): NeuralLayer[] {
    const layers: NeuralLayer[] = [];
    let prevDim = config.inputDimension;

    for (let i = 0; i < config.layers.length; i++) {
      const layerCfg = config.layers[i];
      const units = layerCfg.units;

      // He/Xavier pseudo-random weight initialization
      const scale = Math.sqrt(2 / (prevDim + units));
      const weightsData = new Float32Array(prevDim * units);
      for (let w = 0; w < weightsData.length; w++) {
        weightsData[w] = (Math.random() - 0.5) * 2 * scale;
      }

      const biasesData = new Float32Array(units); // zero init biases

      const weights = globalAICore.createTensor([prevDim, units], weightsData);
      const biases = globalAICore.createTensor([1, units], biasesData);

      layers.push({
        name: `dense_${i + 1}`,
        type: 'dense',
        weights,
        biases,
        activation: layerCfg.activation,
        inputShape: [prevDim],
        outputShape: [units]
      });

      prevDim = units;
    }

    return layers;
  }

  /**
   * Forward pass through all layers
   */
  public forward(
    input: Float32Array,
    layers: NeuralLayer[]
  ): {
    activations: Float32Array[];
    preActivations: Float32Array[];
    output: Float32Array;
  } {
    const activations: Float32Array[] = [input];
    const preActivations: Float32Array[] = [];

    let current = input;

    for (const layer of layers) {
      if (!layer.weights || !layer.biases) continue;
      const inDim = layer.inputShape[0];
      const outDim = layer.outputShape[0];
      const z = new Float32Array(outDim);
      const a = new Float32Array(outDim);

      // z = current * W + b
      for (let j = 0; j < outDim; j++) {
        let sum = layer.biases.data[j];
        for (let i = 0; i < inDim; i++) {
          sum += current[i] * layer.weights.data[i * outDim + j];
        }
        z[j] = sum;
        a[j] = globalAICore.activate(sum, layer.activation || 'relu');
      }

      preActivations.push(z);
      activations.push(a);
      current = a;
    }

    return { activations, preActivations, output: current };
  }

  /**
   * Train network on dataset with Adam or SGD optimizer
   */
  public train(
    layers: NeuralLayer[],
    X: number[][],
    y: number[][],
    config: TrainingConfig = {
      epochs: 30,
      batchSize: 8,
      learningRate: 0.01,
      optimizer: 'adam',
      lossFunction: 'mse'
    }
  ): {
    history: TrainingMetricsEpoch[];
    finalLoss: number;
    finalAccuracy: number;
  } {
    const history: TrainingMetricsEpoch[] = [];
    const numSamples = X.length;

    // Adam optimizer momentum buffers
    const mWeights: Float32Array[] = layers.map(l => new Float32Array(l.weights!.data.length));
    const vWeights: Float32Array[] = layers.map(l => new Float32Array(l.weights!.data.length));
    const mBiases: Float32Array[] = layers.map(l => new Float32Array(l.biases!.data.length));
    const vBiases: Float32Array[] = layers.map(l => new Float32Array(l.biases!.data.length));

    const beta1 = 0.9;
    const beta2 = 0.999;
    const epsilon = 1e-8;
    let t = 0;

    for (let epoch = 1; epoch <= config.epochs; epoch++) {
      let epochLoss = 0;
      let correct = 0;

      for (let sIdx = 0; sIdx < numSamples; sIdx++) {
        t++;
        const sampleX = new Float32Array(X[sIdx]);
        const targetY = y[sIdx];

        // 1. Forward Pass
        const { activations, preActivations, output } = this.forward(sampleX, layers);

        // 2. Compute Loss & Output Gradient
        let sampleLoss = 0;
        const outputGradients = new Float32Array(output.length);

        for (let k = 0; k < output.length; k++) {
          const err = output[k] - targetY[k];
          sampleLoss += 0.5 * Math.pow(err, 2);
          const actDeriv = globalAICore.activateDerivative(output[k], layers[layers.length - 1].activation || 'relu');
          outputGradients[k] = err * actDeriv;
        }
        epochLoss += sampleLoss;

        // Check classification correctness
        let predClass = 0;
        let maxVal = -Infinity;
        for (let k = 0; k < output.length; k++) {
          if (output[k] > maxVal) {
            maxVal = output[k];
            predClass = k;
          }
        }
        let targetClass = 0;
        let maxTarget = -Infinity;
        for (let k = 0; k < targetY.length; k++) {
          if (targetY[k] > maxTarget) {
            maxTarget = targetY[k];
            targetClass = k;
          }
        }
        if (predClass === targetClass) correct++;

        // 3. Backward Pass (Backpropagation)
        let currentGrad = outputGradients;

        for (let l = layers.length - 1; l >= 0; l--) {
          const layer = layers[l];
          const inDim = layer.inputShape[0];
          const outDim = layer.outputShape[0];
          const layerInput = activations[l];
          const prevGrad = new Float32Array(inDim);

          // Weight & Bias Gradients
          for (let j = 0; j < outDim; j++) {
            const g = currentGrad[j];
            // Bias update
            if (config.optimizer === 'adam') {
              mBiases[l][j] = beta1 * mBiases[l][j] + (1 - beta1) * g;
              vBiases[l][j] = beta2 * vBiases[l][j] + (1 - beta2) * g * g;
              const mHat = mBiases[l][j] / (1 - Math.pow(beta1, t));
              const vHat = vBiases[l][j] / (1 - Math.pow(beta2, t));
              layer.biases!.data[j] -= (config.learningRate * mHat) / (Math.sqrt(vHat) + epsilon);
            } else {
              layer.biases!.data[j] -= config.learningRate * g;
            }

            // Weight updates & propagate to prevGrad
            for (let i = 0; i < inDim; i++) {
              const wIdx = i * outDim + j;
              const weightGrad = g * layerInput[i];
              prevGrad[i] += g * layer.weights!.data[wIdx];

              if (config.optimizer === 'adam') {
                mWeights[l][wIdx] = beta1 * mWeights[l][wIdx] + (1 - beta1) * weightGrad;
                vWeights[l][wIdx] = beta2 * vWeights[l][wIdx] + (1 - beta2) * weightGrad * weightGrad;
                const mHat = mWeights[l][wIdx] / (1 - Math.pow(beta1, t));
                const vHat = vWeights[l][wIdx] / (1 - Math.pow(beta2, t));
                layer.weights!.data[wIdx] -= (config.learningRate * mHat) / (Math.sqrt(vHat) + epsilon);
              } else {
                layer.weights!.data[wIdx] -= config.learningRate * weightGrad;
              }
            }
          }

          // Apply activation derivative for previous layer
          if (l > 0) {
            for (let i = 0; i < inDim; i++) {
              const actDeriv = globalAICore.activateDerivative(activations[l][i], layers[l - 1].activation || 'relu');
              prevGrad[i] *= actDeriv;
            }
          }
          currentGrad = prevGrad;
        }
      }

      const meanLoss = epochLoss / numSamples;
      const accuracy = correct / numSamples;

      history.push({
        epoch,
        loss: Math.round(meanLoss * 10000) / 10000,
        accuracy: Math.round(accuracy * 1000) / 1000,
        learningRate: config.learningRate
      });
    }

    return {
      history,
      finalLoss: history[history.length - 1].loss,
      finalAccuracy: history[history.length - 1].accuracy
    };
  }
}

export const globalDLEngine = new DeepLearningEngine();
