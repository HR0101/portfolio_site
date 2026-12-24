"use client";

import { useEffect, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';
import styles from './WorkPreviewDialog.module.css';

interface WorkPreviewDialogProps {
  open: boolean;
  title: string;
  subtitle?: string;
  // 場面の名前．面と文字の色を作品ごとに差し替える（WorkPreviewDialog.module.css の [data-scene]）
  scene?: string;
  onClose: () => void;
  // 閉じる動きが終わったあとに呼ぶ．中身はここで外す（先に外すと，空の窓が薄れていく）
  onExited: () => void;
  children: ReactNode;
}

// ボタンを押したときだけ作品の実画面や詳細を別レイヤーで開くネイティブ <dialog>．
// 背景の水溜まりを ::backdrop で落とし，Escape・背景クリック・閉じるボタンのいずれでも元のボタンへフォーカスを戻す．
export function WorkPreviewDialog({ open, title, subtitle, scene, onClose, onExited, children }: WorkPreviewDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const triggerRef = useRef<HTMLElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    let isCurrent = true;

    if (open) {
      if (document.activeElement instanceof HTMLElement) {
        triggerRef.current = document.activeElement;
      }
      if (!dialog.open) {
        dialog.showModal();
      }
      // 画面リーダー・キーボード利用者が迷わないよう閉じるボタンまたは先頭へ移す
      requestAnimationFrame(() => {
        closeButtonRef.current?.focus({ preventScroll: true });
      });
    } else if (dialog.open) {
      dialog.close();
      triggerRef.current?.focus({ preventScroll: true });
      triggerRef.current = null;
      // 動きを止めているときは待つものがなく，すぐに終わる．途中で開き直したら片づけない
      void Promise.allSettled(dialog.getAnimations().map(animation => animation.finished)).then(() => {
        if (isCurrent) onExited();
      });
    }
    return () => {
      isCurrent = false;
    };
  }, [open, onExited]);

  return (
    <dialog
      ref={dialogRef}
      className={styles.dialog}
      data-motion-dialog
      data-scene={scene}
      aria-labelledby="work-preview-dialog-title"
      onCancel={event => {
        event.preventDefault();
        onClose();
      }}
      onClick={event => {
        // ::backdrop（dialog 自身への直接クリック）で閉じる
        if (event.target === dialogRef.current) {
          onClose();
        }
      }}
    >
      <div className={styles.surface}>
        <header className={styles.header}>
          <div className={styles.headerText}>
            {subtitle && <p className={styles.subtitle}>{subtitle}</p>}
            <h3 id="work-preview-dialog-title" className={styles.title}>{title}</h3>
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            className={`${styles.closeButton} press-effect`}
            onClick={onClose}
            aria-label={`${title}のプレビューを閉じる`}
          >
            <X size={18} aria-hidden="true" />
          </button>
        </header>
        <div className={styles.body}>
          {children}
        </div>
      </div>
    </dialog>
  );
}
