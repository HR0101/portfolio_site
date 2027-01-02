import styles from '../sections/Profile.module.css';
import { TIMELINE_MILESTONES } from '../data/timeline';

// 開発の軌跡．左に時期，右に題名とそのときの作品名を置く小さな一覧．スクロールでは動かさない
export function ScrollTimeline() {
  return (
    <ol className={styles.timeline} data-testid="scroll-timeline">
      {TIMELINE_MILESTONES.map(milestone => (
        <li key={milestone.period}>
          <p className={styles.period}>{milestone.period}</p>
          <div>
            <h3>{milestone.title}</h3>
            <p className={styles.apps}>{milestone.apps.join('，')}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}
