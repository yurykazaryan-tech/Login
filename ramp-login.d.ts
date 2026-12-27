export interface Strength {
  score: number;
  level: 'empty' | 'weak' | 'medium' | 'strong';
  pattern: boolean;
}
export function estimateStrength(password: string): Strength;

export interface RampField {
  sync(): void;
  fail(): Promise<void>;
  success(): Promise<void>;
  reset(): void;
  destroy(): void;
}
export function createRampField(
  host: HTMLElement,
  options?: { landing?: HTMLElement | null; strength?: boolean },
): RampField;
