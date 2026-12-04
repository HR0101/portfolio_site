import type { CSSProperties } from 'react';
import styles from './ArchitectureDiagram.module.css';

export interface DiagramNode {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  tag: string;
  title: string;
  sub?: string;
  focal?: boolean;
  dashed?: boolean;
}

export interface DiagramEdge {
  d: string;
  accent?: boolean;
  dashed?: boolean;
  label?: string;
  labelX?: number;
  labelY?: number;
  labelW?: number;
}

export interface ArchitectureDiagramSpec {
  slug: string;
  width: number;
  height: number;
  eyebrow?: string;
  title: string;
  desc: string;
  caption?: string;
  nodes: readonly DiagramNode[];
  edges: readonly DiagramEdge[];
}

interface ArchitectureDiagramProps {
  spec: ArchitectureDiagramSpec;
  accent?: string;
  paper?: string;
  surface?: string;
  ink?: string;
  muted?: string;
  line?: string;
  compact?: boolean;
  className?: string;
}

// Diagram Design 準拠のエディトリアル技術構成図（4px 格子・直交線・影なし・焦点色 1〜2 ノード）
export function ArchitectureDiagram({
  spec,
  accent,
  paper,
  surface,
  ink,
  muted,
  line,
  compact = false,
  className = '',
}: ArchitectureDiagramProps) {
  const customStyle: CSSProperties = {
    ...(accent ? { '--diagram-accent': accent } : {}),
    ...(paper ? { '--diagram-paper': paper } : {}),
    ...(surface ? { '--diagram-surface': surface } : {}),
    ...(ink ? { '--diagram-ink': ink } : {}),
    ...(muted ? { '--diagram-muted': muted } : {}),
    ...(line ? { '--diagram-line': line } : {}),
  } as CSSProperties;

  const titleId = `${spec.slug}-title`;
  const descId = `${spec.slug}-desc`;
  const arrowId = `${spec.slug}-arrow`;
  const arrowAccentId = `${spec.slug}-arrow-accent`;

  return (
    <figure
      className={`${styles.figure} ${compact ? styles.compact : ''} ${className}`}
      style={customStyle}
      data-testid={`diagram-${spec.slug}`}
    >
      {!compact && (spec.eyebrow || spec.title) && (
        <div className={styles.header}>
          {spec.eyebrow && <p className={styles.eyebrow}>{spec.eyebrow}</p>}
          <p className={styles.heading}>{spec.title}</p>
        </div>
      )}
      <div className={styles.scrollWrap}>
        <svg
          className={styles.svg}
          viewBox={`0 0 ${spec.width} ${spec.height}`}
          style={{ minWidth: compact ? undefined : `${spec.width}px` }}
          role="img"
          aria-labelledby={`${titleId} ${descId}`}
        >
          <title id={titleId}>{spec.title}</title>
          <desc id={descId}>{spec.desc}</desc>
          <defs>
            <marker
              id={arrowId}
              viewBox="0 0 8 8"
              refX="6"
              refY="4"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 1 1.5 L 6.5 4 L 1 6.5 z" fill="var(--diagram-muted)" />
            </marker>
            <marker
              id={arrowAccentId}
              viewBox="0 0 8 8"
              refX="6"
              refY="4"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 1 1.5 L 6.5 4 L 1 6.5 z" fill="var(--diagram-accent)" />
            </marker>
          </defs>

          {/* 1. コネクタはボックスの背面に描く */}
          <g>
            {spec.edges.map((edge, index) => (
              <path
                key={index}
                d={edge.d}
                className={`${styles.edge} ${edge.accent ? styles.edgeAccent : ''} ${edge.dashed ? styles.edgeDashed : ''}`}
                markerEnd={`url(#${edge.accent ? arrowAccentId : arrowId})`}
              />
            ))}
          </g>

          {/* 2. コネクタラベル（不透明マスク付き） */}
          <g>
            {spec.edges.map((edge, index) => {
              if (!edge.label || edge.labelX === undefined || edge.labelY === undefined) return null;
              const width = edge.labelW ?? edge.label.length * 8 + 12;
              return (
                <g key={index}>
                  <rect
                    x={edge.labelX - width / 2}
                    y={edge.labelY - 10}
                    width={width}
                    height={16}
                    rx={2}
                    className={styles.edgeLabelMask}
                  />
                  <text
                    x={edge.labelX}
                    y={edge.labelY + 1}
                    textAnchor="middle"
                    className={styles.edgeLabel}
                  >
                    {edge.label}
                  </text>
                </g>
              );
            })}
          </g>

          {/* 3. ノードボックス（4px 格子・rx=6・影なし） */}
          <g>
            {spec.nodes.map((node) => {
              const tagWidth = Math.min(node.w - 24, Math.max(44, node.tag.length * 6.5 + 14));
              const hasSub = Boolean(node.sub);
              const titleY = hasSub ? node.y + 48 : node.y + node.h / 2 + 10;
              return (
                <g key={node.id}>
                  {!compact && (
                    <rect
                      x={node.x}
                      y={node.y}
                      width={node.w}
                      height={node.h}
                      rx={6}
                      className={styles.nodeMask}
                    />
                  )}
                  <rect
                    x={node.x}
                    y={node.y}
                    width={node.w}
                    height={node.h}
                    rx={6}
                    className={`${styles.nodeBox} ${node.focal ? styles.nodeFocal : ''} ${node.dashed ? styles.nodeDashed : ''}`}
                  />
                  <rect
                    x={node.x + 12}
                    y={node.y + 12}
                    width={tagWidth}
                    height={16}
                    rx={2}
                    className={node.focal ? styles.tagBoxFocal : styles.tagBox}
                  />
                  <text
                    x={node.x + 18}
                    y={node.y + 23.5}
                    className={`${styles.tagText} ${node.focal ? styles.tagTextFocal : ''}`}
                  >
                    {node.tag}
                  </text>
                  <text x={node.x + 12} y={titleY} className={styles.nodeTitle}>
                    {node.title}
                  </text>
                  {node.sub && (
                    <text x={node.x + 12} y={node.y + 66} className={styles.nodeSub}>
                      {node.sub}
                    </text>
                  )}
                </g>
              );
            })}
          </g>
        </svg>
      </div>
      {!compact && spec.caption && <figcaption className={styles.caption}>{spec.caption}</figcaption>}
    </figure>
  );
}
