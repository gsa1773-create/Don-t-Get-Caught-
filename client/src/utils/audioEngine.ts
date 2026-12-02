/**
 * 외부 오디오 링크에 의존하지 않는 100% Web Audio API 기반 신디사이저 & 효과음 엔진
 */
class AudioEngine {
  private ctx: AudioContext | null = null;
  private bgmTimer: number | null = null;
  private bgmStep = 0;
  private isMuted = false;
  private isBgmRunning = false;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public unlock(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      gain.gain.value = 0.0001;
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.02);
    } catch {
      // ignore
    }
  }

  public setMuted(muted: boolean): void {
    this.isMuted = muted;
    if (muted) {
      this.stopTensionBgm();
    }
  }

  public getMuted(): boolean {
    return this.isMuted;
  }

  /**
   * 3, 2, 1 카운트다운 비프음
   */
  public playCountdownBeep(count: number): void {
    if (this.isMuted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    // 3 -> 2 -> 1 올라갈수록 긴장감 있는 피치
    const freqMap: Record<number, number> = { 3: 523.25, 2: 659.25, 1: 783.99 };
    const freq = freqMap[count] || 587.33;

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.96, now + 0.22);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.32, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.28);
  }

  /**
   * 게임 시작 팡파레 / 휘슬 사운드
   */
  public playStartFanfare(): void {
    if (this.isMuted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];

    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const t = now + i * 0.055;

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, t);

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(2400, t);

      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.2, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.35);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.38);
    });
  }

  /**
   * 긴장감 넘치는 교실 술래잡기 BGM 루프 (신디사이저 시퀀서)
   */
  public startTensionBgm(getUrgencyLevel?: () => number): void {
    this.stopTensionBgm();
    if (this.isMuted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    this.isBgmRunning = true;
    this.bgmStep = 0;

    // A minor 긴장감 넘치는 추격 베이스 & 리드 시퀀스 (16스텝)
    const bassPattern = [
      110.0, 0, 110.0, 110.0, 130.81, 0, 110.0, 0,
      146.83, 0, 130.81, 110.0, 98.0, 0, 103.83, 0,
    ];
    const leadPattern = [
      440.0, 0, 523.25, 0, 493.88, 0, 440.0, 392.0,
      440.0, 0, 587.33, 0, 523.25, 493.88, 440.0, 0,
    ];

    const scheduleNext = () => {
      if (!this.isBgmRunning || this.isMuted) return;
      const audioCtx = this.ensureContext();
      if (!audioCtx) return;

      const urgency = getUrgencyLevel ? getUrgencyLevel() : 0; // 0: 보통, 1: 막판(10초 이하), 2: 초긴박(5초 이하)
      const step = this.bgmStep % 16;
      const now = audioCtx.currentTime;

      // 1) 심장박동 킥 드럼 (4박마다 + 긴박할 때 더블 킥)
      if (step % 4 === 0 || (urgency >= 2 && step % 2 === 0)) {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(145, now);
        osc.frequency.exponentialRampToValueAtTime(42, now + 0.11);

        gain.gain.setValueAtTime(0.32, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);

        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(now);
        osc.stop(now + 0.14);
      }

      // 2) 날카로운 하이햇 틱
      if (step % 2 === 1 || urgency >= 1) {
        const bufferSize = Math.floor(audioCtx.sampleRate * 0.035);
        const buffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < bufferSize; i += 1) {
          data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.25));
        }

        const noise = audioCtx.createBufferSource();
        noise.buffer = buffer;

        const hp = audioCtx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.setValueAtTime(6500, now);

        const gain = audioCtx.createGain();
        gain.gain.setValueAtTime(step % 2 === 1 ? 0.08 : 0.04, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.035);

        noise.connect(hp);
        hp.connect(gain);
        gain.connect(audioCtx.destination);
        noise.start(now);
      }

      // 3) 펄스 베이스 신스
      const bassFreq = bassPattern[step];
      if (bassFreq > 0) {
        const osc = audioCtx.createOscillator();
        const filter = audioCtx.createBiquadFilter();
        const gain = audioCtx.createGain();

        osc.type = 'sawtooth';
        const pitchMult = urgency >= 2 ? 1.122 : urgency >= 1 ? 1.059 : 1; // 반음/온음 상승으로 긴장감 증폭
        osc.frequency.setValueAtTime(bassFreq * pitchMult, now);

        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(700 + urgency * 350, now);
        filter.frequency.exponentialRampToValueAtTime(220, now + 0.12);

        gain.gain.setValueAtTime(0.16, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(now);
        osc.stop(now + 0.14);
      }

      // 4) 긴박한 아르페지오 리드
      const leadFreq = leadPattern[step];
      if (leadFreq > 0) {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = 'square';
        const pitchMult = urgency >= 2 ? 1.122 : urgency >= 1 ? 1.059 : 1;
        osc.frequency.setValueAtTime(leadFreq * pitchMult, now);

        const lp = audioCtx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(1600, now);

        gain.gain.setValueAtTime(0.055, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);

        osc.connect(lp);
        lp.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(now);
        osc.stop(now + 0.12);
      }

      this.bgmStep += 1;

      // BPM 조절: 기본 136 BPM -> 10초 이하 154 BPM -> 5초 이하 174 BPM
      const stepMs = urgency >= 2 ? 86 : urgency >= 1 ? 97 : 110;
      this.bgmTimer = window.setTimeout(scheduleNext, stepMs);
    };

    scheduleNext();
  }

  public stopTensionBgm(): void {
    this.isBgmRunning = false;
    if (this.bgmTimer !== null) {
      clearTimeout(this.bgmTimer);
      this.bgmTimer = null;
    }
  }

  /**
   * 라운드 종료 시 호루라기 / 종료 사운드
   */
  public playRoundEndBuzzer(): void {
    this.stopTensionBgm();
    if (this.isMuted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sawtooth';
    osc2.type = 'triangle';
    osc.frequency.setValueAtTime(880, now);
    osc.frequency.linearRampToValueAtTime(440, now + 0.45);
    osc2.frequency.setValueAtTime(660, now);
    osc2.frequency.linearRampToValueAtTime(330, now + 0.45);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1800, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.24, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.55);

    osc.connect(lp);
    osc2.connect(lp);
    lp.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc2.start(now);
    osc.stop(now + 0.58);
    osc2.stop(now + 0.58);
  }

  /**
   * 모바일 셔터 클릭 사운드 (무지연 찰칵!)
   */
  public playShutterSound(): void {
    if (this.isMuted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;

    // 2단 기계식 셔터 노이즈 버스트
    [0, 0.042].forEach((offset, idx) => {
      const duration = idx === 0 ? 0.032 : 0.04;
      const sampleCount = Math.floor(ctx.sampleRate * duration);
      const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < sampleCount; i += 1) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (sampleCount * 0.22));
      }

      const src = ctx.createBufferSource();
      src.buffer = buffer;

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(idx === 0 ? 2400 : 1700, now + offset);
      bp.Q.setValueAtTime(1.2, now + offset);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(idx === 0 ? 0.45 : 0.32, now + offset);
      gain.gain.exponentialRampToValueAtTime(0.001, now + offset + duration);

      src.connect(bp);
      bp.connect(gain);
      gain.connect(ctx.destination);
      src.start(now + offset);
    });
  }

  /**
   * 마스터 화면 촬영 카운트 상승 시 짧은 피드백 클릭
   */
  public playMasterSnapTick(): void {
    if (this.isMuted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1250, now);
    osc.frequency.exponentialRampToValueAtTime(750, now + 0.05);

    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.065);
  }
}

export const audioEngine = new AudioEngine();
