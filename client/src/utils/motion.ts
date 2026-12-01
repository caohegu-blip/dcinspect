type Transition = {
  duration: number;
  delay?: number;
  repeat?: number;
  repeatType?: 'loop' | 'reverse';
  ease?: [number, number, number, number];
};

type MotionState = {
  initial: Record<string, number>;
  animate: Record<string, number>;
  transition: Transition;
};

export interface MotionPreset {
  page: MotionState;
  card: MotionState;
  signalPulse: MotionState;
}

const ease: [number, number, number, number] = [0.22, 1, 0.36, 1];

export function getMotionPreset(reduceMotion: boolean): MotionPreset {
  if (reduceMotion) {
    return {
      page: { initial: { opacity: 1, y: 0 }, animate: { opacity: 1, y: 0 }, transition: { duration: 0 } },
      card: { initial: { opacity: 1, y: 0 }, animate: { opacity: 1, y: 0 }, transition: { duration: 0, delay: 0 } },
      signalPulse: { initial: { opacity: 1, scale: 1 }, animate: { opacity: 1, scale: 1 }, transition: { duration: 0, repeat: 0 } },
    };
  }

  return {
    page: { initial: { opacity: 0, y: 14 }, animate: { opacity: 1, y: 0 }, transition: { duration: 0.32, ease } },
    card: { initial: { opacity: 0, y: 10 }, animate: { opacity: 1, y: 0 }, transition: { duration: 0.24, delay: 0, ease } },
    signalPulse: { initial: { opacity: 0.72, scale: 1 }, animate: { opacity: 1, scale: 1.12 }, transition: { duration: 1.8, repeat: Infinity, repeatType: 'reverse', ease } },
  };
}
