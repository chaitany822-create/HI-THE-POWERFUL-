/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI Universal Neural Intelligence Ecosystem — Offline-First Operation Mode Manager (Part 12)
 *
 * Pure isomorphic state guard (Node.js server + Vite safe):
 *   - ONLINE_ACQUISITION: External downloads, discovery, and live web connectors permitted.
 *   - OFFLINE_INTELLIGENCE: Strictly local operation; physically blocks outbound requests.
 *
 * Server storage persistence adapter is bound by `vaultStorage.ts` on startup to save to
 * HI/SYSTEM/offline_mode.json without leaking node:fs into client bundles.
 */

export type HIOperationMode = 'ONLINE_ACQUISITION' | 'OFFLINE_INTELLIGENCE';

export interface OfflineModeState {
  mode: HIOperationMode;
  updatedAt: string;
  reason: string;
  blockedAttemptCount: number;
  recentBlockedAttempts: Array<{
    timestamp: string;
    operation: string;
    target?: string;
  }>;
}

export interface OfflineStatePersistenceAdapter {
  load: () => OfflineModeState | null;
  save: (state: OfflineModeState) => void;
}

export class OfflineModeBlockedError extends Error {
  public readonly code = 'OFFLINE_MODE_NETWORK_BLOCKED';
  public readonly statusCode = 423;
  public readonly operation: string;

  constructor(operation: string, target?: string) {
    super(
      `Outbound network call blocked in OFFLINE_INTELLIGENCE mode (operation: ${operation}${target ? `, target: ${target}` : ''}). Switch to ONLINE_ACQUISITION to enable external access.`
    );
    this.name = 'OfflineModeBlockedError';
    this.operation = operation;
  }
}

class OfflineModeManager {
  private adapter: OfflineStatePersistenceAdapter | null = null;
  private state: OfflineModeState = {
    mode: 'ONLINE_ACQUISITION',
    updatedAt: new Date().toISOString(),
    reason: 'Default initialization in acquisition-capable workspace',
    blockedAttemptCount: 0,
    recentBlockedAttempts: []
  };

  public bindPersistenceAdapter(adapter: OfflineStatePersistenceAdapter): void {
    this.adapter = adapter;
    const loaded = adapter.load();
    if (loaded && (loaded.mode === 'ONLINE_ACQUISITION' || loaded.mode === 'OFFLINE_INTELLIGENCE')) {
      this.state = {
        mode: loaded.mode,
        updatedAt: loaded.updatedAt || new Date().toISOString(),
        reason: loaded.reason || 'Loaded persisted mode state',
        blockedAttemptCount: Number(loaded.blockedAttemptCount || 0),
        recentBlockedAttempts: Array.isArray(loaded.recentBlockedAttempts)
          ? loaded.recentBlockedAttempts.slice(0, 30)
          : []
      };
    } else {
      adapter.save(this.state);
    }
  }

  private persist(): void {
    try {
      this.adapter?.save(this.state);
    } catch {}
  }

  public getState(): OfflineModeState {
    return {
      ...this.state,
      recentBlockedAttempts: [...this.state.recentBlockedAttempts]
    };
  }

  public getMode(): HIOperationMode {
    return this.state.mode;
  }

  public isOffline(): boolean {
    return this.state.mode === 'OFFLINE_INTELLIGENCE';
  }

  public setMode(mode: HIOperationMode, reason?: string): OfflineModeState {
    this.state.mode = mode;
    this.state.updatedAt = new Date().toISOString();
    this.state.reason =
      reason ||
      (mode === 'OFFLINE_INTELLIGENCE'
        ? 'Offline Intelligence mode activated: all outbound HTTP fetches disabled.'
        : 'Online Acquisition mode activated: authorized discovery & connectors enabled.');
    this.persist();
    return this.getState();
  }

  public assertOnlineAllowed(operation: string, target?: string): void {
    if (this.state.mode === 'OFFLINE_INTELLIGENCE') {
      this.state.blockedAttemptCount++;
      this.state.recentBlockedAttempts.unshift({
        timestamp: new Date().toISOString(),
        operation,
        target
      });
      if (this.state.recentBlockedAttempts.length > 30) {
        this.state.recentBlockedAttempts = this.state.recentBlockedAttempts.slice(0, 30);
      }
      this.persist();
      throw new OfflineModeBlockedError(operation, target);
    }
  }
}

export const globalOfflineMode = new OfflineModeManager();
