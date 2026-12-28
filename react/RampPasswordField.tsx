import { useEffect, useImperativeHandle, useRef, useState, type ReactNode, type Ref, type RefObject } from 'react';
import { createRampField, type RampField } from '../ramp-login.js';
import '../ramp-login.css';

export type RampHandle = Pick<RampField, 'fail' | 'success' | 'reset'> & { focus(): void };

interface Props {
  id: string;
  value: string;
  onChange: (value: string) => void;
  autoComplete: 'current-password' | 'new-password';
  /** Кнопка отправки: на неё падают точки. */
  landing?: RefObject<HTMLElement | null>;
  strength?: boolean;
  readOnly?: boolean;
  required?: boolean;
  minLength?: number;
  placeholder?: string;
  describedBy?: string;
  showIcon: ReactNode;
  hideIcon: ReactNode;
  ref?: Ref<RampHandle>;
}

export default function RampPasswordField({
  id, value, onChange, autoComplete, landing, strength = false, readOnly, required, minLength,
  placeholder, describedBy, showIcon, hideIcon, ref,
}: Props) {
  const host = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const field = useRef<RampField | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!host.current) return;
    const f = createRampField(host.current, { landing: landing?.current, strength });
    field.current = f;
    return () => { f.destroy(); field.current = null; };
  }, [landing, strength]);

  useEffect(() => { field.current?.sync(); }, [value]);

  useImperativeHandle(ref, () => ({
    fail: () => { setVisible(false); return field.current?.fail() ?? Promise.resolve(); },
    success: () => { setVisible(false); return field.current?.success() ?? Promise.resolve(); },
    reset: () => field.current?.reset(),
    focus: () => input.current?.focus(),
  }), []);

  return (
    <div className="ramp-field" ref={host}>
      <input
        ref={input} id={id} name={id} type={visible ? 'text' : 'password'} value={value}
        onChange={(e) => onChange(e.target.value)} autoComplete={autoComplete}
        readOnly={readOnly} required={required} minLength={minLength} placeholder={placeholder} aria-describedby={describedBy}
      />
      <button type="button" onClick={() => setVisible((v) => !v)} aria-pressed={visible}
        aria-label={visible ? 'Скрыть пароль' : 'Показать пароль'}>
        {visible ? hideIcon : showIcon}
      </button>
    </div>
  );
}
