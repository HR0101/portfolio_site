'use client';

import { useEffect, useRef, useState } from 'react';
import { Check, Copy } from 'lucide-react';
import styles from './quickmemo.module.css';

const FEEDBACK_MS = 1800;

// コマンドと，押すとクリップボードへ写すボタン
export function CopyCommand({ command }: { command: string }) {
  const [message, setMessage] = useState('');
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (timerRef.current) clearTimeout(timerRef.current);
  }, []);

  const copy = async () => {
    let result = 'コピーしました';
    try {
      await navigator.clipboard.writeText(command);
    } catch {
      result = 'コピーできませんでした．文字を選んでコピーしてください';
    }
    if (timerRef.current) clearTimeout(timerRef.current);
    setMessage(result);
    timerRef.current = setTimeout(() => setMessage(''), FEEDBACK_MS);
  };

  return (
    <div className={styles.command}>
      <code>{command}</code>
      <button type="button" className="press-effect" onClick={() => void copy()} aria-label="インストールのコマンドをコピーする">
        {message === 'コピーしました' ? <Check size={18} aria-hidden="true" /> : <Copy size={18} aria-hidden="true" />}
      </button>
      <span role="status">{message}</span>
    </div>
  );
}
