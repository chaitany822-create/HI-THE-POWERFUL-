/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI 3.0 Persistent Search Alerts Store (Server-Side)
 */

import fs from 'fs';
import path from 'path';
import { DocumentType, SearchAlertRecord } from '../engine/types';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const ALERTS_FILE = path.join(DATA_DIR, 'search_alerts.json');

export class SearchAlertsStore {
  private alerts: SearchAlertRecord[] = [];
  private loaded = false;

  private ensureLoaded(): void {
    if (this.loaded) return;
    this.loaded = true;
    try {
      if (fs.existsSync(ALERTS_FILE)) {
        const raw = fs.readFileSync(ALERTS_FILE, 'utf-8');
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          this.alerts = parsed;
        }
      }
    } catch {
      this.alerts = [];
    }
  }

  private persist(): void {
    try {
      fs.mkdirSync(DATA_DIR, { recursive: true });
      fs.writeFileSync(ALERTS_FILE, JSON.stringify(this.alerts, null, 2), 'utf-8');
    } catch {
      // Non-fatal if filesystem is read-only
    }
  }

  public listAlerts(): SearchAlertRecord[] {
    this.ensureLoaded();
    return [...this.alerts].sort((a, b) => b.createdAt - a.createdAt);
  }

  public createAlert(params: {
    query: string;
    category?: DocumentType | 'all';
    frequency?: 'hourly' | 'daily' | 'weekly';
    lastHitCount?: number;
    latestTopTitle?: string;
    latestTopUrl?: string;
  }): SearchAlertRecord {
    this.ensureLoaded();
    const now = Date.now();
    const alert: SearchAlertRecord = {
      id: `alert_${now.toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      query: params.query.trim(),
      category: params.category || 'all',
      frequency: params.frequency || 'daily',
      createdAt: now,
      lastCheckedAt: now,
      lastHitCount: params.lastHitCount || 0,
      latestTopTitle: params.latestTopTitle,
      latestTopUrl: params.latestTopUrl
    };
    this.alerts.unshift(alert);
    this.alerts = this.alerts.slice(0, 50);
    this.persist();
    return alert;
  }

  public updateAlertCheck(
    id: string,
    update: { lastHitCount: number; latestTopTitle?: string; latestTopUrl?: string }
  ): SearchAlertRecord | null {
    this.ensureLoaded();
    const idx = this.alerts.findIndex((a) => a.id === id);
    if (idx === -1) return null;
    this.alerts[idx] = {
      ...this.alerts[idx],
      lastCheckedAt: Date.now(),
      lastHitCount: update.lastHitCount,
      latestTopTitle: update.latestTopTitle ?? this.alerts[idx].latestTopTitle,
      latestTopUrl: update.latestTopUrl ?? this.alerts[idx].latestTopUrl
    };
    this.persist();
    return this.alerts[idx];
  }

  public deleteAlert(id: string): boolean {
    this.ensureLoaded();
    const prevLen = this.alerts.length;
    this.alerts = this.alerts.filter((a) => a.id !== id);
    if (this.alerts.length !== prevLen) {
      this.persist();
      return true;
    }
    return false;
  }
}

export const globalAlertsStore = new SearchAlertsStore();
