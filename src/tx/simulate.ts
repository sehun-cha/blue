import { Transaction } from '@mysten/sui/transactions';
import { SuiClient } from '@mysten/sui/client';
import {
  SimulationResult,
  GasAnalysisResult,
  TransactionErrorCode,
  TransactionError,
} from './types';

const MIN_GAS_BUDGET = 1000000;
/**
 * Simulates a transaction to estimate gas costs without executing it
 *
 * @param client - The Sui client to use for simulation
 * @param tx - The transaction to simulate
 * @returns A simulation result with estimated gas costs
 */
export async function simulateTransaction(
  client: SuiClient,
  tx: Transaction,
): Promise<SimulationResult> {
  try {
    // Build the transaction
    const builtTx = await tx.build({ client });

    // Simulate the transaction
    // Note: 'devInspectTransaction' or 'dryRunTransactionBlock' might be used in different SDK versions
    // Check which API is available on the client
    const simulationResponse = await client.dryRunTransactionBlock({
      transactionBlock: builtTx,
    });

    // We may receive multiple results if the transaction could be executed in different ways
    // For simplicity, we'll take the first result
    const result = Array.isArray(simulationResponse) ? simulationResponse[0] : simulationResponse;

    // Check if simulation was successful
    const success = result.effects?.status?.status === 'success';
    // Extract gas costs
    const gasCost = result.effects?.gasUsed;

    return {
      success,
      estimatedGasCost: gasCost
        ? {
            computationCost: gasCost.computationCost,
            storageCost: gasCost.storageCost,
            storageRebate: gasCost.storageRebate,
            nonRefundableStorageFee: gasCost.nonRefundableStorageFee,
          }
        : undefined,
      errors: success
        ? []
        : [
            {
              code: TransactionErrorCode.SIMULATION_FAILURE,
              message: result.effects?.status?.error || 'Unknown simulation error',
            },
          ],
    };
  } catch (error) {
    return {
      success: false,
      errors: [
        {
          code: TransactionErrorCode.SIMULATION_FAILURE,
          message: (error as Error).message,
        },
      ],
    };
  }
}

/**
 * Analyzes gas costs and provides a more user-friendly result
 * with recommendations
 *
 * @param simulationResult - The result from simulateTransaction
 * @returns Gas analysis with total cost and recommendations
 */
export function analyzeGasCosts(simulationResult: SimulationResult): GasAnalysisResult {
  if (!simulationResult.success || !simulationResult.estimatedGasCost) {
    return {
      computation: 0,
      storage: 0,
      rebate: 0,
      total: 0,
      recommendations: [
        {
          message: 'Failed to estimate gas costs',
          action: 'Check transaction validity or try with a higher gas budget',
        },
      ],
    };
  }

  const gasCost = simulationResult.estimatedGasCost;

  // Convert string values to numbers
  const computation = Number(gasCost.computationCost);
  const storage = Number(gasCost.storageCost);
  const rebate = Number(gasCost.storageRebate);

  // Calculate total cost (computation + storage - rebate)
  let total = computation + storage - rebate;

  console.log('   - estmatied computation: ' + computation);
  console.log('   - estmatied storage: ' + storage);
  console.log('   - estmatied rebate: ' + rebate);
  console.log('   - estmatied total (computation + storage - rebate): ' + total);

  if (total < MIN_GAS_BUDGET) {
    console.log("   ⚠️ 'total' is less than MIN_GAS_BUDGET, setting 'total' to MIN_GAS_BUDGET");
    total = MIN_GAS_BUDGET;
  }
  // Generate recommendations
  const recommendations = [];

  // Add a buffer for safety (e.g., 20%)
  const recommendedGasBudget = Math.ceil(total * 1.2);

  console.log('   - recommended Gas Budget (total + 20%): ' + recommendedGasBudget);
  console.log('');

  recommendations.push({
    message: `Estimated gas: ${total} MIST`,
    action: `Set gas budget to at least ${recommendedGasBudget} MIST`,
  });

  // Add more specific recommendations based on the cost breakdown
  if (storage > computation * 2) {
    recommendations.push({
      message: 'Storage costs are significantly higher than computation',
      action: 'Consider optimizing storage usage in your transaction',
    });
  }

  return {
    computation,
    storage,
    rebate,
    total,
    recommendations,
  };
}

/**
 * One-step function to estimate gas budget for a transaction
 *
 * @param client - The Sui client
 * @param tx - The transaction to analyze
 * @returns Recommended gas budget with analysis
 */
export async function estimateGasBudget(client: SuiClient, tx: Transaction): Promise<number> {
  const simulation = await simulateTransaction(client, tx);
  if (!simulation.success) {
    throw new Error(`Simulation failed: ${simulation.errors?.[0]?.message}`);
  }
  const analysis = analyzeGasCosts(simulation);

  // Return recommended gas budget (total + 20% buffer)
  // If simulation failed, return a default high value
  return analysis.total > MIN_GAS_BUDGET ? Math.ceil(analysis.total * 1.2) : MIN_GAS_BUDGET * 1.2; // Default fallback value
}
