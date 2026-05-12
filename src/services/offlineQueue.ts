import localforage from "localforage";
import { getAccessToken } from "./apiClient";
import type { AnalysisResult } from "../types";

interface QueueItem {
  id: string;
  type: "analysis" | "profile";
  data: AnalysisResult | Record<string, unknown>;
  timestamp: number;
  retries: number;
}

const OFFLINE_QUEUE_KEY = "inci-offline-queue";
const MAX_RETRIES = 3;

class OfflineQueue {
  private queue: QueueItem[] = [];
  private isProcessing = false;

  async init() {
    try {
      const stored = await localforage.getItem<QueueItem[]>(OFFLINE_QUEUE_KEY);
      this.queue = stored || [];
    } catch (error) {
      console.error("Failed to initialize offline queue:", error);
      this.queue = [];
    }
  }

  async addItem(type: "analysis" | "profile", data: AnalysisResult | Record<string, unknown>): Promise<void> {
    const item: QueueItem = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
      type,
      data,
      timestamp: Date.now(),
      retries: 0,
    };

    this.queue.push(item);
    await this.saveQueue();
  }

  async saveQueue(): Promise<void> {
    try {
      await localforage.setItem(OFFLINE_QUEUE_KEY, this.queue);
    } catch (error) {
      console.error("Failed to save offline queue:", error);
    }
  }

  async processQueue(): Promise<void> {
    if (this.isProcessing || this.queue.length === 0) {
      return;
    }

    this.isProcessing = true;

    while (this.queue.length > 0) {
      const item = this.queue[0];

      try {
        const success = await this.processItem(item);

        if (success) {
          this.queue.shift();
          await this.saveQueue();
        } else {
          item.retries++;

          if (item.retries >= MAX_RETRIES) {
            console.error(
              `Max retries reached for item ${item.id}, removing from queue`,
            );
            this.queue.shift();
            await this.saveQueue();
          } else {
            // Move to end of queue to try other items first
            this.queue.shift();
            this.queue.push(item);
            await this.saveQueue();
            break; // Wait before retrying
          }
        }
      } catch (error) {
        console.error(`Error processing queue item ${item.id}:`, error);
        item.retries++;

        if (item.retries >= MAX_RETRIES) {
          this.queue.shift();
          await this.saveQueue();
        } else {
          this.queue.shift();
          this.queue.push(item);
          await this.saveQueue();
          break;
        }
      }
    }

    this.isProcessing = false;
  }

  private async processItem(item: QueueItem): Promise<boolean> {
    const token = getAccessToken();
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    };

    try {
      if (item.type === "analysis") {
        const response = await fetch("/api/v1/users/history", {
          method: "POST",
          headers,
          credentials: "include",
          body: JSON.stringify({
            analysis_id: item.type === "analysis" ? parseInt((item.data as AnalysisResult).id, 10) || null : null,
            analysis_data: item.data,
          }),
        });
        return response.ok;
      } else if (item.type === "profile") {
        const response = await fetch("/api/v1/users/me", {
          method: "PUT",
          headers,
          credentials: "include",
          body: JSON.stringify(item.data),
        });
        return response.ok;
      }
      return false;
    } catch (error) {
      return false;
    }
  }

  async clearQueue(): Promise<void> {
    this.queue = [];
    await this.saveQueue();
  }

  getQueueSize(): number {
    return this.queue.length;
  }

  isOnline(): boolean {
    return navigator.onLine;
  }
}

export const offlineQueue = new OfflineQueue();

// Initialize on load
offlineQueue.init();

// Listen for online events
window.addEventListener("online", () => {
  offlineQueue.processQueue();
});

// Listen for online events
window.addEventListener("offline", () => {
  console.log("App is offline, queueing changes");
});
