/**
 * Screen Wake Lock API 래퍼 (스마트폰 화면 꺼짐/자동 잠금 방지)
 */
export class ScreenWakeLockManager {
  private sentinel: WakeLockSentinel | null = null;
  private active = false;
  private onStatusChange?: (locked: boolean) => void;

  constructor(onStatusChange?: (locked: boolean) => void) {
    this.onStatusChange = onStatusChange;
  }

  private handleVisibilityChange = async () => {
    if (document.visibilityState === 'visible' && this.active) {
      await this.request();
    }
  };

  public async enable(): Promise<boolean> {
    this.active = true;
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
    return this.request();
  }

  public async request(): Promise<boolean> {
    if (typeof navigator === 'undefined' || !('wakeLock' in navigator)) {
      this.onStatusChange?.(false);
      return false;
    }

    try {
      if (this.sentinel && !this.sentinel.released) {
        this.onStatusChange?.(true);
        return true;
      }

      this.sentinel = await navigator.wakeLock.request('screen');
      this.sentinel.addEventListener('release', () => {
        this.onStatusChange?.(false);
      });
      this.onStatusChange?.(true);
      return true;
    } catch {
      this.onStatusChange?.(false);
      return false;
    }
  }

  public async disable(): Promise<void> {
    this.active = false;
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    if (this.sentinel) {
      try {
        await this.sentinel.release();
      } catch {
        // ignore
      }
      this.sentinel = null;
    }
    this.onStatusChange?.(false);
  }
}
