import localforage from "localforage";
import { supabase } from "../lib/supabase";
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

export class OfflineQueue {
  private queue: QueueItem[] = [];
  private isProcessing = false;

  async init() {
    try {
      const stored = await localforage.getItem<QueueItem[]>(OFFLINE_QUEUE_KEY);
      this.queue = stored || [];
    } catch (error) {
      if (import.meta.env.DEV) {
        console.error("Failed to initialize offline queue:", error);
      }
      this.queue = [];
    }
  }

  async addItem(type: "analysis" | "profile", data: AnalysisResult | Record<string, unknown>): Promise<void> {
    const item: QueueItem = {
      id: crypto.randomUUID(),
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
      if (import.meta.env.DEV) {
        console.error("Failed to save offline queue:", error);
      }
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
            if (import.meta.env.DEV) {
              console.error(
                `Max retries reached for item ${item.id}, removing from queue`,
              );
            }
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
        if (import.meta.env.DEV) {
          console.error(`Error processing queue item ${item.id}:`, error);
        }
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
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        return false;
      }

      if (item.type === "analysis") {
        const { error } = await supabase.from("analysis_history").insert({
          analysis_data: item.data,
          user_id: user.id,
        });
        return !error;
      } else if (item.type === "profile") {
        const { data: remoteProfile } = await supabase
          .from("profiles")
          .select("updated_at")
          .eq("id", user.id)
          .maybeSingle();

        const remoteUpdatedAt = remoteProfile?.updated_at ? new Date(remoteProfile.updated_at).getTime() : 0;
        const localUpdatedAt = (item.data as any).updated_at ? new Date((item.data as any).updated_at).getTime() : item.timestamp;

        if (remoteUpdatedAt > localUpdatedAt) {
          if (import.meta.env.DEV) {
            console.log("Remote profile is newer than offline update, skipping sync to avoid overwriting.");
          }
          return true; // Mark as done without overwriting
        }

        const payload = {
          ...(item.data as Record<string, unknown>),
          id: user.id,
          updated_at: new Date().toISOString(),
        };
        const { error } = await supabase
          .from("profiles")
          .upsert(payload);
        return !error;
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

// Listen for online events (guarded against duplicate registrations in HMR)
let __offlineQueueOnlineListenerRegistered = false;
if (typeof window !== "undefined" && !__offlineQueueOnlineListenerRegistered) {
  __offlineQueueOnlineListenerRegistered = true;
  window.addEventListener("online", () => {
    offlineQueue.processQueue();
  });
}
