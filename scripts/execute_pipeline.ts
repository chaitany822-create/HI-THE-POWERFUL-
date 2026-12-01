import { globalHINativeTrainer } from '../src/server/hiNativeTrainingService';
import { globalHIContinuousTrainer } from '../src/server/hiContinuousTrainer';

async function main() {
  console.log('>>> [1/2] Starting 17M Foundational Pre-Training (FPT) + SFT pipeline...');
  const fptReport = await globalHINativeTrainer.runExpanded17MFoundationalPipeline({
    fptSteps: 4,
    sftSteps: 3
  });
  console.log('17M Pipeline finished successfully!');
  console.log('Trainable Params:', fptReport.expandedArchitecture.exactTrainableParams);
  console.log('Duplicate Params:', fptReport.expandedArchitecture.duplicateParameterCount);
  console.log('Active Checkpoint:', fptReport.activeCheckpointId);

  console.log('\n>>> [2/2] Running Continuous Pre-training Cycle to verify continuous learning loop...');
  const cycleResult = await globalHIContinuousTrainer.runContinuousCycles({
    maxCycles: 1,
    stepsPerCycle: 3
  });
  console.log('Continuous Pre-training Cycle finished!');
  console.log('Cycles executed:', cycleResult.cyclesExecutedThisRun);
  console.log('Approved cycles:', cycleResult.state.approvedCyclesCount);
  console.log('Stop reason:', cycleResult.stopReason);
}

main().catch((err) => {
  console.error('Pipeline execution error:', err);
  process.exit(1);
});
